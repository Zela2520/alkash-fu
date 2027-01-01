// Первые бои: внизу экрана клавиши, которых игрок ещё не нажимал, и пояснения в момент события.
'use strict';

const Basics = {
  STEPS: { move: ['ходить', 'l', 'r'], L: ['бить', 'L'], H: ['сильно', 'H'], B: ['блок', 'B'], D: ['уворот', 'D'] },
  // каждое показывается один раз
  NOTES: {
    far: ['Удары не достают: подойди ближе', (f, n) => n.far >= 3],
    beaten: ['Пропускаешь удар за ударом. Держи {B} — урона почти не будет', (f, n) => n.hurt >= 4],
    tired: ['Силы кончились — это жёлтая полоска. Отойди, и они вернутся', f => f.stam < 12],
    sick: ['Попалась моча: ходишь медленнее и теряешь здоровье. Рассол вылечит', f => f.sick > 0],
    risk: ['Частишь: в следующей бутылке может быть моча. Подожди немного', f => f.risk > 0],
    drunk: ['Захмелел: бьёшь больнее, но руки запаздывают', f => f.bac >= 1],
    master: ['Пьяный мастер: иногда уворачиваешься сам', f => f.bac >= 1.6]
  },
  // кого взять первым и с кем драться: живучий и тот, кого чаще всех побеждает новичок без защиты
  FIRST: ['tolik', 'vovan'],
  advise(ids, picks) { return ids.indexOf(this.FIRST.slice(picks.length).concat(this.FIRST).find(id => !picks.includes(ids.indexOf(id)))); },
  // Учим своего бойца в бою с ботом и с другом. Нажатия берём с этого устройства: у гостя бой считает хозяин.
  teaches(g) { return (g.solo || g.o.mode === 'online') && !g.o.watching; },
  // true — появилось новое, пора сохранить
  step(g, keys, dt, key) {
    if (!this.teaches(g)) return false;
    // Бойцы создаются на каждый бой заново: подсказка и счётчики прошлого боя не про них.
    if (this.fighter !== g.f[g.local]) { this.fighter = g.f[g.local]; this.fresh(); this.note = ''; }
    if (g.phase !== 'fight') return false;
    const tried = this.see(keys);
    return this.explain(g.f[g.local], dt, g.f[1 - g.local], key) || tried;
  },
  SHOW: 4.5, done: [], told: [], note: '', timer: 0, fighter: null,
  // true — рассказали новое, пора сохранить
  explain(f, dt, foe, key = k => k) {
    this.watch(f, foe);
    if (this.note) { if ((this.timer -= dt) <= 0) this.note = ''; return false; }
    const id = Object.keys(this.NOTES).find(k => !this.told.includes(k) && this.NOTES[k][1](f, this.seen)); if (!id) return false;
    this.told.push(id); this.note = this.NOTES[id][0].replace(/\{(\w)\}/, (_, k) => key(k)); this.timer = this.SHOW; return true;
  },
  // подряд: промахи издалека и пропущенные удары
  fresh() { this.seen = { far: 0, hurt: 0, mv: null, t: 0, hits: Infinity, landed: false, flash: 0 }; },
  watch(f, foe) {
    const n = this.seen, over = n.mv && (f.mv !== n.mv || f.t < n.t);
    // Попадания берём из счётчика: он есть и в кадрах сети. Удар в блок тоже достал.
    if (f.stats.hits > n.hits) { n.landed = true; n.far = n.hurt = 0; }
    if (over) { if (n.mv.hit[0] < 9 && !n.landed && foe && foe.st !== 'block' && Math.abs(foe.x - f.x) > 170) n.far++; n.landed = false; }
    if (f.flash > n.flash) n.hurt++; if (f.st === 'block') n.hurt = 0;
    n.mv = f.mv; n.t = f.t; n.hits = f.stats.hits; n.flash = f.flash;
  },
  restore(saved, veteran, told = this.told) {
    this.fresh();
    const notes = Object.keys(this.NOTES); this.told = veteran ? notes : Array.isArray(told) ? notes.filter(n => told.includes(n)) : []; this.note = '';
    const all = Object.keys(this.STEPS); this.done = veteran ? all : Array.isArray(saved) ? all.filter(s => saved.includes(s)) : [];
  },
  // Объединяем только растущие списки. Текущая подсказка и серия ударов остаются в этой вкладке.
  sync(store) {
    const merge = (key, local, all) => {
      const raw = store.get(key, null), saved = Array.isArray(raw) ? raw : [];
      const next = Object.keys(all).filter(id => local.includes(id) || saved.includes(id));
      if (next.some(id => !saved.includes(id))) store.set(key, next);
      return next;
    };
    this.done = merge('basics', this.done, this.STEPS);
    this.told = merge('told', this.told, this.NOTES);
  },
  get left() { return Object.keys(this.STEPS).filter(s => !this.done.includes(s)); },
  // true — появилось новое, пора сохранить
  see(cur) { const fresh = this.left.filter(s => this.STEPS[s].slice(1).some(k => cur[k])); this.done.push(...fresh); return fresh.length > 0; },
  hint(names) { return this.left.map(s => { const [text, ...keys] = this.STEPS[s]; return `${keys.map(k => names[k]).join(' ')} — ${text}`; }).join('   '); },
  // пока не попробованы оба удара, это важнее подсказок о предметах
  pick(other, names) { return this.note || (this.left.some(s => s === 'L' || s === 'H') ? this.hint(names) : other || this.hint(names)); }
};
