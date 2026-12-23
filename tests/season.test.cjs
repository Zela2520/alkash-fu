const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const read = f => fs.readFileSync(path.join(__dirname, '../js', f), 'utf8');

// Холст-заглушка: запоминает цвета, чтобы поймать пропущенное значение в палитре
function load() {
  const colors = [];
  const ctx = () => new Proxy({}, {
    get: (o, k) => k in o ? o[k] : /Gradient$/.test(k) ? () => ({ addColorStop: (_, col) => colors.push(col) }) : k === 'measureText' ? () => ({ width: 50 }) : () => { },
    set: (o, k, v) => { if (/Style$/.test(k)) colors.push(v); o[k] = v; return true; }
  });
  const document = { createElement: () => ({ getContext: ctx }) };
  const context = vm.createContext({ matchMedia: () => ({ matches: false }), document });
  const api = vm.runInContext(read('art.js') + read('season.js') + read('station.js') + read('world.js') + ';({ Season, Stage })', context);
  return { ...api, colors, ctx };
}

test('зима по календарю идёт с декабря по февраль', () => {
  const { Season } = load();
  const at = m => Season.pick('auto', new Date(2026, m, 15));
  assert.deepEqual([11, 0, 1].map(at), ['winter', 'winter', 'winter']);
  for (let m = 2; m < 11; m++) assert.equal(at(m), 'autumn');
});

test('выбор игрока важнее календаря, а мусор в настройках не ломает двор', () => {
  const { Season } = load(), july = new Date(2026, 6, 1), january = new Date(2026, 0, 1);
  assert.equal(Season.pick('winter', july), 'winter');
  assert.equal(Season.pick('autumn', january), 'autumn');
  for (const bad of [null, 5, 'constructor', '']) assert.equal(Season.pick(bad, january), 'winter');
});

test('кнопка перебирает варианты по кругу', () => {
  const { Season } = load();
  const seen = ['auto']; for (let i = 0; i < 3; i++) seen.push(Season.next(seen.at(-1)));
  assert.deepEqual(seen, ['auto', 'autumn', 'winter', 'auto']);
  assert.equal(Season.next('мусор'), 'autumn');
});

test('двор рисуется в оба сезона без пропущенных цветов', () => {
  const { Season, Stage, colors, ctx } = load();
  assert.deepEqual(Object.keys(Season.LOOK.winter).sort(), Object.keys(Season.LOOK.autumn).sort());
  for (const name of ['autumn', 'winter']) {
    colors.length = 0; Stage.build(name);
    assert.equal(Stage.season, name);
    Stage.drawLive(ctx(), 1, .016); Stage.drawFront(ctx(), { x: 0, z: 1 }, 1366, 1, .016);
    assert.ok(colors.length > 100);
    assert.deepEqual(colors.filter(c => c === undefined || /undefined|NaN/.test(c)), []);
  }
});

test('снег не улетает за край двора', () => {
  const { Stage, ctx } = load(); Stage.build('winter');
  for (let i = 0; i < 3000; i++) Stage.drawFront(ctx(), { x: 0, z: 1 }, 1366, i / 60, 1 / 60);
  assert.ok(Stage.leaves.every(l => Math.abs(l.x) <= 1300 && l.y <= 710));
});
