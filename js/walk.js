// Обход двора: после победы над ботом — следующий непобитый боец, а когда побиты все — турнир.
'use strict';

const Walk = {
  TOP: .6,
  // уровень следующего боя: от выбранной сложности (0–2) понемногу вверх
  climb: (diff, done, of) => Math.min(2, diff + Walk.TOP * done / (of - 1)),
  ease: (level, diff) => Math.max(diff, level - .2),
  // saved — id побитых раньше; двойник и сам боец в счёт не идут
  win(saved, me, foe, ids) {
    const all = [...(Array.isArray(saved) ? saved : []), ...(foe === me ? [] : [foe])], beaten = ids.filter(i => all.includes(i)), step = this.count(beaten, me, ids, foe);
    return { beaten: step.next ? beaten : [], ...step };
  },
  count(beaten, me, ids, foe) {
    const others = ids.filter(i => i !== me), left = others.filter(i => !beaten.includes(i)), at = ids.indexOf(foe);
    return { done: others.length - left.length, of: others.length, next: left.find(i => ids.indexOf(i) > at) ?? left[0] ?? null };
  },
  // Незаконченный обход для меню или null
  state(saved, me, ids, foe) {
    if (!Array.isArray(saved) || !ids.includes(me)) return null;
    const step = this.count(saved, me, ids, foe);
    return step.done && step.next ? step : null;
  }
};
