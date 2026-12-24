// Обход двора: после победы над ботом — следующий непобитый боец, а когда побиты все — турнир.
'use strict';

const Walk = {
  // saved — id побитых раньше; двойник и сам боец в счёт не идут
  win(saved, me, foe, ids) {
    const others = ids.filter(i => i !== me), all = [...(Array.isArray(saved) ? saved : []), ...(foe === me ? [] : [foe])], beaten = ids.filter(i => all.includes(i));
    const left = others.filter(i => !beaten.includes(i)), at = ids.indexOf(foe);
    return { beaten: left.length ? beaten : [], done: others.length - left.length, of: others.length, next: left.find(i => ids.indexOf(i) > at) ?? left[0] ?? null };
  }
};
