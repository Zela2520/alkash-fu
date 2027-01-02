const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const code = ['art','world','fighter','honor'].map(name => fs.readFileSync(path.join(__dirname, '../js', name + '.js'), 'utf8')).join('\n');
const { Honor, CHARS } = vm.runInContext(code + ';({ Honor, CHARS })', vm.createContext({ matchMedia: () => ({}), Snd: { play() {} } }));
const plain = x => JSON.parse(JSON.stringify(x));
// обычная победа: пил, получал, долго возился
const win = (extra = {}, me = {}) => ({ mode: 'solo', won: true, clock: 40, ...extra, me: { id: 0, hp: .5, bac: 1, drunk: 1, combo: 2, ...me } });
const got = (e, book = Honor.fresh()) => plain(Honor.earn(book, e));

test('Каждая награда даётся за своё', () => {
  assert.deepEqual(got(win()), ['first']);
  for (const [id, e] of Object.entries({
    sober: win({}, { drunk: 0 }), clean: win({}, { hp: 1 }), edge: win({}, { hp: .08 }), drunk: win({}, { bac: 3.2 }),
    swift: win({ clock: 71 }), night5: win({ mode: 'night', no: 5 })
  })) assert.deepEqual(got(e).filter(x => x !== 'first'), [id], id);
  assert.deepEqual(got(win({ mode: 'night', no: 10 })), ['first', 'night5', 'night10']);
  assert.deepEqual(got({ mode: 'train', skipped: 0 }), ['school']);
  assert.deepEqual(got({ mode: 'train', skipped: 1 }), []);
  assert.deepEqual(got(win({ mode: 'cup', champ: true })), ['first', 'champ']);
});

test('За поражение дают только серию', () => {
  assert.deepEqual(got({ ...win({ clock: 80, mode: 'night', no: 10 }, { hp: 0, drunk: 0, bac: 4, combo: 6 }), won: false }), ['combo']);
});

test('Награда даётся один раз и сохраняется', () => {
  const book = Honor.fresh();
  assert.deepEqual(got(win(), book), ['first']);
  assert.deepEqual(got(win(), book), []);
  assert.deepEqual(got(win(), Honor.restore(plain(book))), []);
});

test('«Свой в каждом подъезде» требует победы каждым бойцом', () => {
  const book = Honor.fresh();
  for (let id = 0; id < CHARS.length - 1; id++) { got(win({}, { id }), book); got(win({}, { id }), book); }
  assert.equal(book.got.includes('heroes'), false);
  assert.equal(book.by.length, CHARS.length - 1);
  assert.deepEqual(got(win({}, { id: CHARS.length - 1 }), book), ['heroes']);
});

test('Испорченное сохранение превращается в пустую доску, чужие записи отбрасываются', () => {
  for (const bad of [null, 5, 'x', [], { got: 1 }, { got: ['first'] }]) assert.deepEqual(plain(Honor.restore(bad)), { got: [], by: [], wear: [], beat: [] });
  assert.deepEqual(plain(Honor.restore({ got: ['first', 'first', 'constructor', 7], by: [0, 0, 99, -1, 'a', 2] })), { got: ['first'], by: [0, 2], wear: [], beat: [] });
});

test('У каждой награды есть имя, условие и значок', () => {
  const all = Object.values(Honor.LIST); assert.equal(all.length, 13);
  for (const x of all) assert.ok(x.name && x.text && x.icon && typeof x.ok === 'function');
});

function tab(storage, G = {}) {
  const document = { getElementById: id => elements[id] ||= { focus() {} } };
  const elements = { honor: { classList: { contains: () => true } } }, events = {};
  const ui = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../js/honor-ui.js'), 'utf8') +
    '\nhonorUI({show() {}, face: i => \'face\' + i})', {
      G, Honor, CHARS, Snd: { play() {} }, setTimeout() {},
      document,
      addEventListener(type, cb) { events[type] = cb; },
      store: { get: k => plain(storage?.[k] ?? null), set(k,v) { if (storage) storage[k] = plain(v); } }
    });
  return { ...ui, elements, document, notify() { events.storage?.({ key: 'alkashfu.honor' }); } };
}

test('Вторая вкладка не стирает награды и победы бойцов из первой', () => {
  const data = {}, a = tab(data), b = tab(data);
  a.note(win());
  b.note(win({}, { id: 1, drunk: 0 }));
  assert.deepEqual(data.honor, { got: ['first','sober'], by: [0,1] });
  assert.match(b.elements.medal.innerHTML, /Сухой закон/);
  a.elements.honor.scrollTop = 275; a.open();
  assert.equal(a.elements.honor.scrollTop, 0, 'список открывается с начала');
  assert.equal(a.elements['honor-n'].textContent, '2 из 13');
  assert.match(a.elements['honor-list'].innerHTML, /Уже 2 из/);
});

test('Одновременные победы объединяются на открытой доске без повторной плашки', () => {
  const data = {}, a = tab(data);
  a.note(win());
  a.open();
  data.honor = { got: ['first', 'clean'], by: [1] };
  a.notify();
  assert.deepEqual(data.honor.by.sort(), [0,1]);
  assert.equal(a.elements['honor-n'].textContent, '2 из 13');
  assert.match(a.elements.medal.innerHTML, /Получка/);
});

test('При запрете хранилища награды доступны до перезагрузки', () => {
  const a = tab(null);
  a.note(win());
  a.note({ mode: 'train', skipped: 0 });
  a.open();
  assert.equal(a.elements['honor-n'].textContent, '2 из 13');
});

test('Последние победы разными бойцами в двух вкладках собирают общую награду', () => {
  const data = { honor: { got: ['first'], by: CHARS.slice(2).map((_,i) => i+2) } };
  const a = tab(data);
  a.note(win());
  data.honor.by = data.honor.by.filter(id => id !== 0).concat(1);
  a.notify();
  assert.ok(data.honor.got.includes('heroes'));
  assert.equal(data.honor.by.length, CHARS.length);
  const saved = data.honor;
  a.notify();
  assert.equal(data.honor, saved, 'не перезаписываем одинаковый набор');
});

function round(mode, ticks, winner = 0, extra = {}) {
  const data = {};
  const G = vm.runInNewContext(code + fs.readFileSync(path.join(__dirname, '../js/game.js'), 'utf8') + '\nG',
    { matchMedia: () => ({}), Snd: { play() {} } });
  tab(data, G);
  G.start({ mode, p1: 0, p2: 1, ...extra });
  G.phase = 'fight';
  for (let i=0; i<ticks; i++) G.clock -= 1/60;
  G.end(G.f[winner] ?? null);
  return data;
}

test('Быстрый первый раунд даёт только награду за скорость, победа в матче ещё не засчитана', () => {
  for (const mode of ['solo','cup','night']) {
    assert.deepEqual(round(mode,1199).honor, { got:['swift'], by:[] }, mode);
  }
});

test('Ровно 20 секунд, ничья, победа бота и несоревновательные режимы не дают награду', () => {
  assert.deepEqual(round('solo',1200), {});
  assert.deepEqual(got(win({clock:70.00000000000114})), ['first']);
  assert.deepEqual(round('solo',900,1), {});
  assert.deepEqual(round('solo',900,null), {});
  for (const mode of ['demo','duo','online','train','tare']) assert.deepEqual(round(mode,900), {}, mode);
  assert.deepEqual(round('solo',900,0,{warm:true}), {}, 'разминка в ожидании друга');
});

test('Вторую одежду бойцу дают за обход двора, титул или пять побед за ночь', () => {
  const worn = e => { const book = Honor.fresh(); Honor.earn(book, e); return plain(book.wear); };
  for (const e of [win({ mode: 'cup', champ: true }, { id: 3 }), win({ mode: 'night', no: 5 }, { id: 3 }), win({ mode: 'night', no: 9 }, { id: 3 })]) assert.deepEqual(worn(e), [3]);
  for (const e of [win(), win({ mode: 'night', no: 4 }), win({ mode: 'cup' }), { ...win({ champ: true, no: 7 }), won: false }]) assert.deepEqual(worn(e), []);
  assert.deepEqual(plain(Honor.restore({ got: [], by: [1], wear: [2, 2, 99, '1', -1] })), { got: [], by: [1], wear: [2], beat: [] });
  assert.deepEqual(plain(Honor.restore({ got: ['first'], by: [1] })), { got: ['first'], by: [1], wear: [], beat: [] }, 'прежнее сохранение');
  for (const id of ['champ', 'night5']) assert.deepEqual(plain(Honor.restore({ got: [id], by: [5, 1] })).wear, [5], 'прежний титул засчитан');
  assert.deepEqual(plain(Honor.restore({ got: ['champ'], by: [5], wear: [] })).wear, [], 'пустой список не дополняется');
});

test('Одежда надевается сразу, снимается и надевается кнопкой, обе вкладки её помнят', () => {
  const data = {}, a = tab(data), b = tab(data);
  assert.equal(a.wears(3), false);
  a.note(win({ champ: true }, { id: 3 })); assert.equal(a.wears(3), true);
  assert.match(a.elements.medal.innerHTML, /face11.*Вторая одежда.*Тётя Зина/, 'плашка первой');
  a.note(win({ champ: true }, { id: 3 })); assert.deepEqual(data.wear.wear, [3], 'второй раз не даётся');
  b.notify(); assert.equal(b.wears(3), true); assert.equal(b.wears(4), false);
  b.toggle(3); a.notify(); assert.equal(b.wears(3), false); assert.equal(a.wears(3), false, 'другая вкладка');
  assert.equal(tab(data).wears(3), false, 'после перезагрузки');
  a.toggle(3); b.notify(); assert.equal(b.wears(3), true); a.toggle(4); assert.equal(a.wears(4), false, 'закрытую не надеть');
  const c = tab(null); c.note(win({ champ: true }, { id: 2 })); assert.equal(c.wears(2), true); c.toggle(2); assert.equal(c.wears(2), false, 'без хранилища до перезагрузки');
  data.plain = 'мусор'; assert.equal(tab(data).wears(3), true);
});

test('Вторая одежда меняет только вид: сила, имя и номера прежние, двойник выходит в обычной', () => {
  const { G, CHARS, TWINS, who } = vm.runInNewContext(code + fs.readFileSync(path.join(__dirname, '../js/game.js'), 'utf8') + '\n({ G, CHARS, TWINS, who })', { matchMedia: () => ({}), Snd: { play() {} } });
  const N = CHARS.length, before = JSON.stringify(CHARS);
  for (let i = 0; i < N; i++) {
    const look = TWINS[CHARS[i].id], own = CHARS[i], colors = Object.keys(look).filter(k => k !== 'name'), same = (ch, from) => colors.every(k => ch[k] === from[k]);
    for (const p2 of [i, i + N, (i + 1) % N, 2 * N]) {
      G.start({ mode: 'solo', p1: i, p2, diff: 1, wear: true }); const [a, b] = G.f;
      assert.ok(same(a.ch, look)); assert.equal(G.o.p1, i);
      assert.deepEqual(plain({ ...a.ch, ...Object.fromEntries(colors.map(k => [k, own[k]])) }), plain(own), 'остальное прежнее');
      if (b.ch.id === own.id) { assert.ok(same(b.ch, own)); assert.equal(b.ch.name, look.name); }
      else assert.deepEqual(plain(b.ch), plain(who(p2)));
    }
    G.start({ mode: 'night', p1: i, p2: i + N, diff: 1, goal: 1, ch: { ...own, hp: 200 }, wear: true });
    assert.equal(G.f[0].ch.hp, 200); assert.ok(same(G.f[0].ch, look));
    G.start({ mode: 'solo', p1: i, p2: i, diff: 1, wear: false }); assert.ok(same(G.f[0].ch, own) && same(G.f[1].ch, look));
  }
  assert.equal(JSON.stringify(CHARS), before, 'общий список не испорчен');
});

test('Соседей считают отдельно каждому бойцу: чужие победы, двойник, босс и поражение не в счёт', () => {
  const book = Honor.fresh(), beat = (id, foe, won = true) => Honor.earn(book, { ...win({ foe }, { id }), won });
  for (const foe of [1, 2, 4, 5, 6, 7]) beat(0, foe);
  beat(3, 0); beat(3, 3); beat(0, 11); beat(0, 16); beat(0, 3, false); beat(0, 7);
  assert.deepEqual(plain(book.wear), []); assert.deepEqual([0, 3, 1].map(i => Honor.beaten(book, i)), [6, 1, 0]);
  beat(0, 3); assert.deepEqual(plain(book.wear), [0], 'одежда у того, кто побил всех');
  assert.deepEqual(plain(Honor.restore(book)), plain(book)); assert.deepEqual(plain(Honor.restore({ ...book, beat: [0, 9, 64, -1, '1', 1, 1] }).beat), [1]);
});

test('Бой передаёт соперника, счёт соседей складывается из двух вкладок, старая версия игры одежду не стирает', () => {
  const data = {}, G = { solo: true, o: { mode: 'solo', p1: 2, p2: 0 }, f: [{ ch: { hp: 100 }, hp: 50, stats: {} }] }, a = tab(data, G), b = tab(data, G);
  for (const foe of [0, 1, 3]) { G.o.p2 = foe; a.fight(true); }
  for (const foe of [4, 5, 6]) { G.o.p2 = foe; b.fight(true); }
  a.open(); assert.match(a.elements.wear.innerHTML, /побито соседей 6 из 7/); assert.equal(a.wears(2), false);
  G.o.p2 = 7; a.fight(true); assert.equal(a.wears(2), true);
  data.honor = { got: ['first'], by: [1] }; assert.equal(tab(data).wears(2), true);
});

test('Запись из другой вкладки не сбивает фокус с бойца, а при всех открытых счёт не объясняют', () => {
  const data = { wear: { wear: [2], beat: [] } }, a = tab(data); let focused = 0;
  a.open(); assert.match(a.elements['wear-p'].textContent, /побито этим бойцом/);
  a.elements.wear.children = { 2: { focus: () => focused++ } };
  a.document.activeElement = { dataset: { i: '2' } }; a.notify(); assert.equal(focused, 1);
  a.document.activeElement = { dataset: {} }; a.notify(); assert.equal(focused, 1);
  data.wear.wear = CHARS.map((_, i) => i); a.notify(); assert.doesNotMatch(a.elements['wear-p'].textContent, /побито этим/);
});

test('Остаток до второй одежды написан правильно и пропадает, когда она открыта', () => {
  const rest = (n, wear = []) => Honor.rest({ ...Honor.fresh(), wear, beat: [1, 2, 3, 4, 5, 6, 7].slice(0, n) }, 0);
  assert.deepEqual([0, 2, 3, 5, 6, 7].map(n => rest(n)), ['7 соседей', '5 соседей', '4 соседей', '2 соседей', '1 соседа', '']); assert.equal(rest(2, [0]), '');
  const ui = tab({ wear: { wear: [1], beat: [2, 3] } }); assert.deepEqual([0, 1, 2].map(i => ui.rest(i)), ['5 соседей', '', '7 соседей'], 'экран отдаёт счёт из сохранения');
  const data = { wear: { wear: [], beat: [2, 3, 15] } }, other = tab(data); data.wear = { wear: [], beat: [2, 3, 4, 15] }; assert.deepEqual(plain(other.foes(0)), [2, 3, 4], 'свежий счёт из другой вкладки'); assert.deepEqual(plain(other.foes(1)), [7]);
});
