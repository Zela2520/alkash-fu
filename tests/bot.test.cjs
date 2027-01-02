const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const code = ['art','world','fighter','game'].map(name =>
  fs.readFileSync(path.join(__dirname, '../js', name + '.js'), 'utf8')).join('\n');
const load = () => vm.runInContext(code + `
  Stage.granny = { say: '', t: 0 };
  ({ G, DIFF, CUP_LEVELS, skill, bot })
`, vm.createContext({ matchMedia: () => ({}), Snd: { play() {} },
  setTimeout() { throw Error('Бот не должен жить по часам: на паузе бой стоит'); } }));

test('Бот весь матч считает время шагами боя', () => {
  const { G, bot } = load();
  G.start({ mode: 'duo', p1: 0, p2: 1 });
  for (const f of G.f) f.read = bot(1);
  for (let i = 0; i < 60 * 240 && G.phase !== 'over'; i++) G.step(1 / 60);
  assert.ok(G.f[0].stats.hits + G.f[1].stats.hits > 0);
});

test('Промежуточная сложность лежит между соседними уровнями', () => {
  const { DIFF, skill } = load();
  for (const i of [0,1,2]) for (const k of ['think','atk','block','dodge','dmg']) assert.equal(skill(i)[k], DIFF[i][k]);
  assert.ok(skill(.5).block > DIFF[0].block && skill(.5).block < DIFF[1].block);
  assert.ok(skill(1.5).think < DIFF[1].think && skill(1.5).think > DIFF[2].think);
});

test('В турнире каждый следующий соперник сильнее, без скачка через уровень', () => {
  const { CUP_LEVELS, G, skill } = load();
  assert.equal(CUP_LEVELS.length, 3);
  for (const way of CUP_LEVELS) {
    assert.equal(way.length, 4);
    for (let i = 1; i < 4; i++) assert.ok(way[i] > way[i-1] && way[i] - way[i-1] <= .5);
  }
  G.start({ mode: 'cup', p1: 0, p2: 1, diff: 1.5 });
  assert.equal(G.f[1].botDmg, skill(1.5).dmg);
});

// соперник прыгает на бота и бьёт сверху; сколько раз из 200 бот закрылся до удара
function meets(level, leap) {
  const { G } = load(); let n = 0;
  for (let i = 0; i < 200; i++) {
    G.start({ mode: 'solo', p1: 0, p2: 1, diff: level }); G.phase = 'fight'; G.items = [];
    const [a, b] = G.f; let t = 0, closed = false;
    a.x = -100; b.x = 100; a.dir = 1; b.dir = -1;
    a.read = () => ({ ...Object.fromEntries(Object.keys(a.cur).map(k => [k, false])), ...leap(t) });
    for (; t < 26; t++) { G.step(1 / 60); if (b.st === 'block' && !a.grounded) closed = true; }
    n += closed;
  }
  return n / 200;
}
test('Бот закрывается от прыжка на него, чем выше уровень, тем чаще; от прыжка прочь не закрывается', () => {
  const jump = t => ({ r: true, u: t < 8 }), away = t => ({ l: true, u: t < 8 });
  const [easy, normal, champ] = [0, 1, 2].map(l => meets(l, jump));
  assert.ok(normal > .25 && champ > normal && easy < normal, [easy, normal, champ].join());
  assert.ok(meets(1, away) < normal / 2, 'прочь');
});

test('Сидящего не достаёт серия быстрых ударов, достают удар ногой на ходу и ладони', () => {
  const land = (move, crouch) => {
    const { G } = load();
    G.start({ mode: 'duo', p1: 0, p2: 1 }); G.phase = 'fight'; G.items = [];
    const [a, d] = G.f, nope = Object.fromEntries(Object.keys(a.cur).map(k => [k, false]));
    a.x = -45; d.x = 45; a.dir = 1; d.dir = -1; a.read = () => nope; d.read = () => ({ ...nope, d: crouch });
    for (let i = 0; i < 12; i++) G.step(1 / 60);
    a.attack(move);
    for (let i = 0; i < 50; i++) G.step(1 / 60);
    return d.hp < d.ch.hp;
  };
  for (const move of ['jab', 'cross', 'round', 'front', 'palms']) assert.equal(land(move, false), true, 'стоит: ' + move);
  for (const move of ['jab', 'cross', 'round']) assert.equal(land(move, true), false, 'сидит: ' + move);
  for (const move of ['front', 'palms', 'sweep']) assert.equal(land(move, true), true, 'сидит: ' + move);
});
