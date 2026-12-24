// Тренировка: по одному приёму за раз, урок засчитан, когда игрок сделал его сам.
'use strict';

const Training = {
  active: false, ready: false, i: 0, n: 0, wait: 0, list: [], missed: [], onStep() { }, onDone() { },
  // n — сколько раз повторить; done вызывается каждый шаг боя и возвращает true за одно выполнение
  LESSONS: [
    { id: 'walk', name: 'Пройдись', n: 1, keys: '<A> влево, <D> вправо', touch: '<Стик> влево и вправо',
      done(me, foe, s) { if (Math.abs(me.vx) > 60) s[me.cur.l ? 'l' : 'r'] = (s[me.cur.l ? 'l' : 'r'] || 0) + 1; return s.l > 14 && s.r > 14; } },
    { id: 'combo', name: 'Серия из трёх', n: 1, keys: 'подойди и жми <J> <J> <J>', touch: 'подойди и жми <Удар> три раза',
      done: me => me.mvName === 'round' && me.did },
    { id: 'heavy', name: 'Сильный удар', n: 1, keys: '<K>, валит с ног', touch: '<Сильный>, валит с ног',
      done: me => ['tornado', 'palms', 'upper', 'dive'].includes(me.mvName) && me.did },
    { id: 'sweep', name: 'Подсечка', n: 1, keys: 'держи <S> и жми <J>', touch: '<Стик> вниз и <Удар>',
      done: me => me.mvName === 'sweep' && me.did },
    { id: 'block', name: 'Блок', n: 2, attack: true, keys: 'держи <Shift>, пока он бьёт', touch: 'держи <Блок>, пока он бьёт',
      done(me, foe, s) { const hit = foe.st === 'attack' && foe.did && me.st === 'block', fresh = hit && !s.hit; s.hit = hit; return fresh; } },
    { id: 'dodge', name: 'Уворот сквозь соперника', n: 1, room: true, keys: 'иди на него и жми <L>', touch: '<Стик> в его сторону и <Уворот>',
      done(me, foe, s) { const side = Math.sign(foe.x - me.x); if (me.st !== 'dodge') { s.side = side; return false; } return me.dv && side === -s.side; } },
    { id: 'drink', name: 'Подними и выпей', n: 1, beer: true, keys: 'у бутылки <I>, потом <U>', touch: 'у бутылки <Предмет>, потом <Выпить>',
      done(me, foe, s) { s.drunk ??= me.stats.drunk; return me.stats.drunk > s.drunk; } },
    { id: 'throw', name: 'Брось в него', n: 1, beer: true, keys: '<I> с бутылкой в руке', touch: '<Предмет> с бутылкой в руке',
      done: me => me.mvName === 'toss' && !me.item }
  ],
  get lesson() { return this.active ? this.list[this.i] : null; },
  get skipped() { return this.missed.length; },
  hint(touch) { return this.lesson[touch ? 'touch' : 'keys']; },

  // чем закончить: что пропущено, то и называем
  summary() {
    const all = this.skipped === this.list.length, names = this.missed.map(l => l.name.toLowerCase()).join(', ');
    return !this.skipped ? { strap: 'Тренировка пройдена', title: 'Готов к двору!', text: 'Дальше сам: пей с умом, бей с душой. Остальные приёмы — в разделе «Управление».', again: 'Ещё раз' }
      : all ? { strap: 'Уроки пропущены', title: 'Сам так сам', text: 'Подскажем по ходу боя. Все приёмы — в разделе «Управление».', again: 'Пройти уроки' }
        : { strap: `Пройдено ${this.list.length - this.skipped} из ${this.list.length}`, title: 'Почти готов', text: `Пропущено: ${names}.`, again: 'Пройти пропущенное' };
  },

  start(p1, list = this.LESSONS) {
    G.start({ mode: 'train', stage: 'Тренировка', tag: 'Урок', p1, p2: 5 });
    const foe = G.f[1]; foe.botDmg = .3; foe.ch = { ...foe.ch, cane: false }; foe.item = null; // дед учит без клюки
    foe.read = (f, me) => { const o = nope(); if (G.phase === 'fight') { if (this.lesson?.attack) this.spar(o, f, me); else this.makeRoom(o, f, me); } return o; };
    this.active = true; this.ready = false; this.i = 0; this.list = list; this.missed = []; this.begin();
  },
  begin() { this.n = 0; this.wait = 0; this.state = {}; this.swing = 1.2; this.onStep(); },
  // подходит и раз в полторы секунды бьёт, чтобы было что блокировать
  spar(o, f, me) {
    const dx = me.x - f.x;
    if (Math.abs(dx) > 135) { o[dx > 0 ? 'r' : 'l'] = true; return; }
    if ((this.swing -= 1 / 60) <= 0) { o.L = true; if (this.swing < -.05) this.swing = 1.5; }
  },
  // дед перекатывается, если мешает уроку: стоит спиной к краю двора или загораживает бутылку
  makeRoom(o, f, me) {
    const l = this.lesson, dx = f.x - me.x; let to = 0;
    if (l?.room && Math.abs(f.x) > 620) to = -Math.sign(f.x);
    if (l?.beer && !me.item && Math.abs(dx) < 135) {
      const beer = G.items.filter(i => i.type === 'beer').map(i => i.x - me.x).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
      if (beer * dx > 0 && Math.abs(beer) > 60) to = -Math.sign(dx);
    }
    if (to && G.time % .2 < .1) o.D = o[to > 0 ? 'r' : 'l'] = true;
  },
  step(dt) {
    if (!this.active || G.phase !== 'fight') return;
    const [me, foe] = G.f, l = this.lesson;
    if (!this.ready) { this.ready = true; this.onStep(); }
    G.clock = 90; G.drop = G.jetWait = 9; // ни гонга, ни посылок с балкона
    for (const f of G.f) if (f.st !== 'hit' && f.st !== 'air') f.hp = Math.max(f.hp, f.ch.hp);
    if (this.wait > 0) { if ((this.wait -= dt) <= 0) this.next(); return; }
    if (l.beer && !me.item?.type && !G.items.some(i => i.type === 'beer')) G.items.push({ type: 'beer', x: clamp(me.x - me.dir * 160, -620, 620), y: -760, vx: 0, vy: 420, rot: Math.PI / 2, bag: true });
    if (!l.done(me, foe, this.state) || ++this.n < l.n) return;
    this.wait = .7; Snd.play('ok'); G.pop(me.x, me.y - 330, pick(['Красава!', 'Во даёт!', 'Уважаю!', 'Наш человек!']), '#8fe0b0', 36); this.onStep();
  },
  skip() { if (this.active) { this.missed.push(this.lesson); this.next(); } },
  next() {
    if (this.i + 1 < this.list.length) { this.i++; this.begin(); return; }
    this.stop(); this.onDone();
  },
  stop() { this.active = false; }
};
