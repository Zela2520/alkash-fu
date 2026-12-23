const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const code = ['art','season','station','world','fighter','game','night'].map(name =>
  fs.readFileSync(path.join(__dirname, '../js', name + '.js'), 'utf8')).join('\n');

function load() {
  const colors = [], calls = [], sounds = [];
  const ctx = () => new Proxy({}, {
    get: (o, k) => k in o ? o[k] : /Gradient$/.test(k) ? () => ({ addColorStop: (_, col) => colors.push(col) }) : k === 'measureText' ? () => ({ width: 50 }) : k === 'fillText' ? s => calls.push(s) : () => { },
    set: (o, k, v) => { if (/Style$/.test(k)) colors.push(v); o[k] = v; return true; }
  });
  const context = vm.createContext({ matchMedia: () => ({ matches: false }), document: { createElement: () => ({ getContext: ctx }) }, localStorage: { getItem: () => null, setItem() { } }, Snd: { play: n => sounds.push(n) } });
  return { ...vm.runInContext(code + ';({ G, Stage, Station, Night })', context), colors, calls, sounds, ctx };
}

test('Платформа рисуется в оба сезона, вещи двора на неё не попадают', () => {
  const { Stage, colors, calls, ctx } = load(), cam = { x: 0, z: 1 };
  for (const season of ['autumn', 'winter']) {
    colors.length = calls.length = 0; Stage.build(season, 'station');
    for (let t = 0; t < 20; t += .5) { Stage.drawBack(ctx(), cam, 1280, t); Stage.drawLive(ctx(), t, .016); Stage.drawFront(ctx(), cam, 1280, t, .016); }
    assert.deepEqual(colors.filter(c => c === undefined || /undefined|NaN/.test(c)), []);
    assert.ok(calls.includes('43-й километр'));
    assert.ok(!calls.includes('ПРОДУКТЫ') && !calls.includes('ГСК-7'));
  }
  calls.length = 0; Stage.build('winter', 'yard'); Stage.drawLive(ctx(), 1, .016);
  assert.ok(calls.includes('ПРОДУКТЫ') && !calls.includes('43-й километр'));
});

test('Поезд гудит один раз за проход', () => {
  const { Station, sounds, ctx } = load();
  for (let t = 0; t < Station.FIRST + Station.PERIOD * 2 - 1; t += .1) Station.drawTrain(ctx(), t);
  assert.deepEqual(sounds, ['train', 'train']);
});

test('Поезд проходит целиком, между поездами перерыв', () => {
  const { Station } = load(), at = t => Station.train(t);
  let shown = 0, passes = 0, prev = null;
  for (let t = 0; t < 120; t += 1 / 60) { const x = at(t); if (x !== null) { shown++; if (prev === null) { passes++; assert.ok(x >= 1250, 'появляется из-за края'); } } else if (prev !== null) assert.ok(prev + Station.LENGTH <= -1240, 'уходит за край'); prev = x; }
  assert.ok(passes >= 4 && passes <= 12, String(passes));
  assert.ok(shown / 7200 < .6);
});

test('Место боя: «Ночь» меняет его каждые три боя, онлайн и уроки всегда во дворе', () => {
  const { G, Stage, Night } = load(), run = Night.fresh(0), places = []; Stage.build();
  for (let i = 0; i < 9; i++) { G.start(Night.fight(run)); places.push(Stage.place); run.wins++; }
  assert.deepEqual(places, [0, 1, 0].flatMap(k => Array(3).fill(['yard', 'station'][k])));
  for (const mode of ['demo', 'train', 'online']) { G.start({ mode, p1: 0, p2: 1 }); assert.equal(Stage.place, 'yard'); }
});

test('Реванш на том же месте не перерисовывает двор заново', () => {
  const { G, Stage } = load(); Stage.build(); G.start({ mode: 'solo', p1: 0, p2: 1, place: 'station' }); const near = Stage.near;
  G.start({ mode: 'solo', p1: 0, p2: 1, place: 'station' }); assert.equal(Stage.near, near);
  G.start({ mode: 'solo', p1: 0, p2: 1, place: 'yard' }); assert.notEqual(Stage.near, near);
});
