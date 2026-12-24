const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const read = n => fs.readFileSync(path.join(__dirname, '../js', n), 'utf8');
const load = () => vm.runInContext(read('fighter.js').match(/const Keys = [\s\S]*?const human = .*\n/)[0] + "const KEYS = ['l','r','u','d','L','H','B','D','E','Q'];" + read('binds.js') + ';({ Binds, SOLO, DUO1, DUO2, KEYS, Keys, human })', vm.createContext({}));

test('Без настройки клавиши и подписи прежние', () => {
  const { Binds, SOLO, DUO1, KEYS } = load();
  for (const k of KEYS) { assert.ok(SOLO[k].includes(Binds.BASE[k]) && DUO1[k].includes(Binds.BASE[k]), k); assert.equal(Binds.to(Binds.BASE[k]), Binds.BASE[k]); }
  for (const c of ['ArrowLeft', 'Space', 'BracketLeft', 'Enter']) assert.equal(Binds.to(c), c);
  assert.equal(Binds.names('J'), 'J'); assert.equal(Binds.names('держи S'), 'держи S');
});

test('Новая клавиша бьёт, прежняя молчит, подсказки показывают новую', () => {
  const { Binds, SOLO, Keys, human } = load(), read = human(SOLO);
  assert.equal(Binds.set('L', 'KeyF'), true);
  Keys.add(Binds.to('KeyF')); assert.equal(read().L, true); Keys.clear();
  Keys.add(Binds.to('KeyJ')); assert.ok(Object.values(read()).every(v => !v)); Keys.clear();
  assert.equal(Binds.names('J'), 'F'); assert.equal(Binds.names('J / K'), 'F / K'); assert.equal(Binds.names('Shift'), 'Shift');
});

test('Занятая клавиша меняется местами, чужая и служебная не берутся', () => {
  const { Binds, DUO2 } = load();
  Binds.set('L', 'KeyK'); assert.equal(Binds.map.L, 'KeyK'); assert.equal(Binds.map.H, 'KeyJ'); assert.equal(Binds.names('J K'), 'K J', 'имена не подменяются дважды');
  for (const c of ['Escape', 'Enter', 'Tab', 'F5', 'KeyM', 'Space', 'ControlLeft', 'MetaLeft', ...Object.values(DUO2).flat()]) assert.equal(Binds.set('L', c), false, c);
  assert.equal(new Set(Object.values(Binds.map)).size, 10);
});

test('Сохранение: своё восстанавливается, испорченное не ломает управление', () => {
  const a = load().Binds; a.set('Q', 'Digit1'); const { Binds } = load();
  Binds.restore(JSON.parse(JSON.stringify(a.map))); assert.equal(Binds.names('U'), '1');
  for (const bad of [null, 5, {}, { ...a.map, L: 'Escape' }, { ...a.map, L: 'Digit1' }, { ...a.map, L: undefined }]) { Binds.restore(bad); assert.deepEqual({ ...Binds.map }, { ...Binds.BASE }); }
});

function keyboardGame() {
  const app = load(), events = {};
  const ui = read('ui.js');
  const handlers = ui.slice(ui.indexOf("addEventListener('keydown'"), ui.indexOf("addEventListener('blur'"));
  vm.runInNewContext(handlers, {
    ...app, cur:null, document:{activeElement:{}}, $:() => ({hidden:true}), Training:{active:false},
    addEventListener(type, fn) { events[type] = fn; }
  });
  const down = (code, repeat = false) => events.keydown({ code, repeat, target:{}, preventDefault() {} });
  const up = code => events.keyup({code});
  return { ...app, down, up, tap(code) { down(code); up(code); } };
}

test('Два удара между кадрами читаются по одному разу, независимо от порядка опроса бойцов', () => {
  for (const reverse of [false,true]) {
    const { human, DUO1, DUO2, tap } = keyboardGame();
    const fighters = [[human(DUO1),'L'], [human(DUO2),'H']];
    if (reverse) fighters.reverse();
    tap('KeyJ'); tap('BracketRight');
    for (const [poll,key] of fighters) {
      assert.equal(poll()[key], true, key);
      assert.equal(poll()[key], false, 'после отпускания нет повторного удара');
    }
  }
});

test('Короткое нажатие учитывает раскладку, сброс и удержание клавиш', () => {
  const { human, SOLO, Binds, Keys, tap, down, up } = keyboardGame();
  const poll = human(SOLO);
  Binds.set('L','KeyF');
  tap('KeyJ'); assert.equal(poll().L, false);
  tap('KeyF'); assert.equal(poll().L, true);
  assert.equal(poll().L, false);
  tap('KeyW'); tap('Space');
  assert.equal(poll().u, true);
  assert.equal(poll().u, false);
  down('KeyK'); assert.equal(poll().H, true);
  down('KeyK', true); assert.equal(poll().H, true);
  up('KeyK'); assert.equal(poll().H, false);
  tap('KeyF'); Keys.clear();
  assert.equal(poll().L, false, 'пауза и потеря фокуса очищают нажатия');
});

function settingsTab(store) {
  const elements = {}, on = {};
  const create = () => ({
    dataset:{}, children:[], classList:{toggle() {}},
    append(...items) { this.children.push(...items); this.lastChild = items.at(-1); }
  });
  const document = { body:{dataset:{}}, getElementById:id => elements[id] ||= create(), createElement:create };
  const ctx = { store, document, Snd:{init() {}, play() {}}, addEventListener(type, fn) { on[type] = fn; } };
  const { Binds, bindsUI } = vm.runInNewContext(read('binds.js') + read('binds-ui.js') + ';({ Binds, bindsUI })', ctx);
  const show = id => document.body.dataset.cur = id;
  const ui = bindsUI({ show, changed() {} });
  const button = k => elements['binds-list'].children.find(b => b.dataset.k === k);
  return {
    open:ui.open, show, Binds, label:k => button(k).lastChild.textContent,
    choose:k => button(k).onclick(),
    press:code => on.keydown({ code, preventDefault() {}, stopImmediatePropagation() {} }),
    notify:() => on.storage?.({ key:'alkashfu.binds' })
  };
}

test('Вторая вкладка меняет свою клавишу и сохраняет первую даже до уведомления о записи', () => {
  let saved;
  const store = { get:() => structuredClone(saved), set:(_, v) => saved = structuredClone(v) };
  const a = settingsTab(store), b = settingsTab(store);
  a.open(); b.open(); b.choose('H');
  a.choose('L'); a.press('KeyF');
  b.press('KeyG');
  assert.equal(saved.L, 'KeyF');
  assert.equal(saved.H, 'KeyG');
  a.notify();
  assert.equal(a.label('H'), 'G');
  b.show('fight');
  a.choose('L'); a.press('KeyR'); b.notify();
  assert.equal(b.Binds.label('L'), 'F', 'управление в бою не меняется');
  b.open();
  assert.equal(b.label('L'), 'R');
});

test('При недоступной записи свои назначения остаются до перезагрузки', () => {
  const tab = settingsTab({ get:() => null, set() {} });
  tab.open(); tab.choose('H'); tab.press('KeyG');
  tab.open(); tab.choose('L'); tab.press('KeyF');
  assert.equal(tab.label('L'), 'F');
  assert.equal(tab.label('H'), 'G');
});
