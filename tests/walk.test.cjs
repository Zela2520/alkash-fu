const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const load = () => vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/walk.js'), 'utf8') + ';Walk', vm.createContext({}));
const IDS = ['a', 'b', 'c', 'd'];

test('После победы следующий — ближайший непобитый, по кругу и не ты сам', () => {
  const W = load();
  let r = W.win([], 'a', 'b', IDS); assert.equal(r.next, 'c'); assert.deepEqual([r.done, r.of], [1, 3]);
  r = W.win(r.beaten, 'a', 'd', IDS); assert.equal(r.next, 'c', 'после последнего — с начала списка, мимо себя и побитых');
  r = W.win(r.beaten, 'a', 'd', IDS); assert.equal(r.done, 2, 'второй раз не засчитан');
});

test('Все побиты: следующего нет, обход начинается заново', () => {
  const W = load(), r = W.win(['b', 'c'], 'a', 'd', IDS);
  assert.equal(r.next, null); assert.equal(r.done, 3); assert.equal(r.beaten.length, 0);
});

test('Сменил бойца или бьёшь двойника: счёт честный, испорченное не ломает', () => {
  const W = load();
  const r = W.win(['b', 'a'], 'b', 'c', IDS); assert.deepEqual([r.done, r.of, r.next], [2, 3, 'd'], 'себя не считаем');
  const t = W.win([], 'a', 'a', IDS); assert.deepEqual([t.done, t.next], [0, 'b'], 'двойник не в счёт');
  for (const bad of [null, 5, 'x', {}, ['?', 7]]) assert.equal(W.win(bad, 'a', 'b', IDS).done, 1);
});

test('Лестница: соперники крепчают понемногу, но не доходят до следующей сложности', () => {
  const W = load(), steps = [0, 1, 2, 3, 4, 5, 6].map(n => W.climb(0, n, 7));
  assert.equal(steps[0], 0, 'первый бой без надбавки'); assert.equal(steps[6], W.TOP);
  steps.reduce((a, b) => { assert.ok(b > a && b - a <= .15, `${a} → ${b}`); return b; });
  assert.ok(W.TOP < 1); assert.equal(W.climb(2, 6, 7), 2, 'выше «Чемпиона» некуда'); assert.equal(W.climb(1, 6, 7), 1 + W.TOP);
  assert.ok(W.ease(.5, 0) < .5, 'проиграл — реванш чуть легче'); assert.equal(W.ease(.1, 0), 0); assert.equal(W.ease(1.1, 1), 1, 'но не ниже выбранной сложности');
});

test('Меню помнит обход: кто дальше и сколько побито, без побед и с испорченной записью молчит', () => {
  const W = load(), r = W.win([], 'b', 'c', IDS);
  assert.deepEqual({ ...W.state(r.beaten, 'b', IDS, 'c') }, { done: 1, of: 3, next: 'd' });
  assert.equal(W.state(r.beaten, 'b', IDS).next, 'a', 'без последнего соперника — первый непобитый');
  for (const [saved, me] of [[null, 'a'], [[], 'a'], [['b'], null], [['b'], 'нет такого'], ['x', 'a'], [['a'], 'a']]) assert.equal(W.state(saved, me, IDS), null);
});

function solo() {
  const values = {}, awards = [], walked = [];
  const read = name => fs.readFileSync(path.join(__dirname, '../js', name + '.js'), 'utf8');
  const code = ['art','world','fighter','game','walk','rematch'].map(read).join('\n');
  const { G, CHARS, soloScore } = new Function('matchMedia', 'Snd', 'localStorage',
    code + '\nreturn { G, CHARS, soloScore };\n' + read('ui'))(() => ({}), { play() {} }, {
    getItem: key => values[key], setItem: (key,v) => { values[key] = v; }
  });
  const start = () => {
    const onDecided = soloScore(G, { fight: (won, extra) => { awards.push(won); walked.push(!!extra?.walked); } });
    G.start({ mode:'solo', p1:0, p2:1, diff:1, onDecided });
    G.onEnd = w => onDecided(w === G.f[0]);
  };
  return { G, CHARS, awards, walked, start, read: key => JSON.parse(values['alkashfu.' + key] ?? 'null'), write: (key, v) => { values['alkashfu.' + key] = JSON.stringify(v); },
    end(side) { G.phase = 'fight'; G.end(G.f[side]); } };
}

test('Прогресс против бота записан до повтора, следующая победа в новом матче тоже учитывается', () => {
  const { start, end, read, awards, G, CHARS } = solo();
  start(); end(0);
  assert.equal(read('streak'), null);
  assert.equal(read('beaten'), null);
  end(0);
  assert.equal(G.phase, 'ko');
  assert.deepEqual(read('streak'), { level:1, run:1 });
  assert.deepEqual(read('beaten'), [CHARS[1].id]);
  assert.deepEqual(read('walk'), { me:CHARS[0].id, foe:CHARS[1].id });
  G.finish();
  assert.equal(G.o.onDecided(true).step.next, CHARS[2].id);
  assert.deepEqual(awards, [true]);
  start(); end(0); end(0); G.finish();
  assert.equal(read('streak').run, 2);
  assert.deepEqual(awards, [true,true]);
});

test('При поражении не теряется серия и не добавляется пройденный соперник', () => {
  const { start, end, read, awards, G } = solo();
  for (let i=0; i<2; i++) { start(); end(1); end(1); G.finish(); }
  assert.equal(read('streak').run, -2);
  assert.equal(read('beaten'), null);
  assert.equal(G.o.onDecided(false).level, 0);
  assert.deepEqual(awards, [false,false]);
});

test('Последний побитый сосед засчитывает бойцу обход двора, остальные победы и поражение нет', () => {
  const s = solo(), ids = s.CHARS.map(c => c.id);
  s.start(); s.end(0); s.end(0); assert.deepEqual(s.walked, [false]);
  const last = solo(); last.write('beaten', ids.slice(2)); last.start(); last.end(1); last.end(1); assert.deepEqual(last.walked, [false], 'проиграл последнему');
  const done = solo(); done.write('beaten', ids.slice(2)); done.start(); done.end(0); done.end(0); assert.deepEqual(done.walked, [true]);
});
