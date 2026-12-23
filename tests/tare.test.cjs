const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const code = ['art','world','fighter','game','night','tare'].map(name =>
  fs.readFileSync(path.join(__dirname, '../js', name + '.js'), 'utf8')).join('\n');
const DT = 1 / 60;
function load() {
  const x = vm.runInContext(code + ';Stage.granny = { say: "", t: 0 };({ G, Night, Tare, nope, clamp })', vm.createContext({ matchMedia: () => ({}), setTimeout() {}, Snd: { play() {} } }));
  x.G.onEnd = () => { throw Error('бой закончился'); }; return x;
}
const after = (Night, wins, extra) => Object.assign(Night.fresh(0), { wins, hp: .5 }, extra);
function play(x, me, foe) {
  let done = null; x.Tare.onDone = got => { done = [...got]; }; x.G.start(x.Night.tare(after(x.Night, 3))); x.Tare.begin();
  x.G.f[0].read = me; if (foe) x.G.f[1].read = foe; let t = 0;
  while (!done && t++ < 60 * 40) { x.G.step(DT); x.Tare.step(DT); } return { done, seconds: t / 60 };
}

test('Тару сдают после третьей, шестой, девятой победы и только один раз', () => {
  const { Night } = load(), due = [];
  for (let w = 0; w < 13; w++) if (Night.due(after(Night, w))) due.push(w);
  assert.deepEqual(due, [3, 6, 9, 12]);
  const run = after(Night, 3); Night.sold(run, 0, 5); assert.equal(Night.due(run), false);
  assert.equal(Night.due(Night.restore(JSON.parse(JSON.stringify(run)))), false, 'и после перезагрузки');
  run.wins = 6; assert.equal(Night.due(run), true);
});

test('Бутылка лечит на 3%, не больше полного, победителю наливают водки', () => {
  const { Night } = load(), sell = (a, b, hp = .5) => { const r = after(Night, 3, { hp }); Night.sold(r, a, b); return [+r.hp.toFixed(2), r.vodka]; };
  assert.deepEqual(sell(5, 3), [.65, true]); assert.deepEqual(sell(4, 4), [.62, false]); assert.deepEqual(sell(0, 9), [.5, false]); assert.deepEqual(sell(20, 0, .9), [1, true]);
});

test('Старое сохранение принимается, испорченное нет', () => {
  const { Night } = load(), run = after(Night, 3); assert.ok(Night.restore({ ...run, sold: undefined })); assert.ok(Night.restore({ ...run, sold: 3 })); assert.equal(Night.restore({ ...run, sold: 'x' }), null);
});

test('Кто бегает за бутылками, тот ловит; кто стоит, почти ничего', () => {
  const x = load(), idle = () => x.nope(); let busy = 0, still = 0;
  for (let i = 0; i < 6; i++) { busy += play(x, x.Tare.bot(0, .1), idle).done[0]; still += play(x, idle, idle).done[0]; }
  assert.ok(busy / 6 > 7 && busy / 6 < 26, String(busy / 6)); assert.ok(still * 2 < busy, `${still} ${busy}`);
});

test('Раунд идёт около двадцати секунд, драка никого не добивает, посуда во дворе не остаётся', () => {
  const x = load(), idle = () => x.nope(), { done, seconds } = play(x, () => ({ ...x.nope(), H: Math.random() < .1, r: true }));
  assert.ok(done && seconds > 20 && seconds < 27, String(seconds)); assert.ok(x.G.f.every(f => f.hp === f.ch.hp)); assert.equal(x.G.phase, 'over');
  assert.ok(x.G.items.every(i => !i.empty || !i.rest)); play(x, idle); 
});

test('Сбитый с ног теряет одну пойманную, но не уходит в минус', () => {
  const x = load(); x.G.start(x.Night.tare(after(x.Night, 3))); x.Tare.begin(); x.G.phase = 'fight'; const b = x.G.f[1]; b.read = () => x.nope(); x.Tare.got = [0, 1];
  for (let k = 0; k < 2; k++) { b.set('air'); b.vy = -200; x.Tare.step(DT); x.Tare.step(DT); assert.equal(x.Tare.got[1], 0); b.set('idle'); x.Tare.step(DT); }
});
