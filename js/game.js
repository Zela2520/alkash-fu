// Матч: раунды, предметы, попадания, камера, HUD.
'use strict';

const SPAWN = ['beer', 'beer', 'beer', 'wine', 'wine', 'vodka', 'vodka', 'samogon', 'brine', 'rebar', 'branch', 'brick', 'brick'];
const BODY = 122; // ближе бойцы не сходятся
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('alkashfu.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('alkashfu.' + k, JSON.stringify(v)); } catch { } } };

const G = {
  phase: 'off', time: 0, items: [], parts: [], pops: [], clouds: [], stop: 0, slow: 0, shakeV: 0, hitFx: 0, cam: { x: 0, z: 1 }, vis: 0, paused: false, soft: false,

  init(out, hud) {
    this.scene = document.createElement('canvas'); this.c = this.scene.getContext('2d', { alpha: false });
    this.hud = hud; this.h = hud.getContext('2d'); this.out = out; Post.init(out, this.scene); Stage.build();
    this.resize(); addEventListener('resize', () => this.resize());
  },
  resize() {
    const w = innerWidth, h = innerHeight, asp = clamp(w / h, 1.25, 2.3);
    let cw = w, chh = w / asp; if (chh > h) { chh = h; cw = h * asp; }
    this.vw = 720 * asp; const dpr = devicePixelRatio || 1, ph = Math.min(chh * dpr, 1000) | 0;
    this.scale = ph / 720; this.scene.height = ph; this.scene.width = Math.round(ph * asp);
    const hh = Math.min(chh * dpr, 1440) | 0; this.hs = hh / 720; this.hud.height = hh; this.hud.width = Math.round(hh * asp);
    for (const e of [this.out, this.hud]) { e.style.width = cw + 'px'; e.style.height = chh + 'px'; }
  },

  start(o) {
    this.o = o; const lv = o.diff ?? 1;
    const r1 = o.mode === 'demo' ? bot(1) : human(o.mode === 'duo' ? DUO1 : SOLO), r2 = o.mode === 'duo' ? human(DUO2) : bot(o.mode === 'demo' ? 1 : lv);
    this.f = [new Fighter(CHARS[o.p1], 0, r1), new Fighter(o.p1 === o.p2 ? twin(CHARS[o.p2]) : CHARS[o.p2], 1, r2)];
    if (o.mode === 'solo') this.f[1].botDmg = DIFF[lv].dmg;
    this.round = 0; this.paused = false; this.nextRound();
  },
  nextRound() {
    this.round++; for (const f of this.f) f.reset();
    this.items = []; this.parts = []; this.pops = []; this.clouds = []; this.clock = 90; this.phase = 'intro'; this.pt = 0; this.said = false; this.slow = 0; this.stop = 0; this.drop = 7;
    for (const [t, x] of [['beer', -330], ['vodka', 340], ['branch', -560], ['wine', -30], ['rebar', 590], ['brick', 90], ['beer', 480], ['samogon', -700]]) this.items.push({ type: t, x: x + rnd(-40, 40), y: 0, vx: 0, vy: 0, rot: ITEMS[t].drink ? Math.PI / 2 : 0, rest: true });
  },

  /* ---------- события боя ---------- */
  strike(a, d, m) {
    if (d.st === 'ko' || d.st === 'down') return false;
    if (d.inv > 0) { if (d.st === 'dodge' && !a.flags.miss) { a.flags.miss = true; this.pop(d.x, d.y - 260, 'Мимо!', '#bfe6f2', 24); d.stam = Math.min(100, d.stam + 14); } return false; }
    if (d.master && !m.heavy && d.free && Math.random() < .22) { d.set('dodge'); d.dv = 0; d.dd = .3; d.inv = .28; this.pop(d.x, d.y - 265, 'Пьяный уворот!', '#f58a32', 26); return true; }
    const it = m.weapon && a.item, T = it && ITEMS[it.type];
    let dmg = (it ? T.dmg * a.ch.wpn * (m.weapon) : m.dmg || 7) * a.power() * (a.botDmg || 1);
    if (T && T.drink && m.weapon) dmg /= a.ch.wpn;
    const hx = d.x - a.dir * 16, hy = clamp(a.y + m.y, d.y - d.height() + 20, d.y - 14);
    if (d.st === 'block' && Math.sign(a.x - d.x) === d.dir) {
      if (d.t < .14) {
        a.set('stun'); a.stun = .75; a.vx = -a.dir * 160; d.stam = Math.min(100, d.stam + 25); this.stop = .13; Snd.play('parry');
        this.pop(hx, hy - 60, 'Перехват!', '#8fe0f2', 36); this.part('ring', hx, hy, 0, 0, '#bff2ff'); this.sparks(hx, hy, 12, '#dffaff'); return true;
      }
      d.useStam(dmg * (m.heavy ? 2.4 : 1.7)); d.vx = a.dir * (m.heavy ? 330 : 170); a.vx -= a.dir * 90; Snd.play(it && it.type === 'rebar' ? 'clang' : 'block'); this.sparks(hx, hy, 5, '#ffe9b0'); this.stop = .035; d.hp = Math.max(1, d.hp - dmg * .1);
      if (d.stam <= 0) { d.set('stun'); d.stun = 1.05; this.pop(d.x, d.y - 270, 'Блок пробит!', '#ea5a3c', 34); Snd.play('heavy'); }
      this.wear(a, it, hx, hy); return true;
    }
    this.hurt(a, d, dmg, m, hx, hy);
    if (it) { if (it.type === 'rebar') Snd.play('clang'); if (it.type === 'branch') Snd.play('wood'); if (T.bleed) d.bleed = Math.max(d.bleed, 2.6); this.wear(a, it, hx, hy, m.heavy); }
    return true;
  },
  hurt(a, d, dmg, m, hx, hy) {
    a.combo = a.comboT > 0 ? a.combo + 1 : 1; a.comboT = 1.15; a.stats.combo = Math.max(a.stats.combo, a.combo); a.stats.hits++;
    dmg *= .56 * Math.max(.45, 1 - (a.combo - 1) * .09) * d.armor(); a.stats.dmg += dmg; d.hp -= dmg; d.hurtT = .4; d.flash = .1;
    const big = !!m.heavy; Snd.play(big ? 'heavy' : 'hit'); this.stop = big ? .11 : .05; this.shake(big ? 13 : 4); if (big) this.hitFx = .8;
    this.part(big ? 'burst' : 'star', hx, hy, 0, 0, big ? '#ffcf4a' : '#fff3c4'); this.sparks(hx, hy, big ? 12 : 5, '#ffd98a');
    if (big) { this.part('tooth', d.x + d.dir * 12, d.y - 190, a.dir * rnd(60, 260), rnd(-520, -300), '#fff8e0'); this.pop(hx + rnd(-20, 20), hy - 50, pick(['Хрясь!', 'Бац!', 'Н-на!', 'Бдыщ!', 'Кий-я!']), '#ffcf4a', 42); if (Math.random() < .3) this.granny(pick(['Милицию вызову!', 'Так его, ирода!', 'Хулиганьё!', 'Ой, что делается!'])); if (Math.random() < .3) a.speak(pick(a.ch.lines)); }
    for (let i = 0; i < 4; i++) this.part('drop', hx, hy, a.dir * rnd(20, 240), rnd(-240, 40), '#dff1f2');
    if (d.st === 'drink' && d.ch.armorDrink && !big && d.hp > 0) return;
    const lose = d.item && (big || d.st === 'drink') && Math.random() < (d.st === 'drink' ? 1 : .45);
    if (lose) { this.items.push({ ...d.item, x: d.x, y: d.y - 130, vx: a.dir * 90, vy: -330, rot: 0, vr: 9 }); d.item = null; }
    if (d.st === 'pass') { d.bac = 2.6; }
    if (m.knock || !d.grounded || a.combo >= 8 || d.hp <= 0) {
      d.set('air'); d.bounced = false; d.y = Math.min(d.y, -2); d.vy = m.up || -280; d.vx = a.dir * (m.kb || 200); d.dir = -a.dir; if (d.hp <= 0) { d.vy = Math.min(d.vy, -480); d.vx = a.dir * Math.max(300, m.kb || 0); }
    } else { d.set('hit'); d.stun = m.stun || .3; d.lowHit = m.y > -120; d.vx = a.dir * (m.kb || 120) * 2; d.dir = -a.dir; }
    if (d.hp <= 0) { d.hp = 0; this.end(a); }
  },
  wear(a, it, x, y, heavy) {
    if (!it) return; const T = ITEMS[it.type]; it.dur = (it.dur ?? T.dur) - (heavy && T.bottle ? 9 : 1); if (it.dur > 0) return;
    if (T.bottle || T.jar) { this.shards(x, y, T.glass, 16, it.empty ? 0 : T.liq); Snd.play('glass'); a.stats.broke++; a.item = T.bottle ? { type: 'rose', dur: ITEMS.rose.dur, glass: T.glass } : null; if (T.bottle) this.pop(a.x, a.y - 285, 'Розочка!', '#8fe0b0', 26); }
    else { this.shards(x, y, it.type === 'branch' ? '#6e4a33' : it.type === 'rose' ? '#2f6b45' : '#b5523a', 10); Snd.play(it.type === 'rose' ? 'glass' : 'wood'); a.item = null; this.pop(a.x, a.y - 285, 'Сломалось!', '#fff6e4', 22); }
  },
  near(f) { let b = null, m = 74; for (const i of this.items) { const d = Math.abs(i.x - f.x); if (!i.owner && i.y > -110 && d < m) { m = d; b = i; } } return b; },
  grab(f) { const i = this.near(f); if (!i) return; this.items.splice(this.items.indexOf(i), 1); f.item = { type: i.type, empty: i.empty, dur: i.dur, glass: i.glass }; Snd.play('pick'); this.pop(f.x, f.y - 275, ITEMS[i.type].name + (i.empty ? ' (пусто)' : ''), '#fff6e4', 20); },
  toss(f) { if (!f.item) return; this.items.push({ ...f.item, x: f.x + f.dir * 46, y: f.y - 180, vx: f.dir * 1050 + f.vx * .3, vy: -110, rot: 0, vr: f.dir * 17, owner: f, life: 0 }); f.item = null; Snd.play('bigwhoosh'); },
  gas(f) { this.clouds.push({ x: f.x + f.dir * 62, y: f.y - 172, dir: f.dir, owner: f, t: 0, hit: 0, n: 0 }); },
  end(w) { if (this.phase !== 'fight') return; this.phase = 'ko'; this.pt = 0; this.winner = w; this.slow = 1; if (w) w.wins++; Snd.play('gong'); },
  granny(s) { Stage.granny.say = s; Stage.granny.t = 2.4; },
  shake(n) { this.shakeV = Math.max(this.shakeV, this.soft ? n * .3 : n); },

  /* ---------- частицы ---------- */
  part(k, x, y, vx, vy, col, s) { if (this.parts.length < 260) this.parts.push({ k, x, y, vx, vy, col, s: s || rnd(.7, 1.3), t: 0, r: rnd(TAU), vr: rnd(-14, 14) }); },
  sparks(x, y, n, col) { for (let i = 0; i < n; i++) { const a = rnd(TAU), v = rnd(140, 520); this.part('spark', x, y, Math.cos(a) * v, Math.sin(a) * v, col); } },
  shards(x, y, col, n, liq) { for (let i = 0; i < n; i++) this.part('shard', x, y, rnd(-380, 380), rnd(-540, 60), col); if (liq) for (let i = 0; i < 12; i++) this.part('drop', x, y, rnd(-260, 260), rnd(-380, 20), liq); },
  dust(x, n) { for (let i = 0; i < n; i++) this.part('dust', x + rnd(-24, 24), rnd(-8, 0), rnd(-130, 130), rnd(-70, -10), '#b89a92'); },
  pop(x, y, s, col, size) { this.pops.push({ x, y, s, col, size, t: 0, a: rnd(-.1, .1) }); if (this.pops.length > 14) this.pops.shift(); },

  /* ---------- шаг ---------- */
  step(dt) {
    this.time += dt; this.shakeV *= Math.exp(-11 * dt); this.hitFx = Math.max(0, this.hitFx - dt * 6);
    if (this.stop > 0) { this.stop -= dt; return; }
    if (this.slow > 0) { this.slow -= dt; dt *= .28; }
    this.pt += dt; const [a, b] = this.f;
    if (this.phase === 'intro') { if (!this.said && this.pt > .2) { this.said = true; Snd.play('gong'); a.speak(pick(a.ch.lines), 1.6); } if (this.pt > 1.1 && b.sayT <= 0 && !this.said2) { this.said2 = true; b.speak(pick(b.ch.lines), 1.4); } if (this.pt > 2.1) { this.phase = 'fight'; this.pt = 0; this.said2 = false; Snd.play('ok'); } }
    if (this.phase === 'fight') {
      this.clock -= dt; if (this.clock <= 0) { this.clock = 0; const p = a.hp / a.ch.hp, q = b.hp / b.ch.hp; this.end(Math.abs(p - q) < .005 ? null : p > q ? a : b); }
      this.drop -= dt; if (this.drop <= 0) { this.drop = rnd(4, 7); if (this.items.length < 8) { const t = pick(SPAWN); this.items.push({ type: t, x: rnd(-620, 620), y: -760, vx: 0, vy: 150, rot: Math.PI / 2, bag: true }); if (Math.random() < .6) this.granny(pick(['Гуманитарка пошла!', 'Кто из окна кидается?!', 'Валерка опять получку пропил!'])); } }
    }
    if (this.phase === 'ko') {
      const w = this.winner; if (w && this.pt > 1 && w.grounded && w.st !== 'win' && w.st !== 'pass') { w.set('win'); w.speak(pick(w.ch.lines), 2); }
      if (this.pt > 3.1) { const m = this.f.find(f => f.wins >= 2); if (m) { if (this.o.mode === 'demo') this.demo(); else { this.phase = 'over'; this.onEnd && this.onEnd(m); } } else this.nextRound(); }
    }
    a.update(dt, b, this); b.update(dt, a, this);
    for (const f of this.f) if (f.hp <= 0 && f.st === 'down') f.set('ko');
    this.collide(a, b);
    this.stepItems(dt);
    for (const c of this.clouds) {
      c.t += dt; c.x += c.dir * 270 * dt * Math.exp(-c.t * 1.5); const d = this.f[c.owner.side ? 0 : 1];
      if (c.t < 1.1 && (c.hit -= dt) <= 0 && c.n < 4 && Math.abs(d.x - c.x) < 84 + c.t * 40 && d.inv <= 0 && d.y > -170 && d.st !== 'ko' && this.phase === 'fight') { c.hit = .2; c.n++; const k = d.st === 'block'; this.hurt(c.owner, d, 4.4 * c.owner.power(), { y: -170, kb: 60, stun: c.n === 4 ? .7 : .3, ...(k ? { stun: .1 } : {}) }, d.x, d.y - 190); if (c.n === 1) this.pop(d.x, d.y - 280, 'Перегар!', '#b9d44a', 38); }
    }
    this.clouds = this.clouds.filter(c => c.t < 1.5);
    for (const p of this.parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (['shard', 'drop', 'tooth', 'spark'].includes(p.k)) p.vy += 1500 * dt; if (p.y > 4 && p.vy > 0 && p.k !== 'spark') { p.y = 4; p.vy *= -.3; p.vx *= .5; p.vr *= .4; } p.r += p.vr * dt; }
    const L = { star: .2, burst: .26, ring: .32, spark: .3, dust: .5, drop: .7, shard: 1.5, tooth: 2.4, zz: 1.2 }; this.parts = this.parts.filter(p => p.t < (p.max = L[p.k]));
    for (const p of this.pops) p.t += dt; this.pops = this.pops.filter(p => p.t < 1.15);
  },
  // Бойцы твёрдые: сквозь соперника проносит только уворот в сторону (L + направление).
  // Перепрыгнуть можно только сидящего или лежащего — когда ноги и правда выше него.
  collide(a, b) {
    const foot = f => f.y - (f.st === 'jump' ? 40 : 0), over = (p, q) => foot(p) < q.y - q.height() + 8;
    if (over(a, b) || over(b, a) || (a.st === 'dodge' && a.dv) || (b.st === 'dodge' && b.dv)) return;
    const s = Math.sign(b.x - a.x) || (a.side ? -1 : 1), o = BODY - Math.abs(b.x - a.x); if (o <= 0) return;
    const va = Math.max(0, a.vx * s), vb = Math.max(0, -b.vx * s), k = va + vb > 1 ? va / (va + vb) : .5; // отступает тот, кто напирал
    const m = o < 30 ? o : 14; // приземлился сверху — плавно съезжает вбок
    a.x -= s * m * k; b.x += s * m * (1 - k); if (va) a.vx = 0; if (vb) b.vx = 0;
    for (const [p, q, d] of [[a, b, s], [b, a, -s]]) if (Math.abs(p.x) > ARENA) { p.x = clamp(p.x, -ARENA, ARENA); if (o < 30 && Math.abs(q.x - p.x) < BODY) q.x = p.x + d * BODY; }
  },
  stepItems(dt) {
    for (const i of [...this.items]) {
      if (i.rest) continue; const T = ITEMS[i.type];
      if (i.bag) { i.y += i.vy * dt; i.x += Math.sin(this.time * 2 + i.vy) * 20 * dt; if (i.y >= 0) { i.y = 0; i.bag = false; i.rest = true; i.rot = T.drink ? Math.PI / 2 : 0; Snd.play('pick'); this.dust(i.x, 4); } continue; }
      i.vy += (i.owner ? 620 : 1700) * dt; i.x += i.vx * dt; i.y += i.vy * dt; i.rot += (i.vr || 0) * dt;
      if (i.owner) {
        const d = this.f[i.owner.side ? 0 : 1], own = i.owner;
        if (Math.abs(i.x - d.x) < 42 && i.y > d.y - d.height() && i.y < d.y && d.inv <= 0 && !['ko', 'down'].includes(d.st) && this.phase === 'fight') {
          const block = d.st === 'block' && Math.sign(own.x - d.x) === d.dir; i.owner = null;
          if (block && d.t < .16) { i.owner = d; i.vx *= -1.15; i.vy = -120; Snd.play('parry'); this.pop(i.x, i.y - 60, 'Возврат!', '#8fe0f2', 34); this.part('ring', i.x, i.y, 0, 0, '#bff2ff'); continue; }
          if (block) { d.useStam(24); d.vx = Math.sign(i.vx) * 200; Snd.play('block'); }
          else { const dir = Math.sign(i.vx) || 1, o = own.dir; own.dir = dir; this.hurt(own, d, T.thr * own.ch.thr * own.power() * (own.botDmg || 1), { y: -150, kb: 380, up: -260, knock: T.thr > 16, heavy: T.thr > 13, stun: .45 }, i.x, i.y); own.dir = o; if (T.bleed) d.bleed = 2.6; }
          if (T.bottle || T.jar) { this.smashItem(i, own); continue; } i.vx *= -.2; i.vy = -260;
        }
      }
      if (Math.abs(i.x) > ARENA + 40) { i.x = clamp(i.x, -ARENA - 40, ARENA + 40); i.vx *= -.4; if (i.owner && (T.bottle || T.jar)) { this.smashItem(i, i.owner); continue; } }
      if (i.y >= 0) {
        i.y = 0; if (i.owner && (T.bottle || T.jar)) { this.smashItem(i, i.owner); continue; } i.owner = null;
        if (Math.abs(i.vy) > 260) { i.vy *= -.32; i.vx *= .5; Snd.play(i.type === 'rebar' ? 'clang' : 'wood'); } else { i.rest = true; i.rot = 0; }
      }
    }
  },
  smashItem(i, own) { const T = ITEMS[i.type]; this.items.splice(this.items.indexOf(i), 1); this.shards(i.x, i.y - 6, T.glass, 18, i.empty ? 0 : T.liq); Snd.play('glass'); own.stats.broke++; },

  /* ---------- рисование ---------- */
  render(dt) {
    const c = this.c, [a, b] = this.f, t = this.time, vw = this.vw;
    const demo = this.o.mode === 'demo', d = Math.abs(a.x - b.x), z = demo ? .98 : clamp(vw / (d + 640), .84, 1.16), half = vw / 2 / z, lim = Math.max(0, 1240 - half);
    const tx = clamp((a.x + b.x) / 2 - (demo && vw > 900 ? half * .4 : 0), -lim, lim), k = 1 - Math.exp(-5 * dt); this.cam.x += (tx - this.cam.x) * k; this.cam.z += (z - this.cam.z) * k;
    c.setTransform(this.scale, 0, 0, this.scale, 0, 0); c.translate(rnd(-1, 1) * this.shakeV, rnd(-1, 1) * this.shakeV * .7);
    Stage.drawBack(c, this.cam, vw, t);
    c.save(); c.translate(vw / 2, GROUND); c.scale(this.cam.z, this.cam.z); c.translate(-this.cam.x, -GROUND);
    Stage.drawLive(c, t, dt); c.translate(0, GROUND + 22);
    // тени
    c.fillStyle = 'rgba(28,8,34,.42)';
    for (const f of this.f) { const s = clamp(1 + f.y / 500, .4, 1), l = ['down', 'ko', 'pass'].includes(f.st) ? 1.7 : 1; ell(c, f.x - 6, 3, 62 * s * l, 11 * s); c.fill(); }
    for (const i of this.items) { ell(c, i.x, 3, 24, 5); c.fill(); }
    const who = this.o.mode === 'duo' ? this.f : [a];
    const hot = demo ? [] : who.filter(f => !f.item).map(f => this.near(f)).filter(Boolean);
    for (const i of this.items) this.paintItem(c, i, t, hot.includes(i));
    const order = a.st === 'attack' || b.st === 'ko' || b.st === 'down' ? [b, a] : [a, b];
    for (const f of order) this.paintFighter(c, f, t);
    for (const g of this.clouds) for (let i = 0; i < 9; i++) { const q = g.t / 1.5, r = (24 + i % 3 * 12) * (1 + q * 1.3); c.globalAlpha = (1 - q) * .5; c.fillStyle = i % 2 ? '#a9c24a' : '#7f9a3a'; ell(c, g.x + Math.cos(i * 2.1 + t * 2) * 42 * (1 + q), g.y + Math.sin(i * 1.7 + t * 1.6) * 30 * (1 + q), r, r * .82); c.fill(); } c.globalAlpha = 1;
    this.paintParts(c); c.restore();
    Stage.drawFront(c, this.cam, vw, t, dt);
    // насколько мутно
    let e = demo ? 0 : this.o.mode === 'duo' ? Math.max(a.eff, b.eff) * .62 : a.eff; let v = clamp((e - .3) / 4, 0, 1); v = Math.pow(v, .85); if (!demo && this.o.mode === 'solo' && a.st === 'pass') v = 1; if (this.soft) v *= .3;
    this.vis += (v - this.vis) * Math.min(1, dt * 1.6); Snd.drunk = this.vis * 4;
    Post.draw(this.vis, t, this.soft ? 0 : this.hitFx);
    this.paintHud(dt);
  },
  paintItem(c, i, t, hot) {
    const T = ITEMS[i.type]; c.save(); c.translate(i.x, i.y - (i.rest ? (T.drink && Math.abs(i.rot) > 1 ? T.len - 13 : 12) : 0));
    if (i.bag) { const s = Math.sin(t * 2.4) * .12; c.rotate(s); c.strokeStyle = INK; c.lineWidth = 2; for (const x of [-26, 26]) { c.beginPath(); c.moveTo(0, -10); c.lineTo(x, -74); c.stroke(); } c.beginPath(); c.moveTo(-34, -70); c.bezierCurveTo(-42, -128, 42, -128, 34, -70); c.quadraticCurveTo(17, -82, 0, -70); c.quadraticCurveTo(-17, -82, -34, -70); ink(c, '#f2ead8', 3); c.fillStyle = '#c23a4c'; c.font = '13px ' + DISPLAY; c.textAlign = 'center'; c.fillText('ПАКЕТ', 0, -90); }
    c.save(); c.rotate(i.rot); if (!T.drink && i.rest) c.translate(-T.len * .4, 0); drawItem(c, i, hot ? '#fff2b0' : i.rest ? `rgba(255,226,140,${.28 + .2 * Math.sin(t * 4 + i.x)})` : null); c.restore(); c.restore();
  },
  paintFighter(c, f, t) {
    const e = f.eff, p = Object.assign({}, f.pose), s = Math.min(e, 4);
    if (!['down', 'ko', 'dodge', 'air'].includes(f.st) && e > .4) { p.lean += Math.sin(f.noise * 2.1) * .045 * s; p.hx += Math.sin(f.noise * 2.1 + .6) * 4.5 * s; p.hd += Math.sin(f.noise * 1.7) * .07 * s; p.hy += Math.abs(Math.sin(f.noise * 2.1)) * 2.4 * s; }
    if (this.stop > 0 && ['hit', 'air', 'block'].includes(f.st)) p.hx += rnd(-5, 5);
    const m = f.mv, wpn = f.item, open = !wpn && (f.free || (m && m.open) || ['win', 'dodge'].includes(f.st)) && !(f.master && f.st === 'idle');
    const paint = (al, off) => { c.save(); c.globalAlpha = al; c.translate(f.x + off, f.y); c.scale(f.dir * 1.04, 1.04); drawFighter(c, f.ch, p, f.o = { t: t + f.side * 3, bac: f.bac, face: f.face, item: wpn, openF: open, openB: open }); c.restore(); };
    if (f.st === 'dodge' && f.dv) paint(.28, -f.dv * .06);
    // шлейф удара
    if (m && f.o && t > 0 && f.t / f.k >= m.hit[0] - .04 && f.t / f.k <= m.hit[1] + .05 && f.trail) {
      c.save(); c.lineCap = 'round'; const n = f.trail.length; for (let i = 1; i < n; i++) { c.globalAlpha = i / n * .6; c.strokeStyle = m.heavy ? '#ffcf4a' : '#fff3da'; c.lineWidth = i / n * (m.heavy ? 26 : 15); c.beginPath(); c.moveTo(...f.trail[i - 1]); c.lineTo(...f.trail[i]); c.stroke(); } c.restore();
    }
    if (f.inv > 0 && f.st === 'getup' && Math.sin(t * 50) > 0) paint(.55, 0); else paint(1, 0);
    if (f.flash > 0) { c.save(); c.globalCompositeOperation = 'lighter'; paint(.28, 0); c.restore(); }
    // точка для шлейфа
    const q = m && m.foot ? f.o.foot : f.o.hand, spin = Math.cos(p.spin), ext = wpn && m && !m.foot ? ITEMS[wpn.type].len * .8 : 0;
    if (q) { const y0 = -HIP + p.hy, X = (q[0] + Math.cos(p.w) * ext - p.hx) * spin, Y = q[1] + Math.sin(p.w) * ext - y0, cs = Math.cos(p.rot), sn = Math.sin(p.rot); (f.trail = f.trail || []).push([f.x + f.dir * 1.04 * (p.hx + X * cs - Y * sn), f.y + 1.04 * (p.dy + y0 + X * sn + Y * cs)]); if (f.trail.length > 8) f.trail.shift(); }
    if (this.o.mode !== 'demo' && f.sayT <= 0 && !['ko', 'win'].includes(f.st)) { // метка: кто есть кто
      const s = this.o.mode === 'duo' ? 'Игрок ' + (f.side + 1) : f.side ? 'Бот' : 'Ты', y = f.y - (['down', 'pass'].includes(f.st) ? 120 : 306) + Math.sin(t * 4 + f.side) * 3, col = f.side ? '#8fd3ee' : '#ffcf4a';
      c.beginPath(); c.moveTo(f.x - 10, y + 14); c.lineTo(f.x + 10, y + 14); c.lineTo(f.x, y + 27); c.closePath(); ink(c, col, 3);
      c.font = '20px ' + DISPLAY; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 5; c.strokeStyle = INK; c.strokeText(s, f.x, y); c.fillStyle = col; c.fillText(s, f.x, y);
    }
    if (f.st === 'stun') for (let i = 0; i < 4; i++) { const w = t * 5 + i * 1.57; starPath(c, f.x + Math.cos(w) * 42, f.y - 268 + Math.sin(w) * 11, 9, 4, 5); ink(c, '#ffd84a', 2); }
    if (f.master && f.st !== 'ko') { c.globalAlpha = .75; for (let i = 0; i < 3; i++) { const q2 = (t * .6 + i / 3) % 1; ell(c, f.x + Math.sin(t * 2 + i * 2) * 26, f.y - 262 - q2 * 46, 5 + q2 * 5, 5 + q2 * 5); c.strokeStyle = '#ffe0a0'; c.lineWidth = 2; c.globalAlpha = (1 - q2) * .8; c.stroke(); } c.globalAlpha = 1; }
  },
  paintParts(c) {
    for (const p of this.parts) {
      const q = p.t / p.max; c.save(); c.translate(p.x, p.y); c.globalAlpha = p.k === 'shard' || p.k === 'tooth' ? clamp((1 - q) * 4, 0, 1) : 1 - q * q;
      if (p.k === 'star' || p.k === 'burst') { const R = (p.k === 'burst' ? 92 : 44) * (.5 + q * .8); c.rotate(p.r); starPath(c, 0, 0, R, R * .42, p.k === 'burst' ? 11 : 8); ink(c, p.col, 3); starPath(c, 0, 0, R * .55, R * .24, 8); c.fillStyle = '#fff'; c.fill(); }
      else if (p.k === 'ring') { c.strokeStyle = p.col; c.lineWidth = 12 * (1 - q); ell(c, 0, 0, 20 + q * 110, 20 + q * 110); c.stroke(); }
      else if (p.k === 'spark') { c.strokeStyle = p.col; c.lineWidth = 4 * (1 - q); c.beginPath(); c.moveTo(0, 0); c.lineTo(-p.vx * .04, -p.vy * .04); c.stroke(); }
      else if (p.k === 'dust') { c.fillStyle = p.col; c.globalAlpha *= .5; ell(c, 0, 0, 10 + q * 20, 7 + q * 13); c.fill(); }
      else if (p.k === 'drop') { c.fillStyle = p.col; ell(c, 0, 0, 3.4 * p.s, 4.4 * p.s); c.fill(); }
      else if (p.k === 'shard') { c.rotate(p.r); c.beginPath(); c.moveTo(-7 * p.s, 4); c.lineTo(2, -8 * p.s); c.lineTo(8 * p.s, 5); c.closePath(); ink(c, p.col, 1.6); }
      else if (p.k === 'tooth') { c.rotate(p.r); c.beginPath(); c.moveTo(-6, -6); c.quadraticCurveTo(0, -9, 6, -6); c.lineTo(4, 7); c.lineTo(0, 1); c.lineTo(-4, 7); c.closePath(); ink(c, p.col, 2); }
      else if (p.k === 'zz') { c.font = '30px ' + DISPLAY; c.lineWidth = 6; c.strokeStyle = INK; c.strokeText('Z', 0, 0); c.fillStyle = p.col; c.fillText('Z', 0, 0); }
      c.restore();
    }
    for (const p of this.pops) {
      const q = p.t / 1.15, s = p.t < .1 ? .5 + p.t * 7 : 1.2 - Math.min(.2, (p.t - .1) * 2); c.save(); c.translate(p.x, p.y - q * 34); c.rotate(p.a); c.scale(s, s); c.globalAlpha = clamp((1 - q) * 3, 0, 1); c.font = p.size + 'px ' + DISPLAY; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = p.size * .26; c.strokeStyle = INK; c.strokeText(p.s, 0, 0); c.fillStyle = p.col; c.fillText(p.s, 0, 0); c.restore();
    }
    for (const f of this.f) if (f.sayT > 0) bubble(c, f.x + f.dir * 20, f.y - 320, f.say);
  },

  paintHud(dt) {
    const h = this.h, vw = this.vw; h.setTransform(1, 0, 0, 1, 0, 0); h.clearRect(0, 0, this.hud.width, this.hud.height); if (this.o.mode === 'demo') return;
    h.setTransform(this.hs, 0, 0, this.hs, 0, 0); h.lineJoin = 'round';
    const W = Math.min(520, vw / 2 - 150);
    const txt = (s, x, y, z, col, al = 'left', o = 5) => { h.font = z + 'px ' + DISPLAY; h.textAlign = al; h.textBaseline = 'middle'; if (o) { h.lineWidth = o; h.strokeStyle = INK; h.strokeText(s, x, y); } h.fillStyle = col; h.fillText(s, x, y); };
    for (const f of this.f) {
      h.save(); if (f.side) { h.translate(vw, 0); h.scale(-1, 1); }
      const X = 112, bar = (x, y, w, hh, v, col, gh) => { const sk = hh * .4, path = (a, b) => { h.beginPath(); h.moveTo(a, y); h.lineTo(b, y); h.lineTo(b - sk, y + hh); h.lineTo(a - sk, y + hh); h.closePath(); }; path(x, x + w); h.fillStyle = 'rgba(29,17,24,.82)'; h.fill(); if (gh > v) { path(x, x + w * clamp(gh, 0, 1)); h.fillStyle = '#fff0d0'; h.fill(); } if (v > 0) { path(x, x + w * clamp(v, 0, 1)); h.fillStyle = col; h.fill(); h.save(); h.clip(); h.fillStyle = 'rgba(255,255,255,.25)'; h.fillRect(x - 20, y, w + 40, hh * .34); h.restore(); } path(x, x + w); h.strokeStyle = INK; h.lineWidth = 4; h.stroke(); };
      const p = f.hp / f.ch.hp; bar(X, 30, W, 30, p, p > .5 ? '#d8433c' : p > .25 ? '#e2662c' : (Math.sin(this.time * 12) > 0 ? '#ff8a3a' : '#c22a2a'), f.ghost / f.ch.hp);
      if (p > 1) bar(X, 30, W * clamp((p - 1) * 3, 0, 1), 9, 1, '#8fd3ee', 0);
      bar(X - 6, 66, W * .62, 12, f.stam / 100, f.flashStam > 0 ? '#fff' : '#e8b83a', 0);
      // шкала промилле
      const by = 86, bw = W * .62, s = stageOf(f.bac); bar(X - 14, by, bw, 18, f.bac / 5, s[2], 0); h.strokeStyle = 'rgba(29,17,24,.6)'; h.lineWidth = 2; for (const q of [1, 1.6, 3, 4]) { const x = X - 14 + bw * q / 5; h.beginPath(); h.moveTo(x, by + 1); h.lineTo(x - 7, by + 17); h.stroke(); }
      // портрет
      h.beginPath(); h.arc(58, 66, 46, 0, TAU); h.fillStyle = f.side ? '#4f6b8a' : '#a5503f'; h.fill(); h.save(); h.clip(); h.translate(54, 74); h.rotate(Math.sin(this.time * 2) * .05 * f.eff); h.scale(1.12, 1.12); drawHead(h, f.ch, f.hp <= 0 ? 'x' : f.face, this.time, f.bac); h.restore(); h.beginPath(); h.arc(58, 66, 46, 0, TAU); h.strokeStyle = INK; h.lineWidth = 6; h.stroke(); h.strokeStyle = s[2]; h.lineWidth = 2.6; h.stroke();
      // победы — пивные крышки
      for (let i = 0; i < 2; i++) { const x = X + W - 22 - i * 30; starPath(h, x, 80, 12, 10, 14); h.fillStyle = i < f.wins ? '#e8b83a' : 'rgba(29,17,24,.75)'; h.fill(); h.strokeStyle = INK; h.lineWidth = 3; h.stroke(); }
      h.restore();
      const al = f.side ? 'right' : 'left', mx = v => f.side ? vw - v : v;
      txt(f.ch.name, mx(X + 4), 17, 19, '#fff3dc', al); txt(`${s[1]} · ${f.bac.toFixed(1)}‰`, mx(X - 14), 119, 17, s[2], al);
      let bx = X - 14; for (const k in f.buffs) if (f.buffs[k] > 0) { txt(`${BUFFS[k].name} ${Math.ceil(f.buffs[k])}`, mx(bx), 143, 16, BUFFS[k].col, al); bx += 130; }
      if (f.item) { h.save(); h.translate(mx(34), 134); h.rotate(f.side ? Math.PI + .5 : -.5); h.scale(.62, .62); drawItem(h, f.item); h.restore(); }
      if (f.combo > 1 && f.comboT > 0) { const x = f.side ? vw - 40 : 40; txt(f.combo + ' подряд', x, 232, 40 + Math.max(0, f.comboT - 1) * 90, '#ffcf4a', al, 9); }
      if (f.inverted > 0) txt('Лево ⇄ право', mx(40), 280, 24, '#ea5a3c', al, 6);
    }
    txt(Math.ceil(this.clock), vw / 2, 44, 50, this.clock < 11 ? '#ff6a4a' : '#fff3dc', 'center', 10); txt('Раунд ' + this.round, vw / 2, 80, 16, '#ffd98a', 'center');
    const big = (s, z, col, k) => { h.save(); h.translate(vw / 2, 300); const e = 1 + Math.max(0, .18 - k) * 7; h.scale(e, e); h.rotate(-.035); h.globalAlpha = clamp(k * 9, 0, 1); txt(s, 0, 0, z, col, 'center', z * .2); h.restore(); };
    if (this.phase === 'intro') { this.pt < 1.35 ? big('Раунд ' + this.round, 92, '#fff3dc', this.pt) : big('Готовсь…', 92, '#ffcf4a', this.pt - 1.35); }
    if (this.phase === 'fight' && this.pt < .8) big('Наливай!', 124, '#ff6a4a', this.pt);
    if (this.phase === 'ko') { const w = this.winner, l = w && this.f.find(f => f !== w); this.pt < 1.25 ? big(!w ? 'Ничья!' : this.clock <= 0 ? 'Время!' : 'Готов!', 128, '#ff6a4a', this.pt) : w && big(l.ch.name + (l.ch.id === 'zina' ? ' прилегла' : ' прилёг'), Math.min(68, vw / 16), '#fff3dc', this.pt - 1.25); }
    // белочка
    const seer = this.o.mode === 'duo' ? null : this.f[0]; if (seer && seer.bac >= 4 && this.phase === 'fight') squirrel(h, vw, this.time);
    // что делать, когда перебрал
    if (this.o.mode === 'solo' && this.phase === 'fight') { const f = this.f[0], m = f.st === 'pass' ? 'Уснул! Жми любые клавиши, чтобы проснуться' : f.bac >= 4 ? 'Белочка! Выпей рассол или дыхни перегаром: S + K' : ''; if (m) txt(m, vw / 2, 640, 24, '#ffcf4a', 'center', 7); }
    // подсказка
    if (this.o.mode === 'solo' && this.phase === 'fight') { const f = this.f[0], i = f.item, T = i && ITEMS[i.type]; const s = !i ? (this.near(f) ? 'I — поднять: ' + ITEMS[this.near(f).type].name : '') : T.drink && !i.empty ? 'U — выпить   I — бросить   J / K — бить' : i.empty && T.bottle ? 'U — сделать розочку   I — бросить' : 'J / K — бить   I — бросить'; if (s) { h.font = '600 18px Rubik, sans-serif'; h.textAlign = 'center'; h.textBaseline = 'middle'; const w = h.measureText(s).width + 36; h.beginPath(); h.roundRect(vw / 2 - w / 2, 672, w, 34, 17); h.fillStyle = 'rgba(29,17,24,.82)'; h.fill(); h.fillStyle = '#fff3dc'; h.fillText(s, vw / 2, 690); } }
  }
};
function starPath(c, x, y, R, r, n) { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n - Math.PI / 2, q = i % 2 ? r : R; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); }
function squirrel(h, vw, t) {
  const q = (t * .17) % 1, x = q * (vw + 360) - 180, y = 560 - Math.abs(Math.sin(t * 7)) * 90; h.save(); h.translate(x, y); h.scale(1.5, 1.5); h.rotate(Math.cos(t * 7) * .2);
  h.beginPath(); h.moveTo(-18, 14); h.bezierCurveTo(-80, 20, -76, -60, -38, -58); h.bezierCurveTo(-18, -54, -30, -26, -14, -10); h.closePath(); ink(h, '#5fd06a', 3);
  ell(h, 0, 6, 26, 19, -.2); ink(h, '#5fd06a', 3); ell(h, 26, -14, 17, 15); ink(h, '#5fd06a', 3); h.beginPath(); h.moveTo(14, -24); h.lineTo(14, -42); h.lineTo(25, -29); h.moveTo(28, -29); h.lineTo(36, -42); h.lineTo(38, -24); ink(h, '#5fd06a', 3);
  ell(h, 24, -17, 5.4, 6); ink(h, '#fff', 2); ell(h, 36, -17, 4.6, 5.4); ink(h, '#fff', 2); h.fillStyle = '#c2203a'; ell(h, 25 + Math.sin(t * 20), -17, 2, 2); h.fill(); ell(h, 36 - Math.sin(t * 20), -17, 2, 2); h.fill(); h.fillStyle = '#fff'; h.fillRect(30, -6, 5, 6);
  h.beginPath(); h.rect(8, 22, 8, 10); h.rect(-14, 22, 8, 10); ink(h, '#3f9a4a', 2); h.restore(); bubble(h, clamp(x + 40, 120, vw - 120), y - 110, pick2(['Ну что, доигрался?', 'Пойдём со мной!', 'Я за тобой, дружок!'], t / 6));
}
const pick2 = (a, k) => a[(k | 0) % a.length];
