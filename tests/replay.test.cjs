const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const code = ['art','world','fighter','game','replay'].map(name =>
  fs.readFileSync(path.join(__dirname, '../js', name + '.js'), 'utf8')).join('\n');
const DT = 1 / 60;
function match(o = {}, wins = 1) {
  const { G, Replay, nope } = vm.runInContext(code + `Stage.granny = { say: '', t: 0 };({ G, Replay, nope })`, vm.createContext({ matchMedia: () => ({}), Snd: { play() {} } }));
  let over = 0; G.onEnd = () => { over++; };
  G.start({ mode: 'solo', p1: 0, p2: 1, ...o }); G.f[0].wins = wins;
  for (const f of G.f) f.read = nope;
  const until = (phase, s = 20) => { for (let i = 0; i < s / DT && G.phase !== phase; i++) G.step(DT); return G.phase === phase; };
  assert.ok(until('fight'));
  const punch = () => { const [a, b] = G.f; a.x = 0; b.x = 125; b.hp = 1; let n = 0; a.read = () => ({ ...nope(), H: n++ === 3 }); assert.ok(until('ko', 4)); };
  return { G, Replay, until, punch, over: () => over };
}

test('После решающего нокаута идёт повтор, потом итоги', () => {
  const { G, Replay, until, punch, over } = match(); punch();
  assert.ok(until('replay', 6)); assert.equal(over(), 0);
  const seen = []; let secs = 0;
  while (G.phase === 'replay' && secs < 10) { const v = Replay.view(); seen.push(v.f[1].hp); assert.ok(v.f.every(f => Number.isFinite(f.x) && Number.isFinite(f.pose.hx))); G.step(DT); secs += DT; }
  assert.ok(seen[0] > 0 && seen.at(-1) <= 0, 'видно и удар, и падение');
  assert.ok(secs > 2 && secs < 5, secs.toFixed(1));
  assert.equal(G.phase, 'over'); assert.equal(over(), 1);
});

test('Повтор можно пропустить, итоги приходят один раз', () => {
  const { G, until, punch, over } = match(); punch(); until('replay', 6);
  G.skipReplay(); assert.equal(G.phase, 'over'); G.skipReplay(); G.step(DT);
  assert.equal(over(), 1);
});

test('Повтор не портит настоящих бойцов', () => {
  const { G, Replay, until, punch } = match(); punch(); until('replay', 6);
  const before = G.f.map(f => [f.x, f.hp, f.pose.hx]); const v = Replay.view(); v.f[0].x = 999; v.f[0].pose.hx = 999;
  G.step(DT); assert.deepEqual(G.f.map(f => [f.x, f.hp, f.pose.hx]), before);
});

test('Нет повтора: не последний раунд, время вышло, мягкий экран', () => {
  const a = match({}, 0); a.punch(); for (let i = 0; i < 400 && a.G.phase === 'ko'; i++) a.G.step(DT); assert.equal(a.G.phase, 'intro');
  const b = match(); b.G.f[1].hp = 20; b.G.clock = .01; b.until('ko', 2); assert.ok(b.until('over', 5)); 
  const c = match(); c.G.soft = true; c.punch(); for (let i = 0; i < 600 && c.G.phase !== 'over'; i++) { c.G.step(DT); assert.notEqual(c.G.phase, 'replay'); }
});
