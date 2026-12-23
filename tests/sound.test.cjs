const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const code = fs.readFileSync(path.join(__dirname, '../js/sound.js'), 'utf8');
function load() {
  const seen = { contexts: 0, resumed: 0, started: 0, timers: [] };
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
  const node = () => ({ gain: param(), frequency: param(), detune: param(), Q: param(), connect() {}, stop() {}, start() { seen.started++; } });
  class AudioContext {
    constructor() { seen.contexts++; this.state = 'running'; this.currentTime = 1; this.sampleRate = 8; }
    resume() { seen.resumed++; }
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
