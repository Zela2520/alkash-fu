const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const code = fs.readFileSync(path.join(__dirname, '../js/sound.js'), 'utf8');
function load() {
  const seen = { contexts: 0, resumed: 0, started: 0, timers: [], at: [], tones: [], ctx: null };
  const param = () => ({ value: 0, setValueAtTime(v) { this.f0 = v; }, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime(v) { this.value = v; } });
  const node = () => ({ gain: param(), frequency: param(), detune: param(), Q: param(), connect() {}, stop() {}, start(t) { seen.started++; seen.at.push(t); if (this.frequency.f0) seen.tones.push(this.frequency.f0); } });
  class AudioContext {
    constructor() { seen.contexts++; seen.ctx = this; this.state = 'running'; this.currentTime = 1; this.sampleRate = 8; }
    resume() { seen.resumed++; this.state = 'running'; }
    suspend() { this.state = 'suspended'; }
    createBuffer() { return { getChannelData: () => new Float32Array(8) }; }
  }
  for (const n of ['Gain','DynamicsCompressor','BiquadFilter','Oscillator','BufferSource']) AudioContext.prototype['create' + n] = node;
  const context = vm.createContext({ setInterval: fn => seen.timers.push(fn), clamp: (v,a,b) => Math.min(b, Math.max(a, v)), lerp: (a,b,k) => a + (b - a) * k });
  context.window = { AudioContext };
  return { seen, Snd: vm.runInContext(code + ';Snd', context) };
}

test('Звук готовится заранее, но до первого нажатия молчит', () => {
  const { seen, Snd } = load();
  Snd.warm(); Snd.warm();
  Snd.play('hit'); seen.timers.forEach(fn => fn());
  assert.deepEqual([seen.contexts, seen.started, seen.resumed], [1, 0, 0]);
});

test('Первое нажатие включает готовый звук и музыку один раз', () => {
  const { seen, Snd } = load();
  Snd.warm(); Snd.init(); Snd.init();
  assert.deepEqual([seen.contexts, seen.resumed, seen.timers.length], [1, 2, 1]);
  const before = seen.started;
  Snd.play('hit'); seen.timers[0]();
  assert.ok(seen.started > before + 2);
});

test('Нажатие раньше подготовки тоже включает звук', () => {
  const { seen, Snd } = load();
  Snd.init(); Snd.play('hit');
  assert.equal(seen.contexts, 1);
  assert.ok(seen.started > 1);
});

// ноты мелодии за несколько секунд
const listen = ({ seen, Snd }, secs = 3) => { seen.tones = []; const from = Snd.step; for (let i = 0; i < secs * 25; i++) { seen.ctx.currentTime += .04; seen.timers[0](); } return { notes: seen.tones, steps: Snd.step - from }; };

test('Звук: весь, без музыки, выключен и снова весь', () => {
  const s = load(), { seen, Snd } = s; Snd.init();
  assert.equal(Snd.level, 'on'); assert.ok(listen(s).notes.length > 20);
  Snd.setLevel(Snd.nextLevel()); assert.equal(Snd.level, 'effects'); assert.equal(listen(s).notes.length, 0);
  const before = seen.started; Snd.play('hit'); assert.ok(seen.started > before, 'удары слышно'); assert.ok(Snd.master.gain.value > 0);
  Snd.setLevel(Snd.nextLevel()); assert.equal(Snd.level, 'off'); assert.equal(Snd.master.gain.value, 0);
  Snd.setLevel(Snd.nextLevel()); assert.ok(Snd.master.gain.value > 0); assert.ok(listen(s).notes.length > 20);
});

test('Прежняя настройка «выключен» и мусор в сохранении понятны', () => {
  const { Snd } = load();
  assert.deepEqual([[null, true], [null, false], ['effects', true], ['ерунда', false]].map(a => Snd.restore(...a)), ['off', 'on', 'effects', 'on']);
});

test('У двора, платформы и участкового разная музыка, под конец раунда быстрее', () => {
  const s = load(), { Snd } = s; Snd.init(); const tunes = {};
  for (const name of ['yard', 'station', 'cop']) { Snd.tune = name; listen(s, .3); tunes[name] = listen(s, 4).notes.join(); }
  assert.equal(new Set(Object.values(tunes)).size, 3);
  for (const t of Object.values(Snd.TUNES)) { assert.equal(t.root.length, 8); assert.equal(t.minor.length, 8); assert.equal(t.mel.length, 8); assert.ok(t.mel.every(b => b.length === 16)); }
  const calm = listen(s, 10).steps; Snd.rush = true; assert.ok(listen(s, 10).steps > calm * 1.12);
});

test('Свёрнутый браузер молчит, при возврате музыка продолжается', () => {
  const { seen, Snd } = load();
  Snd.warm(); Snd.hide(true); Snd.hide(false);
  assert.equal(seen.resumed, 0, 'до первого нажатия звук не включаем');
  Snd.init(); Snd.hide(true);
  assert.equal(seen.ctx.state, 'suspended');
  const quiet = seen.started;
  Snd.init(); Snd.play('hit'); seen.timers[0]();
  assert.deepEqual([seen.ctx.state, seen.started], ['suspended', quiet]);
  Snd.hide(false); seen.timers[0]();
  assert.equal(seen.ctx.state, 'running');
  assert.ok(seen.started > quiet);
});
