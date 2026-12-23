// Вечерний рынок: третье место боя. Полосатые прилавки, лампочки на проводе, штаны на ветру.
'use strict';

const Market = {
  // x, ширина, вывеска, цвет навеса, что лежит
  STALLS: [[-1200, 330, 'МЯСО', '#b5423c', 'meat'], [-830, 230, 'СОЛЕНЬЯ', '#4c8266', 'jars'], [-320, 400, 'ШТАНЫ · НОСКИ', '#3f6796', 'cloth'], [430, 330, 'ОВОЩИ', '#4c8266', 'veg'], [820, 350, 'РЫБА', '#3f6796', 'fish']],
  BULBS: [[-1230, -840, 162], [-840, -330, 162], [-330, 100, 172], [100, 780, 162], [780, 1230, 162]],

  paint(c, h, r, look, snow) {
    const text = (s, x, y, size, col) => { c.font = size + 'px ' + DISPLAY; c.fillStyle = col; c.textAlign = 'center'; c.fillText(s, x, y); };
    // забор позади прилавков
    c.fillStyle = '#5b4a62'; for (let x = -h; x < h; x += 46) { c.beginPath(); c.rect(x, 384 - r() * 8, 42, 146); ink(c, r() < .5 ? '#6b5870' : '#5f4f68', 2.4); }
    snow(6, [-h, 382], [h, 382]);
    for (const [x, w, name, col, goods] of this.STALLS) {
      // нутро с тёплым светом и стойки
      const g = c.createLinearGradient(0, 290, 0, 470); g.addColorStop(0, '#ffdf9a'); g.addColorStop(1, '#a8703f'); c.beginPath(); c.rect(x + 14, 290, w - 28, 180); ink(c, g, 3);
      for (const X of [x + 6, x + w - 16]) { c.beginPath(); c.rect(X, 280, 10, 248); ink(c, '#5a4a42', 3); }
      this.goods(c, goods, x + 24, w - 48, r);
      // прилавок
      c.beginPath(); c.rect(x, 452, w, 18); ink(c, '#a9764a', 3.4); c.beginPath(); c.rect(x + 8, 470, w - 16, 58); ink(c, shade(col, .8), 3.4);
      c.fillStyle = 'rgba(30,18,56,.22)'; for (let X = x + 20; X < x + w - 24; X += 34) c.fillRect(X, 474, 5, 50);
      // полосатый навес с фестонами
      const n = Math.round(w / 40), s = (w + 40) / n; for (let i = 0; i < n; i++) { const X = x - 20 + i * s, k = i / n, T = x + 8 + k * (w - 16), t = (w - 16) / n; c.beginPath(); c.moveTo(T, 246); c.lineTo(T + t, 246); c.lineTo(X + s, 294); c.quadraticCurveTo(X + s / 2, 318, X, 294); c.closePath(); ink(c, i % 2 ? '#f3e6cf' : col, 3); }
      snow(10, [x + 6, 247], [x + w - 6, 247]);
      const W = name.length * 14 + 26; c.beginPath(); c.roundRect(x + w / 2 - W / 2, 216, W, 32, 5); ink(c, '#33284a', 3); text(name, x + w / 2, 239, 20, '#ffd98a');
    }
    // название над лавочкой: выше его закрывал бы счёт раундов
    for (const x of [-560, -372]) { c.beginPath(); c.rect(x, 250, 12, 278); ink(c, '#5a5f7a', 3); }
    c.beginPath(); c.roundRect(-576, 214, 232, 56, 8); ink(c, '#b5423c', 4); c.strokeStyle = '#ffd98a'; c.lineWidth = 2.4; c.strokeRect(-568, 222, 216, 40); text('РЫНОК', -460, 255, 36, '#fff3dc'); snow(9, [-576, 214], [-344, 214]);
    // картонка у пустого места
    c.save(); c.translate(150, 440); c.rotate(-.04); c.beginPath(); c.rect(-44, -30, 88, 60); ink(c, '#c9a26a', 3); text('МЕСТО', 0, -6, 17, '#4a2f28'); text('ВАЛЕРКИ', 0, 14, 15, '#4a2f28'); c.restore();
  },

  goods(c, kind, x, w, r) {
    if (kind === 'meat') {
      c.strokeStyle = '#3a3350'; c.lineWidth = 4; c.beginPath(); c.moveTo(x - 6, 326); c.lineTo(x + w + 6, 326); c.stroke();
      for (let X = x + 22; X < x + w - 10; X += 48) { c.save(); c.translate(X, 326); if (r() < .5) { for (let i = 0; i < 4; i++) { ell(c, 0, 14 + i * 17, 8, 10); ink(c, '#c9605a', 2.6); } } else { c.beginPath(); c.moveTo(-5, 6); c.bezierCurveTo(-28, 40, -20, 72, 2, 74); c.bezierCurveTo(24, 70, 22, 36, 6, 6); c.closePath(); ink(c, '#d9806a', 3); ell(c, 2, 52, 8, 9); ink(c, '#f3e6cf', 2); } c.restore(); }
    } else if (kind === 'jars') {
      for (const y of [372, 450]) { c.beginPath(); c.rect(x - 8, y, w + 16, 8); ink(c, '#7a5638', 2.4); for (let X = x + 4; X < x + w - 20; X += 38) { const col = ['#7fae4a', '#d8553c', '#e0a040'][r() * 3 | 0]; c.beginPath(); c.roundRect(X, y - 44, 29, 44, 6); ink(c, '#d9ecdf', 2.6); c.beginPath(); c.roundRect(X + 3, y - 33, 23, 30, 4); c.fillStyle = col; c.fill(); c.beginPath(); c.rect(X + 2, y - 50, 25, 8); ink(c, '#d8b13c', 2); } }
    } else if (kind === 'veg') {
      for (const [i, col] of ['#d8453c', '#e88a3a', '#6fa24a', '#8a4a86'].entries()) { const W = w / 4, X = x + i * W; for (let k = 0; k < 12; k++) { ell(c, X + 13 + k % 4 * (W - 26) / 3, 440 - (k / 4 | 0) * 15, 10, 10); ink(c, shade(col, .85 + r() * .3), 2.2); } c.beginPath(); c.rect(X + 2, 432, W - 5, 22); ink(c, '#b98a56', 2.6); }
      // весы
      c.beginPath(); c.rect(x + w / 2 - 20, 352, 40, 34); ink(c, '#c9d2d9', 3); ell(c, x + w / 2, 368, 11, 11); ink(c, '#fff6e4', 2); c.strokeStyle = '#c8323a'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + w / 2, 368); c.lineTo(x + w / 2 + 6, 361); c.stroke();
    } else if (kind === 'fish') {
      for (let i = 0; i < 6; i++) { const X = x + 30 + i * (w - 40) / 6, y = 432 + i % 2 * 9; c.beginPath(); c.moveTo(X - 24, y); c.quadraticCurveTo(X, y - 20, X + 22, y); c.lineTo(X + 34, y - 11); c.lineTo(X + 34, y + 11); c.lineTo(X + 22, y); c.quadraticCurveTo(X, y + 16, X - 24, y); c.closePath(); ink(c, i % 3 ? '#9fb8c4' : '#d9a08a', 2.6); ell(c, X - 14, y - 3, 2.6, 2.6); c.fillStyle = INK; c.fill(); }
      c.font = '15px ' + DISPLAY; c.textAlign = 'center'; c.beginPath(); c.rect(x + w / 2 - 74, 344, 148, 40); ink(c, '#fff6e4', 3); c.fillStyle = '#a5303c'; c.fillText('СВЕЖАЯ', x + w / 2, 361); c.fillStyle = '#4a3550'; c.fillText('была в среду', x + w / 2, 378);
    }
  },

  // живое: лампочки мигают, штаны качаются
  live(c, t) {
    c.lineCap = 'round';
    this.BULBS.forEach(([a, b, y], k) => {
      const at = u => [a + (b - a) * u, y + Math.sin(u * Math.PI) * 26]; c.strokeStyle = '#2b1f3a'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(a, y); for (let u = .1; u < 1.01; u += .1) c.lineTo(...at(u)); c.stroke();
      const n = Math.round((b - a) / 74); for (let i = 1; i < n; i++) { const [x, Y] = at(i / n), on = Math.sin(t * 23 + i * 7 + k) * Math.sin(t * 3.1 + i * 5 + k * 3) > -.93; if (on) { c.fillStyle = 'rgba(255,216,130,.2)'; ell(c, x, Y + 9, 20, 20); c.fill(); } ell(c, x, Y + 9, 6, 7.5); ink(c, on ? '#ffeeb0' : '#7a6a6a', 2); }
    });
    ['#3f4f7a', '#c8506a', '#4f4a44', '#d8a03c', '#3d7088'].forEach((col, i) => {
      c.save(); c.translate(-270 + i * 75, 322); c.rotate(Math.sin(t * 1.5 + i * 1.3) * .07);
      c.beginPath(); if (i % 2) { c.moveTo(-10, 0); c.lineTo(10, 0); c.lineTo(9, 46); c.quadraticCurveTo(12, 58, 26, 60); c.lineTo(24, 74); c.lineTo(-4, 72); c.quadraticCurveTo(-11, 66, -10, 46); } else { c.moveTo(-20, 0); c.lineTo(20, 0); c.lineTo(25, 98); c.lineTo(7, 98); c.lineTo(0, 34); c.lineTo(-7, 98); c.lineTo(-25, 98); } c.closePath(); ink(c, col, 3);
      c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 2.6; c.beginPath(); if (i % 2) { c.moveTo(-9, 12); c.lineTo(9, 12); c.moveTo(-9, 19); c.lineTo(9, 19); } else { c.moveTo(-17, 8); c.lineTo(-20, 94); c.moveTo(17, 8); c.lineTo(20, 94); } c.stroke(); c.restore();
    });
  }
};
