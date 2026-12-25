// Прямой путь и запасной узел открываются почти одновременно: связь не должна рваться по кругу.
// one(D, N, half): прямой канал открывается через D мс (half — насколько гость позже хозяина), узел отвечает через N мс.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('fs'),vm=require('vm'),EE=require('events'),path=require('path'),R=f=>fs.readFileSync(path.join(__dirname,'../js',f),'utf8');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function world(D,N,half,opt={}){const socks=new Set(),rooms=new Map();
 class WebSocket{constructor(u){this.url=u;this.bufferedAmount=0;socks.add(this);setTimeout(()=>this.onopen?.(),N)}close(){socks.delete(this)}
  push(b){const x=Uint8Array.from(b);setTimeout(()=>socks.has(this)&&this.onmessage?.({data:x.buffer}),60)}
  send(b){if(!socks.has(this))return;const t=b[0]>>4;let p=1;while(b[p++]&128);const y=b.subarray(p);if(t===1)this.push([32,2,0,0]);if(t===8){this.topic=Buffer.from(y.subarray(4,4+(y[2]<<8|y[3]))).toString();this.push([144,3,0,1,0])}if(t===12)this.push([208,0]);
   if(t===3){const q=Buffer.from(y.subarray(2,2+(y[0]<<8|y[1]))).toString();for(const s of socks)if(s.url===this.url&&s.topic===q)s.push(b)}}}
 class Conn extends EE{constructor(peer,m){super();Object.assign(this,{peer,metadata:m,serialization:'json',open:false,peerConnection:{remoteDescription:null,iceConnectionState:'checking'}});this.on('error',()=>{})}
  send(m){if(!this.open)throw Error('x');if(this.mute?.())return;const d=structuredClone(m),go=()=>{const o=this.other;if(o.shut)return;o.open?o.emit('data',d):setTimeout(go,20)};setTimeout(go,40)}close(){if(this.shut)return;this.shut=true;this.open=false;setTimeout(()=>this.other?.close(),40);this.emit('close')}}
 class Peer extends EE{constructor(id){super();this.on('error',()=>{});this.id=id;setTimeout(()=>{this.open=true;rooms.set(id,this);this.emit('open')},200)}
  connect(id,o){const c=new Conn(id,o.metadata),h=new Conn(this.id,o.metadata);c.other=h;h.other=c;setTimeout(()=>{rooms.get(id)?.emit('connection',h);c.peerConnection.remoteDescription=h.peerConnection.remoteDescription={}},150);setTimeout(()=>{if(h.shut)return;h.open=true;h.emit('open')},D+Math.max(0,-half));setTimeout(()=>{if(c.shut)return;c.open=true;c.emit('open')},D+Math.max(0,half));if(opt.dies){const t=Date.now();c.mute=h.mute=()=>Date.now()-t>opt.dies}return c}
  reconnect(){}destroy(){this.destroyed=true;this.open=false;rooms.delete(this.id)}}
 return()=>{const box=vm.createContext({console:{error(){} },crypto,TextEncoder,TextDecoder,setTimeout,clearTimeout,setInterval,clearInterval,performance,WebSocket,Peer,BUFFS:{},PK:[],ITEMS:{},Uint8Array,location:{href:'https://x/'}});return vm.runInContext(['peer-start','quality','frame-codec','relay-flow','relay','online'].map(f=>R(f+'.js').replace("'use strict';",'')).join('\n').replace(/if \(typeof Peer === 'function'[^\n]*/,"globalThis.Peer=withRelay(Peer);")+';PeerRoom',box)}}
async function one(D,N,half,T=14000,opt){const mk=world(D,N,half,opt),log=[],t0=Date.now(),room=(who,code)=>{const P=mk();const r=new P(code,{invite(){},message(){},ping(){},progress(){},ready(){log.push(who+' на связи '+(Date.now()-t0))},wait(){log.push(who+' ОБРЫВ '+(Date.now()-t0))},fail(e){log.push(who+' ОТКАЗ '+e)}});r.open();return r};
 const h=room('хозяин','');await wait(N+500);const g=room('гость',h.code);await wait(T);const res=log.filter(x=>/ОБРЫВ|ОТКАЗ/.test(x)).length;h.close(false);g.close(false);return{D,N,half,res,log}}

const drops=(r,who)=>r.log.filter(x=>x.startsWith(who+' ОБРЫВ')||x.includes('ОТКАЗ')).length;
test('Прямая связь открылась сразу после стука через узел: на выборе бойца обрывов нет', async () => {
  const cases=[[1000,300,0],[3600,300,0],[3600,300,150],[3900,300,0],[3900,300,-150],[4500,1200,0],[4500,1200,150],[4800,1200,0],[5500,1200,0]];
  for (const r of await Promise.all(cases.map(([d,n,h])=>one(d,n,h,9000)))) {
    assert.equal(r.res, 0, `прямой ${r.D}, узел ${r.N}, разница ${r.half}: ${r.log.join(' | ')}`);
    assert.equal(r.log.length, 2, r.log.join(' | '));
  }
});
test('Прямой путь заглох вскоре после входа: один обрыв, дальше связь держит узел', async () => {
  const r=await one(800,300,0,20000,{dies:3000});
  assert.deepEqual([drops(r,'хозяин'),drops(r,'гость')],[1,1],r.log.join(' | '));
  assert.match(r.log.at(-1),/на связи/);
});
