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
  const { nightUI, Night, store } = vm.runInContext(code + ';({ nightUI, Night, store })', ctx);
  const load = () => nightUI({ show() {}, demo() {}, advice() {}, face: i => i, select() {}, begin: f => fights.push(f) });
  const click = label => {
    const b = get('night-nav').buttons.find(b => b.textContent.startsWith(label));
    assert.ok(b, label); b.onclick();
  };
  return { load, Night, store, get, click, fights };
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
