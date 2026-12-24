// Обновляем только адреса изменённых файлов. Игра остаётся статической.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const root = path.join(__dirname, '..');

function version(file) {
  const bytes = fs.readFileSync(path.join(root, file));
  return createHash('sha256').update(bytes).digest('hex').slice(0, 12);
}

if (require.main === module) {
  for (const page of ['index.html', 'studio.html']) {
    const target = path.join(root, page);
    const original = fs.readFileSync(target, 'utf8');
    const updated = original.replace(/((?:src|href)=")(js\/[^"?]+\.(?:js|css))(?:\?v=[a-f0-9]+)?"/g,
      (_, prefix, file) => prefix + file + '?v=' + version(file) + '"');
    if (updated !== original) {
      fs.writeFileSync(target, updated);
      console.log(page);
    }
  }
}

module.exports = { version };
