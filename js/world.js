// Предметы (бутылки, оружие) и декорации двора.
'use strict';

const DISPLAY = '"Russo One", Impact, sans-serif';
const GROUND = 600;          // y земли в мире
const ARENA = 800;           // боец ходит в пределах ±ARENA

/* ---------- предметы ----------
   bac — промилле за глоток, heal — здоровье, buff — бонус,
   dmg — урон удара, thr — урон броска, dur — сколько ударов выдержит, reach — добавка к длине */
const ITEMS = {
  beer: { name: 'Пиво', drink: true, bac: .45, heal: 10, buff: 'stam', time: .75, dmg: 9, thr: 13, dur: 2, len: 60, glass: '#7a4418', liq: '#c98a2a', label: '#e8b23a', bottle: true, reach: 22 },
  wine: { name: 'Портвейн', drink: true, bac: .8, heal: 8, buff: 'fast', time: .95, dmg: 10, thr: 14, dur: 2, len: 68, glass: '#2f4a34', liq: '#6d1532', label: '#c94a4a', bottle: true, reach: 24 },
  vodka: { name: 'Водка', drink: true, bac: 1.1, heal: 6, buff: 'pow', time: .95, dmg: 10, thr: 15, dur: 2, len: 66, glass: '#a9cdd6', liq: '#dff1f2', label: '#2f6fb8', bottle: true, reach: 24 },
  samogon: { name: 'Самогон', drink: true, bac: 1.6, heal: 5, buff: 'armor', time: 1.15, dmg: 13, thr: 19, dur: 1, len: 54, glass: '#b7c9b5', liq: '#e2e4c0', label: '#e8dcb8', jar: true, reach: 14 },
  brine: { name: 'Рассол', drink: true, bac: -2.2, heal: 8, buff: null, time: .9, dmg: 13, thr: 19, dur: 1, len: 54, glass: '#9fbf7a', liq: '#a9bd4e', label: '#f1efe2', jar: true, reach: 14 },
  rose: { name: 'Розочка', dmg: 12, thr: 14, dur: 5, len: 34, stab: true, bleed: true, reach: 16, chip: '#2f6b45' },
  rebar: { name: 'Арматура', dmg: 13, thr: 17, dur: 7, len: 112, reach: 62, slow: 1.15, snd: 'clang' },
  branch: { name: 'Ветка', dmg: 10, thr: 10, dur: 5, len: 122, reach: 68, slow: 1.05, chip: '#6e4a33', snd: 'wood' },
  fish: { name: 'Мороженая щука', dmg: 10, thr: 13, dur: 5, len: 108, reach: 58, slow: 1.05, chip: '#8fa9b4', snd: 'slap', slap: true }, // выбивает вещь из рук
  umbrella: { name: 'Забытый зонт', dmg: 8.5, thr: 10, dur: 6, len: 110, reach: 66, chip: '#2f4f7a', shield: true }, // блок под ним вдвое дешевле
  cane: { name: 'Клюка', dmg: 9.5, thr: 12, dur: 999, len: 96, reach: 44, slow: 1.05 },
  rod: { name: 'Спиннинг', dmg: 5, thr: 5, dur: 99, len: 100, reach: 0 },
  brick: { name: 'Кирпич', dmg: 15, thr: 24, dur: 4, len: 34, reach: 8, slow: 1.1 },
  jet: { name: 'Пердоранец', wear: true, dmg: 0, thr: 0, dur: 1, len: 0, reach: 0 } // надевается на спину, руки свободны
};
const BUFFS = {
  stam: { name: 'Второе дыхание', text: 'Силы восстановлены', col: '#f0b83c' },
  fast: { name: 'Кураж', text: 'Скорость +25%', col: '#e2577a', time: 9 },
  pow: { name: 'Дурь', text: 'Урон +35%', col: '#7cc4ee', time: 9 },
  armor: { name: 'Анестезия', text: 'Урон по тебе −35%', col: '#cfe08a', time: 9 }
};

// Моча вместо бухла. Каждая выпитая бутылка добавляет 1 к «жадности», за GREED_T секунд единица выветривается.
// Первая бутылка и редкие глотки безопасны, дальше риск растёт до потолка.
const GREED_T = 13, SICK_T = 5, FUEL = 5;
const pissRisk = g => clamp((g - .3) * .32, 0, .6);

// Ранец: баллон с горохом, ремни и два сопла. (0,0) — середина спины, сопла внизу
function drawJet(c, glow) {
  c.save(); c.lineJoin = c.lineCap = 'round';
  const body = () => { c.beginPath(); c.roundRect(-17, -30, 34, 52, 14); };
  if (glow) { body(); c.strokeStyle = glow; c.lineWidth = 13; c.stroke(); }
  for (const x of [-10, 10]) { c.beginPath(); c.moveTo(x - 4, 18); c.lineTo(x + 4, 18); c.lineTo(x + 8, 34); c.lineTo(x - 8, 34); c.closePath(); ink(c, '#8d8b94', 2.6); }
  body(); ink(c, '#d8483a', 3.4);
  c.fillStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.roundRect(-12, -23, 5, 32, 3); c.fill(); c.fillStyle = 'rgba(52,20,62,.25)'; c.beginPath(); c.roundRect(8, -26, 8, 44, 5); c.fill();
  c.beginPath(); c.roundRect(-6, -39, 12, 10, 3); ink(c, '#f0b03c', 2.4); c.beginPath(); c.moveTo(-9, -40); c.lineTo(9, -40); c.strokeStyle = INK; c.lineWidth = 5; c.stroke();
  c.save(); c.rotate(-.45); ell(c, 0, -3, 16, 7); ink(c, '#4f8f34', 2.2); for (const x of [-8, 0, 8]) { ell(c, x, -3, 3.8, 3.8); ink(c, '#a9dc5a', 1.4); } c.restore(); // гороховый стручок
  c.restore();
}

function drawItem(c, it, glow) {
  if (it.type === 'jet') return drawJet(c, glow);
  const T = ITEMS[it.type], o = 5;
  c.save(); c.lineJoin = 'round'; c.lineCap = 'round';
  const bottle = () => {
    c.beginPath(); c.moveTo(-14, -4.5); c.lineTo(8, -4.5); c.quadraticCurveTo(18, -5, 22, -11); c.lineTo(T.len - 14, -11.5);
    c.quadraticCurveTo(T.len - 10, 0, T.len - 14, 11.5); c.lineTo(22, 11); c.quadraticCurveTo(18, 5, 8, 4.5); c.lineTo(-14, 4.5); c.closePath();
  };
  const jar = () => { c.beginPath(); c.moveTo(-9, -12); c.lineTo(0, -12); c.quadraticCurveTo(5, -21, 12, -21); c.lineTo(T.len - 16, -21); c.quadraticCurveTo(T.len - 10, 0, T.len - 16, 21); c.lineTo(12, 21); c.quadraticCurveTo(5, 21, 0, 12); c.lineTo(-9, 12); c.closePath(); };
  if (T.bottle || T.jar) {
    const path = T.jar ? jar : bottle;
    if (glow) { path(); c.strokeStyle = glow; c.lineWidth = 11; c.stroke(); }
    path(); c.strokeStyle = INK; c.lineWidth = o; c.stroke();
    c.globalAlpha = it.empty ? .55 : 1; c.fillStyle = T.glass; c.fill(); c.globalAlpha = 1;
    c.save(); path(); c.clip();
    if (!it.empty) { c.fillStyle = it.risk ? '#e6d92e' : T.liq; c.fillRect(T.jar ? 6 : 14, -30, 90, 60); if (it.risk) { c.fillStyle = '#fffbe0'; for (let i = 0; i < 5; i++) { ell(c, 18 + i * 8 % 30, (i % 2 ? 5 : -5), 2 + i % 3, 2 + i % 3); c.fill(); } } }
    if (it.type === 'brine' && !it.empty) { for (const [x, y, a] of [[16, -8, .4], [27, 6, 1.3], [15, 9, 0]]) { ell(c, x, y, 9, 4.6, a); c.fillStyle = '#5d7d2a'; c.fill(); } }
    const lx = T.jar ? 12 : 26, lw = T.jar ? 17 : 19;
    c.fillStyle = T.label; c.fillRect(lx, T.jar ? -14 : -30, lw, T.jar ? 28 : 60);
    c.fillStyle = 'rgba(30,14,24,.65)'; c.fillRect(lx + 4, -7, 3, 14); c.fillRect(lx + 10, -5, 2, 10);
    c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(-20, 4, 100, 30);
    c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(T.jar ? 8 : 20, T.jar ? -17 : -8.5, T.len - 40, 3);
    c.restore();
    if (T.jar) { c.fillStyle = it.type === 'brine' ? '#c94a3a' : '#d9c9a0'; c.beginPath(); c.roundRect(-13, -13, 8, 26, 2); if (!it.empty) ink(c, c.fillStyle, 2.4); }
    else if (!it.empty) { c.beginPath(); c.rect(-18, -5, 6, 10); ink(c, it.type === 'vodka' ? '#d9dde2' : '#d9a83a', 2); }
  } else if (it.type === 'rose') {
    const g = it.glass || '#2f6b45';
    c.beginPath(); c.moveTo(-14, -4.5); c.lineTo(8, -4.5); c.quadraticCurveTo(16, -5, 19, -11); c.lineTo(36, -12); c.lineTo(27, -6); c.lineTo(42, -2); c.lineTo(28, 3); c.lineTo(38, 11); c.lineTo(19, 11); c.quadraticCurveTo(16, 5, 8, 4.5); c.lineTo(-14, 4.5); c.closePath();
    if (glow) { c.strokeStyle = glow; c.lineWidth = 11; c.stroke(); }
    ink(c, g, 3); c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 2; c.beginPath(); c.moveTo(20, -7); c.lineTo(34, -10); c.moveTo(24, -1); c.lineTo(39, -2); c.stroke();
  } else if (it.type === 'rebar') {
    const line = () => { c.beginPath(); c.moveTo(-22, 0); c.lineTo(78, 0); c.quadraticCurveTo(88, -1, 90, -12); };
    if (glow) { line(); c.strokeStyle = glow; c.lineWidth = 16; c.stroke(); }
    line(); c.strokeStyle = INK; c.lineWidth = 12.5; c.stroke(); c.strokeStyle = '#8c5a3c'; c.lineWidth = 7.4; c.stroke();
    c.strokeStyle = '#c98b5c'; c.lineWidth = 2; for (let x = -18; x < 80; x += 7) { c.beginPath(); c.moveTo(x, -3); c.lineTo(x + 3.4, 3); c.stroke(); }
  } else if (it.type === 'branch') {
    const line = () => { c.beginPath(); c.moveTo(-24, 3); c.quadraticCurveTo(30, -8, 58, 2); c.lineTo(98, -7); c.moveTo(48, -1); c.lineTo(72, -24); c.moveTo(70, 0); c.lineTo(88, 16); };
    if (glow) { line(); c.strokeStyle = glow; c.lineWidth = 17; c.stroke(); }
    line(); c.strokeStyle = INK; c.lineWidth = 13; c.stroke(); c.strokeStyle = '#6e4a33'; c.lineWidth = 7.6; c.stroke();
    c.strokeStyle = '#a3785272'; c.lineWidth = 2; c.stroke();
    for (const [x, y, a] of [[76, -28, -.8], [92, 20, .7], [102, -9, -.1]]) { ell(c, x, y, 9, 4.6, a); ink(c, '#d98a2c', 2); }
  } else if (it.type === 'fish') {
    const body = () => { c.beginPath(); c.moveTo(-26, -13); c.lineTo(-12, -4); c.quadraticCurveTo(18, -22, 62, -13); c.quadraticCurveTo(82, -9, 98, -3); c.lineTo(84, 2); c.lineTo(97, 5); c.quadraticCurveTo(60, 20, 18, 14); c.lineTo(-12, 4); c.lineTo(-26, 14); c.quadraticCurveTo(-19, 0, -26, -13); c.closePath(); };
    if (glow) { body(); c.strokeStyle = glow; c.lineWidth = 12; c.stroke(); }
    c.beginPath(); c.moveTo(6, -14); c.lineTo(14, -25); c.lineTo(30, -16); c.closePath(); ink(c, '#b8603f', 2.6);
    body(); ink(c, '#7f9c8a', 3.4); c.save(); body(); c.clip(); c.fillStyle = '#e6eee6'; c.fillRect(-10, 6, 110, 14); c.fillStyle = '#c4d6c0'; for (let i = 0; i < 9; i++) { ell(c, -4 + i * 8, i % 2 ? -7 : 1, 3, 2.2); c.fill(); } c.fillStyle = 'rgba(236,250,255,.7)'; for (const x of [4, 34, 58]) { c.beginPath(); c.moveTo(x, -20); c.lineTo(x + 7, -20); c.lineTo(x, 20); c.lineTo(x - 7, 20); c.fill(); } c.restore();
    ell(c, 74, -5, 4, 4); ink(c, '#fff6e4', 2); ell(c, 75, -5, 1.6, 1.6); c.fillStyle = INK; c.fill();
  } else if (it.type === 'umbrella') {
    const line = () => { c.beginPath(); c.moveTo(-10, 10); c.quadraticCurveTo(-24, 12, -22, 2); c.quadraticCurveTo(-19, -2, -10, 0); c.lineTo(96, 0); };
    if (glow) { line(); c.strokeStyle = glow; c.lineWidth = 17; c.stroke(); }
    line(); c.strokeStyle = INK; c.lineWidth = 10; c.stroke(); c.strokeStyle = '#a5662f'; c.lineWidth = 5.4; c.stroke();
    if (it.open) { // купол: раскрыт в блоке
      c.beginPath(); c.moveTo(66, -74); c.quadraticCurveTo(118, -46, 112, 0); c.quadraticCurveTo(118, 46, 66, 74); for (const y of [37, 0, -37, -74]) c.quadraticCurveTo(80, y + 18.5, 66, y); c.closePath(); ink(c, '#3f6fa8', 3.6);
      c.strokeStyle = 'rgba(20,20,50,.55)'; c.lineWidth = 2.4; for (const y of [-37, 0, 37]) { c.beginPath(); c.moveTo(66, y); c.quadraticCurveTo(98, y * .8, 112, 0); c.stroke(); }
    } else { c.beginPath(); c.moveTo(20, 0); c.lineTo(28, -12); c.quadraticCurveTo(62, -9, 90, 0); c.quadraticCurveTo(62, 9, 28, 12); c.closePath(); ink(c, '#3f6fa8', 3); c.strokeStyle = 'rgba(20,20,50,.55)'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(30, -3); c.lineTo(80, 0); c.moveTo(30, 5); c.lineTo(76, 2); c.stroke(); c.beginPath(); c.rect(48, -10, 7, 20); ink(c, '#e8b23a', 2); }
  } else if (it.type === 'cane') {
    const line = () => { c.beginPath(); c.moveTo(-8, -17); c.quadraticCurveTo(-24, -16, -22, -4); c.quadraticCurveTo(-18, 1, -6, 0); c.lineTo(88, 0); };
    if (glow) { line(); c.strokeStyle = glow; c.lineWidth = 15; c.stroke(); }
    line(); c.strokeStyle = INK; c.lineWidth = 11.5; c.stroke(); c.strokeStyle = '#a5662f'; c.lineWidth = 6.6; c.stroke(); c.strokeStyle = 'rgba(255,226,170,.5)'; c.lineWidth = 2; c.stroke();
    c.beginPath(); c.roundRect(80, -6, 14, 12, 3); ink(c, '#3a2c34', 2.4);
  } else if (it.type === 'rod') {
    c.beginPath(); c.moveTo(-26, 2); c.quadraticCurveTo(50, 0, 100, -14); c.strokeStyle = INK; c.lineWidth = 8; c.stroke(); c.strokeStyle = '#4fa08a'; c.lineWidth = 4; c.stroke();
    c.strokeStyle = '#c9a06a'; c.lineWidth = 6; c.beginPath(); c.moveTo(-26, 2); c.lineTo(4, 1); c.stroke(); ell(c, 14, 10, 8, 8); ink(c, '#d9dde2', 2.4);
  } else if (it.type === 'brick') {
    c.beginPath(); c.roundRect(-14, -12, 50, 24, 3); if (glow) { c.strokeStyle = glow; c.lineWidth = 12; c.stroke(); }
    ink(c, '#b5523a', 3.4); c.fillStyle = 'rgba(255,220,180,.25)'; c.fillRect(-11, -9, 44, 5); c.fillStyle = 'rgba(40,10,30,.4)';
    for (const x of [-4, 10, 24]) { ell(c, x, 2, 3.6, 3.6); c.fill(); }
  }
  c.restore();
}

/* ---------- двор ---------- */
const LS = matchMedia('(pointer: coarse)').matches ? 1 : 1.4, LTOP = -210, LH = 1000;
function layer(half, paint) {
  const cv = document.createElement('canvas'); cv.width = half * 2 * LS; cv.height = LH * LS;
  const c = cv.getContext('2d'); c.scale(LS, LS); c.translate(half, -LTOP); c.lineJoin = 'round';
  paint(c, half); return { cv, half };
}
function seeded(s) { return () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9e3779b9 | 0, ((s ^ s >>> 13) >>> 0) / 4294967296); }

const BAG = ['Куда на лавку в обуви!', 'Я тебе полежу тут!', 'Сумкой его, сумкой!']; // бабушка бьёт прилетевшего
const Stage = {
  place: 'yard', PLACES: ['yard', 'station', 'market'],
  build(season = 'autumn', place = 'yard') {
    this.season = season; this.place = place; const look = this.look = Season.LOOK[season], winter = season === 'winter';
    this.sky = layer(1200, (c, h) => {
      const g = c.createLinearGradient(0, LTOP, 0, 540);
      [0, .42, .7, .9, 1].forEach((at, i) => g.addColorStop(at, look.sky[i]));
      c.fillStyle = g; c.fillRect(-h, LTOP, h * 2, LH);
      const s = c.createRadialGradient(230, 430, 10, 230, 430, 420); s.addColorStop(0, `rgba(${look.sun[0]},.95)`); s.addColorStop(.16, `rgba(${look.sun[1]},.6)`); s.addColorStop(1, `rgba(${look.sun[2]},0)`);
      c.fillStyle = s; c.fillRect(-h, LTOP, h * 2, LH);
      const r = seeded(7);
      for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(255,236,214,${.25 + r() * .5})`; ell(c, -h + r() * h * 2, LTOP + r() * 260, 1.4, 1.4); c.fill(); }
      for (const [i, [x, y, w]] of [[-640, 120, 300], [-120, 40, 380], [420, 170, 340], [760, 60, 260], [60, 260, 260], [-880, 280, 280]].entries()) {
        c.fillStyle = look.clouds[i]; c.globalAlpha = .62; c.beginPath(); c.moveTo(x - w, y);
        c.bezierCurveTo(x - w * .6, y - 26, x - w * .3, y - 34, x, y - 22); c.bezierCurveTo(x + w * .3, y - 44, x + w * .6, y - 12, x + w, y); c.quadraticCurveTo(x, y + 20, x - w, y); c.fill();
      }
      c.globalAlpha = 1;
    });
    this.far = layer(1200, (c) => {
      const r = seeded(21);
      for (const [x, w, top, tone, lit] of [[-1100, 260, 150, 0, .3], [-760, 190, 60, 1, .4], [-500, 280, 190, 0, .35], [-150, 150, 40, 1, .42], [60, 330, 250, 2, .3], [470, 160, 90, 1, .4], [690, 290, 200, 0, .35], [1040, 180, 80, 1, .4]]) {
        const col = look.far[tone];
        c.fillStyle = col; c.fillRect(x, top, w, 400); c.fillStyle = 'rgba(40,16,52,.24)'; c.fillRect(x, top, w * .3, 400);
        c.fillStyle = col; c.fillRect(x + w * .3, top - 16, 26, 18); c.fillRect(x + w * .6, top - 34, 3, 36);
        if (winter) { c.fillStyle = '#c9d3ec'; c.fillRect(x - 2, top - 5, w + 4, 9); }
        for (let y = top + 16; y < 520; y += 26) for (let i = x + 12; i < x + w - 14; i += 22) { c.fillStyle = r() < lit ? pickR(r, ['#ffd27a', '#ffe6a8', '#f2a45c']) : 'rgba(46,20,56,.55)'; c.fillRect(i, y, 11, 13); }
      }
      // трубы котельной
      for (const x of [370, 418]) { c.fillStyle = '#6b3355'; c.beginPath(); c.moveTo(x - 11, 520); c.lineTo(x - 7, 20); c.lineTo(x + 7, 20); c.lineTo(x + 11, 520); c.fill(); c.fillStyle = '#d9705f'; c.fillRect(x - 7, 34, 14, 14); c.fillRect(x - 8, 66, 16, 14); }
      function pickR(r, a) { return a[r() * a.length | 0]; }
    });
    this.near = layer(1250, (c, h) => this.paintNear(c, h));
    this.fore = layer(1500, (c, h) => {
      const r = seeded(5); c.fillStyle = look.bush;
      for (let i = 0; i < 150; i++) { const x = -h + r() * h * 2, k = 26 + r() * 46; if (Math.abs(x) < 620 && r() < .72) continue; c.beginPath(); c.moveTo(x - 5, 790); c.quadraticCurveTo(x, 760 - k * .4, x + (r() - .5) * 46, 742 - k); c.quadraticCurveTo(x + 7, 762 - k * .3, x + 6, 790); c.fill(); }
    });
    this.leaves = Array.from({ length: look.falling }, () => ({ x: rnd(-1250, 1250), y: rnd(-200, 600), s: rnd(3, 6), p: rnd(TAU), v: rnd(28, 60), c: pick(look.fall) }));
    this.granny = { say: '', t: 0 };
  },

  paintNear(c, h) {
    const r = seeded(99), snow = (...a) => this.season === 'winter' && Season.snow(c, ...a);
    this.tv = [];
    if (this.place === 'station') Station.paint(c, h, r, this.look, snow); else if (this.place === 'market') Market.paint(c, h, r, this.look, snow); else this.paintYard(c, h, r, snow);
    this.paintGround(c, h, r, snow);
  },
  paintYard(c, h, r, snow) {
    const look = this.look, winter = this.season === 'winter';
    /* --- хрущёвка слева --- */
    const bx = -1250, bw = 900, base = 524, top = -40;
    c.fillStyle = '#b98a72'; c.fillRect(bx, top, bw, base - top);
    c.strokeStyle = 'rgba(90,44,60,.4)'; c.lineWidth = 2.4;
    for (let y = top + 110; y < base; y += 112) { c.beginPath(); c.moveTo(bx, y); c.lineTo(bx + bw, y); c.stroke(); }
    for (let x = bx + 90; x < bx + bw; x += 150) { c.beginPath(); c.moveTo(x, top); c.lineTo(x, base); c.stroke(); }
    const sh = c.createLinearGradient(bx + bw, 0, bx, 0); [0, .25, 1].forEach((at, i) => sh.addColorStop(at, look.house[i]));
    c.fillStyle = sh; c.fillRect(bx, top, bw, base - top);
    c.fillStyle = '#4b2740'; c.fillRect(bx - 10, top - 16, bw + 24, 18); snow(13, [bx - 10, top - 16], [bx + bw + 14, top - 16]);
    for (const x of [-1000, -760, -520]) { c.fillStyle = '#4b2740'; c.fillRect(x, top - 52, 3, 40); c.fillRect(x - 16, top - 48, 34, 3); c.fillRect(x - 11, top - 38, 24, 3); }
    let n = 0;
    for (let y = top + 24; y < base - 60; y += 112) for (let x = bx + 106; x < bx + bw - 40; x += 75) {
      n++; const lit = r() < .5, col = lit ? ['#ffd98a', '#ffe9b5', '#f7b566', '#ffcf9a'][r() * 4 | 0] : '#3a2744';
      if (y > 380 && x > -780 && x < -640) continue; // тут подъезд
      c.fillStyle = '#ead9c2'; c.fillRect(x, y, 50, 62); c.fillStyle = col; c.fillRect(x + 5, y + 5, 40, 52);
      if (lit) { c.fillStyle = 'rgba(190,80,60,.35)'; c.beginPath(); c.moveTo(x + 5, y + 5); c.lineTo(x + 18, y + 5); c.quadraticCurveTo(x + 14, y + 34, x + 5, y + 50); c.moveTo(x + 45, y + 5); c.lineTo(x + 32, y + 5); c.quadraticCurveTo(x + 36, y + 34, x + 45, y + 50); c.fill(); if (r() < .3) { c.fillStyle = '#4f7a45'; ell(c, x + 24, y + 48, 7, 8); c.fill(); c.fillStyle = '#a4502f'; c.fillRect(x + 19, y + 49, 11, 8); } }
      else { c.fillStyle = 'rgba(255,170,120,.2)'; c.beginPath(); c.moveTo(x + 5, y + 40); c.lineTo(x + 38, y + 5); c.lineTo(x + 45, y + 5); c.lineTo(x + 5, y + 56); c.fill(); }
      c.strokeStyle = '#ead9c2'; c.lineWidth = 4; c.beginPath(); c.moveTo(x + 25, y); c.lineTo(x + 25, y + 62); c.stroke();
      c.strokeStyle = 'rgba(60,24,50,.6)'; c.lineWidth = 2; c.strokeRect(x, y, 50, 62);
      if (!lit && r() < .4) this.tv.push([x + 5, y + 5]);
      if (n % 5 === 2 && y < 330) { // балкон
        const col2 = ['#6f8b7a', '#a5604a', '#77809a'][n % 3];
        c.fillStyle = col2; c.fillRect(x - 16, y + 38, 84, 46); c.fillStyle = 'rgba(40,16,46,.32)'; for (let i = 0; i < 7; i++) c.fillRect(x - 12 + i * 12, y + 40, 4, 42);
        c.strokeStyle = '#3c2036'; c.lineWidth = 3; c.strokeRect(x - 16, y + 38, 84, 46); snow(6, [x - 16, y + 38], [x + 68, y + 38]);
        c.strokeStyle = '#e9dcc8'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x - 14, y + 14); c.lineTo(x + 66, y + 18); c.stroke();
        for (const [dx, w, k] of [[-10, 15, '#e8e4dc'], [8, 12, '#4f79b0'], [48, 14, '#c94a52']]) { c.fillStyle = k; c.fillRect(x + dx, y + 15, w, 21); }
        if (n % 2) { ell(c, x + 82, y + 26, 15, 15); c.fillStyle = '#d9d2c8'; c.fill(); c.strokeStyle = '#6a5162'; c.lineWidth = 2; c.stroke(); } // тарелка
      }
    }
    // подъезд
    c.fillStyle = '#7b4c48'; c.fillRect(-786, 366, 172, 160); c.fillStyle = '#4b2740'; c.fillRect(-800, 352, 200, 18); snow(11, [-800, 352], [-600, 352]);
    c.fillStyle = '#45504f'; c.fillRect(-748, 396, 96, 130); c.strokeStyle = '#231320'; c.lineWidth = 3; c.strokeRect(-748, 396, 96, 130); c.beginPath(); c.moveTo(-700, 396); c.lineTo(-700, 526); c.stroke();
    c.fillStyle = '#e9d9b8'; for (const [x, y, a] of [[-738, 430, -.05], [-732, 456, .06], [-690, 440, .03]]) { c.save(); c.translate(x, y); c.rotate(a); c.fillRect(0, 0, 26, 19); c.fillStyle = '#8b6a6a'; c.fillRect(3, 4, 19, 2); c.fillRect(3, 9, 15, 2); c.fillStyle = '#e9d9b8'; c.restore(); }
    c.fillStyle = '#ead9c2'; c.font = '17px ' + DISPLAY; c.textAlign = 'center'; c.fillText('Подъезд 3', -700, 386);
    // надписи на стене
    c.save(); c.translate(-520, 478); c.rotate(-.04); c.font = '34px ' + DISPLAY; c.fillStyle = 'rgba(60,110,160,.8)'; c.fillText('ЦОЙ ЖИВ', 0, 0); c.restore();
    c.save(); c.translate(-920, 500); c.rotate(.03); c.font = '26px ' + DISPLAY; c.fillStyle = 'rgba(150,40,60,.75)'; c.fillText('ТОЛИК + ЗИНА', 0, 0); c.restore();
    // водосточка и торец
    c.fillStyle = '#6d5a63'; c.fillRect(-372, top, 9, base - top); c.fillStyle = 'rgba(255,190,120,.5)'; c.fillRect(-354, top, 4, base - top);

    /* --- гаражи --- */
    const gar = [['#7c6a5a', 'ГСК-7'], ['#5f7a72', ''], ['#9a5a44', 'НЕ СТАВИТЬ!'], ['#6b6480', '']];
    gar.forEach(([col, txt], i) => {
      const x = -300 + i * 152;
      c.fillStyle = shade(col, .7); c.beginPath(); c.moveTo(x - 4, 404); c.lineTo(x + 76, 384); c.lineTo(x + 156, 404); c.lineTo(x + 152, 526); c.lineTo(x, 526); c.fill();
      c.fillStyle = col; c.fillRect(x + 12, 416, 128, 110); c.strokeStyle = '#2b1626'; c.lineWidth = 3; c.strokeRect(x + 12, 416, 128, 110); c.beginPath(); c.moveTo(x + 76, 416); c.lineTo(x + 76, 526); c.moveTo(x - 4, 404); c.lineTo(x + 76, 384); c.lineTo(x + 156, 404); c.stroke(); snow(9, [x - 4, 404], [x + 76, 384], [x + 156, 404]);
      for (let k = 0; k < 9; k++) { c.fillStyle = `rgba(150,72,34,${.2 + r() * .35})`; const a = x + 14 + r() * 120; c.fillRect(a, 470 + r() * 30, 2 + r() * 5, 20 + r() * 26); }
      c.fillStyle = '#2b1626'; c.fillRect(x + 68, 466, 16, 12);
      if (txt) { c.font = '17px ' + DISPLAY; c.fillStyle = 'rgba(240,226,200,.8)'; c.fillText(txt, x + 76, 446); }
    });

    /* --- ларёк --- */
    c.fillStyle = '#3f6f86'; c.fillRect(420, 330, 290, 196); c.fillStyle = 'rgba(30,16,46,.35)'; c.fillRect(420, 330, 60, 196);
    c.fillStyle = '#ffe2a0'; c.fillRect(446, 384, 170, 86); c.fillStyle = 'rgba(150,70,50,.3)'; c.fillRect(446, 424, 170, 4); c.fillRect(446, 384, 170, 6);
    const goods = ['#7a4418', '#2f4a34', '#a9cdd6', '#c94a4a', '#e8b23a', '#5a7fae'];
    for (const y of [424, 468]) for (let x = 452; x < 608; x += 13) { if (r() < .12) continue; c.fillStyle = goods[r() * 6 | 0]; const k = 18 + r() * 12; c.fillRect(x, y - k, 9, k); c.fillRect(x + 3, y - k - 6, 3, 7); }
    c.strokeStyle = '#1f2f40'; c.lineWidth = 4; c.strokeRect(446, 384, 170, 86); c.lineWidth = 2; for (let x = 462; x < 612; x += 17) { c.beginPath(); c.moveTo(x, 384); c.lineTo(x, 470); c.stroke(); }
    c.fillStyle = '#2c4a5c'; c.fillRect(634, 386, 58, 140); c.strokeRect(634, 386, 58, 140); c.fillStyle = '#e9d9b8'; c.fillRect(642, 420, 42, 26); c.fillStyle = '#7a2a3a'; c.font = '11px ' + DISPLAY; c.fillText('В долг', 663, 431); c.fillText('не даём', 663, 442);
    c.fillStyle = '#b5363e'; c.beginPath(); c.moveTo(404, 336); c.lineTo(726, 336); c.lineTo(714, 292); c.lineTo(416, 292); c.fill(); c.strokeStyle = '#3a1226'; c.lineWidth = 3; c.stroke(); snow(12, [416, 292], [714, 292]);

    // бетонный забор справа
    for (let x = 740; x < 1250; x += 128) { c.fillStyle = '#a08a8c'; c.fillRect(x, 392, 122, 134); c.fillStyle = 'rgba(50,20,60,.3)'; c.fillRect(x, 392, 122, 8); snow(8, [x, 392], [x + 122, 392]); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const X = x + 16 + i * 30, Y = 416 + j * 28; c.fillStyle = 'rgba(255,214,180,.35)'; c.beginPath(); c.moveTo(X, Y + 11); c.lineTo(X + 13, Y); c.lineTo(X + 26, Y + 11); c.fill(); c.fillStyle = 'rgba(60,24,66,.35)'; c.beginPath(); c.moveTo(X, Y + 11); c.lineTo(X + 13, Y + 22); c.lineTo(X + 26, Y + 11); c.fill(); } }
    c.save(); c.translate(900, 478); c.rotate(-.05); c.font = '30px ' + DISPLAY; c.fillStyle = 'rgba(80,40,90,.75)'; c.fillText('КУНГ-ФУ СИЛА', 0, 0); c.restore();

    /* --- берёза и осина --- */
    const tree = (x, col, leaf, k) => {
      c.strokeStyle = '#2b1626'; c.lineCap = 'round'; c.lineWidth = 27 * k; c.beginPath(); c.moveTo(x, 540); c.quadraticCurveTo(x - 10, 360, x + 8, 150); c.stroke();
      c.strokeStyle = col; c.lineWidth = 21 * k; c.stroke();
      c.strokeStyle = '#3a2030'; c.lineWidth = 3.4; for (let y = 200; y < 530; y += 27) { c.beginPath(); c.moveTo(x - 9 + r() * 5, y); c.lineTo(x + r() * 6, y + 3); c.stroke(); }
      for (const [dx, y, ex, ey] of [[0, 260, -70, 150], [2, 220, 80, 110], [4, 180, -40, 60], [2, 300, 74, 222]]) { c.strokeStyle = '#4a2c3a'; c.lineWidth = 7; c.beginPath(); c.moveTo(x + dx, y); c.quadraticCurveTo(x + ex * .5, ey + 40, x + ex, ey); c.stroke(); }
      if (winter) return Season.twigs(c, x, leaf, r);
      for (let i = 0; i < 230; i++) { const a = r() * TAU, d = Math.sqrt(r()); c.fillStyle = leaf[r() * leaf.length | 0]; c.globalAlpha = .92; ell(c, x + Math.cos(a) * d * 128, 120 + Math.sin(a) * d * 122, 7 + r() * 8, 5 + r() * 5, r() * 3); c.fill(); }
      c.globalAlpha = 1;
    };
    tree(-318, '#dcd0c6', look.crowns[0], .9);
    tree(830, '#dcd0c6', look.crowns[1], 1);

  },
  // земля, лавочка, баки и фонарь есть везде
  paintGround(c, h, r, snow) {
    const look = this.look;
    let g = c.createLinearGradient(0, 520, 0, 790); [0, .25, 1].forEach((at, i) => g.addColorStop(at, look.ground[i]));
    c.fillStyle = g; c.fillRect(-h, 520, h * 2, 300);
    c.fillStyle = look.grass; c.beginPath(); c.moveTo(-h, 518); for (let x = -h; x <= h; x += 26) c.lineTo(x, 516 - r() * 9); c.lineTo(h, 540); c.lineTo(-h, 540); c.fill();
    c.fillStyle = look.curb; c.fillRect(-h, 538, h * 2, 9); c.fillStyle = '#4b2c40'; c.fillRect(-h, 547, h * 2, 5);
    for (let i = 0; i < 260; i++) { c.fillStyle = look.specks[r() < .5 ? 0 : 1]; ell(c, -h + r() * h * 2, 560 + r() * 210, 3 + r() * 20, 1 + r() * 2.6); c.fill(); }
    c.strokeStyle = 'rgba(34,14,34,.5)'; c.lineWidth = 2.4;
    for (let i = 0; i < 15; i++) { let x = -h + r() * h * 2, y = 566 + r() * 90; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 5; k++) { x += 14 + r() * 28; y += (r() - .4) * 18; c.lineTo(x, y); } c.stroke(); }
    for (const [x, y, w, k] of [[-560, 648, 170, 20], [90, 668, 220, 25], [640, 640, 150, 17], [-60, 572, 90, 7], [980, 690, 160, 22], [-980, 690, 190, 24]]) {
      const q = c.createLinearGradient(0, y - k, 0, y + k); [0, .6, 1].forEach((at, i) => q.addColorStop(at, look.puddle[i]));
      c.beginPath(); c.moveTo(x - w, y); c.bezierCurveTo(x - w * .8, y - k * 1.4, x - w * .1, y - k * .8, x + w * .3, y - k); c.bezierCurveTo(x + w * 1.1, y - k * .9, x + w * 1.1, y + k * .8, x + w * .4, y + k); c.bezierCurveTo(x - w * .2, y + k * .7, x - w * .9, y + k * 1.1, x - w, y); c.fillStyle = q; c.fill(); c.strokeStyle = 'rgba(40,16,40,.55)'; c.lineWidth = 3; c.stroke();
      c.fillStyle = look.shine; ell(c, x + w * .2, y - k * .35, w * .3, 1.8); c.fill();
    }
    for (let i = 0; i < 120; i++) { c.fillStyle = look.litter[r() * look.litter.length | 0]; ell(c, -h + r() * h * 2, 550 + r() * 200, 6, 3, r() * 3); c.fill(); }

    if (this.season === 'winter' && this.place === 'yard') Season.tree(c, ...Season.TREE);

    /* --- лавочка --- */
    c.strokeStyle = '#231320'; c.lineWidth = 3;
    for (const [x, y, w, k] of [[-566, 486, 220, 11], [-566, 466, 220, 11], [-572, 512, 232, 12]]) { c.beginPath(); c.rect(x, y, w, k); ink(c, '#8a9a5a', 3); }
    for (const x of [-548, -372]) { c.beginPath(); c.rect(x, 524, 13, 34); ink(c, '#4d3b48', 3); }
    snow(7, [-566, 466], [-346, 466]);
    // мусорные баки
    for (const [x, col] of [[250, '#4f6b54'], [322, '#5a5f7a']]) { c.beginPath(); c.moveTo(x, 470); c.lineTo(x + 66, 470); c.lineTo(x + 59, 552); c.lineTo(x + 7, 552); c.closePath(); ink(c, col, 3.4); c.fillStyle = 'rgba(30,10,34,.35)'; c.fillRect(x + 6, 480, 16, 66); c.beginPath(); c.roundRect(x - 5, 460, 76, 13, 4); ink(c, shade(col, 1.15), 3); snow(9, [x - 4, 460], [x + 70, 460]); }
    c.beginPath(); c.moveTo(306, 552); c.quadraticCurveTo(292, 520, 312, 512); c.quadraticCurveTo(340, 516, 336, 552); c.closePath(); ink(c, '#2f2537', 3);
    // фонарь
    c.strokeStyle = '#231320'; c.lineWidth = 15; c.lineCap = 'round'; c.beginPath(); c.moveTo(196, 556); c.lineTo(196, 130); c.quadraticCurveTo(196, 88, 142, 88); c.stroke(); c.strokeStyle = '#6a5f74'; c.lineWidth = 9; c.stroke();
    c.beginPath(); c.moveTo(104, 98); c.lineTo(114, 78); c.lineTo(150, 78); c.lineTo(156, 98); c.closePath(); ink(c, '#4d4258', 3); snow(6, [112, 78], [152, 78]);
    c.save(); c.translate(197, 400); c.rotate(.04); c.fillStyle = '#efe4cd'; c.fillRect(-20, -28, 40, 52); c.fillStyle = '#7a2a3a'; c.font = '9px ' + DISPLAY; c.fillText('Выведу из', 0, -15); c.fillText('запоя', 0, -5); c.fillStyle = '#5b4a58'; for (let i = 0; i < 5; i++) c.fillRect(-18 + i * 7.6, 7, 5, 17); c.restore();
  },

  blit(c, L, cam, par, vw) {
    const z = cam.z * (par < 1 ? lerp(1, 1, 0) : 1);
    c.save(); c.translate(vw / 2, GROUND); c.scale(z, z); c.translate(-cam.x * par, -GROUND);
    c.drawImage(L.cv, -L.half, LTOP, L.half * 2, LH); c.restore();
  },
  drawBack(c, cam, vw, t) {
    this.blit(c, this.sky, cam, .12, vw); this.blit(c, this.far, cam, .4, vw);
    if (this.place === 'station') { c.save(); c.translate(vw / 2, GROUND); c.scale(cam.z, cam.z); c.translate(-cam.x, -GROUND); Station.drawTrain(c, t); c.restore(); }
    this.blit(c, this.near, cam, 1, vw);
  },
  // анимированные детали (координаты мира)
  drawLive(c, t, dt) {
    if (this.place === 'yard') this.drawYard(c, t); else if (this.place === 'market') Market.live(c, t);
    this.drawGranny(c, t, dt);
  },
  drawYard(c, t) {
    // телевизоры в окнах
    this.tv.forEach(([x, y], i) => { c.fillStyle = `rgba(110,170,230,${.35 + .25 * Math.sin(t * (5 + i % 3) + i * 9) * Math.sin(t * 2.3 + i)})`; c.fillRect(x, y, 18, 52); c.fillRect(x + 22, y, 18, 52); });
    // дым котельной не нужен — есть вывеска
    const on = Math.sin(t * 31) * Math.sin(t * 7.3) > -.82;
    c.font = '27px ' + DISPLAY; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    c.fillStyle = on ? '#fff2c4' : '#d98a78'; c.fillText('ПРОДУКТЫ', 536, 325); c.fillStyle = '#ffd35a'; c.fillText('24', 656, 325);
    // кот на гараже
    const tail = Math.sin(t * 2) * 9; c.lineCap = 'round';
    c.strokeStyle = INK; c.lineWidth = 10; c.beginPath(); c.moveTo(18, 388); c.quadraticCurveTo(2, 392, 0 + tail * .4, 372 + tail * .3); c.stroke(); c.strokeStyle = '#d9843a'; c.lineWidth = 5.5; c.stroke();
    ell(c, 32, 382, 19, 13); ink(c, '#d9843a', 2.6); ell(c, 50, 369, 11, 10); ink(c, '#d9843a', 2.6);
    c.beginPath(); c.moveTo(41, 363); c.lineTo(42, 351); c.lineTo(49, 359); c.moveTo(52, 359); c.lineTo(59, 351); c.lineTo(59, 364); ink(c, '#d9843a', 2.4);
    c.fillStyle = '#e9f28a'; if (Math.sin(t * .9) < .97) { ell(c, 47, 368, 2.2, 2.6); c.fill(); ell(c, 55, 368, 2.2, 2.6); c.fill(); }
    if (this.season === 'winter') Season.lights(c, t);
  },
  drawGranny(c, t, dt) {
    const g = this.granny; g.t = Math.max(0, g.t - dt); const talk = g.t > 0, b = Math.sin(t * (talk ? 13 : 1.6)) * (talk ? 2.4 : 1);
    c.save(); c.translate(-455, 512);
    c.beginPath(); c.moveTo(-32, 6); c.quadraticCurveTo(-38, -54, -6, -60); c.quadraticCurveTo(28, -56, 32, 2); c.quadraticCurveTo(44, 10, 40, 40); c.lineTo(-24, 40); c.closePath(); ink(c, '#4f4a78', 3);
    const swing = BAG.includes(g.say) ? clamp((g.t - 2) / .4, 0, 1) : 0; c.save(); c.rotate(-1.5 * Math.sin(swing * Math.PI)); // замах сумкой
    c.beginPath(); c.moveTo(-6, -12); c.lineTo(34, -8); c.lineTo(36, 36); c.lineTo(0, 36); c.closePath(); ink(c, '#c9b7a0', 2.4);
    c.fillStyle = '#a5503f'; for (let i = 0; i < 6; i++) { ell(c, 6 + i % 3 * 11, 4 + (i / 3 | 0) * 16, 2.6, 2.6); c.fill(); }
    c.restore();
    c.beginPath(); c.rect(4, 38, 12, 14); ink(c, '#c98d6f', 2.4); c.beginPath(); c.roundRect(2, 48, 24, 10, 4); ink(c, '#33283f', 2.6);
    c.save(); c.translate(0, -74 + b); c.rotate(talk ? Math.sin(t * 9) * .08 : 0);
    ell(c, 0, 0, 24, 25); ink(c, '#c23a4c', 3); ell(c, 5, 2, 16, 17); ink(c, '#dca48a', 2.4);
    c.fillStyle = '#f5d9a8'; for (const [x, y] of [[-15, -8], [-8, -18], [6, -20], [-18, 5], [16, -16]]) { ell(c, x, y, 2.6, 2.6); c.fill(); }
    c.beginPath(); c.moveTo(-6, 20); c.lineTo(4, 30); c.lineTo(14, 20); c.closePath(); ink(c, '#c23a4c', 2.4);
    c.strokeStyle = INK; c.lineWidth = 2; ell(c, 0, -1, 5, 5); c.stroke(); ell(c, 13, -1, 5, 5); c.stroke(); c.fillStyle = INK; ell(c, 1, -1, 1.7, 1.7); c.fill(); ell(c, 13, -1, 1.7, 1.7); c.fill();
    if (talk) { ell(c, 8, 11, 4.4, 2 + Math.abs(b) * 1.6); c.fillStyle = '#5b1420'; c.fill(); } else { c.beginPath(); c.moveTo(3, 12); c.quadraticCurveTo(8, 9, 13, 12); c.stroke(); }
    c.restore();
    if (talk) bubble(c, 20, -122, g.say);
    c.restore();
  },
  // темнота с дырами: фонарь, витрина ларька и круг света у каждого бойца
  drawDark(c, cam, vw, fighters) {
    const cv = this.dark ||= document.createElement('canvas'), k = .25; cv.width = Math.ceil(vw * k); cv.height = 720 * k;
    const d = cv.getContext('2d'); d.fillStyle = 'rgba(6,6,24,.9)'; d.fillRect(0, 0, cv.width, cv.height);
    d.globalCompositeOperation = 'destination-out'; d.translate(vw / 2 * k, GROUND * k); d.scale(cam.z * k, cam.z * k); d.translate(-cam.x, -GROUND);
    for (const [x, y, r] of [[130, 100, 150], [530, 430, 190], ...fighters.map(f => [f.x, GROUND - 90 + f.y, 250])]) {
      const g = d.createRadialGradient(x, y, r * .35, x, y, r); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); d.fillStyle = g; d.fillRect(x - r, y - r, r * 2, r * 2);
    }
    c.drawImage(cv, 0, 0, vw, 720);
  },
  drawFront(c, cam, vw, t, dt) {
    // свет фонаря поверх бойцов
    c.save(); c.translate(vw / 2, GROUND); c.scale(cam.z, cam.z); c.translate(-cam.x, -GROUND);
    const fl = Math.sin(t * 23) * Math.sin(t * 3.1) > .9 ? .5 : 1;
    c.globalCompositeOperation = 'lighter';
    const q = c.createLinearGradient(130, 95, 130, 640); q.addColorStop(0, `rgba(255,200,110,${.42 * fl})`); q.addColorStop(1, 'rgba(255,170,80,0)');
    c.fillStyle = q; c.beginPath(); c.moveTo(108, 98); c.lineTo(154, 98); c.lineTo(400, 660); c.lineTo(-150, 660); c.fill();
    const s = c.createRadialGradient(130, 100, 2, 130, 100, 90); s.addColorStop(0, `rgba(255,236,180,${.95 * fl})`); s.addColorStop(1, 'rgba(255,170,80,0)'); c.fillStyle = s; c.fillRect(30, 0, 200, 200);
    c.globalCompositeOperation = 'source-over';
    const snowy = this.season === 'winter';
    for (const l of this.leaves) {
      l.y += l.v * dt; l.x += Math.sin(t * 1.4 + l.p) * 34 * dt - 14 * dt; if (l.y > 700) { l.y = -230; l.x = rnd(-1250, 1250); } if (l.x < -1250) l.x += 2500;
      if (snowy) { ell(c, l.x, l.y, l.s * .75, l.s * .75); c.fillStyle = l.c; c.fill(); continue; }
      c.fillStyle = l.c; c.beginPath(); c.ellipse(l.x, l.y, l.s * 1.5, l.s * Math.abs(Math.cos(t * 2 + l.p)) + .6, t + l.p, 0, TAU); c.fill();
    }
    c.restore();
    this.blit(c, this.fore, cam, 1.22, vw);
  }
};

function bubble(c, x, y, text, col = '#fff6e4') {
  c.save(); c.font = '600 19px Rubik, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const w = c.measureText(text).width + 30;
  c.beginPath(); c.roundRect(x - w / 2, y - 20, w, 38, 13); ink(c, col, 3);
  c.beginPath(); c.moveTo(x - 9, y + 16); c.lineTo(x - 13, y + 32); c.lineTo(x + 8, y + 16); c.fillStyle = col; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.moveTo(x - 9, y + 18); c.lineTo(x - 13, y + 32); c.lineTo(x + 8, y + 18); c.stroke();
  c.fillStyle = INK; c.fillText(text, x, y); c.restore();
}
