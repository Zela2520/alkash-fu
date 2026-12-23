const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const root = path.join(__dirname, '..'), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('Все подключённые файлы есть в проекте', () => {
  const files = [...html.matchAll(/(?:src|href)="(js\/[^"]+)"/g)].map(m => m[1]);
  assert.ok(files.length > 20);
  for (const f of files) assert.ok(fs.existsSync(path.join(root, f)), f);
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
