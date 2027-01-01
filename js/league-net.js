// Управление сеткой идёт через организатора. Бойцы открывают отдельный канал
// друг к другу. Пока он недоступен, кадры и ввод идут через организатора.
'use strict';
class LeagueNet {
  constructor({ code, size, name, fighter }, hooks) {
    this.hooks = hooks;
    this.owner = !code;
    this.code = code || PeerRoom.random(10);
    this.address = 'alkashfu-cup-' + this.code;
    this.profile = { name, fighter, token:PeerRoom.random(24), kind:'cup' };
    this.links = new Map();
    if (this.owner) {
      this.tree = new Bracket(size);
      this.self = { id:fighter === null ? -1 : this.tree.add(name, fighter), watch:null };
      this.links.set('self', this.self);
    }
  }
  get myMatch() {
    const s = this.state;
    if (!s || s.me < 0) return null;
    return s.tree.rounds.flat().find(b => b.winner === null && b.pair.includes(s.me));
  }
  get exitRisk() {
    if (this.closed || !this.state) return false;
    if (!this.owner) return !!this.myMatch;
    const final = this.state.tree.rounds.at(-1)?.[0];
    return final ? final.winner === null : this.links.size > 1;
  }
  open() {
    this.startup = new PeerStart();
    this.lastTick = this.clock = Date.now();
    this.deadline = this.lastTick + 20000;
    this.timer = setInterval(() => this.tick(), 1000);
    this.register();
  }
  register() {
    let peer;
    try {
      this.startup?.begin();
      peer = this.peer = PeerStart.create(this.owner ? this.address : null, peerOptions());
    } catch { return this.fail('Для участия нужен браузер с WebRTC.'); }
    const current = () => !this.closed && this.peer === peer;
    peer.on('open', () => {
      if (!current()) return;
      if (this.startup && !this.owner) this.hooks.progress?.('Устанавливаем связь с организатором…');
      this.startup = null;
      if (this.owner) { this.awake(); this.deadline = 0; this.retriedAfterSleep = false; if (this.self.id >= 0) this.tree.returned(this.self.id); this.publish(); }
      else this.dial();
    });
    peer.on('connection', c => {
      if (!current() || c.serialization !== 'json') return c.close();
      if (this.owner && c.metadata?.kind === 'cup') this.accept(c);
      else if (!this.owner && c.metadata?.kind === 'pair') this.pairChannel(c);
      else c.close();
    });
    peer.on('error', e => {
      if (!current()) return;
      if (e.type === 'browser-incompatible') return this.fail('Для участия нужен браузер с WebRTC.');
      if (e.type === 'peer-unavailable') {
        if (!this.state) return this.fail('Турнир не найден. Проверь код и вкладку организатора.');
        // Ошибка прямой пары не должна закрыть работающий канал до организатора.
        if (this.control && !this.control.open) this.disconnect();
      } else if (e.type === 'unavailable-id' || (!this.startup && peer.destroyed && !this.state)) this.fail('Нет связи с PeerJS. Попробуй подключиться заново.');
    });
  }
  send(c, m) {
    if (!c?.open) return false;
    try {
      if (m.t === 'frame' && !m.still) return sendSnapshot(c, m);
      c.send(m);
      return true;
    } catch { return false; }
  }
  probe(c) {
    if (!c?.open || !c.quality) return;
    const ping = c.quality.probe(c.pingInterval);
    if (ping) this.send(c, ping);
  }
  telemetry(c, m) {
    if (m.t === 'ping') this.send(c, c.quality.pong(m));
    else if (m.t === 'pong') c.quality.sample(m);
    else return false;
    return true;
  }
  // При ретрансляции измеряется только собственный участок до организатора.
  connection(bout, watching) {
    const s = this.state;
    const source = bout.pair[Bracket.hostSide(s.tree.players, bout)];
    const other = watching ? source : bout.pair.find(id => id !== s.me);
    const bot = s.tree.players[other].bot;
    if (this.owner) {
      if (bot) return { label:'Бот на устройстве' };
      const peer = [...this.links.values()].find(p => p.id === other);
      return { label:watching ? 'До игрока' : 'До соперника', quality:peer?.c?.quality };
    }
    if (!watching && this.direct?.open) return { label:'До соперника', quality:this.direct.quality };
    return { label:'До организатора', quality:this.control?.quality };
  }
  dial() {
    if (this.control || !this.peer.open || this.closed) return;
    const c = this.peer.connect(this.address, { serialization:'json', reliable:true, metadata:this.profile });
    if (!c) return;
    this.control = c;
    this.last = Date.now();
    const lost = () => {
      if (this.control !== c || this.closed) return;
      this.control = null;
      c.close();
      if (!this.deadline) {
        this.deadline = Date.now() + 30000;
        this.hooks.wait('Восстанавливаем связь с организатором…');
      }
    };
    const receive = m => {
      if (c !== this.control || this.closed || !m) return;
      this.last = Date.now();
      if (this.telemetry(c, m)) return;
      if (m.t === 'bye') this.fail('Организатор закрыл турнир.');
      if (m.t === 'full') this.fail('Состав уже собран. Можно войти зрителем.', true);
      if (m.t === 'state') {
        this.deadline = 0;
        this.retriedAfterSleep = false;
        this.receiveState(m);
      }
      if (m.t === 'frame' || m.t === 'keys') this.receivePlay(m);
    };
    c.on('open', () => { openLink(c, receive); });
    c.on('data', receive);
    c.on('close', lost);
    c.on('error', lost);
    this.disconnect = lost;
  }
  accept(c) {
    const peer = this.peer;
    const { token, name, fighter } = c.metadata;
    if (typeof token !== 'string' || token.length !== 24) return c.close();
    const lost = () => {
      const member = this.links.get(token);
      if (this.closed || member?.c !== c) return;
      this.awake();
      member.c = null;
      member.until = Date.now() + 30000;
      if (member.id >= 0) this.tree.lost(member.id);
      c.close();
      if (!this.deadline) this.publish();
    };
    c.on('open', () => {
      if (this.closed || peer !== this.peer || peer.destroyed) return c.close();
      this.awake();
      let member = this.links.get(token);
      // После сна событие open может опередить таймер, который освобождает место.
      if (member?.until && member.until <= Date.now()) {
        this.remove(token, member);
        member = null;
      }
      if (!member) {
        const id = fighter === null ? -1 : this.tree.add(name, fighter);
        if (id < 0 && fighter !== null) {
          this.send(c, { t:'full' });
          setTimeout(() => c.close(), 500);
          return;
        }
        member = { id, watch:null };
        this.links.set(token, member);
      }
      openLink(c, receive);
      const old = member.c;
      Object.assign(member, { c, last:Date.now(), until:0, lost });
      old?.close();
      if (member.id >= 0) this.tree.returned(member.id);
      this.publish();
    });
    const receive = m => {
      const member = this.links.get(token);
      if (this.closed || member?.c !== c || !m) return;
      this.awake();
      member.last = Date.now();
      if (this.telemetry(c, m)) return;
      if (m.t === 'heartbeat') this.send(c, { t:'heartbeat' });
      else if (m.t === 'bye') this.remove(token, member);
      else this.route(member, m);
    };
    c.on('data', receive);
    c.on('close', lost);
    c.on('error', lost);
  }
  remove(token, member) {
    this.links.delete(token);
    this.tree.drop(member.id);
    member.c?.close();
    this.publish();
  }
  // После сна организатора сообщения могут прийти раньше таймера, поэтому часы сверяем и там.
  awake(now = Date.now()) {
    const gap = now - this.clock;
    this.clock = now;
    if (this.owner && gap > 5000) this.tree.slept(gap);
  }
  tick(now = Date.now()) {
    if (this.closed) return;
    this.awake(now);
    this.hooks.second?.();
    const woke = now - this.lastTick > 5000;
    if (woke && this.owner && this.state && !this.deadline) this.publish();
    this.lastTick = now;
    const silent = (c, last, limit = 9500) => (LinkQuality.idleMs?.(c, last, now, woke) ?? now - last) > limit;
    // После потери PeerJS восстанавливаем прежнюю регистрацию. Сетку не создаём заново.
    if (this.owner && this.state && this.peer.destroyed && !this.deadline) {
      this.deadline = now + 20000;
      // Не ждём запоздалых событий close и не продлеваем срок тем, кто уже был вне сети.
      for (const p of this.links.values()) if (p.c) p.lost();
      this.hooks.wait('Восстанавливаем прежнюю ссылку на турнир…');
    } else if (woke && this.deadline && !this.retriedAfterSleep && this.state) {
      this.retriedAfterSleep = true;
      this.deadline = now + (this.owner ? 20000 : 30000);
    }
    const opening = this.state ? 9500 : PeerStart.openingLimit(this, this.control, 9500);
    if (this.deadline && now > this.deadline) {
      if (this.startup) return this.fail(PeerStart.failure);
      if (!this.state && this.answered) return this.fail(PeerStart.noRoute);
      return this.fail('Не удалось подключиться к турниру. Проверь сеть.');
    }
    if (this.startup) return this.startup.retry(this, now, this.register);
    if (this.state && this.peer.destroyed) {
      if (!this.owner) {
        // Закрытие старых каналов может запоздать. Сохраняем токен места и срок возврата.
        this.disconnect?.();
        this.direct?.close();
        this.direct = null;
        this.pairKey = '';
      }
      return this.register();
    }
    if (this.peer.disconnected && !this.peer.destroyed) {
      try { this.peer.reconnect(); } catch { /* следующий цикл */ }
    }
    // WebRTC может долго считать канал открытым, хотя пакеты уже не приходят.
    if (this.direct && !this.deadline && this.control?.open && silent(this.direct, this.lastDirect, 3500)) {
      const stalled = this.direct;
      this.direct = null;
      stalled.close();
    } else this.probe(this.direct);
    if (this.owner) {
      for (const [k,p] of this.links) {
        if (p.until && p.until <= now) this.remove(k,p);
        else if (p.c && silent(p.c, p.last)) p.lost();
        else this.probe(p.c);
      }
      const here = [...this.links.values()].filter(p => p === this.self || p.c).map(p => p.id);
      if (!this.deadline && this.tree.expire(here, now)) this.publish();
    } else if (!this.control) this.dial();
    else if (silent(this.control, this.last, opening) || (this.state && LinkQuality.unanswered(this.control, now - this.last))) this.disconnect();
    else {
      this.probe(this.control);
      // Старый организатор знает только heartbeat.
      if (this.control.quality?.rtt == null) this.send(this.control, { t:'heartbeat' });
    }
  }
  publish() {
    const matches = this.tree.rounds.flat();
    const members = [...this.links.values()];
    for (const p of members) {
      if (p !== this.self && !p.c) continue;
      const bout = matches.find(m => m.live && m.pair.includes(p.id));
      if (bout || !matches.some(m => m.live && m.id === p.watch)) p.watch = null;
    }
    const lobbyViewers = matches.length ? undefined : members.filter(q => q.id < 0 && !q.until).length;
    const viewers = members.filter(q => q.watch != null && !q.until);
    for (const p of members) {
      if (p !== this.self && !p.c) continue;
      const bout = matches.find(m => m.live && m.pair.includes(p.id));
      const other = bout && members.find(q => q !== p && bout.pair.includes(q.id));
      const msg = { t:'state', now:Date.now(), tree:this.tree, me:p.id, watching:p.watch,
        lobbyViewers, viewers:viewers.length,
        stream:!!bout && viewers.some(q => q.watch === bout.id),
        direct:p === this.self ? null : other?.c?.peer };
      if (p === this.self) this.receiveState(JSON.parse(JSON.stringify(msg)));
      else this.send(p.c, msg);
    }
  }
  receiveState(m) {
    this.state = m;
    const bout = m.tree.rounds.flat().find(b => b.live && b.pair.includes(m.me));
    const key = bout && m.direct ? bout.id + '/' + m.direct : '';
    if (this.pairKey !== key) {
      this.pairKey = key;
      this.direct?.close();
      this.direct = null;
      if (key && bout.pair[1] === m.me) {
        const c = this.peer.connect(m.direct, { serialization:'json', reliable:true, metadata:{ kind:'pair', id:bout.id } });
        if (c) this.pairChannel(c);
      }
    }
    this.hooks.state(m);
  }
  pairChannel(c) {
    // Открытие канала может опередить сообщение с сеткой на несколько кадров.
    const authorize = () => {
      if (this.closed || !this.pairKey || this.pairKey !== c.metadata.id + '/' + c.peer) return c.close();
      this.direct = c;
      this.lastDirect = Date.now();
      openLink(c, receive);
    };
    c.on('open', authorize);
    const receive = m => {
      if (this.direct !== c || !m) return;
      this.lastDirect = Date.now();
      if (!this.telemetry(c, m) && m.id === c.metadata.id) this.receivePlay(m);
    };
    c.on('data', receive);
    const lost = () => { if (this.direct === c) this.direct = null; };
    c.on('error', lost);
    c.on('close', lost);
  }
  receivePlay(m) {
    const s = this.state;
    const b = s?.tree.rounds.flat().find(x => x.live && x.id === m.id);
    if (!b || this.deadline) return;
    if (m.t === 'frame' && (b.pair[1] === s.me || s.watching === b.id)) this.hooks.frame(m);
    if (m.t === 'keys' && b.pair[0] === s.me) this.hooks.keys(m);
  }
  play(m, broadcast = false) {
    if (this.deadline || this.closed) return;
    const direct = this.send(this.direct, m);
    // null — канал перегружен, устаревающий кадр пропускаем и на запасном пути.
    if (direct === false) return this.command({ ...m, direct:false, broadcast });
    if (broadcast && this.state.stream) this.command({ ...m, direct:true, broadcast });
    return direct;
  }
  route(p, m) {
    if (m.t === 'bots') {
      if (p === this.self && this.tree.setBots(m.value)) this.publish();
    } else if (m.t === 'watch') {
      const bout = this.tree.match(m.id);
      if (this.tree.rounds.flat().some(b => b.live && b.pair.includes(p.id))) return;
      p.watch = bout?.live ? bout.id : null;
      this.publish();
    } else if (m.t === 'frame' || m.t === 'keys') {
      const b = this.tree.match(m.id);
      if (!b?.live) return;
      const side = m.t === 'frame' ? Bracket.hostSide(this.tree.players, b) : 1;
      if (b.pair[side] !== p.id || (m.t === 'keys' && this.tree.players[b.pair[0]].bot)) return;
      let delivered = false;
      for (const q of this.links.values()) {
        const target = !m.direct && q.id === b.pair[1-side];
        if (!target && !(m.t === 'frame' && m.broadcast && q.watch === b.id)) continue;
        if (q === this.self) this.receivePlay(m);
        else if (this.send(q.c, m) && target) delivered = true;
      }
      return delivered;
    } else if ((m.t === 'start' && p === this.self && this.tree.start()) || this.tree.action(p.id, m)) {
      this.publish();
    }
  }
  command(msg) {
    if (this.closed) return;
    if (this.owner) { this.awake(); return this.route(this.self, msg); }
    return this.send(this.control, msg);
  }
  fail(msg, full = false) {
    if (this.closed) return;
    this.close(); this.hooks.fail(msg, full);
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.timer);
    if (this.owner) for (const p of this.links.values()) this.send(p.c, { t:'bye' });
    else this.send(this.control, { t:'bye' });
    setTimeout(() => this.peer?.destroy(), 250);
  }
}
