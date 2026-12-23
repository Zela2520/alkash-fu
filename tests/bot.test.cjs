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
