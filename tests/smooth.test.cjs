'use strict';
// Настоящий бой хозяина через модель сети: что видит гость на экране 60 Гц.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const src = ['art','world','fighter','game','quality','frame-codec','net-view','relay-flow','relay','online']
  .map(n => fs.readFileSync(path.join(__dirname, '../js', n + '.js'), 'utf8').replace(/^'use strict';$/m, '')).join('\n');
const DT = 1 / 60;

// lag(i) — задержка пакета в одну сторону, мс; gap — предел узла между снимками
function duel({ lag = () => 60, gap = 0, lose = () => false, speed = 1, seconds = 12, host = () => ({}), guest = () => ({}) }) {
  let now = 0;
  const make = () => vm.runInContext(src + ";Stage.granny = { say: '', t: 0 }; ({ G, NetFrame, Relay, FrameCodec, KEYS })", vm.createContext({
    matchMedia: () => ({}), Snd: { play() {} }, console, crypto: globalThis.crypto, TextEncoder, TextDecoder, setTimeout() {}, clearTimeout() {}, setInterval() {}, clearInterval() {},
    performance: { now: () => now }, Date: { now: () => now } }));
  const A = make(), B = make(), wire = [], keys = [];
  let held = {}, sent = 0, seq = 0, mask = '', tcp = 0, clock = 0;
  A.G.start({ mode: 'online', p1: 0, p2: 0, local: 0, remote: () => ({}) }); B.G.start({ mode: 'online', p1: 0, p2: 0, local: 1, remote: () => ({}) });
  A.G.phase = 'fight'; A.G.f[0].x = -500; A.G.f[1].x = 300;
  A.G.f[0].read = () => ({ ...host(now / 1000, A.G) }); A.G.f[1].read = () => held;
  // Настоящая отправка узла: пропуски и сборка пачек живут в нём
  const channel = new A.Relay.Channel({ nodes: [], post() {} }, 'c', 'b', 'p', {});
  channel.open = channel.v2 = true; channel.node = { ready: true, gap };
  channel.raw = m => { if (lose(sent++)) return; tcp = Math.max(tcp, now + lag(sent)); wire.push([tcp, JSON.stringify(m)]); };
  const end = new B.Relay.Channel({ nodes: [], post() {} }, 'c', 'b', 'p', {}); end.open = true;
  end.on('data', m => B.NetFrame.apply(B.G, m));
  const rows = [];
  for (let i = 0; i < seconds * 60; i++) {
    now = i * 1000 / 60;
    while (keys[0]?.[0] <= now) { const k = keys.shift(); held = k[1]; A.G.inputAck = k[2]; }
    A.G.items = []; A.G.drop = A.G.jetWait = 9; A.G.clock = 80; A.G.f.forEach(f => { f.hp = f.stam = 100; });
    if ((clock += speed) >= 1) { clock--; A.G.step(DT); } // speed < 1: устройство хозяина не успевает за временем
    if (i % 2 === 0) channel.frame({ ...A.NetFrame.capture(A.G, []), seq: i + 1 });
    while (wire[0]?.[0] <= now) end.take(JSON.parse(wire.shift()[1]), null);
    const want = { l: false, r: false, ...guest(now / 1000) }, m = JSON.stringify(want);
    if (B.G.netView && m !== mask) { mask = m; B.G.netView.press(B.G, want, ++seq, now); keys.push([now + lag(sent), want, seq]); }
    const v = B.G.netView?.fighters(B.G, DT, now) || B.G.f;
    rows.push({ t: now / 1000, foe: v[0].x, me: v[1].x, meY: v[1].y, realFoe: A.G.f[0].x, realMe: A.G.f[1].x, pose: v[0].pose.hy });
  }
  return rows;
}
const pace = t => ({ l: Math.floor(t / 1.2) % 2 === 1, r: Math.floor(t / 1.2) % 2 === 0 });
// Доля времени, когда соперник идёт, а картинка стоит, и самый большой скачок за кадр
function view(rows, who, real) {
  const late = rows.slice(240); let still = 0, jump = 0, moving = 0, far = 0;
  for (let i = 1; i < late.length; i++) {
    const d = Math.abs(late[i][who] - late[i-1][who]);
    jump = Math.max(jump, d); moving++; if (d < .4) still++; far = Math.max(far, Math.abs(late[i][who] - late[i][real]));
  }
  return { still: Math.round(100 * still / moving), jump: Math.round(jump * 10) / 10, far: Math.round(far) };
}
const spiky = i => i % 40 === 20 ? 190 : 60 + (i * 7 % 5) * 6; // TCP: один пакет задержался, следующие ждут его

test('Медленный узел: соперник идёт ровно, а не прыгает шесть раз в секунду', () => {
  const r = view(duel({ gap: 170, lag: () => 70, host: pace }), 'foe', 'realFoe');
  assert.ok(r.still <= 8, 'картинка стоит ' + r.still + '% времени'); assert.ok(r.jump < 9, 'скачок ' + r.jump);
});
test('Неровная доставка: редкие задержки пакетов не дают скачков', () => {
  const r = view(duel({ lag: spiky, host: pace }), 'foe', 'realFoe');
  assert.ok(r.still <= 9, 'картинка стоит ' + r.still + '% времени'); assert.ok(r.jump < 9, 'скачок ' + r.jump);
});
test('Ровная быстрая связь: запас не прибавляет заметной задержки', () => {
  const r = view(duel({ lag: () => 20, host: pace }), 'foe', 'realFoe');
  assert.ok(r.far <= 32, 'отстаём на ' + r.far + ' пикселей'); assert.ok(r.jump < 7);
});
for (const [name, net] of [['через быстрый узел', { lag: () => 70 }], ['через медленный узел', { lag: () => 80, gap: 170 }]])
  test('Свой боец ' + name + ' идёт сразу и без рывков', () => {
    const rows = duel({ ...net, guest: pace }), r = view(rows, 'me', 'realMe');
    assert.ok(r.still <= 10, 'стоит ' + r.still + '% времени'); assert.ok(r.jump < 9, 'скачок ' + r.jump);
    const turn = rows.findIndex(x => x.t >= 6), x0 = rows[turn].me; // в 6 с он разворачивается
    assert.ok(rows.slice(turn, turn + 9).some(x => x.me - x0 < -3 || x.me - x0 > 3), 'отклик дольше 150 мс');
    assert.ok(Math.abs(rows.at(-1).me - rows.at(-1).realMe) < 110);
  });
test('Провал связи на полсекунды: гость держит кнопку, и боец продолжает идти сам', () => {
  const rows = duel({ lag: i => i === 180 ? 560 : 60, guest: t => t < 5.8 ? {} : { l: true }, seconds: 7.4 });
  const at = t => rows.find(x => x.t >= t), step = at(7.1).me - at(6.95).me; // провал кончился в 6,56 с
  assert.ok(step < -30, 'после провала шаг ' + step);
  assert.ok(Math.abs(at(7.1).me - at(7.1).realMe) < 45, 'расхождение ' + (at(7.1).me - at(7.1).realMe));
});
test('Снимки с самого начала реже обычного: сглаживание всё равно включается', () => {
  const r = view(duel({ gap: 235, host: pace }), 'foe', 'realFoe');
  assert.ok(r.still <= 8, 'стоит ' + r.still + '%'); assert.ok(r.jump < 9, 'скачок ' + r.jump);
});
test('Медленный узел теряет каждый четвёртый снимок: пропадает только он, а не все до полного', () => {
  const r = view(duel({ gap: 170, lose: i => i % 4 === 1, host: pace }), 'foe', 'realFoe');
  assert.ok(r.still <= 12, 'стоит ' + r.still + '%');
});
for (const speed of [.9, .8, .7])
  test(`Устройство хозяина ведёт бой на ${speed * 100}% скорости: у гостя соперник не замирает`, () => {
    const rows = duel({ lag: () => 20, speed, host: pace, seconds: 14 }), r = view(rows, 'foe', 'realFoe');
    assert.ok(r.still <= 8, 'стоит ' + r.still + '%'); assert.ok(r.jump < 9, 'скачок ' + r.jump); assert.ok(r.far < 45, 'отстаём на ' + r.far);
  });
test('Испорченное движение в снимке не уносит бойцов за край и не ломает часы', () => {
  const { G, NetView, FrameCodec, NetFrame } = vm.runInContext(src + ";Stage.granny = { say: '', t: 0 }; ({ G, NetView, FrameCodec, NetFrame })", vm.createContext({ matchMedia: () => ({}), Snd: { play() {} }, console, performance, TextEncoder, TextDecoder }));
  G.start({ mode: 'online', p1: 0, p2: 0, local: 1, remote: () => ({}) }); G.phase = 'fight';
  const row = (time, x) => { const m = FrameCodec.motion(NetFrame.capture(G, [])); m[0] = time; m[1] = x; return m; }, v = new NetView();
  G.time = 1; v.receive(G, 0, 1000); G.time = 1.2; v.receive(G, 0, 1200, [row(1.1, 1e9), row(50, 0), 'мусор', null, [1.15]]);
  assert.equal(v.moments.at(-1).time, 1.2); assert.ok(v.moments.every(m => m.f.every(f => Math.abs(f.x) <= 800)));
});
module.exports = { duel, view, pace, spiky };
