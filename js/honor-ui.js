// Экран «Доски почёта» и плашка о новой награде.
'use strict';

function honorUI({ show, face }) {
  const $ = i => document.getElementById(i), book = Honor.restore(store.get('honor', null)), queue = [];
  const cap = a => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${a.icon}"/></svg>`;
  const next = () => {
    const a = queue[0]; $('medal').hidden = !a; if (!a) return;
    $('medal').innerHTML = a.art + `<span><small>${a.title}</small>${a.name}</span>`; Snd.play('buff');
    setTimeout(() => { queue.shift(); next(); }, 3200);
  };
  // Две вкладки могут закончить бой до получения события storage.
  // Объединяем только растущие списки. Повторная запись нужна лишь при потере данных.
  const sync = () => {
    const saved = Honor.restore(store.get('honor', null));
    const keys = ['got', 'by', 'wear'], missing = keys.some(key => book[key].some(id => !saved[key].includes(id)));
    for (const key of keys) for (const id of saved[key]) if (!book[key].includes(id)) book[key].push(id);
    if (missing) {
      Honor.earn(book, {}); // вместе могли победить уже всеми бойцами
      store.set('honor', book);
    }
  };
  const note = e => {
    sync();
    const had = book.by.length, dressed = book.wear.length, now = Honor.earn(book, e).map(id => Honor.LIST[id]).map(a => ({ art: cap(a), title: 'Новая награда', name: a.name }));
    for (const i of book.wear.slice(dressed)) now.unshift({ art: `<img alt="" src="${face(i + CHARS.length)}">`, title: 'Вторая одежда', name: CHARS[i].name });
    if (!now.length && had === book.by.length) return;
    store.set('honor', book); const idle = !queue.length; queue.push(...now); if (idle) next();
  };
  G.onRound = winner => {
    if (G.solo && !G.o.warm && winner === G.f[0]) note({ roundWon: true, clock: G.clock });
  };
  // бой в одиночку закончился
  const fight = (won, extra) => {
    const { mode, no, boss, p1 } = G.o, f = G.f[0]; if (!G.solo) return;
    note({ mode, no, boss, won, clock: G.clock, me: { id: p1, hp: f.hp / f.ch.hp, bac: f.bac, drunk: f.stats.drunk, combo: f.stats.combo }, ...extra });
  };
  // Открытая одежда надета сразу. Здесь бойцы, которых переодели обратно.
  const undressed = () => { const saved = store.get('plain', null); return Array.isArray(saved) ? saved : []; };
  let plain = undressed();
  const wears = i => book.wear.includes(i) && !plain.includes(i);
  const redress = i => {
    if (!book.wear.includes(i)) return;
    plain = wears(i) ? [...plain, i] : plain.filter(n => n !== i); store.set('plain', plain);
  };
  const wardrobe = () => {
    $('wear-t').textContent = `Вторая одежда: ${book.wear.length} из ${CHARS.length}`;
    $('wear-p').textContent = Honor.WEAR + (book.wear.length ? ' Нажми на бойца, чтобы переодеть.' : '');
    $('wear').innerHTML = CHARS.map((c, i) => {
      const open = book.wear.includes(i), on = wears(i);
      return `<button data-i="${i}"${open ? ` aria-pressed="${on}"` : ' disabled'} aria-label="${c.name}, вторая одежда${open ? '' : ': ещё не открыта'}"><img alt="" src="${face(i + (on || !open ? CHARS.length : 0))}"></button>`;
    }).join('');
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
    const i = +b.dataset.i; redress(i); Snd.play('ok'); wardrobe(); $('wear').children[i].focus({ preventScroll: true });
  };
  addEventListener('storage', e => {
    if (!['alkashfu.honor', 'alkashfu.plain'].includes(e.key) || e.newValue === null) return;
    sync(); plain = undressed();
    if ($('honor').classList.contains('on')) paint();
  });
  return { open, note, fight, wears, redress };
}
