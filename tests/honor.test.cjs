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
  for (const bad of [null, 5, 'x', [], { got: 1 }, { got: ['first'] }]) assert.deepEqual(plain(Honor.restore(bad)), { got: [], by: [] });
  assert.deepEqual(plain(Honor.restore({ got: ['first', 'first', 'constructor', 7], by: [0, 0, 99, -1, 'a', 2] })), { got: ['first'], by: [0, 2] });
});

test('У каждой награды есть имя, условие и значок', () => {
  const all = Object.values(Honor.LIST); assert.equal(all.length, 13);
  for (const x of all) assert.ok(x.name && x.text && x.icon && typeof x.ok === 'function');
});

function tab(storage, G = {}) {
  const elements = { honor: { classList: { contains: () => true } } }, events = {};
  const ui = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../js/honor-ui.js'), 'utf8') +
    '\nhonorUI({show() {}})', {
      G, Honor, Snd: { play() {} }, setTimeout() {},
      document: { getElementById: id => elements[id] ||= {} },
      addEventListener(type, cb) { events[type] = cb; },
      store: { get: k => plain(storage?.[k] ?? null), set(k,v) { if (storage) storage[k] = plain(v); } }
    });
  return { ...ui, elements, notify() { events.storage?.({ key: 'alkashfu.honor' }); } };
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
