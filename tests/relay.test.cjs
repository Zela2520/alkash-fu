'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const EventEmitter = require('node:events');
const read = f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(f, ms = 5000) { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw Error('не дождались: ' + f); await wait(10); } }

// Поддельный узел MQTT: понимает вход, подписку и рассылку, может терять сообщения
function broker({ down = () => false, lose = () => false, limit = Infinity } = {}) {
  const all = new Set(), seen = [];
  class WebSocket {
    constructor(url) {
      this.url = url; this.bufferedAmount = 0; all.add(this);
      setTimeout(() => { if (down(url)) { all.delete(this); this.onerror?.(); } else this.onopen?.(); });
    }
    close() { all.delete(this); }
    push(bytes) { const b = Uint8Array.from(bytes); setTimeout(() => { if (all.has(this)) this.onmessage?.({ data:b.buffer }); }); }
    send(b) {
      const type = b[0] >> 4; let p = 1; while (b[p++] & 128);
      const body = b.subarray(p);
      if (type === 1) this.push([0x20, 2, 0, 0]);
      if (type === 8) { this.topic = Buffer.from(body.subarray(4, 4 + (body[2] << 8 | body[3]))).toString(); this.push([0x90, 3, 0, 1, 0]); }
      if (type === 12) this.push([0xd0, 0]);
      if (type === 3) {
        const topic = Buffer.from(body.subarray(2, 2 + (body[0] << 8 | body[1]))).toString();
        seen.push(Buffer.from(b).toString('latin1'));
        if (lose(seen.length)) return;
        const now = Date.now(); this.sent = (this.sent || []).filter(t => now - t < 1000);
        if (this.sent.length >= limit) { this.dropped = (this.dropped || 0) + 1; return; }
        this.sent.push(now);
        for (const s of all) if (s.url === this.url && s.topic === topic) s.push(b);
      }
    }
  }
  return { WebSocket, seen, all };
}

// Поддельный PeerJS: режим blocked — сервер недоступен, nopath — знакомит, но прямого пути нет
function direct(mode) {
  const rooms = new Map(); let n = 0;
  class Conn extends EventEmitter {
    constructor(peer, metadata) { super(); Object.assign(this, { peer, metadata, serialization:'json', open:false }); this.on('error', () => {}); }
    send(m) { const d = structuredClone(m); setTimeout(() => this.other?.emit('data', d)); }
    close() { if (this.shut) return; this.shut = true; this.open = false; this.emit('close'); this.other?.close(); }
  }
  return class Peer extends EventEmitter {
    constructor(id) {
      super(); this.on('error', () => {});
      this.id = typeof id === 'string' ? id : 'guest' + ++n; this.open = this.destroyed = this.disconnected = false;
      setTimeout(() => {
        if (this.destroyed) return;
        if (mode === 'blocked') { this.destroyed = true; this.emit('error', { type:'network' }); return; }
        this.open = true; rooms.set(this.id, this); this.emit('open');
      });
    }
    connect(id, o) {
      const c = new Conn(id, o.metadata), host = rooms.get(id);
      if (!host) { setTimeout(() => this.emit('error', { type:'peer-unavailable' })); return c; }
      if (mode === 'ok' || (mode === 'recover' && o.metadata.kind === 'upgrade')) setTimeout(() => {
        const h = new Conn(this.id, o.metadata); c.other = h; h.other = c;
        host.emit('connection', h); h.open = c.open = true; h.emit('open'); c.emit('open');
      });
      return c;
    }
    reconnect() {} destroy() { this.destroyed = true; this.open = false; rooms.delete(this.id); }
  };
}

function game(mode, net) {
  const timers = new Set(), track = (set, clear) => [(f, ms) => { const t = set(f, ms); timers.add(t); return t; }, clear];
  const [st, ct] = track(setTimeout, clearTimeout), [si, ci] = track(setInterval, clearInterval);
  const box = { Peer:direct(mode), WebSocket:net.WebSocket, crypto:globalThis.crypto };
  const src = 'const FrameCodec = { encode:f => [f], decode:([f]) => f, motion:f => [f.seq] };\n' + 'const PeerRoom = { random:n => Math.random().toString(36).slice(2, 12).padEnd(n, "x") };\n' + read('relay-flow.js') + '\n' + read('relay.js') + '\nreturn { Peer:globalThis.Peer, Relay };';
  const out = new Function('globalThis', 'Peer', 'WebSocket', 'crypto', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', src)(
    box, box.Peer, box.WebSocket, box.crypto, st, ct, si, ci);
  return { ...out, stop() { for (const t of timers) { clearTimeout(t); clearInterval(t); } } };
}

async function meet(mode, options) {
  const net = broker(options), g = game(mode, net), room = 'alkashfu-v2-ABCDEFGHIJ';
  const host = new g.Peer(room, {}), log = { host:[], guest:[], errors:[], links:[] };
  host.on('error', e => log.errors.push(e.type));
  host.on('connection', c => { log.links.push(c); c.on('data', m => log.host.push(m)); c.on('open', () => c.send({ t:'hello' })); }); // первым пишет хозяин, как в игре
  await until(() => host.open);
  const guest = new g.Peer({});
  await until(() => guest.open);
  const c = guest.connect(room, { metadata:{ token:'t'.repeat(24) }, serialization:'json' });
  c.on('data', m => { if (m.t !== 'hello') log.guest.push(m); });
  await until(() => c.open && log.links.some(l => l.open), 8000);
  const h = log.links.find(l => l.open);
  return { net, g, host, guest, c, h, log, end() { guest.destroy(); host.destroy(); g.stop(); } };
}

test('Сервер PeerJS недоступен: комната создаётся и гость входит через запасной узел', async () => {
  const m = await meet('blocked');
  try {
    assert.equal(m.c.relay, true);
    assert.deepEqual(m.h.metadata, { token:'t'.repeat(24) });
    m.c.send({ t:'a' }); m.h.send({ t:'b' });
    await until(() => m.log.host.length && m.log.guest.length);
    assert.deepEqual([m.log.host, m.log.guest], [[{ t:'a' }], [{ t:'b' }]]);
  } finally { m.end(); }
});

test('Прямого пути между сетями нет: соединение переходит на запасной узел', async () => {
  const m = await meet('nopath');
  try { assert.equal(m.c.relay, true); assert.deepEqual(m.log.errors, []); } finally { m.end(); }
});

test('Когда прямой путь есть, узел не используется', async () => {
  const m = await meet('ok');
  try {
    m.c.send({ t:'a' }); await until(() => m.log.host.length);
    assert.equal(m.c.relay, false); assert.equal(m.net.seen.length, 0);
  } finally { m.end(); }
});

test('Первый узел недоступен: работает второй', async () => {
  const m = await meet('blocked', { down:url => url.includes('hivemq') });
  try { assert.equal(m.c.relay, true); } finally { m.end(); }
});

test('Команды доходят все и по порядку, даже если узел теряет треть сообщений', async () => {
  let seed = 7;
  const lose = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648 < .33;
  const m = await meet('blocked', { lose });
  try {
    for (let i = 0; i < 30; i++) m.c.send({ t:'keys', i });
    await until(() => m.log.host.length >= 30, 12000);
    assert.deepEqual(m.log.host.map(x => x.i), Array.from({ length:30 }, (_, i) => i));
  } finally { m.end(); }
});

test('Узел не видит ни кода комнаты, ни содержимого', async () => {
  const m = await meet('blocked');
  try {
    m.c.send({ t:'say', text:'secret-word' }); await until(() => m.log.host.length);
    const wire = m.net.seen.join('');
    assert.ok(wire.length); assert.ok(!wire.includes('ABCDEFGHIJ')); assert.ok(!wire.includes('secret-word'));
  } finally { m.end(); }
});

test('Выход гостя закрывает соединение у хозяина', async () => {
  const m = await meet('blocked');
  try { let closed = false; m.h.on('close', () => { closed = true; }); m.c.close(); await until(() => closed); } finally { m.end(); }
});

test('Уход хозяина сразу закрывает соединение у гостя', async () => {
  const m = await meet('blocked');
  try { let closed = false; m.c.on('close', () => { closed = true; }); m.host.destroy(); await until(() => closed, 2000); } finally { m.end(); }
});

const nodeName = c => (c.real || c).node.url.includes('hivemq') ? 'быстрый' : 'медленный';
test('Пара, начавшая на медленном узле, переходит на быстрый, когда он ответил', async () => {
  let blocked = true;
  const m = await meet('blocked', { down:url => blocked && url.includes('hivemq') });
  try {
    assert.equal(nodeName(m.c), 'медленный');
    blocked = false;
    await until(() => nodeName(m.c) === 'быстрый' && nodeName(m.h) === 'быстрый', 9000);
    m.c.send({ t:'a' }); await until(() => m.log.host.length);
  } finally { m.end(); }
});

test('Быстрый узел пропал только у одного: оба остаются на связи через другой', async () => {
  let cut = false;
  const m = await meet('blocked', { down:url => cut && url.includes('hivemq') });
  try {
    await until(() => nodeName(m.c) === 'быстрый' && nodeName(m.h) === 'быстрый', 9000);
    const talk = setInterval(() => { for (const x of [m.c, m.h]) if (x.open) x.send({ t:'ping' }); }, 300);
    try {
      cut = true;
      const mine = m.host.post.nodes[0]; mine.ws.onclose();
      await until(() => nodeName(m.c) === 'медленный' && nodeName(m.h) === 'медленный', 6000);
      const n = m.log.host.length; await until(() => m.log.host.length > n + 3, 4000);
    } finally { clearInterval(talk); }
  } finally { m.end(); }
});

test('Запасной путь не скрывает уже полученный ответ WebRTC от таймера входа', async () => {
  const net = broker({ down:() => true }), g = game('nopath', net);
  const guest = new g.Peer({});
  try {
    await until(() => guest.open);
    const link = guest.connect('alkashfu-v2-ABCDE23456', { metadata:{} });
    const pc = link.direct.peerConnection = { remoteDescription:null, iceConnectionState:'checking' };
    link.fallback();
    assert.equal(link.peerConnection, undefined, 'молчание PeerJS не мешает дождаться узла');
    pc.remoteDescription = { type:'answer' };
    assert.equal(link.peerConnection, pc);
  } finally { guest.destroy(); g.stop(); }
});

test('На медленном узле обе стороны сообщают об ограничениях кадров и частоты проверки связи', async () => {
  const m = await meet('blocked', { down:url => url.includes('hivemq') });
  try {
    for (const c of [m.h,m.c]) {
      assert.equal(c.pingInterval,1800);
      assert.notEqual(c.send({ t:'frame', seq:1 }),null);
      assert.equal(c.send({ t:'frame', seq:2 }),null);
    }
  } finally { m.end(); }
});

test('Быстрый узел принимает 30 снимков за секунду, медленный пропускает итог без ожидания',async()=>{
  const m=await meet('blocked');
  try {
    await until(()=>nodeName(m.h)==='быстрый');
    for(let i=0;i<30;i++) {
      m.h.lastFrame=performance.now()-1000/30;
      assert.notEqual(m.h.send({t:'frame',seq:i}),null);
    }
    await until(()=>m.log.guest.length===30);
    m.h.node=m.host.post.nodes[1];
    assert.notEqual(m.h.send({t:'frame',seq:31,game:[0,0,'over']}),null);
  } finally {m.end()}
});

test('Возврат WebRTC и обрыв прямого пути не создают новую игровую сессию',async()=>{
  const m=await meet('recover');
  try {
    m.c.send({t:'pick'});
    await until(()=>m.log.host.length===1);
    m.c.real.nextTry=0;
    await until(()=>!m.h.relay && !m.c.relay);
    m.c.send({t:'step'});
    await until(()=>m.log.host.length===2);
    m.c.real.fast.close();
    assert.ok(m.h.relay && m.c.relay && m.c.open && m.h.open);
    m.c.send({t:'hit'});
    await until(()=>m.log.host.length===3);
    assert.deepEqual(m.log.host.map(x=>x.t),['pick','step','hit']);
    assert.equal(m.log.links.length,1);
  } finally {m.end()}
});

test('Если WebRTC молчит без close, итог доходит через узел ровно один раз',async()=>{
  const m=await meet('recover');
  try {
    m.c.real.nextTry=0;
    await until(()=>!m.h.relay && !m.c.relay);
    m.h.fast.send=m.c.real.fast.send=()=>{};
    m.h.send({t:'frame',game:[0,0,'over'],seq:50,win:1});
    await until(()=>m.log.guest.length,6000);
    assert.deepEqual(m.log.guest.map(x=>x.win),[1]);
    assert.ok(m.h.relay && m.c.relay && m.c.open && m.h.open);
    assert.equal(m.log.links.length,1);
  } finally {m.end()}
});

test('Частые нажатия на медленном узле доходят сразу: узел отбрасывает всё сверх десяти сообщений в секунду', async () => {
  const m = await meet('blocked', { down:url => url.includes('hivemq'), limit:10 });
  try {
    const late = [], got = new Set();
    m.h.on('data', x => { if (x.t === 'keys') { late.push(performance.now() - x.at); got.add(x.i); } });
    const frames = setInterval(() => m.h.send({ t:'frame', seq:1, game:[0,0,'fight'] }), 33);
    for (let i = 0; i < 40; i++) { m.c.send({ t:'keys', i, at:performance.now() }); await wait(70); }
    await until(() => got.size === 40, 3000); clearInterval(frames);
    assert.deepEqual([...got], Array.from({ length:40 }, (_, i) => i), 'по порядку');
    assert.ok(Math.max(...late) < 350, 'самое долгое ' + Math.round(Math.max(...late)) + ' мс');
    assert.ok(Math.max(...[...m.net.all].map(s => s.dropped || 0)) <= 2, 'сверх предела почти ничего: только пробы узла в начале');
  } finally { m.end(); }
});

test('Прощание доходит, даже если канал закрывают сразу за нажатием', async () => {
  const m = await meet('blocked', { down:url => url.includes('hivemq'), limit:10 });
  try {
    for (let i = 0; i < 3; i++) m.c.send({ t:'keys', i });
    m.c.send({ t:'bye' }); m.c.close();
    await until(() => m.log.host.some(x => x.t === 'bye'), 1500);
  } finally { m.end(); }
});

test('Быстрый узел потерял нажатие: его исправляет следующее, а не таймер на секунду', async () => {
  const m = await meet('blocked');
  try {
    await wait(300);
    const late = [], lost = new Set([5, 14, 24]); let n = 0;
    const link = m.c.real, post = link.post.post.bind(link.post);
    link.post.post = (box, x, node) => { if (x.k === 'd' && lost.has(n++)) return; post(box, x, node); };
    m.h.on('data', x => { if (x.t === 'keys') late.push(performance.now() - x.at); });
    for (let i = 0; i < 25; i++) { m.c.send({ t:'keys', i, at:performance.now() }); await wait(60); }
    await until(() => late.length === 25, 3000);
    assert.ok(Math.max(...late) < 420, 'самое долгое ' + Math.round(Math.max(...late)) + ' мс'); // последнее, 24-е, исправить некому, кроме таймера
    assert.deepEqual(m.log.host.filter(x => x.t === 'keys').map(x => x.i), Array.from({ length:25 }, (_, i) => i));
  } finally { m.end(); }
});

test('Собеседник со старой версией получает каждую команду отдельным сообщением', async () => {
  const m = await meet('blocked', { down:url => url.includes('hivemq') });
  try {
    m.h.batch = m.c.real.batch = false; const seen = [], raw = m.c.real.raw.bind(m.c.real);
    m.c.real.raw = x => { if (x.k === 'd') seen.push(x); raw(x); };
    for (let i = 0; i < 6; i++) m.c.send({ t:'keys', i });
    assert.equal(seen.length, 6); assert.ok(seen.every(x => !x.more));
    await until(() => m.log.host.filter(x => x.t === 'keys').length === 6, 1000);
  } finally { m.end(); }
});
test('Обе новые версии узнают друг о друге при входе', async () => {
  const m = await meet('blocked');
  try { await until(() => m.h.batch && m.c.real.batch, 1000); } finally { m.end(); }
});
