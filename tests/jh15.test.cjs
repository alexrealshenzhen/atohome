const {test} = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const context = vm.createContext({window: {}});
for (const file of ['site.config.js', 'locales/en.js', 'locales/es.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
}
const {SITE_CONFIG: config, SITE_LOCALES: locales} = context.window;
const id = 'jh15-pet-air-purifier';

test('JH15 is listed once in the pet-air category without invented commercial claims', () => {
  const products = config.products.filter(product => product.id === id);
  assert.equal(products.length, 1);
  assert.equal(products[0].category, 'pet-air');
  assert.equal(products[0].image, 'jh15PetAir');
  for (const field of ['price', 'regular', 'rating', 'reviews']) assert.equal(products[0][field], null);
});

test('JH15 has bilingual copy grounded in the supplied product specification', () => {
  const requiredValues = [
    '350 m³/h', '205 ft³/min', '42 m² / 452 ft²', 'DC 24 V',
    '345 × 445 × 197 mm', '4.1 kg', '4.6 kg', '25–58 dB(A)',
  ];
  for (const language of ['en', 'es']) {
    const text = locales[language].productText[id];
    assert.ok(text?.name && text.badge && text.summary && text.description, `${language} copy`);
    const values = text.specifications.map(row => row.value);
    for (const value of requiredValues) assert.ok(values.includes(value), `${language}: ${value}`);
    assert.ok(values.some(value => value.includes('HEPA') && /3-in-1|3 en 1/.test(value)), `${language} filter`);
    assert.ok(text.features.length > 0, `${language} features`);
  }
});

test('JH15 image is optimized, responsive, and attributed to the supplied source', () => {
  const image = config.media.jh15PetAir;
  const metadata = require('../image-data.js')[image];
  const file = path.join(root, image);
  assert.ok(fs.statSync(file).size > 0);
  assert.ok(metadata?.width > 0 && metadata?.height > 0);
  assert.deepEqual(Array.from(metadata.variants, variant => variant.width), [320, 640, 960, 1280, metadata.width]);
  const source = JSON.parse(fs.readFileSync(path.join(root, 'assets/asset-sources.json'), 'utf8')).find(item => item.local === image);
  assert.ok(source?.source.endsWith('JH15.jpg'));
  assert.match(source?.sourceSha256 || '', /^[a-f0-9]{64}$/);
});
