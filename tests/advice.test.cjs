const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const code = ['art','world','fighter','game','advice'].map(name =>
  fs.readFileSync(path.join(__dirname, '../js', name + '.js'), 'utf8')).join('\n');
const none = Object.fromEntries([...'lrudLHBDEQ'].map(k => [k, false]));
function load() {
  const x = vm.runInContext(code + ';Stage.granny = { say: "", t: 0 };({ G, Advice, MV })', vm.createContext({ matchMedia: () => ({}), setTimeout() {}, Snd: { play() {} } }));
  x.G.onEnd = () => {}; x.G.start({ mode: 'solo', p1: 0, p2: 1 }); x.G.phase = 'fight'; x.G.items = []; x.G.drop = x.G.jetWait = 99; for (const f of x.G.f) f.read = () => none; return x;
}
const keys = k => `«${k}»`;

test('Бой запоминает, чем досталось: удары разной силы, подсечка, предмет, бросок', () => {
  const hit = (input, set = () => { }) => {
    const { G } = load(), [a, b] = G.f; b.x = 100; b.dir = 1; a.x = 0; set(a, b, G); let n = 0; b.read = () => none; a.read = () => ({ ...none, ...input, ...(n++ < 3 ? {} : { L: false, H: false, E: false }) });
    for (let i = 0; i < 70 && b.hp === b.ch.hp; i++) G.step(1 / 60); return Object.keys(b.took).join();
  };
  assert.equal(hit({ L: true }), 'light'); assert.equal(hit({ H: true }), 'heavy'); assert.equal(hit({ L: true, d: true }), 'low');
  assert.equal(hit({ L: true }, a => { a.item = { type: 'branch' }; }), 'weapon');
  assert.equal(hit({ E: true }, (a, b) => { a.item = { type: 'brick' }; b.x = 220; }), 'thrown');
});

test('Учёт идёт весь бой, а новый бой начинается с чистого листа', () => {
  const { G, MV } = load(), [a, b] = G.f; G.hurt(a, b, 10, MV.jab, 0, -100); const one = b.took.light; assert.ok(one > 0);
  G.nextRound(); G.hurt(a, G.f[1], 10, MV.jab, 0, -100); assert.ok(G.f[1].took.light > one);
  G.start({ mode: 'solo', p1: 0, p2: 1 }); assert.deepEqual(Object.keys(G.f[1].took), []);
});

test('Совет про то, от чего досталось больше всего, со своими клавишами', () => {
  const { Advice } = load();
  assert.match(Advice.text({ light: 10, heavy: 40 }, keys), /сильн.*«D»/i);
  assert.match(Advice.text({ low: 30, heavy: 20 }, keys), /подсеч.*«u»/i);
  assert.match(Advice.text({ thrown: 30 }, keys), /«B»/);
  for (const k of Object.keys(Advice.TIPS)) assert.ok(!/undefined|NaN/.test(Advice.text({ [k]: 50 }, keys)), k);
});

test('Нечего советовать, если урона мало или он размазан поровну', () => {
  const { Advice } = load();
  assert.equal(Advice.text({}, keys), ''); assert.equal(Advice.text({ light: 5 }, keys), '');
  assert.equal(Advice.text({ light: 20, heavy: 21, low: 20, weapon: 20 }, keys), '');
});
