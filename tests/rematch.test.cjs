const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const code = fs.readFileSync(path.join(__dirname, '../js/rematch.js'), 'utf8');
const Rematch = vm.runInContext(code + ';Rematch', vm.createContext({}));
const play = (level, results, from) => { let s = Rematch.restore(from); for (const won of results) s = Rematch.after(s, level, won); return Rematch.level(s); };

test('Два поражения подряд — предложим полегче, три победы — посложнее', () => {
  assert.equal(play(1, [false]), null); assert.equal(play(1, [false, false]), 0);
  assert.equal(play(1, [true, true]), null); assert.equal(play(1, [true, true, true]), 2);
});
test('Серия прерывается другим исходом и сменой сложности', () => {
  assert.equal(play(1, [false, true, false]), null);
  let s = Rematch.after(Rematch.restore(null), 1, false); s = Rematch.after(s, 2, false); assert.equal(Rematch.level(s), null);
});
test('Легче лёгкого и сложнее чемпиона не бывает', () => {
  assert.equal(play(0, [false, false, false]), null); assert.equal(play(2, [true, true, true, true]), null);
});
test('Испорченное сохранение начинает серию заново', () => {
  for (const bad of [null, 7, {}, { level: 9, run: 2 }, { level: 1, run: 'много' }, { level: 1.5, run: -2 }]) assert.equal(Rematch.level(Rematch.restore(bad)), null);
  assert.equal(Rematch.level(Rematch.restore({ level: 1, run: -2 })), 0);
});
