// Компактный формат v1. Каждый снимок самодостаточен, потеря предыдущего
// не мешает декодированию. Словарь предметов фиксирован для обеих сторон.
'use strict';
const FrameCodec = (() => {
  const items = ['beer','wine','vodka','samogon','brine','rebar','branch','brick','jet','cane','rose'];
  const defaults = [0,0,1,'idle',0,0,0,100,0,0,0,0,0,0,0,'n',0,0,0,0,45,'',0,0,null,null,0];
  const basePose = PK.map(k => POSE.guard[k]);
  const precision = PK.map(k => /[xy]$/i.test(k) ? 10 : 1000);

  // Первый элемент — битовая маска полей, отличающихся от стандартных.
  function pack(values, base) {
    const out = [0];
    values.forEach((v,i) => {
      if ((v ?? null) !== base[i]) {
        out[0] |= 1 << i;
        out.push(v);
      }
    });
    return out;
  }
  function unpack(row, base) {
    let n = 1;
    return base.map((v,i) => row[0] & (1 << i) ? row[n++] : v);
  }
  function fighter(f) {
    const pose = f.pose.map((x,i) => Math.round((x - basePose[i]) * precision[i]));
    const out = [pack(f.data,defaults), pack(pose,zeroPose), f.stats, f.buffs, f.move, f.item, f.fuel, f.line];
    if (!f.stats.some(Boolean)) out[2] = null;
    if (!f.buffs.some(Boolean)) out[3] = null;
    while (out.at(-1) == null) out.pop();
    return out;
  }
  const zeroPose = basePose.map(() => 0);
  function expand([data,pose,stats,buffs,move,item,fuel,line]) {
    return { data:unpack(data,defaults), pose:unpack(pose,zeroPose).map((x,i) => basePose[i]+x/precision[i]),
      stats:stats || [0,0,0,0,0,0], buffs:buffs || [], move,item,fuel,line };
  }
  function item(row) {
    const [type,x,y,rot,bag,rest] = row, id = items.indexOf(type);
    if (id < 0 || !rest || y || bag || row.length !== 6) return row;
    return rot ? [id,Math.round(x*10),rot] : [id,Math.round(x*10)];
  }
  // Положение бойцов между снимками: [время, x, y, сторона, поза, x, y, сторона, поза]
  function motion(f) {
    return [f.game[0], ...f.fighters.flatMap(({data:[x,y,dir],pose}) =>
      [Math.round(x*10)/10,Math.round(y*10)/10,dir,pack(pose.map((v,i) => Math.round((v-basePose[i])*precision[i])),zeroPose)])];
  }
  function moment([time,...v]) {
    const one = n => ({ x:clamp(v[n],-ARENA,ARENA),y:clamp(v[n+1],-900,0),dir:v[n+2] === -1 ? -1 : 1,
      pose:Object.fromEntries(unpack(v[n+3],zeroPose).map((k,i) => [PK[i],basePose[i]+k/precision[i]])) });
    const f = [one(0),one(4)];
    if (![time,...f.flatMap(o => [o.x,o.y,...Object.values(o.pose)])].every(Number.isFinite)) throw Error('motion');
    return { time,f };
  }
  function encode(f) {
    const out = [1,f.wire,f.seq,f.id,f.ack,(f.direct?1:0)|(f.broadcast?2:0),f.game,
      f.fighters.map(fighter),f.items.map(item),f.sounds,f.parts,f.pops,f.clouds,f.puke,f.granny,f.win,f.motion];
    if (!f.granny?.say || f.granny.t <= 0) out[14] = null;
    while (out.length > 9 && (out.at(-1) == null || out.at(-1).length === 0)) out.pop();
    return out;
  }
  function decode(row) {
    const [version,wire,seq,id,ack,flags,game,pair,ground,sounds,parts,pops,clouds,puke,granny,win,motion] = row;
    if (version !== 1 || pair.length !== 2 || !Array.isArray(game)) throw Error('frame version');
    return { t:'frame',wire,seq,id,ack,direct:!!(flags&1),broadcast:!!(flags&2),game,
      fighters:pair.map(expand), items:ground.map(r=>typeof r[0] === 'number' ?
        [items[r[0]],r[1]/10,0,r[2] || 0,null,true] : r),
      sounds:sounds || [], parts:parts || [], pops:pops || [], clouds:clouds || [], puke:puke || [],
      granny:granny || {say:'',t:0},win,motion };
  }
  return {encode,decode,motion,moment};
})();
