// Соединение WebRTC для дуэли. Только хозяин выполняет шаг боя.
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
      t: 'frame', ack:g.inputAck, game: pack(gameFields, g), win: g.winner?.side, sounds,
      fighters: g.f.map(f => ({
        data: pack(fields, f.sayT > 0 ? f : { ...f, say:'' }), pose: pack(PK, f.pose), stats: pack(stats, f.stats),
        buffs: pack(buffNames, f.buffs), move: f.mv ? f.mvName : null,
        item: f.item, fuel: f.jet?.fuel, line: f.line && [f.line.x, f.line.y, !!f.line.d]
      })),
      items: g.items.map(i => {
        const row = pack(itemFields, { ...i, owner: !!i.owner });
        // У лежащего предмета часто нет дополнительных свойств.
        if (!i.owner && i.by == null && !i.glass && !i.empty) row.length = 6;
        return row;
      }),
      clouds: g.clouds.map(({ x, y, t }) => ({ x, y, t })),
      puke: g.puke.map(({ x, y, vx, vy, r, k }) => ({ x, y, vx, vy, r, k })),
      // Ограничиваем косметику, чтобы кадр помещался в один пакет PeerJS JSON.
      parts: g.parts.slice(-10).map(p => pack(partFields, p)),
      pops: g.pops.slice(-10), granny: Stage.granny
    };
  }

  function apply(g, packet) {
    g.netFrames = (g.netFrames || 0) + 1;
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
    (g.netView ||= new NetView()).receive(g,packet.ack,undefined,packet.motion);
    for (const name of packet.sounds.slice(0, 12)) Snd.play(name);
  }
  return { capture, apply };
})();

// Устаревший снимок боя не требует повторной доставки. Договариваемся
// о втором канале на том же WebRTC-соединении. До ответа на пробу и при
// сбое работает обычный канал PeerJS. Команды и итог всегда идут по нему.
function frameChannel(c, receive) {
  let dc;
  try {
    dc = c.peerConnection.createDataChannel('frames', {
      negotiated:true, id:44, ordered:false, maxRetransmits:0
    });
  } catch { return; }
  let probe = -Infinity, ack = -Infinity, compact = false;
  dc.onmessage = ({ data }) => {
    if (dc.readyState !== 'open') return;
    if (data === '?') {
      // Старый клиент по-прежнему получает JSON-объекты и обычное подтверждение.
      if (dc.bufferedAmount < 4096) { dc.send('!'); dc.send('compact1'); }
      return;
    }
    if (data === 'compact1') { compact = true; return; }
    if (data === '!') { ack = performance.now(); return; }
    if (typeof data !== 'string' || data.length > 16000) return;
    let m;
    try {
      m = JSON.parse(data);
      if (Array.isArray(m)) m = FrameCodec.decode(m);
    } catch { return; }
    if (m?.t === 'frame') {
      c.quality?.observe(m.wire, performance.now(), true);
      delete m.wire;
      receive(m);
    }
  };
  return frame => {
    if (dc.readyState !== 'open') return false;
    const now = performance.now();
    try {
      const test = now - probe >= 1000;
      if (test) { dc.send('?'); probe = now; }
      // Короткое подтверждение ещё не значит, что проходит целый кадр.
      // Пока остальные кадры идут через PeerJS, пробуем один в секунду.
      if (now - ack > 3000 || (c.quality?.fallback && !test)) return false;
      if (dc.bufferedAmount >= 4096) return null;
      const wire = c.quality && c.quality.sent + 1;
      const packet = { ...frame, wire };
      dc.send(JSON.stringify(compact ? FrameCodec.encode(packet) : packet));
      if (c.quality) c.quality.sent = wire;
      return true;
    } catch { return false; }
  };
}

function warnOnlineExit(e) {
  e.preventDefault();
  e.returnValue = true;
}

function protectOnlineGame(active) {
  if (active) addEventListener('beforeunload', warnOnlineExit);
  else removeEventListener('beforeunload', warnOnlineExit);
}

function peerOptions() {
  return { secure: true, config: { iceServers: [{ urls: [
    'stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'
  ] }] } };
}

class PeerRoom {
  static alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  static random(length) {
    return Array.from(crypto.getRandomValues(new Uint8Array(length)), n => this.alphabet[n % 32]).join('');
  }
  static invitation(kind, code) {
    const url = new URL(location.href);
    const build = document.documentElement.dataset.build;
    url.search = build ? '?build=' + build : '';
    url.hash = kind + '=' + code;
    return url.href;
  }
  static code(text, mode = 'room') {
    const raw = text.trim(), link = raw.match(/^[^#]*#(room|cup|watch)=([^#]*)$/);
    if (link && (link[1] === 'room' ? 'room' : 'cup') !== mode) return '';
    const code = (link ? link[2] : raw).replace(/[ -]/g, '').toUpperCase();
    return code.length === 10 && [...code].every(c => this.alphabet.includes(c)) ? code : '';
  }
  constructor(code, hooks) {
    this.host = !code;
    this.code = code || PeerRoom.random(10);
    this.address = 'alkashfu-v2-' + this.code;
    this.hooks = hooks;
    this.token = this.host ? null : PeerRoom.random(24);
    this.startup = new PeerStart();
    this.joinAttempt = 0;
    this.pending = new Map();
    this.lastCheck = Date.now();
    this.deadline = this.lastCheck + 20000;
    this.visibility = () => {
      if (this.closed || !this.waitingForGuest) return;
      if (document.hidden) this.suspended = true;
      else this.check();
    };
    if (this.host && typeof document !== 'undefined') document.addEventListener('visibilitychange', this.visibility);
    this.timer = setInterval(() => this.check(), 500);
  }
  get waitingForGuest() { return this.host && this.invited && !this.ever; }
  open() {
    // Без TURN: если прямого пути нет, работает запасной узел из relay.js.
    const options = peerOptions();
    let peer;
    try {
      this.startup?.begin();
      peer = this.peer = PeerStart.create(this.host ? this.address : null, options);
    } catch { this.fail('Для онлайн-боя нужен браузер с поддержкой WebRTC.'); return; }
    peer.on('open', () => {
      if (this.closed || this.peer !== peer) return;
      if (this.startup && !this.host) this.hooks.progress?.('Устанавливаем связь с хозяином комнаты…');
      this.startup = null;
      if (this.host && !this.token) {
        this.invited = true;
        this.deadline = 0;
        this.hooks.invite(this.code);
      }
      if (!this.host) this.connect();
    });
    peer.on('connection', c => {
      if (peer !== this.peer || this.closed) return c.close();
      // Подключение может прийти задолго до открытия канала. До этого
      // момента продолжаем принимать команды по действующему пути.
      this.pending.set(c, Date.now() + 14000);
      const forget = () => this.pending.delete(c);
      c.on('close', forget);
      c.on('error', forget);
      c.on('open', () => {
        if (!forget() || this.closed || peer !== this.peer) return c.close();
        const { token, attempt } = c.metadata || {};
        if (!this.host || c.serialization !== 'json' || typeof token !== 'string' || token.length !== 24 ||
            token === this.departed || (this.token && token !== this.token)) {
          c.send({ t:'busy' }); setTimeout(() => c.close(), 400);
          return;
        }
        // Одна попытка может открыть и WebRTC, и узел. Запоздалый
        // дубль не должен закрыть рабочий канал или вернуть старый.
        if (Number.isSafeInteger(attempt) && attempt > 0) {
          if (attempt < this.joinAttempt || (attempt === this.joinAttempt && this.connected)) return c.close();
          this.joinAttempt = attempt;
        }
        this.bind(c, true);
      });
    });
    peer.on('disconnected', () => {
      if (this.closed || peer !== this.peer) return;
      if (!this.connected && !this.deadline) {
        this.deadline = Date.now() + 20000;
        this.hooks.wait('Восстанавливаем связь с сервером…');
      }
    });
    peer.on('error', e => {
      if (this.closed || this.peer !== peer || this.connected) return;
      if (e.type === 'browser-incompatible') return this.fail('Для онлайн-боя нужен браузер с поддержкой WebRTC.');
      if (e.type === 'peer-unavailable') {
        if (!this.ever) return this.fail('Двор не найден. Проверь код и попроси друга оставить комнату открытой.');
        // PeerJS может сообщить об отказе без события close. Повторяем вход по таймеру.
        if (!this.host && this.channel && !this.channel.open) this.lost();
      }
      if (e.type === 'unavailable-id') return this.fail('Этот код уже занят. Создай комнату ещё раз.');
      if (!this.startup && peer.destroyed && !this.ever && !this.waitingForGuest) this.fail('Не удалось связаться с PeerJS. Проверь интернет и попробуй снова.');
    });
  }
  connect() {
    if (this.channel || !this.peer?.open || this.closed) return;
    const c = this.peer.connect(this.address, { reliable: true, serialization: 'json', metadata: { token: this.token, attempt: ++this.joinAttempt } });
    if (c) this.bind(c);
  }
  bind(c, alreadyOpen = false) {
    const old = this.channel;
    this.channel = c;
    old?.close();
    this.attempt = Date.now();
    const active = () => this.channel === c && !this.closed;
    const opened = () => {
      if (!active()) return;
      openLink(c, receive);
      if (this.host) {
        this.token = c.metadata.token;
        c.send({ t: 'hello' });
        this.ready();
      }
    };
    const receive = m => {
      if (!active() || !m || typeof m.t !== 'string') return;
      this.last = Date.now();
      if (m.t === 'bye') return this.host ? this.release('Соперник вышел.') : this.fail('Соперник вышел из комнаты.');
      if (!this.host && m.t === 'busy') return this.fail('В этом дворе уже двое. Создай свою комнату.');
      if (!this.host && m.t === 'hello' && !this.connected) return this.ready();
      if (!this.connected) return;
      if (m.t === 'ping') return this.send(c.quality.pong(m));
      if (m.t === 'pong') {
        if (c.quality.sample(m)) this.hooks.ping(c.quality.rtt);
        return;
      }
      try { this.hooks.message(m); } catch (e) {
        console.error(e);
        this.fail('Не удалось прочитать данные матча. Обновите игру на обоих устройствах.');
      }
    };
    c.on('data', receive);
    c.on('close', () => { if (active()) this.lost(); });
    c.on('error', () => { if (active()) this.lost(); });
    if (alreadyOpen) opened();
    else c.on('open', opened);
  }
  ready() {
    this.startup = null;
    this.deadline = 0;
    this.connected = this.ever = true;
    // Гость мог войти, пока хозяин делился ссылкой в другой вкладке.
    this.suspended = false;
    this.lastCheck = this.last = Date.now();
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
  // Гость ушёл или не вернулся вовремя. Комната и ссылка остаются, место свободно.
  // Запоздалый канал ушедшего не должен занять его снова.
  release(reason) {
    const c = this.channel;
    this.departed = this.token;
    this.token = this.channel = null;
    this.connected = this.ever = false;
    this.deadline = this.joinAttempt = 0;
    c?.close();
    this.hooks.left(reason);
  }
  timeout() {
    if (this.ever) return this.host ? 'Связь с соперником потеряна. Создай комнату ещё раз.'
      : 'Связь с соперником потеряна. Попробуй войти ещё раз.';
    if (this.startup && !this.peer?.open) return PeerStart.failure;
    if (this.host) return 'Не удалось восстановить регистрацию комнаты. Создай её ещё раз.';
    if (this.answered) return PeerStart.noRoute;
    return 'Комната не отвечает. Проверьте, что вкладка друга открыта, и повторите вход.';
  }
  check() {
    if (this.closed) return;
    const now = Date.now();
    for (const [c, expires] of this.pending) {
      if (now >= expires) { this.pending.delete(c); c.close(); }
    }
    // Мобильная ОС может заморозить и таймер, и событие visibilitychange.
    // Возвращаем время на регистрацию прежнего кода только пустой комнате.
    const slept = this.suspended || now - this.lastCheck > 5000;
    this.lastCheck = now;
    if (this.waitingForGuest) {
      if (typeof document !== 'undefined' && document.hidden) {
        this.suspended = true;
        return;
      }
      this.suspended = false;
      const dropped = !this.deadline && (this.peer?.destroyed || this.peer?.disconnected);
      if (dropped || (slept && this.deadline)) this.deadline = now + 20000;
      if (dropped) this.hooks.wait('Восстанавливаем связь с сервером…');
    }
    const opening = this.ever ? 8500 : PeerStart.openingLimit(this, this.channel, 8500);
    if (this.deadline && now > this.deadline) {
      if (this.host && this.ever && this.peer?.open && !this.peer.disconnected) return this.release('Соперник не вернулся.');
      return this.fail(this.timeout(), true);
    }
    if (this.startup) return this.startup.retry(this, now, this.open);
    if (this.connected) {
      const idle = LinkQuality.idleMs?.(this.channel, this.last, now, slept) ?? now - this.last;
      if (idle > 6500) this.lost();
      else {
        const ping = this.channel.quality.probe(this.channel.pingInterval);
        if (ping) this.send(ping);
      }
    } else if (this.channel && (now - this.attempt > opening ||
        (!this.host && this.ever && LinkQuality.unanswered(this.channel, now - this.attempt)))) this.lost();
    else if (!this.host && !this.channel) this.connect();
    if (this.peer?.destroyed && !this.connected) this.open();
    else if (this.peer?.disconnected && !this.peer.destroyed) {
      try { this.peer.reconnect(); } catch { /* повтор по таймеру */ }
    }
  }
  send(m, realtime = false) {
    if (!this.connected || !this.channel?.open) return false;
    try {
      if (realtime) return !!sendSnapshot(this.channel, m);
      this.channel.send(m);
      return true;
    }
    catch { if (!this.closed) this.lost(); return false; }
  }
  fail(reason, retry = false) {
    this.close(false);
    this.hooks.fail(reason, retry);
  }
  close(notify = true) {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.timer);
    for (const c of this.pending.keys()) c.close();
    this.pending.clear();
    if (this.host && typeof document !== 'undefined') document.removeEventListener?.('visibilitychange', this.visibility);
    if (notify) this.send({ t: 'bye' });
    this.connected = false;
    const peer = this.peer;
    if (notify) setTimeout(() => peer?.destroy(), 200);
    else peer?.destroy();
  }
}
