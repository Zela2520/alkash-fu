// Платформа «43-й километр»: второе место боя, за спинами бойцов ходит электричка.
'use strict';

const Station = {
  // состав: четыре вагона по 560, от одного поезда до другого 17 секунд
  CARS: 4, CAR: 560, LENGTH: 4 * 560, PERIOD: 17, SPEED: 820, FIRST: 5,
  // x головы состава, null — поезда нет; едет справа налево
  train(t) {
    const x = 1300 - ((t - this.FIRST) % this.PERIOD) * this.SPEED;
    return t >= this.FIRST && x + this.LENGTH > -1300 ? x : null;
  },

  paint(c, h, r, look, snow) {
    const text = (s, x, y, size, col) => { c.font = size + 'px ' + DISPLAY; c.fillStyle = col; c.textAlign = 'center'; c.fillText(s, x, y); };
    // контактная сеть
    c.strokeStyle = '#2b1f3a'; c.lineCap = 'round';
    for (const x of [-600, 330, 1130]) { c.lineWidth = 12; c.beginPath(); c.moveTo(x, 530); c.lineTo(x, 20); c.stroke(); c.lineWidth = 5; c.beginPath(); c.moveTo(x, 60); c.lineTo(x - 130, 60); c.moveTo(x, 20); c.lineTo(x - 120, 58); c.stroke(); }
    c.lineWidth = 2.4; for (const y of [48, 86]) { c.beginPath(); c.moveTo(-h, y); for (const x of [-730, 200, 1000, h]) c.quadraticCurveTo(x - 400, y + 26, x, y); c.stroke(); }

    // касса
    c.fillStyle = '#7f9a8c'; c.fillRect(-1230, 262, 440, 266); c.fillStyle = 'rgba(30,18,56,.28)'; c.fillRect(-1230, 262, 130, 266);
    c.strokeStyle = 'rgba(40,24,60,.35)'; c.lineWidth = 2.4; for (let y = 284; y < 526; y += 22) { c.beginPath(); c.moveTo(-1230, y); c.lineTo(-790, y); c.stroke(); }
    c.beginPath(); c.moveTo(-1256, 268); c.lineTo(-1190, 176); c.lineTo(-830, 176); c.lineTo(-764, 268); c.closePath(); ink(c, '#8c4a44', 3.4); snow(12, [-1256, 268], [-1190, 178], [-830, 178], [-764, 268]);
    c.beginPath(); c.rect(-1130, 330, 150, 104); ink(c, '#ffdf9a', 4); c.beginPath(); c.moveTo(-1055, 330); c.lineTo(-1055, 434); c.moveTo(-1130, 368); c.lineTo(-980, 368); c.stroke();
    c.beginPath(); c.rect(-930, 340, 92, 186); ink(c, '#4d5f6b', 4); c.beginPath(); c.rect(-912, 358, 56, 60); ink(c, '#ffdf9a', 3);
    c.beginPath(); c.roundRect(-1110, 286, 110, 32, 4); ink(c, '#2f5f8f', 3); text('КАССА', -1055, 309, 20, '#fff3dc');
    c.fillStyle = '#efe4cd'; c.fillRect(-1118, 446, 88, 26); text('Обед с 9 до 18', -1074, 463, 10, '#7a2a3a');
    ell(c, -884, 300, 25, 25); ink(c, '#fff6e4', 4); c.lineWidth = 3; c.beginPath(); c.moveTo(-884, 300); c.lineTo(-884, 284); c.moveTo(-884, 300); c.lineTo(-873, 306); c.stroke();

    // ограда платформы, сквозь неё виден поезд
    for (const [a, b] of [[-780, 380], [980, h]]) { c.lineWidth = 5; c.strokeStyle = '#33284a'; for (let x = a; x <= b; x += 29) { c.beginPath(); c.moveTo(x, 452); c.lineTo(x, 528); c.stroke(); } for (const y of [452, 500]) { c.beginPath(); c.moveTo(a, y); c.lineTo(b, y); c.stroke(); } snow(5, [a, 451], [b, 451]); }

    // название
    for (const x of [-170, 70]) { c.beginPath(); c.rect(x - 6, 250, 12, 278); ink(c, '#5a5f7a', 3); }
    c.beginPath(); c.roundRect(-212, 236, 324, 62, 6); ink(c, '#2f5f8f', 4); c.strokeStyle = '#fff3dc'; c.lineWidth = 2.4; c.strokeRect(-204, 244, 308, 46); text('43-й километр', -50, 278, 31, '#fff3dc'); snow(9, [-212, 236], [112, 236]);

    // навес с расписанием
    c.fillStyle = '#a9b3bd'; c.fillRect(420, 268, 540, 260); c.fillStyle = 'rgba(30,18,56,.3)'; c.fillRect(420, 268, 540, 34);
    c.fillStyle = 'rgba(255,255,255,.1)'; for (let x = 420; x < 960; x += 60) c.fillRect(x, 302, 30, 226);
    for (const x of [420, 948]) { c.beginPath(); c.rect(x, 250, 14, 278); ink(c, '#5a5f7a', 3); }
    c.beginPath(); c.moveTo(388, 268); c.lineTo(402, 226); c.lineTo(978, 226); c.lineTo(992, 268); c.closePath(); ink(c, '#4a7c74', 3.4); snow(12, [402, 226], [978, 226]);
    c.beginPath(); c.rect(476, 326, 176, 116); ink(c, '#fff6e4', 3.4); c.fillStyle = '#2f5f8f'; c.fillRect(478, 328, 172, 24); text('РАСПИСАНИЕ', 564, 346, 16, '#fff3dc');
    for (const [i, s] of ['6:40  отменён', '9:15  не ждите', '12:30  был вчера', '18:05  как повезёт'].entries()) text(s, 564, 369 + i * 20, 13, i % 2 ? '#4a3550' : '#a5303c');
    c.save(); c.translate(790, 380); c.rotate(-.05); text('ТОЛИК, Я УЕХАЛА', 0, 0, 25, 'rgba(150,40,70,.75)'); text('Зина', 60, 32, 22, 'rgba(150,40,70,.75)'); c.restore();
    c.beginPath(); c.rect(690, 462, 220, 12); ink(c, '#8a6a4a', 3); for (const x of [706, 882]) { c.beginPath(); c.rect(x, 474, 11, 52); ink(c, '#4d3b48', 3); }
    // репродуктор на опоре
    c.save(); c.translate(330, 176); c.beginPath(); c.moveTo(0, -8); c.lineTo(34, -22); c.lineTo(34, 22); c.lineTo(0, 8); c.closePath(); ink(c, '#a9b3bd', 3); c.restore();
  },

  // поезд рисуется между дальними домами и платформой
  drawTrain(c, t) {
    const head = this.train(t), fresh = head !== null && !this.here; this.here = head !== null; if (!this.here) return;
    if (fresh) Snd.play('train');
    for (let i = 0; i < this.CARS; i++) {
      const x = head + i * this.CAR, w = this.CAR - 10, first = !i;
      c.beginPath(); if (first) { c.moveTo(x + 46, 196); c.quadraticCurveTo(x + 6, 230, x, 340); c.lineTo(x, 500); } else { c.moveTo(x, 196); c.lineTo(x, 500); } c.lineTo(x + w, 500); c.lineTo(x + w, 196); c.closePath(); ink(c, '#4c8266', 4);
      c.fillStyle = '#d8b13c'; c.fillRect(x + (first ? 2 : 0), 392, w - 2, 13); c.fillStyle = '#b5423c'; c.fillRect(x + 2, 440, w - 4, 26); c.fillStyle = 'rgba(20,12,44,.3)'; c.fillRect(x + 2, 470, w - 4, 30); c.fillStyle = '#231a33'; c.fillRect(x + 14, 500, w - 28, 34);
      c.fillStyle = '#3a3350'; c.fillRect(x + 40, 184, w - 80, 13);
      if (first) { c.beginPath(); c.moveTo(x + 14, 330); c.lineTo(x + 24, 258); c.lineTo(x + 78, 258); c.lineTo(x + 78, 330); c.closePath(); ink(c, '#bfe2ee', 3); ell(c, x + 14, 424, 10, 12); ink(c, '#fff6c4', 3); }
      for (let k = first ? 1 : 0; k < 5; k++) {
        const X = x + 26 + k * 104; c.beginPath(); c.roundRect(X, 262, 78, 84, 8); ink(c, '#ffe2a0', 3.4);
        if ((i * 5 + k) % 3) { c.fillStyle = '#6a4a62'; ell(c, X + 28 + k * 6, 308, 13, 15); c.fill(); c.beginPath(); c.roundRect(X + 8 + k * 6, 322, 40, 24, 9); c.fill(); }
      }
    }
  }
};
