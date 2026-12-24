const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const code = ['art','world','fighter','game','night','night-ui'].map(name =>
  fs.readFileSync(path.join(__dirname, '../js', name + '.js'), 'utf8')).join('\n');
function setup() {
  const elements = {}, data = new Map(), fights = [];
  const node = () => ({ firstChild: { style: {} }, lastChild: {}, append(child) { this.note = child.textContent; },
    replaceChildren(...buttons) { this.buttons = buttons; } });
  const get = id => elements[id] ??= node();
  const ctx = vm.createContext({ location: { origin: 'https://example.org', pathname: '/' }, matchMedia: () => ({}), Snd: { init() {}, play() {} }, Tare: {},
    document: { createElement: node, getElementById: get },
    localStorage: { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) } });
  const { nightUI, Night, store, G } = vm.runInContext(code + ';({ nightUI, Night, store, G })', ctx);
  const load = onResult => nightUI({ onResult, show() {}, demo() {}, advice() {}, face: i => i, select() {}, begin: f => fights.push(f) });
  const click = label => {
    const b = get('night-nav').buttons.find(b => b.textContent.startsWith(label));
    assert.ok(b, label); b.onclick();
  };
  return { load, Night, store, get, click, fights, G };
}

test('Отмена перезапуска на выборе бойца оставляет бой, закуски и здоровье без перезагрузки', () => {
  const { load, Night, store, get, click, fights } = setup();
  const run = { ...Night.fresh(1), wins: 2, hp: .45, snacks: ['meat'], vodka: true };
  store.set('night', run);
  const ui = load();
  ui.open(); click('Начать заново'); click('Выбрать бойца');
  ui.open();
  assert.equal(get('night-t').textContent, 'Бой 3');
  assert.equal(get('night-bag').textContent, 'Шашлык');
  click('В бой');
  assert.equal(fights[0].carry.hp, .45);
  assert.equal(fights[0].carry.item, 'vodka');
  assert.equal(fights[0].p2, Night.foe(run));
  assert.deepEqual(structuredClone(store.get('night')), structuredClone(run));
});

test('С экрана перезапуска можно вернуться к смене или явно начать новую ночь', () => {
  const { load, Night, store, get, click } = setup();
  const run = { ...Night.daily('2026-03-10'), wins: 4 };
  store.set('night', run);
  const ui = load();
  ui.open(); click('Начать заново'); click('Вернуться к бою 5');
  assert.match(get('night-strap').textContent, /10.03/);
  click('Начать заново'); click('Выбрать бойца'); ui.start(2);
  assert.equal(store.get('night').me, 2);
  assert.equal(store.get('night').wins, 0);
  load().open();
  assert.equal(get('night-t').textContent, 'Бой 1');
});

const player = { hp: 50, ch: { hp: 100 } };
test('Рекорд ночи сохраняется сразу после победы, переживает перезагрузку и отмечается на финише', () => {
  const { load, store, get } = setup();
  const ui = load();
  ui.start(1); ui.ended(true, player);
  assert.equal(store.get('nightBest'), 1);
  const resumed = load();
  resumed.open();
  assert.match(get('night-strap').textContent, /Рекорд: 1/);
  get('night-nav').buttons[0].onclick();
  resumed.ended(false, player);
  assert.equal(get('night-t').textContent, 'Новый рекорд!');
  resumed.start(1); resumed.ended(true, player);
  get('night-nav').buttons[0].onclick(); resumed.ended(false, player);
  assert.equal(get('night-t').textContent, 'Рассвело');
  assert.equal(store.get('nightBest'), 1);
});

test('Смена дня хранит результат до поражения, отдельно от обычной ночи', () => {
  const { load, store, Night, get, click } = setup();
  const ui = load();
  ui.open(); click('Смена дня'); ui.ended(true, player);
  assert.equal(store.get('nightDay').day, Night.today());
  assert.equal(store.get('nightDay').wins, 1);
  assert.equal(store.get('nightBest', 0), 0);
  get('night-nav').buttons[0].onclick();
  store.set('nightDay', { day: Night.today(), wins: 3 });
  ui.ended(false, player);
  assert.equal(get('night-t').textContent, 'Рассвело');
  assert.equal(store.get('nightDay').wins, 3);
});

test('Завершение прошлой смены не заменяет сегодняшний рекорд и не объявляет новый', () => {
  const { load, Night, store, get } = setup();
  const day = Night.today();
  store.set('nightDay', { day, wins: 2 });
  store.set('night', { ...Night.daily('2020-03-10'), wins: 4 });
  const ui = load();
  ui.open(); ui.ended(false, player);
  assert.equal(store.get('nightDay').day, day);
  assert.equal(store.get('nightDay').wins, 2);
  assert.equal(get('night-t').textContent, 'Рассвело');
  assert.match(get('night-p').textContent, /4 победы/);
});

test('При смене бойца сохраняется результат из старого формата, ноль побед не считается рекордом', () => {
  const { load, store, Night, get } = setup();
  store.set('night', { ...Night.fresh(0), wins: 5 });
  const ui = load();
  ui.start(1);
  assert.equal(store.get('nightBest'), 5);
  ui.ended(false, player);
  assert.equal(get('night-t').textContent, 'Рассвело');
});

test('Нокаут сохраняет победу до повтора, итоговый экран не выдаёт вторую победу', () => {
  const { load, store, get, fights, G } = setup();
  const ui = load();
  ui.start(0);
  G.start(fights[0]); G.phase = 'fight';
  const [a, b] = G.f;
  a.hp = a.ch.hp / 2; b.hp = 0;
  G.onEnd = w => ui.ended(w === a, a);
  G.end(a);
  assert.equal(G.phase, 'ko');
  assert.equal(store.get('night').wins, 1);
  assert.equal(store.get('night').hp, .75);
  const saved = store.get('night');
  load().open();
  assert.match(get('night-t').textContent, /1 победа/);
  G.finish();
  assert.deepEqual(store.get('night'), saved);
  assert.match(get('night-t').textContent, /1 победа/);
});

test('При ничьей ночь продолжается, после поражения выход во время анимации не возвращает в проигранный бой', () => {
  const { load, store, get, fights, G, Night, click } = setup();
  store.set('night', { ...Night.fresh(0), wins: 2 });
  const ui = load();
  ui.open(); click('В бой');
  G.start(fights[0]); G.phase = 'fight';
  G.end(null);
  assert.equal(store.get('night').wins, 2);
  G.nextRound(); G.phase = 'fight';
  G.end(G.f[1]);
  assert.equal(store.get('night', null), null);
  ui.open();
  assert.equal(get('night-t').textContent, 'Кто выйдет в ночь?');
  ui.ended(false, G.f[0]);
  assert.match(get('night-p').textContent, /2 победы/);
  assert.equal(store.get('nightBest'), 2);
});

test('Повреждённая дата не блокирует вход в меню ночи и не стирает рекорд', () => {
  const { load, store, Night, get } = setup();
  store.set('nightBest', 7);
  store.set('night', { ...Night.daily('2025-01-02'), day: ['2025-01-02'] });
  load().open();
  assert.equal(get('night-t').textContent, 'Кто выйдет в ночь?');
  assert.match(get('night-strap').textContent, /Рекорд: 7/);
  assert.equal(store.get('nightBest'), 7);
});

test('Поражение в старой вкладке не стирает победу и закуски в другой', () => {
  const { load, get, store, click } = setup();
  const first = load();
  first.start(1);
  const old = load();
  old.open(); click('В бой');
  first.ended(true, player);
  const saved = store.get('night');
  old.ended(false, player);
  assert.deepEqual(store.get('night'), saved);
  assert.match(get('night-p').textContent, /другой вкладке/);
  assert.match(get('night-t').textContent, /1 победа/);
});

test('Старая кнопка закуски не отменяет выбор, сделанный в другой вкладке', () => {
  const { load, store, get, fights, Night, click } = setup();
  store.set('night', { ...Night.fresh(1), wins: 1, offer: ['soup', 'meat', 'stash'] });
  const a = load(), b = load();
  a.open();
  const stale = get('night-nav').buttons[0];
  b.open(); click('Шашлык');
  stale.onclick();
  assert.equal(fights.length, 1);
  assert.deepEqual([...store.get('night').snacks], ['meat']);
  assert.equal(get('night-t').textContent, 'Бой 2');
  assert.match(get('night-p').textContent, /другой вкладке/);
});

test('Если другая вкладка начала ночь во время выбора бойца, старый выбор не заменяет её', () => {
  const { load, click, fights, store, get } = setup();
  const a = load(), b = load(), idle = load();
  a.open(); click('Выбрать бойца');
  b.start(1); a.start(2);
  assert.equal(fights.length, 1);
  assert.equal(store.get('night').me, 1);
  idle.open();
  assert.equal(get('night-t').textContent, 'Бой 1');
  assert.equal(get('night-me').src, 1);
});

test('При недоступном хранилище можно продолжать ночь в той же вкладке', () => {
  const { load, store, get } = setup();
  store.set = () => {};
  const ui = load();
  ui.start(0); ui.ended(true, player); ui.open();
  assert.match(get('night-t').textContent, /1 победа/);
  assert.doesNotMatch(get('night-p').textContent, /другой вкладке/);
});

test('Пока идёт повтор, выбор закуски в соседней вкладке не откатывается', () => {
  const { load, store, get, fights, G } = setup();
  const ui = load();
  ui.start(0); G.start(fights[0]); G.phase = 'fight';
  G.end(G.f[0]);
  const other = load();
  other.open(); get('night-nav').buttons[0].onclick();
  const saved = store.get('night');
  ui.ended(true, G.f[0]);
  assert.equal(get('night-t').textContent, 'Бой 2');
  assert.match(get('night-p').textContent, /другой вкладке/);
  assert.deepEqual(store.get('night'), saved);
});

test('Пятая и десятая победы отмечаются на доске при нокауте ровно один раз', () => {
  for (const no of [5,10]) {
    const { load, store, Night, G, fights, click } = setup();
    store.set('night', { ...Night.fresh(0), wins:no - 1, sold:no - 1 });
    const results = [];
    const ui = load(won => results.push([won, G.o.no, G.o.boss, store.get('night').wins]));
    ui.open(); click('В бой');
    G.start(fights[0]); G.phase = 'fight';
    G.end(G.f[0]);
    assert.deepEqual(results, [[true, no, true, no]]);
    ui.ended(true, G.f[0]);
    assert.equal(results.length, 1);
  }
});

test('Отменённый из-за другой вкладки итог и ничья не выдают награду за участкового', () => {
  const { load, store, Night, G, fights, click } = setup();
  store.set('night', { ...Night.fresh(0), wins:4 });
  const results = [];
  const ui = load(won => results.push(won));
  ui.open(); click('В бой'); G.start(fights[0]); G.phase = 'fight';
  G.end(null);
  assert.deepEqual(results, []);
  store.set('night', Night.fresh(2));
  G.nextRound(); G.phase = 'fight'; G.end(G.f[0]); ui.ended(true, G.f[0]);
  assert.deepEqual(results, []);
});

test('После полуночи показываем новую смену до замены сохранённого боя', () => {
  const { load, store, Night, get, click, fights } = setup();
  const saved = { ...Night.fresh(0), wins: 2 };
  store.set('night', saved);
  Night.today = () => '2026-03-10';
  store.set('nightDay', { day: Night.today(), wins: 7 });
  const ui = load();
  ui.open(); click('Начать заново');
  Night.today = () => '2026-03-11';
  click('Смена дня');
  assert.equal(fights.length, 0);
  assert.match(get('night-p').textContent, /Смена обновилась/);
  assert.doesNotMatch(get('night-nav').buttons[1].note, /7/);
  assert.equal(get('night-me').src, Night.daily(Night.today()).me);
  assert.equal(store.get('night').wins, 2);
  click('Вернуться к бою 3');
  click('Начать заново'); click('Смена дня');
  assert.equal(fights.length, 1);
  assert.equal(store.get('night').day, Night.today());
  ui.ended(true, player);
  assert.equal(store.get('nightDay').wins, 1);
  assert.equal(store.get('nightDay').day, Night.today());
});

test('Ещё раз повторяет ту же смену сразу, после смены даты показывает нового бойца', () => {
  const { load, Night, click, fights, get } = setup();
  Night.today = () => '2026-03-10';
  const ui = load();
  ui.open(); click('Смена дня'); ui.ended(false, player);
  click('Ещё раз'); ui.ended(false, player);
  Night.today = () => '2026-03-11';
  click('Ещё раз');
  assert.equal(fights.length, 2);
  assert.match(get('night-p').textContent, /Смена обновилась/);
  click('Смена дня');
  assert.equal(fights.length, 3);
});
