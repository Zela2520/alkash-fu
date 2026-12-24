// Обновляем только адреса изменённых файлов. Игра остаётся статической.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const root = path.join(__dirname, '..');

const digest = data => createHash('sha256').update(data).digest('hex').slice(0, 12);
const version = file => digest(fs.readFileSync(path.join(root, file)));
const build = /data-build="[a-f0-9]*"/;
const pageVersion = html => digest(html.replace(build, 'data-build=""'));

if (require.main === module) {
  for (const page of ['index.html', 'studio.html']) {
    const target = path.join(root, page);
    const original = fs.readFileSync(target, 'utf8');
    const assets = original.replace(/((?:src|href)=")(js\/[^"?]+\.(?:js|css))(?:\?v=[a-f0-9]+)?"/g,
      (_, prefix, file) => prefix + file + '?v=' + version(file) + '"');
    const updated = assets.replace(build, () => 'data-build="' + pageVersion(assets) + '"');
    if (updated !== original) {
      fs.writeFileSync(target, updated);
      console.log(page);
    }
  }
}

module.exports = { version, pageVersion };
