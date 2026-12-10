const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {build} = require('../scripts/build-site.cjs');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'artifacts/asset-versions-build');
before(() => build({outDir: output}));
after(() => fs.rmSync(output, {recursive: true, force: true}));

test('every static page versions its runtime scripts and styles using the emitted file content', () => {
  const pages = [];
  function visit(directory) {
    for (const entry of fs.readdirSync(directory, {withFileTypes: true})) {
      const filename = path.join(directory, entry.name);
      if (entry.isDirectory()) visit(filename);
      else if (entry.name.endsWith('.html')) pages.push(filename);
    }
  }
  visit(output);
  assert.ok(pages.length > 40);
  for (const filename of pages) {
    const html = fs.readFileSync(filename, 'utf8');
    const references = [...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"\s]+\.(?:js|css)(?:\?[^"\s]*)?)"/g)];
    assert.ok(references.length >= 2, filename);
    for (const [, reference] of references) {
      const url = new URL(reference, 'https://atohome.cn/');
      const content = fs.readFileSync(path.join(output, url.pathname));
      const expected = createHash('sha256').update(content).digest('hex').slice(0, 12);
      assert.equal(url.searchParams.get('v'), expected, `${filename}: ${reference}`);
    }
    if (/src="\/app\.js\?/.test(html)) {
      for (const code of ['en', 'es']) assert.match(html, new RegExp(`src="/locales/${code}\\.js\\?v=[a-f0-9]{12}"`));
    } else if (filename === path.join(output, 'admin', 'index.html')) {
      assert.match(html, /src="\/admin\/admin\.js\?v=[a-f0-9]{12}"/);
      assert.match(html, /href="\/admin\/admin\.css\?v=[a-f0-9]{12}"/);
    } else {
      assert.match(html, /src="\/catalog-page\.js\?v=[a-f0-9]{12}"/);
      assert.match(html, /href="\/catalog\.css\?v=[a-f0-9]{12}"/);
    }
  }
});
