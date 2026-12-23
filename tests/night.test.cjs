const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const code = ['art','world','fighter','game','night'].map(name =>
  fs.readFileSync(path.join(__dirname, '../js', name + '.js'), 'utf8')).join('\n');
const load = () => vm.runInContext(code + `
  Stage.granny = { say: '', t: 0 };
  ({ G, CHARS, who, Night })
`, vm.createContext({ matchMedia: () => ({}), Snd: { play() {} } }));
const until = (G, phase, act = () => {}) => {
  for (let i = 0; i < 60 * 20 && G.phase !== phase; i++) { act(); G.step(1 / 60); }
  assert.equal(G.phase, phase);
};

test('Соперники без тебя самого, каждый следующий сильнее', () => {
  const { Night } = load();
  const run = Night.fresh(3);
  let last = -1;
  for (let i = 0; i < 24; i++) {
    const f = Night.fight(run);
    assert.notEqual(f.p2, 3);
    const power = f.diff + f.boost;
    assert.ok(f.diff <= 2 && power > last);
    last = power;
    Night.won(run, .5); Night.take(run, run.offer[0]);
  }
});

test('Здоровье переносится в следующий бой, победа немного лечит', () => {
  const { G, Night } = load();
  const run = Night.fresh(0);
  G.onEnd = () => {};
  G.start(Night.fight(run));
  assert.equal(G.f[0].hp, G.f[0].ch.hp);
  until(G, 'fight');
  G.f[0].hp = 40; G.f[1].hp = 0; G.end(G.f[0]);
  until(G, 'over'); // хватает одного раунда
  Night.won(run, G.f[0].hp / G.f[0].ch.hp);
  assert.ok(run.hp > 40 / 110 && run.hp < 1);
  assert.equal(run.wins, 1);
  run.offer = ['luck']; Night.take(run, 'luck');
  G.start(Night.fight(run));
  assert.ok(Math.abs(G.f[0].hp / G.f[0].ch.hp - run.hp) < .001);
  assert.equal(G.f[1].hp, G.f[1].ch.hp);
});

test('Ничья повторяет бой с тем же здоровьем', () => {
  const { G, Night } = load();
  const run = Night.fresh(0); run.hp = .5;
  G.start(Night.fight(run)); until(G, 'fight');
  G.end(null); G.step(1 / 60); until(G, 'intro');
  assert.equal(G.f[0].hp, G.f[0].ch.hp * .5);
});

test('Закуски разные, копятся и не портят исходного бойца', () => {
  const { G, CHARS, Night } = load();
  const before = JSON.stringify(CHARS);
  const run = Night.fresh(1);
  Night.won(run, 1);
  assert.equal(new Set(run.offer).size, 3);
  assert.equal(Night.take(run, 'нет такой'), false);
  for (const id of Object.keys(Night.SNACKS)) { run.offer = [id]; assert.ok(Night.take(run, id)); }
  run.offer = ['meat']; Night.take(run, 'meat');
  G.start(Night.fight(run));
  assert.ok(G.f[0].ch.dmg > CHARS[1].dmg * 1.12);
  assert.ok(G.f[0].ch.hp > CHARS[1].hp);
  assert.equal(JSON.stringify(CHARS), before);
});

test('Заначка кладёт водку в руку, запись переживает сохранение, испорченная отбрасывается', () => {
  const { G, Night } = load();
  const run = Night.fresh(2); run.offer = ['stash']; Night.take(run, 'stash');
  const again = Night.restore(JSON.parse(JSON.stringify(run)));
  assert.deepEqual(JSON.parse(JSON.stringify(again)), JSON.parse(JSON.stringify(run)));
  G.start(Night.fight(again));
  assert.equal(G.f[0].item.type, 'vodka');
  for (const bad of [null, {}, { ...run, me: 99 }, { ...run, hp: 'x' }, { ...run, snacks: ['?'] }]) assert.equal(Night.restore(bad), null);
});
