// Рисование персонажей: скелет + обратная кинематика + костюмы.
// Локальные координаты: (0,0) — точка на земле под бойцом, он смотрит вправо, вверх = -y.
'use strict';

const INK = '#1d1118';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, k) => a + (b - a) * k;
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];

const _shade = {};
function shade(hex, f) {
  const key = hex + f;
  if (_shade[key]) return _shade[key];
  const n = parseInt(hex.slice(1), 16);
  // тени уводим в сливовый, свет — в тёплый
  const mix = f < 1 ? [40, 18, 48] : [255, 214, 160];
  const k = f < 1 ? 1 - f : f - 1;
  const c = [n >> 16, n >> 8 & 255, n & 255].map((v, i) => Math.round(lerp(v, mix[i], k)));
  return _shade[key] = `rgb(${c})`;
}

/* ---------- персонажи ---------- */
const CHARS = [
  {
    id: 'tolik', name: 'Дядя Толик', style: 'Стиль пузатого журавля',
    perk: 'Лёгкие удары не выбивают бутылку изо рта',
    way: { name: 'Прёт напролом', tip: 'Почти не закрывается: отступи и бей навстречу.', atk: 1.35, block: .3, dodge: .6, think: .82 },
    hp: 110, spd: .93, dmg: .97, tol: 1, wpn: 1, thr: 1, armorDrink: true,
    skin: '#e2a184', top: '#e9e2d0', legs: '#27365e', shoe: '#3b6ea8', hair: '#6d5a4c',
    w: 26, belly: 25, arm: 1.12, leg: 1, L: 80, torso: 'tank', shoes: 'slides',
    lines: ['Ты меня уважаешь?!', 'Ща как дам!', 'Подержи моё пиво!', 'За жену! За тёщу!']
  },
  {
    id: 'mihalych', name: 'Михалыч', style: 'Железная тельняшка',
    perk: 'Арматура, ветка и кирпич бьют на 25% больнее',
    way: { name: 'Стоит стеной', tip: 'Сильные удары быстрее пробивают блок.', atk: .9, block: 1.6 },
    hp: 98, spd: 1.03, dmg: 1.06, tol: 1, wpn: 1.25, thr: 1,
    skin: '#d18f70', top: '#eef0ee', legs: '#5d6642', shoe: '#2d2526', hair: '#8d8b8b',
    w: 27, belly: 9, arm: 1.2, leg: 1.05, L: 84, torso: 'telnyashka', shoes: 'boots',
    lines: ['Никто кроме нас!', 'Равняйсь! Смирно!', 'Я служил, сынок!', 'Упал, отжался!']
  },
  {
    id: 'senya', name: 'Сеня Теплотрасса', style: 'Монастырь у бойлерной',
    perk: 'Закалён: минусы от алкоголя слабее на 40%',
    way: { name: 'Прыгает', tip: 'Отойди, пока летит, и бей, когда приземлится.', jump: 2.6 },
    hp: 109, spd: 1.06, dmg: 1.04, tol: .6, wpn: 1, thr: 1,
    skin: '#c98d6f', top: '#7a5a40', legs: '#4b4550', shoe: '#5b3b29', hair: '#8f7a63',
    w: 22, belly: 4, arm: .98, leg: .92, L: 82, torso: 'coat', shoes: 'boots',
    lines: ['Есть чё мелочью?', 'Это моя лавочка!', 'Ом-м-м… ик!', 'Я познал дзен… и портвейн']
  },
  {
    id: 'zina', name: 'Тётя Зина', style: 'Тапок дракона',
    fem: true, perk: 'Быстрая. Брошенные предметы бьют на 40% больнее',
    way: { name: 'Кидается', tip: 'Держись вплотную: бросает она издалека.', toss: 2, greed: 1, block: .7, dodge: .8 },
    hp: 99, spd: 1.14, dmg: 1.05, tol: 1, wpn: 1, thr: 1.4,
    skin: '#e8ab8f', top: '#b8396a', legs: '#c98b78', shoe: '#e0b040', hair: '#b5472a',
    w: 23, belly: 14, arm: .98, leg: .95, L: 76, torso: 'robe', shoes: 'slippers',
    lines: ['Где зарплата, ирод?!', 'Я тебе покажу рыбалку!', 'Опять нажрался!', 'Участковому позвоню!']
  },
  {
    id: 'lyoha', name: 'Лёха Семечка', style: 'Школа корточек',
    perk: 'Сидит на корточках (S) — лузгает семки и лечится',
    way: { name: 'Бьёт по ногам', tip: 'Подсечку пропускай прыжком и не давай лузгать.', low: 2.4, atk: 1.2, think: .92 },
    hp: 105, spd: 1.06, dmg: 1.05, tol: 1, wpn: 1, thr: 1,
    skin: '#e0a27e', top: '#1f2f63', legs: '#1f2f63', shoe: '#e8e4dc', hair: '#5a4332', hat: '#5b5f55',
    w: 23, belly: 4, arm: 1, leg: .95, L: 80, torso: 'track', shoes: 'sneakers',
    lines: ['Есть чё? А если найду?', 'Э, слышь, сюда иди!', 'Семки есть?', 'Ты с какого района?']
  },
  {
    id: 'zahar', name: 'Дед Захар', style: 'Клюка мудрости',
    perk: 'Клюка всегда при нём: бросил — сама вернётся в руку',
    way: { name: 'Выжидает', tip: 'Сам лезет редко, зато отвечает. Успей выпить, пока он ждёт.', wait: .4, block: 1.2, dodge: 1.5, counter: 1 },
    hp: 107, spd: .96, dmg: 1.05, tol: .8, wpn: 1, thr: 1, cane: true,
    skin: '#dba58c', top: '#5d6350', legs: '#4a3f45', shoe: '#6a6660', hair: '#ece8e0', hat: '#b23a48',
    w: 24, belly: 8, arm: 1.05, leg: .96, L: 76, torso: 'vatnik', shoes: 'boots',
    lines: ['Вот в наше время дрались!', 'Молокосос!', 'Я ещё ого-го!', 'Уступи место, хамло!']
  },
  {
    id: 'vovan', name: 'Вован Электрик', style: 'Двести двадцать',
    perk: 'Сильный удар без оружия бьёт током раз в 7 секунд',
    way: { name: 'Копит на сильный', tip: 'Сильный удар медленный: уворачивайся и отвечай.', heavy: 2.2 },
    hp: 106, spd: 1.02, dmg: 1.05, tol: 1, wpn: 1, thr: 1, shock: true,
    skin: '#d99c7c', top: '#2f6a9a', legs: '#2f6a9a', shoe: '#3a2c2a', hair: '#33262a', hat: '#f08a24',
    w: 25, belly: 12, arm: 1.08, leg: 1, L: 81, torso: 'overall', shoes: 'boots',
    lines: ['Не влезай — убью!', 'Фаза, ноль и в глаз!', 'Ща заземлю!', 'Кто пробки выкрутил?!']
  },
  {
    id: 'kuzmich', name: 'Кузьмич Рыбак', style: 'Подсекающая щука',
    perk: 'Пустыми руками (I) кидает спиннинг и тащит соперника к себе',
    way: { name: 'Держит на крючке', tip: 'Подойди вплотную: спиннинг нужен ему на расстоянии.', hook: 2, wait: .1, atk: 1.2, block: 1.15 },
    hp: 102, spd: .97, dmg: 1.02, tol: .85, wpn: 1, thr: 1, hook: true,
    skin: '#cf8e6c', top: '#7c7a48', legs: '#4c5a3e', shoe: '#2f4a3c', hair: '#b0622e', hat: '#c9b98a',
    w: 26, belly: 17, arm: 1.08, leg: 1.04, L: 80, torso: 'vest', shoes: 'boots',
    lines: ['Во-от такая щука была!', 'Клюёт!', 'Тихо! Рыбу распугаешь!', 'За рыбалку!']
  }
];

// Второй такой же боец: другая одежда и имя, чтобы не путать
const TWINS = {
  tolik: { name: 'Двойник Толика', top: '#2f9c8c', legs: '#7a2338', shoe: '#e0a030', hair: '#c9a24a' },
  mihalych: { name: 'Двойник Михалыча', stripe: '#d0302f', hat: '#a32a30', legs: '#39406e', shoe: '#6b4427', hair: '#4a3a34' },
  senya: { name: 'Двойник Сени', top: '#3d7088', legs: '#7a6a3a', shoe: '#2d2a38', scarf: '#efc03a', hat: '#a5482f', hair: '#c9c2b8' },
  zina: { name: 'Сестра Зины', top: '#23877f', legs: '#c98b78', shoe: '#c8323a', hair: '#40304e' },
  lyoha: { name: 'Двойник Лёхи', top: '#a3262f', legs: '#a3262f', shoe: '#2a2a30', hat: '#2b2b33', hair: '#c2a068' },
  zahar: { name: 'Двойник Захара', top: '#3f5a78', legs: '#5a4a34', shoe: '#3a2c2a', hat: '#2f8a5a', hair: '#8f8a88' },
  vovan: { name: 'Двойник Вована', top: '#c9582c', legs: '#c9582c', shoe: '#2d2a38', hat: '#e8e4dc', hair: '#a5482f' },
  kuzmich: { name: 'Двойник Кузьмича', top: '#8a3f3a', legs: '#4a4658', shoe: '#6b4427', hat: '#5f7a52', hair: '#d8d2c8' }
};
// Босс «Ночи на районе»: выбрать его нельзя
const BOSS = {
  id: 'cop', name: 'Участковый', style: 'Протокол тигра', seize: true,
  perk: 'Сильным ударом отбирает предмет себе',
  way: { name: 'Конфискует', tip: 'Сильным ударом отбирает бутылку: пей сразу, не носи в руках.', heavy: 1.8, greed: .6, block: 1.2 },
  hp: 120, spd: .98, dmg: 1.06, tol: .7, wpn: 1.1, thr: 1,
  skin: '#d99a80', top: '#4a5f86', legs: '#2f3a58', shoe: '#241d28', hair: '#4a3328', hat: '#3c4f78',
  w: 27, belly: 20, arm: 1.12, leg: 1.04, L: 84, torso: 'uniform', shoes: 'boots',
  lines: ['Нарушаем, граждане?', 'Пройдёмте!', 'Это вещественное доказательство!', 'Протокол составлять будем?']
};
const twin = ch => Object.assign({}, ch, TWINS[ch.id]);
// Та же фигура в другой одежде: имя и сила прежние
const redress = (ch, second) => {
  const look = TWINS[ch.id], own = CHARS.find(c => c.id === ch.id), next = { ...ch };
  for (const k in look) if (k !== 'name') next[k] = (second ? look : own)[k];
  return next;
};
const habit = c => `${c.name}: ${c.way.name.toLowerCase()}. ${c.way.tip}`; // повадка соперника одной строкой
const who = n => n < CHARS.length ? CHARS[n] : n < CHARS.length * 2 ? twin(CHARS[n - CHARS.length]) : BOSS; // 0–7 бойцы, 8–15 их двойники, дальше босс

/* ---------- позы ---------- */
const BASE = {
  hx: 0, hy: 0, lean: .08, hd: 0,
  fFx: 38, fFy: 0, fBx: -36, fBy: 0,
  hFx: 58, hFy: -10, hBx: 30, hBy: 8,
  rot: 0, dy: 0, aF: 0, aB: 0, w: -1.05, spin: 0
};
const PK = Object.keys(BASE);
const P = o => Object.assign({}, BASE, o);
function mix(a, b, k) { const r = {}; for (const i of PK) r[i] = a[i] + (b[i] - a[i]) * k; return r; }

const POSE = {
  guard: P({}),
  // «пьяный мастер»: рука с невидимой рюмкой, вес на задней ноге
  drunk: P({ hx: -8, hy: 16, lean: -.2, hd: .1, fFx: 48, fBx: -26, hFx: 60, hFy: -30, hBx: -16, hBy: 30, w: -1.3 }),
  jump: P({ hy: -4, lean: .1, fFx: 26, fFy: -46, fBx: -18, fBy: -12, hFx: 52, hFy: -44, hBx: -54, hBy: -34, aB: .6 }),
  fall: P({ hy: 0, lean: .16, fFx: 30, fFy: -20, fBx: -30, fBy: -30, hFx: 48, hFy: -52, hBx: -44, hBy: -52, aB: .8 }),
  crouch: P({ hy: 46, lean: .22, fFx: 50, fBx: -34, hFx: 52, hFy: -4, hBx: 24, hBy: 4 }),
  block: P({ hx: -8, hy: 12, lean: -.06, hd: .16, hFx: 34, hFy: -34, hBx: 36, hBy: -14, w: -1.5 }),
  hit: P({ hx: -14, hy: 8, lean: -.42, hd: -.45, hFx: 30, hFy: 26, hBx: -30, hBy: 14, w: .6 }),
  hitLow: P({ hx: -12, hy: 14, lean: .62, hd: .3, hFx: 10, hFy: 44, hBx: 14, hBy: 40, w: 1.2 }),
  air: P({ lean: -.5, hd: -.5, rot: -.75, dy: 10, fFx: 40, fFy: -26, fBx: 10, fBy: -8, hFx: 30, hFy: -46, hBx: -30, hBy: -50, w: -.4 }),
  lying: P({ lean: -.03, hd: .1, rot: -1.52, dy: 84, fFx: 16, fFy: -8, fBx: -4, fBy: 0, hFx: 30, hFy: 40, hBx: -14, hBy: -46, aF: -.3, aB: -.2, w: 1.4 }),
  prone: P({ lean: .06, hd: .2, rot: 1.5, dy: 86, fFx: 4, fFy: -4, fBx: -12, fBy: 0, hFx: 34, hFy: -34, hBx: 26, hBy: 50, aF: 1, aB: 1, w: 0 }),
  sit: P({ hy: 78, lean: -.1, hd: .5, fFx: 74, fFy: 0, fBx: 58, fBy: 0, aF: -.8, aB: -.8, hFx: 20, hFy: 56, hBx: -24, hBy: 62, w: .5 }),
  stun: P({ hy: 10, lean: .2, hd: .35, hFx: 14, hFy: 62, hBx: -4, hBy: 62, w: 1.4 }),
  drink: P({ hx: -6, hy: 4, lean: -.22, hd: -.5, hFx: 30, hFy: -40, hBx: -26, hBy: 52, w: -.62 }),
  crane: P({ hy: -6, lean: 0, fFx: 16, fFy: -74, fBx: 0, aF: .5, hFx: 62, hFy: -44, hBx: -62, hBy: -44 }),
  tuck: P({ hy: 22, lean: 1.0, hd: .7, fFx: 34, fFy: -26, fBx: 12, fBy: -20, hFx: 28, hFy: 40, hBx: 22, hBy: 44, w: .3 }),
  limbo: P({ hx: 14, hy: 34, lean: -1.12, hd: .4, fFx: 46, fBx: -8, hFx: -8, hFy: 46, hBx: -44, hBy: 30 }),
  // полёт на ранце: ноги болтаются, корпус наклонён вниз
  fly: P({ hy: -4, lean: .34, hd: .12, fFx: 14, fFy: -34, fBx: -34, fBy: -44, aF: .5, aB: .9, hFx: 46, hFy: 6, hBx: -34, hBy: 10 }),
  puke: P({ hx: -8, hy: -8, lean: .86, hd: .3, fFx: -4, fFy: -40, fBx: -48, fBy: -56, aF: .7, aB: 1, hFx: 10, hFy: 52, hBx: -40, hBy: 20 }),
  pickup: P({ hy: 52, lean: .85, hd: -.3, fFx: 44, hFx: 34, hFy: 66, hBx: -20, hBy: 20, w: .1 })
};

/* ---------- примитивы ---------- */
function capsule(c, x1, y1, r1, x2, y2, r2) {
  const a = Math.atan2(y2 - y1, x2 - x1), h = Math.PI / 2;
  c.beginPath(); c.arc(x1, y1, r1, a + h, a - h); c.arc(x2, y2, r2, a - h, a + h); c.closePath();
}
function ik(ax, ay, bx, by, l1, l2, bend) {
  let dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || .01;
  const m = clamp(d, Math.abs(l1 - l2) + 6, l1 + l2 - .5);
  dx *= m / d; dy *= m / d; d = m;
  const a = Math.atan2(dy, dx) + bend * Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  return [ax, ay, ax + Math.cos(a) * l1, ay + Math.sin(a) * l1, ax + dx, ay + dy];
}
function limb(c, p, r, cols, dark) {
  // p: x0,y0,x1,y1,x2,y2 ; r: r0,r1,r2 ; cols: цвет верхнего и нижнего сегмента
  const f = dark ? .66 : 1, o = 2.8;
  c.fillStyle = INK;
  capsule(c, p[0], p[1], r[0] + o, p[2], p[3], r[1] + o); c.fill();
  capsule(c, p[2], p[3], r[1] + o, p[4], p[5], r[2] + o); c.fill();
  for (const seg of [1, 0]) {
    const i = seg * 2, col = cols[seg], ra = r[seg], rb = r[seg + 1];
    c.fillStyle = shade(col, .74 * f);
    capsule(c, p[i], p[i + 1], ra, p[i + 2], p[i + 3], rb); c.fill();
    c.fillStyle = shade(col, f);
    capsule(c, p[i] - ra * .12, p[i + 1] - ra * .2, ra * .78, p[i + 2] - rb * .12, p[i + 3] - rb * .2, rb * .78); c.fill();
  }
}
const ell = (c, x, y, rx, ry, a = 0) => { c.beginPath(); c.ellipse(x, y, rx, ry, a, 0, TAU); };
function ink(c, fill, lw = 2.6) { if (fill) { c.fillStyle = fill; c.fill(); } c.strokeStyle = INK; c.lineWidth = lw; c.stroke(); }

// отравился: зелёное лицо
const _sick = {};
const sickly = ch => _sick[ch.name] || (_sick[ch.name] = Object.assign({}, ch, { skin: '#9dc65a' }));

/* ---------- голова ---------- */
function drawHead(c, ch, face, t, bac) {
  const s = ch.skin, red = clamp(bac / 4, 0, 1);
  c.save(); c.lineJoin = c.lineCap = 'round';
  // волосы сзади
  if (ch.id === 'zina') { ell(c, -6, -8, 28, 27); ink(c, ch.hair); }
  if (ch.id === 'senya') { // борода и лохмы
    c.beginPath(); c.moveTo(-22, 0); c.quadraticCurveTo(-30, 22, -14, 28); c.lineTo(-2, 20); c.closePath(); ink(c, ch.hair);
  }
  // череп
  c.beginPath(); c.moveTo(-22, -4);
  c.bezierCurveTo(-25, -35, 20, -37, 23, -9); c.lineTo(24, 2);
  c.bezierCurveTo(26, 12, 23, 20, 16, 25); c.bezierCurveTo(7, 31, -5, 29, -11, 22);
  c.bezierCurveTo(-19, 16, -22, 8, -22, -4); c.closePath();
  ink(c, s);
  c.save(); c.clip();
  c.fillStyle = shade(s, .76); c.globalAlpha = .75; ell(c, -20, 8, 16, 34, .2); c.fill();
  c.globalAlpha = 1;
  if (['tolik', 'mihalych', 'lyoha', 'vovan', 'kuzmich', 'cop'].includes(ch.id)) { // щетина
    c.fillStyle = 'rgba(70,52,60,.36)';
    c.beginPath(); c.moveTo(-16, 6); c.quadraticCurveTo(0, 14, 8, 9); c.quadraticCurveTo(20, 6, 30, 12); c.lineTo(28, 36); c.lineTo(-20, 36); c.fill();
  }
  c.fillStyle = `rgba(214,48,52,${.28 + red * .4})`; ell(c, 6, 7, 9, 6); c.fill(); ell(c, 24, 6, 6, 6); c.fill();
  c.restore();

  // ухо
  ell(c, -13, 3, 6, 8, -.2); ink(c, shade(s, .92), 2.2);
  c.beginPath(); c.arc(-13, 3, 3, -1.6, 1.4); c.strokeStyle = shade(s, .55); c.lineWidth = 1.6; c.stroke();

  // глаза
  const hurt = face === 'h', ko = face === 'x', shut = ko || face === 'd' || face === 'b' || hurt || face === 'z';
  const blink = Math.sin(t * 1.3 + ch.w) > .985;
  c.fillStyle = shade(s, .62); c.globalAlpha = .7; ell(c, 5, 0, 6.5, 4.4); c.fill(); ell(c, 18, 0, 5.4, 4); c.fill(); c.globalAlpha = 1;
  if (ko) {
    c.strokeStyle = INK; c.lineWidth = 2.8;
    for (const x of [5, 18]) { c.beginPath(); c.moveTo(x - 4, -9); c.lineTo(x + 4, -1); c.moveTo(x + 4, -9); c.lineTo(x - 4, -1); c.stroke(); }
  } else if (shut || blink) {
    c.strokeStyle = INK; c.lineWidth = 2.6; c.beginPath();
    if (hurt) { c.moveTo(1, -8); c.lineTo(8, -4); c.lineTo(1, -1); c.moveTo(22, -8); c.lineTo(15, -4); c.lineTo(22, -1); }
    else { c.arc(5, -6, 4.6, .3, 2.8); c.moveTo(22, -5); c.arc(18, -6, 4, .3, 2.8); }
    c.stroke();
  } else {
    const wob = bac > 1.5 ? Math.sin(t * 2.3) * Math.min(bac, 4) * .7 : 0;
    ell(c, 5, -5, 6, 5.4); ink(c, bac > 2.2 ? '#ffdcd2' : '#fff6e8', 2);
    ell(c, 18, -5, 5, 5); ink(c, bac > 2.2 ? '#ffdcd2' : '#fff6e8', 2);
    c.fillStyle = INK; ell(c, 7 + wob, -4.6, 2.2, 2.4); c.fill(); ell(c, 19.4 - wob, -4.6, 2.1, 2.4); c.fill();
    // тяжёлые веки
    const lid = clamp(1.6 + bac * 1.1, 0, 6);
    c.fillStyle = shade(s, .84); c.fillRect(-1, -11, 13, lid); c.fillRect(13, -11, 11, lid);
    c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.moveTo(-1, -11 + lid); c.lineTo(11, -11 + lid); c.moveTo(13, -11 + lid); c.lineTo(23, -11 + lid); c.stroke();
  }
  // брови
  const mad = face === 'a' ? 5 : face === 'w' ? -3 : hurt ? -4 : 2;
  c.strokeStyle = shade(ch.hair, .6); c.lineWidth = ch.id === 'zina' ? 3 : 5;
  c.beginPath(); c.moveTo(-2, -14 - mad * .3); c.lineTo(9, -13 + mad * .7); c.moveTo(14, -13 + mad * .7); c.lineTo(24, -14 - mad * .3); c.stroke();
  // бланш
  if (ch.id === 'mihalych') { c.fillStyle = 'rgba(96,44,120,.42)'; ell(c, 6, 1, 8.5, 6); c.fill(); }

  // рот
  if (face === 'a' || hurt) {
    ell(c, 15, 18, face === 'a' ? 7.5 : 6, face === 'a' ? 7 : 5, .1); ink(c, '#5b1420', 2.4);
    c.fillStyle = '#f0e2bb'; c.fillRect(11, 12.6, 4, 3.4); c.fillRect(17.5, 12.8, 3, 3);
  } else if (face === 'w') {
    c.beginPath(); c.moveTo(5, 14); c.quadraticCurveTo(16, 18, 24, 12); c.quadraticCurveTo(20, 27, 11, 23); c.closePath(); ink(c, '#5b1420', 2.4);
    c.fillStyle = '#f0e2bb'; c.fillRect(10, 15.6, 4, 4); c.fillRect(18, 15, 3.4, 3.6);
  } else if (face === 'd' || face === 'b') {
    ell(c, 21, 16, 5, 5.4); ink(c, '#5b1420', 2.4);
    if (face === 'b') { c.fillStyle = 'rgba(214,48,52,.45)'; ell(c, 8, 14, 9, 8); c.fill(); }
  } else {
    c.strokeStyle = INK; c.lineWidth = 2.6; c.beginPath(); c.moveTo(8, 18); c.quadraticCurveTo(15, 15 + Math.sin(t * 2) * 1.5, 22, 18); c.stroke();
  }

  // нос картошкой
  ell(c, 25, 4, 8.6, 7.4, .15); ink(c, red > .5 ? '#dd4a3f' : '#d9644f', 2.4);
  c.fillStyle = 'rgba(255,225,200,.7)'; ell(c, 24, 1, 3, 1.8, -.3); c.fill();

  // отличительное
  if (ch.id === 'tolik') {
    c.beginPath(); c.moveTo(-23, -12); c.bezierCurveTo(-29, 0, -24, 12, -17, 12); c.lineTo(-17, -4); c.lineTo(-10, -9); c.quadraticCurveTo(-16, -16, -23, -12); ink(c, ch.hair, 2.2);
    c.strokeStyle = shade(ch.hair, .7); c.lineWidth = 1.8; // зачёс
    for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-18 + i * 2, -18 - i * 2.4); c.quadraticCurveTo(0, -36 + i * 1.5, 16 - i * 2, -24 + i * 2 + Math.sin(t * 3 + i) * 1.2); c.stroke(); }
    c.fillStyle = '#e8d6b6'; c.save(); c.translate(-3, -20); c.rotate(-.5); c.fillRect(-8, -3, 16, 6); c.strokeStyle = shade('#e8d6b6', .7); c.lineWidth = 1; c.strokeRect(-8, -3, 16, 6); c.restore(); // пластырь
  }
  if (ch.id === 'mihalych') {
    c.beginPath(); c.moveTo(6, 12); c.quadraticCurveTo(18, 6, 29, 13); c.quadraticCurveTo(27, 19, 18, 15); c.quadraticCurveTo(10, 21, 4, 18); c.closePath(); ink(c, ch.hair, 2.2);
    // кепка-аэродром
    c.beginPath(); c.moveTo(-27, -14); c.bezierCurveTo(-34, -42, 16, -46, 26, -22); c.lineTo(22, -14); c.quadraticCurveTo(0, -20, -27, -14); c.closePath(); ink(c, ch.hat || '#59626e');
    c.beginPath(); c.moveTo(14, -21); c.quadraticCurveTo(34, -24, 40, -13); c.quadraticCurveTo(28, -15, 16, -14); c.closePath(); ink(c, shade(ch.hat || '#59626e', .75));
    c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 2; c.beginPath(); c.moveTo(-22, -26); c.quadraticCurveTo(-4, -37, 16, -29); c.stroke();
    ell(c, -3, -38, 3, 2); c.fillStyle = INK; c.fill();
  }
  if (ch.id === 'senya') {
    c.beginPath(); c.moveTo(-14, 8); c.quadraticCurveTo(-2, 13, 6, 11); c.quadraticCurveTo(16, 7, 27, 12);
    c.quadraticCurveTo(31, 26, 24, 38); c.lineTo(18, 34); c.lineTo(13, 46); c.lineTo(6, 37); c.lineTo(-1, 43); c.lineTo(-6, 32); c.quadraticCurveTo(-16, 24, -14, 8); c.closePath(); ink(c, ch.hair);
    c.strokeStyle = shade(ch.hair, 1.35); c.lineWidth = 1.8; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-6 + i * 8, 22); c.lineTo(-3 + i * 6, 34); c.stroke(); }
    if (face === 'a' || hurt || face === 'w') { ell(c, 15, 19, 6.5, 5); ink(c, '#5b1420', 2.2); c.fillStyle = '#f0e2bb'; c.fillRect(12, 15, 4, 3); }
    else { c.strokeStyle = INK; c.lineWidth = 2.4; c.beginPath(); c.moveTo(9, 18); c.lineTo(21, 18); c.stroke(); }
    // ушанка: одно ухо вверх, другое болтается
    const fl = Math.sin(t * 5) * 3;
    c.beginPath(); c.moveTo(-24, -14); c.quadraticCurveTo(-36, 2, -27, 22 + fl); c.quadraticCurveTo(-18, 24, -13, 12); c.lineTo(-10, -12); c.closePath(); ink(c, '#5a4334');
    c.beginPath(); c.moveTo(-26, -13); c.bezierCurveTo(-32, -46, 24, -48, 27, -14); c.closePath(); ink(c, ch.hat || '#48525c');
    c.beginPath(); c.moveTo(14, -36); c.quadraticCurveTo(38, -52, 42, -34 + fl); c.quadraticCurveTo(34, -24, 22, -24); c.closePath(); ink(c, '#5a4334');
    c.beginPath(); c.moveTo(-29, -12); c.quadraticCurveTo(-30, -24, -20, -24); c.quadraticCurveTo(4, -30, 25, -24); c.quadraticCurveTo(33, -20, 29, -11); c.quadraticCurveTo(0, -18, -29, -12); c.closePath(); ink(c, '#7b5f49');
  }
  if (ch.id === 'lyoha') {
    c.beginPath(); c.moveTo(-22, -12); c.lineTo(-23, 4); c.lineTo(-17, 6); c.lineTo(-13, -10); c.closePath(); ink(c, ch.hair, 2);
    c.beginPath(); c.moveTo(-27, -13); c.bezierCurveTo(-30, -36, 4, -42, 24, -25); c.lineTo(25, -15); c.quadraticCurveTo(0, -21, -27, -13); c.closePath(); ink(c, ch.hat);
    c.beginPath(); c.moveTo(10, -25); c.quadraticCurveTo(30, -29, 37, -16); c.quadraticCurveTo(25, -17, 12, -15); c.closePath(); ink(c, shade(ch.hat, .72));
    c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 1.6; c.beginPath(); for (const x of [-18, -8, 2]) { c.moveTo(x, -17); c.lineTo(x + 5, -33); } c.moveTo(-26, -21); c.quadraticCurveTo(-4, -31, 20, -24); c.stroke();
    ell(c, 24, 21, 3.4, 1.9, .6); ink(c, '#2a2024', 1.2); ell(c, 9, 23, 3.2, 1.8, -.5); ink(c, '#2a2024', 1.2); // шелуха
    if (face === 'a' || face === 'w') { c.fillStyle = '#ffd040'; c.fillRect(11, 14, 4, 4); }
  }
  if (ch.id === 'zahar') {
    c.beginPath(); c.moveTo(-14, 8); c.quadraticCurveTo(-4, 16, 4, 13); c.quadraticCurveTo(16, 8, 27, 13); c.quadraticCurveTo(29, 26, 14, 39); c.quadraticCurveTo(-6, 34, -14, 8); c.closePath(); ink(c, ch.hair);
    ell(c, 15, 19, face === 'a' || hurt ? 6 : 6, face === 'a' || hurt ? 5 : 1.6); c.fillStyle = '#5b1420'; c.fill();
    c.strokeStyle = INK; c.lineWidth = 2.4; ell(c, 5, -4, 9, 8.4); c.fillStyle = 'rgba(200,232,240,.28)'; c.fill(); c.stroke(); ell(c, 21, -4, 7.4, 8); c.fill(); c.stroke(); c.beginPath(); c.moveTo(-4, -4); c.lineTo(-14, -2); c.stroke();
    c.strokeStyle = INK; c.lineWidth = 7; c.beginPath(); c.moveTo(-5, -15); c.lineTo(9, -13); c.moveTo(15, -13); c.lineTo(28, -17); c.stroke(); c.strokeStyle = ch.hair; c.lineWidth = 4; c.stroke();
    // шапка-петушок
    c.beginPath(); c.moveTo(-26, -13); c.bezierCurveTo(-28, -40, -10, -44, -2, -44); c.lineTo(8, -58); c.lineTo(15, -44); c.bezierCurveTo(24, -38, 26, -26, 25, -15); c.quadraticCurveTo(0, -23, -26, -13); c.closePath(); ink(c, ch.hat);
    c.strokeStyle = '#fff3dc'; c.lineWidth = 4; c.beginPath(); c.moveTo(-26, -24); c.quadraticCurveTo(0, -34, 24, -26); c.stroke(); ell(c, 8, -59, 6, 6); ink(c, '#fff3dc', 2.4);
  }
  if (ch.id === 'vovan') {
    c.beginPath(); c.moveTo(-22, 4); for (const [x, y] of [[-32, -2], [-24, -6], [-35, -14], [-22, -15]]) c.lineTo(x, y); c.lineTo(-13, -10); c.lineTo(-15, 2); c.closePath(); ink(c, ch.hair, 2.2);
    c.beginPath(); c.moveTo(-26, -14); c.bezierCurveTo(-28, -50, 22, -52, 26, -15); c.closePath(); ink(c, ch.hat);
    c.beginPath(); c.moveTo(-31, -13); c.quadraticCurveTo(0, -22, 37, -13); c.lineTo(35, -8); c.quadraticCurveTo(0, -17, -30, -8); c.closePath(); ink(c, shade(ch.hat, .8));
    c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineWidth = 3; c.beginPath(); c.moveTo(-15, -28); c.quadraticCurveTo(-10, -37, -1, -39); c.stroke();
    c.beginPath(); c.moveTo(9, -39); c.lineTo(2, -27); c.lineTo(8, -27); c.lineTo(4, -17); c.lineTo(15, -30); c.lineTo(9, -30); c.lineTo(13, -39); c.closePath(); ink(c, '#ffe04a', 1.6);
    c.fillStyle = 'rgba(35,24,34,.45)'; ell(c, -3, 12, 7, 4, .5); c.fill(); ell(c, 16, 9, 4, 2.6, -.4); c.fill();
  }
  if (ch.id === 'kuzmich') {
    c.beginPath(); c.moveTo(-20, -8); c.lineTo(-22, 14); c.quadraticCurveTo(-12, 22, -7, 14); c.lineTo(-11, -8); c.closePath(); ink(c, ch.hair, 2.2);
    c.beginPath(); c.moveTo(15, 9); c.quadraticCurveTo(26, 7, 33, 19); c.quadraticCurveTo(24, 23, 16, 15); c.quadraticCurveTo(8, 25, -2, 20); c.quadraticCurveTo(3, 9, 15, 9); c.closePath(); ink(c, ch.hair, 2.4);
    c.beginPath(); c.moveTo(-20, -18); c.lineTo(-15, -39); c.quadraticCurveTo(2, -45, 17, -39); c.lineTo(22, -18); c.closePath(); ink(c, ch.hat);
    c.beginPath(); c.moveTo(-34, -7); c.quadraticCurveTo(-22, -23, 0, -23); c.quadraticCurveTo(26, -23, 38, -8); c.quadraticCurveTo(4, -18, -34, -7); c.closePath(); ink(c, shade(ch.hat, .84));
    c.beginPath(); c.moveTo(-17, -29); c.lineTo(19, -29); c.strokeStyle = '#6a4a34'; c.lineWidth = 4; c.stroke();
    c.strokeStyle = '#e8eef0'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(10, -37); c.lineTo(10, -27); c.arc(6.5, -27, 3.5, 0, 2.6); c.stroke(); ell(c, -8, -32, 5, 3, .5); ink(c, '#e2503c', 1.6);
  }
  if (ch.id === 'cop') {
    c.beginPath(); c.moveTo(-22, -10); c.lineTo(-22, 8); c.lineTo(-15, 10); c.lineTo(-12, -10); c.closePath(); ink(c, ch.hair, 2.2);
    c.beginPath(); c.moveTo(3, 15); c.quadraticCurveTo(10, 7, 17, 11); c.quadraticCurveTo(25, 7, 31, 15); c.quadraticCurveTo(24, 18, 17, 15); c.quadraticCurveTo(10, 19, 3, 15); c.closePath(); ink(c, ch.hair, 2.2);
    // фуражка
    c.beginPath(); c.moveTo(-25, -24); c.bezierCurveTo(-46, -42, -28, -54, 2, -56); c.bezierCurveTo(32, -58, 46, -42, 27, -25); c.closePath(); ink(c, ch.hat);
    c.beginPath(); c.moveTo(-26, -12); c.lineTo(-25, -26); c.quadraticCurveTo(2, -34, 27, -26); c.lineTo(28, -14); c.quadraticCurveTo(2, -22, -26, -12); c.closePath(); ink(c, '#b5323a', 2.6);
    c.beginPath(); c.moveTo(6, -18); c.quadraticCurveTo(30, -20, 41, -7); c.quadraticCurveTo(24, -12, 7, -13); c.closePath(); ink(c, '#241d28', 2.6);
    starPath(c, 13, -36, 7.5, 3.4, 5); ink(c, '#f0c040', 1.8);
  }
  if (ch.id === 'zina') {
    c.beginPath(); c.moveTo(-22, -2); c.bezierCurveTo(-30, -38, 22, -42, 26, -14); c.quadraticCurveTo(10, -22, -4, -14); c.quadraticCurveTo(-12, -10, -14, -2); c.closePath(); ink(c, ch.hair);
    for (const [x, y, a] of [[-24, -14, 1.2], [-14, -30, .6], [4, -36, 0], [20, -27, -.6]]) { // бигуди
      c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.roundRect(-10, -7, 20, 14, 6); ink(c, '#ef9fbd', 2.2);
      c.strokeStyle = 'rgba(120,20,70,.45)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-4, -6); c.lineTo(-4, 6); c.moveTo(3, -6); c.lineTo(3, 6); c.stroke(); c.restore();
    }
    c.strokeStyle = '#c21f4a'; c.lineWidth = 3; if (face === 'n') { c.beginPath(); c.moveTo(9, 17); c.quadraticCurveTo(16, 14, 23, 17); c.stroke(); }
    c.fillStyle = 'rgba(70,140,190,.5)'; ell(c, 5, -11, 6, 2.4); c.fill(); ell(c, 18, -11, 5, 2.2); c.fill();
    ell(c, -13, 13, 3, 3); ink(c, '#f2c53d', 1.6);
  }
  c.restore();
}

/* ---------- кисти, ступни ---------- */
function drawHand(c, x, y, a, ch, open, dark, glove) {
  const col = shade(ch.skin, dark ? .7 : 1);
  c.save(); c.translate(x, y); c.rotate(a);
  if (open) {
    c.lineCap = 'round';
    for (let i = 0; i < 4; i++) { c.strokeStyle = INK; c.lineWidth = 8.4; c.beginPath(); c.moveTo(4, -5 + i * 3.4); c.lineTo(17 - Math.abs(i - 1.4) * 1.6, -9 + i * 4.6); c.stroke(); }
    for (let i = 0; i < 4; i++) { c.strokeStyle = col; c.lineWidth = 4.4; c.beginPath(); c.moveTo(4, -5 + i * 3.4); c.lineTo(17 - Math.abs(i - 1.4) * 1.6, -9 + i * 4.6); c.stroke(); }
    ell(c, 3, 0, 9.5, 9); ink(c, col, 2.4);
    c.strokeStyle = INK; c.lineWidth = 7.4; c.beginPath(); c.moveTo(2, -6); c.lineTo(7, -13); c.stroke(); c.strokeStyle = col; c.lineWidth = 4; c.stroke();
  } else {
    c.beginPath(); c.roundRect(-6, -10, 19, 20, 7); ink(c, col, 2.6);
    c.strokeStyle = shade(ch.skin, .55); c.lineWidth = 1.7; c.beginPath();
    for (let i = 0; i < 3; i++) { c.moveTo(6, -5 + i * 5); c.lineTo(12, -5 + i * 5); } c.stroke();
  }
  if (glove) { c.fillStyle = shade('#3d4a3a', dark ? .7 : 1); c.beginPath(); c.roundRect(-8, -9.4, 12, 19, 4); ink(c, c.fillStyle, 2); }
  c.restore();
}
function drawFoot(c, x, y, a, ch, dark) {
  const f = dark ? .66 : 1, col = shade(ch.shoe, f);
  c.save(); c.translate(x, y); c.rotate(a);
  if (ch.shoes === 'boots') {
    c.beginPath(); c.moveTo(-11, -26); c.lineTo(9, -26); c.lineTo(10, -7); c.quadraticCurveTo(28, -6, 29, 6); c.lineTo(29, 10); c.lineTo(-12, 10); c.closePath(); ink(c, col);
    c.fillStyle = INK; c.fillRect(-13, 7, 43, 4);
    c.strokeStyle = 'rgba(255,255,255,.2)'; c.lineWidth = 2; c.beginPath(); c.moveTo(-5, -21); c.lineTo(-5, -6); c.moveTo(13, -1); c.lineTo(22, 1); c.stroke();
  } else if (ch.shoes === 'slides') { // носки с шлёпанцами
    c.beginPath(); c.moveTo(-9, -20); c.lineTo(8, -20); c.lineTo(9, -5); c.quadraticCurveTo(27, -5, 27, 6); c.lineTo(-10, 7); c.closePath(); ink(c, shade('#d9d6cf', f));
    c.strokeStyle = shade('#b33a3a', f); c.lineWidth = 2.6; c.beginPath(); c.moveTo(-8, -15); c.lineTo(8, -15); c.stroke();
    c.beginPath(); c.roundRect(-13, 4, 44, 7, 3); ink(c, shade('#22324e', f), 2.2);
    c.beginPath(); c.moveTo(5, 5); c.quadraticCurveTo(13, -13, 24, 4); c.closePath(); ink(c, col, 2.2);
  } else if (ch.shoes === 'sneakers') {
    c.beginPath(); c.moveTo(-10, -13); c.lineTo(8, -14); c.quadraticCurveTo(13, -5, 26, -3); c.quadraticCurveTo(31, 0, 30, 6); c.lineTo(-11, 6); c.closePath(); ink(c, col);
    c.beginPath(); c.roundRect(-13, 4, 45, 7, 3); ink(c, shade('#f6f2ea', f), 2.2); c.strokeStyle = shade('#c23a4c', f); c.lineWidth = 2.4; c.beginPath(); for (const x of [-2, 4, 10]) { c.moveTo(x, 3); c.lineTo(x + 4, -7); } c.stroke();
  } else { // пушистые тапки
    c.beginPath(); c.roundRect(-12, 5, 42, 6, 3); ink(c, shade('#8a5a2a', f), 2.2);
    c.beginPath(); c.moveTo(-9, 6); c.quadraticCurveTo(-8, -9, 5, -9); c.quadraticCurveTo(30, -9, 30, 6); c.closePath(); ink(c, col);
    ell(c, 21, -8, 7, 6); ink(c, shade('#fff0d8', f), 2);
  }
  c.restore();
}

/* ---------- туловище ---------- */
function torsoPath(c, w, b, L) {
  c.beginPath(); c.moveTo(-w * .82, 10);
  c.bezierCurveTo(-w * 1.02, -L * .35, -w * 1.2, -L * .7, -w * .86, -L - 4);
  c.quadraticCurveTo(0, -L - 17, w * .9, -L - 1);
  c.bezierCurveTo(w * 1.12, -L * .72, w + b, -L * .55, w * .8 + b, -L * .16);
  c.bezierCurveTo(w * .8 + b * .8, 6, w * .6, 14, w * .45, 14); c.closePath();
}
function drawTorso(c, ch, t) {
  const { w, belly: b, L } = ch;
  torsoPath(c, w, b, L); ink(c, ch.top, 5.2);
  c.save(); torsoPath(c, w, b, L); c.clip();
  if (ch.torso === 'telnyashka') {
    c.strokeStyle = ch.stripe || '#2f5fa8'; c.lineWidth = 6.4;
    for (let y = 8; y > -L - 20; y -= 14) { c.beginPath(); c.moveTo(-60, y - 3); c.quadraticCurveTo(10, y + 9, 70, y - 5); c.stroke(); }
  }
  if (ch.torso === 'tank') { // вырез, пятна, пузо
    c.fillStyle = ch.skin; c.beginPath(); c.moveTo(-2, -L - 20); c.quadraticCurveTo(9, -L * .62, w + 4, -L * .84); c.lineTo(w + 8, -L - 20); c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke();
    c.fillStyle = ch.skin; c.beginPath(); c.moveTo(-w * 1.4, -L * .55); c.quadraticCurveTo(-w * .4, -L * .7, -w * .5, -L - 14); c.lineTo(-w * 1.5, -L - 14); c.fill();
    c.fillStyle = 'rgba(168,118,52,.42)'; ell(c, 20, -36, 10, 7, .4); c.fill(); ell(c, 30, -22, 5, 7); c.fill(); ell(c, -4, -18, 6, 4); c.fill();
    c.strokeStyle = 'rgba(90,60,50,.55)'; c.lineWidth = 1.4; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(10 + i * 2.6, -L + 6 + i % 2 * 5); c.lineTo(12 + i * 2.6, -L + 11 + i % 2 * 5); c.stroke(); }
    c.fillStyle = ch.skin; c.beginPath(); c.moveTo(0, 2); c.quadraticCurveTo(26, -4, 60, -10); c.lineTo(60, 20); c.lineTo(0, 20); c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.moveTo(-30, 2); c.quadraticCurveTo(24, -2, 60, -11); c.stroke();
  }
  if (ch.torso === 'coat') {
    c.fillStyle = '#a08c6a'; c.beginPath(); c.moveTo(6, -L - 20); c.lineTo(14, 20); c.lineTo(40, 20); c.lineTo(34, -L - 10); c.fill(); // свитер
    c.strokeStyle = '#6f5b40'; c.lineWidth = 3; for (let y = -L; y < 10; y += 12) { c.beginPath(); c.moveTo(6, y); c.lineTo(20, y + 5); c.lineTo(34, y); c.stroke(); }
    c.strokeStyle = INK; c.lineWidth = 2.4; c.beginPath(); c.moveTo(4, -L - 14); c.lineTo(13, 18); c.stroke();
    c.fillStyle = '#94453a'; c.save(); c.translate(-9, -26); c.rotate(.15); c.fillRect(-9, -9, 18, 18); c.strokeStyle = '#e8d6b6'; c.lineWidth = 1.6; c.setLineDash([3, 3]); c.strokeRect(-9, -9, 18, 18); c.restore();
  }
  if (ch.torso === 'track') { // олимпийка
    c.fillStyle = shade(ch.top, .7); c.beginPath(); c.moveTo(-60, -L * .72); c.lineTo(60, -L * .5); c.lineTo(60, -L - 30); c.lineTo(-60, -L - 30); c.fill();
    c.strokeStyle = '#f2f0ea'; c.lineWidth = 3; for (const k of [0, 6]) { c.beginPath(); c.moveTo(-60, -L * .72 + k); c.lineTo(60, -L * .5 + k); c.stroke(); }
    c.strokeStyle = '#d9dde2'; c.lineWidth = 3; c.setLineDash([4, 2]); c.beginPath(); c.moveTo(15, -L - 14); c.quadraticCurveTo(25, -L * .5, 17, 18); c.stroke(); c.setLineDash([]);
    c.strokeStyle = '#ffd040'; c.lineWidth = 3; c.beginPath(); c.moveTo(-4, -L - 2); c.quadraticCurveTo(12, -L + 22, 24, -L - 2); c.stroke();
    c.fillStyle = shade(ch.top, .6); c.fillRect(-60, 5, 140, 14);
  }
  if (ch.torso === 'vatnik') { // стёганка
    c.strokeStyle = 'rgba(25,14,28,.5)'; c.lineWidth = 2.2; for (let x = -30; x < 46; x += 11) { c.beginPath(); c.moveTo(x, -L - 20); c.quadraticCurveTo(x + 5, -L * .5, x, 18); c.stroke(); }
    c.fillStyle = '#c9a24a'; c.fillRect(-9, -40, 15, 18); c.strokeStyle = '#ece3c8'; c.lineWidth = 1.5; c.setLineDash([3, 2]); c.strokeRect(-9, -40, 15, 18); c.setLineDash([]);
    c.strokeStyle = INK; c.lineWidth = 2.4; c.beginPath(); c.moveTo(16, -L - 14); c.quadraticCurveTo(27, -L * .5, 19, 18); c.stroke(); for (const y of [-62, -44, -26, -8]) { ell(c, 21, y, 3, 3); ink(c, '#d9c9a0', 1.6); }
    c.fillStyle = shade(ch.top, .6); c.beginPath(); c.moveTo(-6, -L - 20); c.quadraticCurveTo(12, -L + 14, 34, -L - 14); c.fill();
  }
  if (ch.torso === 'overall') { // комбинезон электрика
    c.fillStyle = '#e8ded0'; c.beginPath(); c.moveTo(-60, -L * .62); c.lineTo(60, -L * .62); c.lineTo(60, -L - 30); c.lineTo(-60, -L - 30); c.fill();
    c.strokeStyle = shade(ch.top, 1); c.lineWidth = 9; c.beginPath(); c.moveTo(-10, -L - 14); c.lineTo(-6, -L * .55); c.moveTo(18, -L - 12); c.lineTo(26, -L * .55); c.stroke();
    c.strokeStyle = INK; c.lineWidth = 2.4; c.beginPath(); c.moveTo(-60, -L * .62); c.lineTo(60, -L * .62); c.stroke();
    c.fillStyle = '#f4e27a'; c.fillRect(-60, -L * .34, 140, 8); c.fillStyle = shade(ch.top, .66); c.fillRect(4, -L * .56, 24, 15);
    c.fillStyle = '#c23a4c'; c.fillRect(8, -L * .68, 4, 15); c.fillStyle = '#ffd040'; c.fillRect(17, -L * .66, 4, 12);
    c.fillStyle = '#6a4427'; c.fillRect(-60, 0, 140, 8); c.fillStyle = '#d9dde2'; c.fillRect(10, -1, 10, 10);
  }
  if (ch.torso === 'vest') { // рыбацкий жилет поверх свитера
    c.fillStyle = '#c9c0ae'; c.beginPath(); c.moveTo(4, -L - 20); c.lineTo(16, 20); c.lineTo(42, 20); c.lineTo(34, -L - 14); c.fill();
    c.strokeStyle = '#8f8778'; c.lineWidth = 2; for (let y = -L; y < 14; y += 8) { c.beginPath(); c.moveTo(2, y); c.lineTo(60, y - 3); c.stroke(); }
    c.fillStyle = ch.top; c.beginPath(); c.moveTo(-60, -L - 30); c.lineTo(3, -L - 20); c.lineTo(14, 20); c.lineTo(-60, 20); c.fill(); c.strokeStyle = INK; c.lineWidth = 2.4; c.beginPath(); c.moveTo(3, -L - 18); c.lineTo(14, 20); c.stroke();
    for (const [x, y] of [[-17, -58], [-14, -28]]) { c.beginPath(); c.roundRect(x, y, 20, 18, 3); ink(c, shade(ch.top, .8), 2); c.beginPath(); c.moveTo(x, y + 6); c.lineTo(x + 20, y + 6); c.stroke(); }
    ell(c, -5, -62, 5, 3); ink(c, '#e2503c', 1.6);
  }
  if (ch.torso === 'uniform') { // китель: рубашка с галстуком, погон, ремень, звезда
    c.fillStyle = '#dfe6ee'; c.beginPath(); c.moveTo(4, -L - 20); c.lineTo(17, -L * .55); c.lineTo(34, -L - 14); c.fill();
    c.fillStyle = '#241d28'; c.beginPath(); c.moveTo(14, -L - 6); c.lineTo(21, -L - 6); c.lineTo(20, -L * .6); c.lineTo(16, -L * .56); c.fill();
    c.strokeStyle = INK; c.lineWidth = 2.4; c.beginPath(); c.moveTo(2, -L - 18); c.lineTo(17, -L * .55); c.lineTo(34, -L - 14); c.moveTo(17, -L * .55); c.quadraticCurveTo(28, -L * .3, 20, 20); c.stroke();
    for (const y of [-34, -20]) { ell(c, 26, y, 2.8, 2.8); ink(c, '#f0c040', 1.4); }
    c.beginPath(); c.roundRect(-16, -L - 1, 21, 9, 3); ink(c, '#b5323a', 2); starPath(c, -5, -L + 3.500, 3.4, 1.5, 5); c.fillStyle = '#f0c040'; c.fill();
    starPath(c, -3, -L * .56, 8, 3.6, 5); ink(c, '#f0c040', 1.8);
    c.fillStyle = '#4a2f28'; c.fillRect(-60, -9, 140, 10); c.beginPath(); c.rect(12, -11, 15, 14); ink(c, '#d9c070', 2);
  }
  if (ch.torso === 'robe') {
    flowers(c, [[-14, -58], [4, -38], [24, -52], [-10, -16], [16, -12], [32, -28], [8, -70]]);
    c.fillStyle = ch.skin; c.beginPath(); c.moveTo(2, -L - 18); c.lineTo(16, -L * .62); c.lineTo(32, -L - 10); c.fill(); c.strokeStyle = '#f5d9a8'; c.lineWidth = 4.5; c.beginPath(); c.moveTo(0, -L - 14); c.lineTo(16, -L * .62); c.lineTo(20, 20); c.stroke();
  }
  // тень со спины, свет с груди
  c.fillStyle = 'rgba(52,20,62,.34)'; c.beginPath(); c.moveTo(-w * 1.6, -L - 20); c.lineTo(-w * .42, -L - 20); c.quadraticCurveTo(-w * .75, -L * .4, -w * .1, 20); c.lineTo(-w * 1.6, 20); c.fill();
  c.fillStyle = 'rgba(52,20,62,.22)'; c.beginPath(); c.moveTo(-10, 18); c.quadraticCurveTo(w + b * .5, 12, w + b, -L * .3); c.lineTo(w + b + 20, 20); c.fill();
  c.restore();
}
function flowers(c, list) {
  for (const [x, y] of list) {
    c.fillStyle = '#ffd9c4'; for (let i = 0; i < 5; i++) { ell(c, x + Math.cos(i * 1.257) * 4, y + Math.sin(i * 1.257) * 4, 3, 3); c.fill(); }
    c.fillStyle = '#f2b52e'; ell(c, x, y, 2.4, 2.4); c.fill();
  }
}

/* ---------- боец целиком ---------- */
const HIP = 104;
function drawFighter(c, ch, p, o) {
  const t = o.t || 0, bac = o.bac || 0;
  c.save(); c.lineJoin = 'round';
  c.translate(0, p.dy);
  const Hx = p.hx, Hy = -HIP + p.hy;
  if (p.spin) { c.translate(Hx, 0); const k = Math.cos(p.spin); c.scale(Math.abs(k) < .22 ? .22 * (k < 0 ? -1 : 1) : k, 1); c.translate(-Hx, 0); }
  if (p.rot) { c.translate(Hx, Hy); c.rotate(p.rot); c.translate(-Hx, -Hy); }

  const sx = Hx + Math.sin(p.lean) * ch.L, sy = Hy - Math.cos(p.lean) * ch.L;
  const legF = ik(Hx - 5, Hy, p.fFx, p.fFy - 10, 58, 56, -1), legB = ik(Hx + 7, Hy, p.fBx, p.fBy - 10, 58, 56, -1);
  const shF = [sx - 7, sy + 9], shB = [sx + 11, sy + 7];
  const armF = ik(shF[0], shF[1], sx + p.hFx, sy + p.hFy, 45, 43, 1), armB = ik(shB[0], shB[1], sx + p.hBx, sy + p.hBy, 45, 43, 1);
  const la = ch.leg, aa = ch.arm, lr = [18 * la, 14.5 * la, 10.5 * la], ar = [13 * aa, 10.5 * aa, 8.4 * aa];
  const bare = ch.torso === 'tank', robe = ch.torso === 'robe';
  const armC = bare ? [ch.skin, ch.skin] : robe ? [ch.top, ch.skin] : ch.torso === 'overall' ? ['#e8ded0', ch.skin] : ch.torso === 'vest' ? ['#c9c0ae', '#c9c0ae'] : [ch.top, ch.top];
  const legC = [ch.legs, ch.legs];

  const stripes = (l, dark) => {
    if (ch.torso === 'uniform') { c.strokeStyle = dark ? '#7a2a34' : '#b5323a'; c.lineWidth = 3.4; c.lineJoin = 'round'; c.beginPath(); c.moveTo(l[0], l[1]); c.lineTo(l[2], l[3]); c.lineTo(l[4], l[5] - 10); c.stroke(); }
    if (ch.torso === 'tank' || ch.torso === 'track') { // лампасы
      c.strokeStyle = dark ? '#8f93a8' : '#f2f0ea'; c.lineWidth = 1.9; c.lineJoin = 'round';
      for (const k of [-4.6, 0, 4.6]) { c.beginPath(); c.moveTo(l[0] + (l.hx || 0) + k, l[1]); c.lineTo(l[2] + k, l[3]); c.lineTo(l[4] + k * .8, l[5] - 10); c.stroke(); }
    } else if (ch.torso === 'telnyashka') { // камуфляж
      c.fillStyle = dark ? 'rgba(30,26,30,.5)' : 'rgba(48,52,32,.62)';
      for (let i = 0; i < 6; i++) { const k = i / 6, s = k < .5, q = s ? k * 2 : k * 2 - 1, x = s ? lerp(l[0], l[2], q) : lerp(l[2], l[4], q), y = s ? lerp(l[1], l[3], q) : lerp(l[3], l[5], q); ell(c, x + (i % 2 ? 5 : -5), y + 4, 6.5, 4, i); c.fill(); }
    }
  };
  const sleeve = (a, dark) => {
    if (ch.torso === 'telnyashka') {
      c.strokeStyle = dark ? shade(ch.stripe || '#2f5fa8', .6) : ch.stripe || '#2f5fa8'; c.lineWidth = 4.6; c.lineCap = 'butt';
      for (const [i, r] of [[0, 11.5], [2, 9]]) {
        const dx = a[i + 2] - a[i], dy = a[i + 3] - a[i + 1], d = Math.hypot(dx, dy) || 1, nx = -dy / d * r * aa, ny = dx / d * r * aa;
        for (const k of i ? [.18, .46, .74] : [.3, .58, .86]) { const x = a[i] + dx * k, y = a[i + 1] + dy * k; c.beginPath(); c.moveTo(x - nx, y - ny); c.lineTo(x + nx, y + ny); c.stroke(); }
      }
    }
    if (ch.torso === 'track') { c.strokeStyle = dark ? '#8f93a8' : '#f2f0ea'; c.lineWidth = 1.8; c.lineJoin = 'round'; for (const k of [-3.6, 0, 3.6]) { c.beginPath(); c.moveTo(a[0], a[1] + k); c.lineTo(a[2], a[3] + k); c.lineTo(a[4], a[5] + k * .8); c.stroke(); } }
    if (bare && !dark) { // наколка
      c.strokeStyle = 'rgba(38,62,110,.75)'; c.lineWidth = 1.8; const x = (a[0] + a[2]) / 2, y = (a[1] + a[3]) / 2;
      c.beginPath(); c.arc(x, y - 4, 2.4, 0, TAU); c.moveTo(x, y - 1); c.lineTo(x, y + 8); c.moveTo(x - 5, y + 4); c.quadraticCurveTo(x, y + 12, x + 5, y + 4); c.moveTo(x - 4, y + 1); c.lineTo(x + 4, y + 1); c.stroke();
    }
  };
  const hang = (a) => Math.atan2(a[5] - a[3], a[4] - a[2]);
  const glove = ch.id === 'senya';

  // дальние конечности
  limb(c, armB, ar, armC, true); sleeve(armB, true);
  drawHand(c, armB[4], armB[5], hang(armB), ch, o.openB, true, glove);
  limb(c, legB, lr, legC, true); stripes(legB, true);
  drawFoot(c, legB[4], legB[5], p.aB, ch, true);

  // задняя пола пальто / подол халата
  if (ch.torso === 'coat' || robe) {
    const back = Math.min(legF[2], legB[2], Hx) - (robe ? 16 : 22), sway = Math.sin(t * 4) * 3;
    const col = ch.top;
    c.beginPath(); c.moveTo(Hx - ch.w * .9, Hy - 12);
    c.quadraticCurveTo(back - 4, Hy + 24, back + sway, Hy + (robe ? 52 : 74));
    if (robe) { const fr = clamp(Math.max(legF[2], legB[2]) + 14, Hx, Hx + 62); c.lineTo(fr, Hy + 50); c.quadraticCurveTo(Hx + ch.w + 14, Hy + 16, Hx + ch.w + 6, Hy - 14); }
    else { c.lineTo(Hx + 4, Hy + 66); c.lineTo(Hx + 14, Hy - 6); }
    c.closePath(); ink(c, shade(col, .72), 5);
    if (robe) { c.save(); c.clip(); flowers(c, [[Hx - 10, Hy + 18], [Hx + 14, Hy + 32], [Hx + 34, Hy + 20], [Hx - 22, Hy + 42]]); c.restore(); }
  }
  // ближняя нога
  limb(c, legF, lr, legC); stripes(legF);
  drawFoot(c, legF[4], legF[5], p.aF, ch);
  if (robe) { // халат прикрывает бедро
    const k = .62, x = lerp(legF[0], legF[2], k), y = lerp(legF[1], legF[3], k);
    c.fillStyle = INK; capsule(c, legF[0], legF[1], lr[0] + 6, x, y, lr[1] + 9); c.fill();
    c.fillStyle = ch.top; capsule(c, legF[0], legF[1], lr[0] + 3.4, x, y, lr[1] + 6.4); c.fill();
    flowers(c, [[lerp(legF[0], x, .4) - 3, lerp(legF[1], y, .4)], [x + 4, y - 2]]);
  }

  // шея
  c.fillStyle = INK; capsule(c, sx, sy, 13, sx + 5, sy - 22, 12); c.fill();
  c.fillStyle = shade(ch.skin, .72); capsule(c, sx, sy, 10.4, sx + 5, sy - 22, 9.4); c.fill();
  // ранец за спиной, торс, лямка
  if (o.jet) { c.save(); c.translate(Hx, Hy); c.rotate(p.lean); c.translate(-ch.w - 13, -ch.L * .56); if (o.fly) c.translate(Math.sin(t * 70) * 1.2, Math.cos(t * 83) * 1.2); drawJet(c); c.restore(); }
  c.save(); c.translate(Hx, Hy); c.rotate(p.lean); drawTorso(c, ch, t);
  if (o.jet) for (const [w, col] of [[9, INK], [5, '#8a5a34']]) { c.beginPath(); c.moveTo(-ch.w * .8, -ch.L + 2); c.quadraticCurveTo(ch.w * .7, -ch.L * .86, ch.w * .1, -ch.L * .5); c.quadraticCurveTo(-ch.w * .3, -ch.L * .3, -ch.w * 1.05, -ch.L * .34); c.strokeStyle = col; c.lineWidth = w; c.stroke(); }
  c.restore();
  if (ch.id === 'senya') { // шарф
    c.beginPath(); c.moveTo(sx - 20, sy - 9); c.quadraticCurveTo(sx + 4, sy + 6, sx + 26, sy - 8); c.lineTo(sx + 22, sy + 8); c.quadraticCurveTo(sx, sy + 17, sx - 20, sy + 5); c.closePath(); ink(c, ch.scarf || '#a33b32', 2.4);
    const s = Math.sin(t * 4) * 6; c.beginPath(); c.moveTo(sx - 14, sy + 2); c.quadraticCurveTo(sx - 34, sy + 12, sx - 40 + s, sy + 40); c.lineTo(sx - 27 + s, sy + 44); c.quadraticCurveTo(sx - 20, sy + 22, sx - 4, sy + 10); c.closePath(); ink(c, ch.scarf || '#a33b32', 2.4);
  }
  // голова
  c.save(); c.translate(sx + 6 + Math.sin(p.lean) * 26, sy - 36); c.rotate(p.lean * .5 + p.hd); c.scale(1.1, 1.1);
  drawHead(c, o.sick ? sickly(ch) : ch, o.face || 'n', t, bac); c.restore();

  // предмет и ближняя рука
  if (o.item) {
    c.save(); c.translate(armF[4], armF[5]); c.rotate(p.w); drawItem(c, o.item); c.restore();
  }
  limb(c, armF, ar, armC); sleeve(armF);
  drawHand(c, armF[4], armF[5], o.item ? p.w : hang(armF), ch, o.openF && !o.item, false, glove);

  o.hand = [armF[4], armF[5]]; o.foot = [legF[4], legF[5]];
  c.restore();
}
