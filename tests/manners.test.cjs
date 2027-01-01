const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const code = ['art','world','fighter','game'].map(name =>
  fs.readFileSync(path.join(__dirname, '../js', name + '.js'), 'utf8')).join('\n');
const DT = 1 / 60;
let seed = 1;
const math = Object.create(Math);
math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const { G, bot, CHARS, who } = vm.runInContext(code + 'Stage.granny = { say: "", t: 0 };({ G, bot, CHARS, who })',
  vm.createContext({ matchMedia: () => ({}), Math: math, setTimeout() {}, Snd: { play() {} } }));

// reply — удары сразу после своего блока или уворота
// что делает бот за несколько боёв против одного и того же соперника; plain — с выключенным характером
function habits(id, plain) {
  const n = CHARS.findIndex(c => c.id === id), foe = n ? 0 : 1, r = { sweep: 0, air: 0, jab: 0, heavy: 0, toss: 0, hook: 0, block: 0, dodge: 0, all: 0, reply: 0, t: 0 };
  for (let i = 0; i < 24; i++) {
    seed = 4242 + i * 7919; G.time = 0; G.start({ mode: 'duo', p1: n, p2: foe });
    const [a, b] = G.f; b.ch = { ...b.ch, way: null }; if (plain) a.ch = { ...a.ch, way: null };
    a.read = bot(1); b.read = bot(1); let mv = null, st = '', guard = -9;
    for (let k = 0; k < 60 / DT && G.phase !== 'over'; k++) {
      G.step(DT); if (G.phase !== 'fight') continue;
      r.t += DT; if (a.st === 'block') r.block += DT; if (['block', 'dodge'].includes(a.st)) guard = r.t;
      if (a.st === 'dodge' && st !== 'dodge') r.dodge++; st = a.st;
      const m = a.st === 'attack' ? a.mv : null;
      if (m && m !== mv) { r.all++; if (r.t - guard < .6) r.reply++; if (m.low) r.sweep++; if (m.air) r.air++; if (m.heavy) r.heavy++; if (m.toss) r.toss++; if (m.hook) r.hook++; }
      mv = m;
    }
  }
  for (const k in r) if (k !== 't') r[k] /= r.t;
  return r;
}

test('У каждого бойца есть повадка и совет, как её обыграть', () => {
  for (const c of CHARS) {
    assert.ok(c.way?.name && c.way.name.length <= 26, c.id);
    assert.ok(c.way.tip && c.way.tip.length <= 90, c.id);
  }
  assert.equal(new Set(CHARS.map(c => c.way.name)).size, CHARS.length);
  assert.equal(who(9).way, CHARS[1].way, 'двойник дерётся так же');
});

const traits = { tolik: ['all', 1.1], mihalych: ['block', 1.2], senya: ['air', 1.6], zina: ['toss', 1.3], lyoha: ['sweep', 1.6], zahar: ['reply', 1.5], vovan: ['heavy', 1.3], kuzmich: ['hook', 1.3] };
for (const [id, [key, times]] of Object.entries(traits)) test(`Повадка видна в бою: ${id}, ${key}`, () => {
  const on = habits(id), off = habits(id, true);
  assert.ok(on[key] > off[key] * times, `${key}: ${off[key].toFixed(3)} → ${on[key].toFixed(3)}`);
});
