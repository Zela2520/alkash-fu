// Время года во дворе: палитры осени и зимы, снег, гирлянды и ёлка.
'use strict';

const Season = {
  NAMES: { auto: 'по календарю', autumn: 'осень', winter: 'зима' },
  LOOK: {
    autumn: {
      sky: ['#2b1c44', '#6d3460', '#c65a5a', '#f2995c', '#ffc77d'], sun: ['255,236,170', '255,206,130', '255,170,110'],
      clouds: ['#8e4468', '#5c2f58', '#d9705f', '#6a355e', '#ee9166', '#c9605f'], far: ['#8a4562', '#7c3d5e', '#96506a'],
      house: ['rgba(255,170,100,.32)', 'rgba(120,50,80,.2)', 'rgba(48,20,60,.62)'],
      crowns: [['#d2622e', '#e59a35', '#b8472c', '#efb04a'], ['#e59a35', '#efc04a', '#c9702e', '#d98a2c']],
      ground: ['#7d5560', '#694655', '#3a2338'], grass: '#75683f', curb: '#b39a94', specks: ['rgba(255,200,170,.1)', 'rgba(30,10,34,.18)'],
      puddle: ['#f0a06a', '#b8586a', '#5a3058'], shine: 'rgba(255,236,200,.5)', litter: ['#d98a2c', '#c9602e', '#e8b23a', '#8a4a2e'],
      fall: ['#e59a35', '#d2622e', '#efc04a'], falling: 26, bush: '#1b0f22'
    },
    winter: {
      sky: ['#121a3a', '#2c3a70', '#6a6ba6', '#c08fae', '#f3bfa6'], sun: ['255,232,214', '255,196,186', '214,160,200'],
      clouds: ['#5a5f96', '#343f78', '#a985ae', '#434c86', '#cf9fb0', '#8f7dab'], far: ['#4f5488', '#434a7e', '#5f6296'],
      house: ['rgba(255,190,160,.2)', 'rgba(70,70,130,.24)', 'rgba(20,24,70,.6)'],
      crowns: [['#ffffff', '#dfe9f7', '#c3d2ea'], ['#f4f8ff', '#d5e1f3', '#bccbe6']],
      ground: ['#dfe6f4', '#b9c5e0', '#6c78a6'], grass: '#f2f6fd', curb: '#c9d3e8', specks: ['rgba(255,255,255,.5)', 'rgba(70,84,140,.14)'],
      puddle: ['#cfe6f6', '#8fb4d8', '#5f7fb4'], shine: 'rgba(255,255,255,.75)', litter: ['#ffffff', '#cdd8ec', '#f1f5fc'],
      fall: ['#ffffff', '#e4edfa', '#cfdcf2'], falling: 90, bush: '#141a38'
    }
  },
  valid(mode) { return Object.hasOwn(this.NAMES, mode) ? mode : 'auto'; },
  pick(mode, date) {
    mode = this.valid(mode);
    return mode !== 'auto' ? mode : [11, 0, 1].includes(date.getMonth()) ? 'winter' : 'autumn';
  },
  next(mode) { const all = Object.keys(this.NAMES); return all[(all.indexOf(this.valid(mode)) + 1) % all.length]; },

  // Сугроб вдоль ломаной: точки слева направо, k — толщина
  snow(c, k, ...pts) {
    const r = seeded(pts[0][0] * 7 + pts[0][1] | 0);
    c.beginPath(); c.moveTo(pts[0][0] - 3, pts[0][1] + 3);
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], n = Math.max(1, Math.round((bx - ax) / 34));
      for (let j = 1; j <= n; j++) c.quadraticCurveTo(lerp(ax, bx, (j - .5) / n), lerp(ay, by, (j - .5) / n) - k * (1.3 + r()), lerp(ax, bx, j / n), lerp(ay, by, j / n) - k * .55);
    }
    for (let i = pts.length - 1; i >= 0; i--) c.lineTo(pts[i][0] + (i ? 3 : -3), pts[i][1] + 3);
    c.closePath(); c.fillStyle = '#eef3fc'; c.fill(); c.strokeStyle = 'rgba(84,100,158,.55)'; c.lineWidth = 2; c.stroke();
  },

  // Голая крона: ветки от ствола и снег на концах
  twigs(c, x, cols, r) {
    c.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const a = -Math.PI * (r() * 1.24 - .12), d = 50 + r() * 82, y = 235 - r() * 90, ex = x + Math.cos(a) * d, ey = y + Math.sin(a) * d - 20;
      c.strokeStyle = '#4a3550'; c.lineWidth = 1.6 + r() * 2.6; c.beginPath(); c.moveTo(x + 4, y); c.quadraticCurveTo(lerp(x, ex, .6), y - 6, ex, ey); c.stroke();
      c.strokeStyle = cols[i % cols.length]; c.lineWidth = 4 + r() * 4; c.beginPath(); c.moveTo(lerp(x, ex, .72), lerp(y, ey, .6) - 5); c.lineTo(ex, ey - 3); c.stroke();
    }
  },

  // Ёлка из дворовых запасов: (x, y) — низ ствола
  tree(c, x, y) {
    c.save(); c.translate(x, y); c.lineJoin = 'round';
    c.beginPath(); c.rect(-8, -34, 16, 34); ink(c, '#6e4a33', 3);
    [[92, -26, 92], [74, -88, 84], [54, -146, 74]].forEach(([w, b, h], i) => {
      c.beginPath(); c.moveTo(0, b - h); c.quadraticCurveTo(w * .35, b - h * .35, w, b);
      for (let k = 1; k <= 4; k++) c.quadraticCurveTo(w - w * 2 * (k - .5) / 4, b + 15, w - w * 2 * k / 4, b);
      c.quadraticCurveTo(-w * .35, b - h * .35, 0, b - h); c.closePath(); ink(c, ['#2c6650', '#33735a', '#3b8064'][i], 3.4);
      c.strokeStyle = 'rgba(240,246,255,.9)'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(-w * .78, b - 9); c.quadraticCurveTo(-w * .42, b - h * .22, -w * .2, b - h * .5); c.stroke();
    });
    // вместо игрушек — крышки от бутылок
    for (const [bx, by, col] of [[-48, -40, '#d8483a'], [6, -44, '#f0b03c'], [54, -42, '#4f79b0'], [-28, -100, '#f0b03c'], [32, -104, '#d8483a'], [0, -158, '#4f79b0']]) { ell(c, bx, by, 8, 8); ink(c, col, 2.6); c.fillStyle = 'rgba(255,255,255,.7)'; ell(c, bx - 2.5, by - 2.5, 2, 2); c.fill(); }
    // на макушке — пустая бутылка
    c.beginPath(); c.roundRect(-7, -242, 14, 26, 4); c.rect(-3, -256, 6, 15); ink(c, '#4f9a62', 2.6);
    c.restore();
  },

  WIRES: [[-300, 404, 308, 404, 4, 40], [404, 338, 726, 338, 3, 28]], // x1, y1, x2, y2, провисов, глубина
  // Мигающая гирлянда на гаражах, ларьке и ёлке
  lights(c, t) {
    const cols = ['255,92,80', '255,206,84', '110,220,150', '120,180,255'];
    let n = 0;
    const bulb = (x, y) => { const a = .5 + .5 * Math.sin(t * 2.6 + n * 1.7), col = cols[n++ % 4]; c.fillStyle = `rgba(${col},${.12 + a * .22})`; ell(c, x, y, 11, 11); c.fill(); c.fillStyle = `rgba(${col},${.55 + a * .45})`; ell(c, x, y, 4.2, 4.8); c.fill(); };
    for (const [x1, y1, x2, y2, sags, deep] of this.WIRES) {
      const w = (x2 - x1) / sags;
      for (let s = 0; s < sags; s++) {
        const x = x1 + w * s; c.strokeStyle = '#26304f'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(x, y1); c.quadraticCurveTo(x + w / 2, y1 + deep, x + w, y2); c.stroke();
        for (let i = 1; i < 6; i++) { const q = i / 6; bulb(x + w * q, y1 + deep * 2 * q * (1 - q) + 5); }
      }
    }
    for (const [dx, dy] of [[-64, -34], [-20, -58], [30, -62], [70, -36], [-44, -98], [2, -118], [46, -100], [-22, -164], [22, -166]]) bulb(this.TREE[0] + dx, this.TREE[1] + dy);
  },
  TREE: [-72, 556]
};
