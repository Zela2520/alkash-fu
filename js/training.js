// Тренировка: по одному приёму за раз, урок засчитан, когда игрок сделал его сам.
'use strict';

const Training = {
  STUCK: 9, active: false, ready: false, late: 0, shown: '', i: 0, n: 0, wait: 0, list: [], missed: [], onStep() { }, onDone() { },
  // n — сколько раз повторить; done вызывается каждый шаг боя и возвращает true за одно выполнение.
  // need — кнопки, которые подсветить; near — сначала подойти к деду; help — если долго не выходит
  LESSONS: [
    { id: 'walk', name: 'Пройдись', n: 1, keys: '<A> влево, <D> вправо', touch: '<Круг слева> влево и вправо', need: 'lr', help: 'Пройди сначала туда, потом обратно',
      done(me, foe, s) { if (Math.abs(me.vx) > 60) s[me.cur.l ? 'l' : 'r'] = (s[me.cur.l ? 'l' : 'r'] || 0) + 1; return s.l > 14 && s.r > 14; } },
    { id: 'combo', name: 'Серия из трёх', n: 1, keys: 'подойди и жми <J> <J> <J>', touch: 'подойди и жми <Удар> три раза', need: 'L', near: true, help: 'Жми быстрее, не жди конца удара',
      done: me => me.mvName === 'round' && me.did },
    { id: 'heavy', name: 'Сильный удар', n: 1, keys: '<K>, валит с ног', touch: '<Сильный>, валит с ног', need: 'H', near: true, help: 'Встань к деду вплотную',
      done: me => ['tornado', 'palms', 'upper', 'dive'].includes(me.mvName) && me.did },
    { id: 'sweep', name: 'Подсечка', n: 1, keys: 'держи <S> и жми <J>', touch: '<Круг слева> вниз и <Удар>', need: 'dL', near: true, help: 'Присядь вплотную, потом бей',
      done: me => me.mvName === 'sweep' && me.did },
    { id: 'block', name: 'Блок', n: 2, attack: true, keys: 'держи <Shift>, пока он бьёт', touch: 'держи <Блок>, пока он бьёт', need: 'B', help: 'Не отпускай, пока дед не ударит',
      done(me, foe, s) { const hit = foe.st === 'attack' && foe.did && me.st === 'block', fresh = hit && !s.hit; s.hit = hit; return fresh; } },
    { id: 'dodge', name: 'Уворот сквозь соперника', n: 1, room: true, keys: 'иди на него и жми <L>', touch: '<Круг слева> к нему и <Уворот>', need: 'D', near: true, help: 'Подойди вплотную и ныряй в него',
      done(me, foe, s) { const side = Math.sign(foe.x - me.x); if (me.st !== 'dodge') { s.side = side; return false; } return me.dv && side === -s.side; } },
    { id: 'drink', name: 'Подними и выпей', n: 1, beer: true, keys: 'у бутылки <I>, потом <U>', touch: 'у бутылки <Предмет>, потом <Выпить>', need: 'Q', help: 'Встань прямо над бутылкой',
      done(me, foe, s) { s.drunk ??= me.stats.drunk; return me.stats.drunk > s.drunk; } },
    { id: 'throw', name: 'Брось в него', n: 1, beer: true, keys: '<I> с бутылкой в руке', touch: '<Предмет> с бутылкой в руке', need: 'E', help: 'Подними бутылку и нажми ещё раз',
      done: me => me.mvName === 'toss' && !me.item }
  ],
  get lesson() { return this.active ? this.list[this.i] : null; },
  get skipped() { return this.missed.length; },
  title() { return this.wait > 0 ? 'Засчитано!' : this.lesson[this.late >= this.STUCK ? 'help' : 'name']; },
  // что нажать прямо сейчас: далеко от деда или бутылки — сначала дойти
  need() {
    const l = this.lesson; if (!l || !this.ready || this.wait > 0) return '';
    const [me, foe] = G.f, side = x => x > me.x ? 'r' : 'l';
    if (l.beer && !me.item) {
      if (G.near(me)?.type === 'beer') return 'E';
      const b = G.items.filter(i => i.type === 'beer').sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0]; return b ? side(b.x) : '';
    }
    if (l.id === 'drink' && (me.item.type !== 'beer' || me.item.empty)) return 'E'; // чужое или пустое сначала бросить
    if (me.item && (l.id === 'combo' || l.id === 'heavy')) return 'E'; // с предметом бьют иначе, урок не засчитать
    if (l.near && Math.abs(foe.x - me.x) > 150) return side(foe.x);
    return l.id === 'dodge' ? side(foe.x) + l.need : l.need;
  },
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
  begin() { this.n = this.wait = this.late = 0; this.shown = ''; this.state = {}; this.swing = 1.2; this.onStep(); },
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
    if (this.wait > 0) { this.show(); if ((this.wait -= dt) <= 0) this.next(); return; }
    if (l.beer && !me.item?.type && !G.items.some(i => i.type === 'beer')) G.items.push({ type: 'beer', x: clamp(me.x - me.dir * 160, -620, 620), y: -760, vx: 0, vy: 420, rot: Math.PI / 2, bag: true });
    const n = this.n, ok = l.done(me, foe, this.state) && ++this.n >= l.n; this.late = this.n > n ? 0 : this.late + dt;
    if (!ok) { this.show(); return; }
    this.wait = .7; Snd.play('ok'); G.pop(me.x, me.y - 330, pick(['Красава!', 'Во даёт!', 'Уважаю!', 'Наш человек!']), '#8fe0b0', 36); this.onStep();
  },
  // строку и подсветку обновляем, только когда они изменились
  show() { const s = this.title() + this.need() + this.n; if (s !== this.shown) { this.shown = s; this.onStep(); } },
  skip() { if (this.active) { this.missed.push(this.lesson); this.next(); } },
  next() {
    if (this.i + 1 < this.list.length) { this.i++; this.begin(); return; }
    this.stop(); this.onDone();
  },
  stop() { this.active = false; }
};
