const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const code = ['art','world','fighter','game','night','honor'].map(name =>
  fs.readFileSync(path.join(__dirname, '../js', name + '.js'), 'utf8')).join('\n');
const load = () => vm.runInContext(code + `Stage.granny = { say: '', t: 0 };({ G, CHARS, who, twin, sickly, BOSS, Night, Honor, MV, habit })`,
  vm.createContext({ matchMedia: () => ({}), setTimeout() {}, Snd: { play() {} } }));
const at = (Night, wins) => ({ ...Night.fresh(2), wins });

test('Участковый приходит на каждый пятый бой, остальные соперники идут по очереди', () => {
  const { Night, BOSS, who, CHARS } = load();
  for (let wins = 0; wins < 21; wins++) assert.equal(Night.boss(at(Night, wins)), wins % 5 === 4, `бой ${wins + 1}`);
  const run = Night.fresh(2), seen = [];
  for (run.wins = 0; run.wins < 18; run.wins++) if (!Night.boss(run)) seen.push(Night.foe(run));
  assert.deepEqual(seen, [...run.foes].slice(0, seen.length), 'никто не пропущен из-за босса');
  assert.equal(who(Night.foe(at(Night, 4))), BOSS);
  assert.ok(!CHARS.includes(BOSS), 'выбрать его нельзя');
});

test('Бой с участковым: свой бой, без происшествия, крепче обычного соперника', () => {
  const { G, Night, BOSS } = load(); G.onEnd = () => {};
  const o = Night.fight(at(Night, 14)); // пятнадцатый — и босс, и происшествие
  assert.equal(o.event, null); assert.match(o.stage, /Участковый/);
  G.start(o); assert.equal(G.f[1].ch.id, BOSS.id); assert.ok(G.f[1].ch.hp > 130);
  assert.ok(BOSS.way.tip && BOSS.lines.length >= 3);
});

test('Участковый сильным ударом отбирает предмет себе, лёгким — нет', () => {
  const { G, Night, MV } = load(); G.onEnd = () => {};
  const hit = (mv, own) => {
    G.start(Night.fight(at(Night, 4))); G.phase = 'fight'; G.items = []; const [me, cop] = G.f;
    me.item = { type: 'vodka' }; cop.item = own; G.hurt(cop, me, 10, mv, 0, 0); return { me: me.item, cop: cop.item, ground: G.items };
  };
  const a = hit(MV.tornado, null); assert.equal(a.me, null); assert.equal(a.cop.type, 'vodka'); assert.equal(a.ground.length, 0);
  assert.equal(hit(MV.jab, null).me.type, 'vodka');
  const b = hit(MV.tornado, { type: 'brick' }); assert.equal(b.me, null); assert.equal(b.cop.type, 'brick'); assert.equal(b.ground.length, 1);
});

test('Клюку деда Захара не отобрать', () => {
  const { G, Night, MV } = load(); G.onEnd = () => {};
  G.start(Night.fight({ ...Night.fresh(5), wins: 4 })); G.phase = 'fight'; const [me, cop] = G.f; me.item = { type: 'cane', by: 0 };
  G.hurt(cop, me, 10, MV.tornado, 0, 0); assert.notEqual(cop.item?.type, 'cane');
});

test('Победа над участковым лечит полностью и даёт награду', () => {
  const { Night, Honor } = load();
  const run = at(Night, 4); Night.won(run, .1); assert.equal(run.hp, 1); assert.equal(run.wins, 5);
  const usual = at(Night, 3); Night.won(usual, .1); assert.ok(usual.hp < .5);
  const e = { mode: 'night', won: true, clock: 40, me: { id: 1, hp: .5, bac: 0, drunk: 1, combo: 2 } };
  assert.ok(Honor.earn(Honor.fresh(), { ...e, boss: true }).includes('cop')); assert.ok(!Honor.earn(Honor.fresh(), e).includes('cop'));
});

test('Музыка знает про место, участкового и конец раунда', () => {
  const { G, Night } = load(); G.onEnd = () => {}; const mood = () => { const m = G.mood(); return [m.tune, m.rush].join(); };
  G.start(Night.fight(at(Night, 0))); assert.equal(mood(), 'yard,false');
  G.phase = 'fight'; G.clock = 9; assert.equal(mood(), 'yard,true');
  G.clock = 60; G.f[1].hp = G.f[1].ch.hp * .2; assert.equal(mood(), 'yard,true');
  G.start(Night.fight(at(Night, 3))); assert.equal(mood(), 'station,false');
  G.start(Night.fight(at(Night, 4))); assert.equal(mood(), 'cop,false');
  G.start({ mode: 'demo', p1: 0, p2: 1 }); G.phase = 'fight'; G.clock = 5; assert.equal(mood(), 'yard,false');
});
