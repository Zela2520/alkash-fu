// Сетку меняет только организатор. Номер места (0…31) живёт до конца турнира.
// В паре null означает, что предыдущий бой ещё не окончен, -1 — пустую ветку.
'use strict';
class Bracket {
  static sizes = [4, 8, 16, 32];
  static PATIENCE = 90000;
  static GRACE = 10000;
  static LIMIT = 180000;
  static RETURN = 30000;
  static autoScore() {
    const leftWins = Math.random() < .5, loser = Math.random() < .45 ? 1 : 0;
    return leftWins ? [2, loser] : [loser, 2];
  }
  // В смешанной паре состояние боя и итог присылает человек с любой стороны.
  static hostSide(players, match) { return players[match.pair[0]]?.bot ? 1 : 0; }
  // Бой стоит из-за этой стороны: пауза или не нажато «В бой».
  static idle(m, side) { return m.live ? m.paused[side] : !m.ready[side]; }
  // Сколько мс ждать соперника, пока бой стоит из-за него одного. null — забрать победу нельзя.
  static claimIn(players, m, side, now) {
    const other = 1 - side;
    // Старый организатор срок не присылает.
    if (!m.held || !m.since || m.winner != null || m.pair.includes(null) || !Bracket.idle(m, other) || Bracket.idle(m, side) ||
        players[m.pair[side]].bot || m.pair.some(id => players[id].away)) return null;
    return Math.max(0, Bracket.PATIENCE - m.held[other] - (now - m.since));
  }
  static title(count) {
    return ({ 16: '1/16 финала', 8: '1/8 финала', 4: 'Четвертьфинал', 2: 'Полуфинал', 1: 'Финал' })[count];
  }
  // Финал всегда во дворе, остальные этапы переезжают.
  static place(count) { return ['yard','station','market'][Math.log2(count) % 3]; }
  constructor(size) {
    if (!Bracket.sizes.includes(size)) throw Error('size');
    this.size = size;
    this.players = Array(size).fill(null);
    this.rounds = [];
  }
  add(name, fighter) {
    if (this.rounds.length || !Number.isInteger(fighter) || !CHARS[fighter]) return -1;
    const id = this.players.findIndex(p => !p || p.bot);
    if (id < 0) return -1;
    this.players[id] = { name:this.nickname(name, id), fighter };
    return id;
  }
  nickname(name, id) {
    let nick = typeof name === 'string' ? name.trim().replace(/[\x00-\x1f\u202a-\u202e]/g, '').slice(0, 16) : '';
    if (!nick) nick = 'Игрок ' + (id + 1);
    const base = nick.slice(0, 12);
    for (let n = 2; this.players.some((p,i) => i !== id && p?.name === nick); n++) nick = base + ' #' + n;
    return nick;
  }
  setBots(fill) {
    if (this.rounds.length || typeof fill !== 'boolean') return false;
    const offset = Math.floor(Math.random() * CHARS.length);
    this.players.forEach((p, id) => {
      if (fill && !p) {
        const fighter = (offset + id) % CHARS.length;
        this.players[id] = { name:this.nickname('Бот ' + (id + 1), id), fighter, bot:true };
      } else if (!fill && p?.bot) this.players[id] = null;
    });
    return true;
  }
  start() {
    if (this.rounds.length || this.players.some(p => !p || p.away)) return false;
    if (this.players.every(p => p.bot)) return false;
    const order = this.players.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    // При двух игроках они могут встретиться только в финале.
    const humans = order.filter(i => !this.players[i].bot);
    if (humans.length === 2) {
      const a = order.indexOf(humans[0]), b = order.indexOf(humans[1]), half = order.length / 2;
      if ((a < half) === (b < half)) {
        const j = (a < half ? half : 0) + Math.floor(Math.random() * half);
        [order[b], order[j]] = [order[j], order[b]];
      }
    }
    let id = 0;
    for (let n = this.size / 2; n >= 1; n /= 2) {
      this.rounds.push(Array.from({ length:n }, (_, i) => ({
        id:id++, pair:n === this.size / 2 ? order.slice(i*2, i*2+2) : [null,null],
        ready:[false,false], live:false, paused:[false,false], held:[0,0], since:0, spare:[3,3], left:Bracket.LIMIT, due:0, extra:3, winner:null
      })));
    }
    this.advance();
    return true;
  }
  match(id) { return this.rounds.flat().find(m => m.id === id); }
  // Передаём победителей вверх, включая технические победы после выхода.
  advance() {
    for (let r = 0; r < this.rounds.length; r++) {
      this.rounds[r].forEach((m, i) => {
        if (m.pair.includes(null)) return;
        if (m.winner === null) {
          const left = m.pair.filter(id => id >= 0 && !this.players[id].out);
          if (left.length === 2) {
            m.pair.forEach((id, side) => { if (this.players[id].bot) m.ready[side] = true; });
            if (!left.every(id => this.players[id].bot)) return;
            m.score = Bracket.autoScore();
            m.winner = m.pair[m.score.indexOf(2)];
          } else m.winner = left[0] ?? -1;
          m.live = false;
        }
        const next = this.rounds[r+1]?.[i >> 1];
        if (next) next.pair[i % 2] = m.winner;
      });
    }
  }
  drop(id) {
    if (!this.players[id]) return;
    if (!this.rounds.length) {
      this.players[id] = null;
      if (this.players.some(p => p?.bot)) this.setBots(true);
    } else {
      this.players[id].out = true;
      this.advance();
    }
  }
  // held — сколько мс бой уже стоял из-за одной этой стороны, since — с какого времени досчитывать.
  // Снятие паузы счёт не обнуляет, иначе частой паузой можно держать турнир без конца.
  settle(m, now) {
    const idle = [0,1].map(side => Bracket.idle(m, side));
    if (m.since && idle[0] !== idle[1] && !m.pair.some(id => this.players[id].away)) m.held[idle[0] ? 0 : 1] += now - m.since;
    m.since = now;
  }
  current(id) { return this.rounds.flat().find(m => m.winner === null && m.pair.includes(id) && !m.pair.includes(null)); }
  // Счёт исчерпан — даём ещё несколько секунд на ответ, но не больше трёх раз за бой.
  spare(m, side) {
    const most = Bracket.PATIENCE - Bracket.GRACE;
    if (m.held[side] > most && m.spare[side]-- > 0) m.held[side] = most;
  }
  // Часы организатора стояли: его сон никому в срок не засчитываем.
  slept(ms) {
    for (const m of this.rounds.flat()) {
      if (m.since) m.since += ms;
      if (m.due) m.due += ms;
    }
  }
  halt(m, now) {
    if (m.due) m.left = Math.max(0, m.due - now);
    if (m.left < Bracket.RETURN && m.extra-- > 0) m.left = Bracket.RETURN;
    m.due = 0;
  }
  // Бой стоит из-за всех своих живых, а кто-то на связи уже прошёл дальше и ждёт пару:
  // после срока закрываем такой бой сами.
  // due — когда закроем, left — сколько осталось, если отсчёт остановлен.
  expire(here, now = Date.now()) {
    const waiting = this.rounds.flat().some(m => m.winner === null && m.pair.includes(null) && m.pair.some(id => id >= 0 && here.includes(id)));
    let changed = false;
    for (const m of this.rounds.flat()) {
      if (m.winner !== null || m.pair.includes(null)) continue;
      const stuck = m.pair.every((id, side) => this.players[id].bot || (!this.players[id].away && Bracket.idle(m, side))) && waiting;
      if (stuck === !!m.due && !(stuck && m.due <= now)) continue;
      changed = true;
      if (!stuck) this.halt(m, now);
      else if (!m.due) m.due = now + m.left;
      else {
        m.live = false; m.due = 0;
        m.winner = m.pair.find(id => this.players[id].bot) ?? -1;
      }
    }
    if (changed) this.advance();
    return changed;
  }
  lost(id, now = Date.now()) {
    const m = this.current(id);
    if (m) { this.settle(m, now); this.halt(m, now); }
    this.players[id].away = true;
  }
  // Без связи снять паузу нельзя: это время не считаем и оставляем запас на возвращение.
  returned(id, now = Date.now()) {
    const m = this.current(id), side = m?.pair.indexOf(id);
    if (m) {
      this.settle(m, now);
      this.spare(m, side);
    }
    this.players[id].away = false;
  }
  action(id, msg, now = Date.now()) {
    const m = this.match(msg.id);
    const player = this.players[id];
    if (!m || m.winner !== null || !player || player.bot || player.out || player.away) return false;
    const side = m.pair.indexOf(id);
    if (side < 0 || m.pair.includes(null)) return false;
    if (msg.t === 'ready' && !m.live && typeof msg.value === 'boolean') {
      if (m.pair.some(i => this.players[i].away)) return false;
      this.settle(m, now);
      m.ready[side] = msg.value;
      m.live = m.ready.every(Boolean);
      if (m.live) Object.assign(m, { held:[0,0], spare:[3,3], left:Bracket.LIMIT, due:0, extra:3 });
    } else if (msg.t === 'pause' && m.live && typeof msg.value === 'boolean') {
      this.settle(m, now);
      if (msg.value && !m.paused[side]) this.spare(m, side);
      m.paused[side] = msg.value;
    } else if (msg.t === 'claim') {
      if (Bracket.claimIn(this.players, m, side, now) !== 0) return false;
      m.live = false;
      m.winner = id;
      this.advance();
    } else if (msg.t === 'giveup') {
      m.live = false;
      m.winner = m.pair[1-side];
      this.advance();
    } else if (msg.t === 'result' && m.live && side === Bracket.hostSide(this.players, m)) {
      const s = msg.score;
      if (!Array.isArray(s) || s.length !== 2 || !s.every(n => [0,1,2].includes(n)) ||
          Math.max(...s) !== 2 || Math.min(...s) === 2) return false;
      m.live = false;
      m.score = [...s];
      m.winner = m.pair[s.indexOf(2)];
      this.advance();
    } else return false;
    return true;
  }
}
