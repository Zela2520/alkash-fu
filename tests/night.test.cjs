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

test('Смена дня одинакова у всех в один день и меняется назавтра', () => {
  const a = load().Night, b = load().Night;
  const play = (Night, day) => {
    const run = Night.daily(day), seen = [run.me, ...run.foes];
    for (let i = 0; i < 6; i++) { Night.won(run, .5); seen.push(...run.offer); Night.take(run, run.offer[i % 3]); }
    return seen.join();
  };
  assert.equal(play(a, '2026-12-23'), play(b, '2026-12-23'));
  assert.notEqual(play(a, '2026-12-23'), play(a, '2026-12-24'));
  assert.equal(new Set(Array.from({ length: 30 }, (_, i) => a.daily('2026-11-' + String(i + 1).padStart(2, '0')).me)).size, 8, 'За месяц выпадают все бойцы');
});

test('Смена дня продолжается с тех же закусок после сохранения', () => {
  const { Night } = load();
  const run = Night.daily('2026-12-23'), copy = Night.restore(JSON.parse(JSON.stringify(run)));
  Night.won(run, .5); Night.won(copy, .5);
  assert.equal(run.offer.join(), copy.offer.join());
  assert.equal(copy.day, '2026-12-23');
  assert.equal(Night.restore({ ...run, day: 5 }), null);
  assert.equal(Night.restore({ ...run, seed: 'x' }), null);
});

test('День считается по местному времени', () => {
  const { Night } = load();
  assert.equal(Night.today(new Date(2026, 0, 5, 0, 1)), '2026-01-05');
  assert.equal(Night.today(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
});

test('Каждый третий бой с происшествием, у «Смены дня» оно у всех одно', () => {
  const { Night } = load(), run = Night.daily('2026-12-23'), twin = Night.daily('2026-12-23'), seen = [];
  for (let n = 1; n <= 12; n++) {
    const f = Night.fight(run);
    assert.equal(f.event, Night.fight(twin).event);
    assert.equal(!!f.event, n % 3 === 0);
    if (f.event) { assert.ok(Night.EVENTS[f.event].name && Night.EVENTS[f.event].text); seen.push(f.event); }
    for (const r of [run, twin]) { Night.won(r, .5); Night.take(r, r.offer[0]); }
  }
  assert.equal(new Set(seen).size, 4, 'четыре происшествия подряд не повторяются');
});

test('Происшествия меняют бой, а обычный бой не трогают', () => {
  const start = event => {
    const { G, Night } = load(); G.onEnd = () => {};
    G.start({ ...Night.fight(Night.fresh(0)), event });
    for (const f of G.f) f.read = () => ({}); // сразу, иначе бот успеет метнуть клюку
    until(G, 'fight'); return G;
  };
  const slide = event => { const G = start(event), f = G.f[0]; f.vx = 300; const x = f.x; for (let i = 0; i < 40; i++) { f.vx = i ? f.vx : 300; G.step(1 / 60); } return f.x - x; };
  assert.ok(slide('ice') > slide(null) * 2, 'на льду уносит дальше');
  const drink = (event, type, bac) => { const G = start(event), f = G.f[0]; f.item = { type }; f.greed = 0; f.bac = bac; f.swallow(G); return f.bac - bac; };
  assert.ok(Math.abs(drink('strong', 'vodka', 0) - drink(null, 'vodka', 0) * 1.5) < .01);
  assert.equal(drink('strong', 'brine', 5), drink(null, 'brine', 5), 'рассол трезвит как обычно');
  const bags = event => { const G = start(event); let n = 0, last = new Set(); for (let i = 0; i < 60 * 12; i++) { G.step(1 / 60); for (const it of G.items) if (it.y < -500 && !last.has(it)) { last.add(it); n++; } if (G.items.length > 7) G.items.length = 4; for (const f of G.f) f.hp = 100; } return n; };
  assert.ok(bags('rain') > bags(null) * 2, 'посылки чаще');
});

test('Повреждённая смена не подменяет дату, здоровье или названия закусок массивами', () => {
  const { Night } = load();
  const run = Night.daily('2024-02-29');
  assert.equal(Night.restore(run), run);
  for (const bad of [
    { day: [run.day] }, { day: '2025-02-29' }, { day: '2024-13-01' },
    { hp: [.5] }, { hp: '0.5' }, { hp: true }, { vodka: 'false' },
    { snacks: [['meat']] }, { offer: [{ toString: null }] },
    { foes: run.foes.map(() => run.foes[0]) }, { wins: 1e30 }
  ]) assert.equal(Night.restore({ ...run, ...bad }), null, JSON.stringify(bad));
});
