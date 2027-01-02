const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { webcrypto } = require('node:crypto');

const code = ['art','world','fighter','game','peer-start','quality','frame-codec','net-view','online','share','match'].map(name =>
  fs.readFileSync(path.join(__dirname, '../js', name + '.js'), 'utf8')).join('\n');
function game(extra = {}) {
  const context = vm.createContext({
    crypto: webcrypto, performance, matchMedia: () => ({}), Snd: { play() {}, init() {} }, console, ...extra
  });
  return vm.runInContext(code + `
    Stage.granny = { say: '', t: 0 };
    ({ G, store, Keys, FrameCodec, NetView, NetFrame, frameChannel, PeerRoom, onlineMatch, LinkQuality, openLink, sendSnapshot, safeFoe })
  `, context);
}
const DT = 1 / 60;
function duel(mirror = 1) {
  const { G, Keys } = game();
  G.start({mode:'duo', p1:0, p2:0});
  G.phase = 'fight';
  G.f.forEach((f,i) => { f.dir = i ? -mirror : mirror; f.x = -61 * f.dir; });
  Keys.add('KeyJ');
  return { G, Keys };
}
test('Одновременные удары проходят у обоих в любом порядке на арене', () => {
  for (const sign of [-1,1]) {
    const { G, Keys } = duel(sign);
    Keys.add('BracketLeft');
    for (let i = 0; i < 16; i++) G.step(DT);
    assert.equal(G.f[0].stats.hits, 1);
    assert.equal(G.f[1].stats.hits, 1);
    assert.equal(G.f[0].hp, G.f[1].hp);
  }
});
test('Двойной нокаут даёт ничью', () => {
  const { G, Keys } = duel();
  Keys.add('BracketLeft');
  G.f.forEach(f => f.hp = 1);
  for (let i = 0; i < 16; i++) G.step(DT);
  assert.equal(G.phase, 'ko');
  assert.equal(G.winner, null);
  assert.equal(G.f[0].wins + G.f[1].wins, 0);
});
test('Засчитывается удар на последнем шаге, после гонга урон закрыт', () => {
  const { G, Keys } = duel();
  G.f[0].hp = 109;
  for (let i = 0; i < 5; i++) G.step(DT);
  assert.equal(G.f[1].hp, 110);
  G.clock = .001;
  G.step(DT);
  assert.equal(G.winner, G.f[0]);
  assert.ok(G.f[1].hp < 109);
  Keys.add('BracketLeft');
  for (let i = 0; i < 100; i++) G.step(DT);
  assert.equal(G.f[0].hp, 109);
});
test('Код комнаты принимается из ссылки, без учёта регистра и пробелов', () => {
  const { PeerRoom } = game();
  assert.equal(PeerRoom.code('https://example.org/alkash-fu/#room=abcde 23456'), 'ABCDE23456');
  assert.equal(PeerRoom.code('1'), '');
  for (let i = 0; i < 10; i++) {
    const code = PeerRoom.random(10);
    assert.equal(PeerRoom.code(code), code);
  }
});
test('Сетевой кадр не содержит циклических ссылок или функций', () => {
  const { G, NetFrame } = game();
  G.start({mode:'online', p1:5, p2:7, remote:()=>({})});
  G.toss(G.f[0]);
  G.f[1].line = {x: 25, y: -4, d: G.f[0]};
  G.f[0].stats.drunk = 2;
  G.gas(G.f[1]);
  G.spit(G.f[1], 40, { owner:G.f[1] });
  const packet = JSON.stringify(NetFrame.capture(G, []));
  assert.ok(Buffer.byteLength(packet) < 16000);
  const guest = game().G;
  guest.start({mode:'online', p1:5, p2:7, local:1});
  NetFrame.apply(guest, JSON.parse(packet));
  assert.equal(guest.f[1].line.d, guest.f[0]);
  assert.equal(guest.f[0].stats.drunk, 2);
  assert.equal(guest.items.at(-1).owner, true);
  assert.equal(guest.puke.length, 1);
  assert.equal(guest.local, 1);
});

// Два изолированных экземпляра игры и канал с сериализацией, без публичного сервиса.
function duelNetwork() {
  const pending = [], peers = new Map(), timers = [];
  // Обе вкладки живут по игровым часам, независимо от нагрузки на процесс тестов.
  let channel, previousFrame, now = 0;
  const clock = { now: () => now };
  const flush = () => { while (pending.length) pending.shift()(); };
  class Peer extends EventEmitter {
    constructor(id) {
      super(); this.open = true; peers.set(id, this);
      pending.push(() => this.emit('open'));
    }
    destroy() { this.open = false; this.destroyed = true; }
    connect(id, {metadata}) {
      if (!peers.has(id)) {
        pending.push(() => this.emit('error', {type:'peer-unavailable'}));
        return;
      }
      const a = new EventEmitter(), b = new EventEmitter();
      channel = a;
      for (const [from,to] of [[a,b],[b,a]]) {
        from.serialization = 'json'; from.open = true; from.metadata = metadata;
        from.send = msg => {
          const wire = JSON.stringify(msg);
          if (msg.t === 'frame') previousFrame = wire;
          assert.ok(Buffer.byteLength(wire) < 16000);
          pending.push(() => to.emit('data', JSON.parse(wire)));
        };
        from.close = () => {
          if (!from.open) return;
          from.open = to.open = false;
          from.emit('close'); to.emit('close');
        };
      }
      pending.push(() => { peers.get(id).emit('connection', b); b.emit('open'); a.emit('open'); });
      return a;
    }
  }
  function browser(hash) {
    const elements = {}, warnings = new Set(), watchers = [];
    function guarded() {
      const e = { defaultPrevented:false, preventDefault() { this.defaultPrevented = true; } };
      for (const fn of warnings) fn(e);
      return e.defaultPrevented;
    }
    let focus;
    const getElementById = id => elements[id] ||= { focus() { focus = id; }, getContext: () => ({ fillRect() {} }) };
    const dialog = getElementById('lg-dialog');
    dialog.showModal = () => { dialog.open = true; };
    dialog.close = () => { dialog.open = false; };
    const page = { hidden:false, getElementById, documentElement:{ dataset:{ build:'1a2b3c4d5e6f' } },
      addEventListener(type, fn) { if (type === 'visibilitychange') watchers.push(fn); }, removeEventListener() {} };
    const hide = value => { page.hidden = value; watchers.forEach(fn => fn()); flush(); };
    const { G, Keys, onlineMatch } = game({
      document: page, Touch:{ reset() {} },
      addEventListener(type, fn) { if (type === 'beforeunload') warnings.add(fn); },
      removeEventListener(type, fn) { if (type === 'beforeunload') warnings.delete(fn); },
      history:{ replaceState() {} }, setTimeout(fn) { pending.push(fn); },
      location: { protocol:'https:', href:'https://example.org/game/?build=old&ref=ad', hash }, Peer, URL, performance: clock, Date: clock,
      setInterval(fn) { timers.push(fn); }, clearInterval() {},
      qrcode: () => ({ addData() {}, make() {}, getModuleCount: () => 0 })
    });
    let screen = 'menu';
    G.start({mode:'demo',p1:0,p2:1});
    const show = id => { screen = id; }, scores = [];
    const match = onlineMatch({
      show, screen: () => screen, select: () => show('select'), demo: () => G.start({mode:'demo',p1:0,p2:1}),
      begin(o) { show(null); G.start(o); }, results: (w, score) => { scores.push(score && [...score]); show('over'); }
    });
    if (hash) match.joinLink(); else elements.create.onclick();
    flush();
    return { G, Keys, match, elements, guarded, hide, scores, show, screen: () => screen, focus: () => focus };
  }
  return { browser, flush, timers, advance(ms) { now += ms; }, get hostPeer() { return peers.values().next().value; }, get channel() { return channel; }, get frame() { return previousFrame; } };
}

for (const side of [0, 1]) test('Смена бойца удерживает старт до выбора или отмены, сторона ' + side, () => {
  for (const cancel of [false, true]) {
    const { browser, flush } = duelNetwork();
    const host = browser('');
    const guest = browser(new URL(host.elements['room-url'].value).hash);
    const editor = side ? guest : host, other = side ? host : guest;
    editor.match.pick(0); flush();
    editor.elements['room-action'].onclick(); flush();
    other.match.pick(2); flush();
    assert.equal(editor.screen(), 'select');
    assert.equal(other.screen(), 'room');
    assert.equal(other.elements['choice' + side].textContent, 'Выбирает бойца…');
    if (cancel) editor.match.back();
    else editor.match.pick(1);
    flush();
    for (const client of [host, guest]) {
      assert.equal(client.match.fighting, true);
      assert.equal(client.G.o[side ? 'p2' : 'p1'], cancel ? 0 : 1);
    }
  }
});

test('Хозяин меняет бойца до подключения гостя и не теряет приглашение', () => {
  const { browser, flush } = duelNetwork();
  const host = browser('');
  const link = host.elements['room-url'].value;
  host.match.pick(0); host.elements['room-action'].onclick();
  const guest = browser(new URL(link).hash);
  guest.match.pick(1); flush();
  assert.equal(host.screen(), 'select');
  host.match.back(); flush();
  assert.equal(guest.G.o.p1, 0);
  assert.equal(guest.match.fighting, true);
});

test('Пока друга нет, хозяин разминается с ботом, а вход друга возвращает в комнату с тем же бойцом', () => {
  for (const moment of ['бой', 'пауза', 'итог', 'справка']) {
    const { browser, flush } = duelNetwork();
    const host = browser(''), link = host.elements['room-url'].value;
    assert.equal(host.elements['warm-up'].hidden, true, 'сначала боец');
    host.match.pick(3);
    assert.equal(host.elements['warm-up'].hidden, false);
    host.elements['warm-up'].onclick();
    assert.equal(host.match.warm, true);
    assert.equal(host.match.active, false, 'пауза и Esc работают как в обычном бою');
    assert.deepEqual([host.G.o.mode, host.G.o.p1, host.G.o.warm, host.screen()], ['solo', 3, true, null]);
    assert.notEqual(host.G.o.p2, 3);
    assert.equal(host.guarded(), false);
    if (moment === 'пауза') { host.G.paused = true; host.show('pause'); }
    if (moment === 'справка') { host.G.paused = true; host.show('help'); }
    if (moment === 'итог') { host.G.phase = 'over'; host.show('over'); }
    const guest = browser(new URL(link).hash); flush();
    assert.deepEqual([host.match.warm, host.match.active, host.screen(), host.G.o.mode, host.G.paused], [false, true, 'room', 'demo', false], moment);
    assert.match(host.elements['room-msg'].textContent, /^Друг пришёл!/);
    assert.equal(host.elements['warm-up'].hidden, true);
    host.elements.leave.onclick(); host.match.escape();
    assert.equal(host.match.active, true, 'зажатая в бою клавиша не закрывает комнату');
    guest.match.pick(1); flush();
    assert.deepEqual([host.match.fighting, guest.match.fighting, guest.G.o.p1, guest.G.o.p2], [true, true, 3, 1]);
  }
});

test('Разминку можно закончить самому: комната и выбор на месте, из неё доступна смена бойца', () => {
  const net = duelNetwork(), { browser, flush } = net;
  const host = browser(''), link = host.elements['room-url'].value;
  host.match.pick(3);
  host.elements['warm-up'].onclick(); host.match.cool();
  assert.deepEqual([host.match.warm, host.screen(), host.elements.invite.hidden, host.elements['warm-up'].hidden], [false, 'room', false, false]);
  host.elements.leave.onclick(); host.elements['room-action'].onclick(); host.elements['warm-up'].onclick();
  assert.deepEqual([host.match.active, host.screen(), host.match.warm], [true, 'room', false], 'второй щелчок по «В комнату» ничего не нажимает');
  net.advance(800);
  host.elements['warm-up'].onclick(); host.match.repick();
  assert.deepEqual([host.match.warm, host.screen()], [false, 'select']);
  host.match.pick(5);
  host.elements['warm-up'].onclick();
  assert.equal(host.G.o.p1, 5);
  const guest = browser(new URL(link).hash); guest.match.pick(1); flush();
  assert.equal(guest.G.o.p1, 5);
  guest.match.leave(); flush();
  assert.equal(host.elements['warm-up'].hidden, false, 'друг ушёл, снова можно размяться');
});

test('Обрыв регистрации не прерывает разминку, но в комнате о нём сказано до восстановления', () => {
  const net = duelNetwork(), host = net.browser('');
  host.match.pick(3); host.elements['warm-up'].onclick();
  net.hostPeer.emit('disconnected');
  assert.deepEqual([host.match.warm, host.screen()], [true, null]);
  host.match.cool();
  assert.equal(host.elements['room-title'].textContent, 'Восстанавливаем связь');
  assert.equal(host.elements.invite.hidden, true);
  net.hostPeer.emit('open'); net.flush();
  assert.equal(host.elements.invite.hidden, false, 'регистрация вернулась');
  net.advance(800); host.elements['warm-up'].onclick();
  net.hostPeer.emit('disconnected'); net.hostPeer.emit('open'); net.flush();
  host.match.cool();
  assert.equal(host.elements.invite.hidden, false, 'восстановилась ещё во время разминки');
});

test('Друг ушёл, не ответив на реванш: в разминке кнопка «Реванш» снова работает', () => {
  for (const asks of ['host', 'guest']) {
    const { browser, flush } = duelNetwork();
    const host = browser(''), guest = browser(new URL(host.elements['room-url'].value).hash), sides = { host, guest };
    host.match.pick(3); guest.match.pick(1); flush();
    host.G.winner = host.G.f[0]; host.G.phase = 'over'; host.match.step(1 / 60); flush();
    assert.equal(host.screen(), 'over');
    sides[asks].match.again(); flush();
    assert.equal(host.elements['b-again'].textContent, asks === 'host' ? 'Ждём соперника…' : 'Принять реванш');
    guest.match.leave(); flush();
    host.match.pick(3); host.elements['warm-up'].onclick();
    assert.equal(host.match.warm, true);
    assert.deepEqual([host.elements['b-again'].disabled, host.elements['b-again'].textContent], [false, 'Реванш'], asks);
  }
});

test('Регистрация оборвалась на выборе бойца: комната не зовёт друга, пока связь не вернётся', () => {
  for (const choose of [host => host.match.pick(5), host => host.match.back()]) {
    const net = duelNetwork(), host = net.browser('');
    host.match.pick(3); host.elements['room-action'].onclick();
    net.hostPeer.emit('disconnected');
    assert.deepEqual([host.screen(), host.elements['sel-t'].textContent], ['select', 'Восстанавливаем связь…']);
    choose(host);
    assert.equal(host.elements['room-title'].textContent, 'Восстанавливаем связь');
    assert.equal(host.elements.invite.hidden, true);
    assert.equal(host.elements['warm-up'].hidden, true);
    net.hostPeer.emit('open'); net.flush();
    assert.equal(host.elements.invite.hidden, false);
    assert.equal(host.elements['warm-up'].hidden, false, 'выбор сохранён');
  }
  const net = duelNetwork(), host = net.browser('');
  host.elements['room-action'].onclick();
  net.hostPeer.emit('disconnected'); net.hostPeer.emit('open'); net.flush();
  assert.deepEqual([host.screen(), host.elements['sel-t'].textContent], ['select', 'Выбери бойца'], 'связь вернулась раньше выбора');
});

test('Друг ушёл, пока у хозяина нет связи с сервером: комната не показывает мёртвую ссылку', () => {
  const net = duelNetwork(), { browser, flush } = net;
  const host = browser(''), guest = browser(new URL(host.elements['room-url'].value).hash);
  host.match.pick(3); guest.match.pick(1); flush();
  net.hostPeer.disconnected = true; net.hostPeer.emit('disconnected');
  assert.equal(host.match.fighting, true, 'бой идёт по живому каналу');
  guest.match.leave(); flush();
  net.advance(500); net.timers[0]();
  assert.deepEqual([host.elements['room-title'].textContent, host.elements.invite.hidden], ['Восстанавливаем связь', true]);
  net.hostPeer.disconnected = false; net.hostPeer.emit('open'); flush();
  assert.deepEqual([host.elements.invite.hidden, host.elements['warm-up'].hidden], [false, false]);
});

test('Оглушённый в прыжке не встаёт в стойку, пока не приземлится', () => {
  const { G } = game();
  G.start({ mode: 'duo', p1: 0, p2: 1 }); G.phase = 'fight';
  const f = G.f[1];
  f.set('stun'); f.stun = .1; f.y = -150; f.vy = 0;
  const seen = [];
  for (let i = 0; i < 90; i++) { G.step(DT); seen.push([f.st, f.y < 0]); }
  assert.deepEqual(seen.filter(([st, air]) => air && st === 'idle'), []);
  assert.equal(f.st, 'idle');
});

test('Перезагрузка дуэли требует подтверждения у обоих только во время боя', () => {
  const net = duelNetwork(), { browser, flush } = net;
  const host = browser('');
  assert.equal(host.guarded(), false);
  const guest = browser(new URL(host.elements['room-url'].value).hash);
  const check = expected => {
    assert.equal(host.guarded(), expected, 'хозяин');
    assert.equal(guest.guarded(), expected, 'гость');
  };
  check(false);
  host.match.pick(0); guest.match.pick(1); flush();
  check(true);
  guest.match.pause(true); flush();
  check(true);
  net.channel.close();
  check(true);
  net.timers.forEach(fn => fn()); flush();
  guest.match.pause(false); flush();
  check(true);
  host.G.phase = 'over'; host.G.winner = host.G.f[0];
  host.match.step(DT); flush();
  check(false);
  host.match.again(); guest.match.again(); flush();
  check(true);
  guest.match.leave(); flush();
  check(false);
});

for (const when of ['лобби', 'бой']) test('Гость обновил страницу и вернулся по той же ссылке, ' + when, () => {
  const { browser, flush } = duelNetwork();
  const host = browser(''), link = host.elements['room-url'].value, hash = new URL(link).hash;
  const first = browser(hash);
  host.match.pick(0);
  if (when === 'бой') first.match.pick(6);
  flush();
  assert.equal(host.match.fighting, when === 'бой');
  first.match.leave(); flush();
  assert.equal(host.match.active, true, 'комната открыта');
  assert.equal(host.match.fighting, false);
  assert.equal(host.guarded(), false);
  assert.equal(host.screen(), 'room');
  assert.equal(host.elements.invite.hidden, false);
  assert.equal(host.elements['room-url'].value, link);
  assert.equal(host.elements.choice1.textContent, 'Ждём друга…');
  assert.match(host.elements['room-msg'].textContent, /Соперник вышел/);
  assert.equal(host.focus(), when === 'бой' ? 'room-title' : 'room-action', 'прыжок посреди боя ничего не нажимает');
  const second = browser(hash);
  second.match.pick(2); flush();
  for (const client of [host, second]) {
    assert.equal(client.match.fighting, true);
    assert.deepEqual([client.G.o.p1, client.G.o.p2], [0, 2]);
  }
});

test('«Реванш» гостя, нажатый при молчаливом обрыве, доходит после возврата', () => {
  const net = duelNetwork(), { browser, flush } = net;
  const host = browser(''), guest = browser(new URL(host.elements['room-url'].value).hash);
  host.match.pick(0); guest.match.pick(1); flush();
  host.G.phase = 'over'; host.G.winner = host.G.f[0]; host.match.step(DT); flush();
  net.channel.send = () => {}; // канал умер, но игра ещё не заметила
  guest.match.again(); flush();
  assert.equal(guest.elements['b-again'].disabled, true, 'нажатие видно сразу');
  net.channel.close();
  net.timers.forEach(fn => fn()); flush();
  assert.equal(guest.elements['b-again'].disabled, true);
  assert.equal(host.elements['b-again'].textContent, 'Принять реванш');
  host.match.again(); flush();
  for (const client of [host, guest]) assert.equal(client.match.fighting, true);
  // Старый голос не начинает следующий реванш.
  host.G.phase = 'over'; host.G.winner = host.G.f[0]; host.match.step(DT); flush();
  net.channel.close();
  net.timers.forEach(fn => fn()); flush();
  assert.equal(host.elements['b-again'].textContent, 'Реванш');
});

test('Игрок свернул дуэль: бой на паузе у обоих, пока он сам не продолжит', () => {
  for (const side of [0,1]) {
    const { browser, flush } = duelNetwork();
    const host = browser(''), guest = browser(new URL(host.elements['room-url'].value).hash);
    const me = side ? guest : host, other = side ? host : guest;
    me.hide(true); me.hide(false);
    assert.equal(me.screen(), 'room', 'вне боя ничего не меняется');
    host.match.pick(0); guest.match.pick(1); flush();
    me.hide(true);
    assert.equal(host.G.paused, true);
    assert.equal(guest.G.paused, true);
    assert.equal(other.screen(), 'room');
    assert.equal(other.elements['room-title'].textContent, 'Перекур');
    me.hide(false);
    assert.equal(me.screen(), 'pause', 'продолжает сам игрок');
    me.match.pause(false); flush();
    for (const client of [host, guest]) { assert.equal(client.G.paused, false); assert.equal(client.screen(), null); }
  }
});

test('Соперник снял паузу или начал бой, пока игрок свёрнут: бой ждёт его', () => {
  for (const side of [0,1]) {
    const { browser, flush } = duelNetwork();
    const host = browser(''), guest = browser(new URL(host.elements['room-url'].value).hash);
    const me = side ? guest : host, other = side ? host : guest;
    me.match.pick(side); flush();
    me.hide(true);
    other.match.pick(1 - side); flush();
    assert.equal(host.match.fighting, true);
    assert.equal(host.G.paused, true, 'бой начался без игрока');
    me.hide(false); me.match.pause(false); flush();
    assert.equal(host.G.paused, false);
    other.match.pause(true); flush();
    me.hide(true);
    other.match.pause(false); flush();
    assert.equal(host.G.paused, true, 'чужая пауза снята, а игрок ещё не вернулся');
    assert.equal(guest.G.paused, true);
  }
});

test('Уворот или прыжок, начатые в бою, не закрывают комнату после ухода гостя', () => {
  const net = duelNetwork(), { browser, flush } = net;
  const host = browser(''), guest = browser(new URL(host.elements['room-url'].value).hash);
  host.match.pick(0); guest.match.pick(1); flush();
  net.advance(5000);
  guest.match.leave(); flush();
  net.advance(900);
  host.match.escape(); host.elements.leave.onclick(); host.elements['room-action'].onclick(); flush();
  assert.equal(host.match.active, true);
  assert.equal(host.screen(), 'room');
  net.advance(200);
  host.elements['room-action'].onclick();
  assert.equal(host.screen(), 'select');
  host.match.back(); host.match.escape();
  assert.equal(host.match.active, false);
});

test('Гость вышел, пока хозяин выбирает бойца: карточки остаются открытыми', () => {
  const { browser, flush } = duelNetwork();
  const host = browser(''), hash = new URL(host.elements['room-url'].value).hash;
  const first = browser(hash);
  host.elements['room-action'].onclick(); flush();
  first.match.leave(); flush();
  assert.equal(host.screen(), 'select');
  host.match.pick(3); flush();
  assert.equal(host.elements.choice1.textContent, 'Ждём друга…');
  const second = browser(hash);
  second.match.pick(1); flush();
  assert.deepEqual([second.G.o.p1, second.G.o.p2], [3, 1]);
});

test('Вход по приглашению, ввод гостя, пауза, разрыв, восстановление, реванш и смена бойцов', () => {
  const net = duelNetwork(), { browser, flush, timers } = net;
  const host = browser('');
  assert.equal(host.screen(), 'room');
  assert.equal(host.elements.lobby.hidden, false);
  assert.equal(host.elements.invite.hidden, false);
  assert.match(host.elements.p0.textContent, /Ты/);
  const link = host.elements['room-url'].value;
  assert.equal(new URL(link).search, '?build=1a2b3c4d5e6f');
  assert.match(new URL(link).hash, /^#room=[A-Z2-9]{10}$/);
  host.match.pick(0);
  assert.equal(host.elements['room-url'].value, link);
  const guest = browser(new URL(link).hash);
  assert.equal(guest.elements.choice0.textContent, host.G.f[0].ch.name);
  guest.match.pick(6); flush();
  const tick = n => {
    while (n--) {
      net.advance(DT * 1000);
      guest.match.step(DT); flush(); host.match.step(DT); flush();
    }
  };
  assert.equal(guest.G.local, 1);
  tick(130);
  const stale = JSON.parse(net.frame);
  tick(4);
  const before = guest.G.time;
  net.channel.emit('data', stale);
  assert.equal(guest.G.time, before);
  guest.Keys.add('KeyA'); tick(70);
  assert.ok(host.G.inputAck > 0);
  assert.equal(guest.G.netView.input.seq,host.G.inputAck);
  assert.equal(guest.G.netView.input.confirmed,true);
  net.advance(350); tick(2);
  assert.equal(guest.G.netView.input, null, 'долгий перерыв между снимками сбрасывает прогноз');
  guest.Keys.clear(); guest.Keys.add('KeyK'); tick(35);
  assert.equal(guest.G.netView.input.confirmed, true, 'после перерыва ввод снова подтверждается');
  assert.ok(host.G.f[0].hp < host.G.f[0].ch.hp);
  guest.match.pause(true); flush();
  const time = host.G.time;
  tick(10); assert.equal(host.G.time, time);
  assert.equal(guest.screen(), 'pause');
  assert.equal(host.screen(), 'room');
  assert.equal(host.match.fighting, true);
  assert.equal(host.focus(), 'room-title', 'прыжок во время чужой паузы не должен нажать выход');
  assert.equal(guest.G.netView.input,null);
  guest.match.pause(false); flush(); tick(10);
  const hp = host.G.f[0].hp;
  net.channel.close();
  assert.equal(guest.match.fighting, true);
  assert.equal(guest.focus(), 'room-title', 'при переподключении тоже нельзя фокусировать выход');
  assert.ok(host.G.paused);
  timers.forEach(fn => fn()); flush();
  assert.equal(guest.G.phase, 'fight');
  assert.equal(guest.G.f[0].hp, Math.round(hp * 1000) / 1000);
  assert.equal(host.G.paused, false);
  for (let i = 0; i < 2; i++) { host.G.end(host.G.f[1]); tick(420); }
  assert.equal(host.screen(), 'over');
  assert.equal(guest.screen(), 'over');
  assert.equal(guest.G.winner.side, 1);
  guest.match.again(); flush();
  assert.equal(host.screen(), 'over');
  host.match.again(); flush();
  assert.equal(guest.G.phase, 'intro');
  assert.equal(host.G.f[1].wins, 0);
  host.G.f[1].wins = 1; tick(130); host.G.end(host.G.f[1]); tick(420);
  guest.match.repick(); flush();
  assert.equal(guest.match.fighting, false);
  assert.equal(guest.focus(), 'room-action');
  assert.equal(host.screen(), 'room');
  assert.equal(guest.screen(), 'room');
});

test('Канал кадров пропускает очередь и переходит на PeerJS без ответа', () => {
  let now = 0;
  const { frameChannel } = game({performance:{now:()=>now}});
  const wire = [], received = [];
  const dc = { readyState:'open', bufferedAmount:0, send:value => wire.push(value) };
  const peerConnection = { createDataChannel(name, opts) {
    assert.equal(opts.ordered,false);
    assert.equal(opts.maxRetransmits,0);
    assert.equal(opts.negotiated,true);
    return dc;
  } };
  const send = frameChannel({peerConnection}, m => received.push(m));
  const packet = {t:'frame', seq:1};
  assert.equal(send(packet),false);
  assert.deepEqual(wire,['?']);
  dc.onmessage({data:'!'});
  assert.equal(send(packet),true);
  dc.onmessage({data:wire.at(-1)});
  dc.onmessage({data:'{"t":"bye"}'});
  assert.equal(received.length,1);
  assert.equal(received[0].seq,1);
  dc.bufferedAmount = 8000;
  assert.equal(send(packet),null);
  assert.equal(wire.length,2);
  now = 3500;
  dc.bufferedAmount = 0;
  assert.equal(send(packet),false);
  dc.readyState = 'closed';
  assert.equal(send(packet),false);
});

test('При устойчивых 2 FPS графика упрощается, одиночная задержка не снижает качество', () => {
  const { G } = game({document:{hidden:false}});
  let resized = 0;
  G.resize = () => resized++;
  G.tune(.5);
  for (let i=0; i<120; i++) G.tune(1/60);
  assert.equal(resized,0);
  for (let i=0; i<6; i++) G.tune(.5);
  assert.equal(G.low,1);
  for (let i=0; i<8; i++) G.tune(.5);
  assert.equal(G.low,2);
  assert.equal(resized,2);
});

function waitingRoom() {
  let now = 0, onVisibility;
  const peers = [], codes = [], failures = [];
  class Peer extends EventEmitter {
    constructor(id) { super(); this.id = id; this.retries = 0; peers.push(this); }
    reconnect() { this.retries++; }
    destroy() { this.destroyed = true; }
  }
  const doc = {
    hidden:false,
    addEventListener(name, fn) { if (name === 'visibilitychange') onVisibility = fn; },
    removeEventListener(name, fn) { if (fn === onVisibility) onVisibility = null; }
  };
  const { PeerRoom } = game({Peer, document:doc, Date:{now:()=>now}, setInterval(){},clearInterval(){},setTimeout(){}});
  const room = new PeerRoom('',{ invite:code=>codes.push(code), ready(){}, wait(){}, fail:msg=>failures.push(msg) });
  room.open();
  const peer = room.peer;
  peer.emit('open');
  peer.disconnected = true;
  peer.emit('disconnected');
  return {room, peer, codes, failures, peers,
    advance(ms) { now += ms; room.check(); },
    visible(v) { doc.hidden = !v; onVisibility?.(); }
  };
}

test('Сон дольше срока PeerJS даёт ожидающему хозяину ещё 20 секунд с прежним кодом', () => {
  const {room,peer,codes,failures,advance} = waitingRoom();
  assert.equal(room.deadline,20000);
  advance(90000); // ОС приостановила вызовы таймера без события видимости
  assert.equal(room.deadline,110000);
  assert.equal(peer.retries,1);
  assert.equal(room.closed,undefined);
  peer.disconnected = false;
  peer.emit('open');
  assert.equal(room.deadline,0);
  assert.deepEqual(codes,[room.code,room.code]);
  assert.deepEqual(failures,[]);
});

test('Скрытая вкладка не теряет приглашение, уничтоженный Peer создаётся с прежним адресом', () => {
  const {room,peer,codes,peers,visible,advance} = waitingRoom();
  visible(false);
  peer.destroyed = true;
  peer.emit('error',{type:'network'});
  for (let i=0; i<60; i++) advance(500);
  assert.equal(peers.length,1);
  visible(true);
  assert.equal(room.deadline,50000);
  assert.equal(peers.length,2);
  assert.equal(room.peer.id,peer.id);
  room.peer.emit('open');
  assert.deepEqual(codes,[room.code,room.code]);
});

test('Гость вошёл в свёрнутую комнату — следующий сон не расходует пробу связи заранее', () => {
  const {room, peer, visible, advance} = waitingRoom();
  peer.disconnected = false;
  peer.emit('open');
  visible(false);
  const channel = Object.assign(new EventEmitter(), {
    open:true, serialization:'json', metadata:{ token:'A'.repeat(24) },
    send() {}, close() { this.open = false; }
  });
  peer.emit('connection', channel);
  channel.emit('open');
  visible(true);
  advance(500);
  assert.equal(room.connected, true);
  advance(60000); // ОС приостановила таймер до первого ответа
  assert.equal(room.connected, true, 'нужно дождаться пакетов после пробуждения');
  advance(7000);
  assert.equal(room.connected, false, 'без ответа повторно ждать уже нельзя');
});

test('Обычный тайм-аут и срок восстановления начатого боя не продлеваются', () => {
  const lobby = waitingRoom();
  for (let i=0; i<42; i++) lobby.advance(500);
  assert.equal(lobby.failures.length,1);
  const match = waitingRoom();
  match.room.ever = true;
  match.room.deadline = 30000;
  match.advance(31000);
  assert.equal(match.failures.length,1);
});

function seatedRoom() {
  const net = waitingRoom(), left = [];
  net.room.hooks.left = msg => left.push(msg);
  net.peer.open = true; net.peer.disconnected = false; net.peer.emit('open');
  const join = (letter, attempt = 1) => {
    const sent = [], c = Object.assign(new EventEmitter(), {
      open:true, serialization:'json', metadata:{ token:letter.repeat(24), attempt },
      send: m => sent.push(m.t), close() { this.open = false; }
    });
    net.peer.emit('connection', c); c.emit('open');
    return { c, sent };
  };
  return { ...net, left, join };
}

test('Гость пропал без прощания: через 30 секунд место свободно, ссылка прежняя', () => {
  const { room, codes, failures, left, join, advance } = seatedRoom();
  join('A').c.emit('close');
  assert.deepEqual(join('B').sent, ['busy'], 'пока ждём возвращения, место занято');
  for (let i = 0; i < 61; i++) advance(500);
  assert.equal(left.length, 1);
  assert.deepEqual(failures, []);
  assert.deepEqual(join('B').sent, ['hello']);
  assert.equal(room.connected, true);
  assert.ok(codes.every(code => code === room.code));
});

test('Запоздалый канал ушедшего гостя не занимает место', () => {
  const { room, left, join } = seatedRoom();
  const gone = join('A', 3).c;
  gone.emit('data', { t:'bye' });
  assert.equal(left.length, 1);
  assert.equal(gone.open, false);
  assert.deepEqual(join('A', 4).sent, ['busy']);
  assert.equal(room.connected, false);
  assert.deepEqual(join('B').sent, ['hello']);
});

test('В каждом раунде предметы и расстояния до зеркальных стартов совпадают', () => {
  const {G} = game();
  G.start({mode:'duo',p1:0,p2:0});
  for (let i=0; i<100; i++) {
    assert.equal(G.items.length,8);
    const half = side => G.items.filter(it => Math.sign(it.x) === (side ? 1 : -1))
      .map(it => [it.type, Math.abs(it.x), Math.abs(it.x - G.f[side].x), it.y, it.rest]);
    assert.deepEqual(half(0),half(1));
    assert.equal(half(0).filter(([t])=>t==='vodka').length,1);
    G.nextRound();
  }
});

test('Турнирный бот действует сам, управление остаётся у игрока с любой стороны', () => {
  for (const local of [0,1]) {
    // Бот может запланировать удар в прыжке. Таймер идёт по времени симуляции.
    let tick = 0;
    const pending = [];
    const {G,Keys} = game({
      setTimeout(fn,ms) { pending.push({fn,at:tick+Math.ceil(ms/1000/DT)}); }
    });
    G.start({mode:'online',league:true,vsBot:true,p1:0,p2:1,local,
      remote:()=>assert.fail('Боту не нужен удалённый ввод')});
    Keys.add('KeyJ');
    assert.equal(G.f[local].read().L,true);
    Keys.clear();
    G.phase = 'fight';
    for (;tick<120;tick++) {
      while (pending[0]?.at <= tick) pending.shift().fn();
      G.step(DT);
    }
    assert.ok(G.f[1-local].cur);
    assert.equal(G.f[1-local].botDmg,1);
    assert.equal(G.f[local].botDmg,undefined);
  }
});

test('Пинг, пик за 10 секунд, джиттер, устаревшие и повторные ответы', () => {
  const { LinkQuality } = game();
  const link = new LinkQuality();
  assert.equal(link.stats(0).grade,'wait');
  assert.equal(link.sample({at:0},120),false);
  const ping = link.ping(0);
  assert.ok(link.sample({at:ping.at},40));
  assert.equal(link.sample({at:ping.at},400),false);
  assert.equal(link.stats(40).grade,'good');
  link.sample(link.ping(500),600);
  assert.equal(link.stats(600).grade,'fair');
  assert.equal(link.stats(600).jitter,15);
  link.sample(link.ping(1000),1240);
  assert.equal(link.stats(1240).grade,'bad');
  for (let i=2;i<=12;i++) {
    link.sample(link.ping(i*1000),i*1000+40);
    assert.equal(link.stats(i*1000+40).peak, i < 12 ? 240 : 40);
  }
  assert.equal(link.stats(16000).grade,'down');
  assert.equal(link.stats(16000).rtt,null);
  link.sample(link.ping(16000),16020);
  assert.equal(link.stats(16020).jitter,null);
  assert.equal(link.stats(16020).peak,20);
});

test('Потери учитывают последнюю серию, но не повторы, поздние кадры и паузу', () => {
  const { LinkQuality } = game();
  const link = new LinkQuality();
  for (let i=1;i<=26;i++) if (i !== 8) link.observe(i,i,true);
  assert.equal(link.loss(27),5);
  link.observe(9,28,true);
  assert.equal(link.loss(29),5);
  link.observe(8,30,true);
  assert.equal(link.loss(31),0);
  assert.equal(link.pong({at:0,sent:46},32).loss,35);
  assert.equal(link.loss(5000),null);
  for (let i=47;i<=300;i++) link.observe(i,5000+i,true);
  assert.equal(link.loss(5300),0);
  assert.equal(link.received.size,96);
});

test('При 10% потерь без очереди сохраняются 30 кадров/с и сокращается объём эффектов', () => {
  let now=0;
  const { G, NetFrame, openLink, sendSnapshot } = game({performance:{now:()=>now}});
  G.start({mode:'online',p1:0,p2:1,remote:()=>({})});
  const data = NetFrame.capture(G,[]);
  data.parts = Array(10).fill(['part',0,1,2,3,4,5,6,'#fff',1]);
  const frames = [];
  let lossy = true, bytes = 0;
  function channel() {
    const dc = { readyState:'open', bufferedAmount:0 };
    return { dc, peerConnection:{ createDataChannel:()=>dc },send(){ assert.fail('Неожиданный переход на надёжный канал'); } };
  }
  const a = channel(), b = channel();
  a.dc.send = str => {
    if (str !== '?') {
      bytes += Buffer.byteLength(str);
      const packet=JSON.parse(str);
      if (lossy && (packet.wire ?? packet[1]) % 10 === 0) return;
    }
    b.dc.onmessage({data:str});
  };
  b.dc.send = str => a.dc.onmessage({data:str});
  openLink(a,()=>{}); openLink(b,m=>frames.push(m));
  let seq=0;
  function burst(count) {
    bytes=0;
    const start=a.quality.sent;
    for(let i=0;i<count;i++) {
      now+=33;
      sendSnapshot(a,{...data,seq:seq+=3});
    }
    const ping=a.quality.ping();
    now+=25;
    a.quality.sample(b.quality.pong(ping));
    return a.quality.sent-start;
  }
  assert.equal(burst(96),96);
  assert.equal(b.quality.loss(now),10);
  assert.equal(a.quality.stats(now).loss,10);
  assert.equal(a.quality.mode,1);
  const baseline=bytes/96;
  lossy=false;
  assert.equal(burst(30),30);
  assert.ok(bytes < 30*baseline*.85);
  assert.equal(frames.at(-1).parts.length,3);
  assert.equal(frames.at(-1).wire,undefined);
  assert.equal(data.parts.length,10);
  for(let n=0;n<14;n++) burst(30);
  assert.equal(a.quality.stats(now).loss,0);
  assert.equal(a.quality.mode,0);
  assert.equal(burst(30),30);
  assert.equal(frames.at(-1).parts.length,10);
});

test('Переполнение очереди не блокирует команды и итог. Экономия не меняет чужую копию кадра', () => {
  const { PeerRoom, openLink } = game({performance});
  const sent=[];
  const room = Object.create(PeerRoom.prototype);
  const c=room.channel={open:true,dataChannel:{bufferedAmount:5000},send:m=>sent.push(m)};
  room.connected=true;
  openLink(c,()=>{});
  const frame={t:'frame',parts:[1,2,3,4],sounds:['gong'],pops:[]};
  for(let i=0;i<3;i++) assert.equal(room.send(frame,true),false);
  assert.equal(c.quality.mode,2);
  assert.equal(c.quality.stats().busy,true);
  assert.equal(c.quality.sent,0);
  for(const t of ['keys','held','sync']) assert.ok(room.send({t}));
  assert.ok(room.send(frame));
  assert.deepEqual(sent.map(m=>m.t),['keys','held','sync','frame']);
  c.dataChannel.bufferedAmount=0;
  assert.equal(room.send(frame,true),false);
  assert.equal(room.send({...frame,sounds:[]},true),true);
  assert.equal(sent.at(-1).sounds[0],'gong');
  assert.equal(sent.at(-1).parts.length,0);
  assert.equal(frame.parts.length,4);
});

test('Стабильный дальний маршрут сохраняет частоту, сильный джиттер включает экономию', () => {
  const { LinkQuality } = game();
  const link = new LinkQuality();
  for(let i=0;i<6;i++) link.sample(link.ping(500*i),500*i+205);
  assert.equal(link.stats(2900).jitter,0);
  assert.equal(link.mode,1);
  const frame={parts:Array(10).fill(0),pops:[],sounds:[]};
  for(let i=0;i<30;i++) assert.equal(link.prepare(frame,3000+i*33).parts.length,3);
  link.sample(link.ping(4000),4020);
  link.sample(link.ping(4500),4800);
  assert.equal(link.stats(4800).grade,'bad');
  assert.equal(link.mode,1);
});

test('Компактный кадр читается без предыдущего, сохраняет предметы, эффекты, исход и маршрут', () => {
  const {G,NetFrame,FrameCodec}=game();
  const guest=game().G;
  for (const g of [G,guest]) g.start({mode:'online',p1:5,p2:7,remote:()=>({})});
  const compact = frame => FrameCodec.decode(JSON.parse(JSON.stringify(FrameCodec.encode(frame))));
  const initial=NetFrame.capture(G,[]);
  assert.ok(Buffer.byteLength(JSON.stringify(FrameCodec.encode(initial))) < Buffer.byteLength(JSON.stringify(initial))*.55);
  G.toss(G.f[0]); G.gas(G.f[1]); G.spit(G.f[1],40,{owner:G.f[1]});
  G.f[1].line = {x:23,y:7,d:G.f[0]};
  G.f[1].buffs.pow=3;
  G.f[1].stats.hits=14;
  G.f[1].jet={fuel:2};
  G.f[1].pose.hFx=34.567;
  G.f[0].wins=2;
  G.f[0].say='Победа'; G.f[0].sayT=1;
  G.phase='over'; G.winner=G.f[0]; G.inputAck=52;
  const frame={...NetFrame.capture(G,['gong']),wire:112,seq:501,id:0,broadcast:true,direct:true};
  const recv=compact(frame);
  assert.equal(recv.win,0);
  for(const key of ['wire','seq','id','ack','broadcast','direct']) assert.equal(recv[key],frame[key]);
  NetFrame.apply(guest,recv);
  assert.equal(guest.winner,guest.f[0]);
  assert.equal(guest.f[0].say,'Победа');
  assert.equal(guest.f[1].buffs.pow,3);
  assert.equal(guest.f[1].stats.hits,14);
  assert.equal(guest.f[1].line.d,guest.f[0]);
  assert.equal(guest.f[1].jet.fuel,2);
  assert.equal(guest.puke.length,1);
  assert.equal(guest.items.at(-1).owner,true);
  assert.ok(Math.abs(guest.f[1].pose.hFx-34.567)<.051);
  assert.equal(guest.items.length,G.items.length);
  for (let i=0;i<G.items.length;i++) {
    assert.equal(guest.items[i].type,G.items[i].type);
    assert.ok(Math.abs(guest.items[i].x-G.items[i].x)<.051);
  }
});

test('Прогноз до подтверждения влияет только на отображение, отменяется при попадании и паузе',()=>{
  const {G,NetView}=game();
  G.start({mode:'online',p1:0,p2:1,local:1});G.phase='fight';
  const view=clocked(new NetView()), f=G.f[1];
  view.receive(G,0,10);
  view.fighters(G,DT,11);
  const input=(key,n,t)=>view.press(G,{l:false,r:false,[key]:true},n,t);
  input('d',1,12);
  assert.ok(view.fighters(G,DT,13)[1].pose.hy>12);
  assert.equal(f.st,'idle');assert.equal(f.pose.hy,0);
  view.receive(G,0,30);
  assert.ok(view.fighters(G,DT,32)[1].pose.hy>20);
  view.receive(G,1,50);
  assert.ok(view.fighters(G,DT,52)[1].pose.hy<15);
  input('L',2,55);
  const jab=view.fighters(G,DT,56)[1];
  assert.notEqual(jab.pose.hFx,f.pose.hFx);
  assert.equal(G.f[0].hp,G.f[0].ch.hp);
  assert.equal(f.stam,100);
  f.st='hit'; view.receive(G,1,70);
  let hurt; for (let t=71;t<89;t+=2) hurt=view.fighters(G,DT,t)[1];
  assert.equal(view.action,null);
  for (const k in f.pose) assert.ok(Math.abs(hurt.pose[k]-f.pose[k])<.1,k);
  f.st='idle';input('u',3,90);
  assert.ok(view.fighters(G,DT,92)[1].y<0);
  assert.equal(f.y,0);
  G.paused=true;assert.equal(view.fighters(G,DT,100),G.f);
  G.paused=false;assert.equal(view.action,null);
  view.receive(G,3,104);input('l',4,105);
  assert.ok(view.fighters(G,DT,106)[1].x<f.x);
  assert.equal(view.fighters(G,DT,500),G.f);
  assert.equal(view.input,null);
});

test('Зритель видит плавное движение обоих бойцов без прогноза и без переноса между раундами',()=>{
  const {G,NetView}=game();
  G.start({mode:'online',p1:0,p2:1,local:1,watching:true});G.phase='fight';
  const view=clocked(new NetView());
  view.receive(G,0,0);view.fighters(G,DT,0);
  G.f[0].x+=20;G.f[1].x-=20;
  view.receive(G,1,33);
  view.press(G,{d:true},2,35);
  const mid=view.fighters(G,DT,49.5);
  assert.equal(mid[0].x,-190);assert.equal(mid[1].x,190);
  assert.equal(mid[1].pose.hy,0);
  assert.equal(view.fighters(G,DT,66)[1].x,180);
  G.nextRound();G.phase='fight';view.receive(G,1,70);
  assert.equal(view.fighters(G,DT,70)[1].x,200);
});

test('Ограничение частоты требует признаков растущей очереди, после стабилизации снимается',()=>{
  const {LinkQuality}=game();
  const q=new LinkQuality();
  const probe=(t,rtt,loss)=>q.sample({...q.ping(t),loss},t+rtt);
  probe(0,90,0);
  probe(500,180,21);
  assert.equal(q.mode,1);
  probe(1000,250,25);
  assert.equal(q.mode,2);
  for(let i=3;i<15;i++)probe(i*500,90,0);
  assert.equal(q.mode,0);
});

test('Старый хозяин без подтверждений ввода не блокирует движение после замаха',()=>{
  const {G,NetView}=game();
  G.start({mode:'online',p1:0,p2:1,local:1});G.phase='fight';
  const view=clocked(new NetView());
  view.receive(G,undefined,0);
  view.press(G,{L:true,l:false,r:false},1,1);
  view.fighters(G,DT,10);
  view.receive(G,undefined,120);
  view.receive(G,undefined,230);
  view.press(G,{l:true,r:false},2,231);
  assert.ok(view.fighters(G,DT,232)[1].x<G.f[1].x);
});

test('При 30 снимках в секунду и экране 60 Гц соперник движется каждый кадр после разгона',()=>{
  const {G,NetView}=game();
  G.start({mode:'online',p1:0,p2:1,local:1});G.phase='fight';
  const view=clocked(new NetView());
  let prev;
  for(let i=0;i<60;i++) {
    const now=i*1000/60;
    if (i%2===0) {
      G.f[0].x=-600+4*i;
      view.receive(G,0,now);
    }
    const x=view.fighters(G,DT,now)[0].x;
    if (i>=4) assert.ok(Math.abs(x-prev-4)<.1,'Шаг '+i+' равен '+(x-prev));
    prev=x;
  }
});

// Часы хозяина в снимках идут, как в настоящем бою.
function clocked(view) {
  const receive = view.receive;
  view.receive = (g, ack, now) => { g.time = now / 1000; receive.call(view, g, ack, now); };
  return view;
}

function sleepingDuel(host) {
  let now = 0;
  const { PeerRoom } = game({ Date:{ now: () => now }, performance:{ now: () => now }, setInterval(){}, clearInterval(){} });
  const messages = [], waits = [];
  const room = new PeerRoom(host ? '' : 'ABCDEFGHIJ', {
    ready() {}, wait: m => waits.push(m), ping() {}, message() {}, fail: assert.fail
  });
  const channel = Object.assign(new EventEmitter(), {
    open:true, metadata:{ token:'A'.repeat(24) },
    send: m => messages.push(m), close() { this.open = false; }
  });
  room.bind(channel); channel.emit('open');
  if (!host) channel.emit('data',{t:'hello'});
  return { room, channel, messages, waits, tick(ms) { now += ms; room.check(); } };
}

test('Хозяин и гость после сна проверяют живой канал дуэли без переподключения', () => {
  for (const host of [true,false]) {
    const { room, channel, messages, waits, tick } = sleepingDuel(host);
    for (let n=0; n<2; n++) {
      tick(60000);
      assert.equal(room.connected, true);
      assert.equal(messages.at(-1).t, 'ping');
      channel.emit('data', { t:'pong', at:messages.at(-1).at });
      tick(500);
      assert.equal(room.channel, channel);
      assert.deepEqual(waits, []);
    }
  }
});

test('Молчание после одной пробы и обычная потеря связи переводят дуэль на восстановление', () => {
  for (const slept of [true,false]) {
    const { room, waits, tick } = sleepingDuel(true);
    if (slept) { tick(60000); assert.equal(room.connected, true); tick(7000); }
    else for (let i=0; i<14; i++) tick(500);
    assert.equal(room.connected, false);
    assert.equal(waits.length, 1);
    assert.equal(room.deadline, (slept ? 67000 : 7000) + 30000);
  }
});

test('Дуэль и турнир принимают только свои ссылки и общий формат короткого кода', () => {
  const { PeerRoom } = game();
  const base = 'https://example.org/alkash-fu/?v=2.1#';
  const code = 'ABCDE23456';
  assert.equal(PeerRoom.code(base + 'room=' + code, 'cup'), '');
  for (const kind of ['cup', 'watch']) {
    assert.equal(PeerRoom.code(base + kind + '=abcde-23456', 'cup'), code);
    assert.equal(PeerRoom.code(base + kind + '=' + code), '');
  }
  for (const mode of ['room', 'cup']) {
    assert.equal(PeerRoom.code(' abcde 23456 ', mode), code);
    assert.equal(PeerRoom.code(base + 'cup=#room=' + code, mode), '');
    assert.equal(PeerRoom.code(base + 'watch=1', mode), '');
  }
});

test('Гость передумал ещё до подтверждения первого выбора хозяином', () => {
  const { browser, flush } = duelNetwork();
  const host = browser('');
  const guest = browser(new URL(host.elements['room-url'].value).hash);
  guest.match.pick(1);
  guest.elements['room-action'].onclick();
  flush();
  host.match.pick(0); flush();
  assert.equal(guest.screen(), 'select');
  assert.equal(host.match.fighting, false);
  guest.match.back(); flush();
  assert.equal(host.match.fighting, true);
  assert.equal(host.G.o.p2, 1);
});

test('При запрете хранилища настройки и прогресс работают в этой вкладке до перезагрузки', () => {
  const localStorage = {
    getItem() { throw Error('Запрещено'); },
    setItem() { throw Error('Запрещено'); }
  };
  const { store } = game({ localStorage });
  store.set('season', 'winter');
  store.set('trained', true);
  const wins = [1,3];
  store.set('beaten', wins);
  wins.push(4);
  store.get('beaten', []).push(5);
  assert.equal(store.get('season', 'auto'), 'winter');
  assert.equal(store.get('trained', false), true);
  assert.deepEqual([...store.get('beaten', [])], [1,3]);
  assert.equal(game({ localStorage }).store.get('trained', false), false);
});

test('Если закончилось место, свежая запись соседней вкладки важнее временной копии', () => {
  const data = new Map([['alkashfu.titles','2']]);
  let full = true;
  const { store } = game({ localStorage:{
    getItem:key => data.get(key) ?? null,
    setItem(key, value) { if (full) throw Error('Нет места'); data.set(key, value); }
  } });
  store.set('titles', 3);
  assert.equal(store.get('titles'), 3);
  assert.equal(data.get('alkashfu.titles'), '2');
  data.set('alkashfu.titles', '4');
  assert.equal(store.get('titles'), 4);
  store.set('diff', 0);
  assert.equal(store.get('diff', 1), 0);
  full = false;
  store.set('diff', 2);
  assert.equal(data.get('alkashfu.diff'), '2');
  assert.equal(store.get('diff'), 2);
  data.set('alkashfu.diff','{');
  assert.equal(store.get('diff', 1), 1);
});

test('Пинг и короткие пробы проходят, но кадры пропали — переключаемся на PeerJS и возвращаемся после доставки', () => {
  let now = 0, drop = false, lost = 0;
  const { openLink, sendSnapshot } = game({ performance:{ now:() => now } });
  const slow = [], fast = [];
  function channel() {
    const dc = { readyState:'open', bufferedAmount:0 };
    return { dc, peerConnection:{ createDataChannel:() => dc }, send:frame => slow.push(frame.seq) };
  }
  const a = channel(), b = channel();
  a.dc.send = str => {
    if (drop && str !== '?') { lost++; return; }
    b.dc.onmessage({ data:str });
  };
  b.dc.send = str => { if (str === '!') a.dc.onmessage({ data:str }); };
  openLink(a, () => {});
  openLink(b, m => fast.push(m.seq));
  let seq = 0;
  function burst(n) {
    for (let i=0; i<n; i++) {
      now += 34;
      sendSnapshot(a, { t:'frame', seq:++seq });
    }
    const ping = a.quality.ping();
    a.quality.sample(b.quality.pong(ping), now + 2);
  }
  burst(30);
  assert.equal(fast.length, 30);
  drop = true;
  burst(30); burst(30);
  slow.length = 0; lost = 0;
  burst(60);
  assert.ok(slow.length >= 58, 'бой продолжает обновляться через надёжный канал');
  assert.equal(lost, 2, 'одна проба в секунду');
  assert.equal(new Set(slow).size, slow.length);
  assert.equal(a.quality.stats(now).fallback, true);
  b.quality.sample(a.quality.pong(b.quality.ping(now)), now + 2);
  assert.equal(b.quality.stats(now + 2).fallback, true, 'гость видит переход на запасной канал');
  const queued = slow.length;
  a.dataChannel = { bufferedAmount:5000 };
  burst(5);
  assert.equal(slow.length, queued, 'запасной путь также ограничивает очередь');
  a.dataChannel.bufferedAmount = 0;
  drop = false;
  burst(30);
  assert.equal(a.quality.fallback, false, 'первый дошедший кадр возвращает быстрый канал');
  for (let i=0; i<5; i++) burst(30); // вышли из экономии после переполнения
  const before = fast.length;
  burst(30);
  assert.equal(fast.length - before, 30, 'после восстановления снова используем быстрый канал');
  assert.equal(fast.at(-1), seq);
});

test('В дуэли после отказа PeerJS гость повторяет вход на следующей проверке, только если уже играл', () => {
  const errors = [];
  class Peer extends EventEmitter {
    open = true;
    connect() {
      return Object.assign(new EventEmitter(), { open:false, close() { this.closed = true; } });
    }
    destroy() {}
  }
  const { PeerRoom } = game({Peer, setInterval() {}, clearInterval() {}});
  const join = () => {
    const guest = new PeerRoom('ABCDE23456', { fail:e => errors.push(e), wait() {}, ready() {} });
    guest.open(); guest.peer.emit('open');
    return guest;
  };
  const guest = join();
  guest.ready(); guest.lost(); guest.check();
  const deadline = guest.deadline;
  const waiting = guest.channel;
  waiting.peerConnection = {remoteDescription:{type:'answer'}};
  guest.attempt = Date.now() - 3000;
  guest.check();
  assert.equal(guest.channel, waiting, 'установку WebRTC после ответа не прерываем');
  waiting.peerConnection.remoteDescription = null;
  guest.check();
  assert.ok(waiting.closed, 'хозяин ещё не ответил на предложение соединиться');
  guest.check();
  const first = guest.channel;
  guest.peer.emit('error', {type:'peer-unavailable'});
  assert.equal(first.closed, true);
  guest.check();
  assert.ok(guest.channel && guest.channel !== first);
  first.emit('close');
  assert.equal(guest.deadline, deadline);
  assert.deepEqual(errors, []);
  const unknown = join();
  unknown.peer.emit('error', {type:'peer-unavailable'});
  assert.ok(unknown.closed);
  assert.match(errors[0], /не найден/);
});

test('Подпись под таймером не закрывает крышки побед ни в одном этапе турнира', () => {
  const { G } = game({ Touch:{ on:false }, Pads:{ on:false, owns:() => false } });
  const labels = [];
  // Ширина буквы около 0,6 кегля. От центра до края ближней крышки 48.
  G.h = new Proxy({ font:'', fillText(s, x, y) { if (y === 80) labels.push({ s, half:s.length * parseFloat(this.font) * .3 }); } },
    { get:(obj,key)=>obj[key] ?? (()=>{}) });
  G.hud = {}; G.hs = 1;
  for (const [vw, fs] of [[1280,1], [900,1.4]]) for (const stage of ['1/16 финала','1/8 финала','Четвертьфинал','Полуфинал','Финал']) {
    G.vw = vw; G.fs = fs;
    G.start({ mode:'cup', stage, p1:0, p2:1 });
    G.phase = 'fight'; G.pt = 3; labels.length = 0;
    G.paintHud(DT);
    assert.equal(labels.length, 1);
    assert.ok(labels[0].half < 48, `${labels[0].s}: половина ${labels[0].half}, до крышки 48`);
  }
});

test('Подсказки о пробуждении и перегаре показывают действующие кнопки местного игрока', () => {
  const Touch = { on:false, NAMES:{L:'Удар', H:'Сильный', E:'Предмет', Q:'Выпить'} };
  const Pads = { on:false, owns:()=>Pads.on, NAMES:{L:'X', H:'Y', d:'↓', E:'LB', Q:'RB'} };
  const {G} = game({ Touch, Pads });
  const lines = [];
  G.h = new Proxy({ fillText:s=>lines.push(String(s)), measureText:()=>({width:70}) },
    {get:(obj,key)=>obj[key] ?? (()=>{})});
  G.hud = {}; G.vw = 1280; G.hs = 1;
  G.keys = {L:'F', H:'G', d:'V', E:'I', Q:'U'};
  const paint = () => { lines.length = 0; G.paintHud(DT); return lines.join(' '); };
  for (const [mode, local] of [['solo',0],['online',1]]) {
    G.start({mode,local,p1:0,p2:1});
    G.phase = 'fight'; G.pt = 3;
    const f = G.f[local];
    f.item = {type:'beer'};
    for (const [device, light, heavy, down] of [
      ['keyboard','F','G','V'], ['pad','X','Y','↓'], ['touch','Удар','Сильный','Стик вниз']
    ]) {
      Touch.on = device === 'touch'; Pads.on = device === 'pad';
      f.set('pass'); f.bac = 5;
      const asleep = paint();
      assert.ok(asleep.includes(light + ' и ' + heavy), asleep);
      assert.doesNotMatch(asleep, /любые клавиши|бросить|выпить|перегар/i);
      f.set('idle'); f.bac = 4.5;
      assert.ok(paint().includes(down + ' + ' + heavy));
    }
    G.o.watching = true; f.set('pass');
    assert.doesNotMatch(paint(), /проснись|чередуй/i);
  }
});

test('Чередование лёгкого и сильного ударов будит быстрее, чем удержание или посторонние клавиши', () => {
  const wake = input => {
    const {G,Keys} = game();
    G.start({mode:'solo',p1:0,p2:1});
    G.phase = 'fight';
    const f = G.f[0];
    f.bac = 5; f.set('pass'); f.snore = .7;
    let frames = 0;
    while (f.st === 'pass' && frames < 200) {
      Keys.clear(); Keys.add(input(frames));
      f.update(DT,G.f[1],G);
      frames++;
    }
    assert.equal(f.st, 'getup');
    return frames;
  };
  const spam = wake(i=>i%2 ? 'KeyJ' : 'KeyK');
  assert.ok(spam < wake(()=> 'KeyJ'));
  assert.ok(spam < wake(i=>i%2 ? 'KeyZ' : 'KeyX'));
});

test('На чужой паузе в дуэли выход требует подтверждения, возобновление снимает вопрос', () => {
  for (const side of [0,1]) {
    const { browser, flush } = duelNetwork();
    const host = browser(''), guest = browser(new URL(host.elements['room-url'].value).hash);
    host.match.pick(0); guest.match.pick(1); flush();
    const me = side ? guest : host, other = side ? host : guest;
    const ui = me.elements, dialog = ui['lg-dialog'];
    other.match.pause(true); flush();
    ui.leave.onclick(); flush();
    assert.equal(me.match.active, true);
    assert.equal(dialog.open, true);
    ui['lg-cancel'].onclick();
    assert.equal(dialog.open, false);
    assert.equal(me.screen(), 'room');
    ui.leave.onclick();
    other.match.pause(false); flush();
    assert.equal(dialog.open, false);
    assert.equal(me.screen(), null);
    other.match.pause(true); flush();
    ui.leave.onclick(); ui['lg-confirm'].onclick(); flush();
    assert.equal(dialog.open, false);
    assert.equal(me.match.active, false);
    // Уход гостя оставляет хозяину комнату, уход хозяина закрывает её.
    assert.equal(other.match.active, !!side);
    assert.equal(other.match.fighting, false);
  }
});

test('Выход при переподключении не прерывает восстановление до подтверждения', () => {
  const net = duelNetwork(), { browser, flush } = net;
  const host = browser(''), guest = browser(new URL(host.elements['room-url'].value).hash);
  host.match.pick(0); guest.match.pick(1); flush();
  net.channel.close();
  guest.elements.leave.onclick();
  const dialog = guest.elements['lg-dialog'];
  assert.equal(dialog.open, true);
  net.timers.forEach(fn => fn()); flush();
  assert.equal(dialog.open, false);
  assert.equal(guest.screen(), null);
  host.match.pause(true); flush();
  guest.elements.leave.onclick();
  host.match.leave(); flush();
  assert.equal(dialog.open, false);
  assert.equal(guest.match.active, false);
  guest.elements.leave.onclick();
  assert.equal(guest.screen(), 'menu', 'вне боя выход остаётся в один клик');
});

test('Отравление и кровотечение не меняют поражение по таймеру на ничью за счёт лечения', () => {
  for (const effect of ['sick', 'bleed']) for (const side of [0,1]) {
    const {G} = game();
    G.start({mode:'duo',p1:0,p2:0});
    G.phase = 'fight'; G.clock = DT / 2;
    const hurt = G.f[side], other = G.f[1-side];
    hurt.hp = .25; other.hp = .9;
    hurt[effect] = 2;
    G.step(DT);
    assert.equal(hurt.hp, .25, effect);
    assert.equal(G.phase, 'ko');
    assert.equal(G.winner, other);
    assert.equal(other.wins, 1);
  }
});

test('Несмертельный урон через блок и от разбитой бутылки не добавляет HP', () => {
  for (const hp of [.3, 1, 1.1, 8]) {
    const {G} = game();
    G.start({mode:'duo',p1:0,p2:0});
    G.phase = 'fight';
    const [a,b] = G.f;
    b.hp = hp; b.set('block', .6);
    G.strike(a,b,{dmg:10,y:-120});
    assert.equal(b.hp, hp <= 1 ? hp : Math.max(1,hp - 10*a.power()*.56*.22));
    a.hp = hp;
    a.item = {type:'beer',empty:true};
    a.attack('bonk');
    a.t = .23;
    a.update(DT,b,G);
    assert.equal(a.item.type, 'rose');
    assert.equal(a.hp, hp <= 1 ? hp : Math.max(1,hp - 2));
  }
});

for (const rate of [15,9]) {
  test(`Трансляция при ${rate} снимках в секунду не замирает между пакетами на экране 120 Гц`, () => {
    const { G, NetView } = game();
    G.start({mode:'online', p1:0, p2:1, watching:true});
    G.phase = 'fight';
    const view = clocked(new NetView());
    let next = 0, prev, holds = 0;
    for (let i=0; i<600; i++) {
      const now = i * 1000/120;
      while (next * 1000/rate <= now) {
        G.f[0].x = -600 + next * 100/rate;
        view.receive(G, 0, next * 1000/rate);
        next++;
      }
      const x = view.fighters(G, 1/120, now)[0].x;
      assert.ok(x <= G.f[0].x, 'зритель не опережает реальные координаты');
      if (i >= 360 && x <= prev + .01) holds++;
      prev = x;
    }
    assert.equal(holds, 0, 'остановки при ' + rate + ' снимках/с');
  });
}

test('Сбой соединения называет причину: сеть не пускает к серверам или комната молчит', () => {
  let now = 0;
  const run = (code, opened) => {
    let text = '';
    class Peer extends EventEmitter { constructor() { super(); this.open = opened; } connect() {} reconnect() {} destroy() {} }
    const { PeerRoom } = game({ Peer, Date:{ now:() => now }, setInterval() {}, clearInterval() {} });
    now = 0;
    const room = new PeerRoom(code, { fail:e => { text = e; }, wait() {}, ready() {}, invite() {} });
    room.open(); now = 20001; room.check();
    return text;
  };
  assert.match(run('', false), /не пускает к серверам/);
  assert.match(run('ABCDE23456', false), /не пускает к серверам/);
  assert.match(run('ABCDE23456', true), /Комната не отвечает/);
});
test('После неудачного входа по приглашению можно повторить попытку без копирования кода', () => {
  const net = duelNetwork();
  const guest = net.browser('#room=ABCDE23456');
  assert.match(guest.elements['room-msg'].textContent, /не найден/);
  assert.equal(guest.elements.code?.value, 'ABCDE23456');
});

test('Счётчик отправки не включает отсеянные узлом кадры', () => {
  const { openLink, sendSnapshot } = game({performance});
  const c = { relay:true, send:() => null };
  openLink(c,()=>{});
  assert.equal(sendSnapshot(c,{t:'frame'}),null);
  assert.equal(c.quality.stats().relay,true);
});

test('На медленном узле не создаём лишние проверки связи, при смене маршрута частота восстанавливается', () => {
  const { LinkQuality } = game();
  const q = new LinkQuality();
  assert.ok(q.probe(1800,0));
  for (const ms of [500,1000,1500]) assert.equal(q.probe(1800,ms),null);
  assert.equal(q.pending.size,1);
  assert.ok(q.probe(1800,2000));
  assert.ok(q.probe(undefined,2500));
});

test('При обрыве список бойцов остаётся открыт, оба выбора во время восстановления начинают один бой', () => {
  const net = duelNetwork(), host = net.browser('');
  const guest = net.browser(new URL(host.elements['room-url'].value).hash);
  for (const p of [host,guest]) p.elements['room-action'].onclick();
  for (let i=0; i<2; i++) {
    net.channel.close();
    for (const p of [host,guest]) {
      assert.equal(p.screen(),'select');
      assert.match(p.elements['sel-t'].textContent,/связь/i);
    }
    net.timers.forEach(fn=>fn()); net.flush();
    for (const p of [host,guest]) {
      assert.equal(p.screen(),'select');
      assert.equal(p.elements['sel-t'].textContent,'Выбери бойца');
    }
  }
  net.channel.close();
  host.match.pick(2); guest.match.pick(3);
  assert.equal(host.elements.invite.hidden,true);
  assert.equal(guest.match.fighting,false);
  net.timers.forEach(fn=>fn()); net.flush();
  for (const p of [host,guest]) {
    assert.equal(p.match.fighting,true);
    assert.deepEqual([p.G.o.p1,p.G.o.p2],[2,3]);
  }
});

test('Выбор гостя повторяется после потери команды, но не попадает в следующую дуэль', () => {
  const net = duelNetwork(), host = net.browser('');
  const guest = net.browser(new URL(host.elements['room-url'].value).hash);
  host.match.pick(4); net.flush();
  const c = net.channel;
  c.send = () => c.close();
  guest.match.pick(0);
  net.timers.forEach(fn=>fn()); net.flush();
  for (const p of [host,guest]) {
    assert.equal(p.match.fighting,true);
    assert.deepEqual([p.G.o.p1,p.G.o.p2],[4,0]);
  }
  host.G.phase = 'over'; host.G.winner = host.G.f[0]; host.match.step(DT); net.flush();
  guest.match.repick(); net.flush();
  net.channel.close(); net.timers.forEach(fn=>fn()); net.flush();
  host.match.pick(5); net.flush();
  assert.equal(host.match.fighting,false);
  assert.equal(guest.elements.choice1.textContent,'Выбирает бойца…');
});

test('Запоздалый канал гостя не вытесняет выбранный, новая попытка принимается только после открытия', () => {
  const {room,peer} = waitingRoom();
  peer.disconnected = false; peer.emit('open');
  const offer = (attempt, open = true) => {
    const c = Object.assign(new EventEmitter(), {
      serialization:'json', metadata:{ token:'A'.repeat(24), attempt }, open:true, send() {},
      close() { if (this.open) { this.open = false; this.emit('close'); } }
    });
    peer.emit('connection',c); if (open) c.emit('open'); return c;
  };
  const first = offer(1);
  assert.equal(room.channel,first);
  const late = offer(1);
  assert.equal(late.open,false);
  assert.equal(room.channel,first);
  assert.equal(room.connected,true);
  const next = offer(2,false);
  assert.equal(first.open,true);
  next.emit('open');
  assert.equal(room.channel,next);
  assert.equal(first.open,false);
  assert.equal(room.connected,true);
  const stale = offer(1);
  assert.equal(stale.open,false);
  assert.equal(room.channel,next);
  assert.equal(room.deadline,0);
});

test('Смена бойца переживает потерю отмены старого выбора и позволяет вернуться назад', () => {
  const net = duelNetwork(), host = net.browser('');
  const guest = net.browser(new URL(host.elements['room-url'].value).hash);
  guest.match.pick(2); net.flush();
  const c = net.channel;
  c.send = () => c.close();
  guest.elements['room-action'].onclick();
  net.timers.forEach(fn=>fn()); net.flush();
  assert.equal(guest.screen(),'select');
  assert.equal(host.elements.choice1.textContent,'Выбирает бойца…');
  host.match.pick(0); net.flush();
  assert.equal(host.match.fighting,false);
  guest.match.back(); net.flush();
  assert.equal(host.G.o.p2,2);
  assert.equal(guest.match.fighting,true);
});

test('Гость продолжает шаг после подтверждения, разворот и удар гасят прогноз', () => {
  const {G,NetView}=game();
  G.start({mode:'online',p1:0,p2:1,local:1});G.phase='fight';
  const view=clocked(new NetView()), f=G.f[1];
  view.receive(G,0,0);
  view.press(G,{l:true,r:false},1,1);
  for(let i=1;i<=9;i++) view.fighters(G,DT,i*16);
  f.x-=5;
  view.receive(G,1,150);
  for(let i=1;i<=8;i++) {
    f.x-=4;
    view.receive(G,1,150+i*17);
    view.fighters(G,DT,150+i*17);
  }
  assert.ok(view.lead < -14 && view.lead >= -60);
  assert.equal(f.x,163);
  view.press(G,{l:false,r:true},2,290);
  const turn=view.fighters(G,DT,300)[1].x;
  let x; for (let t=316;t<=380;t+=16) { view.receive(G,1,t-6); x=view.fighters(G,DT,t)[1].x; }
  assert.ok(x>turn+2,'разворот виден сразу, без ответа хозяина');
  f.st='hit';
  for (let t=390;t<=690;t+=20) { view.receive(G,2,t); x=view.fighters(G,1/50,t+1)[1].x; }
  assert.ok(Math.abs(x-f.x)<1,'после попадания боец там, где его видит хозяин');
});

test('Через узел растущая задержка без потерь снижает частоту, стабильная связь её возвращает',()=>{
  const {openLink}=game(), c={relay:true};
  openLink(c,()=>{});
  const q=c.quality;
  [110,260,400].forEach((rtt,i)=>q.sample({...q.ping(i*500),loss:0},i*500+rtt));
  assert.equal(q.mode,2);
  for(let i=3;i<18;i++)q.sample({...q.ping(i*500),loss:0},i*500+110);
  assert.equal(q.mode,0);
  c.relay=false;
  assert.equal(q.stats().relay,false);
});

const shared = async (share, clip, touch = true) => {
  const calls = [], { sendLink } = vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/share.js'), 'utf8') + ';({ sendLink })', vm.createContext({
    Touch: { on: touch }, navigator: { ...(share && { share: async x => { calls.push(x); await share(); } }), clipboard: { writeText: async x => { calls.push(x); clip?.(); } } } }));
  return [await sendLink('https://example.org/#room=1', 'Выходи во двор'), calls.map(x => typeof x === 'string' ? x : { ...x })];
};
test('Ссылка уходит через меню телефона, отмена ничего не делает, без меню копируется', async () => {
  const url = 'https://example.org/#room=1', no = name => () => { throw Object.assign(Error(name), { name }); };
  assert.deepEqual(await shared(() => {}), ['sent', [{ title: 'Алкаш-фу', text: 'Выходи во двор', url }]]);
  assert.equal((await shared(no('AbortError')))[0], 'cancel');
  assert.equal((await shared(no('AbortError')))[1].length, 1, 'после отмены в буфер ничего не попало');
  assert.equal((await shared(no('NotAllowedError')))[0], 'copied', 'меню не открылось — копируем');
  assert.deepEqual(await shared(null), ['copied', [url]]);
  assert.deepEqual(await shared(() => {}, null, false), ['copied', [url]], 'на компьютере как раньше');
  assert.equal((await shared(null, no('NotAllowedError')))[0], 'manual');
  assert.equal((await shared(no('InvalidStateError')))[0], 'cancel', 'второе нажатие, пока меню открывается');
});

test('Счёт встреч одинаков у обоих, переживает реванш, смену бойцов и повтор состояния, с новым соперником с нуля', () => {
  const { browser, flush } = duelNetwork(), host = browser(''), hash = new URL(host.elements['room-url'].value).hash;
  let guest = browser(hash);
  const pick = () => { host.match.pick(0); guest.match.pick(1); flush(); };
  const win = side => { host.G.phase = 'over'; host.G.winner = host.G.f[side]; host.match.step(DT); flush(); };
  const both = want => { for (const c of [host, guest]) assert.deepEqual(c.scores.at(-1), want); };
  pick(); win(0); both([1, 0]);
  host.match.again(); guest.match.again(); flush(); win(1); both([1, 1]);
  guest.match.repick(); flush();
  for (const c of [host, guest]) assert.match(c.elements['room-msg'].textContent, /По боям 1 : 1/);
  pick(); win(1); both([1, 2]);
  host.match.again(); guest.match.again(); flush();
  guest.match.repick(); assert.equal(guest.match.fighting, true);
  guest.match.leave(); flush();
  assert.doesNotMatch(host.elements['room-msg'].textContent, /По боям/);
  guest = browser(hash); pick(); win(0); both([1, 0]);
});

test('Гость ушёл, пока хозяин выбирает бойца: хозяин об этом узнаёт, с новым гостем заголовок обычный', () => {
  const net = duelNetwork(), host = net.browser(''), hash = new URL(host.elements['room-url'].value).hash;
  const guest = net.browser(hash);
  host.elements['room-action'].onclick();
  guest.match.leave(); net.flush();
  assert.equal(host.screen(), 'select', 'список бойцов не закрывается');
  assert.equal(host.elements['sel-t'].textContent, 'Соперник вышел. Выбери бойца');
  net.browser(hash);
  assert.equal(host.elements['sel-t'].textContent, 'Выбери бойца');
});

test('Дуэль идёт в одном месте у обоих, реванш переезжает, переподключение оставляет на месте', () => {
  const net = duelNetwork(), { browser, flush } = net, host = browser(''), hash = new URL(host.elements['room-url'].value).hash;
  let guest = browser(hash);
  const here = () => { assert.equal(guest.G.o.place, host.G.o.place); return host.G.o.place; };
  host.match.pick(0); guest.match.pick(1); flush();
  const seen = [here()];
  for (let i = 0; i < 6; i++) {
    host.G.phase = 'over'; host.G.winner = host.G.f[0]; host.match.step(DT); flush();
    assert.equal(here(), seen.at(-1), 'итог в том же месте');
    host.match.again(); guest.match.again(); flush();
    assert.notEqual(here(), seen.at(-1)); seen.push(here());
  }
  assert.equal(new Set(seen).size, 3);
  net.channel.close(); net.timers.forEach(fn => fn()); flush();
  assert.equal(here(), seen.at(-1));
});

test('Связь вернулась в том же бою: подсказка новичку остаётся про того же бойца, в реванше начинается заново', () => {
  const net = duelNetwork(), { browser, flush } = net, host = browser(''), guest = browser(new URL(host.elements['room-url'].value).hash);
  host.match.pick(0); guest.match.pick(1); flush();
  const basics = guest.G.basics = { fighter: guest.G.f[1] }, was = guest.G.f[1];
  net.channel.close(); net.timers.forEach(fn => fn()); flush();
  assert.notEqual(guest.G.f[1], was, 'бойцы созданы заново');
  assert.equal(basics.fighter, guest.G.f[1]);
  host.G.phase = 'over'; host.G.winner = host.G.f[0]; host.match.step(DT); flush();
  host.match.again(); guest.match.again(); flush();
  assert.notEqual(basics.fighter, guest.G.f[1]);
});

test('Старая версия хозяина места не присылает: гость дерётся во дворе', () => {
  const src = fs.readFileSync(path.join(__dirname, '../js/match.js'), 'utf8');
  const code = src.match(/place = (Stage\.PLACES\.includes\(m\.place\)[^;]+);/)?.[1];
  assert.ok(code);
  const at = place => vm.runInNewContext(code, { Stage: { PLACES: ['yard', 'station', 'market'] }, m: { place } });
  assert.deepEqual([at(undefined), at('moon'), at('market')], ['yard', 'yard', 'market']);
});

test('Щука и зонт доходят до гостя на земле и в руках', () => {
  const { G, NetFrame, FrameCodec } = game();
  G.start({ mode: 'online', p1: 0, p2: 1, place: 'market' });
  G.items = [{ type: 'fish', x: 40, y: 0, vx: 0, vy: 0, rot: 0, vr: 0, rest: true }]; G.f[0].item = { type: 'umbrella', dur: 6 };
  const frame = FrameCodec.decode(JSON.parse(JSON.stringify(FrameCodec.encode({ ...NetFrame.capture(G, []), seq: 1 }))));
  G.items = []; G.f[0].item = null; NetFrame.apply(G, frame);
  assert.equal(G.items[0].type, 'fish'); assert.equal(G.f[0].item.type, 'umbrella');
});

test('Удар в прыжке открывает для ответа при приземлении, когда бы его ни начали, прыжок без удара нет', () => {
  const { G } = game(), idle = { l: false, r: false, u: false, d: false, L: false, H: false, D: false, B: false, E: false, Q: false };
  const landing = (kickAt, hit) => {
    G.start({ mode: 'duo', p1: 0, p2: 1 }); G.phase = 'fight';
    const [a, b] = G.f; a.read = b.read = () => idle; a.x = -400; b.x = 400;
    a.set('jump'); a.vy = -900; a.y = -1;
    for (let i = 0; i < 120; i++) {
      if (i === kickAt) a.attack('airkick');
      if (i === hit) { a.set('air'); }
      G.step(DT); if (a.y >= 0) break;
    }
    return a;
  };
  for (const at of [1, 8, 20, 32]) { const a = landing(at); assert.equal(a.st, 'stun', 'кадр ' + at); assert.ok(a.stun >= .2 && a.stun <= .3); }
  assert.equal(landing(-1).st, 'idle');
  const a = landing(1, 10); assert.equal(a.land, 0, 'сбитый в воздухе платит один раз');
});

test('Бот не садится пить рядом с тем, кто оглушён лишь на миг', () => {
  const { safeFoe } = game();
  assert.equal(safeFoe({ st: 'stun', stun: .24, t: 0 }), false);
  assert.equal(safeFoe({ st: 'stun', stun: 1.2, t: .2 }), true);
  assert.equal(safeFoe({ st: 'down' }), true);
});
