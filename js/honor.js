// Доска почёта: награды за игру в одиночку. Правила отдельно от экрана.
'use strict';

// Бой описывается так: mode, won, clock — секунд осталось, no — номер боя «Ночи», boss — бой с участковым, champ — выигран турнир,
// me: id бойца, hp — доля здоровья в конце, bac — промилле, drunk — выпито бутылок, combo — лучшая серия.
const Honor = {
  LIST: {
    school: { name: 'Ученик деда Захара', text: 'Пройди тренировку без пропусков', icon: 'M4 10l8-4 8 4-8 4zM7 12v4q5 3 10 0v-4', ok: e => e.mode === 'train' && !e.skipped },
    first: { name: 'Получка', text: 'Выиграй бой у бота', icon: 'M5 7h14v10H5zM12 10a2 2 0 1 0 .1 0M7.500 9.500h.1M16.500 14.500h.1', ok: e => e.won },
    combo: { name: 'Очередь за пивом', text: 'Попади шесть раз подряд', icon: 'M5 16l4-8M10 16l4-8M15 16l4-8', ok: e => e.me?.combo >= 6 },
    clean: { name: 'Ни царапины', text: 'Победи с полным здоровьем', icon: 'M12 5l6 2v5q-1 5-6 7-5-2-6-7V7zM9 12l2 2 4-4', ok: e => e.won && e.me.hp >= 1 },
    edge: { name: 'На честном слове', text: 'Победи, когда здоровья осталось не больше десятой части', icon: 'M12 18S5 14 5 9.500q0-3.500 3.500-3.500 2.500 0 3.500 2.500Q13 6 15.500 6 19 6 19 9.500 19 14 12 18zM12 8.500l-2 3 3 1.500-1.500 3', ok: e => e.won && e.me.hp <= .1 },
    sober: { name: 'Сухой закон', text: 'Победи, не выпив ни капли', icon: 'M10 5h4v3l2 3v8H8v-8l2-3zM5 5l14 14', ok: e => e.won && !e.me.drunk },
    drunk: { name: 'Мастер пьяного кулака', text: 'Победи, имея 3 ‰ и больше', icon: 'M10 5h4v3l2 3v8H8v-8l2-3zM8 13h8', ok: e => e.won && e.me.bac >= 3 },
    // После 1200 шагов по 1/60 на таймере остаётся чуть больше 70 из-за округления.
    swift: { name: 'Пока пельмени варятся', text: 'Выиграй раунд быстрее чем за 20 секунд', icon: 'M12 7a6 6 0 1 0 .1 0M12 10v3l2 1.500M10 4.500h4', ok: e => (e.roundWon || e.won) && Math.round(e.clock * 1000) > 70000 },
    heroes: { name: 'Свой в каждом подъезде', text: 'Выиграй каждым бойцом', icon: 'M6 19V5h12v14zM9.500 8.500h.1M14.500 8.500h.1M9.500 12h.1M14.500 12h.1M11 19v-3h2v3', of: () => CHARS.length, ok: (e, book) => book.by.length === CHARS.length },
    champ: { name: 'Гордость двора', text: 'Выиграй турнир с ботами', icon: 'M8 5h8v4a4 4 0 0 1-8 0zM8 6H5q0 4 3 4M16 6h3q0 4-3 4M12 13v4M9 18h6', ok: e => e.champ },
    night5: { name: 'Полуночник', text: 'Пять побед за одну ночь', icon: 'M17.500 14A6.500 6.500 0 1 1 10.500 5.500a5.500 5.500 0 0 0 7 8.500z', ok: e => e.won && e.no >= 5 },
    cop: { name: 'Договорились', text: 'Победи участкового в «Ночи на районе»', icon: 'M12 5l2 4.500 5 .5-3.700 3.300 1 4.700-4.300-2.500-4.300 2.500 1-4.700L5 10l5-.5z', ok: e => e.won && e.boss },
    night10: { name: 'Хозяин района', text: 'Десять побед за одну ночь', icon: 'M5 17l-1-9 4.500 3.500L12 6l3.500 5.500L20 8l-1 9z', ok: e => e.won && e.no >= 10 }
  },
  // Вторая одежда бойца. Победы над соседями хранятся парами: боец * 8 + соперник.
  WEAR: 'Победи всех соседей, выиграй турнир с ботами или продержись пять побед за ночь: этот боец получит вторую одежду.',
  foes: (book, me) => book.beat.filter(n => (n / CHARS.length | 0) === me).map(n => n % CHARS.length),
  beaten(book, me) { return this.foes(book, me).length; },
  // сколько соседей осталось победить до второй одежды; открыта — пусто
  rest(book, me) {
    const n = book.wear.includes(me) ? 0 : CHARS.length - 1 - this.beaten(book, me);
    return n ? `${n} ${n === 1 ? 'соседа' : 'соседей'}` : '';
  },
  fresh: () => ({ got: [], by: [], wear: [], beat: [] }),
  restore(book) {
    const list = (a, of) => [...new Set(Array.isArray(a) ? a : [])].filter(i => Number.isInteger(i) && i >= 0 && i < of);
    const ok = Array.isArray(book?.got) && Array.isArray(book.by), n = CHARS.length;
    const got = [...new Set(ok ? book.got : [])].filter(id => Object.hasOwn(this.LIST, id)), by = list(ok && book.by, n);
    // Раньше не записывали, кем взяли титул и ночь: одежду получает первый победивший боец.
    const wear = book?.wear ? list(book.wear, n) : got.includes('champ') || got.includes('night5') ? by.slice(0, 1) : [];
    return { got, by, wear, beat: list(book?.beat, n * n).filter(i => i % (n + 1)) };
  },
  // записывает бой в книгу и возвращает новые награды
  earn(book, e) {
    const add = (key, n) => book[key].includes(n) || book[key].push(n);
    if (e.won) {
      add('by', e.me.id);
      if (e.foe < CHARS.length && e.foe !== e.me.id) add('beat', e.me.id * CHARS.length + e.foe);
      if (e.champ || e.no >= 5) add('wear', e.me.id);
    }
    CHARS.forEach((c, i) => { if (this.beaten(book, i) === CHARS.length - 1) add('wear', i); });
    const now = Object.keys(this.LIST).filter(id => !book.got.includes(id) && this.LIST[id].ok(e, book));
    book.got.push(...now); return now;
  }
};
