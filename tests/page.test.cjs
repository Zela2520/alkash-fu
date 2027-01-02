const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { version } = require('../scripts/versions.cjs');
const path = require('node:path');

const root = path.join(__dirname, '..'), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('Все подключённые файлы есть в проекте', () => {
  const files = [...html.matchAll(/(?:src|href)="(js\/[^"?]+)(?:\?[^"]*)?"/g)].map(m => m[1]);
  assert.ok(files.length > 20);
  for (const f of files) assert.ok(fs.existsSync(path.join(root, f)), f);
});

test('Ссылки на скрипты и стили соответствуют содержимому опубликованных файлов', () => {
  for (const page of ['index.html', 'studio.html']) {
    const source = fs.readFileSync(path.join(root, page), 'utf8');
    assert.match(source, /<link rel="icon" href="[^"]+"/, page + ' запрашивает отсутствующий favicon.ico');
    const assets = [...source.matchAll(/(?:src|href)="(js\/[^"?]+)([^"]*)"/g)];
    assert.ok(assets.length > 0, page);
    for (const [, file, query] of assets) {
      assert.equal(query, '?v=' + version(file), page + ' → ' + file + '. Запусти node scripts/versions.cjs');
    }
  }
});

// страница загружается: failed — скрипт не пришёл
function visit(session, failed, storage = true) {
  const guard = html.match(/<script id="guard">([\s\S]*?)<\/script>/)[1], on = {}, broken = { hidden: true }; let reloads = 0;
  const sessionStorage = { getItem: k => session[k] ?? null, setItem: (k, v) => { if (!storage) throw Error('запрещено'); session[k] = v; }, removeItem: k => { delete session[k]; } };
  vm.runInNewContext(guard, { addEventListener: (type, f) => { on[type] = f; }, sessionStorage, location: { reload: () => reloads++ }, document: { getElementById: () => broken } });
  if (failed) on.error({ target: { tagName: failed } });
  on.load({});
  return { reloads, shown: !broken.hidden };
}

test('Потерянный скрипт: одна перезагрузка, потом сообщение', () => {
  const session = {};
  assert.deepEqual(visit(session, 'SCRIPT'), { reloads: 1, shown: false });
  assert.deepEqual(visit(session, 'SCRIPT'), { reloads: 0, shown: true });
  assert.deepEqual(visit(session, null), { reloads: 0, shown: false });
  assert.deepEqual(visit(session, 'SCRIPT'), { reloads: 1, shown: false }, 'после удачной загрузки попытка снова есть');
});

test('Без хранилища нет бесконечной перезагрузки, картинки и шрифты не мешают', () => {
  assert.deepEqual(visit({}, 'SCRIPT', false), { reloads: 0, shown: true });
  assert.deepEqual(visit({}, 'IMG'), { reloads: 0, shown: false });
});

test('Справка: главное раскрыто, остальное свёрнуто под заголовками', () => {
  const ui = fs.readFileSync(path.join(root, 'js/ui.js'), 'utf8');
  const T = vm.runInNewContext(`(${ui.match(/const T = (\(h, rows, open\) => `.*?`), k = /)[1]})`);
  assert.match(T('Геймпад', [['a', 'b']]), /^<details><summary>.*Геймпад.*<\/summary><p>/); assert.match(T('Главное', [['a', 'b']], true), /^<details open>/);
  for (const name of ['deskKeys', 'padKeys']) { const body = ui.slice(ui.indexOf(`const ${name} =`), ui.indexOf('helpRest()', ui.indexOf(`const ${name} =`))); assert.equal(body.match(/\]\], true\)/g).length, 2, name); }
});

test('У каждого экрана есть имя для программ чтения: заголовок или подпись', () => {
  const screens = [...html.matchAll(/<section class="screen[^"]*" id="([\w-]+)"([^>]*>[\s\S]*?)<\/section>/g)];
  assert.ok(screens.length > 8);
  for (const [, id, body] of screens) assert.match(body, /<h[12][\s>]|^ aria-label="[^"]+"/, id);
  assert.match(html, /<h2 id="sel-t" aria-live="polite">/);
});

function keyboard() {
  const ui = fs.readFileSync(path.join(root, 'js/ui.js'), 'utf8');
  const handlers = ui.slice(ui.indexOf("addEventListener('keydown'"), ui.indexOf("addEventListener('keyup'"));
  const app = {
    cur: 'select', document: { activeElement: {} }, $: () => ({ hidden:true }), league: {},
    addEventListener(type, handler) { app.keydown = handler; },
    back() { app.cur = 'room'; }, online: { escape() { app.cur = 'menu'; } },
    pause() { app.cur = 'pause'; }, resume() { app.cur = null; }
  };
  vm.runInNewContext(handlers, app);
  return app;
}

test('Удержание Escape не закрывает комнату после выбора и не снимает паузу', () => {
  const app = keyboard();
  const esc = repeat => app.keydown({ code:'Escape', repeat, target:{}, preventDefault() {} });
  esc(false); esc(true);
  assert.equal(app.cur, 'room');
  esc(false);
  assert.equal(app.cur, 'menu');
  app.cur = 'room'; app.online.fighting = true;
  esc(false);
  assert.equal(app.cur, 'room', 'пауза соперника или переподключение');
  app.cur = null;
  esc(false); esc(true);
  assert.equal(app.cur, 'pause');
  esc(false);
  assert.equal(app.cur, null);
});

test('Удержание Enter не подтверждает второй выбор, отдельные нажатия и управление работают', () => {
  const app = keyboard();
  function enter(code, repeat, tagName = 'BUTTON') {
    let blocked = false;
    app.keydown({ code, key:'Enter', repeat, target:{ tagName }, preventDefault() { blocked = true; } });
    return blocked;
  }
  for (const code of ['Enter','NumpadEnter']) {
    assert.equal(enter(code, false), false);
    assert.equal(enter(code, true), true, 'не выбираем бойца за второго игрока');
    assert.equal(enter(code, false), false, 'можно выбрать того же бойца отдельно');
    app.cur = 'room';
    assert.equal(enter(code, true, 'INPUT'), true, 'не отправляем форму повторно');
    app.cur = 'select';
  }
  app.cur = null;
  app.Training = { active:false };
  app.Keys = new Set();
  app.Keys.press = code => app.Keys.add(code);
  app.Binds = { to:code => code };
  enter('Enter', true, 'BODY');
  assert.ok(app.Keys.has('Enter'), 'в бою Enter остаётся действием второго игрока');
});

test('Движение с клавиатуры не выбирает выход при паузе соперника, навигация геймпадом остаётся', () => {
  const app = keyboard();
  let selected = false;
  const exit = { offsetParent:true, focus() { selected = true; } };
  app.cur = 'room'; app.online.fighting = true;
  app.$ = () => ({ hidden:true, querySelectorAll: () => [exit] });
  app.Stray = {}; app.Pads = { on:false }; app.Snd = { play() {} };
  const key = code => app.keydown({ code, target:{}, preventDefault() {} });
  key('KeyD'); key('ArrowRight');
  assert.equal(selected, false);
  app.Pads.on = true;
  key('ArrowRight');
  assert.equal(selected, true);
});

test('Версия страницы для приглашений меняется вместе с разметкой и адресами скриптов', () => {
  const { pageVersion } = require('../scripts/versions.cjs');
  const id = html.match(/<html [^>]*data-build="([a-f0-9]{12})"/)?.[1];
  assert.ok(id, 'В приглашениях нужна версия страницы');
  assert.equal(id, pageVersion(html), 'Запусти node scripts/versions.cjs');
  assert.notEqual(id, pageVersion(html.replace('js/league.js?', 'js/league.js?new=1&')));
  assert.notEqual(id, pageVersion(html.replace('<title>', '<title>Новая ')));
});

function diagnostics(extra = {}) {
  const ui = fs.readFileSync(path.join(root, 'js/ui.js'), 'utf8');
  const panel = ui.slice(ui.indexOf('let sample,'), ui.indexOf('const loop = now'));
  const elements = {}, events = {};
  const $ = id => elements[id] ||= { dataset:{}, setAttribute() {} };
  const G = { o:{}, local:1, netFrames:0 };
  const document = { hidden:false, addEventListener(type, fn) { events[type] = fn; } };
  const online = { connection: () => ({ label:'До соперника', quality:{ stats: () => ({grade:'good',rtt:35,...extra}) } }) };
  const draw = vm.runInNewContext(panel + '\nshowRates', { G, $, document, online, league:online });
  const summary = () => $('net-summary').textContent;
  return { draw, summary, $, G, document, events };
}

test('Диагностика отличает сон вкладки от настоящих 2 FPS и считает новые пакеты с момента возврата', () => {
  const { draw, summary, $, G, document, events } = diagnostics();
  draw(100);
  draw(600); draw(1100);
  assert.match(summary(), /2 FPS/);
  assert.match($('net-tip').textContent, /Низкий FPS/);
  $('net-toggle').blur = () => {};
  $('net-toggle').onclick();
  G.netFrames += 30;
  draw(61100);
  assert.doesNotMatch(summary(), /FPS|\/с/);
  assert.doesNotMatch($('net-tip').textContent, /Низкий FPS/);
  assert.equal($('net-details').hidden, false, 'панель остаётся раскрыта');
  document.hidden = true;
  events.visibilitychange?.();
  G.netFrames += 45;
  draw(62600);
  document.hidden = false;
  events.visibilitychange?.();
  draw(64100);
  assert.doesNotMatch(summary(), /FPS|\/с/);
  for (let i=1; i<=60; i++) {
    if (i%2 === 0) G.netFrames++;
    draw(64100 + i * 1000 / 60);
  }
  assert.match(summary(), /60 FPS · ↓30\/с/);
});

function frameRateTest(watching = false) {
  const panel = diagnostics();
  panel.G.local = watching ? 0 : 1;
  panel.G.o = { watching, league:watching };
  let now = 100;
  panel.draw(now);
  function second(frames, fps = 60) {
    panel.G.netFrames += frames;
    for (let i=1; i<=fps; i++) panel.draw(now + i*1000/fps);
    now += 1000;
    return panel.$('net-grade').textContent;
  }
  return { ...panel, second };
}

test('Рабочий пинг без кадров боя не даёт зелёную оценку гостю и зрителю', () => {
  for (const watching of [false,true]) {
    const { $, G, second, summary } = frameRateTest(watching);
    second(30);
    assert.equal($('net-hud').dataset.grade, 'good');
    second(0);
    assert.match(summary(), /35 мс · 60 FPS · ↓0\/с/);
    assert.equal($('net-hud').dataset.grade, 'bad');
    assert.equal($('net-grade').textContent, 'Нет кадров боя');
    second(15);
    assert.equal($('net-hud').dataset.grade, 'good');
    G.paused = true;
    second(0);
    assert.equal($('net-hud').dataset.grade, 'good', 'пауза не является обрывом');
  }
});

test('Диагностика замечает редкие обновления у гостя и зрителя при хорошем пинге', () => {
  for (const watching of [false,true]) {
    const { $, second, summary } = frameRateTest(watching);
    assert.equal(second(2), 'Хорошая связь', 'разового провала недостаточно');
    assert.equal(second(3), 'Мало кадров боя');
    assert.match(summary(), /60 FPS · ↓3\/с/);
    assert.equal($('net-hud').dataset.grade, 'bad');
    assert.match($('net-tip').textContent, watching ? /Трансляция обновляется редко/ : /↑/);
    assert.equal(second(9), 'Хорошая связь');
    assert.equal($('net-hud').dataset.grade, 'good');
    assert.equal(second(0), 'Нет кадров боя');
    assert.equal(second(2), 'Мало кадров боя');
    assert.equal(second(30), 'Хорошая связь');
  }
});

test('Редкие кадры не смешиваются с паузой, сном, низким FPS и отправкой', () => {
  const { G, $, events, second } = frameRateTest();
  second(2);
  events.visibilitychange();
  assert.equal(second(2), 'Хорошая связь');
  second(2);
  G.paused = true;
  second(0);
  assert.equal(second(0), 'Хорошая связь');
  G.paused = false;
  assert.equal(second(0), 'Хорошая связь', 'после снятия паузы начинаем новый замер');
  second(2, 2);
  assert.equal(second(2, 2), 'Хорошая связь');
  assert.match($('net-tip').textContent, /Низкий FPS/);
  G.local = 0;
  second(2);
  assert.equal(second(2), 'Хорошая связь');
  G.local = 1;
  G.o.vsBot = true;
  second(2);
  assert.equal(second(2), 'Хорошая связь');
});

test('Диагностика поясняет, почему при потерях на быстром канале бой продолжает обновляться', () => {
  const { draw, $, G } = diagnostics({ fallback:true, grade:'bad', mode:1, loss:100 });
  draw(100);
  G.netFrames += 29;
  for (let i=1; i<=60; i++) draw(100 + i*1000/60);
  assert.match($('net-tip').textContent, /надёжн/);
  assert.equal($('net-loss').textContent, '100%');
});

function pausedLeague() {
  const elements = {};
  const commands = [], clock = { now:0 };
  let cur, focused, hooks;
  const get = id => elements[id] ||= {
    value:'', querySelectorAll:() => [], setAttribute() {}, focus() { focused = id; }
  };
  const doc = { getElementById:get, addEventListener() {}, body:{classList:{add() {}}} };
  const bout = {id:0, pair:[0,1], live:true, paused:[false,false]};
  const state = {me:0, tree:{players:[{},{}], rounds:[[bout]]}};
  const noop = () => {};
  const app = {
    document:doc, addEventListener:noop, location:{protocol:'https:'}, human:noop, SOLO:{},
    Snd:{init:noop}, store:{set:noop}, G:{}, Touch:{reset:noop}, Keys:{clear:noop},
    Date:{ now:() => clock.now }, protectOnlineGame:noop,
    LeagueNet:class {
      constructor(profile, handlers) { hooks = handlers; this.myMatch = bout; }
      open() {}
      command(m) { commands.push(m); }
    }
  };
  for (const file of ['match','bracket','league']) vm.runInNewContext(fs.readFileSync(path.join(root,'js',file+'.js'),'utf8'), app);
  app.leagueUI({ screen:()=>cur, begin:noop, show(id) {
    cur = id;
    if (cur === 'league-hold') get(get('lg-resume').hidden ? 'lg-stop' : 'lg-resume').focus();
  }});
  get('lg-form').onsubmit({ preventDefault:noop });
  hooks.state(state);
  const dialog = get('lg-dialog');
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; };
  return {get, hooks, state, bout, dialog, commands, clock, focus:()=>focused, screen:()=>cur, open(id) { cur = id; }};
}

test('Пауза соперника и обрыв в турнире не подставляют под пробел сдачу или выход', () => {
  const {get, hooks, state, bout, focus} = pausedLeague();
  bout.paused[1] = true; hooks.state(state);
  assert.equal(focus(), 'lg-hold-title');
  assert.equal(get(focus()).tabIndex, -1);
  get('lg-stop').focus();
  hooks.state(state);
  assert.equal(focus(), 'lg-stop', 'вход зрителя не мешает навигации по Tab');
  hooks.wait('Связь потеряна');
  assert.equal(focus(), 'lg-hold-title');
  bout.paused = [true,false]; hooks.state(state);
  assert.equal(focus(), 'lg-resume', 'свою паузу можно снять с клавиатуры');
  hooks.wait('Связь потеряна');
  assert.equal(focus(), 'lg-hold-title');
});

test('При чужой паузе в турнире движение с клавиатуры не выбирает сдачу', () => {
  const app = keyboard();
  let selected = false, hidden = true;
  const stop = { offsetParent:true, focus() { selected = true; } };
  app.cur = 'league-hold';
  app.$ = () => ({ hidden, querySelectorAll: () => [stop] });
  app.Stray = {}; app.Pads = { on:false }; app.Snd = { play() {} };
  const key = () => app.keydown({ code:'KeyD', target:{}, preventDefault() {} });
  key(); assert.equal(selected, false);
  app.Pads.on = true;
  key(); assert.equal(selected, true);
  selected = hidden = app.Pads.on = false;
  key(); assert.equal(selected, true, 'на своей паузе навигация доступна');
});

test('Диагностика открывается и закрывается с клавиатуры, но не перехватывает прыжок после клика', () => {
  const {draw,$} = diagnostics();
  draw(100);
  const toggle = $('net-toggle'), details = $('net-details');
  let focused = true;
  toggle.blur = () => { focused = false; };
  toggle.onclick({detail:0});
  assert.equal(details.hidden, false);
  assert.equal(focused, true, 'повторный Enter должен дойти до кнопки');
  toggle.onclick({detail:0});
  assert.equal(details.hidden, true);
  assert.equal(focused, false, 'после закрытия управление возвращается в бой');
  focused = true;
  toggle.onclick({detail:1});
  assert.equal(details.hidden, false);
  assert.equal(focused, false);
});

test('Удержание Enter на диагностике не сворачивает её, движение возвращает ввод в бой', () => {
  const app = keyboard();
  let focused = true;
  const toggle = { blur() { focused = false; } };
  app.$ = id => id === 'net-toggle' ? toggle : {hidden:true};
  app.cur = null;
  app.Training = {active:false};
  const inputs = [];
  app.Keys = {press:k=>inputs.push(k)};
  app.Binds = {to:k=>k};
  const press = (code, repeat) => {
    let blocked = false;
    app.keydown({ target:toggle, code, repeat, preventDefault() { blocked = true; } });
    return blocked;
  };
  for (const code of ['Enter','NumpadEnter','Space']) {
    assert.equal(press(code, false), false);
    assert.equal(press(code, true), true);
  }
  assert.equal(focused, true);
  press('KeyD', false);
  assert.equal(focused, false);
  assert.deepEqual(inputs, ['KeyD']);
});

test('В названии кнопки диагностики нет двойного объявления ожидания или обрыва', () => {
  for (const [grade, label] of [['wait','Замеряем…'],['down','Нет ответа']]) {
    const {draw,$,G,summary} = diagnostics({grade, rtt:null});
    let text;
    $('net-toggle').setAttribute = (name, value) => { if (name === 'aria-label') text = value; };
    G.o.stage = 'Финал';
    draw(100);
    assert.equal(text.split(label).length, 2);
    assert.match(text, /Финал/);
    assert.equal(summary(), 'Финал · ' + label);
  }
});

test('Снятие паузы соперником возвращает управление из окна сдачи в финал', () => {
  const {get, hooks, state, bout, dialog, screen} = pausedLeague();
  bout.paused[1] = true; hooks.state(state);
  get('lg-stop').onclick();
  assert.equal(dialog.open, true);
  hooks.state(state);
  assert.equal(dialog.open, true, 'обновление числа зрителей не отменяет выбор');
  bout.paused[1] = false; hooks.state(state);
  assert.equal(screen(), null);
  assert.equal(dialog.open, false, 'бой уже идёт');
});

test('Долгая пауза соперника: отсчёт, затем «Забрать победу», фокус остаётся на месте', () => {
  const {get, hooks, state, bout, dialog, focus, commands, clock} = pausedLeague();
  bout.paused[1] = true; bout.held = [0, 0]; bout.since = 5000; clock.now = 105000; state.now = 5000;
  hooks.state(state);
  assert.match(get('lg-hold-wait').textContent, /Через 1:30/);
  assert.equal(get('lg-keys').hidden, false);
  assert.equal(get('lg-claim').hidden, true);
  clock.now += 89000; hooks.second();
  assert.match(get('lg-hold-wait').textContent, /Через 0:01/);
  assert.equal(get('lg-claim').hidden, true);
  clock.now += 1000; hooks.second();
  assert.equal(get('lg-claim').hidden, false, 'часы сверены с организатором, а не с устройством');
  assert.equal(focus(), 'lg-hold-title');
  get('lg-claim').onclick();
  assert.equal(commands.length, 0, 'случайное нажатие не завершает бой');
  assert.equal(dialog.open, true);
  get('lg-confirm').onclick();
  assert.deepEqual({ ...commands.at(-1) }, { t:'claim', id:0, value:undefined });
  hooks.wait('Связь потеряна');
  assert.equal(get('lg-claim').hidden, true, 'без связи победу не забрать');
  assert.equal(get('lg-keys').hidden, true, 'справка нужна только на паузе боя');
  assert.equal(get('lg-hold-wait').textContent, '');
});

test('Потеря связи соперником закрывает вопрос о победе', () => {
  const {get, hooks, state, bout, dialog, focus, clock} = pausedLeague();
  bout.paused[1] = true; bout.held = [0,0]; bout.since = 1; clock.now = state.now = 100000;
  hooks.state(state);
  get('lg-claim').onclick();
  assert.equal(dialog.open, true);
  state.tree.players[1].away = true; hooks.state(state);
  assert.equal(dialog.open, false);
  assert.equal(get('lg-claim').hidden, true);
  assert.equal(focus(), 'lg-hold-title');
  // Вопрос о сдаче от этого не зависит.
  get('lg-stop').onclick(); hooks.second();
  assert.equal(dialog.open, true);
});

test('Видно, когда застрявший бой закроется сам', () => {
  for (const bot of [false, true]) {
    const {get, hooks, state, bout, clock} = pausedLeague();
    state.tree.players[1].bot = bot;
    bout.paused = [true, !bot]; bout.due = 184000; clock.now = 105000; state.now = 5000;
    hooks.state(state);
    assert.equal(get('lg-hold-wait').textContent, 'Через 2:59 ' + (bot ? 'победа достанется боту.' : 'обоим засчитают поражение.'));
    assert.equal(get('lg-claim').hidden, true);
  }
});

test('На своей паузе видно, когда соперник сможет забрать победу, с ботом срока нет', () => {
  for (const bot of [false, true]) {
    const {get, hooks, state, bout, clock} = pausedLeague();
    state.tree.players[1].bot = bot;
    bout.paused[0] = true; bout.held = [20000, 0]; bout.since = 25000; clock.now = state.now = 35000;
    hooks.state(state);
    assert.equal(get('lg-hold-wait').textContent, bot ? '' : 'Через 1:00 соперник сможет забрать победу.');
    assert.equal(get('lg-claim').hidden, true);
  }
});

test('Справка на паузе турнира не закрывается от обновления сетки, но уступает бою', () => {
  const {get, hooks, state, bout, focus, screen, open} = pausedLeague();
  bout.paused[0] = true; hooks.state(state);
  open('help'); get('b-hback').focus();
  bout.paused[1] = true; hooks.state(state);
  assert.equal(screen(), 'help');
  assert.equal(focus(), 'b-hback');
  bout.paused = [false,false]; hooks.state(state);
  assert.equal(screen(), null);
});

test('Escape в справке турнира закрывает справку, а не снимает паузу', () => {
  const app = keyboard();
  let resumed = false, closed = false;
  app.cur = 'help'; app.league = { active:true, escape() { resumed = true; } };
  app.closeHelp = () => { closed = true; };
  app.keydown({ code:'Escape', target:{}, preventDefault() {} });
  assert.deepEqual([resumed, closed], [false, true]);
});

test('Подпись кнопки не слипается с пояснением, заголовок комнаты читается с сообщением', () => {
  assert.doesNotMatch(html, /[^\s>]<small/);
  assert.match(html, /<h2 id="room-title" aria-describedby="room-msg">/);
});

test('При обрыве и восстановлении связи в турнире не остаётся устаревшее подтверждение', () => {
  const {get, hooks, state, bout, dialog} = pausedLeague();
  bout.paused[1] = true; hooks.state(state);
  get('lg-stop').onclick();
  hooks.wait('Связь потеряна');
  assert.equal(dialog.open, false, 'сдача во время обрыва недоступна');
  get('lg-stop').onclick();
  assert.equal(dialog.open, true);
  hooks.state(state);
  assert.equal(dialog.open, false, 'вернулась пауза, прежнее окно выхода больше не нужно');
});

test('В диагностике отличим запасной узел от обычного соединения', () => {
  const panel = diagnostics({ relay:true });
  panel.draw(100);
  assert.equal(panel.$('net-route').textContent, 'До соперника через узел');
  const direct = diagnostics();
  direct.draw(100);
  assert.equal(direct.$('net-route').textContent, 'До соперника');
});

test('Карточка ссылки: название, описание и картинка 1200×630 лежат рядом со страницей', () => {
  const og = Object.fromEntries([...html.matchAll(/<meta (?:property|name)="((?:og|twitter):[^"]+|description)" content="([^"]+)">/g)].map(m => [m[1], m[2]]));
  for (const k of ['description', 'og:title', 'og:description', 'og:image:alt', 'og:type']) assert.ok(og[k], k);
  assert.equal(og['twitter:card'], 'summary_large_image');
  const site = 'https://zela2520.github.io/alkash-fu/';
  assert.equal(og['og:url'], undefined, 'главный адрес без кода комнаты увёл бы из приглашения в меню');
  assert.ok(og['og:image'].startsWith(site), 'мессенджеру нужен полный адрес');
  const jpg = fs.readFileSync(path.join(root, og['og:image'].slice(site.length).split('?')[0]));
  assert.ok(jpg.length < 300e3, 'тяжёлую картинку мессенджеры не берут');
  let i = 2; while (![0xc0, 0xc2].includes(jpg[i + 1])) i += 2 + jpg.readUInt16BE(i + 2);
  assert.deepEqual([jpg.readUInt16BE(i + 7), jpg.readUInt16BE(i + 5)].map(String), [og['og:image:width'], og['og:image:height']]);
  assert.deepEqual([og['og:image:width'], og['og:image:height']], ['1200', '630']);
});

test('Зависший сервер шрифтов не держит пустой экран', () => {
  for (const page of ['index.html', 'studio.html']) {
    const source = fs.readFileSync(path.join(root, page), 'utf8');
    const outside = [...source.matchAll(/<link [^>]*href="https:[^>]*rel="stylesheet"[^>]*>/g)].map(m => m[0]);
    assert.equal(outside.length, 1, page);
    assert.match(outside[0], /media="print" onload="this\.media='all'"/, page);
  }
});

test('Вывески перерисовываются, когда шрифты пришли, даже с опозданием', () => {
  const code = fs.readFileSync(path.join(root, 'js/ui.js'), 'utf8').match(/const signs = [\s\S]*?\n(?=  let prev)/)[0];
  for (const late of [false, true]) {
    const asked = [], link = { media: late ? 'print' : 'all', addEventListener: (type, f) => { link[type] = f; } };
    vm.runInNewContext(code, { $: () => link, document: { fonts: { load: f => { asked.push(f); return Promise.resolve([]); } } }, Stage: {}, layer: () => 1, Promise });
    assert.equal(asked.length, late ? 0 : 2);
    if (late) { link.load(); assert.equal(asked.length, 2); }
  }
});

test('За одной клавиатурой счёт встреч копится через реванш и смену бойцов, с новым входом из меню с нуля', () => {
  const ui = fs.readFileSync(path.join(root, 'js/ui.js'), 'utf8');
  const elements = {}, $ = id => elements[id] ||= {};
  const stats = { drunk: 0, piss: 0, hits: 0, dmg: 0, combo: 0, smashed: 0 }, f = [0, 1].map(side => ({ side, wins: side, stats, ch: { name: 'Боец ' + side } }));
  const context = vm.createContext({ $, G: { f, o: { mode: 'duo' } }, go: x => x, openSelect() {}, show() {}, onward: null, Math });
  const entry = ui.match(/\$\('b-duo'\)\.onclick = [^\n]*/)[0], body = ui.match(/  let evening[\s\S]*?\n  const results = [\s\S]*?\n  };/)?.[0];
  assert.ok(body, 'счёт вечера рядом с итогом');
  const results = vm.runInContext(body + entry + '\nresults', context);
  const row = () => $('sum').innerHTML.match(/Победы в боях<\/span><b>(\d+)<\/b><b>(\d+)/)?.slice(1).map(Number);
  results(f[0]); assert.equal(row(), undefined, 'после первого боя строка лишняя');
  results(f[1]); assert.deepEqual(row(), [1, 1]);
  results(f[1]); assert.deepEqual(row(), [1, 2]);
  $('b-duo').onclick(); results(f[1]); assert.equal(row(), undefined);
  results(f[1]); assert.deepEqual(row(), [0, 2]);
  context.G.o.mode = 'solo'; context.G.o.onDecided = () => ({ level: null }); context.last = {}; context.advice = () => ''; context.habit = () => '';
  results(f[0]); assert.equal(row(), undefined, 'с ботом счёта нет');
});

test('Enter и кнопка геймпада, которыми добивали соперника, не проскакивают итог', () => {
  const ui = fs.readFileSync(path.join(root, 'js/ui.js'), 'utf8'), code = ui.match(/  const hasty = [^\n]*\n[^\n]*/)?.[0];
  assert.ok(code);
  const button = () => { const b = { closest: () => b }; return b; }, doc = { activeElement: button() };
  const clock = { now: 1000 }, app = { cur: 'over', document: doc, Date: { now: () => clock.now }, addEventListener: (t, f) => { app.key = f; } };
  const hasty = vm.runInNewContext(fs.readFileSync(path.join(root, 'js/stray.js'), 'utf8') + 'Stray.hold();' + code + '\nhasty', app);
  const enter = () => { let stopped = false; app.key({ code: 'Enter', preventDefault() {}, stopImmediatePropagation() { stopped = true; } }); return stopped; };
  for (let i = 0; i < 12; i++) { clock.now += 200; assert.equal(i % 2 ? enter() : hasty(), true); }
  clock.now += 800; assert.equal(enter(), false); assert.equal(hasty(), false);
  doc.activeElement = button(); clock.now += 200; assert.equal(enter(), true, 'двойной Enter не выбирает первую кнопку нового экрана');
  clock.now += 500; assert.equal(enter(), false);
  app.cur = null; assert.equal(enter(), false, 'в бою Enter — это выпить');
  assert.match(ui, /if \(k === 'ok'\) \{ if \(hasty\(\)\) return;/);
});

test('«Назад» при выборе соперника снимает своего бойца, второе нажатие ведёт в меню', () => {
  const code = fs.readFileSync(path.join(root, 'js/ui.js'), 'utf8').match(/  const back = [\s\S]*?\n  \};\n/)[0];
  for (const mode of ['solo', 'duo']) {
    const log = [], cards = { scrollTop: 140 }, el = { cards, c3: { focus: () => log.push('фокус c3') } };
    const ctx = { mode, picks: [3], online: { active: false, back: () => log.push('комната') }, $: id => el[id], show: id => log.push(id) };
    ctx.openSelect = m => { ctx.picks = []; cards.scrollTop = 0; log.push('выбор ' + m); };
    vm.createContext(ctx); vm.runInContext(code + 'globalThis.back = back;', ctx);
    ctx.back(); assert.deepEqual(log, ['выбор ' + mode, 'фокус c3']); assert.equal(cards.scrollTop, 140, 'список не прыгает');
    ctx.back(); assert.equal(log.at(-1), 'menu');
    ctx.picks = [3]; ctx.mode = 'online'; ctx.online.active = true; ctx.back(); assert.equal(log.at(-1), 'комната');
  }
});
