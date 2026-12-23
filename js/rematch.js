// Реванш полегче или посложнее: смотрит на серию боёв с ботом на одной сложности.
'use strict';

const Rematch = {
  LOSSES: 2, WINS: 3, TOP: 2,
  // run: сколько побед подряд, поражения со знаком минус
  restore(s) { return Number.isInteger(s?.run) && Number.isInteger(s.level) && s.level >= 0 && s.level <= this.TOP ? s : { level: -1, run: 0 }; },
  after(s, level, won) { const same = s.level === level && s.run > 0 === won; return { level, run: (same ? s.run : 0) + (won ? 1 : -1) }; },
  // какую сложность предложить, null — оставить как есть
  level({ level, run }) { return run <= -this.LOSSES && level > 0 ? level - 1 : run >= this.WINS && level < this.TOP ? level + 1 : null; }
};
