// Первые бои: внизу экрана клавиши, которых игрок ещё не нажимал, и пояснения в момент события.
'use strict';

const Basics = {
  STEPS: { move: ['ходить', 'l', 'r'], L: ['бить', 'L'], H: ['сильно', 'H'], B: ['блок', 'B'], D: ['уворот', 'D'] },
  // каждое показывается один раз
  NOTES: {
    tired: ['Силы кончились — это жёлтая полоска. Отойди, и они вернутся', f => f.stam < 12],
    sick: ['Попалась моча: ходишь медленнее и теряешь здоровье. Рассол вылечит', f => f.sick > 0],
    risk: ['Частишь: в следующей бутылке может быть моча. Подожди немного', f => f.risk > 0],
    drunk: ['Захмелел: бьёшь больнее, но руки запаздывают', f => f.bac >= 1],
    master: ['Пьяный мастер: иногда уворачиваешься сам', f => f.bac >= 1.6]
  },
  // кого взять первым и с кем драться: живучий и тот, кого чаще всех побеждает новичок без защиты
  FIRST: ['tolik', 'vovan'],
  advise(ids, picks) { return ids.indexOf(this.FIRST.slice(picks.length).concat(this.FIRST).find(id => !picks.includes(ids.indexOf(id)))); },
  SHOW: 4.5, done: [], told: [], note: '', timer: 0,
  // true — рассказали новое, пора сохранить
  explain(f, dt) {
    if (this.note) { if ((this.timer -= dt) <= 0) this.note = ''; return false; }
    const id = Object.keys(this.NOTES).find(k => !this.told.includes(k) && this.NOTES[k][1](f)); if (!id) return false;
    this.told.push(id); this.note = this.NOTES[id][0]; this.timer = this.SHOW; return true;
  },
  restore(saved, veteran, told = this.told) {
    const notes = Object.keys(this.NOTES); this.told = veteran ? notes : Array.isArray(told) ? notes.filter(n => told.includes(n)) : []; this.note = '';
    const all = Object.keys(this.STEPS); this.done = veteran ? all : Array.isArray(saved) ? all.filter(s => saved.includes(s)) : [];
  },
  get left() { return Object.keys(this.STEPS).filter(s => !this.done.includes(s)); },
  // true — появилось новое, пора сохранить
  see(cur) { const fresh = this.left.filter(s => this.STEPS[s].slice(1).some(k => cur[k])); this.done.push(...fresh); return fresh.length > 0; },
  hint(names) { return this.left.map(s => { const [text, ...keys] = this.STEPS[s]; return `${keys.map(k => names[k]).join(' ')} — ${text}`; }).join('   '); },
  // пока не попробованы оба удара, это важнее подсказок о предметах
  pick(other, names) { return this.note || (this.left.some(s => s === 'L' || s === 'H') ? this.hint(names) : other || this.hint(names)); }
};
