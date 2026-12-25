'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const src = fs.readFileSync(require.resolve('../js/relay-flow.js'),'utf8');
const { RelayFrames, RelayRoutes } = new Function(src + '\nreturn {RelayFrames,RelayRoutes}')();

test('Дельты независимы, при пропаже основы ждём ближайший полный снимок', () => {
  const send = new RelayFrames(), recv = new RelayFrames(), late = new RelayFrames();
  const row = [1,null,1,0,0,0,[10,20,'fight',0,1],[[1,2,3],[2,3,4]],Array(12).fill([10,100]),{x:10}];
  const push = (t,path=1) => JSON.parse(JSON.stringify(send.pack(row,t,path)));
  const first = push(0);
  assert.deepEqual(recv.unpack(first),row);
  row[2]++; row[7][0][2]++;
  const lost = push(34);
  assert.ok(JSON.stringify(lost).length < JSON.stringify(first).length*.65);
  row[2]++; row[7][0][2]--; row[9].x=0;
  const next = push(67);
  assert.deepEqual(recv.unpack(next),row);
  assert.equal(recv.unpack(lost),null);
  assert.equal(late.unpack(next),null);
  assert.deepEqual(late.unpack(push(510)),row);
  assert.equal(push(520,2).b,undefined);
  row[6][4]++;
  assert.equal(push(555,2).b,undefined);
});

test('Выбор узла учитывает задержку, частоту и устойчивость замеров',()=>{
  const routes=new RelayRoutes(), a={gap:0,ready:true}, b={gap:170,ready:true};
  const measure=(node,rtt,now)=>{
    routes.probe(node,now-rtt);
    routes.reply(node,now-rtt,now);
  };
  measure(a,170,1000);measure(b,100,1000);
  measure(a,170,2000);measure(b,100,2000);
  assert.equal(routes.best([a,b],a,2000),a);
  measure(a,850,3000);measure(b,110,3000);
  measure(a,900,4000);measure(b,120,4000);
  assert.equal(routes.best([a,b],a,4000),b);
  assert.equal(routes.best([a,b],b,4100),b);
  b.ready=false;
  assert.equal(routes.best([a,b],b,4200),a);
});

test('Изменение длины вложенных массивов и переходы между null и массивом',()=>{
  const send = new RelayFrames(), recv = new RelayFrames();
  const row = [1,null,1,0,0,0,[10,20,'fight',0,1],[[1,2,3],[2,3,4]],Array(12).fill([10,100]),null];
  for (const effect of [null,[0,1],[1],[],null]) {
    row[2]++;
    row[9]=effect;
    row[7][0].push(row[2]);
    const packet=send.pack(row,row[2]*34,1);
    const copy=recv.unpack(packet);
    assert.deepEqual(copy,row);
    copy[7][1][0]=200;
  }
});
