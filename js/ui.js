// Меню, выбор бойца, пауза, результаты и главный цикл.
'use strict';
{
  const $ = i => document.getElementById(i);
  let mode = 'solo', picks = [], diff = store.get('diff', 1), last = null, helpFrom = 'menu', cur = 'menu';
  const show = id => { cur = id; for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === id); if (id) { const b = $(id).querySelector('button'); b && b.focus({ preventScroll: true }); } else document.activeElement && document.activeElement.blur(); };
  const demo = () => { const a = Math.random() * 4 | 0; G.start({ mode: 'demo', p1: a, p2: (a + 1 + (Math.random() * 3 | 0)) % 4 }); };

  G.demo = demo;
  // --- настройки ---
  G.soft = store.get('soft', matchMedia('(prefers-reduced-motion: reduce)').matches); Snd.muted = store.get('mute', false);
  const labels = () => { for (const i of ['b-mute', 'b-pmute']) $(i).textContent = 'Звук: ' + (Snd.muted ? 'выключен' : 'включён'); for (const i of ['b-soft', 'b-psoft']) $(i).textContent = 'Пьяный экран: ' + (G.soft ? 'мягкий' : 'полный'); };
  const mute = () => { Snd.setMuted(!Snd.muted); store.set('mute', Snd.muted); labels(); };
  const soft = () => { G.soft = !G.soft; store.set('soft', G.soft); labels(); };
  $('b-mute').onclick = $('b-pmute').onclick = mute; $('b-soft').onclick = $('b-psoft').onclick = soft; labels();

  // --- карточки бойцов ---
  $('cards').innerHTML = CHARS.map((c, i) => `<button id="c${i}"><canvas width="380" height="426"></canvas><span><b>${c.name}</b><i>${c.style}</i>${c.perk}</span></button>`).join('');
  const cardCv = [...document.querySelectorAll('#cards canvas')];
  const drawCards = t => cardCv.forEach((cv, i) => {
    const c = cv.getContext('2d'), hot = cv.parentNode.matches(':hover,:focus-visible'), p = Object.assign({}, hot ? POSE.crane : i % 2 ? POSE.drunk : POSE.guard); c.clearRect(0, 0, 380, 426);
    c.fillStyle = 'rgba(29,17,24,.35)'; ell(c, 180, 400, 110, 15); c.fill(); c.save(); c.translate(172, 398); c.scale(1.32, 1.32);
    p.hy += Math.sin(t * 2.4 + i) * 3; p.hFy += Math.sin(t * 2 + i) * 6; p.hBy += Math.cos(t * 2 + i) * 6; drawFighter(c, picks.length === 1 && picks[0] === i ? twin(CHARS[i]) : CHARS[i], p, { t: t + i, bac: hot ? 2 : .8, face: hot ? 'w' : 'n', openF: true, openB: true }); c.restore();
  });
  const openSelect = m => { mode = m; picks = []; $('sel-t').textContent = m === 'duo' ? 'Боец первого игрока' : 'Выбери бойца'; $('diff').style.display = m === 'solo' ? '' : 'none'; document.querySelectorAll('#cards em').forEach(e => e.remove()); show('select'); };
  CHARS.forEach((c, i) => $('c' + i).onclick = () => {
    picks.push(i); const e = document.createElement('em'); e.textContent = picks.length === 1 ? (mode === 'duo' ? 'Игрок 1' : 'Ты') : (mode === 'duo' ? 'Игрок 2' : 'Соперник'); if (picks.length < 2) { $('c' + i).append(e); $('sel-t').textContent = mode === 'duo' ? 'Боец второго игрока' : 'С кем дерёмся?'; return; }
    begin({ mode, p1: picks[0], p2: picks[1], diff });
  });
  const begin = o => { last = o; Snd.init(); show(null); G.start(o); };
  const drawDiff = () => { $('diff').innerHTML = '<span>Соперник:</span>' + DIFF.map((d, i) => `<button id="d${i}" aria-pressed="${i === diff}">${d.name}</button>`).join(''); DIFF.forEach((d, i) => $('d' + i).onclick = () => { diff = i; store.set('diff', i); drawDiff(); $('d' + i).focus(); }); };
  drawDiff();

  // --- справка ---
  const T = (h, rows) => `<div><h3>${h}</h3>${rows.map(([a, b]) => `<p><span>${a}</span><span>${b}</span></p>`).join('')}</div>`, k = s => s.split(' ').map(x => `<kbd>${x}</kbd>`).join(' ');
  $('keys').innerHTML = T('Один игрок и игрок 1', [['Влево, вправо', k('A D')], ['Прыжок', k('W')], ['Присесть', k('S')], ['Лёгкий удар', k('J')], ['Сильный удар', k('K')], ['Уворот', k('L')], ['Блок, держать', k('Shift')], ['Поднять, а с предметом в руке — бросить', k('I')], ['Выпить, из пустой сделать розочку', k('U')], ['Пауза', k('Esc')]])
    + T('Игрок 2', [['Движение', k('← →')], ['Прыжок, присесть', k('↑ ↓')], ['Лёгкий удар', k('[') + ' или ' + k('Num1')], ['Сильный удар', k(']') + ' или ' + k('Num2')], ['Уворот', k('\\') + ' или ' + k('Num3')], ['Блок', 'правый ' + k('Shift') + ' или ' + k('Num0')], ['Поднять, бросить', k("'") + ' или ' + k('Num4')], ['Выпить', k('Enter') + ' или ' + k('Num5')]])
    + T('Удары зависят от положения', [['Стоя: серия из трёх', k('J J J')], ['На ходу: прямой ногой', k('D') + ' + ' + k('J')], ['Сидя: подсечка', k('S') + ' + ' + k('J')], ['В прыжке: удар ногой', k('W') + ' ' + k('J')], ['Стоя: вертушка', k('K')], ['На ходу: двойная ладонь', k('D') + ' + ' + k('K')], ['Апперкот с подскоком', k('W') + ' + ' + k('K')], ['В прыжке: пике ногой', k('W') + ' ' + k('K')], ['Сидя и от 0,8‰: перегар', k('S') + ' + ' + k('K')], ['Блок в последний миг', 'перехват']])
    + T('Что в бутылках', [['Пиво', '+0,45‰, выносливость'], ['Портвейн', '+0,8‰, скорость'], ['Водка', '+1,1‰, урон'], ['Самогон', '+1,6‰, крепкая шкура'], ['Рассол', '−2,2‰, трезвит'], ['От 1‰', 'задержка рук, икота'], ['От 1,6‰', 'пьяный мастер: сам уворачивается'], ['От 3‰', 'путает лево и право'], ['От 4‰', 'приходит белочка'], ['От 5‰', 'падает спать']]);

  // --- переходы ---
  const go = f => () => { Snd.init(); Snd.play('ok'); f(); };
  $('b-solo').onclick = go(() => openSelect('solo')); $('b-duo').onclick = go(() => openSelect('duo'));
  $('b-keys').onclick = go(() => { helpFrom = 'menu'; show('help'); }); $('b-pkeys').onclick = go(() => { helpFrom = 'pause'; show('help'); });
  $('b-hback').onclick = go(() => show(helpFrom)); $('b-back').onclick = go(() => show('menu'));
  const resume = () => { Keys.clear(); G.paused = false; show(null); }, pause = () => { if (G.o.mode === 'demo' || G.phase === 'over' || cur) return; G.paused = true; show('pause'); };
  $('b-res').onclick = go(resume); $('b-quit').onclick = $('b-menu').onclick = go(() => { demo(); show('menu'); });
  $('b-again').onclick = go(() => begin(last)); $('b-pick').onclick = go(() => { demo(); openSelect(mode); });
  G.onEnd = w => {
    const [a, b] = G.f; $('o-t').textContent = G.o.mode === 'solo' ? (w === a ? 'Двор твой!' : 'Проспись и приходи') : `${w.ch.name} ${w.ch.id === 'zina' ? 'победила' : 'победил'}`;
    const r = (n, f) => `<span>${n}</span><b>${f(a)}</b><b>${f(b)}</b>`;
    $('sum').innerHTML = r('', f => f.ch.name) + r('Раунды', f => f.wins) + r('Выпито бутылок', f => f.stats.drunk) + r('Попаданий', f => f.stats.hits) + r('Нанесено урона', f => Math.round(f.stats.dmg)) + r('Лучшая серия', f => f.stats.combo) + r('Разбито посуды', f => f.stats.broke); show('over');
  };

  // --- клавиатура ---
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (cur) {
      if (e.code === 'Escape') { if (cur === 'pause') resume(); else if (cur === 'help') show(helpFrom); else if (cur === 'select') show('menu'); return; }
      const dir = { ArrowDown: 1, ArrowRight: 1, KeyS: 1, KeyD: 1, ArrowUp: -1, ArrowLeft: -1, KeyW: -1, KeyA: -1 }[e.code];
      if (dir) { const b = [...$(cur).querySelectorAll('button')].filter(x => x.offsetParent), i = b.indexOf(document.activeElement); b[(i + dir + b.length) % b.length].focus(); Snd.play('ui'); e.preventDefault(); }
      return;
    }
    if (e.code === 'Escape') { pause(); return; }
    if (e.code === 'KeyM' && !e.repeat) mute();
    Keys.add(e.code); if (e.code !== 'Tab' && !/^F\d/.test(e.code)) e.preventDefault();
  });
  addEventListener('keyup', e => Keys.delete(e.code));
  addEventListener('blur', () => { Keys.clear(); pause(); });
  document.addEventListener('visibilitychange', () => document.hidden && pause());

  // --- цикл ---
  G.init($('out'), $('hud')); demo();
  document.fonts && Promise.all(['20px "Russo One"', '600 18px Rubik'].map(f => document.fonts.load(f, 'Жж'))).then(() => { Stage.near = layer(1250, (c, h) => Stage.paintNear(c, h)); }).catch(() => { });
  let prev = 0, acc = 0; const DT = 1 / 60;
  const loop = now => {
    requestAnimationFrame(loop); const dt = Math.min(.05, (now - prev) / 1000 || 0); prev = now;
    if (!G.paused && G.phase !== 'over') { acc += dt; while (acc >= DT) { G.step(DT); acc -= DT; } }
    if (cur !== 'help' || helpFrom !== 'menu') G.render(G.paused ? 0 : dt);
    if (cur === 'select') drawCards(now / 1000);
  };
  requestAnimationFrame(loop);
}
