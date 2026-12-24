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
  const ctx = vm.createContext({ matchMedia: () => ({}), Snd: { init() {}, play() {} }, Tare: {},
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
