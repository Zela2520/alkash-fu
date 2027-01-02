// Меню, выбор бойца, пауза, результаты и главный цикл.
'use strict';
{
  const $ = i => document.getElementById(i);
  store.onTemporary = active => {
    for (const note of document.querySelectorAll('.save-note')) {
      note.hidden = !active;
      note.textContent = active ? 'Браузер не сохранил часть изменений. Они действуют до перезагрузки страницы.' : '';
    }
  };
  // новичок: ещё ни одного законченного боя с ботом, турнира и «Ночи»
  const fresh = () => !['streak', 'cup', 'night', 'nightBest', 'titles'].some(k => store.get(k, null));
  let mode = 'solo', picks = [], diff = store.get('diff', fresh() ? 0 : store.get('streak', null)?.level ?? 1), last = null, helpFrom = 'menu', cur = 'menu', left = {};
  if (!Number.isInteger(diff) || diff < 0 || diff >= CUP_LEVELS.length) diff = 1;
  const afterFight = (from, id) => !from && !!id && !['pause', 'help', 'league-hold', 'spectate'].includes(id);
  const show = id => { const from = cur; if (afterFight(from, id)) Stray.hold(); if (from && $(from).contains(document.activeElement)) left[from] = document.activeElement; cur = id; document.body.dataset.cur = id || 'fight'; if (id === 'menu') { greet(); atMenu(); } $('net-hud').hidden = (!!id && id !== 'spectate') || mode !== 'online'; Touch.reset(); if (!id) Pads.settle(); for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === id); paintCoach(); if (id) { const back = id === 'menu' || from === 'help' ? left[id] : null, b = back?.offsetParent && !back.disabled ? back : id === 'league-hold' ? $('lg-hold-title') : $(id).querySelector('button:not(:disabled):not([hidden])'); b && b.focus({ preventScroll: true }); } else document.activeElement && document.activeElement.blur(); };
  // --- приглашение посреди боя ---
  let invited = '';
  const ownLink = hash => PeerRoom.code(hash) === (online.code || null) || (PeerRoom.code(hash, 'cup') === (league.code || null) && !(league.watching && hash.startsWith('#cup=')));
  addEventListener('hashchange', () => { invited = (online.active || league.active || !INVITE_SCREENS.includes(cur)) && !ownLink(location.hash) ? location.hash : ''; });
  function atMenu() {
    if (!invited) return;
    const hash = invited; invited = '';
    setTimeout(() => { history.replaceState(null, '', hash); online.joinLink(); league.joinLink(); night.joinLink(); });
  }
  // ---
  const demo = () => { const n = CHARS.length, a = Math.random() * n | 0; G.start({ mode: 'demo', p1: a, p2: (a + 1 + (Math.random() * (n - 1) | 0)) % n }); };

  G.demo = demo;
  // экран называется своим заголовком: программы чтения объявляют его при переходе
  for (const s of document.querySelectorAll('.screen')) { const h = s.querySelector('h1,h2'); if (h) { h.id ||= s.id + '-h'; s.setAttribute('aria-labelledby', h.id); } }
  const learned = store.get('basics', null);
  Basics.restore(learned, !fresh() && !learned, store.get('told', null)); G.basics = Basics;
  addEventListener('storage', e => {
    if (e.newValue !== null && (e.key === 'alkashfu.basics' || e.key === 'alkashfu.told')) Basics.sync(store);
  });
  function greet() { const f = fresh(), first = f ? $('b-solo') : $('b-online'), nav = first.parentNode; document.body.classList.toggle('fresh', f); if (nav.firstElementChild !== first) { nav.prepend(first); if (!f) $('b-league').after($('b-solo')); }
    // начатый обход двора: следующий соперник прямо из меню
    const ids = CHARS.map(c => c.id), { me, foe } = store.get('walk', null) || {}, step = Walk.state(store.get('beaten', null), me, ids, foe), b = $('b-next'); b.hidden = !step; if (!step) return;
    const p2 = ids.indexOf(step.next);
    $('next-t').textContent = `Дальше — ${CHARS[p2].name}`; $('next-n').textContent = `Ты — ${CHARS[ids.indexOf(me)].name} · побито ${step.done} из ${step.of}`;
    b.onclick = () => go(() => begin({ mode: 'solo', p1: ids.indexOf(me), p2, diff, level: Walk.climb(diff, step.done, step.of), place: pick(Stage.PLACES) }))();
  }
  greet();
  // --- настройки ---
  G.soft = store.get('soft', matchMedia('(prefers-reduced-motion: reduce)').matches); Snd.level = Snd.restore(store.get('sound', null), store.get('mute', false));
  const labels = () => { for (const i of ['b-mute', 'b-pmute']) $(i).textContent = 'Звук: ' + Snd.LEVELS[Snd.level]; for (const i of ['b-soft', 'b-psoft']) $(i).textContent = 'Пьяный экран: ' + (G.soft ? 'мягкий' : 'полный'); };
  Rumble.on = store.get('rumble', !matchMedia('(prefers-reduced-motion: reduce)').matches);
  const shiver = () => { $('b-rumble').hidden = !Rumble.able(); $('b-rumble').textContent = 'Вибрация: ' + (Rumble.on ? 'включена' : 'выключена'); };
  $('b-rumble').onclick = () => { Rumble.on = !Rumble.on; store.set('rumble', Rumble.on); shiver(); if (Rumble.on) Rumble.send(0, 'heavy'); };
  const yard = () => { $('b-season').textContent = 'Двор: ' + Season.NAMES[Season.valid(store.get('season', 'auto'))]; $('tagline').textContent = `Двор, ${Season.NAMES[Stage.season]}, получка.`; };
  $('b-season').onclick = () => { store.set('season', Season.next(store.get('season', 'auto'))); G.dress(); yard(); };
  const mute = () => { Snd.setLevel(Snd.nextLevel()); store.set('sound', Snd.level); labels(); };
  const soft = () => { G.soft = !G.soft; store.set('soft', G.soft); labels(); };
  $('b-mute').onclick = $('b-pmute').onclick = mute; $('b-soft').onclick = $('b-psoft').onclick = soft; labels();

  // --- карточки бойцов ---
  $('cards').innerHTML = '<p id="risk" role="status" hidden></p>' + CHARS.map((c, i) => `<button id="c${i}"><canvas width="380" height="270"></canvas><span><b>${c.name}</b><i>${c.style}</i>${c.perk.replace(/ \([A-Z]\)/, '<u class="desk" data-key="$&">$&</u>')}</span></button>`).join('');
  const cardCv = [...document.querySelectorAll('#cards canvas')];
  const cardColors = ['#d77338','#3874ae','#60854f','#d85384','#755cb5','#a73c43','#e9af28','#298c91'];
  cardCv.forEach((cv,i) => cv.style.setProperty('--card', cardColors[i]));
  // свой боец в надетой одежде, соперники в обычной, двойник всегда в другой
  const second = i => { const on = !['online', 'duo'].includes(mode) && honor.wears(i); return picks.length ? picks[0] === i && !on : on; };
  const drawCards = t => cardCv.forEach((cv, i) => {
    const c = cv.getContext('2d'), hot = cv.parentNode.matches(':hover,:focus-visible'), p = Object.assign({}, hot ? POSE.crane : i % 2 ? POSE.drunk : POSE.guard); c.clearRect(0, 0, 380, 270);
    c.fillStyle = 'rgba(29,17,24,.35)'; ell(c, 190, 256, 80, 9); c.fill(); c.save(); c.translate(182, 256); c.scale(.8, .8);
    p.hy += Math.sin(t * 2.4 + i) * 3; p.hFy += Math.sin(t * 2 + i) * 6; p.hBy += Math.cos(t * 2 + i) * 6; drawFighter(c, redress(CHARS[i], second(i)), p, { t: t + i, bac: hot ? 2 : .8, face: hot ? 'w' : 'n', openF: true, openB: true }); c.restore();
  });
  const tag = (i, text, cls = '') => { const e = document.createElement('em'); e.textContent = text; e.className = cls; $('c' + i).append(e); };
  const hintPick = () => { document.querySelectorAll('#cards .tip').forEach(e => e.remove()); if (['solo','online'].includes(mode) && fresh()) tag(Basics.advise(CHARS.map(c => c.id), picks), picks.length ? 'Полегче' : 'Для начала', 'tip'); };
  // новый турнир заменит начатый: говорим об этом, если есть что терять
  const risk = () => mode === 'cup' && cup?.stage && !cup.out && cup.champ === null ? `Начатый турнир сотрётся (${STAGE[cup.stage].toLowerCase()})` : '';
  const remark = text => { $('risk').textContent = text; $('risk').hidden = !text; };
  // кого этот боец уже победил на пути ко второй одежде
  const score = me => {
    const foes = honor.foes(me), rest = foes.length && honor.rest(me); if (!rest) return;
    foes.forEach(i => $('c' + i).querySelector('em') || tag(i, CHARS[i].fem ? 'Побита' : 'Побит', 'beat'));
    remark(`Для второй одежды победи ещё ${rest}`);
  };
  const openSelect = m => { mode = m; Pads.regroup(); picks = []; $('sel-t').textContent = m === 'duo' ? 'Боец первого игрока' : m === 'cup' ? 'Кто пойдёт за титулом?' : m === 'night' ? 'Кто выйдет в ночь?' : 'Выбери бойца'; remark(risk()); $('diff').style.display = ['duo', 'online', 'night'].includes(m) ? 'none' : ''; document.querySelectorAll('#cards em').forEach(e => e.remove()); hintPick(); show('select'); $('select').scrollTop = $('cards').scrollTop = 0; };
  CHARS.forEach((c, i) => $('c' + i).onclick = () => {
    if (mode === 'online') { online.pick(i); return; }
    if (mode === 'cup') { newCup(i); return; }
    if (mode === 'night') { night.start(i); return; }
    picks.push(i); if (picks.length < 2) { tag(i, mode === 'duo' ? 'Игрок 1' : 'Ты'); hintPick(); $('sel-t').textContent = mode === 'duo' ? 'Боец второго игрока' : 'С кем дерёмся?'; if (mode === 'solo') score(i); return; }
    begin({ mode, p1: picks[0], p2: picks[1], diff, place: pick(Stage.PLACES) });
  });
  const begin = o => {
    if (o.warm) o.diff = diff;
    mode = o.mode; last = o; Pads.newFight(); Keys.clear(); Snd.init(); show(null);
    const alone = ['solo', 'cup', 'night', 'tare'].includes(mode) && !o.warm;
    G.start(alone ? { ...o, wear: honor.wears(o.p1), onDecided: mode === 'solo' ? soloScore(G, honor) : o.onDecided } : o);
  };
  const drawDiff = () => { $('diff').innerHTML = '<span>Сложность:</span>' + DIFF.map((d, i) => `<button id="d${i}" aria-pressed="${i === diff}">${d.name}</button>`).join(''); DIFF.forEach((d, i) => $('d' + i).onclick = () => { setDiff(i); $('d' + i).focus(); }); };
  const setDiff = i => { diff = i; store.set('diff', i); drawDiff(); };
  drawDiff();

  // --- справка ---
  const T = (h, rows, open) => `<details${open ? ' open' : ''}><summary><h3>${h}</h3></summary>${rows.map(([a, b]) => `<p><span>${a}</span><span>${b}</span></p>`).join('')}</details>`, k = s => s.split(' ').map(x => `<kbd>${x}</kbd>`).join(' '), n = s => k(Binds.names(s));
  const deskKeys = () => T('Один игрок и игрок 1', [['Влево, вправо', n('A D')], ['Прыжок', n('W')], ['Присесть', n('S')], ['Лёгкий удар', n('J')], ['Сильный удар', n('K')], ['Уворот', n('L')], ['Блок, держать', n('Shift')], ['Поднять, а с предметом в руке — бросить', n('I')], ['Выпить, из пустой сделать розочку', n('U')], ['Пауза', n('Esc')]], true)
    + T('Удары зависят от положения', [['Стоя: серия из трёх', n('J J J')], ['На ходу: прямой ногой', n('D') + ' + ' + n('J')], ['Сидя: подсечка', n('S') + ' + ' + n('J')], ['Серия из трёх', 'проходит над сидящим'], ['В прыжке: удар ногой', n('W') + ' ' + n('J')], ['Стоя: вертушка', n('K')], ['На ходу: двойная ладонь', n('D') + ' + ' + n('K')], ['Апперкот с подскоком', n('W') + ' + ' + n('K')], ['В прыжке: пике ногой', n('W') + ' ' + n('K')], ['Сидя и от 0,8‰: перегар', n('S') + ' + ' + n('K')], ['Блок точно под удар', 'урона нет совсем'], ['Блок чуть раньше', 'урона почти нет']], true)
    + T('Игрок 2', [['Движение', k('← →')], ['Прыжок, присесть', k('↑ ↓')], ['Лёгкий удар', k('[') + ' или ' + k('Num1')], ['Сильный удар', k(']') + ' или ' + k('Num2')], ['Уворот', k('\\') + ' или ' + k('Num3')], ['Блок', 'правый ' + k('Shift') + ' или ' + k('Num0')], ['Поднять, бросить', k("'") + ' или ' + k('Num4')], ['Выпить', k('Enter') + ' или ' + k('Num5')]])
    + T('Приколы новых бойцов', [['Лёха Семечка', 'держи ' + n('S') + ' — лечится'], ['Дед Захар', n('I') + ' — кинуть клюку, вернётся сама'], ['Вован Электрик', n('K') + ' без оружия — удар током'], ['Кузьмич Рыбак', n('I') + ' без предмета — спиннинг']])
    + T('Пердоранец', [['Надеть, когда лежит рядом', n('I')], ['Лететь, пока есть пар', 'держи ' + n('W')], ['Плюнуть рвотой вниз', n('J') + ' в полёте'], ['Залп посильнее', n('K') + ' в полёте'], ['Приземлиться', 'отпусти ' + n('W')], ['Игрок 2', n('↑') + ' и ' + n('[ ]')], ['Защита от рвоты', 'блок или уворот'], ['Сбить летуна', 'прыжок с ударом, ' + n('W') + ' + ' + n('K') + ', бросок']])
    + T('Геймпад', [['Ходить, присесть', 'стик или крестовина'], ['Прыжок', k('A')], ['Лёгкий и сильный удар', k('X Y')], ['Уворот', k('B')], ['Блок, держать', k('RT') + ' или ' + k('LT')], ['Поднять или бросить', k('LB')], ['Выпить', k('RB')], ['Пауза', k('Menu')], ['Вдвоём с одним геймпадом', 'он у игрока 2']])
    + helpRest();
  const helpRest = () => T('Моча вместо бухла', [['Пьёшь редко', 'риска нет'], ['Пьёшь подряд', 'риск растёт до 60%'], ['Подождать 13 секунд', 'минус одна бутылка'], ['Где смотреть риск', 'жёлтая полоска под здоровьем'], ['Отравился', '5 секунд: медленнее, −8 здоровья'], ['Противоядие', 'рассол, он всегда честный']])
    + T('Свой предмет у каждого места', [['Двор: ветка', 'длинная, но хрупкая'], ['Рынок: мороженая щука', 'любым ударом выбивает вещь из рук'], ['Платформа: забытый зонт', 'в блоке раскрывается, силы тратятся вдвое медленнее']])
    + T('Что в бутылках', [['Пиво', '+0,45‰, выносливость'], ['Портвейн', '+0,8‰, скорость'], ['Водка', '+1,1‰, урон'], ['Самогон', '+1,6‰, крепкая шкура'], ['Рассол', '−2,2‰, трезвит'], ['От 1‰', 'задержка рук, икота'], ['От 1,6‰', 'пьяный мастер: сам уворачивается'], ['От 3‰', 'путает лево и право'], ['От 4‰', 'приходит белочка'], ['От 5‰', 'падает спать']]);

  // на телефоне те же правила, но короче и с экранными кнопками вместо клавиш
  const b = s => [...s].map(x => `<kbd>${Touch.icon(x)}${Touch.NAMES[x]}</kbd>`).join(' '), st = s => `<kbd>стик ${s}</kbd>`;
  const padKeys = () => T('Кнопки на экране', [['Стик — круг слева, ходить', st('← →')], ['Прыгнуть, присесть', st('↑') + ' ' + st('↓')], ['Лёгкий удар, серия из трёх', b('L')], ['Сильный удар', b('H')], ['Уворот, со стиком — сквозь соперника', b('D')], ['Блок, держать', b('B')], ['Поднять или бросить', b('E')], ['Выпить, из пустой сделать розочку', b('Q')]], true)
    + T('Стик и удар вместе', [['Прямой ногой', st('→') + ' ' + b('L')], ['Двойная ладонь', st('→') + ' ' + b('H')], ['Подсечка', st('↓') + ' ' + b('L')], ['Серия из трёх', 'проходит над сидящим'], ['Перегар, от 0,8‰', st('↓') + ' ' + b('H')], ['Апперкот', st('↑') + ' ' + b('H')], ['Удар ногой в прыжке', st('↑') + ' ' + b('L')], ['Блок точно под удар', 'урона нет совсем']], true)
    + T('Приколы бойцов', [['Лёха Семечка', 'держи ' + st('↓') + ' — лечится'], ['Дед Захар', b('E') + ' — кинуть клюку'], ['Вован Электрик', b('H') + ' — удар током'], ['Кузьмич Рыбак', b('E') + ' — спиннинг']])
    + T('Пердоранец', [['Надеть, когда лежит рядом', b('E')], ['Лететь, пока есть пар', 'держи ' + st('↑')], ['Блевать вниз', b('LH')], ['Защита от рвоты', b('BD')]])
    + helpRest();
  const fillKeys = () => { $('keys').innerHTML = Touch.on ? padKeys() : deskKeys(); $('b-info').title = Touch.on ? 'Кнопки управления' : 'Клавиши управления'; paintCoach(); $('b-info').setAttribute('aria-label', $('b-info').title); };
  const rebound = () => { G.keys = Object.fromEntries(Object.keys(Binds.BASE).map(a => [a, Binds.label(a)])); document.querySelectorAll('[data-key]').forEach(u => { u.textContent = Binds.names(u.dataset.key); }); fillKeys(); };
  const binds = bindsUI({ show: s => show(s), changed: rebound }); rebound();
  $('b-binds').onclick = () => { Snd.init(); Snd.play('ok'); binds.open(); };
  Touch.init($('pad'), () => { fillKeys(); if (G.c) G.resize(); });

  // --- переходы ---
  const go = f => () => { Snd.init(); Snd.play('ok'); f(); };
  $('b-online').onclick = go(() => online.home());
  $('b-settings').onclick = go(() => { shiver(); show('settings'); });
  $('settings-back').onclick = go(() => show('menu'));
  $('b-solo').onclick = go(() => store.get('trained', false) ? openSelect('solo') : show('first')); $('b-cup').onclick = go(() => cupGo()); $('b-duo').onclick = go(() => { evening = [0, 0]; openSelect('duo'); });
  $('b-keys').onclick = go(() => { helpFrom = 'menu'; show('help'); }); $('b-pkeys').onclick = go(() => { helpFrom = 'pause'; show('help'); }); $('lg-keys').onclick = go(() => { $('lg-keys').focus(); helpFrom = 'league-hold'; show('help'); $('help').scrollTop = 0; });
  $('b-hback').onclick = go(() => closeHelp());
  // Свой боец уже выбран: сначала снимаем его, второе нажатие ведёт в меню.
  const back = () => {
    if (mode === 'online' && online.active) return online.back();
    if (!picks.length) return mode === 'cup' && cup ? cupGo() : show('menu');
    const [mine] = picks, top = $('cards').scrollTop;
    openSelect(mode); $('cards').scrollTop = top; $('c' + mine).focus({ preventScroll: true });
  };
  $('b-back').onclick = go(back);
  const resume = () => { if (online.active) return online.pause(false); Keys.clear(); G.paused = false; show(null); }, pause = () => { if (G.o.mode === 'demo' || G.phase === 'over' || cur) return; if (league.active) return league.pause(); if (online.active) return online.pause(true); G.paused = true; const note = stays(), b = $('b-quit'); b.querySelector('small')?.remove(); if (note) { const s = document.createElement('small'); s.textContent = note; b.append(s); } show('pause'); };
  // Что станет с турниром или «Ночью», если выйти с паузы. Без сохранения в браузере не обещаем.
  const stays = () => {
    const { mode, goal } = G.o, what = { cup: 'Турнир сохранится', night: 'Ночь сохранится', tare: 'Ночь сохранится' }[mode];
    if (!what || store.temporary.size || G.winner?.wins >= (goal || 2)) return '';
    return `${what}, ${mode === 'tare' ? 'сдача тары' : 'этот бой'} начнётся заново`;
  };
  $('b-res').onclick = go(resume); $('b-quit').onclick = $('b-menu').onclick = go(() => { if (online.warm) return online.cool(); if (online.active) return online.leave(); Training.stop(); demo(); show('menu'); });
  const cupGo = () => {
    if (savedCup.changed()) cup = savedCup.load();
    if (cup) openCup(); else openSelect('cup');
  };
  const newerCup = () => {
    cupGo();
    if (cup) $('cup-tip').textContent = 'Турнир изменился в другой вкладке. ' + $('cup-tip').textContent;
  };
  $('b-again').onclick = go(() => online.active ? online.again() : onward ? onward() : begin(last)); $('b-pick').onclick = go(() => { if (online.active || online.warm) return online.repick(); demo(); openSelect(mode); });
  // «?» — та же справка: из меню или прямо из боя, тогда бой ждёт
  const closeHelp = () => helpFrom ? show(helpFrom) : resume();
  $('b-info').onclick = go(() => { if (league.active) return league.pause(); if (cur) helpFrom = cur; else { helpFrom = null; if (online.active) online.pause(true); else G.paused = true; } show('help'); $('help').scrollTop = 0; });
  $('b-stop').onclick = go(pause);
  for (const i of ['b-stop', 'b-info']) $(i).addEventListener('pointerup', e => { if (e.pointerType === 'touch' && !e.isPrimary) $(i).onclick(); }); // пока другой палец на стике, click не приходит

  // --- тренировка ---
  let painted = '';
  function paintCoach() {
    const l = Training.lesson; Touch.point(cur ? '' : Training.need()); $('coach').hidden = !l || !Training.ready || !!cur; if (!l) return;
    const ok = Training.wait > 0; $('coach').classList.toggle('ok', ok);
    const n = `Урок ${Training.i + 1} из ${Training.list.length}${l.n > 1 ? ` · ${Training.n} из ${l.n}` : ''}`;
    const pad = { A: 'l', D: 'r', S: 'd', J: 'L', K: 'H', L: 'D', Shift: 'B', I: 'E', U: 'Q' };
    const t = Training.title(), k = Training.hint(Touch.on).replace(/<(.+?)>/g, (_, x) => `<kbd>${Pads.on && Pads.NAMES[pad[x]] || Binds.names(x)}</kbd>`);
    // Подсветка меняется чаще текста, незачем читать его вслух снова.
    if (painted === (painted = n + t + k)) return;
    $('coach-n').textContent = n; $('coach-t').textContent = t; $('coach-k').innerHTML = k;
  }
  const train = list => { store.set('trained', true); mode = 'train'; Keys.clear(); show(null); Training.start(0, list); };
  Training.onStep = paintCoach; Training.onDone = () => { Touch.point(''); if (!Training.skipped) { Basics.restore(Object.keys(Basics.STEPS), false); Basics.sync(store); } honor.note({ mode: 'train', skipped: Training.skipped }); const s = Training.summary(); $('tr-s').textContent = s.strap; $('tr-t').textContent = s.title; $('tr-p').textContent = s.text; $('b-tagain').textContent = s.again; demo(); show('trained'); };
  $('b-train').onclick = $('b-learn').onclick = go(() => train()); $('b-tagain').onclick = go(() => train(Training.skipped ? Training.missed : undefined));
  $('b-skip').onclick = $('b-tfight').onclick = go(() => { store.set('trained', true); openSelect('solo'); });
  $('b-tmenu').onclick = go(() => show('menu'));
  $('coach-skip').onclick = () => { $('coach-skip').blur(); Training.skip(); };

  // --- телефон: полный экран по желанию, поворот ---
  const root = document.documentElement, full = () => document.fullscreenElement || document.webkitFullscreenElement, canFull = document.fullscreenEnabled || document.webkitFullscreenEnabled;
  const fullLabel = () => { for (const i of ['b-full', 'b-pfull']) { $(i).hidden = !canFull; $(i).textContent = full() ? 'Свернуть экран' : 'Во весь экран'; } G.c && G.resize(); };
  $('b-full').onclick = $('b-pfull').onclick = async () => {
    try {
      if (full()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else { await (root.requestFullscreen || root.webkitRequestFullscreen).call(root); await screen.orientation.lock('landscape'); }
    } catch { } // поворот умеют не все, это не страшно
  };
  for (const t of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(t, fullLabel); fullLabel();
  matchMedia('(orientation: portrait)').addEventListener('change', e => { Touch.reset(); if (Touch.on && e.matches) pause(); });
  G.onEnd = w => { if (G.o.mode !== 'online') results(w); };
  const keyName = k => `«${Pads.on ? Pads.NAMES[k] : Touch.on ? Touch.NAMES[k] || 'стик вверх' : Binds.label(k)}»`, advice = f => Advice.text(f.took, keyName);
  // победил бота: главная кнопка ведёт к следующему сопернику
  let onward = null;
  const walkOn = step => {
    const i = CHARS.findIndex(c => c.id === step.next), rest = honor.rest(last.p1), level = Walk.climb(last.diff, step.done, step.of);
    last.level ??= last.diff;
    $('o-tip').textContent = step.next ? `Побито ${step.done} из ${step.of}. Дальше${level > last.level ? ' крепче' : ''} — ${CHARS[i].name}` : 'Весь двор побит. Пора за титулом!' + (rest && ` Для второй одежды победи ещё ${rest}.`);
    $('b-again').textContent = step.next ? 'Дальше' : 'Турнир с ботами';
    onward = step.next ? () => begin({ ...last, p2: i, level, place: pick(Stage.PLACES) }) : () => { demo(); cupGo(); };
  };
  let evening = [0, 0]; // победы за одной клавиатурой, пока не вышли в меню
  const results = (w, score) => {
    const [a, b] = G.f; if (G.o.mode === 'cup') return cupEnd(w === a, a); if (G.o.mode === 'night') return night.ended(w === a, a); $('o-t').textContent = G.o.mode === 'solo' ? (w === a ? 'Двор твой!' : 'Проспись и приходи') : `${w.ch.name} ${w.ch.fem ? 'победила' : 'победил'}`;
    $('o-tip').textContent = G.o.mode === 'solo' && w === b ? advice(a) || habit(b.ch) : '';
    const solo = G.o.mode === 'solo' && !G.o.warm, { step, level } = solo ? G.o.onDecided(w === a) : { level: null };
    if (G.o.mode === 'duo') { evening[w.side]++; score = evening; }
    onward = null; if (G.o.mode !== 'online') $('b-again').textContent = 'Реванш';
    if (step) walkOn(step); else if (solo && last.level) last = { ...last, level: Walk.ease(last.level, last.diff) };
    $('b-level').hidden = level === null; if (level !== null) { $('b-level').textContent = `Реванш ${level < G.o.diff ? 'полегче' : 'посложнее'}: ${DIFF[level].name.toLowerCase()}`; $('b-level').onclick = go(() => { setDiff(level); begin({ ...last, diff, level: diff }); }); }
    if (G.o.mode === 'online') $('o-t').textContent = w.side === G.local ? 'Двор твой!' : 'Соперник победил';
    const r = (n, f) => `<span>${n}</span><b>${f(a)}</b><b>${f(b)}</b>`;
    $('sum').innerHTML = r('', f => f.ch.name + (G.o.mode === 'online' && f.side === G.local ? ' (ты)' : '')) + (score && score[0] + score[1] > 1 ? r('Победы в боях', f => score[f.side]) : '') + r('Раунды', f => f.wins) + r('Выпито бутылок', f => f.stats.drunk) + r('Из них с мочой', f => f.stats.piss || 0) + r('Попаданий', f => f.stats.hits) + r('Нанесено урона', f => Math.round(f.stats.dmg)) + r('Лучшая серия', f => f.stats.combo) + r('Разбито посуды', f => f.stats.broke); show('over');
  };

  // --- турнир: 16 бойцов (восемь и их двойники), 1/8 → 1/4 → полуфинал → финал ---
  const STAGE = ['1/8 финала', '1/4 финала', 'Полуфинал', 'Финал'], BOOST = [1, 1, 1.05, 1.15], PLACES = ['yard', 'market', 'station', 'yard'];
  const savedCup = cupStorage(store);
  let cup = savedCup.load(), faces = null; // cup: me, diff, stage, net[этап] = [[a, b, счётA, счётB]…], out, champ
  const mine = () => cup.net[cup.stage].find(m => m[0] === cup.me || m[1] === cup.me);
  const newCup = me => {
    const n = [...Array(CHARS.length * 2).keys()];
    for (let i = n.length - 1; i > 0; i--) {
      const j = Math.random() * (i + 1) | 0;
      [n[i], n[j]] = [n[j], n[i]];
    }
    const next = { me, diff, stage: 0, net: [cupPairs(n)], out: false, champ: null, stats: { drunk: 0, hits: 0, broke: 0 } };
    if (!savedCup.save(next)) return newerCup();
    cup = next; openCup();
  };
  const face = n => { if (!faces) faces = [...Array(CHARS.length * 2).keys()].map(i => { const cv = document.createElement('canvas'); cv.width = 108; cv.height = 96; const c = cv.getContext('2d'); c.translate(50, 56); c.scale(1.12, 1.12); drawHead(c, who(i), 'n', 1, 1); return cv.toDataURL(); }); return faces[n]; };
  // Как видит себя игрок: он во второй одежде, его двойник в обычной
  const swapped = (n, me) => n % CHARS.length === me && n < CHARS.length * 2 && honor.wears(me), faceOf = (n, me) => face(swapped(n, me) ? (n + CHARS.length) % (CHARS.length * 2) : n);
  const focusStage = () => {
    if (cur !== 'cup') return;
    const net = $('net'), scroller = net.parentElement, column = net.children[cup.stage];
    // Двигаем только сетку, чтобы кнопки боя не уехали за верх экрана.
    const left = column.getBoundingClientRect().left - net.getBoundingClientRect().left;
    scroller.scrollLeft = left + column.offsetWidth - scroller.clientWidth;
  };
  addEventListener('resize', focusStage);
  const openCup = () => {
    const over = cup.out || cup.champ !== null, m = over ? null : mine(), foe = m && (m[0] === cup.me ? m[1] : m[0]);
    $('cup-t').textContent = cup.champ === cup.me ? 'Турнир выигран!' : cup.out ? `Вылет: ${cup.outAt}. Чемпион — ${who(cup.champ).name}` : `${STAGE[cup.stage]}: против тебя ${who(foe).name}`;
    $('cup-tip').textContent = over ? '' : habit(who(foe));
    $('net').innerHTML = STAGE.map((s, i) => `<div><h3>${s}</h3><section>${Array.from({ length: 8 >> i }, (_, j) => { const d = cup.net[i] && cup.net[i][j], row = q => { if (!d) return '<p><span>…</span></p>'; const n = d[q], done = d[2] + d[3] > 0, w = done && cupWinner(d) === n; return `<p class="${n === cup.me ? 'you ' : ''}${done && !w ? 'out' : ''}"><img alt="" src="${faceOf(n, cup.me)}"><span>${who(n).name}${n === cup.me ? ' (ты)' : ''}</span><b>${done ? d[2 + q] : ''}</b></p>`; }; return `<div class="duel${d && (d[0] === cup.me || d[1] === cup.me) ? ' me' : ''}">${row(0)}${row(1)}</div>`; }).join('')}</section></div>`).join('');
    $('b-fight').hidden = over; $('b-fight').textContent = 'В бой'; show('cup'); focusStage();
  };
  const cupEnd = (won, a) => {
    // В старом game.js результат впервые фиксируется здесь, в новом — при нокауте.
    if (!G.o.onDecided(won, a)) { demo(); return newerCup(); }
    const tip = won ? '' : advice(a);
    demo();
    if (cup.champ === cup.me) return openChamp();
    openCup(); if (tip) $('cup-tip').textContent = tip;
  };
  const openChamp = () => { const s = cup.stats, t = store.get('titles', 1); $('champ-p').textContent = `${who(cup.me).name}: 4 боя, 4 победы. Выпито бутылок: ${s.drunk}, попаданий: ${s.hits}, разбито посуды: ${s.broke}. Титулов всего: ${t}.`; show('champ'); Snd.play('cheer'); };
  const conf = Array.from({ length: 90 }, () => [Math.random(), Math.random(), .05 + Math.random() * .12, Math.random() * TAU, pick(['#f0b03c', '#c8323a', '#8fd3ee', '#fff3dc', '#5fb06a'])]);
  const drawParty = t => {
    const cv = $('party'), W = innerWidth, H = innerHeight, d = Math.min(2, devicePixelRatio || 1); if (cv.width !== (W * d | 0) || cv.height !== (H * d | 0)) { cv.width = W * d; cv.height = H * d; } const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, W, H);
    const k = Math.min(H * .5 / 300, W / 420), fl = H * .57, x = W / 2; c.save(); c.translate(x, fl - 160 * k); for (let i = 0; i < 16; i++) { c.rotate(TAU / 16); c.beginPath(); c.moveTo(0, 0); c.lineTo(-W * .1, -W); c.lineTo(W * .1, -W); c.fillStyle = `rgba(255,224,150,${.1 + .04 * Math.sin(t * 2 + i)})`; c.fill(); } c.restore();
    c.save(); c.translate(x, fl); c.scale(k, k); c.lineJoin = 'round';
    for (const [i, s] of [[-1, 1], [1, 2]]) { c.beginPath(); c.rect(i * 105 - 50, 34 - s * 4, 100, 80); ink(c, '#7a5a72', 4); } c.beginPath(); c.rect(-58, 0, 116, 120); ink(c, '#c8323a', 4); c.font = '46px ' + DISPLAY; c.textAlign = 'center'; c.fillStyle = '#fff3dc'; c.fillText('1', 0, 52);
    const p = Object.assign({}, POSE.guard, { lean: -.06, fFx: 20, fBx: -20, hFx: 34, hFy: -78 + Math.sin(t * 4) * 5, hBx: -56, hBy: -52 + Math.cos(t * 4) * 7 }), o = { t, bac: 2, face: 'w', openB: true }; drawFighter(c, redress(who(cup.me), honor.wears(cup.me)), p, o);
    const [hx, hy] = o.hand; c.save(); c.translate(hx, hy - 6); c.rotate(Math.sin(t * 4) * .06); // кубок — золотая пивная кружка
    c.beginPath(); c.moveTo(25, -52); c.quadraticCurveTo(52, -52, 46, -28); c.quadraticCurveTo(42, -12, 23, -14); c.strokeStyle = INK; c.lineWidth = 13; c.stroke(); c.strokeStyle = '#f0b03c'; c.lineWidth = 7; c.stroke();
    c.beginPath(); c.moveTo(-28, -62); c.lineTo(28, -62); c.lineTo(23, 0); c.lineTo(-23, 0); c.closePath(); ink(c, '#f0b03c', 4); c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(-18, -54, 6, 46); c.beginPath(); for (const q of [-22, -8, 8, 22]) c.arc(q, -64, 11, Math.PI, 0); c.lineTo(30, -58); c.lineTo(-30, -58); c.closePath(); ink(c, '#fff8e8', 3.4); c.restore(); c.restore();
    for (const q of conf) { const y = (q[1] + t * q[2]) % 1 * H, X = q[0] * W + Math.sin(t * 2 + q[3]) * 16; c.save(); c.translate(X, y); c.rotate(t * 2 + q[3]); c.fillStyle = q[4]; c.fillRect(-5, -3, 10, 6 * Math.cos(t * 5 + q[3])); c.restore(); }
  };
  $('b-fight').onclick = go(() => {
    if (savedCup.changed()) return newerCup();
    const m = mine(), foe = m[0] === cup.me ? m[1] : m[0], stage = STAGE[cup.stage];
    const onDecided = (won, a) => {
      if (savedCup.changed()) return false;
      if (!scoreCup(cup, m, stage, won, a, G.f[1])) return true;
      if (!savedCup.save(cup)) return false;
      honor.fight(won, { champ: cup.champ === cup.me });
      return true;
    };
    begin({ mode: 'cup', p1: cup.me, p2: foe, diff: CUP_LEVELS[cup.diff][cup.stage], stage, boost: BOOST[cup.stage], place: PLACES[cup.stage], onDecided });
  });
  $('b-newcup').onclick = $('b-cagain').onclick = go(() => openSelect('cup')); $('b-cupmenu').onclick = $('b-cmenu').onclick = go(() => show('menu')); $('b-net').onclick = go(cupGo);

  const online = onlineMatch({ show, screen: () => cur, demo, select: openSelect, begin, results });
  const league = leagueUI({ show, screen: () => cur, demo, begin, face, busy: () => online.active });
  const honor = honorUI({ show, face });
  $('b-honor').onclick = go(honor.open); $('honor-back').onclick = go(() => show('menu'));
  const night = nightUI({ advice, show, screen: () => cur, busy: () => online.active || league.active, begin, demo, face: i => faceOf(i, i), select: openSelect, onResult: honor.fight });
  $('b-night').onclick = go(() => night.open());
  // --- клавиатура ---
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (cur && e.repeat && e.key === 'Enter') { e.preventDefault(); return; }
    if ($('lg-dialog').open || (e.code === 'Escape' && e.repeat)) return;
    if (e.target === $('net-toggle')) {
      if (['Space','Enter','NumpadEnter'].includes(e.code)) {
        if (e.repeat) e.preventDefault();
        return;
      }
      if (e.code !== 'Tab') e.target.blur();
    }
    if (e.code === 'Escape' && !$('net-hud').hidden && !details.hidden) { expand(false); return; }
    if (e.code === 'Escape' && cur !== 'help' && (league.active || cur === 'league-setup')) {
      e.preventDefault(); league.escape(); return;
    }
    if (document.activeElement === $('b-info') && (e.code === 'Enter' || e.code === 'Space')) return;
    if (cur) {
      if (e.code === 'Escape') {
        if (cur === 'pause') resume();
        else if (cur === 'help') closeHelp();
        else if (cur === 'select') back();
        // Экран комнаты также показывает чужую паузу и восстановление связи.
        else if (cur === 'room' && !online.fighting) online.escape();
        else if (cur === 'night') night.leave();
        else if (['cup','champ','settings','first','trained','honor'].includes(cur)) show('menu');
        else if (cur === 'binds') show('settings');
        return;
      }
      if (e.target.tagName === 'INPUT') return;
      const dir = { ArrowDown: 1, ArrowRight: 1, KeyS: 1, KeyD: 1, ArrowUp: -1, ArrowLeft: -1, KeyW: -1, KeyA: -1 }[e.code];
      const forcedPause = (cur === 'room' && online.fighting) || (cur === 'league-hold' && $('lg-resume').hidden);
      if (dir && forcedPause && !Pads.on) { e.preventDefault(); return; }
      if (dir && (cur === 'help' || cur === 'honor' && !/Left|Right|KeyA|KeyD/.test(e.code))) { $(cur).scrollTop += dir * 140; e.preventDefault(); return; }
      if (dir) {
        Stray.last = null; // кнопку выбрали стрелками, это не двойное нажатие
        const b = [...$(cur).querySelectorAll('button')].filter(x => x.offsetParent && !x.disabled);
        const i = b.indexOf(document.activeElement);
        let next = i + dir;
        if (cur === 'select' && i >= 0 && i < CHARS.length && ['ArrowDown','ArrowUp','KeyW','KeyS'].includes(e.code)) {
          const columns = getComputedStyle($('cards')).gridTemplateColumns.split(' ').length;
          next = i + columns * dir;
          if (next >= CHARS.length) next = CHARS.length;
          if (next < 0) next = b.length - 1;
        }
        if (b.length) b[(next + b.length) % b.length].focus();
        Snd.play('ui'); e.preventDefault();
      }
      return;
    }
    if (e.code === 'Escape') { pause(); return; }
    if (e.code === 'KeyM' && !e.repeat) mute();
    if (e.code === 'Enter' && !e.repeat && Training.active) { Training.skip(); e.preventDefault(); return; }
    Keys.press(Binds.to(e.code)); if (e.code !== 'Tab' && !/^F\d/.test(e.code)) e.preventDefault();
  });
  addEventListener('keyup', e => Keys.delete(Binds.to(e.code)));
  addEventListener('blur', () => { Keys.clear(); Touch.reset(); if (!online.active && !league.active) pause(); });
  document.addEventListener('visibilitychange', () => Snd.hide(document.hidden));
  document.addEventListener('visibilitychange', () => { if (document.hidden) { Keys.clear(); Touch.reset(); if (!online.active && !league.active) pause(); } });

  addEventListener('pointerdown', e => Stray.press(!cur, e.pointerType === 'touch'), true);
  addEventListener('click', e => { if (e.detail && (Stray.blocks(!!cur) || Stray.twice(e.target, e.clientX, e.clientY))) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  const hasty = () => { Stray.press(false, true); return Stray.blocks(true) || Stray.twice(document.activeElement); };
  addEventListener('keydown', e => { if (cur && ['Enter', 'NumpadEnter', 'Space'].includes(e.code) && hasty()) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);

  // --- геймпад: в меню ходит как клавиатура ---
  const skip = e => { if (G.phase !== 'replay' || cur || e?.metaKey || e?.ctrlKey || e?.altKey || /^F\d/.test(e?.code)) return false; e?.preventDefault(); e?.stopImmediatePropagation(); Touch.reset(); Keys.clear(); if (G.pt > .4) G.skipReplay(); return true; }; // первые мгновения игрок ещё добивает
  addEventListener('keydown', e => { if (!e.repeat) skip(e); }, true); addEventListener('pointerdown', skip, true);
  addEventListener('keydown', e => { if (e.isTrusted) Pads.set(false); }, true);
  addEventListener('pointerdown', () => Pads.set(false), true);
  Pads.onMode = () => { document.body.classList.toggle('pad', Pads.on); paintCoach(); }; // после мыши браузер сам фокус не подсветит
  Pads.onLost = () => { if (!cur) pause(); };
  Pads.onPress = k => {
    const key = code => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true })), dialog = $('lg-dialog').open && $('lg-dialog');
    if (dialog) { const b = [...dialog.querySelectorAll('button')], i = b.indexOf(document.activeElement); if (k === 'ok') (b[i] || b[0]).click(); else if (k === 'back') b[0].click(); else if (['left', 'right'].includes(k)) b[(i + 1) % b.length].focus(); return; }
    if (skip()) return;
    if (!cur) { if (k === 'pause') pause(); if (k === 'skip' && Training.active) Training.skip(); return; }
    if (k === 'pause') { if (cur === 'pause') resume(); return; }
    if (k === 'back') return key('Escape');
    if (k === 'ok') { if (hasty()) return; const e = document.activeElement; if ($(cur).contains(e)) e.click(); return; }
    if (k !== 'skip') key('Arrow' + k[0].toUpperCase() + k.slice(1));
  };

  // --- цикл ---
  G.init($('out'), $('hud')); yard(); setTimeout(() => Snd.warm()); demo(); online.joinLink(); league.joinLink(); night.joinLink();
  const signs = () => Promise.all(['20px "Russo One"', '600 18px Rubik'].map(f => document.fonts.load(f, 'Жж'))).then(() => { Stage.near = layer(1250, (c, h) => Stage.paintNear(c, h)); }).catch(() => { });
  if (document.fonts) $('fonts').media === 'all' ? signs() : $('fonts').addEventListener('load', signs);
  let prev = 0, acc = 0, last60 = 0; const DT = 1 / 60;
  let sample, rendered, packets, session, wasPaused, slowSamples = 0;
  document.addEventListener('visibilitychange', () => { sample = 0; });
  const grade = { good:'Хорошая связь', fair:'Средняя связь', bad:'Плохая связь', wait:'Замеряем…', down:'Нет ответа', local:'Локальный бой' };
  const details = $('net-details'), toggle = $('net-toggle');
  function expand(open) {
    details.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }
  toggle.onclick = e => {
    expand(details.hidden);
    // При открытии с клавиатуры оставляем кнопку доступной для второго нажатия.
    if (details.hidden || e?.detail !== 0) toggle.blur();
  };
  const ms = value => value == null ? '—' : value + ' мс';
  function showRates(now) {
    if (document.hidden) return;
    // После сна ОС кадры могут возобновиться и без события visibilitychange.
    const fresh = session !== G.o || wasPaused !== G.paused || !sample || now - sample > 5000;
    if (fresh) {
      if (session !== G.o) expand(false);
      session = G.o; wasPaused = G.paused;
      sample = now; rendered = 0; packets = G.netFrames;
    }
    const elapsed = now - sample;
    if (!fresh) rendered++;
    if (!fresh && elapsed < 1000) return;
    const fps = fresh ? null : Math.round(rendered * 1000 / elapsed);
    const rate = fresh ? null : Math.round((G.netFrames - packets) * 1000 / elapsed);
    const { label, quality } = session.league ? league.connection() : online.connection();
    const q = quality?.stats() || { grade:session.vsBot ? 'local' : 'wait' };
    const incoming = session.watching || G.local === 1;
    const receiving = incoming && !session.vsBot && !G.paused && q.rtt != null && !fresh;
    const stalled = receiving && G.netFrames === packets;
    // Даже при экономии трафика зритель обычно получает около 9 кадров/с.
    slowSamples = receiving && fps >= 30 && rate < 6 ? slowSamples + 1 : 0;
    const slow = slowSamples >= 2;
    const status = stalled ? 'Нет кадров боя' : slow ? 'Мало кадров боя' : grade[q.grade];
    const transfer = session.vsBot ? 'Бот' : fresh ? '' : (incoming ? '↓' : '↑') + rate + '/с';
    const metrics = [session.stage, quality && (q.rtt == null ? grade[q.grade] : ms(q.rtt)),
      fps != null && fps + ' FPS', transfer, q.mode && 'Авто'].filter(Boolean);
    $('net-hud').dataset.grade = stalled || slow ? 'bad' : q.grade;
    $('net-summary').textContent = metrics.join(' · ') || 'Подключение';
    const spoken = [status, ...metrics.filter(value => value !== status)].join(' · ');
    toggle.setAttribute('aria-label', 'Диагностика соединения. ' + spoken);
    $('net-grade').textContent = status;
    $('net-route').textContent = q.relay ? label + ' через узел' : label;
    $('net-rtt').textContent = ms(q.rtt);
    $('net-peak').textContent = ms(q.peak);
    $('net-jitter').textContent = ms(q.jitter);
    $('net-loss').textContent = q.loss == null ? '—' : q.loss + '%';
    $('net-tip').textContent = q.grade === 'local' ? 'Бой с ботом идёт на этом устройстве.' :
      q.grade === 'down' ? 'Давно нет ответа. Проверь соединение.' :
      stalled && fps >= 30 ? 'Пинг проходит, но бой не обновляется. Проверьте, открыта ли игра у обоих бойцов.' :
      slow && session.watching ? 'Трансляция обновляется редко. Проверь пинг и уточни FPS у бойца.' :
      slow ? 'Сравни ↓ с ↑ у соперника. Если обе цифры низкие, проверьте его FPS.' :
      q.busy ? 'Очередь заполнена. Пропускаем старые кадры.' :
      q.fallback ? 'Кадры идут по надёжному каналу. Потери показаны для быстрого канала.' :
      q.mode === 2 ? 'Отправляем меньше кадров. Управление без ограничений.' :
      q.mode === 1 ? 'Уменьшен объём эффектов в сетевых кадрах.' :
      fps != null && fps < 30 ? 'Низкий FPS. Закрой тяжёлые приложения.' :
      'Джиттер — колебания пинга. Прочерк — нет замера.';
    sample = now; rendered = 0; packets = G.netFrames;
  }
  const loop = now => {
    requestAnimationFrame(loop); Pads.poll(); const dt = Math.min(.05, (now - prev) / 1000 || 0); prev = now;
    if (!G.paused && G.phase !== 'over') {
      acc += dt;
      while (acc >= DT) {
        const held = Object.fromEntries(KEYS.map(k => [k, Keys.held(SOLO[k])]));
        if (G.o.league) league.step(DT);
        else if (G.o.mode === 'online') online.step(DT);
        else {
          G.step(DT); Training.step(DT); Tare.step(DT);
        }
        if (Basics.step(G, held, DT, keyName)) Basics.sync(store);
        acc -= DT;
      }
    }
    Rumble.step(G);
    if (!cur || cur === 'spectate') G.tune((now - last60) / 1000);
    last60 = now;
    if ((!cur || cur === 'spectate') && G.o.mode === 'online') showRates(now);
    else sample = 0;
    document.body.classList.toggle('replay', G.phase === 'replay' && !cur);
    if (cur !== 'help' || helpFrom !== 'menu') G.render(G.paused ? 0 : dt);
    if (cur === 'select') drawCards(now / 1000); if (cur === 'champ') drawParty(now / 1000);
  };
  requestAnimationFrame(loop);
}

function cupWinner(m) { return m[2] > m[3] ? m[0] : m[1]; }
function cupPairs(ids) {
  return Array.from({ length: ids.length / 2 }, (_, i) => [ids[2*i], ids[2*i+1], 0, 0]);
}

function restoreCup(cup) {
  if (!cup || !Array.isArray(cup.net)) return null;
  const { me, stage, diff, champ, out } = cup, size = CHARS.length * 2;
  if (!Number.isInteger(me) || me < 0 || me >= CHARS.length) return null;
  if (!Number.isInteger(stage) || stage < 0 || stage >= Math.log2(size) || cup.net.length > stage + 1) return null;
  if (!Number.isInteger(diff) || diff < 0 || diff >= CUP_LEVELS.length) return null;
  const net = [], done = champ !== null;
  let players;
  for (let i = 0; i <= stage; i++) {
    const active = !done && i === stage, n = size >> (i + 1);
    // В текущем этапе ещё нет результатов. Пропущенные пары известны по предыдущему этапу.
    const expected = players && cupPairs(players), round = cup.net[i] ?? (active && expected);
    if (!Array.isArray(round) || round.length !== n) return null;
    const matches = [];
    for (let j = 0; j < n; j++) {
      const match = round[j] ?? (active && expected?.[j]);
      if (!Array.isArray(match) || match.length !== 4) return null;
      const [a, b, x, y] = match;
      if (expected && (expected[j][0] !== a || expected[j][1] !== b)) return null;
      if (![x, y].every(v => Number.isInteger(v) && v >= 0 && v <= 2)) return null;
      const decided = Math.max(x, y) === 2 && x !== y;
      if (active ? x + y !== 0 : !decided) return null;
      matches.push(match);
    }
    const ids = matches.flatMap(m => m.slice(0, 2));
    if (!i && (new Set(ids).size !== size || ids.some(id => !Number.isInteger(id) || id < 0 || id >= size))) return null;
    if (active && !ids.includes(me)) return null;
    net.push(matches);
    if (!active) players = matches.map(cupWinner);
  }
  if (done && (players.length !== 1 || players[0] !== champ)) return null;
  if (out !== (done && champ !== me)) return null;
  const stats = {};
  for (const key of ['hits', 'drunk', 'broke']) {
    const value = cup.stats?.[key];
    stats[key] = Number.isSafeInteger(value) && value >= 0 ? value : 0;
  }
  return { ...cup, net, stats };
}

function scoreCup(cup, match, stage, won, a, b) {
  // Одна и та же пара приходит при нокауте и после повтора.
  if (match[2] || match[3]) return false;
  const me = match[0] === cup.me ? 2 : 3;
  match[me] = a.wins; match[5 - me] = b.wins;
  for (const k of ['drunk', 'hits', 'broke']) cup.stats[k] += a.stats[k];
  if (!won) { cup.out = true; cup.outAt = stage; }
  do {
    const round = cup.net[cup.stage];
    for (const m of round) if (!m[2] && !m[3]) [m[2], m[3]] = Bracket.autoScore();
    const winners = round.map(cupWinner);
    if (winners.length === 1) cup.champ = winners[0];
    else { cup.stage++; cup.net.push(cupPairs(winners)); }
  } while (cup.out && cup.champ === null);
  return true;
}

function cupStorage(store) {
  const read = () => store.get('cup', null);
  let snapshot;
  const load = () => {
    const saved = read();
    snapshot = JSON.stringify(saved);
    return restoreCup(saved);
  };
  const changed = () => JSON.stringify(read()) !== snapshot;
  const save = cup => {
    if (changed()) return false;
    store.set('cup', cup);
    if (cup.champ === cup.me) store.set('titles', store.get('titles', 0) + 1);
    const next = JSON.stringify(cup);
    if (JSON.stringify(read()) === next) snapshot = next;
    return true;
  };
  return { load, changed, save };
}

// У каждого матча свой итог. После повтора экран использует его без повторной записи.
function soloScore(game, honor) {
  let result;
  return won => {
    if (result) return result;
    const streak = Rematch.after(Rematch.restore(store.get('streak', null)), game.o.diff, won);
    store.set('streak', streak);
    result = { level: Rematch.level(streak) };
    if (won) {
      const [a, b] = game.f;
      result.step = Walk.win(store.get('beaten', null), a.ch.id, b.ch.id, CHARS.map(c => c.id));
      store.set('beaten', result.step.beaten); store.set('walk', { me:a.ch.id, foe:b.ch.id });
    }
    honor.fight(won);
    return result;
  };
}
