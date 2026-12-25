// Весь звук синтезируется на лету через WebAudio.
'use strict';

const Snd = {
  ctx: null, live: false, level: 'on', drunk: 0, step: 0, next: 0,
  tune: 'yard', rush: false, tuned: 'yard', // что играть, торопиться ли, что играет сейчас
  LEVELS: { on: 'весь', effects: 'без музыки', off: 'выключен' },
  // Создание AudioContext подвешивает страницу на 0,2 с и дольше, поэтому оно идёт при загрузке, а не по первому нажатию.
  warm() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const a = this.ctx = new AC();
    this.master = a.createGain(); this.master.gain.value = this.level === 'off' ? 0 : .8;
    const comp = a.createDynamicsCompressor(); this.master.connect(comp); comp.connect(a.destination);
    this.sfx = a.createGain(); this.sfx.gain.value = .9; this.sfx.connect(this.master);
    this.music = a.createGain(); this.music.gain.value = .2;
    this.lp = a.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 5200; this.music.connect(this.lp); this.lp.connect(this.master);
    // «пьяный» детюн музыки
    this.lfo = a.createOscillator(); this.lfo.frequency.value = .45; this.lfoG = a.createGain(); this.lfoG.gain.value = 0; this.lfo.connect(this.lfoG);
    const n = a.sampleRate; this.nb = a.createBuffer(1, n, n); const d = this.nb.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  },
  // Браузер свёрнут или открыта другая вкладка: останавливаем музыку и звуки, при возврате продолжаем с того же места.
  hide(away) {
    this.away = away;
    if (!this.live) return;
    const done = away ? this.ctx.suspend() : this.ctx.resume();
    done?.catch?.(() => { /* телефон вернёт звук по первому нажатию */ });
  },
  init() {
    this.warm(); if (!this.ctx) return;
    if (!this.away) this.ctx.resume(); if (this.live) return;
    this.live = true; this.lfo.start(); this.next = this.ctx.currentTime + .1;
    setInterval(() => this.tick(), 40);
  },
  setLevel(v) { this.level = v; if (this.ctx) this.master.gain.setTargetAtTime(v === 'off' ? 0 : .8, this.ctx.currentTime, .02); },
  nextLevel() { const all = Object.keys(this.LEVELS); return all[(all.indexOf(this.level) + 1) % all.length]; },
  // раньше хранилось только «выключен»
  restore(level, muted) { return Object.hasOwn(this.LEVELS, level ?? '') ? level : muted ? 'off' : 'on'; },
  noise(dur, freq, q, vol, type = 'bandpass', sweep, dest, at) {
    const a = this.ctx; if (!a) return; const t = at || a.currentTime;
    const s = a.createBufferSource(); s.buffer = this.nb; s.loop = true;
    const f = a.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur); f.Q.value = q;
    const g = a.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || this.sfx); s.start(t, Math.random() * .8); s.stop(t + dur + .02);
  },
  tone(type, f0, f1, dur, vol, at, dest, mus) {
    const a = this.ctx; if (!a) return; const t = at || a.currentTime;
    const o = a.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur);
    const g = a.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    if (mus) this.lfoG.connect(o.detune);
    o.connect(g); g.connect(dest || this.sfx); o.start(t); o.stop(t + dur + .02);
  },
  play(n) {
    if (this.events) this.events.push(n);
    const a = this.ctx; if (!this.live || a.state !== 'running') return; const t = a.currentTime, r = .92 + Math.random() * .16;
    switch (n) {
      case 'whoosh': this.noise(.16, 900 * r, 1.2, .28, 'bandpass', 2600); break;
      case 'bigwhoosh': this.noise(.3, 420 * r, 1, .5, 'bandpass', 1900); break;
      case 'hit': this.tone('sine', 190 * r, 60, .13, .8); this.noise(.07, 1700 * r, .8, .6); break;
      case 'heavy': this.tone('sine', 150 * r, 34, .3, 1.1); this.noise(.16, 850 * r, .6, .95); this.tone('square', 90, 40, .1, .2); break;
      case 'block': this.noise(.08, 520, 2, .7); this.tone('triangle', 240 * r, 150, .08, .4); break;
      case 'parry': this.tone('triangle', 1250, 1240, .5, .4); this.tone('sine', 1880, 1870, .7, .25); break;
      case 'clang': for (const f of [523, 1187, 1723, 2650]) this.tone('square', f * r, f * r * .995, .3, .09); this.tone('sine', 160, 50, .16, .8); break;
      case 'slap': this.noise(.06, 1500 * r, .9, .9); this.noise(.12, 480 * r, 1.4, .6, 'bandpass', 220); this.tone('sine', 210 * r, 90, .08, .5); break;
      case 'wood': this.noise(.07, 1100, 3, .9); this.tone('triangle', 330 * r, 120, .1, .7); break;
      case 'glass': for (let i = 0; i < 9; i++) this.tone('sine', 2200 + Math.random() * 4200, 2000 + Math.random() * 3000, .1 + Math.random() * .26, .13, t + Math.random() * .15); this.noise(.28, 5200, .7, .6, 'highpass'); break;
      case 'gulp': for (let i = 0; i < 3; i++) this.tone('sine', 230, 440, .09, .5, t + i * .17); break;
      case 'burp': { const o = a.createOscillator(), g = a.createGain(), l = a.createOscillator(), lg = a.createGain(), f = a.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(96, t); o.frequency.linearRampToValueAtTime(58, t + .75); l.frequency.value = 27; lg.gain.value = 26; l.connect(lg); lg.connect(o.frequency); f.type = 'lowpass'; f.frequency.setValueAtTime(420, t); f.frequency.linearRampToValueAtTime(900, t + .3); f.Q.value = 5; g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(.7, t + .06); g.gain.setValueAtTime(.7, t + .55); g.gain.exponentialRampToValueAtTime(.001, t + .8); o.connect(f); f.connect(g); g.connect(this.sfx); o.start(t); l.start(t); o.stop(t + .85); l.stop(t + .85); break; }
      case 'hic': this.tone('triangle', 260, 760, .08, .5); this.noise(.03, 1500, 2, .3); break;
      case 'thud': this.tone('sine', 95, 32, .24, 1); this.noise(.12, 260, .8, .6); break;
      case 'pick': this.tone('triangle', 420, 640, .07, .35); break;
      case 'jump': this.noise(.1, 520, 1, .22, 'bandpass', 1100); break;
      case 'dodge': this.noise(.24, 700, 1.4, .34, 'bandpass', 260); break;
      case 'gong': for (const [f, v] of [[98, .8], [147, .4], [233, .3], [311, .2], [467, .13]]) this.tone('sine', f, f * .985, 2.4, v * .7); this.noise(.5, 1900, .5, .22); break;
      case 'ui': this.tone('triangle', 520, 520, .06, .22); break;
      case 'ok': this.tone('triangle', 520, 520, .07, .3); this.tone('triangle', 780, 780, .12, .3, t + .07); break;
      case 'buff': [523, 659, 784].forEach((f, i) => this.tone('triangle', f, f, .16, .25, t + i * .06)); break;
      case 'zap': this.tone('sawtooth', 100, 96, .5, .4); this.tone('square', 50, 50, .55, .3); for (let i = 0; i < 7; i++) this.noise(.05, 3200 + Math.random() * 3000, 1.5, .5, 'bandpass', 0, null, t + i * .07); break;
      case 'cheer': this.noise(1.8, 1100, .6, .5, 'bandpass', 1700); [523, 659, 784, 1046].forEach((f, i) => { this.tone('square', f, f, .28, .16, t + i * .14); this.tone('triangle', f / 2, f / 2, .3, .3, t + i * .14); }); break;
      case 'fart': this.tone('sawtooth', 120 * r, 62, .34, .4); this.tone('square', 74 * r, 48, .3, .22); this.noise(.3, 300, 2, .5, 'bandpass', 160); break;
      case 'putt': this.tone('sawtooth', (78 + Math.random() * 46), 54, .1, .26); this.noise(.1, 420 * r, 1.6, .3, 'bandpass', 220); break;
      case 'puke': this.tone('sawtooth', 210 * r, 92, .34, .24); this.noise(.36, 760 * r, 1.4, .6, 'bandpass', 340); this.tone('sine', 300, 130, .2, .3, t + .06); break;
      case 'splat': this.noise(.09, 620 * r, 1.4, .5, 'bandpass', 260); this.tone('sine', 260 * r, 90, .08, .35); break;
      case 'yuck': for (let i = 0; i < 4; i++) this.tone('sine', 120 + Math.random() * 90, 210 + Math.random() * 120, .1, .5, t + i * .11); this.tone('sawtooth', 180, 80, .4, .2, t + .3); break;
      case 'train': this.noise(3.4, 240, .7, .5, 'lowpass', 120); for (let i = 0; i < 9; i++) for (const d of [0, .13]) this.tone('sine', 88, 46, .09, .4, t + .2 + i * .36 + d); break;
      case 'snore': this.noise(.7, 190, 4, .9, 'bandpass', 330); break;
    }
  },
  // Мелодии по восемь тактов: бас, минор или мажор, ноты в полутонах от «до» (0 — тишина)
  TUNES: {
    yard: { // дворовый марш: «ум-па» в ля-миноре и пентатоника
      root: [110, 110, 146.8, 110, 87.3, 98, 82.4, 110], minor: [1, 1, 1, 1, 0, 0, 0, 1], mel: [
        [9, 0, 12, 0, 14, 0, 12, 9, 7, 0, 9, 0, 0, 0, 0, 0], [7, 0, 9, 0, 12, 0, 9, 7, 4, 0, 2, 0, 4, 0, 0, 0],
        [14, 0, 14, 16, 14, 0, 12, 0, 9, 0, 12, 0, 14, 0, 0, 0], [16, 0, 14, 12, 9, 0, 7, 0, 9, 0, 0, 0, 0, 0, 0, 0],
        [12, 0, 12, 0, 16, 0, 14, 12, 9, 0, 0, 0, 7, 0, 9, 0], [14, 0, 14, 0, 19, 0, 16, 14, 12, 0, 0, 0, 14, 0, 0, 0],
        [16, 0, 0, 14, 12, 0, 11, 0, 8, 0, 11, 0, 16, 0, 0, 0], [9, 0, 12, 9, 7, 0, 4, 0, 9, 0, 0, 0, 0, 0, 0, 0]] },
    station: { // платформа: ре минор, перестук на две доли
      root: [73.4, 73.4, 98, 73.4, 116.5, 87.3, 110, 73.4], minor: [1, 1, 1, 1, 0, 0, 0, 1], mel: [
        [2, 2, 0, 5, 2, 2, 0, 9, 7, 0, 5, 0, 2, 0, 0, 0], [2, 2, 0, 5, 7, 7, 0, 5, 9, 0, 0, 0, 0, 0, 0, 0],
        [10, 10, 0, 9, 7, 7, 0, 5, 7, 0, 9, 0, 10, 0, 0, 0], [9, 9, 0, 7, 5, 5, 0, 4, 2, 0, 0, 0, 0, 0, 0, 0],
        [14, 0, 0, 12, 10, 0, 0, 9, 10, 0, 12, 0, 14, 0, 0, 0], [12, 0, 0, 10, 9, 0, 0, 7, 5, 0, 7, 0, 9, 0, 0, 0],
        [9, 9, 0, 13, 9, 9, 0, 13, 16, 0, 13, 0, 9, 0, 0, 0], [14, 0, 9, 0, 5, 0, 9, 0, 2, 0, 0, 0, 0, 0, 0, 0]] },
    market: { // рынок: бойкий до мажор
      root: [130.8, 130.8, 87.3, 98, 130.8, 110, 98, 130.8], minor: [0, 0, 0, 0, 0, 1, 0, 0], mel: [
        [12, 0, 16, 0, 19, 0, 16, 0, 12, 0, 16, 0, 7, 0, 0, 0], [12, 0, 16, 0, 19, 0, 21, 19, 16, 0, 0, 0, 0, 0, 0, 0],
        [17, 0, 17, 0, 21, 0, 17, 0, 14, 0, 17, 0, 9, 0, 0, 0], [14, 0, 14, 0, 19, 0, 17, 14, 11, 0, 0, 0, 7, 0, 0, 0],
        [12, 12, 0, 12, 16, 0, 12, 0, 19, 0, 16, 0, 12, 0, 0, 0], [9, 9, 0, 9, 12, 0, 9, 0, 16, 0, 12, 0, 9, 0, 0, 0],
        [11, 0, 14, 0, 17, 0, 14, 0, 19, 0, 17, 0, 14, 0, 11, 0], [12, 0, 7, 0, 4, 0, 7, 0, 12, 0, 0, 0, 0, 0, 0, 0]] },
    cop: { // участковый: тяжёлый шаг в ми миноре
      root: [82.4, 82.4, 82.4, 73.4, 65.4, 65.4, 61.7, 82.4], minor: [1, 1, 1, 0, 0, 0, 0, 1], mel: [
        [4, 0, 0, 0, 4, 0, 0, 0, 7, 0, 6, 0, 4, 0, 0, 0], [4, 0, 0, 0, 4, 0, 0, 0, 11, 0, 10, 0, 11, 0, 0, 0],
        [16, 0, 0, 0, 14, 0, 0, 0, 11, 0, 7, 0, 4, 0, 0, 0], [6, 0, 6, 0, 9, 0, 6, 0, 2, 0, 0, 0, 0, 0, 0, 0],
        [7, 0, 0, 7, 7, 0, 4, 0, 7, 0, 0, 7, 12, 0, 0, 0], [11, 0, 0, 11, 11, 0, 7, 0, 4, 0, 7, 0, 12, 0, 0, 0],
        [11, 0, 10, 0, 11, 0, 15, 0, 18, 0, 15, 0, 11, 0, 0, 0], [16, 0, 11, 0, 7, 0, 6, 0, 4, 0, 0, 0, 4, 0, 0, 0]] }
  },
  tick() {
    const a = this.ctx; if (!a || a.state !== 'running' || this.level !== 'on') return;
    if (this.tuned !== this.tune) { this.tuned = this.tune; this.step = 0; }
    const T = this.TUNES[this.tuned];
    if (this.next < a.currentTime - .5) this.next = a.currentTime + .05;
    const d = clamp(this.drunk / 4, 0, 1);
    this.lfoG.gain.value = d * 85; this.lp.frequency.value = lerp(5200, 1500, d);
    while (this.next < a.currentTime + .14) {
      const s = this.step++, t = this.next, i = s % 16, bar = (s / 16 | 0) % 8, D = this.music;
      const root = T.root[bar], minor = T.minor[bar];
      if (i % 8 === 0) { this.tone('triangle', root, root, .3, .95, t, D, 1); this.tone('sine', 120, 42, .12, 1, t, D); }
      if (i % 8 === 4) { this.tone('triangle', root * .75, root * .75, .26, .8, t, D, 1); this.noise(.1, 1700, .8, .5, 'bandpass', 0, D, t); }
      if (i % 4 === 2) for (const k of [2, minor ? 2.378 : 2.52, 3]) this.tone('sawtooth', root * k, root * k, .12, .12, t, D, 1);
      if (i % 2 === 0) this.noise(.03, 7600, 1, .14, 'highpass', 0, D, t);
      const mel = T.mel[bar][i];
      if (mel && (s / 128 | 0) % 3 !== 2) { const f = 261.63 * Math.pow(2, mel / 12); this.tone('square', f, f, .2, .15, t, D, 1); this.tone('triangle', f * 2, f * 2, .16, .14, t, D, 1); }
      this.next += (this.rush ? .108 : .128) * (1 + d * .16 * Math.sin(s * .4)) * (s % 2 ? .92 : 1.08);
    }
  }
};
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => Snd.hide(document.hidden));
