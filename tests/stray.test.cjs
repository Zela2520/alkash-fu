const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '../js', name), 'utf8');
const load = () => vm.runInNewContext(read('stray.js') + ';Stray');

test('Касание, пропустившее повтор, не нажимает кнопку итога, следующее осознанное нажимает', () => {
  const s = load();
  s.press(0, true); s.hold(0);
  assert.equal(s.blocks(900), true, 'палец отпущен поздно, но опущен ещё в бою');
  s.press(1500); assert.equal(s.blocks(1550), false);
});

test('Пока игрок добивает кнопку удара, итог не закрывается, сколько бы он ни бил, а после паузы отвечает', () => {
  const s = load();
  s.hold(0);
  for (let t = 200; t <= 8300; t += 300) { s.press(t); assert.equal(s.blocks(t + 50), true, t); }
  s.press(8900); assert.equal(s.blocks(8950), false);
});

test('Вне итога нажатия не задерживаются, нажатие без касания теряется не больше одного раза', () => {
  const s = load();
  s.press(10); assert.equal(s.blocks(20), false);
  s.press(30, true); s.hold(30);
  assert.equal(s.blocks(5000), true); assert.equal(s.blocks(5001), false);
});

test('Защита включается на экранах после боя, а своя пауза, справка и меню отвечают сразу', () => {
  const ui = read('ui.js'), rule = ui.match(/const afterFight = (.+?);/)?.[1];
  assert.ok(rule);
  const after = vm.runInNewContext(`(${rule})`);
  for (const id of ['over', 'cup', 'champ', 'night', 'trained', 'league']) assert.equal(after(null, id), true, id);
  for (const id of ['pause', 'help', 'league-hold', null]) assert.equal(after(null, id), false, String(id));
  assert.equal(after('menu', 'cup'), false);
});
