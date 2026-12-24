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
