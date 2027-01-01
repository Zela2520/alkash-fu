const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '../js', name), 'utf8');
const load = () => vm.runInNewContext(read('stray.js') + ';Stray');

test('Касание, пропустившее повтор, не нажимает кнопку итога, следующее осознанное нажимает', () => {
  const s = load();
  s.press(true, true, 0); s.hold(0);
  assert.equal(s.blocks(true), true, 'опущен в бою, отпущен на экране итога');
  s.press(false, true, 1500); assert.equal(s.blocks(true), false);
});

test('Пока игрок добивает кнопку удара, итог не закрывается, сколько бы он ни бил, а после паузы отвечает', () => {
  const s = load();
  s.hold(0);
  for (let t = 200; t <= 8300; t += 300) { s.press(false, true, t); assert.equal(s.blocks(true), true, t); }
  s.press(false, true, 8900); assert.equal(s.blocks(true), false);
});

test('Мышь на экране итога отвечает сразу, кнопки самого боя тоже', () => {
  const s = load();
  s.hold(0); s.press(false, false, 50); assert.equal(s.blocks(true), false, 'мышью не бьют');
  s.press(true, true, 5000); assert.equal(s.blocks(false), false, 'пауза и диагностика связи нажимаются в бою');
  s.press(true, false, 9000); assert.equal(s.blocks(true), true, 'щелчок, пропустивший повтор');
  assert.equal(s.blocks(true), false, 'нажатие программы чтения без касания не теряется');
});

test('Защита включается на экранах после боя, а своя пауза, справка и меню отвечают сразу', () => {
  const ui = read('ui.js'), rule = ui.match(/const afterFight = (.+?);/)?.[1];
  assert.ok(rule);
  const after = vm.runInNewContext(`(${rule})`);
  for (const id of ['over', 'cup', 'champ', 'night', 'trained', 'league']) assert.equal(after(null, id), true, id);
  for (const id of ['pause', 'help', 'league-hold', 'spectate', null]) assert.equal(after(null, id), false, String(id));
  assert.equal(after('menu', 'cup'), false);
});
