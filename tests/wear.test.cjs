// Где видна вторая одежда: бой, выбор бойца, лица, стрелки на «Доске почёта». Правила взяты из ui.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const ui = fs.readFileSync(path.join(__dirname, '../js/ui.js'), 'utf8');
const cut = re => { const m = ui.match(re); assert.ok(m, String(re)); return m[0]; };
const run = (src, out, app) => vm.runInNewContext(`${src}\n;(${out})`, app);

test('Вторая одежда надета в боях с ботом и обычная в сети, вдвоём и в разминке', () => {
  const src = cut(/  const begin = o => \{[\s\S]*?\n  \};/), idle = { newFight() {}, clear() {}, init() {} };
  const wear = (o, on = true) => {
    let got; const begin = run(src, 'begin', { mode: '', last: null, diff: 1, Pads: idle, Keys: idle, Snd: idle, show() {}, soloScore: () => () => {}, honor: { wears: i => on && i === 3 }, G: { start(x) { got = x; } } });
    begin({ p1: 3, p2: 1, ...o }); return !!got.wear;
  };
  for (const mode of ['solo', 'cup', 'night', 'tare']) { assert.equal(wear({ mode }), true, mode); assert.equal(wear({ mode }, false), false, mode + ', снята'); assert.equal(wear({ mode, p1: 1, p2: 3 }), false, mode + ', у соперника'); }
  for (const o of [{ mode: 'online' }, { mode: 'duo' }, { mode: 'train' }, { mode: 'league' }, { mode: 'solo', warm: true }]) assert.equal(wear(o), false, JSON.stringify(o));
});

test('На экране выбора двойник одет не так, как свой боец, в одежде и без неё', () => {
  const src = cut(/  const second = .*/);
  for (const mode of ['solo', 'online', 'duo']) for (const on of [true, false]) {
    const look = picks => run(src, 'second(3)', { mode, picks, honor: { wears: i => on && i === 3 } });
    assert.equal(look([]), on && mode === 'solo', mode + ', свой'); assert.equal(look([3]), !look([]), mode + ', двойник'); assert.equal(look([1]), false, mode + ', обычный соперник');
  }
});

test('Лица в сетке и «Ночи» совпадают с одеждой в бою, чемпион выходит в своей', () => {
  const src = cut(/  const swapped = .*/), at = (n, me, on) => run(src, `faceOf(${n}, ${me})`, { CHARS: Array(8), face: i => i, honor: { wears: i => on && i === 3 } });
  assert.deepEqual([at(3, 3, true), at(11, 3, true), at(1, 3, true), at(9, 3, true), at(16, 3, true)], [11, 3, 1, 9, 16]);
  assert.deepEqual([at(3, 3, false), at(11, 3, false), at(3, 1, true)], [3, 11, 3]);
  cut(/drawFighter\(c, redress\(who\(cup\.me\), honor\.wears\(cup\.me\)\), p, o\)/);
});

test('На «Доске почёта» вверх и вниз прокручивают, влево и вправо ходят по бойцам; справка прокручивается всегда', () => {
  const src = cut(/      if \(dir && \(cur === 'help'.*/);
  const scrolled = (cur, code, dir) => { const s = { scrollTop: 0 }; run(`const key = () => { ${src} };key()`, '0', { cur, dir, e: { code, preventDefault() {} }, $: () => s }); return s.scrollTop; };
  for (const [code, dir, honor] of [['ArrowDown', 1, 140], ['KeyW', -1, -140], ['ArrowRight', 1, 0], ['ArrowLeft', -1, 0], ['KeyA', -1, 0], ['KeyD', 1, 0]]) {
    assert.equal(scrolled('honor', code, dir), honor, code); assert.equal(scrolled('help', code, dir), 140 * dir, code);
  }
  assert.equal(scrolled('menu', 'ArrowDown', 1), 0);
});

test('Весь двор побит разными бойцами: игрок узнаёт, сколько соседей осталось до второй одежды', () => {
  const src = cut(/  const walkOn = step => \{[\s\S]*?\n  \};/), tip = (rest, next = null) => {
    const box = {}, app = { CHARS: [{ id: 'a', name: 'Толик' }, { id: 'b', name: 'Зина' }], Walk: { climb: () => 1 }, last: { p1: 1, diff: 1 }, onward: null, honor: { rest: i => i === 1 ? rest : '?' }, $: id => box[id] ??= {} };
    run(src, 'walkOn', app)({ next, done: 7, of: 7 }); return box['o-tip'].textContent;
  };
  assert.equal(tip('2 соседей'), 'Весь двор побит. Пора за титулом! Для второй одежды победи ещё 2 соседей.');
  assert.equal(tip(''), 'Весь двор побит. Пора за титулом!'); assert.doesNotMatch(tip('2 соседей', 'a'), /одежды/, 'посреди обхода не отвлекаем');
});

test('Новый турнир предупреждает, что сотрёт начатый, «Назад» возвращает к сетке', () => {
  const src = cut(/  const risk = .*/), stage = cut(/  const STAGE = .*/), risk = (cup, mode = 'cup') => run(src + stage, 'risk()', { mode, cup });
  const live = { stage: 2, out: false, champ: null };
  assert.equal(risk(live), 'Начатый турнир сотрётся (полуфинал)');
  for (const cup of [null, { ...live, stage: 0 }, { ...live, out: true }, { ...live, champ: 3 }]) assert.equal(risk(cup), '');
  assert.equal(risk(live, 'solo'), '');
  const open = (m, cup) => {
    const box = { risk: { hidden: true } }, idle = () => {}; run(src + stage + cut(/  const remark = .*/) + cut(/  const openSelect = .*/), `openSelect('${m}')`, { mode: '', picks: [], cup, Pads: { regroup: idle }, hintPick: idle, show: idle, document: { querySelectorAll: () => [] }, $: id => box[id] ??= { style: {} } });
    assert.equal(typeof box.risk.hidden, 'boolean'); return box.risk.hidden ? '' : box.risk.textContent;
  };
  assert.match(open('cup', live), /полуфинал/); assert.equal(open('solo', live), ''); assert.equal(open('cup', null), '');
  cut(/\$\('cards'\)\.innerHTML = '<p id="risk" role="status" hidden><\/p>' \+ CHARS/);
  assert.match(fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8'), /<div id="cards" role="group" aria-labelledby="sel-t" aria-describedby="risk">/, 'предупреждение слышно вместе с первым бойцом');
  cut(/else if \(cur === 'select'\) back\(\);/); cut(/\$\('b-back'\)\.onclick = go\(back\);/);
  const back = (mode, cup) => { const went = []; run(cut(/  const back = [\s\S]*?\n  \};/), 'back()', { mode, cup, picks: [], online: {}, league: {}, night: {}, cupGo: () => went.push('сетка'), show: id => went.push(id) }); return went.join(); };
  assert.equal(back('cup', live), 'сетка'); assert.equal(back('cup', null), 'menu'); assert.equal(back('solo', live), 'menu');
});

test('Сетка открывается свежей: турнир, удалённый или изменённый в другом окне, не возвращается', () => {
  const go = (cup, saved, changed) => {
    const went = [], app = { cup, savedCup: { changed: () => changed, load: () => saved }, openCup() { went.push(app.cup); }, openSelect: m => went.push('выбор ' + m) };
    run(cut(/  const cupGo = [\s\S]*?\n  \};/), 'cupGo()', app); return went;
  };
  assert.deepEqual(go('старый', null, true), ['выбор cup']); assert.deepEqual(go('старый', 'новый', true), ['новый']); assert.deepEqual(go('старый', 'новый', false), ['старый']);
});

test('На выборе соперника отмечены побитые этим бойцом, пока вторая одежда закрыта', () => {
  const see = (foes, rest, busy = []) => {
    const tags = [], box = { risk: { hidden: true } }, app = { CHARS: [{}, { fem: true }, {}], honor: { foes: () => foes, rest: () => rest }, tag: (i, text) => tags.push(i + text), $: id => box[id] ??= { querySelector: () => busy.includes(id) } };
    run(cut(/  const remark = .*/) + '\n' + cut(/  const score = [\s\S]*?\n  \};/), 'score(0)', app); return [tags.join(), box.risk.hidden ? '' : box.risk.textContent];
  };
  assert.deepEqual(see([1, 2], '5 соседей'), ['1Побита,2Побит', 'Для второй одежды победи ещё 5 соседей']);
  assert.deepEqual(see([1, 2], '5 соседей', ['c2'])[0], '1Побита', 'совет новичку не закрываем');
  assert.deepEqual(see([], '7 соседей'), ['', '']); assert.deepEqual(see([1, 2], ''), ['', ''], 'одежда уже открыта');
  cut(/if \(mode === 'solo'\) score\(i\); return;/);
});

test('Пауза говорит, что сохранится при выходе, и не обещает лишнего', () => {
  const note = (o, winner = null, temporary = 0) => run(cut(/  const stays = [\s\S]*?\n  \};/), 'stays()', { G: { o, winner }, store: { temporary: { size: temporary } } });
  assert.equal(note({ mode: 'cup' }), 'Турнир сохранится, этот бой начнётся заново'); assert.equal(note({ mode: 'night', goal: 1 }), 'Ночь сохранится, этот бой начнётся заново');
  assert.equal(note({ mode: 'tare' }), 'Ночь сохранится, сдача тары начнётся заново'); assert.match(note({ mode: 'cup' }, { wins: 1 }), /заново/, 'выигран только раунд');
  for (const args of [[{ mode: 'solo' }], [{ mode: 'duo' }], [{ mode: 'train' }], [{ mode: 'cup' }, { wins: 2 }], [{ mode: 'night', goal: 1 }, { wins: 1 }], [{ mode: 'cup' }, null, 1]]) assert.equal(note(...args), '', JSON.stringify(args));
  const quit = { small: null, querySelector() { return this.small && { remove: () => { this.small = null; } }; }, append(s) { this.small = s; } }, app = { online: {}, league: {}, cur: null, G: { o: { mode: 'cup' } }, stays: () => app.text, text: 'Турнир', show() {}, $: () => quit, document: { createElement: () => ({}) } };
  const pause = run(cut(/  const resume = .*/), 'pause', app); pause(); assert.equal(quit.small.textContent, 'Турнир'); app.text = ''; pause(); assert.equal(quit.small, null, 'в обычном бою подписи нет');
});
