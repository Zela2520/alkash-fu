const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const code = ['art','world','fighter','gamepad'].map(name =>
  fs.readFileSync(path.join(__dirname, '../js', name + '.js'), 'utf8')).join('\n');
function load(getGamepads) {
  const pads = [null, null, null, null];
  const game = vm.runInContext(code + ';({ Keys, SOLO, DUO1, DUO2, Pads, human })', vm.createContext({ matchMedia: () => ({}), navigator: { getGamepads: getGamepads || (() => pads) } }));
  const pad = (index, pressed = [], axes = [0, 0]) => ({ index, connected: true, mapping: 'standard', axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: +pressed.includes(i) })) });
  return { ...game, pads, pad };
}
const held = o => Object.keys(o).filter(k => o[k]).join('');

test('Кнопки и стик геймпада управляют бойцом', () => {
  const { Pads, SOLO, human, pads, pad } = load();
  const me = human(SOLO);
  for (const [buttons, axes, want] of [
    [[], [-1, 0], 'l'], [[], [1, 0], 'r'], [[], [0, 1], 'd'], [[0], [0, 0], 'u'], [[12], [0, 0], 'u'], [[14], [0, 0], 'l'],
    [[2], [0, 0], 'L'], [[3], [0, 0], 'H'], [[1], [0, 0], 'D'], [[7], [0, 0], 'B'], [[4], [0, 0], 'E'], [[5], [0, 0], 'Q'],
    [[2], [0, 1], 'dL'], [[], [.2, -.2], '']]) {
    pads[0] = pad(0, buttons, axes); Pads.poll();
    assert.equal(held(me()), want);
  }
});

test('Один геймпад достаётся второму игроку, при двух у каждого свой', () => {
  const { Pads, DUO1, DUO2, human, pads, pad } = load();
  const a = human(DUO1), b = human(DUO2);
  pads[2] = pad(2, [2]); Pads.poll();
  assert.deepEqual([held(a()), held(b())], ['', 'L']);
  pads[2] = pad(2); pads[3] = pad(3); Pads.poll(); Pads.regroup();
  pads[2] = pad(2, [2]); pads[3] = pad(3, [3]); Pads.poll();
  assert.deepEqual([held(a()), held(b())], ['L', 'H']);
});

test('Отключённый геймпад отпускает кнопки, клавиатура не страдает', () => {
  const { Pads, Keys, SOLO, human, pads, pad } = load();
  const me = human(SOLO);
  pads[0] = pad(0, [2]); Pads.poll(); Keys.add('KeyD');
  assert.equal(held(me()), 'rL');
  pads[0] = null; Pads.poll();
  assert.equal(held(me()), 'r');
});

test('В меню нажатие срабатывает один раз, пауза отдельной кнопкой', () => {
  const { Pads, pads, pad } = load();
  const seen = []; Pads.onPress = k => seen.push(k);
  pads[0] = pad(0, [0]); Pads.poll(); Pads.poll();
  pads[0] = pad(0, [], [0, 1]); Pads.poll(); Pads.poll();
  pads[0] = pad(0, [1]); Pads.poll(); pads[0] = pad(0, [9]); Pads.poll();
  assert.deepEqual(seen, ['ok', 'down', 'back', 'pause']);
});

test('Короткий удар между шагами боя доходит до своего игрока ровно один раз', () => {
  const { Pads, SOLO, DUO1, DUO2, human, pads, pad } = load();
  const me = human(SOLO), first = human(DUO1), second = human(DUO2);
  pads[0] = pad(0, [2]); Pads.poll();
  pads[0] = pad(0); Pads.poll(); Pads.poll();
  assert.equal(held(me()), 'L');
  assert.equal(held(me()), '');
  pads[1] = pad(1); Pads.poll(); Pads.regroup();
  pads[0] = pad(0, [3]); pads[1] = pad(1, [1]); Pads.poll();
  pads[0] = pad(0); pads[1] = pad(1); Pads.poll();
  assert.equal(held(second()), 'D');
  assert.equal(held(first()), 'H');
  assert.equal(held(first()) + held(second()), '');
});

test('После отключения нет чужих отложенных нажатий и подсказок пропавшего геймпада', () => {
  const { Pads, Keys, SOLO, human, pads, pad } = load();
  const me = human(SOLO);
  pads[0] = pad(0, [3]); Pads.poll();
  assert.equal(Pads.on, true);
  pads[0] = pad(0); Pads.poll();
  Keys.press('KeyD'); Keys.delete('KeyD');
  pads[0] = null; Pads.poll();
  assert.equal(held(me()), 'r', 'клавиатура не теряет свой короткий шаг');
  assert.equal(Pads.on, false);
  pads[0] = pad(0, [2]); Pads.poll();
  pads[0] = null; pads[1] = pad(1, [3]); Pads.poll();
  assert.equal(held(me()), 'H', 'при замене геймпада старый удар не переносится');
  pads[1] = pad(1, [1]); Pads.poll();
  pads[1] = pad(1); Pads.poll();
  Keys.clear();
  assert.equal(held(me()), '', 'сброс при паузе очищает и отложенные нажатия');
});

test('Запрет геймпадов не останавливает бой и не даёт ошибок на каждом кадре', () => {
  let calls = 0;
  const { Pads, Keys, SOLO, human, pad } = load(() => {
    if (++calls === 1) return [pad(0, [2])];
    throw Object.assign(new Error('gamepad disabled'), {name:'SecurityError'});
  });
  const me = human(SOLO);
  Pads.poll();
  assert.equal(Pads.on, true);
  Keys.press('KeyD');
  for (let frame = 0; frame < 60; frame++) Pads.poll();
  assert.equal(Pads.on, false);
  assert.equal(held(me()), 'r');
  assert.equal(Pads.list().length, 0, 'настройки вибрации тоже проверяют список');
  assert.equal(calls, 2);
});

test('Временная ошибка чтения геймпада не отключает его навсегда', () => {
  let failed = false;
  const { Pads, SOLO, human, pad } = load(() => {
    if (!failed) { failed = true; throw Error('unavailable'); }
    return [pad(0, [2])];
  });
  Pads.poll(); Pads.poll();
  assert.equal(held(human(SOLO)()), 'L');
});

test('Один из двух геймпадов пропал: оставшийся ведёт прежнего бойца, в новом выборе места раздаются заново', () => {
  for (const [gone, want, side] of [[1, ['H', ''], 0], [0, ['', 'H'], 1]]) {
    const { Pads, DUO1, DUO2, human, pads, pad } = load();
    const a = human(DUO1), b = human(DUO2);
    pads[0] = pad(0); pads[1] = pad(1); Pads.poll();
    pads[gone] = null; pads[1 - gone] = pad(1 - gone, [3]); Pads.poll(); Pads.poll();
    assert.deepEqual([held(a()), held(b())], want);
    assert.deepEqual([Pads.owns(0, true), Pads.owns(1, true)], [side === 0, side === 1], 'подсказки у того же бойца');
    assert.equal(Pads.of(side, true)?.index, 1 - gone); assert.equal(Pads.of(1 - side, true), undefined, 'вибрация тоже');
    Pads.regroup(); Pads.poll(); Pads.poll();
    assert.deepEqual([held(a()), held(b())], ['', 'H']);
  }
});

test('Пропажа геймпада сообщается один раз и только если им играли в этом бою', () => {
  const { Pads, pads, pad } = load();
  let lost = 0; Pads.onLost = () => lost++;
  pads[0] = pad(0); Pads.poll(); pads[0] = null; Pads.poll();
  assert.equal(lost, 0, 'лежал без дела');
  pads[0] = pad(0, [2]); Pads.poll(); pads[0] = pad(0); Pads.poll();
  pads[0] = null; Pads.poll(); Pads.poll();
  assert.equal(lost, 1);
  pads[0] = pad(0, [2]); Pads.poll(); pads[0] = pad(0); Pads.poll(); Pads.newFight();
  pads[0] = null; Pads.poll();
  assert.equal(lost, 1, 'следующий бой шёл на клавиатуре');
});

test('Второй геймпад, подключённый посреди боя, достаётся первому игроку и не отбирает бойца у второго', () => {
  for (const [old, fresh] of [[0, 1], [1, 0]]) {
    const { Pads, DUO1, DUO2, human, pads, pad } = load();
    const a = human(DUO1), b = human(DUO2);
    pads[old] = pad(old); Pads.poll();
    pads[fresh] = pad(fresh, [3]); pads[old] = pad(old, [2]); Pads.poll(); Pads.poll();
    assert.deepEqual([held(a()), held(b())], ['H', 'L']);
    pads[old] = null; pads[fresh] = pad(fresh); Pads.poll();
    pads[old] = pad(old, [2]); Pads.poll();
    assert.deepEqual([held(a()), held(b())], ['', 'L'], 'вернулся на своё место');
  }
});

test('Кнопка, которой закрыли меню, не бьёт в бою, пока её не отпустят', () => {
  const { Pads, Keys, SOLO, human, pads, pad } = load();
  const me = human(SOLO);
  for (const [button, key] of [[0, 'u'], [1, 'D']]) {
    pads[0] = pad(0); Pads.poll();
    Pads.onPress = () => { Keys.clear(); Pads.settle(); };
    pads[0] = pad(0, [button], [1, 0]); Pads.poll(); Pads.onPress = () => { };
    Pads.poll();
    assert.equal(held(me()), 'r', 'стик ведёт сразу, кнопка меню молчит');
    pads[0] = pad(0, [button, 12]); Pads.poll();
    assert.equal(held(me()), 'u', 'крестовина вверх прыгает, хотя кнопка меню ещё зажата');
    pads[0] = pad(0); Pads.poll(); me();
    pads[0] = pad(0, [button]); Pads.poll();
    assert.equal(held(me()), key, 'после отпускания кнопка снова работает');
  }
});
