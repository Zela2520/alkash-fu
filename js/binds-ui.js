// Экран «Клавиши»: нажми на действие, потом на клавишу.
'use strict';

function bindsUI({ show, changed }) {
  const $ = i => document.getElementById(i), list = $('binds-list'); let wait = null;
  const paint = (note = 'Выбери действие и нажми для него клавишу.') => {
    $('binds-note').textContent = note;
    for (const b of list.children) { const k = b.dataset.k; b.lastChild.textContent = wait === k ? '…' : Binds.label(k); b.classList.toggle('wait', wait === k); }
  };
  const read = () => store.get('binds', null);
  const initial = read();
  let snapshot = JSON.stringify(initial);
  Binds.restore(initial);
  const refresh = () => {
    const saved = read(), next = JSON.stringify(saved);
    if (snapshot === next) return false;
    snapshot = next;
    Binds.restore(saved);
    changed();
    return true;
  };
  const save = note => {
    store.set('binds', Binds.map);
    const next = JSON.stringify(Binds.map);
    if (JSON.stringify(read()) === next) snapshot = next;
    changed(); paint(note);
  };
  const stop = note => { wait = null; paint(note); };
  for (const k in Binds.TEXT) {
    const b = document.createElement('button'), s = document.createElement('span'), key = document.createElement('kbd');
    b.dataset.k = k; s.textContent = Binds.TEXT[k]; b.append(s, key); list.append(b);
    b.onclick = () => { Snd.init(); Snd.play('ui'); wait = k; paint(`${Binds.TEXT[k]}: нажми клавишу. Esc — отмена.`); };
  }
  addEventListener('keydown', e => {
    if (!wait || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return;
    if (e.code === 'Escape') return stop();
    refresh(); // уведомление из соседней вкладки могло ещё не прийти
    const k = wait, before = { ...Binds.map };
    if (!Binds.set(k, e.code)) return paint('Эту клавишу занять нельзя. Подойдут буквы кроме M, цифры и левый Shift.');
    const other = Object.keys(before).find(a => a !== k && before[a] !== Binds.map[a]); wait = null; Snd.play('ok');
    save(other ? `Поменялись местами: ${Binds.TEXT[k].toLowerCase()} и ${Binds.TEXT[other].toLowerCase()}.` : undefined);
  }, true);
  $('binds-reset').onclick = () => { wait = null; Binds.reset(); Snd.play('ok'); save('Вернулись обычные клавиши.'); };
  $('binds-back').onclick = () => { stop(); Snd.play('ok'); show('settings'); };
  addEventListener('storage', e => {
    if (e.key !== 'alkashfu.binds' || document.body.dataset.cur !== 'binds' || !refresh()) return;
    paint(wait ? $('binds-note').textContent : 'Клавиши изменены в другой вкладке.');
  });
  paint();
  return { open() { refresh(); stop(); show('binds'); }, stop };
}
