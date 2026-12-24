const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const load = () => vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/walk.js'), 'utf8') + ';Walk', vm.createContext({}));
const IDS = ['a', 'b', 'c', 'd'];

test('После победы следующий — ближайший непобитый, по кругу и не ты сам', () => {
  const W = load();
  let r = W.win([], 'a', 'b', IDS); assert.equal(r.next, 'c'); assert.deepEqual([r.done, r.of], [1, 3]);
  r = W.win(r.beaten, 'a', 'd', IDS); assert.equal(r.next, 'c', 'после последнего — с начала списка, мимо себя и побитых');
  r = W.win(r.beaten, 'a', 'd', IDS); assert.equal(r.done, 2, 'второй раз не засчитан');
});

test('Все побиты: следующего нет, обход начинается заново', () => {
  const W = load(), r = W.win(['b', 'c'], 'a', 'd', IDS);
  assert.equal(r.next, null); assert.equal(r.done, 3); assert.equal(r.beaten.length, 0);
});

test('Сменил бойца или бьёшь двойника: счёт честный, испорченное не ломает', () => {
  const W = load();
  const r = W.win(['b', 'a'], 'b', 'c', IDS); assert.deepEqual([r.done, r.of, r.next], [2, 3, 'd'], 'себя не считаем');
  const t = W.win([], 'a', 'a', IDS); assert.deepEqual([t.done, t.next], [0, 'b'], 'двойник не в счёт');
  for (const bad of [null, 5, 'x', {}, ['?', 7]]) assert.equal(W.win(bad, 'a', 'b', IDS).done, 1);
});
