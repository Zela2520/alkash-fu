const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const code = ['art','world','fighter','game'].map(name =>
  fs.readFileSync(path.join(__dirname, '../js', name + '.js'), 'utf8')).join('\n');
const wire = fs.readFileSync(path.join(__dirname, '../js/frame-codec.js'), 'utf8').match(/const items = \[(.*?)\]/)[1];
function start(o = {}) {
  const sounds = [], { G, Stage, ITEMS, MV, nope } = vm.runInContext(code + ';Stage.granny = { say: "", t: 0 };({ G, Stage, ITEMS, MV, nope })',
    vm.createContext({ matchMedia: () => ({}), setTimeout() {}, Snd: { play: n => sounds.push(n) } }));
  G.onEnd = () => {}; G.start({ mode: 'solo', p1: 0, p2: 1, ...o }); for (const f of G.f) f.read = nope;
  return { G, ITEMS, MV, sounds };
}
const nopeKeys = Object.fromEntries([...'lrudLHBDEQ'].map(k => [k, false]));
const types = (o, n = 60) => { const s = new Set(); for (let i = 0; i < n; i++) { const { G } = start(o); for (const it of G.items) s.add(it.type); for (let k = 0; k < 5; k++) s.add(G.loot()); } return s; };

test('Щука лежит на рынке, зонт на платформе, и нигде больше', () => {
  const at = { yard: types({}), market: types({ place: 'market' }), station: types({ place: 'station' }) };
  assert.ok(at.market.has('fish') && !at.market.has('umbrella') && !at.market.has('branch'));
  assert.ok(at.station.has('umbrella') && !at.station.has('fish') && !at.station.has('branch'));
  assert.ok(at.yard.has('branch') && !at.yard.has('fish') && !at.yard.has('umbrella'));
});

test('Обоим бойцам достаётся одинаковое оружие на равном расстоянии', () => {
  const { G } = start({ place: 'market' }), left = G.items.filter(i => i.x < 0), right = G.items.filter(i => i.x > 0);
  assert.ok(left.some(i => i.type === 'fish'), 'лежит с самого начала');
  assert.deepEqual([...left].map(i => [i.type, -i.x]), [...right].map(i => [i.type, i.x]));
});

test('Онлайн встречаются только предметы, которые умеет передавать сеть', () => {
  for (const t of types({ mode: 'online', remote: () => ({}) })) assert.ok(wire.includes(`'${t}'`), t);
});

test('Щука любым ударом выбивает вещь из рук, даже последним; ветка лёгким — нет', () => {
  for (const [type, dur, kept] of [['fish', 5, false], ['fish', 1, false], ['branch', 5, true]]) {
    const { G } = start(), [a, b] = G.f; G.phase = 'fight'; G.items = []; G.drop = G.jetWait = 99; a.item = { type, dur }; b.item = { type: 'brick' };
    a.x = 0; b.x = 90; let pressed = 0; a.read = () => ({ ...nopeKeys, L: pressed++ < 2 });
    for (let i = 0; i < 40 && b.hp === b.ch.hp; i++) G.step(1 / 60);
    assert.ok(b.hp < b.ch.hp, 'удар дошёл'); assert.equal(!!b.item, kept, type + dur);
  }
});

test('Под зонтом блок вдвое дешевле', () => {
  const cost = item => { const { G } = start(), [, b] = G.f; b.set('block'); b.item = item && { type: item }; b.stam = 100; b.useStam(20); return 100 - b.stam; };
  assert.equal(cost(null), 20); assert.equal(cost('branch'), 20); assert.equal(cost('umbrella'), 10);
});
