const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const window = {};
const context = vm.createContext({window});
for (const file of ['site.config.js', 'locales/en.js', 'locales/es.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
}
const config = window.SITE_CONFIG;
const product = config.products.find(product => product.id === 'jh18');

test('JH18 is an inquiry product in the existing air purifier catalog with source-backed bilingual facts', () => {
  assert.ok(product);
  assert.equal(product.category, 'air');
  assert.equal(config.products.filter(product => product.id === 'jh18').length, 1);
  for (const field of ['price', 'regular', 'rating', 'reviews']) assert.equal(product[field], null);
  for (const language of ['en', 'es']) {
    const text = window.SITE_LOCALES[language].productText.jh18;
    assert.match(text.name, /^JH18\b/);
    const values = text.specifications.map(row => row.value);
    for (const value of ['520 m³/h', '513 m³/h', '40–60 m²', '220–240 V', '47 W', '320 × 320 × 660 mm', '365 × 365 × 680 mm']) assert.ok(values.includes(value), `${language}: ${value}`);
    assert.match(text.description, /Tuya/);
    assert.ok(text.features.some(feature => /Timer|temporizador/.test(feature)));
  }
});

test('JH18 publishes all eight supplied detail images with ordered bilingual alternative text', () => {
  assert.equal(product.detailImages.length, 8);
  assert.equal(new Set(product.detailImages).size, 8);
  const sources = JSON.parse(fs.readFileSync(path.join(root, 'assets/asset-sources.json'), 'utf8'));
  const metadata = require('../image-data.js');
  const paths = [config.media[product.image], ...product.detailImages.map(key => config.media[key])];
  assert.equal(paths[0], 'assets/jh18.webp');
  for (const [index, file] of paths.entries()) {
    assert.ok(fs.statSync(path.join(root, file)).size > 0, file);
    assert.ok(metadata[file]?.width > 0 && metadata[file]?.height > 0, file);
    const source = sources.find(item => item.local === file);
    assert.ok(source?.sourceSha256, file);
    if (index) assert.match(file, new RegExp(`/detail-${String(index).padStart(2, '0')}-`));
  }
  for (const language of ['en', 'es']) {
    const alts = window.SITE_LOCALES[language].productText.jh18.detailImageAlts;
    assert.equal(alts.length, product.detailImages.length);
    assert.ok(alts.every(alt => typeof alt === 'string' && alt.includes('JH18')));
  }
});
