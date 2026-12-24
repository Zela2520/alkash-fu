const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const load = () => vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/basics.js'), 'utf8') + ';Basics', vm.createContext({}));
const NAMES = { l: 'A', r: 'D', L: 'J', H: 'K', B: 'Shift', D: 'L' };
const seen = (B, ...keys) => { const cur = {}; for (const k of keys) cur[k] = true; return B.see(cur); };

test('Новичок видит все основные клавиши, нажатое исчезает', () => {
  const B = load(); B.restore(null, false);
  assert.equal(B.hint(NAMES), 'A D — ходить   J — бить   K — сильно   Shift — блок   L — уворот');
  seen(B, 'l'); seen(B, 'L'); assert.equal(B.hint(NAMES), 'K — сильно   Shift — блок   L — уворот');
});

test('Пока не освоены удары, подсказка главнее предметов, потом уступает им', () => {
  const B = load(); B.restore(null, false); assert.equal(B.pick('I — поднять', NAMES), B.hint(NAMES));
  seen(B, 'L'); seen(B, 'H'); assert.equal(B.pick('I — поднять', NAMES), 'I — поднять'); assert.match(B.pick('', NAMES), /блок/);
  seen(B, 'r', 'B', 'D'); assert.equal(B.pick('', NAMES), '');
});

test('Освоенное сохраняется, бывалому подсказок нет, испорченное не ломает', () => {
  const B = load(); B.restore(null, false); assert.equal(seen(B, 'H'), true, 'есть что сохранить'); assert.equal(seen(B, 'H'), false);
  const C = load(); C.restore(JSON.parse(JSON.stringify(B.done)), false); assert.ok(!C.hint(NAMES).includes('сильно'));
  C.restore(null, true); assert.equal(C.hint(NAMES), '');
  for (const bad of [5, 'x', {}, ['?']]) { C.restore(bad, false); assert.ok(C.hint(NAMES).includes('бить')); }
});

const body = o => ({ stam: 100, bac: 0, risk: 0, sick: 0, ...o });
test('Пояснение появляется в момент события, держится несколько секунд и больше не повторяется', () => {
  const B = load(); B.restore(null, false, null);
  assert.equal(B.explain(body(), .1), false); assert.equal(B.note, '');
  assert.equal(B.explain(body({ stam: 5 }), .1), true, 'есть что сохранить'); assert.match(B.note, /сил/i);
  assert.equal(B.pick('I — поднять', NAMES), B.note, 'важнее остальных подсказок');
  for (let t = 0; t < B.SHOW + 1; t += .1) B.explain(body({ stam: 5 }), .1);
  assert.equal(B.note, '');
});

test('События показываются по очереди, рассказанное сохраняется, бывалому молчим', () => {
  const B = load(); B.restore(null, false, null); const said = new Set();
  for (let t = 0; t < 40; t += .1) { B.explain(body({ stam: 5, bac: 2, risk: .3, sick: 3 }), .1); if (B.note) said.add(B.note); }
  assert.equal(said.size, Object.keys(B.NOTES).length);
  const C = load(); C.restore(null, false, JSON.parse(JSON.stringify(B.told))); assert.equal(C.explain(body({ bac: 2 }), .1), false); assert.equal(C.note, '');
  C.restore(null, true, null); assert.equal(C.explain(body({ stam: 0 }), .1), false);
});

test('Совет новичку: простой боец, потом спокойный соперник, и никогда не он сам', () => {
  const B = load(), art = fs.readFileSync(path.join(__dirname, '../js/art.js'), 'utf8');
  for (const id of B.FIRST) assert.ok(art.includes(`id: '${id}'`), id);
  assert.doesNotMatch(art.match(new RegExp(`id: '${B.FIRST[1]}'[\\s\\S]*?way: \\{([^}]*)\\}`))[1], /counter/, 'кто отвечает на напор, новичку не лёгкий соперник');
  const ids = ['kuzmich', ...B.FIRST].reverse(), name = i => ids[i];
  assert.equal(name(B.advise(ids, [])), B.FIRST[0]);
  assert.equal(name(B.advise(ids, [ids.indexOf('kuzmich')])), B.FIRST[1]);
  assert.equal(name(B.advise(ids, [ids.indexOf(B.FIRST[1])])), B.FIRST[0], 'взял спокойного — в соперники другой');
});
