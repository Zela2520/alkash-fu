// Геймпады: пишут в тот же Keys, что клавиатура и экранные кнопки.
'use strict';

const Pads = {
  on: false, seen: new Map(), onPress() { }, onMode() { },
  NAMES: { l: '←', r: '→', u: 'A', d: '↓', L: 'X', H: 'Y', D: 'B', B: 'RT', E: 'LB', Q: 'RB' },
  BUTTONS: { l: [14], r: [15], u: [0, 12], d: [13], L: [2], H: [3], D: [1], B: [6, 7], E: [4], Q: [5] },
  MENU: { ok: [0], back: [1], pause: [9], skip: [8], up: [12], down: [13], left: [14], right: [15] },
  // S — единственный геймпад: вдвоём он у второго игрока, а первый на клавиатуре. A и B — первый и второй из двух.
  init() {
    for (const k of KEYS) { SOLO[k].push('PS' + k, 'PA' + k, 'PB' + k); DUO1[k].push('PA' + k); DUO2[k].push('PS' + k, 'PB' + k); }
  },
  list() {
    if (this.blocked || typeof navigator === 'undefined') return [];
    try {
      return [...(navigator.getGamepads?.() || [])].filter(p => p?.connected && p.mapping === 'standard').slice(0, 2);
    } catch (error) {
      // Запрет Gamepad API действует для всей страницы. Не повторяем запрос каждый кадр.
      if (error?.name === 'SecurityError') this.blocked = true;
      return [];
    }
  },
  // чей это бой: показываем кнопки геймпада тому, кто на нём играет
  owns(side, duo) { return this.on && (!duo || side === 1 || this.count === 2); },
  poll() {
    const pads = this.list(), want = new Set(), now = new Map(); this.count = pads.length; let used = false;
    pads.forEach((p, i) => {
      const [x, y] = p.axes, down = b => b.some(n => p.buttons[n]?.pressed), stick = { l: x < -.45, r: x > .45, d: y > .6 }, menu = { left: x < -.6, right: x > .6, up: y < -.6, down: y > .6 };
      const slot = pads.length === 1 ? 'S' : 'AB'[i], before = this.seen.get(p.index)?.held || {}, held = {};
      for (const k of KEYS) if (stick[k] || down(this.BUTTONS[k])) { want.add('P' + slot + k); used = true; }
      for (const k in this.MENU) held[k] = !!menu[k] || down(this.MENU[k]);
      now.set(p.index, {slot, held}); for (const k in held) if (held[k] && !before[k]) { used = true; this.fresh = this.fresh || []; this.fresh.push(k); }
    });
    // При смене геймпадов не передаём короткое нажатие следующему игроку.
    for (const [index, {slot}] of this.seen) {
      if (now.get(index)?.slot !== slot) for (const k of KEYS) Keys.pending.delete('P' + slot + k);
    }
    for (const c of Keys) if (/^P[SAB].$/.test(c) && !want.has(c)) Keys.delete(c);
    for (const c of want) Keys.press(c);
    this.seen = now;
    if (used || !pads.length) this.set(used);
    const fresh = this.fresh; this.fresh = null; fresh?.forEach(k => this.onPress(k));
  },
  set(v) { if (v !== this.on) { this.on = v; this.onMode(); } }
};
Pads.init();
