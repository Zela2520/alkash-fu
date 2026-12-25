const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');
const { webcrypto } = require('node:crypto');

function start(league, guest = false) {
  const peers = [], errors = [], invites = [];
  let now = 100;
  class Peer extends EventEmitter {
    constructor(id) {
      super(); this.id = id; peers.push(this);
    }
    destroy() { this.destroyed = true; this.emit('disconnected'); }
    accept() { this.open = true; this.emit('open'); }
    connect() {
      return Object.assign(new EventEmitter(), { open:false, close() {}, peerConnection:{remoteDescription:null} });
    }
  }
  const code = guest ? 'ABCDE23456' : '';
  const src = ['peer-start','quality','online','bracket','league-net'].map(file =>
    fs.readFileSync(path.join(__dirname, '../js', file + '.js'), 'utf8')).join('\n');
  const { PeerRoom, LeagueNet } = vm.runInNewContext(src + '\n({PeerRoom,LeagueNet})', {
    Peer, peerjs:{Peer}, crypto:webcrypto, CHARS:[{}], Date:{now:()=>now}, PK:[], BUFFS:{},
    setInterval(){}, clearInterval(){}, setTimeout(fn) { fn(); }
  });
  const hooks = { wait() {}, fail:m=>errors.push(m), invite:id=>invites.push(id), state:()=>invites.push(room.code) };
  const room = league ? new LeagueNet({ code,size:4,name:'Игрок',fighter:0 }, hooks) : new PeerRoom(code,hooks);
  room.open();
  return { room, peers, errors, invites, tick(ms) { now += ms; league ? room.tick(now) : room.check(); } };
}

for (const league of [false,true]) {
  const label = league ? 'Турнир' : 'Дуэль';
  test(label + ' повторяет зависшую регистрацию с прежним кодом до истечения срока', () => {
    const { room, peers, errors, invites, tick } = start(league);
    const first = peers[0], deadline = room.deadline;
    tick(3000);
    assert.equal(peers.length,1);
    tick(3000);
    assert.equal(peers.length,2);
    assert.equal(first.destroyed,true);
    assert.equal(peers[1].id,first.id);
    assert.equal(room.deadline,deadline);
    first.accept();
    first.emit('error',{type:'unavailable-id'});
    assert.deepEqual(invites,[]);
    peers[1].accept();
    assert.deepEqual(invites,[room.code]);
    tick(16000);
    assert.equal(peers.length,2);
    assert.deepEqual(errors,[]);
  });

  test(label + ' ограничивает число попыток при недоступности сервера', () => {
    const { room, peers, errors, tick } = start(league);
    for (let i=0; i<21; i++) tick(1000);
    assert.equal(peers.length,3);
    assert.equal(errors.length,1);
    assert.match(errors[0], /сервис|сервер/i);
    assert.equal(room.closed,true);
    tick(30000);
    assert.equal(peers.length,3);
  });

  test(label + ' выдаёт гостю локальный адрес без запроса ID и не прерывает WebRTC после регистрации', () => {
    const { peers, errors, room, tick } = start(league,true);
    assert.match(peers[0].id, /^player-[A-Z2-9]{20}$/);
    assert.ok(!peers[0].id.includes(league ? room.profile.token : room.token));
    peers[0].accept();
    tick(6000);
    assert.equal(peers.length,1);
    assert.deepEqual(errors,[]);
  });
}

for (const league of [false,true]) {
  test((league ? 'Турнир' : 'Дуэль') + ' сообщает о повторе после отказа сокета и отменяет его при выходе', () => {
    const { room, peers, errors, tick } = start(league);
    const messages = [];
    room.hooks.progress = text => messages.push(text);
    peers[0].destroy();
    peers[0].emit('error',{type:'network'});
    tick(500);
    assert.equal(peers.length,1);
    tick(500);
    assert.equal(peers.length,2);
    assert.match(messages[0], /2 из 3/);
    room.close();
    tick(10000);
    assert.equal(peers.length,2);
    assert.deepEqual(errors,[]);
  });
}

for (const league of [false,true]) {
  test((league ? 'Турнир' : 'Дуэль') + ' даёт согласовать медленный первый маршрут, но сохраняет общий срок', () => {
    const { room, peers, errors, tick } = start(league,true);
    peers[0].accept();
    const current = () => league ? room.control : room.channel;
    const c = current();
    Object.assign(c.peerConnection, { remoteDescription:{ type:'answer' }, iceConnectionState:'checking' });
    for (let i=0; i<11; i++) tick(1000);
    assert.equal(current(), c, 'ответ уже есть, браузеры ещё выбирают маршрут');
    tick(4000);
    assert.notEqual(current(), c, 'у зависшего канала есть предел ожидания');
    tick(3000); tick(3000);
    assert.equal(errors.length,1);
    assert.match(errors[0], /WebRTC/);
  });
}
