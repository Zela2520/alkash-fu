// Экран «Ночи на районе»: закуска на выбор, продолжение и итог.
'use strict';

function nightUI({ show, begin, demo, face, select }) {
  const $ = i => document.getElementById(i), save = () => store.set('night', run);
  const plural = n => n % 10 === 1 && n % 100 !== 11 ? 'победа' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'победы' : 'побед';
  let run = Night.restore(store.get('night', null));
  const fight = () => begin(Night.fight(run)), start = me => { run = Night.fresh(me); save(); fight(); };
  const button = (text, act, note) => { const b = document.createElement('button'); b.textContent = text; if (note) { const s = document.createElement('small'); s.textContent = note; b.append(s); } b.onclick = () => { Snd.init(); Snd.play('ok'); act(); }; return b; };
  const paint = (title, text, buttons, over) => {
    const best = store.get('nightBest', 0);
    $('night-strap').textContent = 'Ночь на районе' + (best ? ` · Рекорд: ${best}` : '');
    $('night-t').textContent = title; $('night-p').textContent = text;
    $('night-me').src = face(run.me); $('night-hp').hidden = over; $('night-hp').firstChild.style.width = run.hp * 100 + '%'; $('night-hp').lastChild.textContent = `Здоровье ${Math.round(run.hp * 100)}%`;
    const eaten = {}; for (const id of run.snacks) eaten[id] = (eaten[id] || 0) + 1;
    $('night-bag').textContent = Object.entries(eaten).map(([id, n]) => Night.SNACKS[id].name + (n > 1 ? ' ×' + n : '')).join(', ');
    $('night-nav').replaceChildren(...buttons); show('night');
  };
  const again = () => select('night'), menu = () => button('В меню', () => show('menu'));
  const open = () => {
    if (!run) return again();
    const next = 'Дальше: ' + who(Night.foe(run)).name;
    if (run.offer) return paint(`${run.wins} ${plural(run.wins)}. Чем закусишь?`, next, [...run.offer.map(id => button(Night.SNACKS[id].name, () => { Night.take(run, id); save(); fight(); }, Night.SNACKS[id].text)), menu()]);
    paint('Бой ' + (run.wins + 1), next, [button('В бой', fight), button('Начать заново', again), menu()]);
  };
  const ended = (won, a) => {
    if (won) { Night.won(run, a.hp / a.ch.hp); save(); demo(); return open(); }
    const best = store.get('nightBest', 0), record = run.wins > best; if (record) store.set('nightBest', run.wins);
    demo(); paint(record ? 'Новый рекорд!' : 'Рассвело', `${CHARS[run.me].name}: ${run.wins} ${plural(run.wins)} за ночь.`, [button('Ещё раз', again), menu()], true);
    if (record) Snd.play('cheer'); run = null; save();
  };
  return { open, start, ended };
}
