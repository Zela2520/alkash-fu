const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Получаем объявленную функцию, не запуская интерфейс.
const source = fs.readFileSync(path.join(__dirname, '../js/ui.js'), 'utf8');
const restore = new Function('CHARS', 'CUP_LEVELS', 'return restoreCup;\n' + source)(Array(8), Array(3));
const pairs = (n, step, done) => Array.from({ length:n }, (_, i) => [2*i*step, (2*i+1)*step, done ? 2 : 0, done ? i%2 : 0]);
const quarter = () => ({ me:0, stage:1, diff:1, out:false, champ:null, net:[pairs(8,1,true), pairs(4,2,false)], stats:{ hits:6, drunk:0, broke:1 } });

test('Продолжаем четвертьфинал и восстанавливаем отсутствующую пару по победителям', () => {
  const full = quarter(), broken = quarter();
  assert.deepEqual(restore(quarter()), full);
  broken.net[1][0] = null;
  assert.deepEqual(restore(broken), full);
  assert.equal(broken.net[1][0], null);
  const old = quarter();
  delete old.stats; old.net.pop();
  assert.deepEqual(restore(old), { ...full, stats:{ hits:0, drunk:0, broke:0 } });
});

test('Некорректный счёт, состав или этап не допускаются в сетку', () => {
  for (const change of [
    c => { c.net[0][0] = null; }, c => { c.net[0][0][2] = '2'; },
    c => { c.net[0][0][0] = 15; }, c => { c.net[0][0][0] = 100; },
    c => { c.net[0][0][3] = 2; }, c => { c.me = 1; },
    c => { c.stage = 12; }, c => { c.net = [Array(8).fill(null)]; },
    c => { c.net[1][0] = [0,2,2,1]; }, c => { c.champ = 0; }
  ]) {
    const c = quarter(); change(c);
    assert.equal(restore(c), null, String(change));
  }
  for (const bad of [null, {}, false, {net:['12345678']}]) assert.equal(restore(bad), null);
});

test('Победитель и вылетевший видят полную сетку, включая счёт финала', () => {
  const cup = { ...quarter(), stage:3, champ:0, net:[pairs(8,1,true), pairs(4,2,true), pairs(2,4,true), pairs(1,8,true)] };
  assert.deepEqual(restore(cup), cup);
  const out = { ...cup, me:1, out:true, outAt:'1/8 финала' };
  assert.deepEqual(restore(out), out);
  assert.equal(restore({ ...out, champ:8 }), null);
});

test('Победитель из правого угла переходит в восстановленную пару на своё место', () => {
  const c = quarter();
  c.me = 3;
  c.net[0][1] = [2,3,1,2];
  c.net[1][0] = null;
  assert.deepEqual(restore(c).net[1][0], [0,3,0,0]);
  const start = { ...quarter(), net:[pairs(8,1,false)], stage:0 };
  assert.deepEqual(restore(start), start);
});
