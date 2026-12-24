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

function match(cup) {
  const script = ['art','world','fighter','game','bracket'].map(file =>
    fs.readFileSync(path.join(__dirname, '../js', file + '.js'), 'utf8')).join('\n');
  const G = new Function('matchMedia', 'Snd', script + '\nreturn G;')(() => ({}), { play() {} });
  const result = new Function('Bracket', 'return scoreCup;\n' + source)({ autoScore: () => [2,0] });
  const row = cup.net[cup.stage][0];
  let saves = 0;
  const onDecided = (won,a) => {
    if (result(cup, row, '1/4 финала', won, a, G.f[1])) saves++;
  };
  G.start({ mode:'cup', p1:cup.me, p2:row[0] === cup.me ? row[1] : row[0], onDecided });
  G.onEnd = w => onDecided(w === G.f[0], G.f[0]);
  return { G, saves: () => saves, end(side) { G.phase = 'fight'; G.end(G.f[side]); } };
}

test('Сетка меняется только при решающей победе, до показа повтора и только один раз', () => {
  const cup = quarter(), { G, saves, end } = match(cup);
  G.f[0].stats.hits = 4;
  end(0);
  assert.equal(saves(), 0);
  assert.equal(cup.stage, 1);
  end(1); end(0);
  assert.equal(G.phase, 'ko');
  assert.equal(saves(), 1);
  assert.deepEqual(cup.net[1][0], [0,2,2,1]);
  assert.equal(restore(cup).stage, 2);
  assert.equal(cup.stats.hits, 10);
  G.finish();
  assert.equal(saves(), 1);
  assert.equal(cup.stats.hits, 10);
});

test('При поражении справа сохраняются счёт, этап вылета и чемпион без ожидания повтора', () => {
  const cup = { ...quarter(), me:2 }, { end, saves } = match(cup);
  end(1); end(1);
  assert.deepEqual(cup.net[1][0], [0,2,2,0]);
  assert.equal(cup.outAt, '1/4 финала');
  assert.equal(restore(cup).champ, 0);
  assert.equal(saves(), 1);
});

test('Один решающий удар в финале даёт один титул', () => {
  const cup = { ...quarter(), me:0, stage:3, net:[pairs(8,1,true), pairs(4,2,true), pairs(2,4,true), pairs(1,8,false)] };
  const { G, end, saves } = match(cup);
  end(0); end(0);
  assert.equal(restore(cup).champ, 0);
  G.finish();
  assert.equal(saves(), 1);
});

function cupTabs(initial) {
  const values = { cup:initial, titles:0 };
  const storage = {
    get: (key, fallback) => structuredClone(values[key] ?? fallback),
    set: (key, value) => { values[key] = structuredClone(value); }
  };
  const create = new Function('CHARS', 'CUP_LEVELS', 'return cupStorage;\n' + source)(Array(8), Array(3));
  return { values, storage, a:create(storage), b:create(storage) };
}

test('Две копии одного финала не приносят второй титул и не откатывают счёт', () => {
  const { values, a, b } = cupTabs({ ...quarter(), stage:3, net:[pairs(8,1,true), pairs(4,2,true), pairs(2,4,true), pairs(1,8,false)] });
  const first = a.load(), old = b.load();
  for (const cup of [first,old]) { const game = match(cup); game.end(0); game.end(0); }
  assert.ok(a.save(first));
  assert.equal(a.changed(), false);
  assert.equal(b.changed(), true);
  assert.equal(b.save(old), false);
  assert.equal(values.titles, 1);
  assert.deepEqual(b.load(), first);
});

test('Старое поражение не закрывает турнир, продвинутый соседней вкладкой', () => {
  const { values, a, b } = cupTabs(quarter());
  const first = a.load(), old = b.load();
  const won = match(first), lost = match(old);
  won.end(0); won.end(0); a.save(first);
  lost.end(1); lost.end(1);
  assert.equal(b.save(old), false);
  assert.equal(values.cup.stage, 2);
  assert.equal(values.cup.out, false);
  assert.equal(values.titles, 0);
});

test('Запрет сохранения не выдаётся за конфликт, а чужая новая сетка определяется', () => {
  const { values, storage, a } = cupTabs(null);
  assert.equal(a.load(), null);
  storage.set = () => {};
  assert.equal(a.save(quarter()), true);
  assert.equal(a.changed(), false);
  values.cup = quarter();
  assert.equal(a.changed(), true);
});
