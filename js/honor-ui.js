// Экран «Доски почёта» и плашка о новой награде.
'use strict';

function honorUI({ show }) {
  const $ = i => document.getElementById(i), book = Honor.restore(store.get('honor', null)), queue = [];
  const cap = a => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${a.icon}"/></svg>`;
  const next = () => {
    const a = Honor.LIST[queue[0]]; $('medal').hidden = !a; if (!a) return;
    $('medal').innerHTML = `${cap(a)}<span><small>Новая награда</small>${a.name}</span>`; Snd.play('buff');
    setTimeout(() => { queue.shift(); next(); }, 3200);
  };
  // Две вкладки могут закончить бой до получения события storage.
  // Объединяем только растущие списки. Повторная запись нужна лишь при потере данных.
  const sync = () => {
    const saved = Honor.restore(store.get('honor', null));
    const missing = book.got.some(id => !saved.got.includes(id)) || book.by.some(id => !saved.by.includes(id));
    for (const key of ['got', 'by']) for (const id of saved[key]) if (!book[key].includes(id)) book[key].push(id);
    if (missing) {
      Honor.earn(book, {}); // вместе могли победить уже всеми бойцами
      store.set('honor', book);
    }
  };
  const note = e => {
    sync();
    const had = book.by.length, now = Honor.earn(book, e); if (!now.length && had === book.by.length) return;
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
  const paint = () => {
    const all = Object.entries(Honor.LIST);
    $('honor-n').textContent = `${book.got.length} из ${all.length}`;
    $('honor-list').innerHTML = all.map(([id, a]) => {
      const got = book.got.includes(id), left = a.of && !got ? ` Уже ${book.by.length} из ${a.of()}.` : '';
      return `<li class="${got ? 'got' : ''}">${cap(a)}<div><b>${a.name}</b><p>${a.text}.${left}</p><span class="sr">${got ? 'Получена' : 'Ещё не получена'}</span></div></li>`;
    }).join('');
  };
  const open = () => { sync(); paint(); show('honor'); $('honor').scrollTop = 0; };
  addEventListener('storage', e => {
    if (e.key !== 'alkashfu.honor' || e.newValue === null) return;
    sync();
    if ($('honor').classList.contains('on')) paint();
  });
  return { open, note, fight };
}
