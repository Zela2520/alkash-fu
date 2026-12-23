const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { webcrypto } = require('node:crypto');

const code = ['art','world','fighter','game','online','match'].map(name =>
  fs.readFileSync(path.join(__dirname, '../js', name + '.js'), 'utf8')).join('\n');
function game(extra = {}) {
  const context = vm.createContext({
    crypto: webcrypto, matchMedia: () => ({}), Snd: { play() {}, init() {} }, console, ...extra
  });
  return vm.runInContext(code + `
    Stage.granny = { say: '', t: 0 };
    ({ G, Keys, NetFrame, PeerRoom, onlineMatch })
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
test('Вход по приглашению, ввод гостя, пауза, разрыв, восстановление, реванш и смена бойцов', () => {
  const pending = [], peers = new Map(), timers = [];
  let channel;
  const flush = () => { while (pending.length) pending.shift()(); };
  class Peer extends EventEmitter {
    constructor(id) {
      super(); this.open = true; peers.set(id, this);
      pending.push(() => this.emit('open'));
    }
    connect(id, {metadata}) {
      const a = new EventEmitter(), b = new EventEmitter();
      channel = a;
      for (const [from,to] of [[a,b],[b,a]]) {
        from.serialization = 'json'; from.open = true; from.metadata = metadata;
        from.send = msg => {
          const wire = JSON.stringify(msg);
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
    const elements = {};
    const getElementById = id => elements[id] ||= { focus() {}, getContext: () => ({ fillRect() {} }) };
    const { G, Keys, onlineMatch } = game({
      document: { getElementById, addEventListener() {} }, addEventListener() {}, Touch:{ reset() {} },
      location: { protocol:'https:', href:'https://example.org/', hash }, Peer, URL, performance,
      setInterval(fn) { timers.push(fn); }, clearInterval() {},
      qrcode: () => ({ addData() {}, make() {}, getModuleCount: () => 0 })
    });
    let screen = 'menu';
    G.start({mode:'demo',p1:0,p2:1});
    const show = id => { screen = id; };
    const match = onlineMatch({
      show, screen: () => screen, demo: () => G.start({mode:'demo',p1:0,p2:1}),
      begin(o) { show(null); G.start(o); }, results: () => show('over')
    });
    if (hash) match.joinLink(); else elements.create.onclick();
    flush();
    return { G, Keys, match, elements, screen: () => screen };
  }
  const host = browser(''), guest = browser(new URL(host.elements['room-url'].value).hash);
  host.match.pick(0); guest.match.pick(6); flush();
  const tick = n => { while (n--) { guest.match.step(DT); flush(); host.match.step(DT); flush(); } };
  assert.equal(guest.G.local, 1);
  tick(130);
  guest.Keys.add('KeyA'); tick(70);
  guest.Keys.clear(); guest.Keys.add('KeyK'); tick(35);
  assert.ok(host.G.f[0].hp < host.G.f[0].ch.hp);
  guest.match.pause(true); flush();
  const time = host.G.time;
  tick(10); assert.equal(host.G.time, time);
  assert.equal(guest.screen(), 'pause');
  guest.match.pause(false); flush(); tick(10);
  const hp = host.G.f[0].hp;
  channel.close();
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
  assert.equal(host.screen(), 'room');
  assert.equal(guest.screen(), 'room');
});
