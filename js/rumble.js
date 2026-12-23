// Отдача: телефон и геймпад вздрагивают от ударов. Смотрит только на здоровье бойцов, поэтому работает и у гостя онлайн.
'use strict';

const Rumble = {
  on: true, last: null, until: [0, 0], power: [0, 0],
  // длительность, мс; сильный и слабый моторы геймпада
  KINDS: { land: [25, 0, .4], hit: [60, .35, .5], heavy: [140, .85, .6], ko: [320, 1, 1] },
  canPhone() { return Touch.on && typeof navigator !== 'undefined' && !!navigator.vibrate; },
  able() { return this.canPhone() || Pads.list().some(p => p.vibrationActuator); },

  // что почувствовал боец f за кадр; was — здоровье обоих кадром раньше
  feel(f, foe, was, foeWas) {
    const lost = was - f.hp;
    if (lost > .5) return f.hp <= 0 ? 'ko' : lost > 5 || f.st === 'air' ? 'heavy' : 'hit';
    return foeWas - foe.hp > .5 && f.st === 'attack' ? 'land' : null;
  },
  step(G) {
    const { f, o, phase } = G, was = this.last, live = o.mode !== 'demo' && !o.watching && phase !== 'intro';
    this.last = live ? { a: f[0], hp: f.map(x => x.hp) } : null;
    if (!live || !this.on || was?.a !== f[0]) return;
    for (const side of o.mode === 'duo' ? [0, 1] : [G.local]) {
      const kind = this.feel(f[side], f[1 - side], was.hp[side], was.hp[1 - side]);
      if (kind) this.send(side, kind, o.mode === 'duo');
    }
  },
  send(side, kind, duo) {
    const [ms, strong, weak] = this.KINDS[kind], now = performance.now();
    if (now < this.until[side] && ms <= this.power[side]) return; // слабый толчок не перебивает и не продлевает прежний
    this.until[side] = now + ms + 40; this.power[side] = ms;
    if (this.canPhone() && !duo) navigator.vibrate(ms);
    if (!Pads.on) return;
    const pads = Pads.list(), pad = !duo ? pads[0] : pads.length === 2 ? pads[side] : side ? pads[0] : null; // один геймпад вдвоём — у второго
    pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch(() => { });
  }
};
