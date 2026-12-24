// Первые бои: внизу экрана клавиши, которых игрок ещё не нажимал.
'use strict';

const Basics = {
  STEPS: { move: ['ходить', 'l', 'r'], L: ['бить', 'L'], H: ['сильно', 'H'], B: ['блок', 'B'], D: ['уворот', 'D'] },
  done: [],
  restore(saved, veteran) { const all = Object.keys(this.STEPS); this.done = veteran ? all : Array.isArray(saved) ? all.filter(s => saved.includes(s)) : []; },
  get left() { return Object.keys(this.STEPS).filter(s => !this.done.includes(s)); },
  // true — появилось новое, пора сохранить
  see(cur) { const fresh = this.left.filter(s => this.STEPS[s].slice(1).some(k => cur[k])); this.done.push(...fresh); return fresh.length > 0; },
  hint(names) { return this.left.map(s => { const [text, ...keys] = this.STEPS[s]; return `${keys.map(k => names[k]).join(' ')} — ${text}`; }).join('   '); },
  // пока не попробованы оба удара, это важнее подсказок о предметах
  pick(other, names) { return this.left.some(s => s === 'L' || s === 'H') ? this.hint(names) : other || this.hint(names); }
};
