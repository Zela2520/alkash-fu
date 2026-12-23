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
    ({ G, Keys, NetFrame, frameChannel, PeerRoom, onlineMatch })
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
  let channel, previousFrame;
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
  const host = browser('');
  assert.equal(host.screen(), 'room');
  assert.equal(host.elements.lobby.hidden, false);
  assert.equal(host.elements.invite.hidden, false);
  assert.match(host.elements.p0.textContent, /Ты/);
  const link = host.elements['room-url'].value;
  host.match.pick(0);
  assert.equal(host.elements['room-url'].value, link);
  const guest = browser(new URL(link).hash);
  assert.equal(guest.elements.choice0.textContent, host.G.f[0].ch.name);
  guest.match.pick(6); flush();
  const tick = n => { while (n--) { guest.match.step(DT); flush(); host.match.step(DT); flush(); } };
  assert.equal(guest.G.local, 1);
  tick(130);
  const stale = JSON.parse(previousFrame);
  tick(4);
  const before = guest.G.time;
  channel.emit('data', stale);
  assert.equal(guest.G.time, before);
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
  const { PeerRoom } = game({Peer, document:doc, Date:{now:()=>now}, setInterval(){},clearInterval(){}});
  const room = new PeerRoom('',{ invite:code=>codes.push(code), wait(){}, fail:msg=>failures.push(msg) });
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
    const {G,Keys} = game();
    G.start({mode:'online',league:true,vsBot:true,p1:0,p2:1,local,
      remote:()=>assert.fail('Боту не нужен удалённый ввод')});
    Keys.add('KeyJ');
    assert.equal(G.f[local].read().L,true);
    Keys.clear();
    G.phase = 'fight';
    for (let i=0;i<120;i++) G.step(DT);
    assert.ok(G.f[1-local].cur);
    assert.equal(G.f[1-local].botDmg,1);
    assert.equal(G.f[local].botDmg,undefined);
  }
});
