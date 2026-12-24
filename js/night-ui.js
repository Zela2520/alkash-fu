// Экран «Ночи на районе»: закуска на выбор, продолжение и итог.
'use strict';

function nightUI({ advice, show, begin, demo, face, select, onResult }) {
  const $ = i => document.getElementById(i);
  const plural = n => n % 10 === 1 && n % 100 !== 11 ? 'победа' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'победы' : 'побед';
  const read = () => Night.restore(store.get('night', null));
  let run = read(), snapshot = JSON.stringify(run);
  const save = () => {
    store.set('night', run);
    // При запрете записи в браузере забег всё равно продолжается в памяти.
    const next = JSON.stringify(run);
    if (JSON.stringify(read()) === next) snapshot = next;
  };
  const sync = () => {
    const saved = read(), next = JSON.stringify(saved);
    if (next === snapshot) return false;
    run = saved; snapshot = next;
    return true;
  };
  const changed = () => {
    open();
    $('night-p').textContent = 'Ночь изменилась в другой вкладке.\n' + $('night-p').textContent;
  };
  const guard = act => (...args) => sync() ? changed() : act(...args);
  const tare = () => { begin(Night.tare(run)); Tare.begin(); };
  Tare.onDone = ([mine, foe]) => {
    if (sync()) { demo(); return changed(); }
    const before = run.hp; Night.sold(run, mine, foe); save(); demo(); const up = Math.round((run.hp - before) * 100);
    paint(mine > foe ? 'Приёмщица довольна!' : mine === foe ? 'Поровну' : 'Бот оказался шустрее', `Поймано: ${mine}, у бота: ${foe}. ${up ? `Здоровье +${up}%.` : 'Здоровье то же.'}${mine > foe ? '\nПобедителю налили водки: с ней и начнёшь бой.' : ''}`, [button('Дальше', open), menu()]);
  };
  let outcome;
  const fight = () => {
    outcome = null;
    begin({ ...Night.fight(run), onDecided: decide });
  };
  const enter = guard(fresh => { if (run?.wins) remember(); run = fresh; save(); fight(); });
  const start = me => enter(Night.fresh(me));
  const date = day => day.split('-').reverse().slice(0, 2).join('.'), dayBest = day => { const b = store.get('nightDay', null); return b?.day === day && Number.isInteger(b.wins) ? b.wins : null; };
  const remember = () => {
    const { day, wins } = run;
    if (day && day !== Night.today()) return false;
    const best = day ? dayBest(day) : store.get('nightBest', 0);
    // Отличаем рекорд этой попытки от повтора прежнего результата после перезагрузки.
    if (wins > (best ?? 0)) run.record = wins;
    if (best === null || wins > best) {
      if (day) store.set('nightDay', { day, wins });
      else store.set('nightBest', wins);
    }
    return wins > 0 && wins >= (best ?? 0) && run.record === wins;
  };
  const button = (text, act, note) => { const b = document.createElement('button'); b.textContent = text; if (note) { const s = document.createElement('small'); s.textContent = note; b.append(s); } b.onclick = () => { Snd.init(); Snd.play('ok'); act(); }; return b; };
  const paint = (title, text, buttons, over, view = run) => {
    const best = store.get('nightBest', 0);
    $('night-strap').textContent = view.day ? 'Смена дня · ' + date(view.day) : 'Ночь на районе' + (best ? ` · Рекорд: ${best}` : '');
    $('night-t').textContent = title; $('night-p').textContent = text;
    $('night-me').src = face(view.me); $('night-hp').hidden = over; $('night-hp').firstChild.style.width = view.hp * 100 + '%'; $('night-hp').lastChild.textContent = `Здоровье ${Math.round(view.hp * 100)}%`;
    const eaten = {}; for (const id of view.snacks) eaten[id] = (eaten[id] || 0) + 1;
    $('night-bag').textContent = Object.entries(eaten).map(([id, n]) => Night.SNACKS[id].name + (n > 1 ? ' ×' + n : '')).join(', ');
    $('night-nav').replaceChildren(...buttons); show('night');
  };
  const startDaily = day => () => {
    if (day === Night.today()) return enter(Night.daily(day));
    if (sync()) return changed();
    hub('Смена обновилась.\n');
  };
  const hub = (notice = '') => {
    const day = Night.today(), daily = Night.daily(day), best = dayBest(day), record = store.get('nightBest', 0);
    const info = run ? 'Новая попытка заменит текущую, когда начнётся первый бой.' : 'Бои подряд до первого поражения. После победы — закуска на выбор.';
    paint('Кто выйдет в ночь?', notice + info, [
      button('Выбрать бойца', () => select('night'), record ? `Рекорд: ${record}` : 'Соперники случайные'),
      button('Смена дня: ' + CHARS[daily.me].name, startDaily(day), 'Сегодня у всех один боец и одни соперники' + (best === null ? '' : `. Твой лучший результат: ${best}`)),
      run ? button('Вернуться к бою ' + (run.wins + 1), open) : menu()], true, { ...daily, day: null });
  };
  const copy = text => button('Скопировать результат', async () => {
    const b = document.activeElement; try { await navigator.clipboard.writeText(text); b.textContent = 'Скопировано'; } catch { $('night-p').textContent = text; }
  });
  const menu = () => button('В меню', () => show('menu'));
  const open = () => {
    sync();
    if (!run) return hub();
    const e = Night.EVENTS[Night.event(run)], next = `Дальше — ${habit(who(Night.foe(run)))}${e ? `\n${e.name}: ${e.text}.` : Night.boss(run) ? '\nЗа победу — полное здоровье.' : ''}`;
    if (run.offer) return paint(`${run.wins} ${plural(run.wins)}. Чем закусишь?`, next, [...run.offer.map(id => button(Night.SNACKS[id].name, guard(() => { Night.take(run, id); save(); if (Night.due(run)) open(); else fight(); }), Night.SNACKS[id].text)), menu()]);
    if (Night.due(run)) return paint('Сдача тары', 'Двадцать секунд с балконов летит пустая посуда. Поймал бутылку — здоровье +3%. Поймал больше бота — начнёшь бой с водкой. Кого сбили с ног, тот одну роняет.', [button('Ловить', guard(tare)), button('Пропустить', guard(() => { Night.sold(run, 0, 0); save(); fight(); })), menu()]);
    paint('Бой ' + (run.wins + 1), next, [button('В бой', guard(fight)), button('Начать заново', guard(hub)), menu()]);
  };
  // Итог уже известен при нокауте. До конца повтора игрок может закрыть вкладку.
  const decide = (won, a) => {
    if (sync()) { outcome = { stale: true }; return; }
    if (won) Night.won(run, a.hp / a.ch.hp);
    outcome = { finished: run, record: remember() };
    if (!won) run = null;
    save();
    onResult?.(won);
  };
  const ended = (won, a) => {
    if (!outcome) decide(won, a); // в кеше ещё может быть прежний game.js
    if (outcome.stale || sync()) { demo(); return changed(); }
    if (won) { demo(); return open(); }
    const { finished, record } = outcome, { day, wins, me } = finished;
    const result = `${CHARS[me].name}: ${wins} ${plural(wins)} за ночь.`, tip = advice(a);
    demo(); paint(record ? day ? 'Лучший результат дня!' : 'Новый рекорд!' : 'Рассвело', result + (tip && '\n' + tip), [button('Ещё раз', day ? startDaily(day) : () => select('night')),
      ...(day ? [copy(`Алкаш-фу, смена дня ${date(day)}. ${result} ${location.origin + location.pathname}`)] : []), menu()], true, finished);
    if (record) Snd.play('cheer');
  };
  return { open, start, ended };
}
