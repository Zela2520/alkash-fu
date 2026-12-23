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
  HEAL: .25,
  mix(n) { const a = [...n]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; },

  fresh(me) { return { me, wins: 0, hp: 1, vodka: false, snacks: [], offer: null, foes: this.mix(Array.from({ length: CHARS.length * 2 }, (_, i) => i).filter(i => i !== me)) }; },
  // сохранение из браузера: чужое или испорченное не принимаем
  restore(run) {
    const people = CHARS.length * 2, ids = a => Array.isArray(a) && a.every(id => Object.hasOwn(this.SNACKS, id));
    const ok = run && Number.isInteger(run.me) && run.me >= 0 && run.me < CHARS.length && Number.isInteger(run.wins) && run.wins >= 0 && run.hp > 0 && run.hp <= 1
      && ids(run.snacks) && (run.offer === null || ids(run.offer) && run.offer.length) && Array.isArray(run.foes) && run.foes.length === people - 1 && run.foes.every(i => Number.isInteger(i) && i >= 0 && i < people && i !== run.me);
    return ok ? run : null;
  },
  foe(run) { return run.foes[run.wins % run.foes.length]; },
  fighter(run) { const ch = { ...CHARS[run.me] }; for (const id of run.snacks) this.SNACKS[id].f?.(ch); return ch; },
  fight(run) {
    const n = run.wins + 1;
    return { mode: 'night', goal: 1, stage: 'Бой ' + n, tag: 'Бой ' + n, p1: run.me, p2: this.foe(run), diff: Math.min(2, .15 * run.wins), boost: 1 + run.wins * .02,
      ch: this.fighter(run), carry: { hp: run.hp, item: run.vodka ? 'vodka' : null } };
  },
  won(run, hp) { run.wins++; run.vodka = false; run.hp = clamp(hp + this.HEAL, .05, 1); run.offer = this.mix(Object.keys(this.SNACKS)).slice(0, 3); },
  take(run, id) {
    if (!run.offer?.includes(id)) return false;
    const snack = this.SNACKS[id]; if (snack.once) snack.once(run); else run.snacks.push(id);
    run.offer = null; return true;
  }
};
