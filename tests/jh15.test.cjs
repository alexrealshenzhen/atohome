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


test('JH15 publishes three supplied detail images with ordered bilingual alt text', () => {
  const product = config.products.find(product => product.id === id);
  const expected = [
    ['jh15Detail01', '2c525f91759de228dff666d317d1c750.jpg'],
    ['jh15Detail02', '7e879ce24ef048a002600e91f098bdbb.jpg'],
    ['jh15Detail03', 'c6c765da9a2532d66d29f73aa0bfb5eb.jpg'],
  ];
  assert.deepEqual(Array.from(product.detailImages), expected.map(([key]) => key));
  const sources = JSON.parse(fs.readFileSync(path.join(root, 'assets/asset-sources.json'), 'utf8'));
  const metadata = require('../image-data.js');
  for (const [index, [key, filename]] of expected.entries()) {
    const file = config.media[key];
    assert.equal(file, `assets/jh15/detail-${String(index + 1).padStart(2, '0')}-${['overview', 'controls', 'front'][index]}.webp`);
    assert.ok(fs.statSync(path.join(root, file)).size > 0, file);
    assert.deepEqual(Array.from(metadata[file].variants, variant => variant.width), [320, 640, 960, 1280, metadata[file].width]);
    const source = sources.find(item => item.local === file);
    assert.equal(source?.source, `E:/ai-img/JH15/${filename}`);
    assert.match(source?.sourceSha256 || '', /^[a-f0-9]{64}$/);
  }
  for (const language of ['en', 'es']) {
    const alts = locales[language].productText[id].detailImageAlts;
    assert.equal(alts.length, expected.length);
    assert.ok(alts.every(alt => typeof alt === 'string' && alt.includes('JH15')));
  }
});
