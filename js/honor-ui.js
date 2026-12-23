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
  const note = e => {
    const had = book.by.length, now = Honor.earn(book, e); if (!now.length && had === book.by.length) return;
    store.set('honor', book); const idle = !queue.length; queue.push(...now); if (idle) next();
  };
  // бой в одиночку закончился
  const fight = (won, extra) => {
    const { mode, no, boss, p1 } = G.o, f = G.f[0]; if (!G.solo) return;
    note({ mode, no, boss, won, clock: G.clock, me: { id: p1, hp: f.hp / f.ch.hp, bac: f.bac, drunk: f.stats.drunk, combo: f.stats.combo }, ...extra });
  };
  const open = () => {
    const all = Object.entries(Honor.LIST);
    $('honor-n').textContent = `${book.got.length} из ${all.length}`;
    $('honor-list').innerHTML = all.map(([id, a]) => {
      const got = book.got.includes(id), left = a.of && !got ? ` Уже ${book.by.length} из ${a.of()}.` : '';
      return `<li class="${got ? 'got' : ''}">${cap(a)}<div><b>${a.name}</b><p>${a.text}.${left}</p><span class="sr">${got ? 'Получена' : 'Ещё не получена'}</span></div></li>`;
    }).join('');
    show('honor');
  };
  return { open, note, fight };
}
