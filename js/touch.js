// Сенсорное управление: стик слева, кнопки справа. Пишет в тот же Keys, что и клавиатура.
'use strict';

const Touch = {
  on: false, ptr: new Map(), fresh: new Set(), late: new Set(), btn: [], wakeN: 0,
  NAMES: { L: 'Удар', H: 'Сильный', D: 'Уворот', B: 'Блок', E: 'Предмет', Q: 'Выпить' },
  ICONS: {
    L: '<path d="M5 10V7a2 2 0 0 1 4 0V6a2 2 0 0 1 4 0v1a2 2 0 0 1 4 0v1a2 2 0 0 1 3 2v4c0 4-2 6-4 7H9c-3-2-4-4-4-7zM9 7v4M13 7v4M17 8v3M5 13h7"/>',
    H: '<path d="m12 2 2.4 5 5.2-2-1.8 5.200 4.700 2.300-5 2.200 1.300 5.300-4.800-2.500L12 22l-2-4.500L5.200 20l1.300-5.300-5-2.200 4.700-2.300L4.400 5l5.200 2z"/>',
    D: '<path d="M3 8h13M12 4l4 4-4 4M21 16H8M12 12l-4 4 4 4"/>',
    B: '<path d="M12 3 4 6v6c0 5 4 8 8 9.500 4-1.500 8-4.500 8-9.500V6z"/>',
    E: '<path d="M12 14V3M8 7l4-4 4 4M4 13v6h16v-6"/>',
    Q: '<path d="M10 2h4v5c0 2 3 3 3 6v9H7v-9c0-3 3-4 3-6zM7 14h10"/>'
  },
  icon(k) { return `<svg viewBox="0 0 24 24" aria-hidden="true">${this.ICONS[k]}</svg>`; },

  init(pad, onMode) {
    this.pad = pad; this.onMode = onMode;
    pad.innerHTML = '<div id="stick"><i></i></div>' + Object.keys(this.NAMES).map(k => `<div class="tb" id="t${k}">${this.icon(k)}<span>${this.NAMES[k]}</span></div>`).join('');
    this.stick = pad.firstChild; this.btn = Object.keys(this.NAMES).map(k => ({ k, el: document.getElementById('t' + k) }));
    for (const k of KEYS) SOLO[k].push('T' + k); // свои коды, чтобы палец не отпускал зажатую клавишу и наоборот
    Keys.read = () => this.read();
    pad.addEventListener('pointerdown', e => this.down(e)); pad.addEventListener('pointermove', e => this.move(e));
    // up слушаем на window: палец могли отпустить над другой кнопкой
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => this.up(e), true);
    pad.addEventListener('lostpointercapture', e => this.up(e));
    pad.addEventListener('contextmenu', e => e.preventDefault());
    for (const t of ['touchstart', 'touchmove', 'touchend']) pad.addEventListener(t, e => e.cancelable && e.preventDefault(), { passive: false }); // Safari: лупа, прокрутка, двойной тап
    document.addEventListener('gesturestart', e => { if (document.body.dataset.cur === 'fight') e.preventDefault(); });
    // чем играют, то и показываем: палец включает кнопки, клавиатура прячет
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') this.set(true); }, true);
    addEventListener('keydown', e => { if (/^(Key|Arrow|Shift|Space|Enter|Escape|Tab|Digit)/.test(e.code)) this.set(false); }, true);
    this.set(matchMedia('(pointer: coarse)').matches, true);
  },
  set(v, force) { if (v === this.on && !force) return; this.on = v; document.body.classList.toggle('touch', v); this.reset(); this.onMode(v); },

  // урок показывает, что нажать: кнопки пульсируют, на круге стрелки
  point(keys) {
    for (const b of this.btn) b.el.classList.toggle('need', keys.includes(b.k));
    if (this.stick) this.stick.dataset.need = [...keys].filter(k => 'lrd'.includes(k)).join('');
  },

  // какая кнопка под пальцем: ближайшая, с запасом по краям
  hit(x, y) {
    let r = null, m = 1;
    for (const b of this.btn) { const q = b.el.getBoundingClientRect(), d = Math.hypot(x - q.left - q.width / 2, y - q.top - q.height / 2) / (q.width / 2 + 9); if (d < m) { m = d; r = b.k; } }
    return r;
  },
  down(e) {
    if (e.pointerType === 'mouse' && e.button) return; e.preventDefault();
    if (e.isPrimary) this.ptr.clear(); // других пальцев на экране точно нет
    try { this.pad.setPointerCapture(e.pointerId); } catch { }
    const x = e.clientX, y = e.clientY, k = this.hit(x, y), p = { k: k ? [k] : [], btn: true };
    if (!k && x < innerWidth * .46 && y > this.pad.getBoundingClientRect().top) {
      for (const [id, q] of this.ptr) if (!q.btn) this.ptr.delete(id); // стик один
      const R = this.stick.offsetWidth / 2; p.btn = false; p.k = []; p.x = Math.max(x, R * .8); p.y = Math.min(y, innerHeight - R * .8); this.ptr.set(e.pointerId, p); this.steer(p, x, y);
    }
    if (G.f && G.f[G.local].st === 'pass') p.wake = 'LH'[this.wakeN++ % 2]; // будим бойца касанием где угодно
    this.ptr.set(e.pointerId, p); this.sync();
  },
  move(e) {
    const p = this.ptr.get(e.pointerId); if (!p) return;
    if (p.btn) { const k = this.hit(e.clientX, e.clientY); p.k = k ? [k] : []; } else this.steer(p, e.clientX, e.clientY);
    this.sync();
  },
  up(e) { if (this.ptr.delete(e.pointerId)) this.sync(); },
  steer(p, x, y) {
    const R = this.stick.offsetWidth * .4; let dx = x - p.x, dy = y - p.y, r = Math.hypot(dx, dy);
    if (r > R) { p.x += dx * (1 - R / r); p.y += dy * (1 - R / r); dx *= R / r; dy *= R / r; r = R; } // основание едет за пальцем: разворот всегда рядом
    const a = Math.atan2(-dy, Math.abs(dx)) * 180 / Math.PI, was = p.k.includes('u'), k = [];
    if (r > 11) {
      if (a < -48) k.push('d'); // присед только ровно вниз: на ходу он не работает
      else { if (a < 66) k.push(dx > 0 ? 'r' : 'l'); if (a > (was ? 24 : 34) && r > (was ? 14 : 22)) k.push('u'); }
    }
    p.k = k; p.dx = dx; p.dy = dy;
  },

  // нажатое пальцами -> Keys; короткий тап живёт, пока бой его не прочитал (хитстоп, просадка кадров)
  sync() {
    const want = new Set(); let s = null; for (const p of this.ptr.values()) { p.k.forEach(k => want.add(k)); if (p.wake) want.add(p.wake); if (!p.btn) s = p; }
    for (const k of KEYS) {
      const c = 'T' + k;
      if (want.has(k)) { this.late.delete(k); if (!Keys.has(c)) { Keys.add(c); this.fresh.add(k); } }
      else if (Keys.has(c)) { if (this.fresh.has(k)) this.late.add(k); else Keys.delete(c); }
    }
    for (const b of this.btn) b.el.classList.toggle('on', want.has(b.k));
    const st = this.stick.style, q = this.stick.firstChild.style; this.stick.classList.toggle('on', !!s);
    if (s) { const h = this.stick.offsetWidth / 2; st.left = s.x - h + 'px'; st.top = s.y - h - this.pad.getBoundingClientRect().top + 'px'; st.bottom = 'auto'; q.transform = `translate(${s.dx}px,${s.dy}px)`; }
    else { st.left = st.top = st.bottom = ''; q.transform = ''; }
  },
  read() { this.fresh.clear(); for (const k of this.late) Keys.delete('T' + k); this.late.clear(); },
  reset() { this.ptr.clear(); this.fresh.clear(); this.late.clear(); for (const k of KEYS) Keys.delete('T' + k); if (this.stick) this.sync(); }
};
