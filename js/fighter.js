// Боец: приёмы, состояния, опьянение, бот.
'use strict';

const GRAV = 2500;
const STAGES = [
  [0, 'Трезв', '#b9c4c9'], [.35, 'Навеселе', '#f0d37a'], [1, 'Поддатый', '#f0b040'], [1.6, 'Пьяный мастер', '#f58a32'],
  [3, 'В дрова', '#ea5a3c'], [4, 'Белочка', '#d23a78']
];
const stageOf = b => { let r = STAGES[0]; for (const s of STAGES) if (b >= s[0]) r = s; return r; };

/* keys: [время, поза, мимика]; hit: окно удара; reach/y/h: зона; kb/up: отброс; knock: валит с ног */
const MV = {
  jab: { dur: .29, hit: [.07, .14], dmg: 5, reach: 100, y: -172, h: 70, kb: 130, stun: .28, vx: 70, next: 'cross', snd: 'whoosh', keys: [[.05, P({ lean: -.02, hFx: 14, hFy: 2, hBx: 34, hBy: -4 }), 'a'], [.09, P({ hx: 12, lean: .24, fFx: 52, hFx: 92, hFy: -8, hBx: 10, hBy: 14 }), 'a'], [.16, P({ hx: 12, lean: .24, fFx: 52, hFx: 90, hFy: -6, hBx: 10, hBy: 14 }), 'a'], [.29, POSE.guard]] },
  cross: { dur: .31, hit: [.08, .15], dmg: 6, reach: 106, y: -168, h: 70, kb: 140, stun: .3, vx: 130, next: 'round', snd: 'whoosh', keys: [[.05, P({ hx: 4, lean: 0, hBx: -10, hBy: 6, hFx: 40, hFy: -10 }), 'a'], [.1, P({ hx: 20, lean: .36, fFx: 60, fBx: -40, hBx: 92, hBy: -4, hFx: 2, hFy: 20 }), 'a'], [.17, P({ hx: 20, lean: .36, fFx: 60, fBx: -40, hBx: 90, hBy: -2, hFx: 2, hFy: 20 }), 'a'], [.31, POSE.guard]] },
  round: { dur: .5, hit: [.14, .24], dmg: 9, reach: 124, y: -150, h: 100, kb: 460, up: -240, knock: true, stun: .4, vx: 110, foot: true, snd: 'bigwhoosh', keys: [[.09, P({ hx: 4, lean: -.12, fFx: 22, fFy: -58, fBx: -8, hFx: 30, hFy: -30, hBx: -30, hBy: 0, aF: .2 }), 'a'], [.16, P({ hx: 6, hy: -6, lean: -.55, hd: .4, fFx: 118, fFy: -160, fBx: -6, aF: -.9, hFx: -20, hFy: 34, hBx: -44, hBy: -6 }), 'a'], [.27, P({ hx: 6, hy: -6, lean: -.5, hd: .4, fFx: 114, fFy: -152, fBx: -6, aF: -.9, hFx: -20, hFy: 34, hBx: -44, hBy: -6 }), 'a'], [.5, POSE.guard]] },
  // лёгкий на ходу — прямой удар ногой с шага
  front: { dur: .42, hit: [.12, .21], dmg: 7, reach: 128, y: -110, h: 80, kb: 330, stun: .34, vx: 170, foot: true, snd: 'whoosh', keys: [[.08, P({ hx: 2, lean: -.05, fFx: 26, fFy: -78, fBx: -10, aF: -.2, hFx: 36, hFy: -20, hBx: 20, hBy: -14 }), 'a'], [.14, P({ hx: 14, hy: -2, lean: -.34, hd: .25, fFx: 126, fFy: -98, fBx: -10, aF: -1.2, hFx: 24, hFy: 16, hBx: -30, hBy: 8 }), 'a'], [.23, P({ hx: 14, hy: -2, lean: -.34, hd: .25, fFx: 122, fFy: -94, fBx: -10, aF: -1.2, hFx: 24, hFy: 16, hBx: -30, hBy: 8 }), 'a'], [.42, POSE.guard]] },
  sweep: { dur: .46, hit: [.13, .23], dmg: 7, reach: 124, y: -26, h: 56, kb: 120, up: -330, knock: true, low: true, stun: .4, foot: true, snd: 'whoosh', keys: [[.08, P({ hy: 50, lean: .3, fFx: -14, fBx: -30, hFx: 20, hFy: 40, hBx: -20, hBy: 50 }), 'a'], [.15, P({ hx: -4, hy: 60, lean: -.5, hd: .4, fFx: 122, fFy: -4, fBx: -24, aF: -.5, hFx: 46, hFy: -6, hBx: -44, hBy: 66 }), 'a'], [.26, P({ hx: -4, hy: 60, lean: -.5, hd: .4, fFx: 118, fFy: -4, fBx: -24, aF: -.5, hFx: 46, hFy: -6, hBx: -44, hBy: 66 }), 'a'], [.46, POSE.crouch]] },
  airkick: { dur: .42, hit: [.07, .28], dmg: 8, reach: 112, y: -90, h: 100, kb: 300, up: -160, stun: .34, foot: true, air: true, snd: 'whoosh', keys: [[.07, P({ lean: -.3, fFx: 104, fFy: -84, fBx: -4, fBy: -56, aF: -.7, aB: .9, hFx: 40, hFy: -34, hBx: -50, hBy: -20 }), 'a'], [.3, P({ lean: -.3, fFx: 104, fFy: -84, fBx: -4, fBy: -56, aF: -.7, aB: .9, hFx: 40, hFy: -34, hBx: -50, hBy: -20 }), 'a'], [.42, POSE.fall]] },
  tornado: { dur: .78, hit: [.32, .46], dmg: 15, reach: 128, y: -150, h: 110, kb: 640, up: -430, knock: true, heavy: true, stun: .5, foot: true, hop: [.14, -430, 190], snd: 'bigwhoosh', cost: 16, keys: [[.14, P({ hy: 38, lean: .3, hFx: -30, hFy: 30, hBx: -44, hBy: 14 }), 'a'], [.26, P({ hy: -4, lean: -.1, spin: 3.6, fFx: 20, fFy: -66, fBx: -8, fBy: -20, hFx: 50, hFy: -40, hBx: -50, hBy: -40 }), 'a'], [.36, P({ hy: -4, lean: -.6, hd: .4, spin: TAU, fFx: 120, fFy: -136, fBx: -10, fBy: -44, aF: -.9, aB: .9, hFx: -26, hFy: 24, hBx: -56, hBy: -16 }), 'a'], [.52, P({ hy: -4, lean: -.6, hd: .4, spin: TAU, fFx: 116, fFy: -126, fBx: -10, fBy: -30, aF: -.9, aB: .6, hFx: -26, hFy: 24, hBx: -56, hBy: -16 }), 'a'], [.78, P({ spin: TAU })]] },
  palms: { dur: .68, hit: [.25, .37], dmg: 14, reach: 118, y: -152, h: 100, kb: 780, up: -260, knock: true, heavy: true, stun: .5, lunge: [.2, 640], fx: 'ring', snd: 'bigwhoosh', cost: 16, open: true, keys: [[.18, P({ hx: -18, hy: 22, lean: -.16, fFx: 30, fBx: -48, hFx: -20, hFy: 26, hBx: -12, hBy: 34 }), 'a'], [.26, P({ hx: 32, hy: 18, lean: .4, fFx: 86, fBx: -56, hFx: 88, hFy: -12, hBx: 84, hBy: 12, aB: .3 }), 'a'], [.44, P({ hx: 32, hy: 18, lean: .4, fFx: 86, fBx: -56, hFx: 86, hFy: -12, hBx: 82, hBy: 12, aB: .3 }), 'a'], [.68, POSE.guard]] },
  upper: { dur: .8, hit: [.17, .36], dmg: 14, reach: 108, y: -120, h: 300, kb: 170, up: -900, knock: true, heavy: true, stun: .5, hop: [.16, -640, 110], snd: 'bigwhoosh', cost: 16, keys: [[.13, P({ hy: 50, lean: .4, hFx: 10, hFy: 62, hBx: 20, hBy: 10 }), 'a'], [.22, P({ hx: 8, hy: -6, lean: -.12, hd: -.3, fFx: 26, fFy: -70, fBx: -12, fBy: -4, aB: .9, hFx: 40, hFy: -84, hBx: -16, hBy: 36 }), 'a'], [.5, P({ hx: 8, hy: -6, lean: -.12, hd: -.3, fFx: 26, fFy: -56, fBx: -14, fBy: -10, aB: .9, hFx: 36, hFy: -82, hBx: -16, hBy: 36 }), 'a'], [.8, POSE.guard]] },
  dive: { dur: 1.2, hit: [.12, 1.1], dmg: 13, reach: 92, y: -50, h: 110, kb: 420, up: -300, knock: true, heavy: true, stun: .45, foot: true, air: true, dive: true, snd: 'bigwhoosh', cost: 14, keys: [[.11, P({ lean: .3, fFx: 24, fFy: -70, fBx: -6, fBy: -60, hFx: 50, hFy: -50, hBx: -50, hBy: -50 }), 'a'], [.17, P({ rot: -.25, lean: -.25, hd: .3, fFx: 66, fFy: -14, fBx: -4, fBy: -58, aF: .5, aB: 1, hFx: -20, hFy: -56, hBx: -58, hBy: -34 }), 'a'], [1.2, P({ rot: -.25, lean: -.25, hd: .3, fFx: 66, fFy: -14, fBx: -4, fBy: -58, aF: .5, aB: 1, hFx: -20, hFy: -56, hBx: -58, hBy: -34 }), 'a']] },
  breath: { dur: 1, hit: [9, 9], breath: .4, cost: 12, keys: [[.34, P({ hx: -14, hy: 6, lean: -.44, hd: -.4, hFx: 10, hFy: 48, hBx: 6, hBy: 54 }), 'b'], [.44, P({ hx: 14, hy: 12, lean: .42, hd: -.1, fFx: 60, hFx: -34, hFy: 34, hBx: -44, hBy: 24 }), 'a'], [.82, P({ hx: 14, hy: 12, lean: .42, hd: -.1, fFx: 60, hFx: -34, hFy: 34, hBx: -44, hBy: 24 }), 'a'], [1, POSE.guard]] },
  swing: { dur: .42, hit: [.13, .24], weapon: 1, y: -140, h: 130, kb: 230, stun: .34, vx: 90, snd: 'whoosh', keys: [[.09, P({ lean: -.2, hFx: -22, hFy: -46, hBx: 30, hBy: 0, w: -2.7 }), 'a'], [.17, P({ hx: 14, lean: .3, fFx: 56, hFx: 72, hFy: -6, hBx: -20, hBy: 24, w: -.05 }), 'a'], [.27, P({ hx: 14, lean: .34, fFx: 56, hFx: 62, hFy: 26, hBx: -20, hBy: 24, w: .6 }), 'a'], [.42, POSE.guard]] },
  smash: { dur: .74, hit: [.3, .42], weapon: 1.6, y: -130, h: 200, kb: 560, up: -340, knock: true, heavy: true, stun: .5, vx: 0, lunge: [.24, 420], snd: 'bigwhoosh', cost: 14, keys: [[.22, P({ hx: -14, hy: 6, lean: -.34, hd: -.1, fFx: 28, hFx: -14, hFy: -82, hBx: 6, hBy: -78, w: -2.5 }), 'a'], [.33, P({ hx: 24, hy: 22, lean: .52, fFx: 78, fBx: -50, hFx: 72, hFy: 26, hBx: 50, hBy: 34, w: .5 }), 'a'], [.5, P({ hx: 24, hy: 24, lean: .54, fFx: 78, fBx: -50, hFx: 68, hFy: 34, hBx: 48, hBy: 38, w: .7 }), 'a'], [.74, POSE.guard]] },
  stab: { dur: .27, hit: [.07, .14], weapon: 1, y: -156, h: 70, kb: 110, stun: .26, vx: 120, snd: 'whoosh', keys: [[.05, P({ lean: 0, hFx: 6, hFy: 10, w: -.1 }), 'a'], [.09, P({ hx: 18, lean: .3, fFx: 58, hFx: 90, hFy: 0, hBx: -20, hBy: 20, w: 0 }), 'a'], [.16, P({ hx: 18, lean: .3, fFx: 58, hFx: 88, hFy: 0, hBx: -20, hBy: 20, w: 0 }), 'a'], [.27, P({ w: -.3 })]] },
  lungeStab: { dur: .58, hit: [.2, .32], weapon: 1.55, y: -150, h: 90, kb: 480, up: -260, knock: true, heavy: true, stun: .5, lunge: [.17, 640], snd: 'bigwhoosh', cost: 14, keys: [[.16, P({ hx: -20, hy: 16, lean: -.14, hFx: -26, hFy: 18, hBx: 50, hBy: -10, w: 0 }), 'a'], [.22, P({ hx: 34, hy: 20, lean: .46, fFx: 90, fBx: -58, hFx: 88, hFy: 0, hBx: -40, hBy: -6, w: 0 }), 'a'], [.38, P({ hx: 34, hy: 20, lean: .46, fFx: 90, fBx: -58, hFx: 86, hFy: 0, hBx: -40, hBy: -6, w: 0 }), 'a'], [.58, P({ w: -.3 })]] },
  toss: { dur: .36, hit: [9, 9], toss: .14, snd: 'whoosh', keys: [[.1, P({ lean: -.24, hFx: -34, hFy: -52, hBx: 40, hBy: -10, w: -2.2 }), 'a'], [.16, P({ hx: 14, lean: .34, fFx: 58, hFx: 84, hFy: -20, hBx: -24, hBy: 24, w: 0 }), 'a'], [.36, POSE.guard]] },
  bonk: { dur: .5, hit: [9, 9], bonk: .22, keys: [[.12, P({ hFx: 60, hFy: -50, lean: -.06, w: -1 }), 'a'], [.22, P({ hFx: 26, hFy: -76, lean: -.1, hd: .2, w: -2.7 }), 'h'], [.3, P({ hFx: 40, hFy: -66, lean: -.14, hd: .3, w: -1.8 }), 'h'], [.5, P({ w: -.3 })]] }
};

const KEYS = ['l', 'r', 'u', 'd', 'L', 'H', 'B', 'D', 'E', 'Q'];
const nope = () => { const o = {}; for (const k of KEYS) o[k] = false; return o; };

class Fighter {
  constructor(ch, side, read) { this.ch = ch; this.side = side; this.read = read; this.wins = 0; this.stats = { drunk: 0, hits: 0, combo: 0, broke: 0, dmg: 0 }; this.reset(); }
  reset() {
    Object.assign(this, {
      x: this.side ? 200 : -200, y: 0, vx: 0, vy: 0, dir: this.side ? -1 : 1, hp: this.ch.hp, ghost: this.ch.hp, stam: 100, bac: 0, item: null,
      st: 'idle', t: 0, mv: null, did: false, pose: P({}), face: 'n', q: [], cur: nope(), prev: nope(), buf: {}, inv: 0, combo: 0, comboT: 0,
      buffs: {}, hic: 3, inverted: 0, say: '', sayT: 0, walk: 0, flash: 0, bleed: 0, stamT: 0, dodgeCd: 0, hurtT: 0, noise: rnd(100), launched: false, parried: 0, shown: 0
    });
  }
  get eff() { return this.bac * this.ch.tol; }
  get grounded() { return this.y >= 0; }
  get free() { return this.st === 'idle' || this.st === 'crouch' || this.st === 'jump'; }
  get master() { return this.bac >= 1.6 && this.bac < 4; }
  set(st, t = 0) { this.st = st; this.t = t; this.mv = null; this.did = false; const n = v => Math.atan2(Math.sin(v), Math.cos(v)); this.pose.rot = n(this.pose.rot); this.pose.spin = n(this.pose.spin); }
  speak(s, t = 1.7) { this.say = s; this.sayT = t; }
  buffed(b) { return this.buffs[b] > 0; }
  power() { return this.ch.dmg * (1 + .11 * this.bac) * (this.buffed('pow') ? 1.35 : 1); }
  armor() { return (1 - Math.min(.05 * this.bac, .25)) * (this.buffed('armor') ? .65 : 1); }

  attack(name) {
    const m = MV[name];
    if (m.cost && this.stam < m.cost * .5) { this.flashStam = .3; return false; }
    if (m.cost) this.useStam(m.cost);
    this.set('attack'); this.mv = m; this.mvName = name; this.did = false; this.snd = false;
    this.k = m.weapon && this.item ? (ITEMS[this.item.type].slow || 1) : 1;
    if (m.vx) this.vx += this.dir * m.vx * 2.2;
    this.flags = {};
    return true;
  }
  useStam(n) { this.stam = Math.max(0, this.stam - n); this.stamT = .55; }

  update(dt, foe, G) {
    // ввод с пьяной задержкой
    this.q.push(this.read(this, foe, G));
    const lag = Math.round(clamp((this.eff - 1) * 2.3, 0, 9));
    while (this.q.length > lag + 1) this.q.shift();
    this.prev = this.cur; this.cur = Object.assign({}, this.q[0]);
    if (this.inverted > 0) { const l = this.cur.l; this.cur.l = this.cur.r; this.cur.r = l; }
    if (G.phase !== 'fight') this.cur = nope();
    for (const k of KEYS) { if (this.cur[k] && !this.prev[k]) this.buf[k] = .15; else this.buf[k] = Math.max(0, (this.buf[k] || 0) - dt); }

    this.t += dt; this.noise += dt;
    for (const k of ['inv', 'sayT', 'flash', 'dodgeCd', 'inverted', 'hurtT', 'flashStam']) this[k] = Math.max(0, (this[k] || 0) - dt);
    for (const k in this.buffs) this.buffs[k] = Math.max(0, this.buffs[k] - dt);
    this.stamT -= dt; if (this.stamT <= 0 && this.st !== 'block') this.stam = Math.min(100, this.stam + 34 * dt);
    this.ghost += (this.hp - this.ghost) * Math.min(1, dt * (this.hurtT > 0 ? 0 : 5));
    if (this.comboT > 0 && (this.comboT -= dt) <= 0) this.combo = 0;
    if (G.phase === 'fight') this.booze(dt, G);
    if (this.bleed > 0 && G.phase === 'fight') { this.bleed -= dt; this.hp = Math.max(1, this.hp - 1.8 * dt); if (Math.random() < dt * 9) G.part('drop', this.x + rnd(-14, 14), this.y - rnd(90, 160), rnd(-60, 60), rnd(-60, 20), '#b3202e'); }

    const c = this.cur, on = this.grounded, sp = 285 * this.ch.spd * (this.buffed('fast') ? 1.25 : 1);
    let target = null, rate = 17, face = 'n', drag = 11;

    if (this.st === 'idle' || this.st === 'crouch' || this.st === 'jump') {
      if (on && foe && Math.abs(foe.x - this.x) > 8) this.dir = foe.x > this.x ? 1 : -1;
      const mx = (c.r ? 1 : 0) - (c.l ? 1 : 0);
      if (this.st === 'jump') {
        this.vx += mx * sp * 4.5 * dt; this.vx = clamp(this.vx, -sp * 1.25, sp * 1.25); drag = .6;
        if (c.d && this.vy > -200) this.vy += 2600 * dt;
        target = this.vy < 60 ? POSE.jump : POSE.fall;
      } else {
        if (c.d && !mx) { if (this.st !== 'crouch') this.set('crouch'); target = POSE.crouch; }
        else if (this.st === 'crouch') this.set('idle');
        // шатает
        const sway = Math.sin(this.noise * 1.7) * Math.sin(this.noise * .63 + 2) * Math.max(0, this.eff - 1.2) * 62;
        this.vx = lerp(this.vx, mx * sp * (mx === this.dir ? 1 : .86) + (this.st === 'crouch' ? 0 : sway), Math.min(1, dt * lerp(15, 5, clamp(this.eff / 4, 0, 1))));
        drag = 0;
        if (this.st === 'idle') {
          const moving = Math.abs(this.vx) > 40; this.walk += this.vx * this.dir * dt * .034;
          const base = this.master && !this.item ? POSE.drunk : POSE.guard;
          target = Object.assign({}, base);
          if (moving) {
            const s = Math.sin(this.walk), k = Math.cos(this.walk);
            target.fFx = 8 + k * 46; target.fFy = -Math.max(0, -s) * 26; target.fBx = 8 - k * 46; target.fBy = -Math.max(0, s) * 26;
            target.aF = s < 0 ? .35 : 0; target.aB = s > 0 ? .35 : 0; target.hy = base.hy * .5 + 4 + Math.abs(k) * 6; target.lean = base.lean + .08 * Math.sign(this.vx * this.dir); target.hFx += s * 7; target.hBx -= s * 9; rate = 26;
          } else { const b = Math.sin(this.noise * 2.6); target.hy += 3 + b * 2.4; target.hFy += Math.sin(this.noise * 2.1) * 5; target.hBy += Math.cos(this.noise * 2.1) * 4; target.hFx += Math.cos(this.noise * 1.4) * 4; }
        }
      }
      this.act(foe, G, on, mx);
    } else if (this.st === 'attack') {
      target = this.runMove(dt, foe, G); rate = 46; face = this.atkFace || 'a'; drag = on ? 7 : .4;
    } else if (this.st === 'block') {
      this.vx *= Math.exp(-12 * dt); target = POSE.block; rate = 30;
      if (!c.B || this.stam <= 0) this.set('idle');
      else if (this.buf.D > 0) this.dodge(c, G);
    } else if (this.st === 'dodge') {
      const k = this.t / this.dd; drag = 0;
      if (this.dv) { target = Object.assign({}, POSE.tuck, { rot: Math.sign(this.dv * this.dir) * TAU * k, dy: on ? -Math.sin(k * Math.PI) * 6 : 0 }); this.vx = this.dv * (1 - k * .5); this.pose.rot = target.rot; if (this.dv * this.dir < 0) target.lean = .8; }
      else { target = POSE.limbo; this.vx *= .9; }
      rate = 34; face = this.master ? 'w' : 'n';
      if (k >= 1) { this.pose.rot = 0; this.set(on ? 'idle' : 'jump'); }
    } else if (this.st === 'drink') {
      const T = ITEMS[this.item.type], k = this.t / T.time; target = Object.assign({}, POSE.drink, { hd: -.35 - k * .3, w: -.62 - k * .35 }); face = 'd'; drag = 14;
      if (!this.did && k > .15) { this.did = true; Snd.play('gulp'); }
      if (k > .75 && !this.item.empty) this.swallow(G);
      if (k >= 1) this.set('idle');
    } else if (this.st === 'pickup') {
      target = POSE.pickup; rate = 30;
      if (!this.did && this.t > .09) { this.did = true; G.grab(this); }
      if (this.t > .2) this.set('idle');
    } else if (this.st === 'hit') {
      target = this.lowHit ? POSE.hitLow : POSE.hit; rate = 34; face = 'h'; drag = 6;
      if (this.t > this.stun) this.set(on ? 'idle' : 'jump');
    } else if (this.st === 'air') {
      target = POSE.air; face = 'h'; drag = .3; rate = 16;
      if (on && this.t > .06) {
        if (Math.abs(this.vy0) > 700 && !this.bounced) { this.bounced = true; this.vy = -260; this.y = -1; this.vx *= .6; }
        else { this.set('down'); }
        Snd.play('thud'); G.dust(this.x, 8); G.shake(5);
      }
    } else if (this.st === 'down') {
      target = POSE.lying; face = this.hp <= 0 ? 'x' : 'h'; drag = 7; rate = 22; this.inv = .1;
      if (this.hp > 0 && this.t > .5) { this.set('getup'); this.inv = .55; }
    } else if (this.st === 'getup') {
      target = POSE.crouch; rate = 13; this.inv = Math.max(this.inv, .1); if (this.t > .3) this.set('idle');
    } else if (this.st === 'stun') {
      target = Object.assign({}, POSE.stun, { lean: .15 + Math.sin(this.t * 7) * .16, hd: Math.sin(this.t * 7) * .4 }); face = 'z'; if (this.t > this.stun) this.set('idle');
    } else if (this.st === 'stumble') {
      const k = this.t / .55; target = Object.assign({}, POSE.hitLow, { lean: .5 * this.dv, fFx: 10 + Math.cos(this.t * 22) * 44, fBx: 10 - Math.cos(this.t * 22) * 44, hFx: 60, hFy: -30, hBx: -40, hBy: -30 }); this.vx = this.dv * this.dir * 270 * (1 - k * .5); drag = 0; face = 'h'; rate = 24; if (k >= 1) this.set('idle');
    } else if (this.st === 'pass') {
      target = this.t < .5 ? POSE.sit : POSE.lying; face = 'z'; rate = 9;
      if (this.t > this.snore) { this.snore += 1; Snd.play('snore'); G.part('zz', this.x, this.y - 60, 20, -60, '#fff6e4'); }
      for (const k of KEYS) if (this.cur[k] && !this.prev[k]) this.t += .22; // жми клавиши — проснёшься раньше
      if (this.t > 3) { this.bac = 2.4; this.set('getup'); this.inv = .8; this.speak('Где я?!'); }
    } else if (this.st === 'ko') { target = POSE.lying; face = 'x'; rate = 14; drag = 6; }
    else if (this.st === 'win') { target = Object.assign({}, POSE.crane, { hFy: -44 + Math.sin(this.t * 4) * 8, hBy: -44 - Math.sin(this.t * 4) * 8 }); face = 'w'; rate = 9; }

    // физика
    if (!this.grounded || this.vy < 0) { this.vy += GRAV * dt; }
    this.vx *= Math.exp(-drag * dt);
    this.x += this.vx * dt; this.y += this.vy * dt;
    if (this.y >= 0) {
      if (this.vy > 0) this.vy0 = this.vy; this.y = 0;
      if (this.vy > 0) { this.vy = 0; if (this.st === 'jump') { this.set('idle'); G.dust(this.x, 3); } if (this.st === 'attack' && this.mv.air) { if (this.mv.dive) { G.dust(this.x, 9); G.shake(6); Snd.play('thud'); this.set('stun'); this.stun = .16; } else this.set('idle'); } }
    }
    this.x = clamp(this.x, -ARENA, ARENA);

    if (target) { const k = 1 - Math.exp(-rate * dt); for (const i of PK) if (!(i === 'rot' && this.st === 'dodge')) this.pose[i] += (target[i] - this.pose[i]) * k; }
    if (this.st === 'attack' && this.mv && this.mvName === 'tornado') this.pose.spin = target.spin;
    if (this.hurtT > 0 && this.st !== 'ko') face = 'h';
    if (this.free && this.stats.lead) face = 'n';
    this.face = face;
  }

  act(foe, G, on, mx) {
    const b = this.buf, c = this.cur, use = k => b[k] > 0 && (b[k] = 0, true);
    if (use('D') && this.dodgeCd <= 0) return this.dodge(c, G);
    if (on) {
      if (c.B && this.stam > 4) { this.set('block'); return; }
      if (b.u > 0 && !c.L && !c.H) { b.u = 0; if (!(b.H > 0)) { this.vy = -930; this.y = -1; this.vx = mx * 300 * this.ch.spd; this.set('jump'); Snd.play('jump'); G.dust(this.x, 3); return; } }
      if (use('Q')) {
        if (this.item && ITEMS[this.item.type].drink && !this.item.empty) { this.set('drink'); return; }
        if (this.item && this.item.empty && ITEMS[this.item.type].bottle) { this.attack('bonk'); return; }
        G.pop(this.x, this.y - 270, this.item ? 'Это не пьют!' : 'Пить нечего!', '#fff6e4', 20);
      }
      if (use('E')) { if (this.item) return this.attack('toss'); if (G.near(this)) { this.set('pickup'); return; } }
    } else if (use('E') && this.item) return this.attack('toss');
    const it = this.item, rose = it && it.type === 'rose';
    if (use('H')) {
      if (!on) return this.attack(c.u && !it && this.t < .15 ? 'upper' : 'dive');
      if (c.d) return this.attack(this.bac >= .8 ? 'breath' : 'sweep');
      if (it) return this.attack(rose ? 'lungeStab' : 'smash');
      if (c.u) return this.attack('upper');
      return this.attack(mx === this.dir ? 'palms' : 'tornado');
    }
    if (use('L')) {
      if (!on) return this.attack('airkick');
      if (c.d) return this.attack('sweep');
      if (it) return this.attack(rose ? 'stab' : 'swing');
      return this.attack(mx === this.dir ? 'front' : 'jab');
    }
  }
  dodge(c, G) {
    if (this.stam < 12) { this.flashStam = .3; return; }
    this.useStam(20); const mx = (c.r ? 1 : 0) - (c.l ? 1 : 0);
    this.set('dodge'); this.dv = mx * 740; this.dd = mx ? .36 : .34; this.inv = mx ? .27 : .3; this.dodgeCd = .55; Snd.play('dodge'); G.dust(this.x, 4);
  }
  runMove(dt, foe, G) {
    const m = this.mv, t = this.t / this.k, F = this.flags;
    if (!this.snd && t > (m.hit[0] < 9 ? m.hit[0] - .05 : .08)) { this.snd = true; if (m.snd) Snd.play(m.snd); }
    if (m.hop && !F.hop && t > m.hop[0]) { F.hop = true; this.vy = m.hop[1]; this.y = Math.min(this.y, -1); this.vx = this.dir * m.hop[2]; G.dust(this.x, 5); }
    if (m.lunge && !F.lunge && t > m.lunge[0]) { F.lunge = true; this.vx = this.dir * m.lunge[1]; G.dust(this.x, 5); }
    if (m.dive && !F.dive && t > .12) { F.dive = true; this.vy = 860; this.vx = this.dir * 520; }
    if (m.dive && t < .12) { this.vy = Math.min(this.vy, 0) * .8; }
    if (m.breath && !F.br && t > m.breath) { F.br = true; Snd.play('burp'); G.gas(this); this.bac = Math.max(0, this.bac - .55); }
    if (m.toss && !F.ts && t > m.toss) { F.ts = true; G.toss(this); }
    if (m.bonk && !F.bk && t > m.bonk) { F.bk = true; G.shards(this.x + this.dir * 14, this.y - 235, ITEMS[this.item.type].glass, 14); Snd.play('glass'); this.item = { type: 'rose', dur: ITEMS.rose.dur, glass: ITEMS[this.item.type].glass }; this.hp = Math.max(1, this.hp - 2); this.stats.broke++; G.pop(this.x, this.y - 290, 'Розочка!', '#8fe0b0', 28); }
    if (!this.did && t >= m.hit[0] && t <= m.hit[1] && foe) {
      const reach = m.weapon && this.item ? 84 + ITEMS[this.item.type].reach : m.weapon ? 96 : m.reach;
      const x0 = this.x - this.dir * 6, x1 = this.x + this.dir * reach, a = Math.min(x0, x1), z = Math.max(x0, x1), cy = this.y + m.y, H = foe.height();
      if (foe.x + 42 > a && foe.x - 42 < z && cy + m.h / 2 > foe.y - H && cy - m.h / 2 < foe.y) this.did = G.strike(this, foe, m);
    }
    // серия лёгких
    if (m.next && this.buf.L > 0 && t > m.hit[1] + .03 && !this.item && !this.cur.d) { this.buf.L = 0; if (Math.abs(foe.x - this.x) > 8) this.dir = foe.x > this.x ? 1 : -1; return this.attack(m.next), this.pose; }
    if (this.did && !m.heavy && this.buf.H > 0 && t > m.hit[1]) { this.buf.H = 0; const mx = (this.cur.r ? 1 : 0) - (this.cur.l ? 1 : 0); this.attack(this.item ? (this.item.type === 'rose' ? 'lungeStab' : 'smash') : this.cur.u ? 'upper' : this.grounded ? (mx === this.dir ? 'palms' : 'tornado') : 'dive'); return this.pose; }
    if (t >= m.dur) { this.set(this.grounded ? 'idle' : 'jump'); return POSE.guard; }
    // интерполяция ключей
    let a = null, b = m.keys[0]; for (const k of m.keys) { if (t >= k[0]) a = k; else { b = k; break; } }
    this.atkFace = (a && a[2]) || (b && b[2]) || 'n';
    if (!a) return b[1]; if (a === m.keys[m.keys.length - 1]) return a[1];
    const q = clamp((t - a[0]) / (b[0] - a[0]), 0, 1); return mix(a[1], b[1], 1 - (1 - q) * (1 - q));
  }
  height() { return this.st === 'crouch' || this.mvName === 'sweep' && this.st === 'attack' ? 140 : this.st === 'dodge' ? 110 : this.st === 'down' || this.st === 'pass' ? 50 : 215; }

  swallow(G) {
    const it = this.item, T = ITEMS[it.type]; it.empty = true; it.dur = T.dur;
    this.bac = clamp(this.bac + T.bac, 0, 6); this.hp = Math.min(this.ch.hp + 30, this.hp + T.heal); this.stats.drunk++;
    if (T.buff) { const b = BUFFS[T.buff]; if (T.buff === 'stam') this.stam = 100; else this.buffs[T.buff] = b.time; G.pop(this.x, this.y - 300, b.name + '!', b.col, 30); G.pop(this.x, this.y - 270, b.text, '#fff6e4', 18); Snd.play('buff'); }
    else { this.inverted = 0; G.pop(this.x, this.y - 300, 'Полегчало!', '#cfe08a', 30); Snd.play('buff'); }
    if (T.bac > 0) this.speak(pick(['Ух, зараза!', 'Хорошо пошла!', 'Между первой и второй…', 'Будем!', 'Ну, за дружбу!']));
    if (Math.random() < .5) G.granny(pick(['Опять глушат!', 'Ироды! Дети же смотрят!', 'И мне оставьте!', 'Закусывать надо!']));
    if (this.bac >= 5) { this.set('pass'); this.snore = .7; G.pop(this.x, this.y - 330, 'Перебрал!', '#ea5a3c', 40); G.granny('Готов, голубчик.'); }
  }
  booze(dt, G) {
    this.bac = Math.max(0, this.bac - .032 * dt); const e = this.eff;
    if (e > 1.1 && (this.hic -= dt) < 0) { this.hic = rnd(3.5, 7) - Math.min(e, 3) * .5; Snd.play('hic'); G.pop(this.x + this.dir * 30, this.y - 245, 'ик!', '#ffe9a8', 22); this.pose.hy -= 14; this.pose.hd -= .3; if (this.st === 'block') this.set('idle'); }
    if (e > 2 && this.st === 'idle' && Math.random() < dt * (e - 1.7) * .16) { this.set('stumble'); this.dv = Math.random() < .6 ? 1 : -1; G.pop(this.x, this.y - 265, 'Штормит!', '#ffe9a8', 24); }
    if (e > 3 && this.inverted <= 0 && Math.random() < dt * (e - 2.8) * .12) { this.inverted = 2; this.speak('Где лево?!', 1.8); }
  }
}

/* ---------- клавиатура ---------- */
const Keys = new Set();
const SOLO = { l: ['KeyA', 'ArrowLeft'], r: ['KeyD', 'ArrowRight'], u: ['KeyW', 'ArrowUp', 'Space'], d: ['KeyS', 'ArrowDown'], L: ['KeyJ'], H: ['KeyK'], D: ['KeyL'], B: ['ShiftLeft', 'ShiftRight'], E: ['KeyI'], Q: ['KeyU'] };
const DUO1 = { l: ['KeyA'], r: ['KeyD'], u: ['KeyW', 'Space'], d: ['KeyS'], L: ['KeyJ'], H: ['KeyK'], D: ['KeyL'], B: ['ShiftLeft'], E: ['KeyI'], Q: ['KeyU'] };
const DUO2 = { l: ['ArrowLeft'], r: ['ArrowRight'], u: ['ArrowUp'], d: ['ArrowDown'], L: ['BracketLeft', 'Numpad1'], H: ['BracketRight', 'Numpad2'], D: ['Backslash', 'Numpad3'], B: ['ShiftRight', 'Numpad0'], E: ['Quote', 'Numpad4'], Q: ['Enter', 'Numpad5'] };
const human = map => () => { const o = {}; for (const k of KEYS) o[k] = map[k].some(x => Keys.has(x)); return o; };

/* ---------- бот ---------- */
const DIFF = [
  { name: 'Лёгкий', think: .34, atk: .42, block: .12, dodge: .05, dmg: .75, limit: 1.6 },
  { name: 'Нормальный', think: .19, atk: .66, block: .38, dodge: .16, dmg: 1, limit: 3.2 },
  { name: 'Чемпион двора', think: .1, atk: .9, block: .62, dodge: .3, dmg: 1.12, limit: 2.8 }
];
const T0 = i => ITEMS[i.type].drink && !i.empty;
function bot(level) {
  const D = DIFF[level]; let next = 0, hold = {}, pulse = {}, seen = null, holdT = 0, greed = rnd(.5, 1), goal = null;
  const press = k => { pulse[k] = 3; };
  const fn = (f, foe, G) => {
    const o = nope(), dt = 1 / 60; next -= dt; holdT -= dt; if (holdT <= 0) hold = {};
    const dx = foe.x - f.x, dist = Math.abs(dx), to = dx > 0 ? 'r' : 'l', away = dx > 0 ? 'l' : 'r';
    // реакция на атаку
    if (foe.st === 'attack' && foe.mv && foe.mv !== seen && dist < 190 && foe.t > .04) {
      seen = foe.mv; const r = Math.random();
      if (f.free && r < D.block) { hold = { B: 1 }; holdT = rnd(.3, .5); next = Math.max(next, .3); } else if (f.free && r < D.block + D.dodge) { hold = { [Math.random() < .6 ? away : to]: 1 }; holdT = .14; press('D'); }
    }
    if (foe.st !== 'attack') seen = null;
    if (next <= 0 && G.phase === 'fight') {
      next = D.think * rnd(.6, 1.5);
      const safe = dist > 230 || ['down', 'pass', 'stun', 'air', 'getup', 'drink'].includes(foe.st), it = f.item, T = it && ITEMS[it.type];
      const near = G.items.filter(i => !i.owner && i.y > -30).sort((a, b) => Math.abs(a.x - f.x) - Math.abs(b.x - f.x))[0];
      goal = null;
      if (it && T.drink && !it.empty && safe && (T.bac < 0 ? f.bac > 2 : f.bac + T.bac < D.limit + 1.1) && Math.random() < .75) press('Q');
      else if (it && it.empty && T.bottle && safe && Math.random() < .4 * greed) press('Q');
      else if (it && dist > 210 && dist < 520 && Math.random() < (it.empty || it.type === 'brick' ? .35 : .05)) press('E');
      else if (!it && near && Math.abs(near.x - f.x) < Math.min(420, dist * .9 + 60) && (ITEMS[near.type].bac < 0 ? f.bac > 1.8 : true) && Math.random() < greed * (T0(near) && f.bac < D.limit ? 1.3 : .8)) { goal = near; }
      else if (dist < 150 + (T ? T.reach * .7 : 0)) {
        if (Math.random() < D.atk) {
          const r = Math.random();
          if (r < .5) { press('L'); next = .11; }
          else if (r < .62) { hold = { d: 1 }; holdT = .16; press('L'); }
          else if (r < .74) { hold = { [to]: 1 }; holdT = .14; press('H'); }
          else if (r < .84) press('H');
          else if (r < .9 && foe.y < -40) { hold = { u: 1 }; holdT = .1; press('H'); }
          else if (f.bac > 1.3) { hold = { d: 1 }; holdT = .16; press('H'); }
          else { hold = { [away]: 1 }; holdT = .25; }
        }
      } else if (dist < 260 && Math.random() < .14) { hold = { u: 1, [to]: 1 }; holdT = .18; setTimeout(() => press(Math.random() < .5 ? 'L' : 'H'), 260); }
      else if (Math.random() < .88) { hold = { [to]: 1 }; holdT = .3; } else { hold = { [away]: 1 }; holdT = .22; }
    }
    if (goal && G.items.includes(goal)) { const gx = goal.x - f.x; if (Math.abs(gx) < 40) { press('E'); goal = null; next = .3; } else { hold = { [gx > 0 ? 'r' : 'l']: 1 }; holdT = .1; } }
    if (foe.st === 'down' && dist < 135) { hold = { [away]: 1 }; holdT = .1; }
    for (const k in hold) o[k] = true;
    for (const k in pulse) if (pulse[k] > 0) { pulse[k]--; o[k] = true; }
    return o;
  };
  fn.dmg = D.dmg; return fn;
}
