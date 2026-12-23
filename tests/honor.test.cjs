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
