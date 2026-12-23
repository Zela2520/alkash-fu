const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const code = ['art','world','fighter','game'].map(name =>
  fs.readFileSync(path.join(__dirname, '../js', name + '.js'), 'utf8')).join('\n');
const DT = 1 / 60;
// соперник отлетает от удара в сторону dir, начиная с x
function fling(x, dir, { o = {}, hp = 80, vx = 640, up = -430, phase = 'fight' } = {}) {
  const sounds = [], { G, Stage, nope } = vm.runInContext(code + `Stage.granny = { say: '', t: 0 };({ G, Stage, nope })`,
    vm.createContext({ matchMedia: () => ({}), setTimeout() {}, Snd: { play: n => sounds.push(n) } }));
  G.onEnd = () => {}; G.start({ mode: 'solo', p1: 0, p2: 1, ...o }); G.phase = phase; G.drop = G.jetWait = 99; G.items = [];
  const [a, b] = G.f; for (const f of G.f) f.read = nope; a.x = x - dir * 110; b.x = x; b.hp = hp;
  b.set('air'); b.y = -2; b.vy = up; b.vx = dir * vx; const pops = []; const pop = G.pop; G.pop = function (...q) { pops.push(q[2]); return pop.apply(this, q); };
  for (let i = 0; i < 90; i++) G.step(DT);
  return { G, b, pops, sounds, granny: Stage.granny.say, x: b.x };
}

test('Отлетел в баки: больно, полёт короче, из бака вылетает предмет', () => {
  const r = fling(200, 1), far = fling(-200, 1);
  assert.equal(r.b.hp, 75); assert.ok(r.pops.includes('В бак!')); assert.equal(r.G.items.length, 1);
  assert.equal(far.b.hp, 80, 'не долетел — ничего'); assert.ok(r.x - 200 < far.x + 200, 'баки останавливают');
});
test('Прилетел к лавочке: бабушка бьёт сумкой с той же силой, предмета нет', () => {
  const r = fling(-200, -1);
  assert.equal(r.b.hp, 75); assert.ok(r.pops.includes('Сумкой!')); assert.equal(r.G.items.length, 0); assert.ok(r.granny);
});
test('Один раз за полёт, не добивает и не трогает того, кто перелетел сверху или летит к середине', () => {
  assert.equal(fling(200, 1).pops.filter(p => p === 'В бак!').length, 1);
  assert.equal(fling(200, 1, { hp: 3 }).b.hp, 1);
  assert.equal(fling(200, 1, { hp: .4 }).b.hp, .4, 'и не лечит');
  assert.equal(fling(200, 1, { up: -1300, vx: 700 }).b.hp, 80);
  assert.equal(fling(500, -1).b.hp, 80);
});
test('В тренировке и после гонга двор не дерётся', () => {
  assert.ok(!fling(200, 1, { o: { mode: 'train' } }).pops.includes('В бак!'));
  assert.ok(!fling(200, 1, { phase: 'ko' }).pops.includes('В бак!'));
});
