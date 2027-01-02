// Экран комнаты и согласование состояний двух браузеров.
'use strict';
function confirmOnlineAction(question, label, action) {
  const $ = id => document.getElementById(id);
  const dialog = $('lg-dialog');
  $('lg-question').textContent = question;
  $('lg-cancel').onclick = () => dialog.close();
  $('lg-confirm').textContent = label;
  $('lg-confirm').onclick = () => { dialog.close(); action(); };
  dialog.showModal();
}

// Отсюда можно сразу уйти по ссылке друга. Бой и чужая комната сначала заканчиваются.
const INVITE_SCREENS = ['menu','room','league-setup','select','settings','honor','first','trained','cup','champ'];

function onlineMatch({ show, screen, demo, select, begin, results }) {
  const $ = id => document.getElementById(id);
  const dialog = $('lg-dialog');
  const localInput = human(SOLO);
  const valid = n => Number.isInteger(n) && n >= 0 && n < CHARS.length;
  let room, side, stage, choices, votes, holds, score, lastMask, heldMask, frames, sounds;
  let sent = 0, received = 0, inputSeq = 0, resuming = false, calmAt = 0, asked = false, warm = false, offline = '';
  const inputs = [];
  let place = Stage.PLACES[Math.random() * Stage.PLACES.length | 0];
  const resetInput = () => {
    G.netView?.reset();
    Keys.clear(); Touch.reset(); inputs.length = 0; heldMask = 0; lastMask = -1;
  };
  const remote = () => {
    if (inputs.length) {
      const input = inputs.shift();
      heldMask = input.mask;
      G.inputAck = input.seq;
    }
    return Object.fromEntries(KEYS.map((k, i) => [k, !!(heldMask & (1 << i))]));
  };
  const guestInput = () => {
    const keys = localInput();
    const mask = KEYS.reduce((m, k, i) => keys[k] ? m | (1 << i) : m, 0);
    if (mask !== lastMask) {
      inputSeq++;
      G.netView?.press(G,keys,inputSeq);
      room.send({ t:'keys', mask, seq:inputSeq });
    }
    lastMask = mask;
  };
  // Бой оборвался сам: нажатия, начатые в нём, не должны закрыть комнату.
  const calm = () => Date.now() >= calmAt;
  // При внезапной паузе пробел для прыжка не должен нажать «Выйти».
  $('room-title').tabIndex = -1;
  function page(title, msg, section, label, action) {
    $('room-title').textContent = title;
    $('room-msg').textContent = msg;
    for (const id of ['invite','room-start','lobby']) $(id).hidden = id !== section;
    if (section === 'invite') $('lobby').hidden = false;
    $('warm-up').hidden = true;
    $('room').scrollTop = 0;
    $('leave').textContent = room ? 'Выйти' : 'В меню';
    $('room-action').hidden = !action;
    $('room-action').textContent = label || '';
    $('room-action').onclick = action ? () => { if (calm()) action(); } : null;
    show('room');
    const first = action ? 'room-action' : section === 'invite' ? 'copy' : section === 'room-start' ? 'create' : 'room-title';
    $(first).focus({ preventScroll: true });
  }
  function home(reason) {
    page('Позови собутыльника', reason || 'Создай комнату и отправь другу ссылку. Пока играете, держи вкладку открытой.', 'room-start');
  }
  function setStage(next) {
    if (stage === next) return;
    if (stage === 'fight' && dialog.open) dialog.close();
    stage = next; asked = false;
    protectOnlineGame(stage === 'fight');
  }
  // Разминка с ботом, пока друг не пришёл. Для паузы, Esc и сворачивания это обычный бой, комната ждёт рядом.
  function setWarm(on) {
    warm = on;
    $('warm-note').hidden = !on;
    $('b-quit').textContent = on ? 'Вернуться в комнату' : 'Выйти в меню';
    $('b-menu').textContent = on ? 'В комнату' : 'В меню';
  }
  function warmUp() {
    if (!room?.host || room.connected || warm || !valid(choices[0]) || !calm()) return;
    const foe = Math.floor(Math.random() * (CHARS.length - 1));
    setWarm(true); resetInput();
    begin({ mode:'solo', warm:true, place:Stage.PLACES[Math.random() * Stage.PLACES.length | 0], p1:choices[0], p2:foe + (foe >= choices[0]) });
  }
  $('warm-up').onclick = warmUp;
  function stopWarm() { setWarm(false); resetInput(); demo(); }
  function leave(reason) {
    room?.close();
    room = null;
    setWarm(false);
    setStage(null);
    resetInput();
    $('ping').textContent = '';
    $('net-hud').hidden = true;
    $('b-again').disabled = false;
    $('b-again').textContent = 'Реванш';
    if (location.hash.startsWith('#room=')) history.replaceState(null, '', location.pathname + location.search);
    if (G.o.mode !== 'demo') demo();
    if (reason) home(reason); else show('menu');
  }
  function invite(code) {
    const url = PeerRoom.invitation('room', code);
    $('room-url').value = url;
    $('room-code').textContent = code.slice(0,5) + ' ' + code.slice(5);
    $('copy').textContent = canShare() ? 'Отправить ссылку' : 'Копировать ссылку';
    const qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    const canvas = $('qr'), ctx = canvas.getContext('2d'), n = qr.getModuleCount();
    canvas.width = canvas.height = (n + 8) * 6;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#1d1118';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++)
      if (qr.isDark(y, x)) ctx.fillRect((x + 4) * 6, (y + 4) * 6, 6, 6);
    offline = '';
    if (screen() === 'select') $('sel-t').textContent = 'Выбери бойца';
    else if (!warm) lobby();
  }
  $('copy').onclick = async () => {
    const field = $('room-url'), how = await sendLink(field.value, 'Выходи во двор! Бой один на один:');
    if (how === 'copied') $('copy').textContent = 'Ссылка скопирована!';
    if (how === 'manual') {
      field.focus(); field.select();
      $('room-msg').textContent = 'Скопируй выделенную ссылку вручную.';
    }
  };
  $('room-url').onclick = e => e.target.select();
  $('create').onclick = () => open('');
  $('join').onsubmit = e => {
    e.preventDefault();
    const raw = $('code').value, code = PeerRoom.code(raw);
    if (code) open(code);
    else $('room-msg').textContent = PeerRoom.code(raw, 'cup')
      ? 'Это ссылка на турнир. Вставь её в разделе «Онлайн-турнир» → «Войти».'
      : 'Введи 10 символов кода или вставь ссылку на комнату.';
  };
  // При чужой паузе или обрыве стик и прыжок могут выбрать и нажать выход.
  $('leave').onclick = () => {
    if (!calm()) return;
    if (stage !== 'fight') return leave();
    confirmOnlineAction('Выйти из комнаты и завершить бой для обоих?', 'Выйти', () => leave());
  };

  function open(code) {
    if (room) return;
    if (location.protocol === 'file:') return home('Открой игру по ссылке на GitHub Pages. Из локального файла приглашение работать не будет.');
    Snd.init();
    side = code ? 1 : 0;
    sent = received = 0; resuming = false;
    offline = '';
    setStage('lobby'); choices = [null, null]; votes = [false,false]; holds = [false,false]; score = [0,0];
    room = new PeerRoom(code, {
      invite, message,
      progress(msg) { $('room-msg').textContent = msg; },
      ready() {
        if (stage === 'lobby' && screen() === 'select') $('sel-t').textContent = 'Выбери бойца';
        const interrupted = warm;
        offline = '';
        // Нажатия, начатые в разминке, не должны закрыть комнату.
        if (interrupted) { stopWarm(); calmAt = Date.now() + 1000; }
        if (room.host) publish(true);
        if (interrupted) {
          $('room-msg').textContent = 'Друг пришёл! ' + $('room-msg').textContent;
          $('room-title').focus({ preventScroll: true });
          Snd.play('gong');
        }
      },
      wait(msg) {
        // Комната восстанавливает регистрацию сама. Не вышло — придёт fail.
        offline = msg;
        if (warm) return;
        resetInput();
        if (stage === 'fight') G.paused = true;
        if (stage === 'lobby') {
          resuming = true;
          if (screen() === 'select') {
            $('sel-t').textContent = 'Восстанавливаем связь…';
            return;
          }
        }
        page('Восстанавливаем связь', msg);
      },
      left(reason) {
        const picking = stage === 'lobby' && screen() === 'select', fighting = stage === 'fight';
        resuming = false; offline = '';
        resetInput();
        setStage('lobby'); choices[1] = null; votes = [false,false]; holds = [false,false]; score = [0,0];
        syncVotes();
        $('ping').textContent = '';
        if (G.o.mode !== 'demo') demo();
        if (picking) { $('sel-t').textContent = reason + ' Выбери бойца'; return; }
        lobby();
        $('room-msg').textContent = reason + ' Комната открыта: можно войти по той же ссылке.';
        if (fighting) { calmAt = Date.now() + 1000; $('room-title').focus({ preventScroll: true }); }
      },
      fail(reason, retry) {
        if (code && (retry || !room.ever)) $('code').value = code;
        room = null; leave(reason);
      },
      ping(ms) { $('ping').textContent = ms + ' мс'; }
    });
    page(code ? 'Ищем двор…' : 'Создаём комнату…', code ? 'Обычно до 10 секунд. Разрешения браузера не нужны.' : 'Готовим ссылку для друга. Обычно до 10 секунд.');
    room.open();
  }
  let previousPick;
  function pick(id) {
    if (!room || stage !== 'lobby' || (id !== null && !valid(id))) return;
    if (side || !room.connected) {
      choices[side] = id;
      if (id !== null) lobby();
    }
    command({ t:'pick', id });
  }
  function choose() {
    // Пока меняем бойца, старый выбор не должен запускать бой.
    previousPick = choices[side];
    if (valid(previousPick)) pick(null);
    select('online');
  }
  function lobby() {
    if (!room.connected && (room.ever || offline)) {
      page('Восстанавливаем связь', !room.ever ? offline : valid(choices[side]) ? 'Выбор сохранён. Ждём соперника…' : 'Ждём соперника…');
      return;
    }
    for (const i of [0,1]) {
      $('p' + i).textContent = (side === i ? 'Ты' : 'Соперник') + (i ? ' · справа' : ' · слева');
      $('choice' + i).textContent = CHARS[choices[i]]?.name || 'Выбирает бойца…';
    }
    const picked = valid(choices[side]);
    if (room.host && !room.connected) {
      $('choice1').textContent = 'Ждём друга…';
      page('Ты в комнате · 1/2', 'Отправь другу ссылку или покажи QR-код. Оставь вкладку открытой.' + (picked ? '' : ' Выбери бойца, чтобы размяться с ботом.'),
        'invite', picked ? 'Сменить бойца' : 'Выбрать бойца', choose);
      $('warm-up').hidden = !picked;
      return;
    }
    const so = score[0] + score[1] ? `По боям ${score[side]} : ${score[1-side]}. ` : '';
    page('Оба на месте', so + (picked ? 'Ждём выбора соперника. Бой начнётся автоматически.' : 'Выберите бойцов. На каждом устройстве своё управление.'),
      'lobby', picked ? 'Сменить бойца' : 'Выбрать бойца', choose);
  }
  // Каждый новый бой в другом месте. Выбирает хозяин, гость получает место вместе с этапом.
  function newFight() {
    place = Stage.PLACES[(Stage.PLACES.indexOf(place) + 1) % Stage.PLACES.length];
    setStage('fight'); start();
  }
  function start() {
    resetInput(); frames = 0; sounds = [];
    $('b-again').disabled = false;
    $('b-again').textContent = 'Реванш';
    begin({ mode:'online', place, p1:choices[0], p2:choices[1], local:side, remote });
  }
  // Свернувший игру не может защищаться: бой ждёт, пока он сам не продолжит.
  function holdHidden() {
    if (document.hidden && stage === 'fight' && !holds[side]) command({ t:'pause', value:true });
  }
  function syncPause() {
    resetInput();
    G.paused = holds.some(Boolean);
    if (dialog.open && (!G.paused || holds[side])) dialog.close();
    if (!G.paused) show(null);
    else if (holds[side]) { if (screen() !== 'help') show('pause'); }
    else page('Перекур', 'Соперник поставил бой на паузу. Ждём возвращения.');
    holdHidden();
  }
  function syncVotes() {
    $('b-again').disabled = votes[side];
    $('b-again').textContent = votes[side] ? 'Ждём соперника…' : votes[1-side] ? 'Принять реванш' : 'Реванш';
  }
  function snapshot(realtime = false) {
    const frame = NetFrame.capture(G, sounds);
    frame.seq = ++sent;
    if (!realtime) frame.still = true;
    sounds = [];
    if (room.send(frame, realtime)) G.netFrames++;
  }
  // Менять этап матча может только хозяин. При переподключении повторяем его целиком.
  function publish(keepSelection = false) {
    room.send({ t:'sync', stage, place, choices, votes, holds, score, after:sent });
    if (stage === 'lobby') {
      if (!keepSelection || screen() !== 'select') lobby();
    }
    else {
      snapshot();
      if (stage === 'fight') syncPause();
      else { results(G.winner, score); syncVotes(); }
    }
  }
  function command(m, from = side) {
    if (!room?.connected) return;
    if (!room.host) { room.send(m); return; }
    if (m.t === 'pick' && stage === 'lobby' && (m.id === null || valid(m.id))) {
      choices[from] = m.id;
      if (choices.every(valid)) newFight();
      publish(from !== side || m.id === null);
    } else if (m.t === 'pause' && stage === 'fight') {
      holds[from] = !!m.value;
      snapshot();
      syncPause();
      room.send({ t:'held', holds });
    } else if (m.t === 'again' && stage === 'over') {
      votes[from] = true;
      if (votes.every(Boolean)) {
        votes = [false,false]; newFight(); publish();
      } else {
        syncVotes(); room.send({ t:'votes', votes });
      }
    } else if (m.t === 'repick' && stage === 'over') {
      setStage('lobby'); choices = [null,null]; votes = [false,false];
      demo(); publish();
    }
  }
  function again() {
    if (side && stage === 'over') { asked = votes[1] = true; syncVotes(); }
    command({ t:'again' });
  }
  function message(m) {
    if (room.host) {
      if (m.t === 'keys' && stage === 'fight' && !G.paused && Number.isInteger(m.mask) && m.mask >= 0 && m.mask < 1024) {
        if (inputs.length >= 8) inputs.shift();
        inputs.push({mask:m.mask,seq:Number.isSafeInteger(m.seq) ? m.seq : 0});
      } else command(m, 1);
      return;
    }
    if (m.t === 'sync') {
      const sameLobby = stage === 'lobby' && m.stage === 'lobby';
      const wasPicking = sameLobby && screen() === 'select';
      const localPick = choices[1], sameFight = stage === 'fight' && m.stage === 'fight';
      if (!['lobby','fight','over'].includes(m.stage) || m.choices.length !== 2 ||
          !m.choices.every(n => valid(n) || (n === null && m.stage === 'lobby'))) throw Error('sync');
      if (Number.isSafeInteger(m.after)) received = Math.max(received, m.after);
      setStage(m.stage); choices = m.choices; votes = m.votes; holds = m.holds;
      // Старая версия место и счёт не присылает.
      place = Stage.PLACES.includes(m.place) ? m.place : 'yard';
      score = Array.isArray(m.score) && m.score.length === 2 && m.score.every(n => Number.isSafeInteger(n) && n >= 0) ? m.score : [0,0];
      // Хозяин мог не получить последний выбор (или его отмену) до обрыва.
      // Сверяемся только с первым состоянием прежнего лобби после возврата.
      const resend = resuming && sameLobby && (choices[1] !== localPick || choices.every(valid));
      resuming = false;
      if (stage === 'lobby') {
        if (sameLobby) choices[1] = localPick;
        if (G.o.mode !== 'demo') demo();
        if (!wasPicking) lobby();
        if (resend) command({ t:'pick', id:localPick });
      } else {
        start();
        // Бойцы новые, а бой тот же: подсказка новичку не должна пропасть.
        if (sameFight && G.basics) G.basics.fighter = G.f[side];
        if (stage === 'fight') syncPause();
        else if (asked && !votes[1]) again(); // голос мог пропасть вместе со связью
      }
    } else if (m.t === 'held' && stage === 'fight') {
      holds = m.holds; syncPause();
    } else if (m.t === 'votes' && stage === 'over') {
      votes = m.votes; votes[1] ||= asked; syncVotes();
    } else if (m.t === 'frame' && G.o.mode === 'online') {
      if (m.seq != null) {
        if (!Number.isSafeInteger(m.seq) || m.seq <= received || (stage === 'over' && m.game[2] !== 'over')) return;
        received = m.seq;
      }
      NetFrame.apply(G, m);
      if (G.phase === 'over') { setStage('over'); results(G.winner, score); syncVotes(); }
    }
  }
  const release = () => {
    if (side && stage === 'fight' && room?.connected) {
      G.netView?.reset();
      room.send({ t:'keys', mask:0, seq:++inputSeq });
      lastMask = 0;
    }
  };
  addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { release(); holdHidden(); } });
  const joinLink = () => {
    if (!location.hash.startsWith('#room=') || room || !INVITE_SCREENS.includes(screen())) return;
    const code = PeerRoom.code(location.hash);
    if (code) open(code); else home('Ссылка повреждена. Попроси новое приглашение.');
  };
  addEventListener('hashchange', joinLink);
  addEventListener('pagehide', e => { if (!e.persisted) room?.close(); });
  return {
    home, leave, joinLink, pick,
    escape() { if (calm()) leave(); },
    back() { if (valid(previousPick)) pick(previousPick); else lobby(); },
    get active() { return !!room && !warm; }, get warm() { return warm; },
    cool() {
      stopWarm(); lobby();
      calmAt = Date.now() + 700; // второй щелчок по «В комнату» попал бы в «Выйти»
    }, get code() { return room?.code; },
    get fighting() { return stage === 'fight'; },
    connection() { return { label:'До соперника', quality:room?.channel?.quality }; },
    again,
    repick() { if (warm) { stopWarm(); choose(); } else command({ t:'repick' }); },
    pause(value) { command({ t:'pause', value }); },
    step(dt) {
      if (!room?.connected || stage !== 'fight' || G.paused) return;
      if (!room.host) { guestInput(); return; }
      Snd.events = sounds;
      try { G.step(dt); } finally { Snd.events = null; }
      if (G.phase === 'over') { score[G.f.indexOf(G.winner)]++; setStage('over'); publish(); }
      else if (++frames % 2 === 0) snapshot(true);
    }
  };
}
