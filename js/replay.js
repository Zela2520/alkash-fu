// Повтор решающего нокаута: последние мгновения боя записываются кадрами и показываются крупно и медленно.
'use strict';

const Replay = {
  BEFORE: .95, AFTER: .55, // секунды боя до и после нокаута
  frames: [], t: 0, at: 0, ko: 0,
  start() { this.frames = []; this.t = this.at = this.ko = 0; },
  // снимок боя; dt — сколько прошло внутри боя
  record(G, dt) {
    this.t += dt; if (G.phase === 'ko') { if (!this.ko) this.ko = this.t; if (this.t > this.ko + this.AFTER) return; }
    const copy = list => list.map(x => ({ ...x }));
    this.frames.push({ t: this.t, time: G.time, items: copy(G.items), parts: copy(G.parts), pops: copy(G.pops), clouds: copy(G.clouds), puke: copy(G.puke),
      f: G.f.map(f => Object.assign(Object.create(Object.getPrototypeOf(f)), f, { pose: { ...f.pose }, trail: f.trail && [...f.trail] })) });
    if (!this.ko) while (this.frames[0].t < this.t - this.BEFORE) this.frames.shift();
  },
  ready() { return this.ko > 0 && this.frames.length > 10; },
  play() { this.at = this.frames[0].t; },
  // подводка почти в обычном темпе, сам удар — медленно; false — показывать больше нечего
  step(dt) { this.at += dt * (this.at < this.ko - .3 ? .8 : .3); return this.at < this.frames.at(-1).t; },
  // кадр между двумя снимками, чтобы замедление не дёргалось
  view() {
    const n = Math.max(1, this.frames.findIndex(q => q.t > this.at)), a = this.frames[n - 1], b = this.frames[n], k = clamp((this.at - a.t) / (b.t - a.t || 1), 0, 1), dt = this.at - a.t;
    const fly = list => list.map(x => x.rest ? x : { ...x, x: x.x + (x.bag ? 0 : (x.vx || 0) * dt), y: x.y + (x.vy || 0) * dt });
    return { ...a, time: lerp(a.time, b.time, k), items: fly(a.items), parts: fly(a.parts), puke: fly(a.puke), f: a.f.map((f, i) => {
      const g = b.f[i], r = Object.assign(Object.create(Object.getPrototypeOf(f)), f, { x: lerp(f.x, g.x, k), y: lerp(f.y, g.y, k), t: f.st === g.st && g.t > f.t ? lerp(f.t, g.t, k) : f.t, pose: { ...f.pose } });
      if (f.dir === g.dir) for (const p in r.pose) r.pose[p] = lerp(f.pose[p], g.pose[p], k); return r;
    }) };
  }
};
G.replay = Replay;
