// Один канал WebRTC на комнату. Только хозяин выполняет шаг боя.
// Гостю передаём данные для рисования, без функций, Canvas и циклических ссылок.
'use strict';

const NetFrame = (() => {
  const fields = 'x y dir st t hp ghost stam bac greed flashStam combo comboT wins noise face flash sick shockT zap seeds say sayT inv dv k inverted'.split(' ');
  const stats = 'hits combo dmg broke drunk piss'.split(' ');
  const itemFields = 'type x y rot bag rest empty glass by owner'.split(' ');
  const partFields = 'k x y vx vy r t max col s'.split(' ');
  const pack = (keys, src) => keys.map(k => typeof src[k] === 'number' ? Math.round(src[k] * 1000) / 1000 : src[k]);
  const unpack = (keys, arr) => Object.fromEntries(keys.map((k, i) => [k, arr[i]]));
  const known = (obj, key) => typeof key === 'string' && Object.hasOwn(obj, key);
  const buffNames = Object.keys(BUFFS);
  const gameFields = 'time clock phase pt round stop shakeV hitFx'.split(' ');

  function capture(g, sounds) {
    return {
      t: 'frame', game: pack(gameFields, g), win: g.winner?.side, sounds,
      fighters: g.f.map(f => ({
        data: pack(fields, f), pose: pack(PK, f.pose), stats: pack(stats, f.stats),
        buffs: pack(buffNames, f.buffs), move: f.mv ? f.mvName : null,
        item: f.item, fuel: f.jet?.fuel, line: f.line && [f.line.x, f.line.y, !!f.line.d]
      })),
      items: g.items.map(i => pack(itemFields, { ...i, owner: !!i.owner })),
      clouds: g.clouds.map(({ x, y, t }) => ({ x, y, t })),
      puke: g.puke.map(({ x, y, vx, vy, r, k }) => ({ x, y, vx, vy, r, k })),
      // Ограничиваем косметику, чтобы кадр помещался в один пакет PeerJS JSON.
      parts: g.parts.slice(-40).map(p => pack(partFields, p)),
      pops: g.pops.slice(-10), granny: Stage.granny
    };
  }

  function apply(g, packet) {
    const data = unpack(gameFields, packet.game);
    if (!['intro','fight','ko','over'].includes(data.phase)) throw Error('phase');
    Object.assign(g, data);
    g.winner = packet.win === 0 || packet.win === 1 ? g.f[packet.win] : null;
    if (g.phase === 'over' && !g.winner) throw Error('winner');
    g.f.forEach((f, index) => {
      const row = packet.fighters[index];
      Object.assign(f, unpack(fields, row.data));
      if (!Number.isInteger(f.wins) || f.wins < 0 || f.wins > 2) throw Error('wins');
      f.pose = unpack(PK, row.pose);
      f.stats = unpack(stats, row.stats.map(x => Number.isFinite(x) ? x : 0));
      f.buffs = unpack(buffNames, row.buffs);
      f.mv = known(MV, row.move) ? MV[row.move] : null;
      f.item = row.item && known(ITEMS, row.item.type) ? row.item : null;
      f.jet = Number.isFinite(row.fuel) ? { fuel: row.fuel } : null;
      f.line = row.line && { x: row.line[0], y: row.line[1], d: row.line[2] ? g.f[1-index] : null };
    });
    g.items = packet.items.map(i => unpack(itemFields, i)).filter(i => known(ITEMS, i.type));
    g.clouds = packet.clouds;
    g.puke = packet.puke;
    g.parts = packet.parts.map(p => unpack(partFields, p));
    g.pops = packet.pops;
    Stage.granny = packet.granny;
    for (const name of packet.sounds.slice(0, 12)) Snd.play(name);
  }
  return { capture, apply };
})();

class PeerRoom {
  static alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  static random(length) {
    return Array.from(crypto.getRandomValues(new Uint8Array(length)), n => this.alphabet[n % 32]).join('');
  }
  static code(text) {
    const code = text.trim().split('#room=').pop().replace(/[ -]/g, '').toUpperCase();
    return code.length === 10 && [...code].every(c => this.alphabet.includes(c)) ? code : '';
  }
  constructor(code, hooks) {
    this.host = !code;
    this.code = code || PeerRoom.random(10);
    this.address = 'alkashfu-v2-' + this.code;
    this.hooks = hooks;
    this.token = this.host ? null : PeerRoom.random(24);
    this.deadline = Date.now() + 20000;
    this.timer = setInterval(() => this.check(), 500);
  }
  open() {
    // Без TURN: у соединения нет платного резервного маршрута.
    const options = { secure: true, config: { iceServers: [{ urls: [
      'stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'
    ] }] } };
    let peer;
    try {
      peer = this.peer = this.host ? new Peer(this.address, options) : new Peer(options);
    } catch { this.fail('Для онлайн-боя нужен браузер с поддержкой WebRTC.'); return; }
    peer.on('open', () => {
      if (this.closed || this.peer !== peer) return;
      if (this.host && !this.token) {
        this.deadline = 0;
        this.hooks.invite(this.code);
      }
      if (!this.host) this.connect();
    });
    peer.on('connection', c => {
      const token = c.metadata?.token;
      if (!this.host || this.closed || c.serialization !== 'json' || typeof token !== 'string' || token.length !== 24 ||
          (this.token && token !== this.token) || (this.channel && token !== this.channel.metadata?.token)) {
        c.on('open', () => { c.send({ t: 'busy' }); setTimeout(() => c.close(), 400); });
        return;
      }
      this.bind(c);
    });
    peer.on('disconnected', () => {
      if (this.closed || peer !== this.peer) return;
      if (!this.connected && !this.deadline) {
        this.deadline = Date.now() + 20000;
        this.hooks.wait('Восстанавливаем связь с PeerJS…');
      }
    });
    peer.on('error', e => {
      if (this.closed || this.peer !== peer || this.connected) return;
      if (e.type === 'peer-unavailable' && !this.ever) return this.fail('Двор не найден. Проверь код и попроси друга оставить комнату открытой.');
      if (e.type === 'unavailable-id') return this.fail('Этот код уже занят. Создай комнату ещё раз.');
      if (peer.destroyed && !this.ever) this.fail('Не удалось связаться с PeerJS. Проверь интернет и попробуй снова.');
    });
  }
  connect() {
    if (this.channel || !this.peer?.open || this.closed) return;
    const c = this.peer.connect(this.address, { reliable: true, serialization: 'json', metadata: { token: this.token } });
    if (c) this.bind(c);
  }
  bind(c) {
    if (this.connected) this.lost();
    const old = this.channel;
    this.channel = c;
    old?.close();
    this.attempt = Date.now();
    const active = () => this.channel === c && !this.closed;
    c.on('open', () => {
      if (!active()) return;
      if (this.host) {
        this.token = c.metadata.token;
        c.send({ t: 'hello' });
        this.ready();
      }
    });
    c.on('data', m => {
      if (!active() || !m || typeof m.t !== 'string') return;
      this.last = Date.now();
      if (m.t === 'bye') return this.fail('Соперник вышел из комнаты.');
      if (!this.host && m.t === 'busy') return this.fail('В этом дворе уже двое. Создай свою комнату.');
      if (!this.host && m.t === 'hello' && !this.connected) return this.ready();
      if (!this.connected) return;
      if (m.t === 'ping') return this.send({ t: 'pong', at: m.at });
      if (m.t === 'pong') return this.hooks.ping(Math.max(0, Math.round(performance.now() - m.at)));
      try { this.hooks.message(m); } catch (e) {
        console.error(e);
        this.fail('Не удалось прочитать данные матча. Обновите игру на обоих устройствах.');
      }
    });
    c.on('close', () => { if (active()) this.lost(); });
    c.on('error', () => { if (active()) this.lost(); });
  }
  ready() {
    this.deadline = 0;
    this.connected = this.ever = true;
    this.last = Date.now();
    this.hooks.ready();
  }
  lost() {
    const c = this.channel;
    this.channel = null;
    this.connected = false;
    c?.close();
    if (this.ever && !this.deadline && !this.closed) {
      this.deadline = Date.now() + 30000;
      this.hooks.wait('Связь прервалась. Ждём соперника до 30 секунд…');
    }
  }
  check() {
    const now = Date.now();
    if (this.deadline && now > this.deadline)
      return this.fail('Соединение не установлено. Попробуйте другую сеть или отключите VPN.');
    if (this.connected) {
      if (now - this.last > 6500) this.lost();
      else this.send({ t: 'ping', at: performance.now() });
    } else if (this.channel && now - this.attempt > 8500) this.lost();
    else if (!this.host && !this.channel) this.connect();
    if (this.peer?.destroyed && !this.connected) this.open();
    else if (this.peer?.disconnected && !this.peer.destroyed) {
      try { this.peer.reconnect(); } catch { /* повтор по таймеру */ }
    }
  }
  send(m) {
    if (!this.connected || !this.channel?.open) return;
    if (m.t === 'frame' && this.channel.dataChannel?.bufferedAmount > 32000 && m.game[2] !== 'over') return;
    try { this.channel.send(m); } catch { if (!this.closed) this.lost(); }
  }
  fail(reason) {
    this.close(false);
    this.hooks.fail(reason);
  }
  close(notify = true) {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.timer);
    if (notify) this.send({ t: 'bye' });
    this.connected = false;
    const peer = this.peer;
    if (notify) setTimeout(() => peer?.destroy(), 200);
    else peer?.destroy();
  }
}
