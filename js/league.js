// «Стрелка района». Один экземпляр игры на вкладку — бой, просмотр или сетка.
'use strict';
function leagueUI({ show, screen, demo, begin, face, busy = () => false }) {
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };
  const portrait = p => {
    const img = el('img','');
    img.src = face(p.fighter);
    img.alt = '';
    return img;
  };
  const name = $('lg-name'), code = $('lg-code'), observe = $('lg-observe');
  const picker = $('lg-fighter'), dialog = $('lg-dialog');
  const sizeButtons = [...$('lg-size').querySelectorAll('button')];
  let net, state, joining, fighter = 0, size = 4;
  let active, late = '', notice = '', paused, onPause, skew = 0, feed, seq, lastSeq, held, lastSent, ticks, sounds;
  const CLAIM = 'Забрать победу';
  const inputs = [], local = human(SOLO);
  const reset = () => { G.netView?.reset(); Keys.clear(); Touch.reset(); inputs.length = 0; held = 0; lastSent = -1; };
  const matches = () => state.tree.rounds.flat();
  const away = b => b.pair.some(i => state.tree.players[i]?.away);
  const gameName = b => b.pair.map(i => state.tree.players[i].name).join(' — ');
  const command = (t,id,value) => net?.command({ t,id,value });

  function setup(join = false, reason = '') {
    joining = join;
    $('lg-new').setAttribute('aria-pressed', !join);
    $('lg-enter').setAttribute('aria-pressed', join);
    $('lg-size').hidden = join;
    code.hidden = !join;
    $('lg-profile').hidden = observe.checked;
    const tip = observe.checked ? 'Зритель может смотреть любой бой и не занимает место в сетке.' :
      'Введи код или вставь ссылку. Боец остаётся с тобой до конца турнира.';
    $('lg-note').textContent = reason || (join ? tip :
      'Веди сетку в этой вкладке до финала. Закроешь её — турнир завершится для всех.');
    $('lg-submit').textContent = !join ? 'Создать турнир' : observe.checked ? 'Смотреть' : 'Войти в турнир';
    sizeButtons.forEach(b => b.setAttribute('aria-pressed', Number(b.textContent) === size));
    const c = CHARS[fighter];
    picker.querySelector('img').src = face(fighter);
    picker.querySelector('b').textContent = c.name;
    picker.querySelector('small').textContent = c.perk;
    if (screen() !== 'league-setup') show('league-setup');
  }
  function home() {
    Snd.init(); Snd.play('ok');
    observe.checked = false; code.value = '';
    name.value = store.get('nickname','');
    setup();
  }
  $('b-league').onclick = home;
  $('lg-new').onclick = () => setup();
  $('lg-enter').onclick = () => setup(true);
  observe.onchange = () => setup(joining);
  sizeButtons.forEach(b => b.onclick = () => { size = Number(b.textContent); setup(joining); });
  picker.querySelectorAll('button').forEach((b,i) => b.onclick = () => {
    fighter = (fighter + CHARS.length + (i ? 1 : -1)) % CHARS.length;
    setup(joining);
  });
  const cleanHash = () => {
    if (/^#(cup|watch)=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
  };
  function leave(reason) {
    protectOnlineGame(false);
    if (dialog.open) dialog.close();
    net?.close(); net = state = active = null; late = ''; document.body.classList.remove('in-league');
    reset(); cleanHash();
    $('lg-notice').textContent = notice = '';
    $('lg-url').hidden = true;
    if (G.o.mode !== 'demo') demo();
    if (reason) setup(joining, reason);
    else show('menu');
  }
  function exit() {
    if (!net || !state) return leave();
    if (net.owner) confirmOnlineAction('Закрыть турнир для всех участников?', 'Закрыть турнир', () => leave());
    else if (net.myMatch) confirmOnlineAction('Выйти из турнира и уступить место сопернику?', 'Выйти', () => leave());
    else leave();
  }
  $('lg-leave').onclick = $('lg-back').onclick = exit;

  $('lg-hold-title').tabIndex = -1;
  // Ушедший не держит сетку вечно. Время считает организатор, здесь только отсчёт.
  function countdown(wait, button, fallback, gone, bout, rest = '') {
    const side = bout ? bout.pair.indexOf(state.me) : 0, now = Date.now() - skew;
    const left = side => bout ? Bracket.claimIn(state.tree.players, bout, side, now) : null;
    const mine = left(side), theirs = left(1 - side), closing = bout && bout.due ? Math.max(0, bout.due - now) : null;
    const after = ms => { const s = Math.ceil(ms / 1000); return 'Через ' + (s / 60 | 0) + ':' + String(s % 60).padStart(2,'0'); };
    const text = mine === 0 ? gone + ' Победу можно забрать.' : mine ? after(mine) + ' сможешь забрать победу.' :
      theirs === 0 ? 'Соперник уже может забрать победу.' : theirs ? after(theirs) + ' соперник сможет забрать победу.' :
      closing === null ? rest : after(closing) + (state.tree.players[bout.pair[1 - side]].bot ? ' победа достанется боту.' : ' обоим засчитают поражение.');
    // Отсчёт вслух не читаем, только предупреждение и конец.
    wait.setAttribute('aria-live', mine === 0 || theirs === 0 || Math.ceil(closing / 1000) === 30 || (rest && text === rest) ? 'polite' : 'off');
    if (wait.textContent !== text) wait.textContent = text;
    if (!button) return;
    if (mine !== 0 && button.hidden === false) {
      const asking = dialog.open && $('lg-confirm').textContent === CLAIM;
      if (asking) dialog.close();
      const focused = document.activeElement === button;
      button.hidden = true;
      if (asking || focused) fallback().focus({ preventScroll:true });
    } else button.hidden = mine !== 0;
  }
  function patience() {
    if (!state) return;
    countdown($('lg-hold-wait'), $('lg-claim'), () => $('lg-hold-title'), 'Соперник не возвращается.',
      onPause && active && matches().find(b => b.id === active.id));
    countdown($('lg-wait'), $('lg-take'), () => $($('lg-action').hidden || $('lg-action').disabled ? 'lg-watch-link' : 'lg-action'),
      'Соперник не выходит.', !active && screen() === 'league' && net.myMatch);
    // Зритель чужого боя тоже видит, что его ждут.
    countdown($('lg-call'), null, null, 'Твой соперник не выходит.', active?.side < 0 && net.myMatch, late);
  }
  const claim = (question, id) => confirmOnlineAction(question, CLAIM, () => command('claim', id));
  $('lg-claim').onclick = () => claim('Завершить бой и забрать победу?', active.id);
  $('lg-take').onclick = () => claim('Соперник не вышел на бой. Забрать победу?', net.myMatch.id);
  function hold(title, text, canResume = false, canGiveUp = false) {
    const reading = screen() === 'help';
    const entering = screen() !== 'league-hold' && !reading;
    const stop = canGiveUp ? 'Сдаться' : 'Выйти';
    const actionChanged = $('lg-stop').textContent !== stop;
    const changed = $('lg-resume').hidden === canResume || actionChanged;
    if (dialog.open && (entering || actionChanged)) dialog.close();
    $('lg-hold-title').textContent = title;
    $('lg-hold-text').textContent = text;
    $('lg-resume').hidden = !canResume;
    $('lg-stop').textContent = stop;
    $('lg-stop').onclick = canGiveUp ? () => {
      const id = active.id;
      confirmOnlineAction('Уступить этот бой и перейти к просмотру?', 'Сдаться', () => command('giveup', id));
    } : exit;
    onPause = canGiveUp;
    $('lg-keys').hidden = !canGiveUp;
    patience();
    if (entering) show('league-hold');
    // Прыжок при чужой паузе не должен нажимать сдачу. При обновлении сетки сохраняем выбор по Tab.
    if ((entering || changed) && !dialog.open && !reading) {
      $(canResume ? 'lg-resume' : 'lg-hold-title').focus({ preventScroll:true });
    }
  }
  function connect() {
    if (net) return;
    if (location.protocol === 'file:') return setup(joining, 'Для турнира открой игру через HTTPS или localhost.');
    const raw = code.value.trim();
    const id = joining ? PeerRoom.code(raw, 'cup') : '';
    if (joining && !id) return setup(true, PeerRoom.code(raw)
      ? 'Это ссылка на бой один на один. Вставь её в разделе «Играть онлайн».'
      : 'Проверь код. В нём 10 латинских букв и цифр.');
    if (joining && raw.includes('#watch=')) observe.checked = true;
    if (!observe.checked) store.set('nickname', name.value.trim());
    Snd.init();
    document.body.classList.add('in-league');
    net = new LeagueNet({ code:id, size, name:name.value, fighter:observe.checked ? null : fighter }, {
      state:update, second:patience, frame:receiveFrame, keys:receiveKeys,
      progress(msg) { $('lg-hold-text').textContent = msg; },
      fail(msg, full) { if (full) observe.checked = true; leave(msg); },
      wait(msg) { reset(); paused = true; hold('Связь прервалась', msg); }
    });
    hold('Собираем двор…', 'Подключаемся через PeerJS.');
    net.open();
  }
  $('lg-form').onsubmit = e => { e.preventDefault(); connect(); };
  function showInvite(raw, id) {
    code.value = id;
    observe.checked = raw.includes('#watch=');
    setup(true);
  }
  code.oninput = () => {
    const raw = code.value;
    if (!raw.includes('#')) return;
    const id = PeerRoom.code(raw, 'cup');
    if (id) showInvite(raw, id);
  };
  function joinLink() {
    const raw = location.hash;
    if (!/^#(cup|watch)=/.test(raw) || net || busy() || !INVITE_SCREENS.includes(screen()) || (screen() === 'room' && $('room-start').hidden)) return;
    name.value = store.get('nickname','');
    showInvite(raw, PeerRoom.code(raw, 'cup') || raw);
    if (observe.checked) connect();
  }
  addEventListener('hashchange', joinLink);
  addEventListener('pagehide', e => { if (!e.persisted) net?.close(); });

  function invitation(watch) {
    $('lg-url').value = PeerRoom.invitation(watch ? 'watch' : 'cup', net.code);
    $('lg-url').hidden = false;
  }
  async function share(watch) {
    invitation(watch);
    const field = $('lg-url'), how = await sendLink(field.value, watch ? 'Двор дерётся, приходи смотреть турнир:' : 'Во дворе турнир, выходи драться:');
    if (how === 'copied') $('lg-notice').textContent = watch ? 'Ссылка для зрителей скопирована.' : 'Приглашение скопировано.';
    if (how === 'manual') { field.focus(); field.select(); $('lg-notice').textContent = 'Скопируй выделенную ссылку.'; }
  }
  $('lg-url').onclick = e => e.target.select();
  $('lg-link').onclick = () => share(false);
  $('lg-watch-link').onclick = () => share(true);

  function renderTree() {
    const { tree, me } = state, root = $('lg-tree');
    const scroll = [root.scrollLeft, root.scrollTop];
    const focused = document.activeElement?.dataset.bout;
    root.replaceChildren();
    tree.rounds.forEach((round, r) => {
      const column = el('section','lg-round');
      column.style.setProperty('--span', 2 ** r);
      column.append(el('h3','',Bracket.title(round.length)));
      for (const b of round) {
        const mine = me >= 0 && b.pair.includes(me);
        const box = el('div', 'lg-match' + (mine ? ' me' : ''));
        box.id = 'lg-bout-' + b.id;
        b.pair.forEach((id,side) => {
          const p = tree.players[id], won = p && b.winner === id;
          const row = el('div','lg-player' + (p?.bot ? ' bot' : '') + (won ? ' won' : !p || b.winner !== null ? ' muted' : ''));
          if (p) row.append(portrait(p));
          row.append(el('span','', p ? p.name + (id === me ? ' (ты)' : '') : id === -1 ? 'Нет участника' : 'Ждём победителя'));
          row.append(el('b','', b.score ? b.score[side] : won ? '✓' : p?.out ? 'Вышел' : p?.away ? 'Нет сети' : b.ready[side] && b.winner === null && !b.live ? 'Готов' : ''));
          box.append(row);
        });
        if (b.live && !mine) {
          const btn = el('button','', b.paused.some(Boolean) || away(b) ? 'На паузе · Смотреть' : '● Смотреть бой');
          btn.dataset.bout = b.id;
          btn.setAttribute('aria-label', 'Смотреть бой ' + gameName(b));
          btn.onclick = () => { Snd.init(); command('watch', b.id); };
          box.append(btn);
        } else {
          const auto = b.score && b.pair.every(id => tree.players[id].bot);
          const text = auto ? 'Авторасчёт' : b.winner !== null ? (b.score ? 'Завершён' : 'Технический исход') :
            b.pair.includes(null) ? 'Ожидание' : mine ? 'Твой бой' : 'Подготовка';
          box.append(el('footer','',text));
        }
        const cell = el('div','lg-cell');
        cell.append(box); column.append(cell);
      }
      root.append(column);
    });
    root.scrollLeft = scroll[0]; root.scrollTop = scroll[1];
    if (focused) root.querySelector('[data-bout="' + focused + '"]')?.focus({ preventScroll:true });
  }
  let shownBout;
  function revealBout() {
    if (screen() !== 'league' || shownBout == null) return;
    $('lg-bout-' + shownBout).scrollIntoView({ block:'center', inline:'nearest' });
  }
  addEventListener('resize', revealBout);
  function board(changed) {
    const { tree, me, viewers, lobbyViewers } = state, started = tree.rounds.length > 0;
    const seats = tree.players.filter(Boolean).length, mine = net.myMatch, champion = tree.rounds.at(-1)?.[0].winner;
    const entering = screen() !== 'league';
    if (entering) {
      if (dialog.open) dialog.close();
      show('league');
    }
    if (entering && net.owner && !started) invitation(false);
    const audience = started ? ' · Смотрят ' + viewers : lobbyViewers == null ? '' : ' · Зрителей ' + lobbyViewers;
    $('lg-status').textContent = (net.owner ? 'Организатор' : me < 0 ? 'Зритель' : tree.players[me].name) +
      ' · ' + seats + '/' + tree.size + ' бойцов' + audience;
    $('lg-leave').textContent = net.owner ? 'Закрыть турнир' : 'Выйти';
    $('lg-number').textContent = 'Код ' + net.code;
    $('lg-link').hidden = started;
    $('lg-link').textContent = net.owner ? (canShare() ? 'Отправить ссылку игроку' : 'Копировать ссылку игрока') : 'Пригласить игроков';
    $('lg-list').hidden = started;
    $('lg-tree').hidden = !started;
    $('lg-notice').textContent = notice;
    const action = $('lg-action'), bots = $('lg-bots');
    const botCount = tree.players.filter(p => p?.bot).length;
    const humans = seats - botCount;
    bots.hidden = started || !net.owner || (!botCount && seats === tree.size);
    bots.textContent = botCount ? 'Убрать ботов' : 'Заполнить ботами';
    bots.onclick = () => command('bots', null, !botCount);
    // Прятать кнопку на время пересчёта нельзя: она потеряет фокус.
    let title, guide, target, offer = false, blocked = false;
    if (!started) {
      $('lg-list').replaceChildren(...tree.players.map((p,i) => {
        const seat = el('div', 'lg-seat' + (!p ? ' empty' : i === me ? ' me' : p.bot ? ' bot' : ''));
        if (!p) seat.textContent = (i + 1) + ' · Свободно';
        else {
          const text = el('div','');
          text.append(el('b','',p.name + (i === me ? ' (ты)' : '')), el('small','',p.away ? 'Нет связи' : CHARS[p.fighter].name));
          seat.append(portrait(p), text);
        }
        return seat;
      }));
      title = seats < tree.size ? 'Собираем участников' : 'Все места заняты';
      guide = net.owner ? 'Когда все подключатся, запусти жеребьёвку. Оставь вкладку открытой до финала.' : 'Организатор запустит жеребьёвку, когда все будут в сборе.';
      if (botCount) {
        title = 'Игроков — ' + humans + ' · Ботов — ' + botCount;
        guide = !humans ? 'Для старта нужен хотя бы один игрок.' :
          humans === 2 && me >= 0 ? 'Вы в разных половинах сетки. Если оба победите, встретитесь в финале.' :
          'До старта новые игроки могут занимать места ботов.';
      } else if (net.owner && seats < tree.size) {
        guide = 'Пригласи друзей. Свободные места можно отдать ботам.';
      }
      if (net.owner) {
        offer = true; action.textContent = 'Начать турнир';
        blocked = !humans || tree.players.some(p => !p || p.away);
        action.onclick = () => command('start');
      }
    } else {
      if (entering || changed) renderTree();
      guide = 'Выбери «Смотреть бой» под любой парой, которая уже дерётся.';
      if (champion !== null) {
        target = tree.rounds.at(-1)[0];
        title = champion < 0 ? 'Турнир окончен' : 'Чемпион двора — ' + tree.players[champion].name;
        guide = champion < 0 ? 'Чемпиона нет: финал остался без бойцов.' : champion === me && me >= 0 ? 'Двор твой! Все соперники повержены.' : 'Итоговая сетка турнира';
      } else if (mine && !mine.pair.includes(null)) {
        const other = mine.pair.find(i => i !== me);
        const ready = mine.ready[mine.pair.indexOf(me)];
        title = 'Твой соперник — ' + tree.players[other].name;
        guide = tree.players[other].bot ? 'Бот готов. Нормальная сложность, бой до двух побед в раундах.' :
          away(mine) ? 'Ждём восстановления связи.' : ready ? 'Ждём готовности соперника.' : 'Подтверди готовность. Бой до двух побед в раундах.';
        offer = true; blocked = away(mine);
        action.textContent = ready ? 'Отменить готовность' : 'В бой';
        action.onclick = () => { Snd.init(); command('ready', mine.id, !ready); };
        target = mine;
      } else title = mine ? 'Ждём соперника' : me < 0 ? 'Ты на трибуне' : 'Ты выбыл из турнира';
    }
    action.hidden = !offer; action.disabled = blocked;
    $('lg-title').textContent = title;
    $('lg-guide').textContent = guide;
    patience();
    // У ожидающего финалиста номер пары не меняется, когда появляется соперник.
    const moved = shownBout !== target?.id;
    shownBout = target?.id;
    if (entering || moved) revealBout();
    if (entering) {
      const first = !action.hidden && !action.disabled ? action : started ? $('lg-watch-link') : $('lg-link');
      first.focus({preventScroll:true});
    }
  }
  function rIndex(m) { return state.tree.rounds.findIndex(r => r.includes(m)); }

  function update(next) {
    // При подключении очередного зрителя сохраняем текущие кнопки и прокрутку.
    const changed = !state || JSON.stringify(state.tree) !== JSON.stringify(next.tree);
    if (state && !state.tree.rounds.length && next.tree.rounds.length) $('lg-url').hidden = true;
    const due = state && !(active?.side >= 0) && matches().find(m => m.winner === null && !m.live && m.pair.includes(state.me) && !m.pair.includes(null));
    state = next;
    const settled = due && matches().find(m => m.id === due.id);
    if (settled && settled.winner !== null) late = notice = settled.winner === state.me ? 'Победа без боя.' : 'Время вышло. Тебе засчитано техническое поражение.';
    if (Number.isFinite(next.now)) skew = Date.now() - next.now;
    protectOnlineGame(net.exitRisk);
    const mine = net.myMatch;
    const bout = mine?.live ? mine : matches().find(m => m.id === state.watching && m.live);
    if (active && active.id !== bout?.id) {
      if (dialog.open) dialog.close();
      const last = matches().find(m => m.id === active.id);
      if (last.winner !== null) {
        const round = Bracket.title(state.tree.rounds[rIndex(last)].length);
        notice = last.winner < 0 ? 'Бой завершён без победителя.' :
          round + ' · ' + gameName(last) + (last.score ? ' · ' + last.score.join(' : ') :
            ' · Техническая победа — ' + state.tree.players[last.winner].name);
        Snd.play(last.winner === state.me ? 'cheer' : 'gong');
      }
      active = null; reset(); demo();
    }
    if (!bout) { if (notice !== late) notice = (late + ' ' + notice).trim(); late = ''; return board(changed); }
    const side = bout.pair.indexOf(state.me);
    const watching = side < 0;
    const fresh = !active;
    const stopped = away(bout) || bout.paused.some(Boolean);
    if (dialog.open && (fresh || watching || !stopped)) dialog.close();
    if (fresh) {
      const games = state.tree.rounds[rIndex(bout)].length;
      if (!watching) late = '';
      const vsBot = !watching && !!state.tree.players[bout.pair[1-side]].bot;
      active = { id:bout.id, side, vsBot, simulate:side === Bracket.hostSide(state.tree.players, bout) };
      seq = ticks = 0; lastSeq = -1; sounds = []; feed = false;
      const players = bout.pair.map(id => state.tree.players[id]);
      begin({ mode:'online', league:true, stage:Bracket.title(games), place:Bracket.place(games), watching, vsBot, names:players.map(p => p.name),
        p1:players[0].fighter, p2:players[1].fighter, local:side === 1 ? 1 : 0, remote:remoteInput });
    }
    if (fresh || paused !== stopped) reset();
    paused = G.paused = stopped;
    if (watching) {
      if (screen() !== 'spectate') show('spectate');
      patience();
      $('lg-caption').textContent = gameName(bout);
      $('lg-feed').querySelector('b').textContent = stopped ? 'Пауза' : feed ? 'В эфире' : 'Подключение';
      if (mine && !mine.pair.includes(null)) $('lg-caption').textContent += ' · Твой бой готов';
    } else if (stopped) {
      // Зрителям, вошедшим во время паузы, нужен снимок арены и счёта.
      if (active.simulate && state.stream) queueMicrotask(() => {
        if (active?.id === bout.id && paused) net.play({ ...NetFrame.capture(G,[]), still:true, id:bout.id, seq:++seq }, true);
      });
      hold('Перекур', away(bout) ? 'Ждём возвращения игрока.' : bout.paused[side] ? 'Игра на паузе.' : 'Соперник поставил бой на паузу.', bout.paused[side], true);
    } else {
      if (screen() || fresh) show(null);
      if (G.phase === 'over' && active.simulate) report();
    }
    // Свернувший игру не может защищаться: бой ждёт, пока он сам не продолжит.
    if (!watching && document.hidden && !bout.paused[side]) queueMicrotask(() => {
      if (active?.id === bout.id && document.hidden) pause();
    });
  }
  function remoteInput() {
    if (inputs.length) {
      const input = inputs.shift();
      held = input.mask;
      G.inputAck = input.seq;
    }
    return Object.fromEntries(KEYS.map((k,i) => [k, !!(held & 1 << i)]));
  }
  function receiveKeys(m) {
    if (!active || paused || active.vsBot || active.side !== 0 || !Number.isInteger(m.mask) || m.mask < 0 || m.mask >= 1024 ||
        !Number.isSafeInteger(m.seq) || m.seq <= lastSeq) return;
    lastSeq = m.seq;
    if (inputs.length >= 8) inputs.shift();
    inputs.push({mask:m.mask,seq:m.seq});
  }
  function receiveFrame(m) {
    if (!active || m.id !== active.id || active.simulate || !Number.isSafeInteger(m.seq) || m.seq <= lastSeq) return;
    lastSeq = m.seq;
    try { NetFrame.apply(G,m); }
    catch { return leave('Повреждён кадр матча. Проверьте версии игры.'); }
    if (!feed && active.side < 0 && !paused) $('lg-feed').querySelector('b').textContent = 'В эфире';
    feed = true;
  }
  function report() { net.command({ t:'result', id:active.id, score:G.f.map(f => f.wins) }); }
  function sendKeys(mask) {
    lastSent = mask;
    net.play({ t:'keys', id:active.id, mask, seq:++seq });
  }
  function step(dt) {
    if (!active || active.side < 0 || paused) return;
    ticks++;
    if (!active.simulate) {
      const keys = local();
      const mask = KEYS.reduce((v,k,i) => keys[k] ? v | (1 << i) : v, 0);
      if (mask !== lastSent) G.netView?.press(G,keys,seq+1);
      if (mask !== lastSent || ticks % 12 === 0) sendKeys(mask);
      return;
    }
    Snd.events = sounds;
    try { G.step(dt); } finally { Snd.events = null; }
    if (G.phase === 'over') { report(); return; }
    // У бота нет сетевого клиента. Кадры нужны только подписанным зрителям.
    const broadcast = ticks % 4 === 0 || sounds.length > 0;
    if (active.vsBot && !(state.stream && broadcast)) { sounds = []; return; }
    if (active.vsBot || ticks % 2 === 0) {
      const data = NetFrame.capture(G,sounds);
      if (net.play({ ...data, id:active.id, seq:++seq }, broadcast)) G.netFrames++;
      sounds = [];
    }
  }
  function pause() {
    if (!active || active.side < 0) return;
    command('pause', active.id, true);
  }
  function escape() {
    if (active?.side < 0) return command('watch', null);
    if (!active) return exit();
    if (!paused) pause();
    else if (!$('lg-resume').hidden) command('pause', active.id, false);
  }
  $('lg-resume').onclick = () => command('pause', active.id, false);
  $('lg-return').onclick = () => command('watch', null);
  const release = () => { if (active?.side === 1 && !active.vsBot) { G.netView?.reset(); sendKeys(0); } };
  addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { release(); pause(); } });
  function connection() {
    const bout = matches().find(b => b.id === active.id);
    return net.connection(bout, active.side < 0);
  }
  return { joinLink, escape, pause, step, connection, get active() { return !!net; }, get code() { return net?.code; }, get watching() { return !!net && observe.checked; } };
}
