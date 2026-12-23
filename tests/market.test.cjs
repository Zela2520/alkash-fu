const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const code = ['art','season','station','market','world','fighter','game','night','sound'].map(name =>
  fs.readFileSync(path.join(__dirname, '../js', name + '.js'), 'utf8')).join('\n');
function load() {
  const colors = [], calls = [];
  const ctx = () => new Proxy({}, {
    get: (o, k) => k in o ? o[k] : /Gradient$/.test(k) ? () => ({ addColorStop: (_, col) => colors.push(col) }) : k === 'measureText' ? () => ({ width: 50 }) : k === 'fillText' ? s => calls.push(s) : (...a) => { if (a.some(v => typeof v === 'number' && Number.isNaN(v))) calls.push('NaN ' + String(k)); },
    set: (o, k, v) => { if (/Style$/.test(k)) colors.push(v); o[k] = v; return true; }
  });
  const context = vm.createContext({ matchMedia: () => ({ matches: false }), document: { createElement: () => ({ getContext: ctx }) }, localStorage: { getItem: () => null, setItem() { } } });
  return { ...vm.runInContext(code + ';({ G, Stage, Night, Snd })', context), colors, calls, ctx };
}

test('Рынок рисуется в оба сезона, чужих вывесок на нём нет', () => {
  const { Stage, colors, calls, ctx } = load(), cam = { x: 0, z: 1 };
  for (const season of ['autumn', 'winter']) {
    colors.length = calls.length = 0; Stage.build(season, 'market');
    for (let t = 0; t < 20; t += .5) { Stage.drawBack(ctx(), cam, 1280, t); Stage.drawLive(ctx(), t, .016); Stage.drawFront(ctx(), cam, 1280, t, .016); }
    assert.deepEqual(colors.filter(c => c === undefined || /undefined|NaN/.test(c)), []);
    assert.deepEqual(calls.filter(s => /^NaN/.test(s)), []);
    assert.ok(calls.includes('РЫНОК')); assert.ok(!calls.includes('ПРОДУКТЫ') && !calls.includes('43-й километр'));
  }
});

test('«Ночь» обходит все места по три боя, и у каждого есть музыка', () => {
  const { G, Stage, Night, Snd } = load(), run = Night.fresh(0), places = []; Stage.build();
  for (let i = 0; i < 12; i++) { G.start(Night.fight(run)); places.push(Stage.place); run.wins++; }
  assert.deepEqual(places, ['yard', 'station', 'market', 'yard'].flatMap(p => Array(3).fill(p)));
  for (const p of Stage.PLACES) assert.ok(Object.hasOwn(Snd.TUNES, p), p);
});
