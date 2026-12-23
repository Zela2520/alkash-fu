// Свои клавиши: нажатая переводится в привычную до того, как её увидит бой, поэтому остальной код о настройке не знает.
'use strict';

const Binds = {
  BASE: { l: 'KeyA', r: 'KeyD', u: 'KeyW', d: 'KeyS', L: 'KeyJ', H: 'KeyK', D: 'KeyL', B: 'ShiftLeft', E: 'KeyI', Q: 'KeyU' },
  TEXT: { l: 'Влево', r: 'Вправо', u: 'Прыжок', d: 'Присесть', L: 'Лёгкий удар', H: 'Сильный удар', D: 'Уворот', B: 'Блок', E: 'Поднять или бросить', Q: 'Выпить' },
  SIGNS: { ShiftLeft: 'Shift', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Minus: '-', Equal: '=', Backquote: '`' },
  map: null,
  // клавиши второго игрока, меню и звука (M) не отдаём
  allowed(code) { return typeof code === 'string' && code !== 'KeyM' && (/^(Key[A-Z]|Digit\d)$/.test(code) || Object.hasOwn(this.SIGNS, code)); },
  reset() { this.map = { ...this.BASE }; },
  restore(saved) {
    const codes = Object.keys(this.BASE).map(k => saved?.[k]);
    if (codes.every(c => this.allowed(c)) && new Set(codes).size === codes.length) this.map = Object.fromEntries(Object.keys(this.BASE).map((k, i) => [k, codes[i]])); else this.reset();
  },
  // занятая клавиша меняется местами с прежней
  set(action, code) {
    if (!this.allowed(code)) return false;
    const other = Object.keys(this.map).find(k => this.map[k] === code); if (other) this.map[other] = this.map[action];
    this.map[action] = code; return true;
  },
  to(code) {
    const action = Object.keys(this.map).find(k => this.map[k] === code);
    return action ? this.BASE[action] : Object.values(this.BASE).includes(code) ? 'off' : code;
  },
  label(action) { const c = this.map[action]; return this.SIGNS[c] || c.replace(/^(Key|Digit)/, ''); },
  // «держи S» → «держи X»: подсказки в игре написаны с обычными клавишами
  names(text) { return text.replace(/(?<![\p{L}\d])(Shift|[ADWSJKLIU])(?![\p{L}\d])/gu, x => this.label(Object.keys(this.BASE).find(k => this.BASE[k] === (x === 'Shift' ? 'ShiftLeft' : 'Key' + x)))); }
};
Binds.reset();
