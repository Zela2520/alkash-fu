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

test('Ссылка, пришедшая посреди боя, срабатывает один раз при выходе в меню', () => {
  const ui = read('ui.js'), code = ui.match(/  \/\/ --- приглашение посреди боя ---\n([\s\S]*?)\n  \/\/ ---/)?.[1];
  assert.ok(code);
  const on = {}, calls = [], later = [];
  const app = { cur: null, addEventListener: (t, f) => { on[t] = f; }, setTimeout: f => later.push(f), location: { hash: '#room=A' },
    online: { active: false, joinLink: () => calls.push('room') }, league: { active: false, joinLink: () => calls.push('cup') } };
  const atMenu = vm.runInNewContext(code + '\natMenu', app), run = () => { atMenu(); later.splice(0).forEach(f => f()); };
  run(); assert.deepEqual(calls, []);
  on.hashchange(); run(); assert.deepEqual(calls, ['room', 'cup']);
  run(); assert.equal(calls.length, 2);
  app.online.active = true; on.hashchange(); app.online.active = false; run(); assert.equal(calls.length, 2, 'уже вошли по этой ссылке');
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
