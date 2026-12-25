const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const code = ['art','world','fighter','game','training'].map(name =>
  fs.readFileSync(path.join(__dirname, '../js', name + '.js'), 'utf8')).join('\n');
const DT = 1 / 60;

function school() {
  const game = vm.runInContext(code + `
    Stage.granny = { say: '', t: 0 };
    ({ G, Keys, Training })
  `, vm.createContext({ matchMedia: () => ({}), Snd: { play() {} }, setTimeout() {} }));
  const { G, Keys, Training } = game;
  Training.start(0);
  const run = (seconds, ...keys) => {
    Keys.clear(); keys.forEach(key => Keys.add(key));
    for (let i = 0; i < Math.round(seconds / DT); i++) { G.step(DT); Training.step(DT); }
    Keys.clear();
  };
  const until = (id, seconds, act) => {
    for (let t = 0; t < seconds && Training.lesson?.id !== id; t += .1) act();
    assert.equal(Training.lesson?.id, id);
  };
  const near = () => { const [a,b] = G.f; b.x = a.x + 125 * a.dir; };
  run(2.4);
  return { ...game, run, until, near };
}

test('Тренировка проходится целиком теми же клавишами, что и бой', () => {
  const { G, Training, run, until, near } = school();
  assert.equal(Training.lesson.id, 'walk');
  run(.5, 'KeyA');
  assert.equal(Training.lesson.id, 'walk', 'Нужны обе стороны');
  until('combo', 3, () => run(.1, 'KeyD'));
  until('heavy', 12, () => { near(); run(.05, 'KeyJ'); run(.05); });
  until('sweep', 12, () => { near(); run(.05, 'KeyK'); run(.05); });
  until('block', 12, () => { near(); run(.1, 'KeyS'); run(.1, 'KeyS', 'KeyJ'); run(.5); });
  until('dodge', 20, () => run(.1, 'ShiftLeft'));
  until('drink', 12, () => { near(); run(.1, G.f[0].dir > 0 ? 'KeyD' : 'KeyA', 'KeyL'); run(1); });
  until('throw', 20, () => {
    const me = G.f[0], beer = G.items.find(i => i.type === 'beer');
    if (me.item) return run(1.2, 'KeyU');
    assert.ok(beer, 'Бутылка всегда есть во дворе');
    me.x = beer.x; run(.4, 'KeyI');
  });
  let done = false; Training.onDone = () => { done = true; };
  for (let i = 0; i < 20 && !done; i++) { run(.05, 'KeyI'); run(.8); }
  assert.ok(done);
  assert.equal(Training.active, false);
  assert.equal(Training.skipped, 0);
});

test('Чужой приём не засчитывается, пропуск ведёт к следующему', () => {
  const { G, Training, run, near } = school();
  Training.skip();
  assert.equal(Training.skipped, 1);
  assert.equal(Training.lesson.id, 'combo');
  for (let i = 0; i < 6; i++) { near(); run(.05, 'KeyK'); run(.9); }
  assert.equal(Training.lesson.id, 'combo');
  while (Training.lesson.id !== 'block') Training.skip();
  G.f[1].x = 620; G.f[0].x = -620;
  run(1, 'ShiftLeft');
  assert.equal(Training.lesson.id, 'block', 'Блок без удара по нему не считается');
});

test('В тренировке нельзя проиграть, выиграть или остаться без времени', () => {
  const { G, Training, run, near } = school();
  while (Training.lesson.id !== 'block') Training.skip();
  for (let i = 0; i < 120; i++) { near(); run(.05, i % 2 ? 'KeyK' : 'KeyJ'); run(.95); }
  assert.equal(G.phase, 'fight');
  assert.ok(G.f.every(f => f.hp > 0));
  assert.ok(!G.items.some(i => i.type === 'jet'));
});

test('Подсказка говорит о клавишах или об экранных кнопках', () => {
  const { Training } = school();
  assert.match(Training.hint(false), /A.*D/);
  assert.match(Training.hint(true), /[Кк]руг слева/);
});

for (const side of [1, -1]) test(`Уворот сквозь соперника выполним у ${side > 0 ? 'правого' : 'левого'} края двора`, () => {
  const { G, Training, run, until } = school(), [me, foe] = G.f;
  while (Training.lesson.id !== 'dodge') Training.skip();
  foe.x = 800 * side; me.x = 678 * side;
  until('drink', 15, () => {
    const dx = foe.x - me.x, to = dx > 0 ? 'KeyD' : 'KeyA';
    if (Math.abs(dx) > 135) run(.05, to); else { run(.1, to, 'KeyL'); run(.9); }
  });
});

for (const side of [1, -1]) test(`Дед не загораживает бутылку игроку у ${side > 0 ? 'правого' : 'левого'} края`, () => {
  const { G, Training, run, until } = school(), [me, foe] = G.f;
  while (Training.lesson.id !== 'drink') Training.skip();
  me.x = 703 * side; foe.x = 581 * side;
  until('throw', 15, () => {
    if (me.item) return run(1.2, me.item.type === 'beer' ? 'KeyU' : 'KeyI');
    const beer = G.items.filter(i => i.type === 'beer').sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0], dx = beer.x - me.x;
    if (Math.abs(dx) > 40) run(.05, dx > 0 ? 'KeyD' : 'KeyA'); else { run(.05, 'KeyI'); run(.5); }
  });
});

test('Итог честный: что пропущено, то названо, и повторить можно только это', () => {
  const { Training } = school(), total = Training.LESSONS.length;
  for (let i = 0; i < total; i++) Training.skip();
  assert.equal(Training.skipped, total); assert.doesNotMatch(Training.summary().strap, /пройден/i);
  Training.start(0); Training.next(); Training.skip(); while (Training.active) Training.next();
  const s = Training.summary(); assert.equal(s.strap, `Пройдено ${total - 1} из ${total}`); assert.match(s.text, /серия из трёх/); assert.match(s.again, /пропущенное/);
  Training.start(0, Training.missed); assert.equal(Training.lesson.id, 'combo'); assert.equal(Training.list.length, 1);
  Training.next(); assert.equal(Training.active, false); assert.match(Training.summary().strap, /пройдена/);
});

test('Урок показывает, что нажать сейчас: далеко — идти, рядом — бить, у бутылки — взять и выпить', () => {
  const { G, Training, run, near } = school(), [me, foe] = G.f, to = id => { while (Training.lesson.id !== id) Training.skip(); };
  assert.equal(Training.need(), 'lr');
  to('combo'); me.x = -300; foe.x = 100; assert.equal(Training.need(), 'r');
  me.x = 400; assert.equal(Training.need(), 'l'); near(); assert.equal(Training.need(), 'L');
  me.item = { type: 'rebar' }; assert.equal(Training.need(), 'E', 'с предметом в руке серия не засчитывается: сначала бросить'); me.item = null;
  assert.match(Training.lesson.help, /быстрее/);
  to('heavy'); near(); assert.equal(Training.need(), 'H');
  to('sweep'); near(); assert.equal(Training.need(), 'dL');
  to('block'); assert.equal(Training.need(), 'B');
  to('dodge'); near(); assert.equal(Training.need(), (foe.x > me.x ? 'r' : 'l') + 'D');
  to('drink'); G.items = [{ type: 'beer', x: me.x + 300, y: 0 }]; assert.equal(Training.need(), 'r');
  G.items[0].x = me.x; assert.equal(Training.need(), 'E'); me.item = { type: 'beer' }; assert.equal(Training.need(), 'Q');
  me.item = null; G.items = [{ type: 'brick', x: me.x, y: 0 }, { type: 'beer', x: me.x - 500, y: 0 }, { type: 'beer', x: me.x + 200, y: 0 }];
  assert.equal(Training.need(), 'r', 'кирпич не пьют, ведём к ближней бутылке');
  me.item = { type: 'brick' }; assert.equal(Training.need(), 'E', 'сначала брось кирпич');
  me.item = { type: 'beer', empty: true }; assert.equal(Training.need(), 'E', 'из пустой не выпьешь');
  to('throw'); assert.equal(Training.need(), 'E');
  Training.stop(); assert.equal(Training.need(), '');
});

test('Девять секунд без успеха — урок объясняет подробнее, следующий начинается с обычного названия', () => {
  const { Training, run } = school(); let painted = 0; Training.onStep = () => painted++;
  assert.equal(Training.title(), 'Пройдись');
  run(8); assert.equal(Training.title(), 'Пройдись');
  run(1.2); assert.equal(Training.title(), Training.lesson.help); assert.equal(painted, 1, 'строка обновилась один раз');
  run(.6, 'KeyA'); run(.6, 'KeyD'); assert.equal(Training.title(), 'Засчитано!'); assert.equal(Training.need(), '');
  run(1); assert.equal(Training.lesson.id, 'combo'); assert.equal(Training.title(), Training.lesson.name);
  for (const l of Training.LESSONS) assert.ok(l.help && l.help.length <= 34, l.id);
});
