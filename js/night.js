// «Ночь на районе»: бои подряд до первого поражения. Здоровье переносится, после победы — закуска на выбор.
'use strict';

const Night = {
  // f меняет характеристики бойца, once срабатывает сразу
  SNACKS: {
    soup: { name: 'Борщ', text: 'Вылечит половину здоровья', once: run => { run.hp = Math.min(1, run.hp + .5); } },
    stash: { name: 'Заначка', text: 'Следующий бой начнёшь с водкой', once: run => { run.vodka = true; } },
    dumpling: { name: 'Пельмени', text: 'Здоровья больше на 15', f: ch => { ch.hp += 15; } },
    meat: { name: 'Шашлык', text: 'Удары сильнее на 8%', f: ch => { ch.dmg *= 1.08; } },
    cucumber: { name: 'Солёный огурец', text: 'Меньше шатает от выпитого', f: ch => { ch.tol *= .8; } },
    sneakers: { name: 'Кеды с рынка', text: 'Бегаешь быстрее на 6%', f: ch => { ch.spd *= 1.06; } },
    gloves: { name: 'Рабочие перчатки', text: 'Арматура, ветка и кирпич бьют сильнее на 20%', f: ch => { ch.wpn *= 1.2; } },
    luck: { name: 'Меткий глаз', text: 'Брошенное бьёт сильнее на 25%', f: ch => { ch.thr *= 1.25; } }
  },
  // каждый третий бой — с происшествием, одинаковым для обоих бойцов
  EVENTS: {
    ice: { name: 'Гололёд', text: 'ноги разъезжаются у обоих' },
    dark: { name: 'Свет отключили', text: 'видно только бойцов и пару огней' },
    rain: { name: 'Щедрая соседка', text: 'из окон летит всё подряд' },
    strong: { name: 'Крепкая партия', text: 'от бутылки шатает в полтора раза сильнее' }
  },
  event(run) { const n = run.wins + 1, all = Object.keys(this.EVENTS); return n % 3 || this.boss(run) ? null : all[(run.foes[0] + n / 3) % all.length]; },
  boss: run => run.wins % 5 === 4, // каждый пятый бой — участковый
  HEAL: .25,
  // Смена дня берёт случайность из даты и хранит её состояние в забеге: у всех одинаковые соперники и закуски
  random(run) {
    if (run?.seed === undefined) return Math.random();
    let t = run.seed = (run.seed + 0x6D2B79F5) >>> 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  },
  mix(n, run) { const a = [...n]; for (let i = a.length - 1; i > 0; i--) { const j = this.random(run) * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; },

  fresh(me, extra) { const run = { me, wins: 0, hp: 1, vodka: false, snacks: [], offer: null, ...extra }; run.foes = this.mix(Array.from({ length: CHARS.length * 2 }, (_, i) => i).filter(i => i !== me), run); return run; },
  today(now = new Date()) { return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-'); },
  daily(day) { const run = { seed: [...day].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) }, me = this.random(run) * CHARS.length | 0; return this.fresh(me, { day, seed: run.seed }); },
  isDay(day) {
    if (typeof day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(day)) return false;
    const date = new Date(day);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day;
  },
  // Вызов другу: дата смены, победы и номер правил. Поменялись бойцы, закуски или их порядок — увеличь RULES.
  RULES: 1,
  link: run => `#shift=${run.day}.${run.wins}.${Night.RULES}`,
  call(hash) {
    const [, day, wins, rules] = /^#shift=([\d-]+)\.([1-9]\d{0,2})\.(\d{1,3})$/.exec(hash) || [];
    // У друга восточнее уже может быть завтра.
    if (!this.isDay(day) || Date.parse(day) - Date.parse(this.today()) > 864e5) return null;
    return { day, rival: +wins, old: +rules !== this.RULES };
  },
  // сохранение из браузера: чужое или испорченное не принимаем
  restore(run) {
    if (!run || !Number.isInteger(run.me) || run.me < 0 || run.me >= CHARS.length) return null;
    const { wins, hp, vodka, sold, day, seed, rival, snacks, offer, foes } = run;
    if (!Number.isSafeInteger(wins) || wins < 0 || !Number.isFinite(hp) || hp <= 0 || hp > 1) return null;
    if (vodka !== undefined && typeof vodka !== 'boolean') return null;
    if (sold !== undefined && !Number.isInteger(sold)) return null;
    if (day !== undefined || seed !== undefined) {
      if (!this.isDay(day) || !Number.isInteger(seed)) return null;
    }
    if (rival !== undefined && (!day || !Number.isInteger(rival) || rival < 1 || rival > 999)) return null;
    const ids = a => Array.isArray(a) && a.every(id => typeof id === 'string' && Object.hasOwn(this.SNACKS, id));
    if (!ids(snacks) || (offer !== null && (!ids(offer) || !offer.length))) return null;
    const people = CHARS.length * 2;
    if (!Array.isArray(foes) || foes.length !== people - 1 || new Set(foes).size !== foes.length) return null;
    return foes.every(i => Number.isInteger(i) && i >= 0 && i < people && i !== run.me) ? run : null;
  },
  foe(run) { return this.boss(run) ? CHARS.length * 2 : run.foes[(run.wins - (run.wins / 5 | 0)) % run.foes.length]; },
  fighter(run) { const ch = { ...CHARS[run.me] }; for (const id of run.snacks) this.SNACKS[id].f?.(ch); return ch; },
  fight(run) {
    const n = run.wins + 1, boss = this.boss(run);
    return { mode: 'night', no: n, boss, event: this.event(run), place: Stage.PLACES[(run.wins / 3 | 0) % Stage.PLACES.length], goal: 1, stage: boss ? 'Участковый!' : 'Бой ' + n, tag: 'Бой ' + n, p1: run.me, p2: this.foe(run), diff: Math.min(2, .15 * run.wins), boost: 1 + run.wins * .02,
      ch: this.fighter(run), carry: { hp: run.hp, item: run.vodka ? 'vodka' : null } };
  },
  // бонус «Сдача тары»: после каждых трёх побед, один раз
  BOTTLE: .03,
  due: run => run.wins > 0 && run.wins % 3 === 0 && run.sold !== run.wins,
  tare(run) { return { ...this.fight(run), mode: 'tare', boss: false, event: null, carry: null, stage: 'Сдача тары', lazy: Math.max(.08, .45 - run.wins * .03) }; },
  sold(run, mine, foe) { run.sold = run.wins; run.hp = Math.min(1, run.hp + mine * this.BOTTLE); if (mine > foe) run.vodka = true; },
  won(run, hp) { run.hp = this.boss(run) ? 1 : clamp(hp + this.HEAL, .05, 1); run.wins++; run.vodka = false; run.offer = this.mix(Object.keys(this.SNACKS), run).slice(0, 3); },
  take(run, id) {
    if (!run.offer?.includes(id)) return false;
    const snack = this.SNACKS[id]; if (snack.once) snack.once(run); else run.snacks.push(id);
    run.offer = null; return true;
  }
};
