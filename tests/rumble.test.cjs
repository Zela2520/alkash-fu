const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const code = fs.readFileSync(path.join(__dirname, '../js/rumble.js'), 'utf8');
function load({ touch = false, pads = 0, vibrate = true, on = true } = {}) {
  const log = [];
  const list = Array.from({ length: pads }, (_, i) => ({ vibrationActuator: { playEffect: (kind, o) => { log.push('pad' + i + ':' + o.duration); return Promise.resolve(); } } }));
  const navigator = vibrate ? { vibrate: ms => { log.push('phone:' + ms); return true; } } : {};
  const clock = { t: 0 };
  const Rumble = vm.runInContext(code + ';Rumble', vm.createContext({ navigator, performance: { now: () => clock.t }, Touch: { on: touch }, Pads: { on: pads > 0, list: () => list, of: (side, duo) => !duo ? list[0] : list.length === 2 ? list[side] : side ? list[0] : undefined } }));
  Rumble.on = on;
  const f = () => ({ hp: 100, st: 'idle' });
  const G = { f: [f(), f()], local: 0, phase: 'fight', o: { mode: 'solo' } };
  const step = change => { change?.(); clock.t += 200; log.length = 0; Rumble.step(G); return log.join(' '); };
  Rumble.step(G);
  return { Rumble, G, step, log, clock };
}

test('Телефон вздрагивает от чужого удара сильнее, чем от своего', () => {
  const { G, step } = load({ touch: true }), [me, foe] = G.f;
  assert.equal(step(), '');
  const ms = s => +s.split(':')[1];
  const jab = ms(step(() => { me.hp -= 4; })), heavy = ms(step(() => { me.hp -= 10; me.st = 'air'; }));
  const mine = ms(step(() => { me.st = 'attack'; foe.hp -= 4; })), ko = ms(step(() => { me.hp = 0; }));
  assert.ok(0 < mine && mine < jab && jab < heavy && heavy < ko, [mine, jab, heavy, ko].join());
});

test('Кровотечение, лечение, новый раунд и чужие бои молчат', () => {
  const { G, step } = load({ touch: true }), [me, foe] = G.f;
  assert.equal(step(() => { me.hp -= .03; }), '');
  assert.equal(step(() => { me.hp = 100; }), '');
  assert.equal(step(() => { foe.hp -= 5; }), '', 'соперник пострадал не от моего удара');
  assert.equal(step(() => { G.phase = 'intro'; me.hp = 60; }), '');
  assert.equal(step(() => { G.phase = 'fight'; }), '');
  assert.equal(step(() => { G.o.mode = 'demo'; me.hp -= 10; }), '');
  assert.equal(step(() => { G.o = { mode: 'online', watching: true }; me.hp -= 10; }), '');
  assert.equal(step(() => { G.f = [{ hp: 10, st: 'idle' }, { hp: 10, st: 'idle' }]; G.o = { mode: 'solo' }; }), '', 'новый бой — не удар');
});

test('Онлайн гость чувствует своего бойца, а не хозяина', () => {
  const { G, step } = load({ touch: true }); step(() => { G.local = 1; G.o = { mode: 'online' }; });
  assert.equal(step(() => { G.f[0].hp -= 9; }), '');
  assert.notEqual(step(() => { G.f[1].hp -= 9; }), '');
});

test('Вдвоём каждый геймпад отвечает за своего бойца', () => {
  const two = load({ pads: 2 }); two.G.o.mode = 'duo'; two.step();
  assert.match(two.step(() => { two.G.f[0].hp -= 9; }), /^pad0:\d+$/);
  assert.match(two.step(() => { two.G.f[1].hp -= 9; }), /^pad1:\d+$/);
  const one = load({ pads: 1 }); one.G.o.mode = 'duo'; one.step();
  assert.equal(one.step(() => { one.G.f[0].hp -= 9; }), '', 'первый на клавиатуре');
  assert.match(one.step(() => { one.G.f[1].hp -= 9; }), /^pad0:\d+$/);
});

test('Частые слабые толчки не сливаются в гул, сильный проходит сразу', () => {
  const { Rumble, G, log, clock } = load({ touch: true }), me = G.f[0]; clock.t = 1000;
  me.hp -= 4; Rumble.step(G); clock.t += 20; me.hp -= 4; Rumble.step(G);
  assert.equal(log.length, 1);
  clock.t += 20; me.hp = 0; Rumble.step(G);
  assert.equal(log.length, 2);
});

test('Выключенная или невозможная вибрация ничего не ломает', () => {
  const off = load({ touch: true, on: false }); assert.equal(off.step(() => { off.G.f[0].hp -= 9; }), '');
  const none = load({ touch: true, vibrate: false }); assert.equal(none.step(() => { none.G.f[0].hp -= 9; }), '');
  assert.equal(none.Rumble.able(), false);
  assert.equal(off.Rumble.able(), true);
  assert.equal(load({ vibrate: true }).Rumble.able(), false, 'на компьютере без геймпада кнопка не нужна');
});
