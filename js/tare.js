// «Сдача тары»: бонусный раунд «Ночи». С балконов летит пустая посуда, её ловят наперегонки.
'use strict';

const Tare = {
  TIME: 20, EVERY: .62, KINDS: ['beer', 'beer', 'wine', 'vodka'], got: [0, 0], left: 0, next: 0, end: 0, down: [false, false], onDone() { },
  get active() { return G.o.mode === 'tare'; },
  begin() { this.got = [0, 0]; this.down = [false, false]; this.left = this.TIME; this.next = this.end = 0; G.items = []; for (const f of G.f) f.item = null; G.f[1].read = this.bot(1, G.o.lazy); this.paint(); },
  paint() { G.o.score = true; G.o.tag = `Ты ${this.got[0]} : ${this.got[1]} Бот`; },
  step(dt) {
    if (!this.active || G.phase !== 'fight') return;
    G.drop = G.jetWait = 9; G.clock = Math.max(.1, this.left); // своя посуда вместо посылок, раунд закрываем сами
    for (const f of G.f) f.hp = f.ghost = f.ch.hp;
    if (this.end > 0) { if ((this.end -= dt) <= 0) { G.phase = 'over'; this.onDone(this.got); } return; }
    if ((this.next -= dt) <= 0) { this.next = this.EVERY; G.items.push({ type: pick(this.KINDS), empty: true, x: rnd(-600, 600), y: -760, vx: 0, vy: rnd(330, 430), rot: Math.PI / 2, bag: true }); }
    G.f.forEach((f, k) => { // сбили с ног — одну выронил
      const fell = f.st === 'air'; if (fell && !this.down[k] && this.got[k]) { this.got[k]--; G.pop(f.x, f.y - 280, '−1', '#ff8a6a', 34); G.shards(f.x, f.y - 120, '#7a4418', 8); Snd.play('glass'); } this.down[k] = fell;
    });
    G.items = G.items.filter(i => {
      if (!i.empty) return true;
      const near = G.f.filter(f => !['air', 'down', 'getup', 'pass'].includes(f.st) && Math.abs(i.x - f.x) < 62 && i.y > f.y - 235).sort((a, b) => Math.abs(i.x - a.x) - Math.abs(i.x - b.x))[0];
      if (near) { this.got[near.side]++; Snd.play('pick'); G.pop(i.x, near.y - 285, '+1', near.side ? '#8fd3ee' : '#ffcf4a', 34); return false; }
      if (!i.rest) return true;
      G.shards(i.x, -6, ITEMS[i.type].glass, 10); Snd.play('glass'); return false;
    });
    this.paint();
    if ((this.left -= dt) <= 0) { this.end = 1.1; Snd.play('gong'); G.items = G.items.filter(i => !i.empty); G.pop(0, -430, 'Приём окончен!', '#ffcf4a', 54); }
  },
  // бежит к бутылке, до которой успевает; lazy — доля времени, когда зевает
  bot(side, lazy = .3) {
    let wait = 0, goal = null, nap = false;
    return () => {
      const o = nope(), f = G.f[side], foe = G.f[1 - side];
      if (--wait <= 0) {
        wait = 14; nap = Math.random() < lazy;
        goal = G.items.filter(i => i.empty && Math.abs(i.x - f.x) < 60 + (-200 - i.y) / i.vy * 330).sort((a, b) => b.y - a.y)[0] || null;
      }
      if (nap || !goal) return o;
      const dx = goal.x - f.x; if (Math.abs(dx) > 26) o[dx > 0 ? 'r' : 'l'] = true;
      if (Math.abs(foe.x - f.x) < 110 && Math.sign(foe.x - f.x) === f.dir && Math.random() < .02) o.L = true;
      return o;
    };
  }
};
