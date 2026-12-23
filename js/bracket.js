// Сетку меняет только организатор. Номер места (0…31) живёт до конца турнира.
// В паре null означает, что предыдущий бой ещё не окончен, -1 — пустую ветку.
'use strict';
class Bracket {
  static sizes = [4, 8, 16, 32];
  static title(count) {
    return ({ 16: '1/16 финала', 8: '1/8 финала', 4: 'Четвертьфинал', 2: 'Полуфинал', 1: 'Финал' })[count];
  }
  constructor(size) {
    if (!Bracket.sizes.includes(size)) throw Error('size');
    this.size = size;
    this.players = Array(size).fill(null);
    this.rounds = [];
  }
  add(name, fighter) {
    if (this.rounds.length || !Number.isInteger(fighter) || !CHARS[fighter]) return -1;
    const id = this.players.indexOf(null);
    if (id < 0) return -1;
    let nick = typeof name === 'string' ? name.trim().replace(/[\x00-\x1f\u202a-\u202e]/g, '').slice(0, 16) : '';
    if (!nick) nick = 'Игрок ' + (id + 1);
    const base = nick.slice(0, 12);
    for (let n = 2; this.players.some(p => p?.name === nick); n++) nick = base + ' #' + n;
    this.players[id] = { name:nick, fighter };
    return id;
  }
  start() {
    if (this.rounds.length || this.players.some(p => !p || p.away)) return false;
    const order = this.players.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    let id = 0;
    for (let n = this.size / 2; n >= 1; n /= 2) {
      this.rounds.push(Array.from({ length:n }, (_, i) => ({
        id:id++, pair:n === this.size / 2 ? order.slice(i*2, i*2+2) : [null,null],
        ready:[false,false], live:false, paused:[false,false], winner:null
      })));
    }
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
          if (left.length === 2) return;
          m.winner = left[0] ?? -1;
          m.live = false;
        }
        const next = this.rounds[r+1]?.[i >> 1];
        if (next) next.pair[i % 2] = m.winner;
      });
    }
  }
  drop(id) {
    if (!this.players[id]) return;
    if (!this.rounds.length) this.players[id] = null;
    else {
      this.players[id].out = true;
      this.advance();
    }
  }
  action(id, msg) {
    const m = this.match(msg.id);
    if (!m || m.winner !== null || !this.players[id] || this.players[id].out || this.players[id].away) return false;
    const side = m.pair.indexOf(id);
    if (side < 0 || m.pair.includes(null)) return false;
    if (msg.t === 'ready' && !m.live && typeof msg.value === 'boolean') {
      if (m.pair.some(i => this.players[i].away)) return false;
      m.ready[side] = msg.value;
      m.live = m.ready.every(Boolean);
    } else if (msg.t === 'pause' && m.live && typeof msg.value === 'boolean') {
      m.paused[side] = msg.value;
    } else if (msg.t === 'giveup') {
      m.live = false;
      m.winner = m.pair[1-side];
      this.advance();
    } else if (msg.t === 'result' && m.live && side === 0) {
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
