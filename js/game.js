// Матч: раунды, предметы, попадания, камера, HUD.
'use strict';

const SPAWN = ['beer', 'beer', 'beer', 'wine', 'wine', 'vodka', 'vodka', 'samogon', 'brine', 'rebar', 'branch', 'brick', 'brick'];
const LOOT = { market: 'fish', station: 'umbrella' }; // у каждого места свой предмет вместо ветки
const QUALITY = [720, 600, 480]; // высота кадра на телефоне
const BODY = 122; // ближе бойцы не сходятся
const store = {
  temporary: new Map(),
  read(k) {
    try { return localStorage.getItem('alkashfu.' + k); }
    catch { return undefined; }
  },
  forget(k) {
    if (this.temporary.delete(k) && !this.temporary.size) this.onTemporary?.(false);
  },
  get(k, fallback) {
    let raw = this.read(k);
    const copy = this.temporary.get(k);
    // При переполнении старое значение всё ещё читается. Новую запись
    // из соседней вкладки временной копией не перекрываем.
    if (copy) {
      if (raw === undefined || raw === copy.previous) raw = copy.value;
      else this.forget(k);
    }
    try { return raw == null ? fallback : JSON.parse(raw) ?? fallback; }
    catch { return fallback; }
  },
  set(k, value) {
    let raw;
    try { raw = JSON.stringify(value); } catch { return; }
    try { localStorage.setItem('alkashfu.' + k, raw); }
    catch {
      const first = !this.temporary.size;
      this.temporary.set(k, { value:raw, previous:this.read(k) });
      if (first) this.onTemporary?.(true);
      return;
    }
    this.forget(k);
  }
};

const G = {
  phase: 'off', time: 0, items: [], parts: [], pops: [], clouds: [], puke: [], stop: 0, slow: 0, shakeV: 0, hitFx: 0, cam: { x: 0, z: 1 }, vis: 0, paused: false, soft: false, low: 0, inL: 0, inR: 0, fs: 1,

  init(out, hud) {
    this.scene = document.createElement('canvas'); this.c = this.scene.getContext('2d', { alpha: false });
    this.hud = hud; this.h = hud.getContext('2d'); this.out = out; out.before(this.scene); this.scene.hidden = true; Post.init(out, this.scene); this.dress();
    this.resize(); addEventListener('resize', () => this.resize()); addEventListener('orientationchange', () => setTimeout(() => this.resize(), 350)); // Safari отдаёт новый размер с опозданием
  },
  resize() {
    const w = innerWidth, h = innerHeight, asp = clamp(w / h, 1.25, 2.3);
    let cw = w, chh = w / asp; if (chh > h) { chh = h; cw = h * asp; }
    this.vw = 720 * asp; const dpr = devicePixelRatio || 1, ph = Math.min(chh * dpr, Touch.on || this.low ? QUALITY[this.low] : 1000) | 0;
    this.scale = ph / 720; this.scene.height = ph; this.scene.width = Math.round(ph * asp);
    const hh = Math.min(chh * dpr, this.low ? 720 : Touch.on ? 1080 : 1440) | 0; this.hs = hh / 720; this.hud.height = hh; this.hud.width = Math.round(hh * asp);
    for (const e of [this.scene, this.out, this.hud]) { e.style.width = cw + 'px'; e.style.height = chh + 'px'; }
    // вырезы экрана, в единицах HUD, и место для экранных кнопок
    const cs = getComputedStyle(document.getElementById('safe')), u = chh / 720, side = (w - cw) / 2, n = v => Math.max(0, (parseFloat(v) || 0) - side) / u;
    this.inL = n(cs.paddingLeft); this.inR = n(cs.paddingRight); this.gap = null; if (Touch.on && w > h) { const k = clamp(u * 1.9, 1, 1.3); this.gap = [this.inL + (140 * k - side) / u, this.vw - this.inR - (230 * k - side) / u]; } // где внизу нет кнопок
    this.fs = Touch.on ? clamp(.72 / u, 1, 1.4) : 1;
    const css = document.documentElement.style; css.setProperty('--u', u); css.setProperty('--ch', chh + 'px');
  },
  // При просадках на телефоне или ПК сначала убираем копирование Canvas в WebGL.
  // Два подряд медленных интервала отличают перегрузку от разового подвисания.
  tune(dt) {
    if (this.low >= QUALITY.length - 1 || document.hidden || dt > 1) return;
    const q = this.tq ||= { t:0, n:0, slow:0 };
    q.t += dt; q.n++;
    if (q.t < 1) return;
    const fps = q.n / q.t;
    q.t = q.n = 0;
    q.slow = fps < (this.low ? 25 : 35) ? q.slow + 1 : 0;
    if (q.slow < 2) return;
    q.slow = 0;
    this.low++;
    this.resize();
  },

  start(o) {
    this.netFrames = 0; this.netView = null; this.inputAck = 0; this.o = o; this.local = o.local || 0; this.winner = null;
    const lv = o.level ?? o.diff ?? 1; this.solo = ['solo', 'cup', 'night'].includes(o.mode);
    const r1 = o.mode === 'demo' ? bot(1) : human(o.mode === 'duo' ? DUO1 : SOLO), r2 = o.mode === 'online' ? o.remote : o.mode === 'duo' ? human(DUO2) : bot(o.mode === 'demo' ? 1 : lv);
    this.f = [new Fighter(who(o.p1), 0, r1), new Fighter(Object.assign({}, who(o.p1 === o.p2 ? o.p2 + CHARS.length : o.p2)), 1, r2)];
    if (o.vsBot) {
      this.f[this.local].read = human(SOLO);
      this.f[1 - this.local].read = bot(lv);
      this.f[1 - this.local].botDmg = skill(lv).dmg;
    }
    if (this.solo) this.f[1].botDmg = skill(lv).dmg;
    if (o.boost) { this.f[1].ch.hp = Math.round(this.f[1].ch.hp * o.boost); this.f[1].reset(); }
    if (o.ch) this.f[0].ch = o.ch;
    // Игрок во второй одежде: его двойник выходит в обычной, чтобы их не путать.
    if (o.wear) { const [a, b] = this.f; a.ch = redress(a.ch, true); if (b.ch.id === a.ch.id) b.ch = redress(b.ch, false); }
    for (const f of this.f) { f.grip = o.event === 'ice' ? .16 : 1; f.proof = o.event === 'strong' ? 1.5 : 1; } // происшествия «Ночи на районе»
    const place = o.place || 'yard'; if (Stage.near && Stage.place !== place) this.dress(place);
    this.round = 0; this.paused = false; this.nextRound();
  },
  nextRound() {
    this.replay?.start(); this.winner = null; this.round++; for (const f of this.f) f.reset();
    if (this.o.carry) { const f = this.f[0], { hp, item } = this.o.carry; f.hp = f.ghost = f.ch.hp * hp; if (item) f.item = { type: item }; }
    this.items = []; this.parts = []; this.pops = []; this.clouds = []; this.puke = []; this.jetWait = rnd(6, 16); this.clock = 90; this.phase = 'intro'; this.pt = 0; this.said = false; this.slow = 0; this.stop = 0; this.drop = this.o.event === 'rain' ? 1 : 7;
    // Один случайный сдвиг на пару. От обоих стартов до каждого предмета
    // на своей половине одинаковое расстояние, включая сильные усиления.
    const weapon = LOOT[this.o.place] || pick(['branch', 'rebar']);
    for (const [type, distance] of [['brick', 80], ['beer', 330], ['vodka', 510], [weapon, 690]]) {
      const x = distance + rnd(-25, 25);
      for (const sign of [-1, 1]) this.items.push({
        type, x:sign * x, y:0, vx:0, vy:0, rot:ITEMS[type].drink ? Math.PI / 2 : 0, rest:true
      });
    }
  },

  loot() { const t = pick(SPAWN); return t === 'branch' && LOOT[this.o.place] || t; },

  /* ---------- события боя ---------- */
  // Сначала проверяем обе атаки на одном кадре. Оглушение и потеря
  // оружия от первого удара не должны отменять уже летящий встречный.
  resolveAttacks() {
    this.impacts = [];
    for (const { a, d, m } of this.attacks) {
      if (m.hook) { this.cast(a, d); continue; }
      const reach = m.weapon ? (a.item ? 84 + ITEMS[a.item.type].reach : 96) : m.reach;
      const dx = (d.x - a.x) * a.dir, cy = a.y + m.y;
      if (dx > -48 && dx < reach + 42 && cy + m.h / 2 > d.y - d.height() && cy - m.h / 2 < d.y)
        a.did = this.strike(a, d, m);
    }
    const impacts = this.impacts;
    this.impacts = null;
    for (const apply of impacts) apply();
    if (this.f.some(f => f.hp <= 0)) this.end(this.f.find(f => f.hp > 0) || null);
  },
  strike(a, d, m) {
    if (d.st === 'ko' || d.st === 'down') return false;
    if (d.inv > 0) { if (d.st === 'dodge' && !(m.flags || a.flags).miss) { (m.flags || a.flags).miss = true; this.pop(d.x, d.y - 260, 'Мимо!', '#bfe6f2', 24); d.stam = Math.min(100, d.stam + 14); } return false; }
    if (d.master && !m.heavy && d.free && Math.random() < .22) { d.set('dodge'); d.dv = 0; d.dd = .3; d.inv = .28; this.pop(d.x, d.y - 265, 'Пьяный уворот!', '#f58a32', 26); return true; }
    const it = m.weapon && a.item, T = it && ITEMS[it.type];
    let dmg = (it ? T.dmg * a.ch.wpn * (m.weapon) : m.dmg || 7) * a.power() * (a.botDmg || 1);
    if (T && T.drink && m.weapon) dmg /= a.ch.wpn;
    const hx = d.x - a.dir * 16, hy = clamp(a.y + m.y, d.y - d.height() + 20, d.y - 14);
    if (d.st === 'block' && (m.puke || Math.sign(a.x - d.x) === d.dir)) { // от рвоты блок закрывает как зонтик, с любой стороны
      // идеальный блок: ни урона, ни потери сил. Чуть раньше — урона совсем мало. Просто стоял в блоке — побольше.
      const perfect = d.t < .14, good = d.t < .34;
      if (perfect) {
        this.stop = .07; Snd.play('parry'); a.vx -= a.dir * 90; this.pop(hx, hy - 60, 'Идеальный блок!', '#8fe0f2', 32); this.part('ring', hx, hy, 0, 0, '#bff2ff'); this.sparks(hx, hy, 12, '#dffaff'); this.wear(a, it, hx, hy); return true;
      }
      d.useStam(dmg * (m.heavy ? 2.4 : 1.7) * (good ? .6 : 1)); d.vx = a.dir * (m.heavy ? 330 : 170); a.vx -= a.dir * 90; Snd.play(T?.snd === 'clang' ? 'clang' : 'block'); this.sparks(hx, hy, good ? 8 : 5, '#ffe9b0'); this.stop = .035; d.nonlethalDamage(dmg * .56 * (good ? .08 : .22));
      if (good) this.pop(hx, hy - 50, 'Хороший блок', '#ffe9b0', 20);
      if (d.stam <= 0) { d.set('stun'); d.stun = 1.05; this.pop(d.x, d.y - 270, 'Блок пробит!', '#ea5a3c', 34); Snd.play('heavy'); }
      this.wear(a, it, hx, hy); return true;
    }
    const melee = !!this.impacts, dir = a.dir;
    const apply = () => this.hurt(a, d, dmg, m, hx, hy, melee, dir, T && T.slap);
    if (this.impacts) this.impacts.push(apply); else apply();
    if (it) { if (T.snd) Snd.play(T.snd); if (T.bleed) d.bleed = Math.max(d.bleed, 2.6); this.wear(a, it, hx, hy, m.heavy); }
    return true;
  },
  hurt(a, d, dmg, m, hx, hy, melee = false, dir = a.dir, slap = false) {
    if (d.st === 'fly' && d.jet) { d.jet.fuel -= 1.2; this.pop(d.x, d.y - 300, 'Сбит!', '#ff8a3a', 34); }
    a.combo = a.comboT > 0 ? a.combo + 1 : 1; a.comboT = 1.15; a.stats.combo = Math.max(a.stats.combo, a.combo); a.stats.hits++;
    dmg *= .56 * Math.max(.45, 1 - (a.combo - 1) * .09) * d.armor(); a.stats.dmg += dmg; d.hp -= dmg; const cause = m.cause || (m.puke ? 'puke' : m.weapon ? 'weapon' : m.low ? 'low' : m.heavy ? 'heavy' : 'light'); d.took[cause] = (d.took[cause] || 0) + dmg; d.hurtT = .4; d.flash = .1;
    const big = !!m.heavy, shock = a.ch.shock && melee && big && !m.weapon && a.zap <= 0 && d.hp > 0; Snd.play(big ? 'heavy' : 'hit'); this.stop = big ? .11 : .05; this.shake(big ? 13 : 4); if (big) this.hitFx = .8;
    this.part(big ? 'burst' : 'star', hx, hy, 0, 0, big ? '#ffcf4a' : '#fff3c4'); this.sparks(hx, hy, big ? 12 : 5, '#ffd98a');
    if (big) { this.part('tooth', d.x + d.dir * 12, d.y - 190, dir * rnd(60, 260), rnd(-520, -300), '#fff8e0'); if (!shock) this.pop(hx + rnd(-20, 20), hy - 50, pick(['Хрясь!', 'Бац!', 'Н-на!', 'Бдыщ!', 'Кий-я!']), '#ffcf4a', 42); if (Math.random() < .3) this.granny(pick(['Милицию вызову!', 'Так его, ирода!', 'Хулиганьё!', 'Ой, что делается!'])); if (Math.random() < .3) a.speak(pick(a.ch.lines)); }
    for (let i = 0; i < 4; i++) this.part('drop', hx, hy, dir * rnd(20, 240), rnd(-240, 40), '#dff1f2');
    if (d.st === 'drink' && d.ch.armorDrink && !big && d.hp > 0) return;
    if (big && a.ch.seize && d.item && d.item.type !== 'cane') { // участковый: изъято
      if (a.item) this.items.push({ ...d.item, x: d.x, y: d.y - 130, vx: dir * 90, vy: -330, rot: 0, vr: 9 }); else a.item = d.item;
      d.item = null; this.pop(d.x, d.y - 300, 'Изъято!', '#8fc0f2', 36);
    }
    const lose = d.item && (slap || big || d.st === 'drink') && Math.random() < (slap || d.st === 'drink' ? 1 : .45);
    if (slap) this.pop(hx, hy - 20, 'Шлёп!', '#bfe6f2', 30);
    if (lose) { this.items.push({ ...d.item, x: d.x, y: d.y - 130, vx: dir * 90, vy: -330, rot: 0, vr: 9 }); d.item = null; }
    if (d.st === 'pass') { d.bac = 2.6; }
    if (shock) { // Вован: 220 вольт
      a.zap = 7; d.set('stun'); d.stun = .5; d.shockT = .5; d.vx = 0; d.dir = -dir; Snd.play('zap'); this.pop(d.x, d.y - 290, '220!', '#ffe04a', 46);
      if (d.item) { this.items.push({ ...d.item, x: d.x, y: d.y - 130, vx: dir * 120, vy: -330, rot: 0, vr: 9 }); d.item = null; } return;
    }
    if (m.knock || !d.grounded || a.combo >= 8 || d.hp <= 0) {
      d.set('air'); d.bounced = false; d.y = Math.min(d.y, -2); d.vy = m.up || -280; d.vx = dir * (m.kb || 200); d.dir = -dir; if (d.hp <= 0) { d.vy = Math.min(d.vy, -480); d.vx = dir * Math.max(300, m.kb || 0); }
    } else { d.set('hit'); d.stun = m.stun || .3; d.lowHit = m.y > -120; d.vx = dir * (m.kb || 120) * 2; d.dir = -dir; }
    if (d.hp <= 0) { d.hp = 0; if (!melee) this.end(a); }
  },
  wear(a, it, x, y, heavy) {
    if (!it) return; const T = ITEMS[it.type]; it.dur = (it.dur ?? T.dur) - (heavy && T.bottle ? 9 : 1); if (it.dur > 0) return;
    if (T.bottle || T.jar) { this.shards(x, y, T.glass, 16, it.empty ? 0 : T.liq); Snd.play('glass'); a.stats.broke++; a.item = T.bottle ? { type: 'rose', dur: ITEMS.rose.dur, glass: T.glass } : null; if (T.bottle) this.pop(a.x, a.y - 285, 'Розочка!', '#8fe0b0', 26); }
    else { this.shards(x, y, T.chip || '#b5523a', 10); Snd.play(it.type === 'rose' ? 'glass' : 'wood'); a.item = null; this.pop(a.x, a.y - 285, 'Сломалось!', '#fff6e4', 22); }
  },
  near(f) { let b = null, m = 74; const jet = this.items.find(i => i.type === 'jet' && !f.jet && i.y > -110 && Math.abs(i.x - f.x) < m); if (jet) return jet; for (const i of this.items) { if (i.type === 'jet') continue; const d = Math.abs(i.x - f.x); if (!i.owner && i.y > -110 && d < m && (i.type !== 'cane' || i.by === f.side)) { m = d; b = i; } } return b; },
  grab(f) { const i = this.near(f); if (!i) return; this.items.splice(this.items.indexOf(i), 1); this.take(f, i); Snd.play('pick'); this.pop(f.x, f.y - 275, ITEMS[i.type].name + (i.empty ? ' (пусто)' : ''), '#fff6e4', 20); },
  take(f, i) { if (i.type === 'jet') { f.jet = { fuel: FUEL }; this.granny(pick(['Горохом пахнет…', 'Космонавт недоделанный!', 'Форточку закройте!'])); } else f.item = { type: i.type, empty: i.empty, dur: i.dur, glass: i.glass, by: i.by }; },
  toss(f) { if (!f.item) return; const d = this.f[f.side ? 0 : 1], vx = f.dir * 1050 + f.vx * .3; let vy = -110;
    if (d.st === 'fly' || f.st === 'fly') { const s = Math.max(.12, (Math.abs(d.x - f.x) - 46) / Math.abs(vx)); vy = clamp((d.y - 110 - f.y + 180) / s - 310 * s, -1300, 900); } // по летуну и с воздуха — с прицелом
    this.items.push({ ...f.item, x: f.x + f.dir * 46, y: f.y - 180, vx, vy, rot: 0, vr: f.dir * 17, owner: f, life: 0 }); f.item = null; Snd.play('bigwhoosh'); },
  cast(f, d) {
    const dx = (d.x - f.x) * f.dir, ok = dx > 0 && dx < 440 && (d.y > -190 || d.st === 'fly') && !['down', 'ko', 'getup'].includes(d.st); f.line = { t: 0, d: null, x: f.x + f.dir * 420, y: f.y - 30 };
    if (ok && d.inv > 0) { this.pop(d.x, d.y - 260, 'Сорвалось!', '#bfe6f2', 24); return; }
    if (ok && d.st === 'block' && Math.sign(f.x - d.x) === d.dir) { f.line.d = d; d.useStam(14); this.pop(d.x, d.y - 260, 'Леска лопнула!', '#ffe9b0', 24); Snd.play('block'); return; }
    if (ok) {
      f.line.d = d;
      const dir = f.dir, far = Math.max(0, dx - BODY - 6);
      this.impacts.push(() => {
        this.hurt(f, d, 5, { y: -150, kb: 0, stun: .55, cause: 'hook' }, d.x, d.y - 150, true, dir);
        if (d.st === 'hit') { d.vx = -dir * far * 6.6; d.dir = -dir; }
        else if (d.st === 'air') d.vx = -dir * far * 1.6;
        this.pop(f.x, f.y - 290, pick(['Подсёк!', 'Клюёт!', 'Крупная!']), '#ffcf4a', 32);
      });
      return;
    }
    const i = this.items.filter(i => !i.owner && i.type !== 'cane' && i.y > -60 && (i.x - f.x) * f.dir > 0 && Math.abs(i.x - f.x) < 440).sort((p, q) => Math.abs(p.x - f.x) - Math.abs(q.x - f.x))[0];
    if (i) { f.line.x = i.x; f.line.y = 0; this.items.splice(this.items.indexOf(i), 1); this.take(f, i); this.pop(f.x, f.y - 290, 'Улов: ' + ITEMS[i.type].name, '#ffcf4a', 26); Snd.play('pick'); }
  },
  gas(f) { this.clouds.push({ x: f.x + f.dir * 62, y: f.y - 172, dir: f.dir, owner: f, t: 0, hit: 0, n: 0 }); },
  // рвота с ранца: капли летят вниз, залп v бьёт не больше v.max раз
  spit(f, aim, v) { this.puke.push({ x: f.x + f.dir * 48, y: f.y - 168, vx: f.dir * (aim + rnd(-26, 26)), vy: rnd(90, 190), r: rnd(6, v.big ? 14 : 11), k: Math.random() * 4 | 0, t: 0, v }); },
  stepPuke(dt) {
    for (const p of this.puke) {
      p.t += dt; p.vy += 1500 * dt; p.x += p.vx * dt; p.y += p.vy * dt; const v = p.v, a = v.owner, d = this.f[a.side ? 0 : 1];
      if (this.phase === 'fight' && v.n < v.max && this.time >= v.next && !['ko', 'down'].includes(d.st) && Math.abs(p.x - d.x) < 44 && p.y > d.y - d.height() && p.y < d.y) {
        const m = { dmg: v.big ? 7 : 8.5, y: 70, kb: 50, stun: .22, puke: true, flags: v.flags };
        if (this.strike(a, d, m)) { v.n++; v.next = this.time + .13; p.dead = true; Snd.play('splat'); this.blots(p.x, p.y, 7); if (v.n === 1 && d.st !== 'block' && d.st !== 'dodge') this.pop(d.x, d.y - 285, pick(['Фу-у!', 'За шиворот!', 'Свежий душ!']), '#c6e05a', 28); }
      }
      if (p.y >= 0 && !p.dead) { p.dead = true; this.part('splat', p.x, 2, 0, 0, '#b7cf4a', p.r / 9); if (Math.random() < .3) Snd.play('splat'); }
    }
    this.puke = this.puke.filter(p => !p.dead && p.t < 2);
  },
  blots(x, y, n) { for (let i = 0; i < n; i++) this.part('drop', x, y, rnd(-190, 190), rnd(-260, -20), pick(['#c6e05a', '#a9c24a', '#f08a3a'])); },
  end(w) { if (this.phase !== 'fight') return;
    for (const f of this.f) if (['drink', 'pickup', 'attack'].includes(f.st)) f.set('idle');
    this.phase = 'ko'; this.pt = 0; this.winner = w; this.slow = 1; if (w) w.wins++; Snd.play('gong');
    if (w && w.wins >= (this.o.goal || 2)) this.o.onDecided?.(w === this.f[0], this.f[0]);
    this.onRound?.(w);
  },
  dress(place) { Stage.build(Season.pick(store.get('season', 'auto'), new Date()), place); },
  granny(s) { Stage.granny.say = s; Stage.granny.t = 2.4; },
  shake(n) { this.shakeV = Math.max(this.shakeV, this.soft ? n * .3 : n); },

  // двор тоже дерётся: справа мусорные баки, слева бабушка с сумкой. До середины одинаково, раз за полёт, не добивает
  crash(f, from) {
    if (f.st !== 'air') { f.crashed = false; return; }
    const side = Math.sign(f.vx), at = 345; if (f.crashed || f.y < -170 || from * side >= at || f.x * side < at) return;
    f.crashed = true; f.nonlethalDamage(5); f.hurtT = .4; f.flash = .1; f.vx *= .25; this.shake(8); this.stop = .07;
    this.pop(f.x, f.y - 190, side > 0 ? 'В бак!' : 'Сумкой!', '#ffcf4a', 38); this.part('burst', f.x, f.y - 90, 0, 0, '#ffcf4a');
    if (side < 0) { Snd.play('wood'); this.granny(pick(BAG)); return; }
    Snd.play('clang'); this.sparks(f.x, f.y - 90, 8, '#c9d2d9');
    if (this.items.length < 10) this.items.push({ type: this.loot(), x: 320, y: -110, vx: rnd(-260, -120), vy: -520, rot: 0, vr: 9 });
  },
  /* ---------- частицы ---------- */
  part(k, x, y, vx, vy, col, s) { if (this.parts.length < 260) this.parts.push({ k, x, y, vx, vy, col, s: s || rnd(.7, 1.3), t: 0, r: rnd(TAU), vr: rnd(-14, 14) }); },
  sparks(x, y, n, col) { for (let i = 0; i < n; i++) { const a = rnd(TAU), v = rnd(140, 520); this.part('spark', x, y, Math.cos(a) * v, Math.sin(a) * v, col); } },
  shards(x, y, col, n, liq) { for (let i = 0; i < n; i++) this.part('shard', x, y, rnd(-380, 380), rnd(-540, 60), col); if (liq) for (let i = 0; i < 12; i++) this.part('drop', x, y, rnd(-260, 260), rnd(-380, 20), liq); },
  dust(x, n) { for (let i = 0; i < n; i++) this.part('dust', x + rnd(-24, 24), rnd(-8, 0), rnd(-130, 130), rnd(-70, -10), '#b89a92'); },
  pop(x, y, s, col, size) { this.pops.push({ x, y, s, col, size, t: 0, a: rnd(-.1, .1) }); if (this.pops.length > 14) this.pops.shift(); },

  /* ---------- шаг ---------- */
  // какую музыку играть: место или босс; конец раунда и мало здоровья — быстрее
  mood() {
    const real = !['demo', 'train'].includes(this.o.mode);
    return { tune: this.o.boss ? 'cop' : this.o.place || 'yard', rush: real && this.phase === 'fight' && (this.clock < 11 || this.f.some(f => f.hp < f.ch.hp * .25)) };
  },
  // повтор подключается отдельным файлом; онлайн и показательные бои обходятся без него
  keys: { l: 'A', r: 'D', u: 'W', d: 'S', L: 'J', H: 'K', B: 'Shift', D: 'L', E: 'I', Q: 'U' }, // подписи клавиш, меняются на экране «Клавиши»
  basics: null, // подсказки первых боёв, тоже отдельным файлом
  replay: null,
  replayable() { return this.replay && !this.soft && (this.solo || this.o.mode === 'duo') && this.f.some(f => f.wins >= (this.o.goal || 2) - 1); },
  finish(w = this.winner) { this.phase = 'over'; this.onEnd && this.onEnd(w); },
  skipReplay() { if (this.phase === 'replay') this.finish(); },
  step(dt) {
    if (this.phase === 'replay') { this.pt += dt; if (!this.replay.step(dt)) this.finish(); return; }
    this.time += dt; this.shakeV *= Math.exp(-11 * dt); this.hitFx = Math.max(0, this.hitFx - dt * 6);
    if (this.stop > 0) { this.stop -= dt; return; }
    if (this.slow > 0) { this.slow -= dt; dt *= .28; }
    this.pt += dt; const [a, b] = this.f;
    if (this.phase === 'intro') { if (!this.said && this.pt > .2) { this.said = true; Snd.play('gong'); a.speak(pick(a.ch.lines), 1.6); } if (this.pt > 1.1 && b.sayT <= 0 && !this.said2) { this.said2 = true; b.speak(pick(b.ch.lines), 1.4); } if (this.pt > 2.1) { this.phase = 'fight'; this.pt = 0; this.said2 = false; Snd.play('ok'); } }
    if (this.phase === 'fight') {
      this.clock = Math.max(0, this.clock - dt);
      this.drop -= dt; if (this.drop <= 0) { const rain = this.o.event === 'rain'; this.drop = rnd(4, 7) * (rain ? .25 : 1); if (this.items.length < (rain ? 14 : 8)) { const t = this.loot(); this.items.push({ type: t, x: rnd(-620, 620), y: -760, vx: 0, vy: 150, rot: Math.PI / 2, bag: true }); if (Math.random() < .6) this.granny(pick(['Гуманитарка пошла!', 'Кто из окна кидается?!', 'Валерка опять получку пропил!'])); } }
      // ранец прилетает раз-другой за раунд, второго такого во дворе не бывает
      if ((this.jetWait -= dt) <= 0) { this.jetWait = rnd(20, 32); if (Math.random() < .7 && !a.jet && !b.jet && !this.items.some(i => i.type === 'jet')) { this.items.push({ type: 'jet', x: rnd(-480, 480), y: -760, vx: 0, vy: 190, rot: 0, bag: true }); this.granny('Дед гороховый ранец с балкона спустил!'); } }
    }
    if (this.phase === 'ko') {
      const w = this.winner; if (w && this.pt > 1 && w.grounded && w.st !== 'win' && w.st !== 'pass') { w.set('win'); w.speak(pick(w.ch.lines), 2); }
      const m = this.f.find(f => f.wins >= (this.o.goal || 2));
      if (m && this.pt > 2.5 && this.replayable() && this.replay.ready() && this.f.some(f => f.hp <= 0)) { this.phase = 'replay'; this.pt = this.shakeV = 0; this.replay.play(); return; }
      if (this.pt > 3.1) { if (!m) this.nextRound(); else if (this.o.mode === 'demo') this.demo(); else this.finish(m); return; }
    }
    this.attacks = [];
    const from = [a.x, b.x]; a.update(dt, b, this); b.update(dt, a, this);
    if (this.phase === 'fight' && this.o.mode !== 'train') this.f.forEach((f, i) => this.crash(f, from[i]));
    if (this.phase === 'fight' && this.attacks.length) this.resolveAttacks();
    for (const f of this.f) if (f.hp <= 0 && f.st === 'down') f.set('ko');
    this.collide(a, b);
    this.stepItems(dt); this.stepPuke(dt);
    for (const c of this.clouds) {
      c.t += dt; c.x += c.dir * 270 * dt * Math.exp(-c.t * 1.5); const d = this.f[c.owner.side ? 0 : 1];
      if (c.t < 1.1 && (c.hit -= dt) <= 0 && c.n < 4 && Math.abs(d.x - c.x) < 84 + c.t * 40 && d.inv <= 0 && d.y > -170 && d.st !== 'ko' && this.phase === 'fight') { c.hit = .2; c.n++; const k = d.st === 'block'; this.hurt(c.owner, d, 4.4 * c.owner.power(), { y: -170, kb: 60, cause: 'breath', stun: c.n === 4 ? .7 : .3, ...(k ? { stun: .1 } : {}) }, d.x, d.y - 190); if (c.n === 1) this.pop(d.x, d.y - 280, 'Перегар!', '#b9d44a', 38); }
    }
    // Последний шаг целиком входит в раунд.
    if (this.phase === 'fight' && this.clock <= 0) {
      const p = a.hp / a.ch.hp, q = b.hp / b.ch.hp;
      this.end(Math.abs(p - q) < .005 ? null : p > q ? a : b);
    }
    this.clouds = this.clouds.filter(c => c.t < 1.5);
    for (const p of this.parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (['shard', 'drop', 'tooth', 'spark', 'husk', 'can'].includes(p.k)) p.vy += 1500 * dt; if (p.y > 4 && p.vy > 0 && p.k !== 'spark') { p.y = 4; p.vy *= -.3; p.vx *= .5; p.vr *= .4; } p.r += p.vr * dt; }
    const L = { star: .2, burst: .26, ring: .32, steam: .75, stink: 1.1, splat: 1.6, can: 1.5, spark: .3, dust: .5, drop: .7, shard: 1.5, tooth: 2.4, zz: 1.2, husk: 1.2 }; this.parts = this.parts.filter(p => p.t < (p.max = L[p.k]));
    for (const p of this.pops) p.t += dt; this.pops = this.pops.filter(p => p.t < 1.15);
    if (this.phase !== 'intro' && this.replayable()) this.replay.record(this, dt);
  },
  // Бойцы твёрдые: сквозь соперника проносит только уворот в сторону (L + направление).
  // Перепрыгнуть можно только сидящего или лежащего — когда ноги и правда выше него.
  collide(a, b) {
    const foot = f => f.y - (f.st === 'jump' || f.st === 'fly' ? 40 : 0), over = (p, q) => foot(p) < q.y - q.height() + 8;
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
          else { const dir = Math.sign(i.vx) || 1, o = own.dir; own.dir = dir; this.hurt(own, d, T.thr * own.ch.thr * own.power() * (own.botDmg || 1), { y: -150, kb: 380, up: -260, cause: 'thrown', knock: T.thr > 16, heavy: T.thr > 13, stun: .45 }, i.x, i.y); own.dir = o; if (T.bleed) d.bleed = 2.6; }
          if (T.bottle || T.jar) { this.smashItem(i, own); continue; } i.vx *= -.2; i.vy = -260;
        }
      }
      if (Math.abs(i.x) > ARENA + 40) { i.x = clamp(i.x, -ARENA - 40, ARENA + 40); i.vx *= -.4; if (i.owner && (T.bottle || T.jar)) { this.smashItem(i, i.owner); continue; } }
      if (i.y >= 0) {
        i.y = 0; if (i.owner && (T.bottle || T.jar)) { this.smashItem(i, i.owner); continue; } i.owner = null;
        if (i.type === 'cane' && Math.abs(i.vy) <= 260) i.rot = 0;
        if (Math.abs(i.vy) > 260) { i.vy *= -.32; i.vx *= .5; Snd.play(T.snd || 'wood'); } else { i.rest = true; i.rot = 0; }
      }
    }
  },
  smashItem(i, own) { const T = ITEMS[i.type]; this.items.splice(this.items.indexOf(i), 1); this.shards(i.x, i.y - 6, T.glass, 18, i.empty ? 0 : T.liq); Snd.play('glass'); own.stats.broke++; },

  /* ---------- рисование ---------- */
  render(dt) {
    if (this.phase !== 'replay') return this.draw(dt);
    const now = {}, past = this.replay.view(); for (const k of ['time', 'items', 'parts', 'pops', 'clouds', 'puke', 'f']) { now[k] = this[k]; this[k] = past[k]; }
    this.draw(dt); Object.assign(this, now);
  },
  draw(dt) {
    const fighters = this.netView?.fighters(this,dt) || this.f;
    const c = this.c, [a, b] = fighters, t = this.time, vw = this.vw;
    const demo = this.o.mode === 'demo', d = Math.abs(a.x - b.x), fly = a.st === 'fly' || b.st === 'fly'; let z = Math.min(fly ? .9 : 2, demo ? .98 : clamp(vw / (d + 640), .84, 1.16), Touch.on && !demo ? Math.max(.74, (vw - 620) / (d + 1)) : 2), half = vw / 2 / z, lim = Math.max(0, 1240 - half);
    if (this.phase === 'replay') { z = clamp(vw / (d + 420), 1, 1.55); half = vw / 2 / z; lim = Math.max(0, 1240 - half); }
    const tx = clamp((a.x + b.x) / 2 - (demo && vw > 900 ? half * .4 : 0), -lim, lim), k = 1 - Math.exp(-5 * dt); this.cam.x += (tx - this.cam.x) * k; this.cam.z += (z - this.cam.z) * k;
    c.setTransform(this.scale, 0, 0, this.scale, 0, 0); c.translate(rnd(-1, 1) * this.shakeV, rnd(-1, 1) * this.shakeV * .7);
    Stage.drawBack(c, this.cam, vw, t);
    c.save(); c.translate(vw / 2, GROUND); c.scale(this.cam.z, this.cam.z); c.translate(-this.cam.x, -GROUND);
    Stage.drawLive(c, t, dt); c.translate(0, GROUND + 22);
    // тени
    c.fillStyle = 'rgba(28,8,34,.42)';
    for (const f of fighters) { const s = clamp(1 + f.y / 500, .4, 1), l = ['down', 'ko', 'pass'].includes(f.st) ? 1.7 : 1; ell(c, f.x - 6, 3, 62 * s * l, 11 * s); c.fill(); }
    for (const i of this.items) { ell(c, i.x, 3, 24, 5); c.fill(); }
    const who = this.o.mode === 'duo' ? this.f : [this.f[this.local]];
    const hot = demo || this.o.watching ? [] : who.filter(f => !f.item || (this.near(f) || {}).type === 'jet').map(f => this.near(f)).filter(Boolean);
    for (const i of this.items) this.paintItem(c, i, t, hot.includes(i));
    const order = a.st === 'attack' || b.st === 'ko' || b.st === 'down' ? [b, a] : [a, b];
    for (const f of order) this.paintFighter(c, f, t);
    for (const g of this.clouds) for (let i = 0; i < 9; i++) { const q = g.t / 1.5, r = (24 + i % 3 * 12) * (1 + q * 1.3); c.globalAlpha = (1 - q) * .5; c.fillStyle = i % 2 ? '#a9c24a' : '#7f9a3a'; ell(c, g.x + Math.cos(i * 2.1 + t * 2) * 42 * (1 + q), g.y + Math.sin(i * 1.7 + t * 1.6) * 30 * (1 + q), r, r * .82); c.fill(); } c.globalAlpha = 1;
    for (const p of this.puke) { const w = Math.atan2(p.vy, p.vx); ell(c, p.x, p.y, p.r * 1.35, p.r, w); ink(c, ['#c6e05a', '#b2cc48', '#d8e67a', '#f0a03a'][p.k], 2.6); c.fillStyle = 'rgba(255,255,255,.55)'; ell(c, p.x - p.r * .3, p.y - p.r * .3, p.r * .32, p.r * .24); c.fill(); }
    this.paintParts(c); c.restore();
    Stage.drawFront(c, this.cam, vw, t, dt);
    if (this.o.event === 'dark') Stage.drawDark(c, this.cam, vw, fighters);
    // насколько мутно
    let e = demo || this.o.watching ? 0 : this.o.mode === 'duo' ? Math.max(a.eff, b.eff) * .62 : this.f[this.local].eff; let v = clamp((e - .3) / 4, 0, 1); v = Math.pow(v, .85); if (!demo && !this.o.watching && (this.solo || this.o.mode === 'online') && this.f[this.local].st === 'pass') v = 1; if (this.soft) v *= .3;
    this.vis += (v - this.vis) * Math.min(1, dt * 1.6); Snd.drunk = this.vis * 4; Object.assign(Snd, this.mood());
    const simple = this.low > 0 || !!Post.lost;
    if (this.out.hidden !== simple) {
      this.out.hidden = simple;
      this.scene.hidden = !simple;
    }
    if (!simple) Post.draw(this.vis, t, this.soft ? 0 : this.hitFx);
    this.paintHud(dt);
  },
  paintItem(c, i, t, hot) {
    const T = ITEMS[i.type]; c.save(); c.translate(i.x, i.y - (T.wear ? 30 : i.rest ? (T.drink && Math.abs(i.rot) > 1 ? T.len - 13 : 12) : 0));
    if (i.bag) { const s = Math.sin(t * 2.4) * .12; c.rotate(s); c.strokeStyle = INK; c.lineWidth = 2; for (const x of [-26, 26]) { c.beginPath(); c.moveTo(0, -10); c.lineTo(x, -74); c.stroke(); } c.beginPath(); c.moveTo(-34, -70); c.bezierCurveTo(-42, -128, 42, -128, 34, -70); c.quadraticCurveTo(17, -82, 0, -70); c.quadraticCurveTo(-17, -82, -34, -70); ink(c, '#f2ead8', 3); c.fillStyle = '#c23a4c'; c.font = '13px ' + DISPLAY; c.textAlign = 'center'; c.fillText('ПАКЕТ', 0, -90); }
    c.save(); c.rotate(i.rot); if (!T.drink && !T.wear && i.rest) c.translate(-T.len * .4, 0); drawItem(c, i, hot ? '#fff2b0' : i.rest ? `rgba(255,226,140,${.28 + .2 * Math.sin(t * 4 + i.x)})` : null); c.restore(); c.restore();
  },
  paintFighter(c, f, t) {
    const e = f.eff, p = Object.assign({}, f.pose), s = Math.min(e, 4);
    if (!['down', 'ko', 'dodge', 'air'].includes(f.st) && e > .4) { p.lean += Math.sin(f.noise * 2.1) * .045 * s; p.hx += Math.sin(f.noise * 2.1 + .6) * 4.5 * s; p.hd += Math.sin(f.noise * 1.7) * .07 * s; p.hy += Math.abs(Math.sin(f.noise * 2.1)) * 2.4 * s; }
    if (this.stop > 0 && ['hit', 'air', 'block'].includes(f.st)) p.hx += rnd(-5, 5);
    const m = f.mv, wpn = m && m.hook ? { type: 'rod' } : f.item && ITEMS[f.item.type].bac > 0 && !f.item.empty && f.risk > 0 ? { ...f.item, risk: f.risk } : f.st === 'block' && f.item?.type === 'umbrella' ? { ...f.item, open: true } : f.item, open = !wpn && (f.free || f.st === 'fly' || (m && m.open) || ['win', 'dodge'].includes(f.st)) && !(f.master && f.st === 'idle');
    const paint = (al, off) => { c.save(); c.globalAlpha = al; c.translate(f.x + off, f.y); c.scale(f.dir * 1.04, 1.04); drawFighter(c, f.ch, p, f.o = { t: t + f.side * 3, bac: f.bac, face: f.face, item: wpn, openF: open, openB: open, sick: f.sick > 0, jet: f.jet, fly: f.st === 'fly' }); c.restore(); };
    if (f.st === 'dodge' && f.dv) paint(.28, -f.dv * .06);
    // шлейф удара
    if (m && f.o && t > 0 && f.t / f.k >= m.hit[0] - .04 && f.t / f.k <= m.hit[1] + .05 && f.trail) {
      c.save(); c.lineCap = 'round'; const n = f.trail.length; for (let i = 1; i < n; i++) { c.globalAlpha = i / n * .6; c.strokeStyle = m.heavy ? '#ffcf4a' : '#fff3da'; c.lineWidth = i / n * (m.heavy ? 26 : 15); c.beginPath(); c.moveTo(...f.trail[i - 1]); c.lineTo(...f.trail[i]); c.stroke(); } c.restore();
    }
    if (f.inv > 0 && f.st === 'getup' && Math.sin(t * 50) > 0) paint(.55, 0); else paint(1, 0);
    if (f.flash > 0) { c.save(); c.globalCompositeOperation = 'lighter'; paint(.28, 0); c.restore(); }
    if (f.shockT > 0 || (f.ch.shock && f.zap <= 0 && !f.item && f.st !== 'ko' && f.o.hand)) { // молнии
      const hot = f.shockT > 0; c.save(); c.lineCap = 'round'; for (let n = 0; n < (hot ? 5 : 2); n++) { let x = hot ? f.x + rnd(-40, 40) : f.x + f.dir * f.o.hand[0] + rnd(-8, 8), y = hot ? f.y - rnd(30, 230) : f.y + f.o.hand[1] + rnd(-8, 8); c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 4; k++) c.lineTo(x += rnd(-1, 1) * (hot ? 30 : 11), y += rnd(-1, 1) * (hot ? 30 : 11)); c.strokeStyle = '#3a6cff'; c.lineWidth = hot ? 7 : 4; c.stroke(); c.strokeStyle = '#fffbd0'; c.lineWidth = hot ? 3 : 1.6; c.stroke(); } c.restore();
    }
    if (m && m.hook && f.line && f.t > m.hook && f.o.hand) { // леска
      const q0 = f.o.hand, x0 = f.x + f.dir * (q0[0] + Math.cos(p.w) * 98), y0 = f.y + q0[1] + Math.sin(p.w) * 98, k = clamp((f.t - m.hook) / .07, 0, 1), d = f.line.d, x1 = lerp(x0, d ? d.x : f.line.x, k), y1 = lerp(y0, d ? d.y - 140 : f.line.y, k);
      c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + (d ? 6 : 50), x1, y1); c.strokeStyle = INK; c.lineWidth = 4.5; c.stroke(); c.strokeStyle = '#eef6f2'; c.lineWidth = 2; c.stroke(); ell(c, x1, y1, 7, 7); ink(c, '#e2503c', 2.4);
    }
    // точка для шлейфа
    const q = m && m.foot ? f.o.foot : f.o.hand, spin = Math.cos(p.spin), ext = wpn && m && !m.foot ? ITEMS[wpn.type].len * .8 : 0;
    if (q) { const y0 = -HIP + p.hy, X = (q[0] + Math.cos(p.w) * ext - p.hx) * spin, Y = q[1] + Math.sin(p.w) * ext - y0, cs = Math.cos(p.rot), sn = Math.sin(p.rot); (f.trail = f.trail || []).push([f.x + f.dir * 1.04 * (p.hx + X * cs - Y * sn), f.y + 1.04 * (p.dy + y0 + X * sn + Y * cs)]); if (f.trail.length > 8) f.trail.shift(); }
    if (this.o.mode !== 'demo' && this.phase === 'fight' && this.pt > .8 && f.sayT <= 0 && !this.pops.some(p => p.t < .65 && Math.abs(p.x - f.x) < 70 && Math.abs(p.y - f.y + 300) < 55) && !['ko', 'win'].includes(f.st)) { // метка: кто есть кто
      const s = this.o.watching ? this.o.names[f.side] : this.o.mode === 'duo' ? 'Игрок ' + (f.side + 1) : f.side === this.local ? 'Ты' : this.o.mode === 'online' && !this.o.vsBot ? 'Соперник' : 'Бот', y = f.y - (['down', 'pass'].includes(f.st) ? 120 : 306) + Math.sin(t * 4 + f.side) * 3, col = f.side ? '#8fd3ee' : '#ffcf4a';
      c.beginPath(); c.moveTo(f.x - 10, y + 14); c.lineTo(f.x + 10, y + 14); c.lineTo(f.x, y + 27); c.closePath(); ink(c, col, 3);
      c.font = '20px ' + DISPLAY; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 5; c.strokeStyle = INK; c.strokeText(s, f.x, y, 118); c.fillStyle = col; c.fillText(s, f.x, y, 118);
    }
    if (f.st === 'stun' && f.t > .25) for (let i = 0; i < 4; i++) { const w = t * 5 + i * 1.57; starPath(c, f.x + Math.cos(w) * 42, f.y - 268 + Math.sin(w) * 11, 9, 4, 5); ink(c, '#ffd84a', 2); }
    if (f.master && f.st !== 'ko') { c.globalAlpha = .75; for (let i = 0; i < 3; i++) { const q2 = (t * .6 + i / 3) % 1; ell(c, f.x + Math.sin(t * 2 + i * 2) * 26, f.y - 262 - q2 * 46, 5 + q2 * 5, 5 + q2 * 5); c.strokeStyle = '#ffe0a0'; c.lineWidth = 2; c.globalAlpha = (1 - q2) * .8; c.stroke(); } c.globalAlpha = 1; }
  },
  paintParts(c) {
    for (const p of this.parts) {
      const q = p.t / p.max; c.save(); c.translate(p.x, p.y); c.globalAlpha = p.k === 'shard' || p.k === 'tooth' ? clamp((1 - q) * 4, 0, 1) : 1 - q * q;
      if (p.k === 'star' || p.k === 'burst') { const R = (p.k === 'burst' ? 92 : 44) * (.5 + q * .8); c.rotate(p.r); starPath(c, 0, 0, R, R * .42, p.k === 'burst' ? 11 : 8); ink(c, p.col, 3); starPath(c, 0, 0, R * .55, R * .24, 8); c.fillStyle = '#fff'; c.fill(); }
      else if (p.k === 'ring') { c.strokeStyle = p.col; c.lineWidth = 12 * (1 - q); ell(c, 0, 0, 20 + q * 110, 20 + q * 110); c.stroke(); }
      else if (p.k === 'steam') { const r = (9 + q * 24) * p.s; c.globalAlpha = (1 - q) * .8; ell(c, 0, 0, r, r * .86); c.strokeStyle = '#6d7a3a'; c.lineWidth = 2.4; c.stroke(); c.fillStyle = p.col; c.fill(); }
      else if (p.k === 'stink') { c.strokeStyle = p.col; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); for (let i = 0; i < 6; i++) c.lineTo(Math.sin(i * 1.4 + p.t * 6) * 6, i * -6); c.stroke(); }
      else if (p.k === 'splat') { ell(c, 0, 0, 15 * p.s * Math.min(1, .5 + q * 6), 4.5 * p.s); ink(c, p.col, 2); }
      else if (p.k === 'can') { c.rotate(p.r); drawJet(c); }
      else if (p.k === 'spark') { c.strokeStyle = p.col; c.lineWidth = 4 * (1 - q); c.beginPath(); c.moveTo(0, 0); c.lineTo(-p.vx * .04, -p.vy * .04); c.stroke(); }
      else if (p.k === 'dust') { c.fillStyle = p.col; c.globalAlpha *= .5; ell(c, 0, 0, 10 + q * 20, 7 + q * 13); c.fill(); }
      else if (p.k === 'drop') { c.fillStyle = p.col; ell(c, 0, 0, 3.4 * p.s, 4.4 * p.s); c.fill(); }
      else if (p.k === 'shard') { c.rotate(p.r); c.beginPath(); c.moveTo(-7 * p.s, 4); c.lineTo(2, -8 * p.s); c.lineTo(8 * p.s, 5); c.closePath(); ink(c, p.col, 1.6); }
      else if (p.k === 'husk') { c.rotate(p.r); ell(c, 0, 0, 5, 2.6); ink(c, p.col, 1.4); }
      else if (p.k === 'tooth') { c.rotate(p.r); c.beginPath(); c.moveTo(-6, -6); c.quadraticCurveTo(0, -9, 6, -6); c.lineTo(4, 7); c.lineTo(0, 1); c.lineTo(-4, 7); c.closePath(); ink(c, p.col, 2); }
      else if (p.k === 'zz') { c.font = '30px ' + DISPLAY; c.lineWidth = 6; c.strokeStyle = INK; c.strokeText('Z', 0, 0); c.fillStyle = p.col; c.fillText('Z', 0, 0); }
      c.restore();
    }
    for (const p of this.pops) {
      const q = p.t / 1.15, s = p.t < .1 ? .5 + p.t * 7 : 1.2 - Math.min(.2, (p.t - .1) * 2); c.save(); c.translate(p.x, p.y - q * 34); c.rotate(p.a); c.scale(s, s); c.globalAlpha = clamp((1 - q) * 3, 0, 1); c.font = p.size + 'px ' + DISPLAY; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = p.size * .26; c.strokeStyle = INK; c.strokeText(p.s, 0, 0); c.fillStyle = p.col; c.fillText(p.s, 0, 0); c.restore();
    }
    for (const f of this.f) if (f.sayT > 0) bubble(c, f.x + f.dir * 20, f.y - (this.phase === 'intro' ? 385 : 320), f.say);
  },

  paintHud(dt) {
    const h = this.h, vw = this.vw; h.setTransform(1, 0, 0, 1, 0, 0); h.clearRect(0, 0, this.hud.width, this.hud.height); if (this.o.mode === 'demo') return;
    h.setTransform(this.hs, 0, 0, this.hs, 0, 0); h.lineJoin = 'round';
    const { inL, inR, fs } = this, W = Math.min(520, vw / 2 - 150 - Math.max(inL, inR));
    const txt = (s, x, y, z, col, al = 'left', o = 5) => { if (z < 25) z *= fs; h.font = z + 'px ' + DISPLAY; h.textAlign = al; h.textBaseline = 'middle'; if (o) { h.lineWidth = o; h.strokeStyle = INK; h.strokeText(s, x, y); } h.fillStyle = col; h.fillText(s, x, y); };
    if (this.phase === 'replay') {
      h.fillStyle = 'rgba(12,8,18,.88)'; h.fillRect(0, 0, vw, 54); h.fillRect(0, 666, vw, 54);
      txt('Повтор', vw / 2, 28, 28, '#ffcf4a', 'center'); txt(Touch.on ? 'Коснись, чтобы пропустить' : 'Любая кнопка — пропустить', vw / 2, 694, 17, '#fff3dc', 'center', 0); return;
    }
    for (const f of this.f) {
      h.save(); if (f.side) { h.translate(vw - inR, 0); h.scale(-1, 1); } else h.translate(inL, 0);
      const X = 112, bar = (x, y, w, hh, v, col, gh) => { const sk = hh * .4, path = (a, b) => { h.beginPath(); h.moveTo(a, y); h.lineTo(b, y); h.lineTo(b - sk, y + hh); h.lineTo(a - sk, y + hh); h.closePath(); }; path(x, x + w); h.fillStyle = 'rgba(29,17,24,.82)'; h.fill(); if (gh > v) { path(x, x + w * clamp(gh, 0, 1)); h.fillStyle = '#fff0d0'; h.fill(); } if (v > 0) { path(x, x + w * clamp(v, 0, 1)); h.fillStyle = col; h.fill(); h.save(); h.clip(); h.fillStyle = 'rgba(255,255,255,.25)'; h.fillRect(x - 20, y, w + 40, hh * .34); h.restore(); } path(x, x + w); h.strokeStyle = INK; h.lineWidth = 4; h.stroke(); };
      const p = f.hp / f.ch.hp; bar(X, 30, W, 30, p, p > .5 ? '#d8433c' : p > .25 ? '#e2662c' : (Math.sin(this.time * 12) > 0 ? '#ff8a3a' : '#c22a2a'), f.ghost / f.ch.hp);
      if (p > 1) bar(X, 30, W * clamp((p - 1) * 3, 0, 1), 9, 1, '#8fd3ee', 0);
      bar(X - 6, 66, W * .62, 12, f.stam / 100, f.flashStam > 0 ? '#fff' : '#e8b83a', 0);
      // шкала промилле
      const by = 86, bw = W * .62, s = stageOf(f.bac); bar(X - 14, by, bw, 18, f.bac / 5, s[2], 0); h.strokeStyle = 'rgba(29,17,24,.6)'; h.lineWidth = 2; for (const q of [1, 1.6, 3, 4]) { const x = X - 14 + bw * q / 5; h.beginPath(); h.moveTo(x, by + 1); h.lineTo(x - 7, by + 17); h.stroke(); }
      // портрет
      h.beginPath(); h.arc(58, 66, 46, 0, TAU); h.fillStyle = f.side ? '#4f6b8a' : '#a5503f'; h.fill(); h.save(); h.clip(); h.translate(54, 74); h.rotate(Math.sin(this.time * 2) * .05 * f.eff); h.scale(1.12, 1.12); drawHead(h, f.sick > 0 ? sickly(f.ch) : f.ch, f.hp <= 0 ? 'x' : f.face, this.time, f.bac); h.restore(); h.beginPath(); h.arc(58, 66, 46, 0, TAU); h.strokeStyle = INK; h.lineWidth = 6; h.stroke(); h.strokeStyle = s[2]; h.lineWidth = 2.6; h.stroke();
      // победы — пивные крышки
      for (let i = 0; i < (this.o.score ? 0 : this.o.goal || 2); i++) { const x = X + W - 22 - i * 30; starPath(h, x, 80, 12, 10, 14); h.fillStyle = i < f.wins ? '#e8b83a' : 'rgba(29,17,24,.75)'; h.fill(); h.strokeStyle = INK; h.lineWidth = 3; h.stroke(); }
      h.restore();
      const al = f.side ? 'right' : 'left', mx = v => f.side ? vw - inR - v : inL + v;
      txt(this.o.names?.[f.side] || f.ch.name, mx(X + 4), 17, 19, '#fff3dc', al); txt(`${s[1]} · ${f.bac.toFixed(1)}‰`, mx(X - 14), 119, 17, s[2], al);
      let bx = X - 14; for (const k in f.buffs) if (f.buffs[k] > 0) { txt(`${BUFFS[k].name} ${Math.ceil(f.buffs[k])}`, mx(bx), 119 + 24 * fs, 16, BUFFS[k].col, al); bx += 130 * fs; }
      // отравление, риск мочи, топливо ранца
      let row = 119 + 24 * fs + (bx > X - 14 ? 24 * fs : 0); const holds = f.item && ITEMS[f.item.type].bac > 0 && !f.item.empty, meter = (s, v, col) => { txt(s, mx(X - 14), row, 16, col, al); h.save(); if (f.side) { h.translate(vw - inR, 0); h.scale(-1, 1); } else h.translate(inL, 0); bar(X - 14 + 160 * fs, row - 6, 110, 12, v, col, 0); h.restore(); row += 24 * fs; };
      if (f.sick > 0) meter('Отравлен', f.sick / SICK_T, '#b7d94a');
      if (f.risk > 0) meter(`Риск мочи ${Math.round(f.risk * 100)}%`, f.risk, holds && Math.sin(this.time * 9) > 0 ? '#fff6b0' : '#f2e23a');
      if (f.jet) meter('Пар в ранце', f.jet.fuel / FUEL, '#c9d98a');
      const gim = f.ch.shock ? (f.zap > 0 ? ['Ток через ' + Math.ceil(f.zap), '#b9c4c9'] : ['Ток заряжен', '#ffe04a']) : f.ch.id === 'lyoha' ? ['Семки: ' + Math.ceil(f.seeds), '#b9e08a'] : null; if (gim) txt(gim[0], mx(X - 14), row, 16, gim[1], al);
      if (f.item) { h.save(); h.translate(mx(34), 134); h.rotate(f.side ? Math.PI + .5 : -.5); h.scale(.62, .62); drawItem(h, f.item); h.restore(); }
      if (f.combo > 1 && f.comboT > 0) { const x = mx(40); txt(f.combo + ' подряд', x, 232, 40 + Math.max(0, f.comboT - 1) * 90, '#ffcf4a', al, 9); }
      if (f.inverted > 0) txt('Лево ⇄ право', mx(40), 280, 24, '#ea5a3c', al, 6);
    }
    const train = this.o.mode === 'train'; txt(train ? '∞' : Math.ceil(this.clock), vw / 2, 44, 50, this.clock < 11 ? '#ff6a4a' : '#fff3dc', 'center', 10); txt(this.o.tag || 'Раунд ' + this.round, vw / 2, 80, this.o.score ? 26 : 16, '#ffd98a', 'center'); // в «Сдаче тары» здесь счёт
    const big = (s, z, col, k) => { h.save(); h.translate(vw / 2, 300); const e = 1 + Math.max(0, .18 - k) * 7; h.scale(e, e); h.rotate(-.035); h.globalAlpha = clamp(k * 9, 0, 1); txt(s, 0, 0, z, col, 'center', z * .2); h.restore(); };
    if (this.phase === 'intro') { this.pt < 1.35 ? big(this.o.stage && this.round === 1 ? this.o.stage : 'Раунд ' + this.round, 92, '#fff3dc', this.pt) : big(this.o.event ? Night.EVENTS[this.o.event].name + '!' : 'Готовсь…', 92, '#ffcf4a', this.pt - 1.35); }
    if (this.phase === 'fight' && this.pt < .8 && !train) big('Наливай!', 124, '#ff6a4a', this.pt);
    if (this.phase === 'ko') { const w = this.winner, l = w && this.f.find(f => f !== w); this.pt < 1.25 ? big(!w ? 'Ничья!' : this.clock <= 0 ? 'Время!' : 'Готов!', 128, '#ff6a4a', this.pt) : w && big(l.ch.name + (l.ch.fem ? ' прилегла' : ' прилёг'), Math.min(68, vw / 16), '#fff3dc', this.pt - 1.25); }
    if (this.o.watching) return;
    // белочка
    const seer = this.o.mode === 'duo' ? null : this.f[this.local]; if (seer && seer.bac >= 4 && this.phase === 'fight') squirrel(h, vw, this.time);
    // подсказки: в одиночку внизу по центру, вдвоём у каждого с его стороны и только про ранец и мочу
    if (this.phase === 'fight') for (const f of this.o.mode === 'duo' ? this.f : [this.f[this.local]]) {
      const duo = this.o.mode === 'duo', i = f.item, T = i && ITEMS[i.type], n = this.near(f), jetNear = n && n.type === 'jet', full = T && T.drink && !i.empty, wet = full && T.bac > 0 && f.risk > 0, K = Pads.owns(f.side, duo) ? Pads.NAMES : duo && f.side ? { u: '↑', L: '[', H: ']', E: "'", Q: 'Enter' } : Touch.on ? { u: 'Стик вверх,', d: 'Стик вниз', ...Touch.NAMES } : this.keys;
      if (this.solo || this.o.mode === 'online') {
        const asleep = f.st === 'pass';
        const hint = asleep ? `Проснись! Чередуй ${K.L} и ${K.H}` :
          f.bac >= 4 ? `Рассол или перегар (${K.d} + ${K.H})` : '';
        if (hint) txt(hint, vw / 2, Touch.on ? 225 : 640, 24, '#ffcf4a', 'center', 7);
        if (asleep) continue;
      }
      let s = f.st === 'fly' ? Touch.on ? `${K.u} держать   ${K.L} — блевать вниз` : `${K.u} держать — лететь   ${K.L} / ${K.H} — блевать вниз` : jetNear ? `${K.E} — надеть пердоранец` : wet ? `${K.Q}${Touch.on ? '' : ' — выпить'}, риск мочи ${Math.round(f.risk * 100)}%   ${K.E} — бросить` : f.jet && !full ? `${K.u} держать — взлететь` : duo ? ''
        : !i ? (n ? K.E + ' — поднять: ' + ITEMS[n.type].name : f.ch.hook ? K.E + ' — закинуть спиннинг' : f.ch.id === 'lyoha' && f.hp < f.ch.hp * .8 && f.seeds > 0 ? K.d + ' — на корточки, погрызть семки' : '') : full ? `${K.Q}${Touch.on ? '' : ' — выпить'}   ${K.E} — бросить${Touch.on ? '' : `   ${K.L} / ${K.H} — бить`}` : i.empty && T.bottle ? `${K.Q} — сделать розочку   ${K.E} — бросить` : `${K.L} / ${K.H} — бить   ${K.E} — бросить`;
      if (this.basics?.teaches(this)) s = Touch.on ? this.basics.note || s : this.basics.pick(s, K);
      if (!s) continue;
      h.font = `600 ${duo ? 16 : 18 * fs}px Rubik, sans-serif`; h.textAlign = 'center'; h.textBaseline = 'middle'; let w = h.measureText(s).width + 36, x = duo ? vw * (f.side ? .75 : .25) : vw / 2; const g = !duo && this.gap; if (g) { if (w > g[1] - g[0]) { h.font = `600 ${18 * fs * (g[1] - g[0]) / w}px Rubik, sans-serif`; w = g[1] - g[0]; } x = clamp(x, g[0] + w / 2, g[1] - w / 2); } h.beginPath(); h.roundRect(x - w / 2, 672, w, 34, 17); h.fillStyle = 'rgba(29,17,24,.82)'; h.fill(); h.fillStyle = wet ? '#f2e23a' : '#fff3dc'; h.fillText(s, x, 690);
    }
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
