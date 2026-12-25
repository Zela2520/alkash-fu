// Визуальный слой получателя. Здесь нет шагов симуляции, случайных событий,
// попаданий или звуков. G.f всегда содержит последний подтверждённый снимок.
'use strict';
class NetView {
  constructor() {
    this.interval = 33;
    this.at = -Infinity;
    this.reset();
  }
  reset() {
    this.input = this.action = this.drawn = null;
    this.moments = [];   // движение по часам хозяина: { time, f:[боец, боец] }
    this.steps = [];     // куда вели своего бойца и когда
    this.came = [];      // когда пришли снимки и до какого времени в них дошёл бой
    this.rate = 1;       // ход часов хозяина: слабое устройство ведёт бой медленнее
    this.head = this.buffer = this.delay = null;
    this.lead = this.motion = 0;
  }
  // Снимки пропали и вернулись: картинку начинаем заново, но кнопку игрок всё ещё держит.
  stall() {
    const { steps, delay } = this;
    this.reset();
    this.steps = steps.slice(-1); this.delay = delay;
  }
  // Сколько молчания считать обрывом: медленный узел шлёт снимки реже.
  get silence() { return clamp(this.interval * 2.5, 340, 500); }
  receive(g, ack, now = performance.now(), motion) {
    const gap = now - this.at, last = this.moments.at(-1);
    if (gap > 0 && gap < 1000 && this.came.length) this.interval = clamp(.8 * this.interval + .2 * gap, 16, 200);
    if (gap > this.silence && g.round === this.round && !g.paused) this.stall();
    else if (g.round !== this.round || !NetView.moving(g) || g.paused || g.time < last?.time) this.reset();
    for (const row of Array.isArray(motion) ? motion : []) {
      try { const m = FrameCodec.moment(row); if (m.time < g.time) this.add(m); } catch { /* пропускаем испорченное */ }
    }
    this.add({ time:g.time, f:g.f.map(({x,y,dir,pose}) => ({x,y,dir,pose})) });
    const me = g.f[g.local], old = last && last.f[g.local], dt = (g.time - last?.time) * 1000;
    if (old && dt > 0) {
      const speed = (me.x - old.x) / dt;
      this.motion = Math.abs(speed) < .6 ? speed : 0;
    }
    this.came.push({ now, time:g.time * 1000 });
    while (this.came.length > 12 && now - this.came[0].now > 3000) this.came.shift();
    this.spare();
    this.at = now;
    this.round = g.round;
    if (!Number.isSafeInteger(ack)) return;
    if (this.input && this.input.seq <= ack && !this.input.confirmed) {
      const delay = clamp(now-this.input.at,0,500);
      this.delay = this.delay == null ? delay : .7*this.delay + .3*delay;
      this.input.confirmed = true;
      this.input.correctUntil = now + 90;
    }
    if (this.action && this.action.seq <= ack) this.action = null;
  }
  // Запас: сколько после показанного времени ждать продолжения, чтобы картинка не замирала.
  spare() {
    const c = this.came, mean = k => c.reduce((n,x) => n + x[k],0) / c.length, x = mean('now'), y = mean('time');
    const slope = c.reduce((n,p) => n + (p.now-x)*(p.time-y),0) / c.reduce((n,p) => n + (p.now-x)**2,0);
    this.rate = c.at(-1).now - c[0].now > 1000 && slope < .95 ? Math.max(.4,slope) : 1;
    const waits = c.slice(1).map((p,i) => p.now*this.rate - c[i].time).sort((a,b) => a-b);
    // Редкую задержку пакета в запас не берём: из-за неё отставал бы весь бой.
    this.buffer = waits.length ? Math.min(waits[Math.floor((waits.length-1) * .95)], waits[0] + 220) : c[0].now - c[0].time + 33;
  }
  static moving(g) { return g.phase === 'intro' || g.phase === 'fight' || g.phase === 'ko'; }
  add(m) {
    if (this.moments.length && m.time <= this.moments.at(-1).time) return;
    this.moments.push(m);
    if (this.moments.length > 40) this.moments.shift();
  }
  // Номер команды подтверждается только после чтения на стороне хозяина.
  press(g, keys, seq, now = performance.now()) {
    if (g.o.watching || g.o.vsBot || !g.local || g.phase !== 'fight' || g.paused) return;
    const f = g.f[g.local], prev = this.input?.keys || {};
    this.steps.push({ at:now, dx:keys.B || keys.d ? 0 : Number(keys.r) - Number(keys.l) });
    if (this.steps.length > 40) this.steps.shift();
    this.input = { keys, seq, at:now, stance:keys.B || keys.d || prev.B || prev.d };
    if (!f.free || f.eff > 1 || f.inverted > 0) return;
    const dx = Number(keys.r) - Number(keys.l);
    let pose, jump = false;
    if (keys.D && !prev.D && f.stam >= 12) pose = dx ? POSE.tuck : POSE.limbo;
    else if (!keys.B && ((keys.H && !prev.H) || (keys.L && !prev.L))) {
      // Только замах. Продолжение приёма и контакт определит хозяин.
      const move = f.strikeName(keys.H && !prev.H,keys,f.grounded,dx);
      if (f.stam >= (MV[move].cost || 0) / 2) pose = MV[move].keys[0][1];
    } else if (keys.u && !prev.u && f.grounded && !keys.B) {
      pose = POSE.jump;
      jump = true;
    }
    if (pose) this.action = { seq, pose, jump, at:now };
  }
  // Замах и поза видны сразу, без ответа хозяина.
  pose(f, view, now) {
    const input = this.input, start = this.action;
    if (start) {
      view.pose = start.pose;
      if (start.jump) {
        const s = Math.min(.075, (now - start.at)/1000 + 1/60);
        view.y = -930*s + GRAV*s*s/2;
      }
      return;
    }
    const keys = input.keys, dx = Number(keys.r) - Number(keys.l);
    const pending = !input.confirmed && now - input.at < this.patience;
    if (!f.grounded || !input.stance || !(pending || now < input.correctUntil)) return;
    // После подтверждения сохраняем уже начатую позу, пока анимация
    // хозяина догоняет её. Отклонённую команду сразу перестаём показывать.
    if (!pending && ((keys.B && f.st !== 'block') ||
        (keys.d && !keys.B && !dx && f.st !== 'crouch') ||
        (!keys.B && !keys.d && f.st !== 'idle'))) return;
    if (keys.B && f.stam > 4) view.pose = POSE.block;
    else if (keys.d && !dx) view.pose = POSE.crouch;
    else if (!dx && !keys.B) view.pose = POSE.guard;
  }
  // Сколько ждать ответа на команду, прежде чем бросить прогноз
  get patience() { return clamp((this.delay ?? 130) * 1.5, 200, 500); }
  // Снимок показывает прошлое. Повторяем свои шаги, которых хозяин в нём ещё не учёл.
  walk(g, f, now) {
    const lag = this.delay == null ? 100 : Math.max(0, this.delay - this.interval/2);
    let t = Math.max(this.at - lag, now - 600), v = this.motion * 1000, x = f.x, n = 0;
    const sp = 285 * f.ch.spd, foe = g.f[1-f.side], side = Math.sign(foe.x - f.x) || 1;
    while (n < this.steps.length && this.steps[n].at <= t) n++;
    while (t < now) {
      const end = Math.min(t+8, now, this.steps[n]?.at ?? now), dx = this.steps[n-1]?.dx || 0, dt = (end-t)/1000;
      v = lerp(v, dx * sp * (dx === f.dir ? 1 : .86), Math.min(1, dt*15));
      x += v*dt;
      t = end;
      while (n < this.steps.length && this.steps[n].at <= t) n++;
    }
    if (foe.grounded && Math.abs(foe.x - f.x) >= BODY - 1) x = side > 0 ? Math.min(x, foe.x - BODY) : Math.max(x, foe.x + BODY);
    this.speed = v;
    return clamp(x,-ARENA,ARENA);
  }
  // Два бойца в момент time по часам хозяина
  sample(time) {
    const m = this.moments; let i = m.length - 1;
    while (i > 0 && m[i-1].time > time) i--;
    const b = m[i], a = m[i-1], k = a ? clamp((time - a.time)/(b.time - a.time), 0, 1) : 1;
    return b.f.map((v,n) => a && k < 1 && this.nearby(a.f[n],v) ? this.between(a.f[n],v,k) : v);
  }
  nearby(a,b) {
    return a && a.dir === b.dir && Math.abs(a.x-b.x)<110 && Math.abs(a.y-b.y)<130;
  }
  between(a,v,k) {
    const near = Math.abs(a.pose.rot-v.pose.rot)<Math.PI && Math.abs(a.pose.spin-v.pose.spin)<Math.PI;
    return { x:lerp(a.x,v.x,k), y:lerp(a.y,v.y,k), dir:v.dir, pose:near ? mix(a.pose,v.pose,k) : v.pose };
  }
  // Часы показа идут ровно. К нужному запасу подводим их скоростью, а не скачком.
  tick(now) {
    const dt = (now - this.seen)/1000, newest = this.moments.at(-1).time, goal = (now*this.rate - this.buffer)/1000;
    if (this.head == null || Math.abs(goal - this.head) > .6) this.head = goal;
    else this.head += dt * (this.rate + clamp((goal - this.head - dt)*4, -.12, .3));
    this.head = Math.min(this.head, newest);
    this.seen = now;
  }
  fighters(g,dt,now = performance.now()) {
    if (g.paused || !NetView.moving(g)) { this.reset(); return g.f; }
    if (now - this.at > this.silence) { this.stall(); return g.f; }
    if (!this.moments.length) return g.f;
    this.tick(now);
    if (this.action && now - this.action.at >= this.patience) this.action = null;
    const past = this.sample(this.head);
    const result = g.f.map((f,i) => {
      // Наследуем методы и свойства бойца, меняем только координаты и позу копии.
      const v = Object.create(f), prev = this.drawn?.[i];
      Object.assign(v,past[i]);
      v.trail = prev?.trail;
      if (g.local === i && !g.o.watching) this.own(g,f,v,prev,dt,now);
      return v;
    });
    this.drawn = result;
    return result;
  }
  own(g,f,v,prev,dt,now) {
    const free = g.phase === 'fight' && this.steps.length && (f.free || f.st === 'block') && f.eff <= 1 && !(f.inverted > 0) && !(g.stop > 0);
    const past = v.x;
    let step = null;
    if (!free) this.action = null;
    else {
      if (this.input) this.pose(f,v,now);
      if (f.grounded && !this.action) { v.x = this.walk(g,f,now); step = this.speed*dt; }
    }
    if (prev && Math.abs(prev.x-v.x)<160 && Math.abs(prev.y-v.y)<130) {
      // Расхождение с хозяином гасим плавно, ходьбу при этом не тормозим.
      const goal = v.x;
      v.x = goal + (prev.x + (step ?? goal - this.past) - goal) * Math.exp(-dt*14);
      const weight = 1-Math.exp(-dt*72);
      v.y = lerp(prev.y,v.y,weight);
      if (v.dir === prev.dir) v.pose = mix(prev.pose,v.pose,weight);
    }
    this.past = past;
    this.lead = v.x - f.x;
  }
}
