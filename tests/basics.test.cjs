const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const load = () => vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/basics.js'), 'utf8') + ';Basics', vm.createContext({}));
const NAMES = { l: 'A', r: 'D', L: 'J', H: 'K', B: 'Shift', D: 'L' };
const seen = (B, ...keys) => { const cur = {}; for (const k of keys) cur[k] = true; return B.see(cur); };

test('Новичок видит все основные клавиши, нажатое исчезает', () => {
  const B = load(); B.restore(null, false);
  assert.equal(B.hint(NAMES), 'A D — ходить   J — бить   K — сильно   Shift — блок   L — уворот');
  seen(B, 'l'); seen(B, 'L'); assert.equal(B.hint(NAMES), 'K — сильно   Shift — блок   L — уворот');
});

test('Пока не освоены удары, подсказка главнее предметов, потом уступает им', () => {
  const B = load(); B.restore(null, false); assert.equal(B.pick('I — поднять', NAMES), B.hint(NAMES));
  seen(B, 'L'); seen(B, 'H'); assert.equal(B.pick('I — поднять', NAMES), 'I — поднять'); assert.match(B.pick('', NAMES), /блок/);
  seen(B, 'r', 'B', 'D'); assert.equal(B.pick('', NAMES), '');
});

test('Освоенное сохраняется, бывалому подсказок нет, испорченное не ломает', () => {
  const B = load(); B.restore(null, false); assert.equal(seen(B, 'H'), true, 'есть что сохранить'); assert.equal(seen(B, 'H'), false);
  const C = load(); C.restore(JSON.parse(JSON.stringify(B.done)), false); assert.ok(!C.hint(NAMES).includes('сильно'));
  C.restore(null, true); assert.equal(C.hint(NAMES), '');
  for (const bad of [5, 'x', {}, ['?']]) { C.restore(bad, false); assert.ok(C.hint(NAMES).includes('бить')); }
});

const body = o => ({ stam: 100, bac: 0, risk: 0, sick: 0, st: 'idle', mv: null, t: 0, flash: 0, x: 0, stats: { hits: 0 }, ...o });
test('Пояснение появляется в момент события, держится несколько секунд и больше не повторяется', () => {
  const B = load(); B.restore(null, false, null);
  assert.equal(B.explain(body(), .1), false); assert.equal(B.note, '');
  assert.equal(B.explain(body({ stam: 5 }), .1), true, 'есть что сохранить'); assert.match(B.note, /сил/i);
  assert.equal(B.pick('I — поднять', NAMES), B.note, 'важнее остальных подсказок');
  for (let t = 0; t < B.SHOW + 1; t += .1) B.explain(body({ stam: 5 }), .1);
  assert.equal(B.note, '');
});

test('События показываются по очереди, рассказанное сохраняется, бывалому молчим', () => {
  const B = load(); B.restore(null, false, null); const said = new Set();
  for (let t = 0; t < 40; t += .1) { B.explain(body({ stam: 5, bac: 2, risk: .3, sick: 3 }), .1); if (B.note) said.add(B.note); }
  assert.equal(said.size, Object.keys(B.NOTES).filter(k => k !== 'far' && k !== 'beaten').length);
  const C = load(); C.restore(null, false, JSON.parse(JSON.stringify(B.told))); assert.equal(C.explain(body({ bac: 2 }), .1), false); assert.equal(C.note, '');
  C.restore(null, true, null); assert.equal(C.explain(body({ stam: 0 }), .1), false);
});

test('Совет новичку: простой боец, потом спокойный соперник, и никогда не он сам', () => {
  const B = load(), art = fs.readFileSync(path.join(__dirname, '../js/art.js'), 'utf8');
  for (const id of B.FIRST) assert.ok(art.includes(`id: '${id}'`), id);
  assert.doesNotMatch(art.match(new RegExp(`id: '${B.FIRST[1]}'[\\s\\S]*?way: \\{([^}]*)\\}`))[1], /counter/, 'кто отвечает на напор, новичку не лёгкий соперник');
  const ids = ['kuzmich', ...B.FIRST].reverse(), name = i => ids[i];
  assert.equal(name(B.advise(ids, [])), B.FIRST[0]);
  assert.equal(name(B.advise(ids, [ids.indexOf('kuzmich')])), B.FIRST[1]);
  assert.equal(name(B.advise(ids, [ids.indexOf(B.FIRST[1])])), B.FIRST[0], 'взял спокойного — в соперники другой');
});

const JAB = { hit: [.07, .14] }, key = k => `«${k}»`;
const swing = (B, x, hit) => {
  const hits = B.landed || 0, stats = { hits: B.landed = hits + !!hit };
  B.explain(body({ st: 'atk', mv: JAB, t: .05, stats: { hits } }), .1, { x }, key); B.explain(body({ st: 'atk', mv: JAB, t: .15, stats }), .1, { x }, key); return B.explain(body({ stats }), .1, { x }, key);
};
test('Бьёт издалека в воздух — подсказка подойти, попал или стоял рядом — молчим', () => {
  const B = load(); B.restore(null, false, null);
  swing(B, 400, false); swing(B, 400, false); swing(B, 60, true); swing(B, 400, false); swing(B, 400, false); assert.equal(B.note, '', 'попадание сбивает счёт');
  for (let i = 0; i < 5; i++) swing(B, 60, false); assert.equal(B.note, '', 'рядом — это уклонение, а не дальность');
  B.fresh(); for (let i = 0; i < 3; i++) swing(B, 400, false); assert.match(B.note, /ближе/);
  const C = load(); C.restore(null, false, null); for (let i = 0; i < 5; i++) { C.explain(body({ mv: { hit: [9, 9] } }), .1, { x: 400 }, key); C.explain(body(), .1, { x: 400 }, key); } assert.equal(C.note, '', 'бросок и перегар бьют издалека');
});

test('Пропускает удар за ударом — подсказка про блок с его клавишей; свой удар или блок сбивают счёт', () => {
  const hurt = B => { const stats = { hits: B.landed || 0 }; B.explain(body({ flash: .4, stats }), .1, { x: 60 }, key); B.explain(body({ flash: .1, stats }), .1, { x: 60 }, key); };
  const B = load(); B.restore(null, false, null);
  for (let i = 0; i < 3; i++) hurt(B); swing(B, 60, true); for (let i = 0; i < 3; i++) hurt(B); B.explain(body({ st: 'block' }), .1, { x: 60 }, key); for (let i = 0; i < 3; i++) hurt(B);
  assert.equal(B.note, ''); hurt(B); assert.match(B.note, /«B»/);
});

test('Две вкладки сохраняют разные приёмы и пояснения, не прерывая текущую подсказку', () => {
  const a = load(), b = load(), saved = new Map(), writes = [];
  const store = {
    get: k => saved.get(k),
    set(k, value) { writes.push(k); saved.set(k, [...value]); }
  };
  for (const tab of [a, b]) tab.restore(null, false, null);
  seen(a, 'L');
  a.explain(body({ stam: 0 }), .1);
  a.sync(store);
  seen(b, 'H');
  b.explain(body({ sick: 1 }), .1);
  b.sync(store);
  assert.deepEqual(saved.get('basics'), ['L', 'H']);
  assert.deepEqual(saved.get('told'), ['tired', 'sick']);
  const { note, timer, seen: counters } = a;
  a.sync(store);
  assert.equal(a.note, note);
  assert.equal(a.timer, timer);
  assert.equal(a.seen, counters);
  assert.equal(seen(a, 'H'), false);
  assert.deepEqual([...a.told], ['tired', 'sick']);
  assert.equal(writes.length, 4, 'получение обновления не вызывает повторную запись');
  a.explain(body(), 6);
  assert.equal(a.explain(body({ sick: 1 }), .1), false);
});

test('Пройденная тренировка не возвращает подсказки из старой вкладки и не затирает пояснения', () => {
  const a = load(), saved = { basics: 'ошибка', told: ['?', 'sick', 'sick'] };
  const store = { get: k => saved[k], set: (k, v) => { saved[k] = [...v]; } };
  a.restore(Object.keys(a.STEPS), false, []);
  a.sync(store);
  assert.deepEqual(saved.basics, Object.keys(a.STEPS));
  assert.deepEqual([...a.told], ['sick']);
  saved.basics = ['L'];
  a.sync(store);
  assert.deepEqual(saved.basics, Object.keys(a.STEPS));
});

const online = o => ({ solo: false, phase: 'fight', local: 1, o: { mode: 'online' }, f: [body({ x: 0 }), body({ x: 400 })], ...o });
test('В бою с другом новичок получает те же подсказки, для своего бойца с любой стороны', () => {
  for (const local of [0, 1]) {
    const B = load(); B.restore(null, false, null);
    const g = online({ local });
    assert.equal(B.step(g, { L: true }, .1), true, 'нажатие засчитано');
    assert.ok(!B.left.includes('L'));
    g.f[1 - local].stam = 5; B.step(g, {}, .1);
    assert.equal(B.note, '', 'про чужие силы молчим');
    g.f[local].stam = 5;
    assert.equal(B.step(g, {}, .1), true); assert.match(B.note, /сил/i);
  }
});

test('Гость узнаёт про блок, хотя таймера боли в кадрах сети нет', () => {
  const B = load(); B.restore(null, false, null); const g = online();
  for (let i = 0; i < 4; i++) { g.f[1].flash = .1; B.step(g, {}, .03); g.f[1].flash = 0; B.step(g, {}, .03, k => k); }
  assert.match(B.note, /блок|Держи/i);
});

test('Новый бой начинается без подсказки и счётчиков прошлого, новый раунд их не трогает', () => {
  const B = load(); B.restore(null, false, null); const first = online();
  first.f[1].stam = 5; B.step(first, {}, .1); assert.match(B.note, /сил/i);
  first.phase = 'intro'; B.step(first, {}, .1); assert.match(B.note, /сил/i, 'следующий раунд того же боя');
  B.seen.hurt = 3;
  const next = online({ phase: 'intro' });
  B.step(next, {}, .1);
  assert.equal(B.note, '', 'пропала ещё до гонга'); assert.equal(B.seen.hurt, 0);
});

test('Зрителю, вдвоём за клавиатурой и до гонга подсказок нет', () => {
  for (const o of [{ o: { mode: 'online', watching: true } }, { o: { mode: 'duo' } }, { phase: 'intro' }]) {
    const B = load(); B.restore(null, false, null);
    assert.equal(B.step(online(o), { L: true }, .1), false); assert.ok(B.left.includes('L'));
  }
});

// Настоящий бой: хозяин считает, гость видит только кадры сети.
function guestNotes(gap, keys) {
  const src = ['art', 'world', 'fighter', 'game', 'quality', 'frame-codec', 'net-view', 'online', 'basics'].map(n => fs.readFileSync(path.join(__dirname, '../js', n + '.js'), 'utf8')).join('\n');
  const make = () => vm.runInContext(src + ";Stage.granny = { say: '', t: 0 }; ({ G, NetFrame, Basics })", vm.createContext({ matchMedia: () => ({}), Snd: { play() {} }, performance, console }));
  const host = make(), guest = make(), { G } = host, notes = new Set(); let held = [{}, {}];
  G.start({ mode: 'duo', p1: 0, p2: 0 }); guest.G.start({ mode: 'online', p1: 0, p2: 0, local: 1, remote: () => ({}) });
  guest.Basics.restore(null, false, null); G.phase = 'fight';
  G.f.forEach((f, i) => { f.read = () => held[i]; f.x = (i ? 1 : -1) * gap / 2; f.dir = i ? -1 : 1; });
  for (let i = 0; i < 900; i++) {
    const away = G.f[1].x - G.f[0].x;
    held = keys(i / 60).map((k, side) => k && Math.abs(away) > 135 && gap < 200 ? { [(away > 0) === !!side ? 'l' : 'r']: true } : k || {});
    G.items = []; G.drop = G.jetWait = 9; G.f.forEach(f => { f.hp = f.stam = 100; }); G.step(1 / 60);
    if (i % 2 === 0) guest.NetFrame.apply(guest.G, JSON.parse(JSON.stringify(host.NetFrame.capture(G, []))));
    guest.Basics.step(guest.G, {}, 1 / 60, k => k); if (guest.Basics.note) notes.add(guest.Basics.note);
  }
  return { notes: [...notes].join(' | '), hits: G.f[1].stats.hits };
}
test('Гостю не говорят «подойди ближе», когда он попадает, и говорят, когда бьёт воздух', () => {
  for (const [key, every] of [['L', 8], ['H', 15]]) {
    const r = guestNotes(110, t => [null, { [key]: Math.floor(t * 60 / every) % 4 === 0 }]);
    assert.ok(r.hits > 5, 'попаданий ' + r.hits); assert.equal(r.notes, '');
  }
  const trade = guestNotes(110, t => { const p = t % 2, tap = p % 1 > .5 && p % 1 < .55; return p < 1 ? [{ L: tap }, null] : [null, { L: tap }]; });
  assert.ok(trade.hits > 3); assert.equal(trade.notes, '', 'размен по очереди');
  assert.match(guestNotes(600, t => [null, { L: Math.floor(t * 4) % 4 === 0 }]).notes, /ближе/);
});
