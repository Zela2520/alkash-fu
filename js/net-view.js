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
    this.input = this.action = this.drawn = this.from = this.target = null;
    this.lead = this.motion = 0;
    this.delay = null;
  }
  receive(g, ack, now = performance.now()) {
    const gap = now - this.at;
    if (gap > 200 || g.round !== this.round || g.phase !== 'fight' || g.paused) this.reset();
    // Продвигаем предыдущий переход до момента прихода пакета. Последний
    // нарисованный кадр может отставать на целый такт экрана.
    if (this.target) {
      this.from = this.target.map((v,i) => this.interpolate(v,this.from?.[i],now));
      // Зрителям приходит 15 снимков/с, при экономии около 9. У игроков
      // ограничиваем сглаживание сильнее, чтобы не задерживать реакцию.
      this.interval = clamp(.8 * this.interval + .2 * gap, 16, g.o.watching ? 112 : 55);
    }
    if (this.target && g.local === 1 && gap > 0) {
      const speed = (g.f[1].x - this.target[1].x) / gap;
      this.motion = Math.abs(speed) < .6 ? speed : 0;
    }
    this.target = g.f.map(({x,y,dir,pose}) => ({x,y,dir,pose}));
    this.at = now;
    this.round = g.round;
    if (!Number.isSafeInteger(ack)) return;
    if (this.input && this.input.seq <= ack && !this.input.confirmed) {
      const delay = clamp(now-this.input.at,0,240);
      this.delay = this.delay == null ? delay : .7*this.delay + .3*delay;
      this.input.confirmed = true;
      this.input.correctUntil = now + 90;
    }
    if (this.action && this.action.seq <= ack) this.action = null;
  }
  // Номер команды подтверждается только после чтения на стороне хозяина.
  press(g, keys, seq, now = performance.now()) {
    if (g.o.watching || g.o.vsBot || !g.local || g.phase !== 'fight' || g.paused) return;
    const f = g.f[g.local], prev = this.input?.keys || {};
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
  preview(g, f, view, dt, now) {
    const input = this.input;
    if (!input || now - this.at > 220 || !(f.free || f.st === 'block') ||
        f.eff > 1 || f.inverted > 0 || g.stop > 0) {
      this.lead = 0;
      this.action = null;
      return;
    }
    const keys = input.keys, dx = Number(keys.r) - Number(keys.l);
    const age = Math.max(0, now - input.at);
    const pending = !input.confirmed && age < 320;
    if (this.action && now - this.action.at >= 200) this.action = null;
    const start = this.action;
    if (start) {
      view.pose = start.pose;
      if (start.jump) {
        const s = Math.min(.075, (now - start.at)/1000 + 1/60);
        view.y = -930*s + GRAV*s*s/2;
      }
    } else if (f.grounded && input.stance && (pending || now < input.correctUntil)) {
      // После подтверждения сохраняем уже начатую позу, пока анимация
      // хозяина догоняет её. Отклонённую команду сразу перестаём показывать.
      if (!pending && ((keys.B && f.st !== 'block') ||
          (keys.d && !keys.B && !dx && f.st !== 'crouch') ||
          (!keys.B && !keys.d && f.st !== 'idle'))) return;
      if (keys.B && f.stam > 4) view.pose = POSE.block;
      else if (keys.d && !dx) view.pose = POSE.crouch;
      else if (!dx && !keys.B) view.pose = POSE.guard;
    }
    // При удержании кнопки подтверждение не должно отбрасывать бойца назад.
    // Продолжаем только движение, уже видимое в снимках хозяина.
    if (dx && dx*this.lead < 0) this.lead = 0;
    const moving = input.confirmed && this.motion*dx > 0 && now-this.at < 100;
    if ((pending || moving) && dx && !keys.B && !start) {
      const opponent = g.f[1-f.side];
      const room = (opponent.x-f.x)*dx;
      const limit = room > 0 ? clamp(room-BODY,0,32) : 32;
      const target = moving ? this.motion * (this.delay/2 + now-this.at) : dx*limit;
      const step = 285*f.ch.spd*dt;
      this.lead = clamp(this.lead + clamp(target-this.lead,-step,step),-limit,limit);
    } else this.lead *= Math.exp(-dt*20);
    view.x = clamp(view.x + this.lead,-ARENA,ARENA);
  }
  nearby(a,b) {
    return a && a.dir === b.dir && Math.abs(a.x-b.x)<110 && Math.abs(a.y-b.y)<130;
  }
  interpolate(v,a,now) {
    const k = clamp((now - this.at) / this.interval, 0, 1);
    if (k < 1 && this.nearby(a,v)) {
      v.x = lerp(a.x,v.x,k);
      v.y = lerp(a.y,v.y,k);
      if (Math.abs(a.pose.rot-v.pose.rot)<Math.PI && Math.abs(a.pose.spin-v.pose.spin)<Math.PI)
        v.pose = mix(a.pose,v.pose,k);
    }
    return v;
  }
  fighters(g,dt,now = performance.now()) {
    if (g.paused || g.phase !== 'fight' || now - this.at > 220) {
      this.reset();
      return g.f;
    }
    const result = g.f.map((f,i) => {
      // Наследуем методы и свойства бойца, меняем только координаты и позу копии.
      const v = Object.create(f), a = this.from?.[i], prev = this.drawn?.[i];
      v.x = f.x; v.y = f.y; v.pose = f.pose; v.dir = f.dir;
      v.trail = prev?.trail;
      if (g.local === i && !g.o.watching) {
        this.preview(g,f,v,dt,now);
        if (this.nearby(prev,f) && (f.free || f.st === 'block')) {
          const weight = 1-Math.exp(-dt*72);
          v.x = lerp(prev.x,v.x,weight);
          v.y = lerp(prev.y,v.y,weight);
          v.pose = mix(prev.pose,v.pose,weight);
        }
      } else this.interpolate(v,a,now);
      return v;
    });
    this.drawn = result;
    return result;
  }
}
