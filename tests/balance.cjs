// Воспроизводимые матчи до двух побед. Например, node tests/balance.cjs 50
// запускает по 50 матчей для каждого персонажа, в обоих углах один и тот же бот.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const src = ['art','world','fighter','game'].map(file =>
  fs.readFileSync(path.join(__dirname, '../js', file + '.js'), 'utf8')).join('\n');
const games = Number(process.argv[2] || 50);
// Третий аргумент — номера бойцов через запятую, чтобы считать части параллельно.
const only = process.argv[3]?.split(',').map(Number);
assert.ok(Number.isInteger(games) && games > 0);
let seed, tick, pending;
const math = Object.create(Math);
math.random = () => {
  seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
const schedule = (fn, ms) => pending.push({fn, at:tick + Math.ceil(ms * .06)});
const { G, bot, CHARS } = new Function('Math','setTimeout','Snd','matchMedia',src +
  '\nStage.granny = {say:"",t:0}; return {G,bot,CHARS};')(math,schedule,{play(){}},()=>({}));
const wins = [0,0];
for (const [id,ch] of CHARS.entries()) {
  if (only && !only.includes(id)) continue;
  const count = [0,0];
  for (let i=0; i<games; i++) {
    seed = 1234567 + id * 100000 + i;
    pending = [];
    G.time = 0;
    G.start({mode:'duo',p1:id,p2:id});
    for (const f of G.f) { f.ch = ch; f.read = bot(1); }
    for (tick=0; G.phase !== 'over'; tick++) {
      if (tick >= 60000) throw Error('Матч не завершён');
      while (pending[0]?.at <= tick) pending.shift().fn();
      G.step(1/60);
    }
    count[G.winner.side]++;
    wins[G.winner.side]++;
  }
  console.log(ch.name, ...count);
}
console.log('Побед слева и справа', ...wins);
