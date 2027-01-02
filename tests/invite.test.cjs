const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '../js', name), 'utf8');
function room(screen) {
  const match = read('match.js'), opened = [];
  const body = match.match(/  const joinLink = [\s\S]*?\n  };/)[0], list = match.match(/const INVITE_SCREENS = .*;/)?.[0];
  assert.ok(list, 'список экранов, с которых можно уйти по ссылке');
  const app = { location: { hash: '#room=ABCDEFGHJK' }, room: null, cur: screen, screen: () => app.cur, PeerRoom: { code: () => 'ABCDEFGHJK' }, open: code => opened.push(code), home() {} };
  const join = vm.runInNewContext(list + body + 'joinLink', app);
  return { app, join, opened };
}

test('Ссылка друга открывается с экранов меню, но не обрывает бой', () => {
  for (const screen of ['menu', 'select', 'settings', 'first', 'cup', 'honor']) { const r = room(screen); r.join(); assert.equal(r.opened.length, 1, screen); }
  for (const screen of [null, 'pause', 'over', 'league', 'league-hold']) { const r = room(screen); r.join(); assert.equal(r.opened.length, 0, String(screen)); }
});

test('Ссылка, пришедшая посреди боя или чужой комнаты, срабатывает один раз при выходе в меню', () => {
  const code = read('ui.js').match(/  \/\/ --- приглашение посреди боя ---\n([\s\S]*?)\n  \/\/ ---/)?.[1], list = read('match.js').match(/const INVITE_SCREENS = .*;/)[0];
  assert.ok(code);
  const play = (cur, active, hash = '#room=A', codes = {}) => {
    const on = {}, calls = [], later = [], location = { hash: '' };
    const app = { cur, addEventListener: (t, f) => { on[t] = f; }, setTimeout: f => later.push(f), location, history: { replaceState: (a, b, hash) => { location.hash = hash; } },
      online: { active, code: codes.room, joinLink: () => location.hash.startsWith('#shift') || calls.push(location.hash) }, league: { active: false, code: codes.cup, watching: !!codes.watching, joinLink() {} }, night: { joinLink: () => location.hash.startsWith('#shift') && calls.push(location.hash) },
      PeerRoom: { code: (raw, mode = 'room') => raw.match(mode === 'cup' ? /^#(?:cup|watch)=(.*)/ : /^#room=(.*)/)?.[1] || '' } };
    const atMenu = vm.runInNewContext(list + code + '\natMenu', app), menu = () => { atMenu(); later.splice(0).forEach(f => f()); };
    menu(); assert.deepEqual(calls, []);
    location.hash = hash; on.hashchange();
    if (active) location.hash = ''; // выход из комнаты чистит адрес
    menu(); menu();
    return calls;
  };
  assert.deepEqual(play(null, false), ['#room=A']);
  assert.deepEqual(play(null, false, '#shift=2026-03-10.4.1'), ['#shift=2026-03-10.4.1'], 'вызов на смену');
  assert.match(read('ui.js'), /demo\(\); online\.joinLink\(\); league\.joinLink\(\); night\.joinLink\(\);/, 'запуск по ссылке');
  assert.deepEqual(play('room', true), ['#room=A'], 'своя комната закрыта, зовёт друг');
  assert.deepEqual(play('menu', false), [], 'из меню комната открывается сразу, после выхода обратно не затягивает');
  for (const [hash, codes] of [['#room=A', { room: 'A' }], ['#cup=A', { cup: 'A' }], ['#watch=A', { cup: 'A' }]]) assert.deepEqual(play('room', true, hash, codes), [], 'ссылка на свою же комнату после выхода не возвращает: ' + hash);
  assert.deepEqual(play('league', true, '#cup=A', { cup: 'A', watching: true }), ['#cup=A'], 'зрителя позвали играть в тот же турнир');
  assert.deepEqual(play('league', true, '#watch=A', { cup: 'A', watching: true }), [], 'зритель уже смотрит этот турнир');
  assert.deepEqual(play('room', true, '#cup=A', { room: 'A' }), ['#cup=A'], 'чужой турнир с тем же кодом — не своя комната');
});

test('Ссылка на турнир не уводит из живой комнаты, выбирающей бойца', () => {
  const body = read('league.js').match(/  function joinLink\(\) \{[\s\S]*?\n  \}/)[0], list = read('match.js').match(/const INVITE_SCREENS = .*;/)[0];
  const open = inRoom => {
    const shown = [];
    const app = { location: { hash: '#cup=ABCDEFGHJK' }, net: null, screen: () => 'select', busy: () => inRoom, name: {}, observe: {}, store: { get: () => '' }, $: () => ({ hidden: false }), PeerRoom: { code: () => 'ABCDEFGHJK' }, showInvite: (raw, id) => shown.push(id), connect() {} };
    vm.runInNewContext(list + body + 'joinLink()', app);
    return shown.length;
  };
  assert.equal(open(true), 0); assert.equal(open(false), 1);
});
