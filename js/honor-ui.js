// Экран «Доски почёта» и плашка о новой награде.
'use strict';

function honorUI({ show, face }) {
  const $ = i => document.getElementById(i), queue = [];
  // Одежда лежит отдельно от наград: вкладка с прежней версией игры её не сотрёт.
  const load = () => Honor.restore({ ...store.get('honor', null), ...store.get('wear', null) }), book = load();
  const save = () => { const { got, by, wear, beat } = book; store.set('honor', { got, by }); store.set('wear', { wear, beat }); };
  const cap = a => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${a.icon}"/></svg>`;
  const next = () => {
    const a = queue[0]; $('medal').hidden = !a; if (!a) return;
    $('medal').innerHTML = a.art + `<span><small>${a.title}</small>${a.name}</span>`; Snd.play('buff');
    setTimeout(() => { queue.shift(); next(); }, 3200);
  };
  // Две вкладки могут закончить бой до получения события storage.
  // Объединяем только растущие списки. Повторная запись нужна лишь при потере данных.
  const sync = () => {
    const saved = load();
    const keys = ['got', 'by', 'wear', 'beat'], missing = keys.some(key => book[key].some(id => !saved[key].includes(id)));
    for (const key of keys) for (const id of saved[key]) if (!book[key].includes(id)) book[key].push(id);
    if (missing) {
      Honor.earn(book, {}); // вместе могли победить уже всеми бойцами
      save();
    }
  };
  const note = e => {
    sync();
    const size = () => book.by.length + book.beat.length + book.wear.length, had = size(), dressed = book.wear.length, now = Honor.earn(book, e).map(id => Honor.LIST[id]).map(a => ({ art: cap(a), title: 'Новая награда', name: a.name }));
    for (const i of book.wear.slice(dressed)) now.unshift({ art: `<img alt="" src="${face(i + CHARS.length)}">`, title: 'Вторая одежда', name: CHARS[i].name });
    if (!now.length && had === size()) return;
    save(); const idle = !queue.length; queue.push(...now); if (idle) next();
  };
  G.onRound = winner => {
    if (G.solo && !G.o.warm && winner === G.f[0]) note({ roundWon: true, clock: G.clock });
  };
  // бой в одиночку закончился
  const fight = (won, extra) => {
    const { mode, no, boss, p1, p2 } = G.o, f = G.f[0]; if (!G.solo) return;
    note({ mode, no, boss, won, foe: p2, clock: G.clock, me: { id: p1, hp: f.hp / f.ch.hp, bac: f.bac, drunk: f.stats.drunk, combo: f.stats.combo }, ...extra });
  };
  // Открытая одежда надета сразу. Здесь бойцы, которых переодели обратно.
  const undressed = () => { const saved = store.get('plain', null); return Array.isArray(saved) ? saved : []; };
  let plain = undressed();
  const wears = i => book.wear.includes(i) && !plain.includes(i);
  const toggle = i => {
    if (!book.wear.includes(i)) return;
    plain = wears(i) ? [...plain, i] : plain.filter(n => n !== i); store.set('plain', plain);
  };
  const wardrobe = () => {
    const at = document.activeElement?.dataset?.i;
    $('wear-t').textContent = `Вторая одежда: ${book.wear.length} из ${CHARS.length}`;
    $('wear-p').textContent = Honor.WEAR + (book.wear.length < CHARS.length ? ' На карточке — сколько соседей побито этим бойцом.' : '') + (book.wear.length ? ' Нажми на бойца, чтобы переодеть.' : '');
    $('wear').innerHTML = CHARS.map((c, i) => {
      const open = book.wear.includes(i), on = wears(i), of = CHARS.length - 1, n = Honor.beaten(book, i);
      return `<button data-i="${i}"${open ? ` aria-pressed="${on}"` : ' disabled'} aria-label="${c.name}, вторая одежда${open ? '' : `: ещё не открыта, побито соседей ${n} из ${of}`}"><img alt="" src="${face(i + (on || !open ? CHARS.length : 0))}">${open ? '' : `<small>${n}/${of}</small>`}</button>`;
    }).join('');
    if (at) $('wear').children[at].focus({ preventScroll: true });
  };
  const paint = () => {
    wardrobe();
    const all = Object.entries(Honor.LIST);
    $('honor-n').textContent = `${book.got.length} из ${all.length}`;
    $('honor-list').innerHTML = all.map(([id, a]) => {
      const got = book.got.includes(id), left = a.of && !got ? ` Уже ${book.by.length} из ${a.of()}.` : '';
      return `<li class="${got ? 'got' : ''}">${cap(a)}<div><b>${a.name}</b><p>${a.text}.${left}</p><span class="sr">${got ? 'Получена' : 'Ещё не получена'}</span></div></li>`;
    }).join('');
  };
  const open = () => { sync(); paint(); show('honor'); $('honor-back').focus({ preventScroll: true }); $('honor').scrollTop = 0; };
  $('wear').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const i = +b.dataset.i; toggle(i); Snd.play('ok'); wardrobe();
  };
  addEventListener('storage', e => {
    if (!['alkashfu.honor', 'alkashfu.wear', 'alkashfu.plain'].includes(e.key) || e.newValue === null) return;
    sync(); plain = undressed();
    if ($('honor').classList.contains('on')) paint();
  });
  return { open, note, fight, wears, toggle, rest: i => Honor.rest(book, i), foes: i => { sync(); return Honor.foes(book, i); } };
}
