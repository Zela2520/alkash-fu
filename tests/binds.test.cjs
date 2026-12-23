const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const read = n => fs.readFileSync(path.join(__dirname, '../js', n), 'utf8');
const load = () => vm.runInContext(read('fighter.js').match(/const Keys = [\s\S]*?const human = .*\n/)[0] + "const KEYS = ['l','r','u','d','L','H','B','D','E','Q'];" + read('binds.js') + ';({ Binds, SOLO, DUO1, DUO2, KEYS, Keys, human })', vm.createContext({}));

test('Без настройки клавиши и подписи прежние', () => {
  const { Binds, SOLO, DUO1, KEYS } = load();
  for (const k of KEYS) { assert.ok(SOLO[k].includes(Binds.BASE[k]) && DUO1[k].includes(Binds.BASE[k]), k); assert.equal(Binds.to(Binds.BASE[k]), Binds.BASE[k]); }
  for (const c of ['ArrowLeft', 'Space', 'BracketLeft', 'Enter']) assert.equal(Binds.to(c), c);
  assert.equal(Binds.names('J'), 'J'); assert.equal(Binds.names('держи S'), 'держи S');
});

test('Новая клавиша бьёт, прежняя молчит, подсказки показывают новую', () => {
  const { Binds, SOLO, Keys, human } = load(), read = human(SOLO);
  assert.equal(Binds.set('L', 'KeyF'), true);
  Keys.add(Binds.to('KeyF')); assert.equal(read().L, true); Keys.clear();
  Keys.add(Binds.to('KeyJ')); assert.ok(Object.values(read()).every(v => !v)); Keys.clear();
  assert.equal(Binds.names('J'), 'F'); assert.equal(Binds.names('J / K'), 'F / K'); assert.equal(Binds.names('Shift'), 'Shift');
});

test('Занятая клавиша меняется местами, чужая и служебная не берутся', () => {
  const { Binds, DUO2 } = load();
  Binds.set('L', 'KeyK'); assert.equal(Binds.map.L, 'KeyK'); assert.equal(Binds.map.H, 'KeyJ'); assert.equal(Binds.names('J K'), 'K J', 'имена не подменяются дважды');
  for (const c of ['Escape', 'Enter', 'Tab', 'F5', 'KeyM', 'Space', 'ControlLeft', 'MetaLeft', ...Object.values(DUO2).flat()]) assert.equal(Binds.set('L', c), false, c);
  assert.equal(new Set(Object.values(Binds.map)).size, 10);
});

test('Сохранение: своё восстанавливается, испорченное не ломает управление', () => {
  const a = load().Binds; a.set('Q', 'Digit1'); const { Binds } = load();
  Binds.restore(JSON.parse(JSON.stringify(a.map))); assert.equal(Binds.names('U'), '1');
  for (const bad of [null, 5, {}, { ...a.map, L: 'Escape' }, { ...a.map, L: 'Digit1' }, { ...a.map, L: undefined }]) { Binds.restore(bad); assert.deepEqual({ ...Binds.map }, { ...Binds.BASE }); }
});
