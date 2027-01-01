const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');

const src = ['peer-start','quality','bracket','league-net'].map(file =>
  fs.readFileSync(path.join(__dirname, '../js', file + '.js'), 'utf8')).join('\n');
const load = new Function('CHARS','Peer','PeerRoom','peerOptions','setInterval','clearInterval','setTimeout','frameChannel',
  src + '\nreturn {Bracket, LeagueNet};');
const chars = Array(8).fill({});
const { Bracket } = load(chars);

function seed(size) {
  const b = new Bracket(size);
  for (let i=0; i<size; i++) {
    assert.equal(b.start(), false);
    assert.equal(b.add('Игрок', i%8), i);
  }
  assert.equal(new Set(b.players.map(p => p.name)).size, size);
  assert.ok(b.start());
  assert.equal(b.start(), false);
  assert.equal(b.add('Новый', 0), -1);
  return b;
}

for (const size of [4,8,16,32]) test('От жеребьёвки до чемпиона при числе участников ' + size, () => {
  const b = seed(size);
  assert.equal(b.rounds.flat().length, size - 1);
  assert.equal(new Set(b.rounds[0].flatMap(m => m.pair)).size, size);
  for (const [r, round] of b.rounds.entries()) {
    for (const m of round) {
      assert.ok(m.pair.every(i => b.players[i]));
      for (const id of m.pair) assert.ok(b.action(id, { t:'ready', id:m.id, value:true }));
    }
    assert.equal(b.rounds.flat().filter(m => m.live).length, round.length);
    for (const m of round) {
      const score = m.id % 2 ? [1,2] : [2,0];
      assert.ok(b.action(m.pair[0], { t:'result', id:m.id, score }));
      assert.equal(m.winner, m.pair[m.id % 2]);
      assert.equal(b.action(m.pair[0], { t:'giveup', id:m.id }), false);
    }
    if (b.rounds[r+1]) assert.deepEqual(b.rounds[r+1].flatMap(m => m.pair), round.map(m => m.winner));
  }
  assert.ok(b.players[b.rounds.at(-1)[0].winner]);
});

test('Сетка отклоняет посторонние команды и невозможный счёт', () => {
  assert.throws(() => new Bracket(3));
  const b = seed(4), [m, other] = b.rounds[0], [a,c] = m.pair;
  const ready = { t:'ready', id:m.id, value:true };
  for (const p of [-1, other.pair[0]]) assert.equal(b.action(p, ready), false);
  assert.ok(b.action(a, ready));
  assert.ok(b.action(a, {...ready, value:false}));
  assert.ok(b.action(c, ready));
  assert.equal(m.live, false);
  const win = { t:'result', id:m.id, score:[2,1] };
  assert.equal(b.action(a, win), false);
  assert.ok(b.action(a, ready));
  for (const score of [null, [1,1], [2,2], [-1,2], [3,0], [2], ['2',0]]) {
    assert.equal(b.action(a, {...win,score}), false);
  }
  for (const p of [-1,c,other.pair[1]]) assert.equal(b.action(p, win), false);
  assert.ok(b.action(a, win));
});

const bout = (now = 1) => {
  const b = seed(4), m = b.rounds[0][0], [a, c] = m.pair;
  const act = (id, t, now, value) => b.action(id, { t, id:m.id, value }, now);
  act(a,'ready',now,true); act(c,'ready',now,true);
  return { b, m, a, c, act };
};

test('Победу забирают, только если соперник держит паузу дольше срока', () => {
  const T = Bracket.PATIENCE, { b, m, a, c, act } = bout();
  assert.equal(act(a,'claim',T*2), false, 'бой идёт');
  act(c,'pause',1000,true); act(c,'pause',50000,true);
  assert.equal(act(a,'claim',1000+T-1), false, 'срок не вышел');
  assert.equal(act(c,'claim',1000+T), false, 'свою паузу в победу не превратить');
  // Ожидающий сам отвлёкся на 10 с: отсчёт стоит, но не начинается заново.
  act(a,'pause',70000,true);
  assert.equal(act(a,'claim',T*9), false, 'сначала сними свою паузу');
  act(a,'pause',80000,false);
  assert.equal(act(a,'claim',10999+T), false);
  assert.ok(act(a,'claim',11000+T));
  assert.deepEqual([m.live, m.winner, m.score], [false, a, undefined]);
});

test('Частой паузой срок не обойти: время копится за весь бой', () => {
  const T = Bracket.PATIENCE, { a, c, act } = bout();
  for (const now of [1000, 100000]) { act(c,'pause',now,true); act(c,'pause',now+40000,false); }
  act(c,'pause',200000,true);
  assert.equal(act(a,'claim',200000+T-80001), false);
  assert.ok(act(a,'claim',200000+T-80000));
});

test('Без связи срок стоит, а после возвращения есть время снять паузу', () => {
  const T = Bracket.PATIENCE, G = Bracket.GRACE;
  for (const spent of [30000, T - 1000]) {
    const { b, a, c, act } = bout();
    act(c,'pause',1000,true);
    b.lost(c, 1000 + spent);
    assert.equal(act(a,'claim',T*5), false, 'у потерявшего связь свой срок');
    b.returned(c, T*5);
    const left = Math.max(G, T - spent);
    assert.equal(act(a,'claim',T*5+left-1), false);
    assert.ok(act(a,'claim',T*5+left));
  }
  // Связь потерял ожидающий: сопернику это время тоже не засчитываем.
  const { b, a, c, act } = bout();
  act(c,'pause',1000,true); b.lost(a, 31000); b.returned(a, T*5);
  assert.equal(act(a,'claim',T*5+T-30001), false);
  assert.ok(act(a,'claim',T*5+T-30000));
});

test('Кто первым ушёл на паузу, не забирает победу сразу по возвращении', () => {
  const T = Bracket.PATIENCE, { a, c, act } = bout();
  act(a,'pause',1000,true); act(c,'pause',2000,true); act(a,'pause',T*3,false);
  assert.equal(act(a,'claim',T*3), false);
  assert.equal(act(a,'claim',T*4-1), false, 'второй успевает увидеть отсчёт');
  assert.equal(act(c,'claim',T*4), false);
  assert.ok(act(a,'claim',T*4));
});

test('Готовый боец забирает победу у того, кто не нажимает «В бой»', () => {
  const T = Bracket.PATIENCE, b = seed(4), m = b.rounds[0][0], [a, c] = m.pair;
  const act = (id, t, now, value) => b.action(id, { t, id:m.id, value }, now);
  assert.equal(act(a,'claim',T*9), false, 'никто не готов');
  act(a,'ready',1000,true);
  assert.equal(act(c,'claim',T*9), false);
  // Отмена своей готовности останавливает срок, повтор не начинает его заново.
  act(a,'ready',31000,false);
  assert.equal(act(a,'claim',T*9), false);
  act(a,'ready',T*9,true);
  assert.equal(act(a,'claim',T*9+T-30001), false);
  const copy = structuredClone(m);
  assert.ok(act(a,'claim',T*9+T-30000));
  assert.deepEqual([m.live, m.winner], [false, a]);
  // Соперник всё-таки вышел: опоздание на бой не переносим.
  Object.assign(m, copy);
  act(c,'ready',T*9+1000,true);
  assert.equal(m.live, true);
  act(c,'pause',T*10,true);
  assert.equal(act(a,'claim',T*11-1), false);
  assert.ok(act(a,'claim',T*11));
});

test('Короткая пауза после исчерпанного срока не отдаёт победу сразу, но без конца так тянуть нельзя', () => {
  const T = Bracket.PATIENCE, G = Bracket.GRACE, { a, c, act } = bout();
  act(c,'pause',1000,true); act(c,'pause',1000+T+5000,false);
  for (let n = 1; n <= 3; n++) {
    const now = T*3*n;
    act(c,'pause',now,true); act(c,'pause',now,true);
    assert.equal(act(a,'claim',now+G-1), false);
    act(c,'pause',now+G-1,false);
  }
  act(c,'pause',T*12,true);
  assert.ok(act(a,'claim',T*12+1));
});

// Второй полуфинал сыгран, его победитель ждёт пару.
const stuck = () => {
  const b = seed(4), [m, done] = b.rounds[0];
  done.winner = done.pair[0]; b.advance();
  return { b, m, here:[done.pair[0], ...m.pair] };
};

test('Бой, который стоит из-за всех своих живых, закрывается сам, если его ждут', () => {
  const L = Bracket.LIMIT;
  for (const bot of [true, false]) for (const live of [true, false]) {
    const { b, m, here } = stuck(), [a, c] = m.pair;
    b.players[c].bot = bot;
    if (live) { m.ready = [true,true]; m.live = true; m.paused = [true, !bot]; }
    else m.ready = [false, bot];
    assert.equal(b.expire([a, c, -1], 1), false, 'зритель и сами бойцы не в счёт');
    assert.ok(b.expire(here, 1000));
    assert.equal(b.expire(here, 2000), false, 'между событиями сетку не рассылаем');
    b.slept(50000);
    assert.equal(b.expire(here, 50999+L), false);
    assert.ok(b.expire(here, 51000+L));
    assert.deepEqual([m.live, m.winner], [false, bot ? c : -1]);
    assert.equal(b.rounds[1][0].winner, bot ? null : here[0]);
    assert.equal(b.players[a].out, undefined, 'остаётся зрителем');
  }
  const all = seed(8);
  assert.equal(all.expire(all.players.map((_, id) => id), 1), false, 'все отошли после жеребьёвки');
  // Пустая ветка и зритель помечены одинаково: -1. Ждущим это никого не делает.
  all.rounds[0][0].winner = -1; all.advance();
  assert.equal(all.expire([-1, ...all.rounds[0][2].pair], 1), false);
});

test('Вернувшийся останавливает общий срок, остаток не обнуляется', () => {
  const L = Bracket.LIMIT, { b, m, here } = stuck(), [a, c] = m.pair;
  const act = (id, t, now, value) => b.action(id, { t, id:m.id, value }, now);
  b.expire(here, 1000);
  act(a,'ready',61000,true); b.expire(here, 61000);
  assert.deepEqual([m.due, m.left], [0, L-60000]);
  assert.equal(b.expire(here, L*9), false);
  act(a,'ready',L*9,false); b.expire(here, L*9);
  assert.equal(m.due, L*10-60000);
  // Обрыв в последнюю секунду оставляет время на возвращение.
  b.lost(c, m.due-1); b.returned(c, L*20); b.expire(here, L*20);
  assert.equal(m.due, L*20+Bracket.RETURN);
  m.extra = m.spare[0] = 0;
  act(a,'ready',L*20,true); act(c,'ready',L*20,true); b.expire(here, L*20);
  assert.deepEqual([m.live, m.due, m.left, m.extra, m.spare], [true, 0, L, 3, [3,3]]);
});

test('Обрывами закрытие боя не оттянуть без конца', () => {
  const { b, m, here } = stuck(), c = m.pair[1];
  let now = 1000;
  b.expire(here, now);
  for (let n = 0; n < 12 && m.winner === null; n++) {
    now += 28000;
    b.expire(here, now);
    b.lost(c, now); now += 20000; b.returned(c, now); b.expire(here, now);
  }
  assert.equal(m.winner, -1);
});

test('Сеть закрывает застрявший бой и рассылает исход', () => {
  const { host, clients, start, flush } = network(4);
  const [m, other] = host.tree.rounds[0];
  const now = Date.now(), run = ms => {
    for (let t = now; t <= now + ms; t += 1000) {
      for (const p of host.links.values()) p.last = t;
      host.tick(t);
    }
    flush();
  };
  run(Bracket.LIMIT + 3000);
  assert.equal(m.winner, null, 'никто ещё не прошёл дальше');
  const [x] = start(other);
  x.command({t:'result', id:other.id, score:[2,0]}); flush();
  host.lastTick = now; run(Bracket.LIMIT + 3000);
  assert.equal(m.winner, -1);
  assert.equal(x.state.tree.rounds[1][0].winner, x.state.me);
});

test('Сон организатора не идёт в срок, даже если сообщение опередило таймер', () => {
  const { host, clients, start, flush } = network(4);
  const m = host.tree.match(0), [a, b] = start(m);
  b.command({t:'pause', id:m.id, value:true}); flush();
  const held = m.held.slice();
  host.clock -= 60000; m.since -= 60000;
  a.command({t:'pause', id:m.id, value:true}); flush();
  assert.ok(m.held[1] - held[1] < 1000, 'засчитано ' + (m.held[1] - held[1]));
  assert.ok(m.since <= Date.now());
});

test('Прежний организатор срока до боя не ведёт, с ботом его тоже нет', () => {
  const b = seed(4), m = b.rounds[0][0], [a, c] = m.pair;
  m.ready = [true, false];
  assert.equal(Bracket.claimIn(b.players, m, 0, 1e6), null);
  m.since = 1000;
  assert.equal(Bracket.claimIn(b.players, m, 0, 1e6), 0);
  b.players[a].bot = true;
  assert.equal(Bracket.claimIn(b.players, m, 0, 1e6), null);
});

test('Организатор отмечает в сетке потерю связи и своё возвращение', () => {
  const {host,flush} = network(4, 4, false);
  const calls = [];
  host.self.id = 0; host.tree.returned = id => calls.push(id);
  host.peer.emit('open'); flush();
  assert.deepEqual(calls, [0]);
});

test('Выход до старта освобождает место, после старта даёт техническую победу даже в следующем круге', () => {
  const lobby = new Bracket(4);
  lobby.drop(lobby.add('Имя', 1));
  assert.equal(lobby.add('Новое имя', 2), 0);
  const b = seed(4), [a,c] = b.rounds[0], final = b.rounds[1][0];
  b.drop(a.pair[0]);
  b.drop(a.pair[1]);
  assert.equal(final.winner, null);
  b.action(c.pair[0], { t:'giveup', id:c.id });
  assert.equal(final.winner, c.pair[1]);
});

// PeerJS с очередью сообщений и отдельной JSON-копией данных у каждого адресата.
function network(size, humans = size, autoStart = true) {
  const queue = [], peers = new Map();
  let next = 0, largest = 0;
  const flush = () => { while (queue.length) queue.shift()(); };
  class Peer extends EventEmitter {
    constructor(id) {
      super();
      this.id = typeof id === 'string' ? id : 'p' + ++next;
      peers.set(this.id, this);
      queue.push(() => { this.open = true; this.emit('open'); });
    }
    connect(id, { metadata,serialization }) {
      const a = new EventEmitter(), b = new EventEmitter();
      for (const [from,to,peer] of [[a,b,id],[b,a,this.id]]) {
        Object.assign(from,{metadata,serialization,peer});
        from.send = m => {
          const wire = JSON.stringify(m);
          largest = Math.max(largest, Buffer.byteLength(wire));
          queue.push(() => to.emit('data', JSON.parse(wire)));
        };
        from.close = () => {
          if (!from.open) return;
          from.open = to.open = false;
          from.emit('close');
          to.emit('close');
        };
      }
      queue.push(() => {
        peers.get(id).emit('connection',b);
        a.open = b.open = true;
        b.emit('open'); a.emit('open');
      });
      return a;
    }
  }
  const nop = () => {};
  const { LeagueNet } = load(chars,Peer,{random: n => String(++next).padStart(n,'0')},nop,nop,nop,nop,nop);
  function join(fighter, code) {
    const frames = [], keys = [], errors = [];
    const net = new LeagueNet({size, code, name:'Я'.repeat(16), fighter}, {
      state:nop, wait:nop, fail:e => errors.push(e), frame:m => frames.push(m), keys:m => keys.push(m)
    });
    net.open(); flush();
    return Object.assign(net, {frames,keys,errors});
  }
  const host = join(null), clients = Array.from({length:humans}, (_,i) => join(i%8,host.code));
  const viewer = join(null,host.code);
  viewer.command({t:'start'}); flush();
  assert.equal(host.tree.rounds.length,0);
  if (humans < size) {
    clients[0].command({t:'bots',value:true});
    viewer.command({t:'bots',value:true});
    flush();
    assert.equal(host.tree.players.filter(Boolean).length,humans);
    host.command({t:'bots',value:true}); flush();
    for (const net of [...clients,viewer]) assert.equal(net.state.tree.players.filter(p=>p.bot).length,size-humans);
  }
  if (autoStart) { host.command({t:'start'}); flush(); }
  function start(m) {
    for (const i of m.pair) clients[i].command({t:'ready', id:m.id,value:true});
    flush();
    assert.ok(m.live);
    return m.pair.map(i => clients[i]);
  }
  return {host,clients,viewer,flush,start,join,largest:()=>largest};
}

test('Прямой бой, два зрителя, изоляция другого матча и резервный канал', () => {
  const {host,clients,viewer,flush,start} = network(4);
  const [m, other] = host.tree.rounds[0];
  const [a,b] = start(m), [c] = start(other);
  assert.ok(a.direct?.open && b.direct?.open);
  const id = m.id;
  for (const v of [host,viewer]) v.command({t:'watch',id});
  flush();
  assert.equal(a.state.viewers,2);
  assert.equal(a.state.stream,true);
  assert.equal(c.state.stream,false);
  viewer.command({t:'keys',id,mask:1});
  viewer.command({t:'result',id,score:[2,0]});
  a.play({t:'frame',id,seq:1});
  a.play({t:'frame',id,seq:2},true);
  b.play({t:'keys',id,mask:4});
  c.play({t:'frame',id:other.id,seq:3},true);
  flush();
  assert.deepEqual(a.keys.map(k => k.mask),[4]);
  assert.deepEqual(b.frames.map(f => f.seq),[1,2]);
  for (const v of [host,viewer]) assert.deepEqual(v.frames.map(f => f.seq),[2]);
  a.direct.close();
  a.play({t:'frame',id,seq:4},true);
  b.play({t:'keys',id,mask:0});
  flush();
  assert.equal(b.frames.at(-1).seq,4);
  assert.equal(a.keys.at(-1).mask,0);
  a.command({t:'result',id,score:[0,2]}); flush();
  assert.equal(viewer.state.watching,null);
  assert.equal(m.winner,b.state.me);
  for (const p of clients) assert.deepEqual(p.errors,[]);
});

test('Обрыв ставит бой на ожидание, повторное соединение сохраняет место, тайм-аут завершает бой', () => {
  const {host,flush,start} = network(4);
  const m = host.tree.match(0), [a,b] = start(m), seat = a.state.me;
  b.command({t:'pause',id:0,value:true}); flush();
  assert.deepEqual(a.state.tree.rounds[0][0].paused,[false,true]);
  a.control.close(); flush();
  assert.ok(b.state.tree.players[seat].away);
  a.tick(); flush();
  assert.equal(a.state.me,seat);
  assert.equal(b.state.tree.players[seat].away,false);
  assert.ok(m.live);
  a.control.close();
  host.links.get(a.profile.token).until = Date.now()-1;
  host.tick(); flush();
  assert.equal(m.winner,b.state.me);
  assert.equal(m.live,false);
  host.close(); flush();
  assert.match(b.errors[0],/закрыл/);
});

test('32 клиента и зритель получают итоги всех 31 боёв, пакеты сетки меньше 16 КБ', () => {
  const {host,clients,viewer,flush,start,largest} = network(32);
  for (const round of host.tree.rounds) {
    const pairs = round.map(start);
    for (const [i,[a]] of pairs.entries()) a.command({ t:'result', id:round[i].id, score:[2,1] });
    flush();
  }
  const champion = host.tree.rounds.at(-1)[0].winner;
  for (const net of [...clients,viewer]) {
    assert.equal(net.state.tree.rounds.at(-1)[0].winner,champion);
    assert.equal(net.state.tree.rounds.flat().filter(b => b.score).length,31);
  }
  assert.ok(largest() < 16000);
});

test('Боты уступают места до старта, при их удалении все игроки сохраняют места', () => {
  const b = new Bracket(4);
  b.setBots(true);
  assert.equal(b.start(),false);
  assert.equal(b.add('Север',0),0);
  assert.equal(b.add('Бот 3',1),1);
  assert.equal(new Set(b.players.map(p=>p.name)).size,4);
  b.drop(0);
  assert.ok(b.players[0].bot);
  b.setBots(false);
  assert.equal(b.players.filter(Boolean).length,1);
  assert.equal(b.players[1].fighter,1);
  b.setBots(true);
  assert.ok(b.start());
  assert.equal(b.setBots(false),false);
  assert.equal(b.add('Гость',2),-1);
});

for (const size of Bracket.sizes) test('Два игрока и боты, выход обоих игроков в финал на ' + size, () => {
  const {host,clients,viewer,flush,largest} = network(size,2);
  const rounds = host.tree.rounds;
  for (const round of rounds.slice(0,-1)) {
    const matches = round.filter(b => b.winner === null);
    assert.equal(matches.length,2);
    for (const m of matches) {
      const side = m.pair.findIndex(i => !host.tree.players[i].bot);
      const human = clients[m.pair[side]];
      assert.equal(m.ready[1-side],true);
      assert.equal(host.tree.action(m.pair[1-side], {t:'giveup',id:m.id}),false);
      human.command({t:'ready',id:m.id,value:true}); flush();
      assert.equal(m.live,true);
      viewer.command({t:'watch',id:m.id}); flush();
      assert.equal(human.state.stream,true);
      human.play({t:'frame',id:m.id,seq:1},true); flush();
      assert.equal(viewer.frames.at(-1).id,m.id);
      viewer.command({t:'result',id:m.id,score:[2,0]}); flush();
      assert.equal(m.winner,null);
      human.command({t:'result',id:m.id,score:side ? [1,2] : [2,0]}); flush();
      assert.equal(m.winner,human.state.me);
      assert.equal(viewer.state.watching,null);
    }
  }
  const final = rounds.at(-1)[0];
  assert.deepEqual([...final.pair].sort(),[0,1]);
  assert.deepEqual(final.ready,[false,false]);
  for (const p of clients) p.command({t:'ready',id:final.id,value:true});
  flush();
  assert.ok(final.live && clients.every(c => c.direct.open));
  clients[final.pair[0]].command({t:'result',id:final.id,score:[0,2]}); flush();
  assert.equal(viewer.state.tree.rounds.at(-1)[0].winner,final.pair[1]);
  assert.equal(host.tree.rounds.flat().filter(b => b.score).length,size-1);
  assert.ok(largest()<16000);
});

test('После сдачи и выхода игроков финал двух ботов завершается автоматически', () => {
  const b = new Bracket(4);
  b.add('Первый',0);
  b.add('Второй',1);
  b.setBots(true);
  b.start();
  b.drop(0);
  const m = b.rounds[0].find(m => m.pair.includes(1));
  assert.ok(b.action(1,{t:'giveup',id:m.id}));
  const final = b.rounds[1][0];
  assert.ok(b.players[final.winner].bot);
  assert.equal(final.score[final.pair.indexOf(final.winner)],2);
  assert.equal(final.live,false);
});

test('Пинг пары, зрителя и резервного маршрута. Медленный зритель не замедляет бойцов', () => {
  const {host,clients,viewer,flush,start} = network(4);
  const m = host.tree.match(0), [a,b] = start(m);
  viewer.command({t:'watch',id:m.id}); flush();
  for(const net of [host,...clients,viewer]) net.tick();
  flush();
  const path = a.connection(m,false);
  assert.equal(path.quality,a.direct.quality);
  assert.ok(path.quality.rtt >= 0);
  assert.equal(b.connection(m,false).quality,b.direct.quality);
  assert.equal(viewer.connection(m,true).quality,viewer.control.quality);
  const out=host.links.get(viewer.profile.token).c;
  assert.ok(out.quality.rtt >= 0);
  out.quality.mode=2;
  for(let seq=1;seq<=30;seq++) a.play({t:'frame',id:m.id,seq,parts:[1,2,3],sounds:[],pops:[]},true);
  flush();
  assert.equal(b.frames.length,30);
  assert.equal(b.frames[0].parts.length,3);
  assert.equal(viewer.frames.length,18);
  assert.equal(viewer.frames[0].parts.length,0);
  a.direct.close();flush();
  assert.equal(a.connection(m,false).quality,a.control.quality);
  assert.equal(a.connection(m,false).label,'До организатора');
  assert.equal(b.connection(m,false).quality,b.control.quality);
  a.play({t:'frame',id:m.id,seq:31,still:true},true); flush();
  assert.equal(viewer.frames.at(-1).seq,31);
});

test('После сна организатор проверяет открытые каналы игроков и зрителя без разрыва', () => {
  const { host, clients, viewer, flush, start } = network(4);
  const bout = host.tree.match(0);
  start(bout); viewer.command({ t:'watch', id:bout.id }); flush();
  const members = [...clients, viewer].map(n => host.links.get(n.profile.token));
  const links = members.map(p => p.c);
  const idle = Date.now() - 65000;
  host.lastTick = idle;
  for (const p of members) p.last = idle;
  host.tick(); flush();
  for (const [i,p] of members.entries()) {
    assert.equal(p.c === links[i], true);
    assert.ok(p.last > idle);
    assert.equal(p.until, 0);
  }
  assert.equal(viewer.state.watching, bout.id);
  assert.ok(bout.live);
});

test('После сна игрок сохраняет открытый канал, а без ответа повторная пауза не продлевает ожидание', () => {
  const { clients:[a], flush } = network(4);
  const channel = a.control;
  a.last = a.lastTick = Date.now() - 65000;
  a.tick();
  assert.equal(a.control === channel, true);
  assert.equal(a.deadline, 0);
  a.tick();
  assert.equal(a.control === channel, true);
  a.tick(Date.now() + 12000); flush();
  assert.equal(a.control, null);
  assert.ok(a.deadline > Date.now());
});

test('Обычное молчание канала при работающей вкладке не получает отсрочку', () => {
  const { host, clients:[a,b] } = network(4);
  a.last = Date.now() - 11000;
  a.tick();
  assert.equal(a.control, null);
  const member = host.links.get(b.profile.token);
  member.last = Date.now() - 11000;
  host.tick();
  assert.equal(member.c, null);
});

test('Сон во время восстановления связи даёт ещё одну попытку занять своё место', () => {
  const { host, start, flush } = network(4);
  const bout = host.tree.match(0), [player,other] = start(bout);
  const seat = player.state.me, token = player.profile.token;
  for (let n=0; n<2; n++) {
    player.control.close(); flush();
    assert.ok(other.state.tree.players[seat].away);
    const now = Date.now();
    player.deadline = now - 1;
    player.lastTick = now - 45000;
    player.tick(now); flush();
    assert.deepEqual(player.errors, []);
    assert.equal(player.state.me, seat);
    assert.equal(host.links.get(token).id, seat);
    assert.equal(player.deadline, 0);
    assert.equal(other.state.tree.players[seat].away, false);
    assert.equal(bout.live, true);
  }
});

test('Если связь не вернулась, повторные пробуждения не оставляют экран ожидания навсегда', () => {
  const { clients:[a,b], flush } = network(4);
  const now = Date.now();
  a.control.close(); b.control.close(); flush();
  a.peer.open = false;
  a.deadline = b.deadline = now - 1;
  a.lastTick = now - 42000;
  b.lastTick = now - 1000;
  a.tick(now); b.tick(now);
  assert.deepEqual(a.errors, []);
  assert.match(b.errors[0], /Не удалось/);
  assert.ok(a.deadline > now && a.deadline <= now + 30000);
  a.tick(now + 31000);
  assert.match(a.errors[0], /Не удалось/);
});

test('После технического поражения проснувшаяся вкладка не возвращает выбывшего в сетку', () => {
  const { host, start, flush } = network(4);
  const bout = host.tree.match(0), [a,b] = start(bout);
  a.control.close(); flush();
  const now = Date.now();
  host.links.get(a.profile.token).until = now - 1;
  host.tick(now); flush();
  a.lastTick = now - 45000; a.deadline = now - 1;
  a.tick(now); flush();
  assert.equal(bout.winner, b.state.me);
  assert.equal(bout.live, false);
  assert.match(a.errors[0], /зрителем/);
});

test('Свернувший игру участник турнира ставит свой бой на паузу, зритель нет', async () => {
  for (const [me, watching] of [[0,false],[1,false],[2,true]]) {
    const elements = {}, commands = [], handlers = [];
    const get = id => elements[id] ??= { setAttribute() {}, focus() {}, querySelectorAll:() => [], querySelector:() => ({}), classList:{ add() {} } };
    const doc = { hidden:false, getElementById:get, body:get('body'), addEventListener(type, fn) { if (type === 'visibilitychange') handlers.push(fn); } };
    let hooks, live, screen = 'league-setup';
    class LeagueNet { constructor(o, h) { hooks = h; } open() {} command(m) { commands.push(m); } get myMatch() { return watching ? null : live; } play() {} }
    const bout = { id:7, pair:[0,1], live:true, paused:[false,false], ready:[true,true], winner:null };
    const G = { netView:null, phase:'fight' }, idle = { clear() {}, reset() {} };
    const src = ['bracket','online','league'].map(file => fs.readFileSync(path.join(__dirname, '../js', file + '.js'), 'utf8')).join('\n');
    const ui = new Function('document','addEventListener','removeEventListener','human','SOLO','CHARS','BUFFS','LeagueNet','G','Keys','Touch','Snd','store','location','KEYS',src + '\nreturn leagueUI;')(
      doc, () => {}, () => {}, () => () => ({}), {}, chars, {}, LeagueNet, G, idle, idle, { init() {}, play() {} }, { set() {}, get() {} }, { protocol:'https:' }, []);
    ui({ screen:() => screen, show(id) { screen = id; }, face:() => '', demo() {}, begin() {} });
    get('lg-name').value = 'Боец'; get('lg-code').value = '';
    get('lg-form').onsubmit({ preventDefault() {} });
    const state = () => { live = structuredClone(bout); hooks.state({ me, watching:watching ? 7 : null, tree:{ size:4, players:[0,1,2,3].map(i => ({ name:'И' + i, fighter:i })), rounds:[[live]] } }); };
    const pauses = async () => { await null; return commands.filter(m => m.t === 'pause').map(m => [m.id, m.value]); };
    state();
    assert.deepEqual(await pauses(), []);
    doc.hidden = true; handlers.forEach(fn => fn());
    assert.deepEqual(await pauses(), watching ? [] : [[7,true]], 'место ' + me);
    // Пока вкладка скрыта, соперник снял свою паузу или бой только начался.
    commands.length = 0; state();
    assert.deepEqual(await pauses(), watching ? [] : [[7,true]]);
    commands.length = 0; if (!watching) bout.paused[me] = true; state();
    assert.deepEqual(await pauses(), [], 'своя пауза уже стоит');
  }
});

test('Вставленная ссылка показывает роль до входа, короткий код сохраняет ручной выбор', () => {
  const elements = {};
  const get = id => elements[id] ??= { setAttribute() {}, querySelectorAll: () => [], querySelector: () => ({}) };
  const doc = { getElementById:get, addEventListener() {} };
  const code = ['online','league'].map(file => fs.readFileSync(path.join(__dirname, '../js', file + '.js'), 'utf8')).join('\n');
  const ui = new Function('document','addEventListener','human','SOLO','CHARS','BUFFS',code + '\nreturn leagueUI;')(
    doc, () => {}, () => {}, {}, chars, {});
  ui({ screen:() => 'league-setup', face:() => '' });
  get('lg-enter').onclick();
  const field = get('lg-code'), observe = get('lg-observe');
  const paste = value => { field.value = value; field.oninput?.(); };
  get('lg-name').value = 'Боец';
  paste('https://example.org/#watch=abcde-23456');
  assert.equal(get('lg-submit').textContent, 'Смотреть');
  assert.equal(observe.checked, true);
  assert.equal(get('lg-profile').hidden, true);
  assert.equal(field.value, 'ABCDE23456');
  assert.doesNotMatch(get('lg-note').textContent, /Боец/);
  paste('https://example.org/#cup=ABCDE23456');
  assert.equal(get('lg-submit').textContent, 'Войти в турнир');
  assert.equal(observe.checked, false);
  assert.equal(get('lg-profile').hidden, false);
  assert.equal(get('lg-name').value, 'Боец');
  observe.checked = true; observe.onchange();
  paste('ABCDE23456');
  paste('#cup=123');
  assert.equal(observe.checked, true);
});

test('От случайной перезагрузки защищены организатор и участники, пока им есть что потерять', () => {
  const { host, clients, viewer, start, flush } = network(4);
  const [first, second] = host.tree.rounds[0];
  const [a, b] = start(first);
  assert.equal(host.exitRisk, true, 'организатор даже без места в сетке');
  assert.equal(viewer.exitRisk, false);
  assert.ok(clients.every(c => c.exitRisk));
  a.command({t:'giveup', id:first.id}); flush();
  assert.equal(a.exitRisk, false);
  assert.equal(b.exitRisk, true, 'ожидание второго финалиста');
  const [c] = start(second);
  c.command({t:'giveup', id:second.id}); flush();
  const final = host.tree.rounds[1][0];
  start(final);
  assert.equal(b.exitRisk, true);
  b.command({t:'giveup', id:final.id}); flush();
  for (const net of [host, viewer, ...clients]) assert.equal(net.exitRisk, false);
});

test('До старта предупреждение нужно только организатору с подключившимися гостями', () => {
  const { host, clients, viewer, flush } = network(4, 4, false);
  assert.equal(host.exitRisk, true);
  assert.equal(clients[0].exitRisk, false);
  assert.equal(viewer.exitRisk, false);
  for (const client of clients) client.close();
  flush();
  assert.equal(host.exitRisk, true, 'остался зритель');
  viewer.close(); flush();
  assert.equal(host.exitRisk, false);
});

test('Открытая, но замолчавшая пара переходит на передачу через организатора без паузы и потери зрителя', () => {
  const { host, viewer, flush, start } = network(4);
  const bout = host.tree.match(0), id = bout.id;
  const [a, b] = start(bout);
  viewer.command({ t:'watch', id }); flush();
  const link = a.direct;
  assert.ok(link.open);
  link.send = () => {}; // В одном направлении пропали пакеты, событие close не пришло.
  const now = Date.now();
  for (let i=1; i<=4; i++) {
    a.tick(now + i*1000); b.tick(now + i*1000);
    flush();
    if (i < 3) assert.ok(link.open, 'короткий провал не меняет маршрут');
  }
  for (const net of [a,b]) {
    assert.equal(net.connection(bout,false).label, 'До организатора');
    assert.equal(net.deadline, 0);
    assert.deepEqual(net.errors, []);
  }
  a.play({ t:'frame', id, seq:12 }, true);
  b.play({ t:'keys', id, mask:8 });
  flush();
  assert.equal(b.frames.at(-1).seq, 12);
  assert.equal(viewer.frames.at(-1).seq, 12);
  assert.equal(a.keys.at(-1).mask, 8);
  assert.ok(bout.live && !bout.paused.some(Boolean));
});

test('После сна прямая пара успевает ответить без переключения маршрута', () => {
  const { host, flush, start } = network(4);
  const [a,b] = start(host.tree.match(0));
  const links = [a.direct,b.direct];
  for (const p of [a,b]) {
    p.lastTick = p.lastDirect = Date.now() - 60000;
    p.tick();
  }
  flush();
  for (const [i,p] of [a,b].entries()) {
    assert.equal(p.direct === links[i], true);
    assert.ok(p.direct.quality.rtt >= 0);
    assert.ok(p.lastDirect >= p.lastTick);
  }
});

function emptyLobby() {
  const net = network(4, 1, false);
  for (const guest of [...net.clients, net.viewer]) guest.command({t:'bye'});
  net.flush();
  assert.equal(net.host.links.size, 1);
  return net;
}

test('После потери регистрации до прихода гостей турнир снова доступен по тому же коду с теми же ботами', () => {
  const { host, flush, join } = emptyLobby();
  host.command({t:'bots', value:true});
  const old = host.peer, code = host.code, roster = JSON.stringify(host.tree.players);
  Object.assign(old, { destroyed:true, open:false });
  const now = Date.now();
  host.tick(now);
  assert.notEqual(host.peer, old);
  assert.equal(host.peer.id, old.id);
  assert.equal(host.code, code);
  old.emit('error', {type:'unavailable-id'});
  old.emit('open');
  assert.deepEqual(host.errors, []);
  assert.ok(host.deadline > now);
  flush();
  assert.equal(host.deadline, 0);
  assert.equal(JSON.stringify(host.tree.players), roster);
  const guest = join(2, code);
  assert.equal(host.links.size, 2);
  assert.ok(guest.state.me >= 0);
  assert.equal(guest.state.tree.players.filter(p => p.bot).length, 3);
});

test('Сон даёт время вернуть регистрацию пустого турнира, повторные ошибки не продлевают ожидание бесконечно', () => {
  const { host, flush } = emptyLobby();
  const fail = () => {
    Object.assign(host.peer, { destroyed:true, open:false });
    host.peer.emit('error', {type:'network'});
  };
  const now = Date.now();
  fail();
  assert.deepEqual(host.errors, []);
  host.tick(now);
  assert.equal(host.deadline, now + 20000);
  fail();
  host.tick(now + 44000);
  assert.equal(host.deadline, now + 64000);
  fail();
  host.tick(now + 65000);
  assert.equal(host.closed, true);
  assert.match(host.errors[0], /Не удалось/);
  flush();
  assert.equal(host.errors.length, 1);
});

test('Игрок после уничтожения PeerJS подключается под своим токеном и продолжает тот же бой', () => {
  const { host, start, flush } = network(4);
  const bout = host.tree.match(0), [player, other] = start(bout);
  const seat = player.state.me, token = player.profile.token, old = player.peer;
  player.control.close();
  player.direct?.close();
  flush();
  assert.ok(host.tree.players[seat].away);
  const deadline = player.deadline;
  Object.assign(old, { destroyed:true, open:false });
  player.tick();
  assert.notEqual(player.peer, old);
  assert.equal(player.deadline, deadline);
  old.emit('error', {type:'network'});
  flush();
  assert.equal(player.deadline, 0);
  assert.equal(player.state.me, seat);
  assert.equal(host.links.get(token).id, seat);
  assert.equal(host.links.size, 6);
  assert.equal(other.state.tree.players[seat].away, false);
  assert.equal(bout.live, true);
  assert.equal(player.myMatch.id, bout.id);
  assert.deepEqual(player.errors, []);
  player.play({t:'frame',id:bout.id,seq:7});
  flush();
  assert.equal(other.frames.at(-1).seq, 7);
});

test('Если закрытие канала запоздало, уничтоженный PeerJS не удерживает гостя до технического поражения', () => {
  const { host, start, flush } = network(4);
  const bout = host.tree.match(0), [,guest] = start(bout);
  const old = guest.peer, prior = guest.control;
  Object.assign(old, { destroyed:true, open:false });
  old.emit('error', {type:'network'});
  guest.tick();
  assert.deepEqual(guest.errors, []);
  assert.notEqual(guest.control, prior);
  flush();
  assert.equal(guest.deadline, 0);
  assert.equal(guest.state.me, bout.pair[1]);
  assert.ok(guest.control.open);
  assert.ok(guest.direct?.open, 'прямое соединение пары открывается заново');
  prior.emit('close');
  assert.equal(guest.deadline, 0);
});

test('Повторная потеря PeerJS не обновляет срок возвращения бойца', () => {
  const { host, start, flush } = network(4);
  const bout = host.tree.match(0), [player] = start(bout);
  player.control.close(); flush();
  const until = player.deadline;
  for (let t = until-2500; t < until; t+=1000) {
    player.lastTick = t-1000;
    Object.assign(player.peer, { destroyed:true, open:false });
    player.tick(t);
    assert.equal(player.deadline, until);
  }
  player.tick(until+100);
  assert.equal(player.closed, true);
  flush();
  assert.equal(player.errors.length, 1);
});

test('Потеря PeerJS организатора не уничтожает начатую сетку, места, паузу и выбор зрителя', () => {
  const { host, clients, viewer, start, flush } = network(4);
  const bout = host.tree.match(0), [a,b] = start(bout);
  viewer.command({t:'watch', id:bout.id});
  b.command({t:'pause', id:bout.id, value:true});
  flush();
  // Счёт ожидания зависит от часов, его проверяем отдельно.
  const rounds = () => JSON.stringify(host.tree.rounds, (k, v) => ['held','since'].includes(k) ? undefined : v);
  const old = host.peer, before = rounds();
  const seats = clients.map(p => p.state.me);
  Object.assign(old, { destroyed:true, open:false });
  old.emit('error', {type:'network'});
  assert.deepEqual(host.errors, []);
  host.tick();
  assert.notEqual(host.peer, old);
  assert.equal(host.peer.id, old.id);
  assert.ok(host.tree.players.every(p => p.away));
  flush();
  for (const net of [...clients,viewer]) net.tick();
  flush();
  assert.equal(host.links.size, 6);
  assert.deepEqual(clients.map(p => p.state.me), seats);
  assert.ok(host.tree.players.every(p => !p.away));
  assert.equal(viewer.state.watching, bout.id);
  assert.equal(rounds(), before);
  b.command({t:'pause', id:bout.id, value:false});
  flush();
  a.play({t:'frame',id:bout.id,seq:7}, true);
  flush();
  assert.equal(viewer.frames.at(-1).seq, 7);
  assert.equal(b.frames.at(-1).seq, 7);
});

test('При потере регистрации организатора отсчёт для уже отключённого игрока не начинается заново', () => {
  const { host, start, flush } = network(4);
  const bout = host.tree.match(0), [a,b] = start(bout);
  a.control.close(); flush();
  const member = host.links.get(a.profile.token);
  const now = Date.now();
  member.until = now + 2000;
  Object.assign(host.peer, { destroyed:true, open:false });
  host.tick(now);
  assert.ok(host.deadline > now);
  assert.equal(member.until, now + 2000);
  flush();
  b.tick(); flush();
  host.tick(now + 2100);
  assert.equal(bout.winner, b.state.me);
});

test('Отклонённая попытка вернуться к организатору не задерживает следующую на десять секунд', () => {
  const { host, clients:[guest], flush } = network(4);
  const seat = guest.state.me, connect = guest.peer.connect.bind(guest.peer);
  const pending = Object.assign(new EventEmitter(), { open:false, close() { this.closed = true; } });
  guest.control.close(); flush();
  const until = guest.deadline;
  guest.peer.connect = () => pending;
  guest.tick();
  guest.peer.emit('error', {type:'peer-unavailable'});
  assert.equal(pending.closed, true);
  assert.equal(guest.deadline, until);
  guest.peer.connect = connect;
  guest.tick(); flush();
  assert.ok(guest.control.open);
  assert.equal(guest.state.me, seat);
  assert.equal(host.tree.players[seat].away, false);
  assert.equal(guest.deadline, 0);
  pending.emit('close');
  guest.peer.emit('error', {type:'peer-unavailable'});
  assert.ok(guest.control.open, 'ошибка прямой пары не прерывает открытый канал сетки');
  assert.deepEqual(guest.errors, []);
});

test('При возврате в турнир быстро повторяем только попытку без ответа, а установку WebRTC не прерываем', () => {
  for (const answered of [false,true]) {
    const { clients:[guest], flush } = network(4);
    guest.control.close(); flush();
    const pending = Object.assign(new EventEmitter(), { open:false, close() { this.closed = true; },
      peerConnection:{ remoteDescription:answered ? {type:'answer'} : null } });
    guest.peer.connect = () => pending;
    guest.tick();
    const until = guest.deadline;
    guest.tick(guest.last + 1500);
    assert.equal(guest.control, pending);
    guest.tick(guest.last + 3000);
    assert.equal(guest.control, answered ? pending : null);
    assert.equal(guest.deadline, until);
  }
});

test('Поздний возврат до пробуждения таймера организатора не отменяет техническое поражение', () => {
  const { host, start, flush } = network(4);
  const bout = host.tree.match(0), [a,b] = start(bout);
  const seat = a.state.me;
  a.control.close(); flush();
  host.links.get(a.profile.token).until = Date.now() - 1;
  // Событие открытия канала попало в очередь раньше первой проверки таймера.
  a.tick(); flush();
  assert.equal(bout.winner, b.state.me);
  assert.equal(b.state.tree.rounds[0][0].winner, b.state.me);
  assert.equal(host.tree.players[seat].out, true);
  assert.ok(!host.links.has(a.profile.token));
  assert.match(a.errors[0], /зрителем/);
  host.tick(); flush();
  assert.equal(bout.winner, b.state.me);
});

test('До жеребьёвки участник с просроченным местом может заново занять свободное', () => {
  const { host, clients:[guest], flush } = network(4,2,false);
  guest.control.close(); flush();
  host.links.get(guest.profile.token).until = Date.now() - 1;
  guest.profile.name = 'Вернулся';
  guest.tick(); flush();
  assert.equal(host.tree.players[guest.state.me].name, 'Вернулся');
  assert.equal(host.tree.players.filter(p => p.bot).length, 2);
  assert.equal(host.tree.players.some(p => p.away), false);
  assert.deepEqual(guest.errors, []);
});

test('В ожидании жеребьёвки считаем подключённых зрителей, после неё только тех, кто открыл бой', () => {
  const { host, clients, viewer, flush, start, join } = network(4,4,false);
  // Организатор выбрал «Только смотреть», ещё один зритель вошёл по ссылке.
  for (const net of [host, viewer, ...clients]) {
    assert.equal(net.state.lobbyViewers, 2);
    assert.equal(net.state.viewers, 0);
    assert.equal(net.state.stream, false);
  }
  viewer.control.close(); flush();
  assert.equal(host.state.lobbyViewers, 1);
  viewer.tick(); flush();
  assert.equal(host.state.lobbyViewers, 2);
  const extra = join(null,host.code);
  assert.equal(host.state.lobbyViewers, 3);
  extra.close(); flush();
  assert.equal(host.state.lobbyViewers, 2);

  host.command({t:'start'}); flush();
  const match = host.tree.match(0);
  const [player] = start(match);
  assert.equal(player.state.lobbyViewers, undefined);
  assert.equal(player.state.viewers, 0);
  assert.equal(player.state.stream, false);
  viewer.command({t:'watch',id:match.id}); flush();
  assert.equal(player.state.viewers, 1);
  assert.equal(player.state.stream, true);
});

test('Заполнение сетки ботами не увеличивает число зрителей', () => {
  const {host, clients, flush} = network(32,2,false);
  assert.equal(clients[0].state.lobbyViewers, 2);
  host.command({t:'bots',value:false}); flush();
  assert.equal(clients[1].state.lobbyViewers, 2);
});

test('Места турнира меняются по этапам, финал во дворе, одинаково у всех', () => {
  const places = [16, 8, 4, 2, 1].map(n => Bracket.place(n));
  assert.deepEqual(places, ['station', 'yard', 'market', 'station', 'yard']);
});
