const {test, after} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const images = require('../image-assets.js');
const metadata = require('../image-data.js');
const core = require('../journal-core.js');
const {build, imageFingerprint} = require('../scripts/build-site.cjs');
const {source} = require('./fixtures/journal.cjs');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'artifacts', 'image-unit-build');
after(() => fs.rmSync(output, {recursive: true, force: true}));

function element(tagName = 'IMG') {
  const attributes = new Map([['alt', 'Keep the authored alternative text']]);
  return {tagName, getAttribute: name => attributes.get(name) ?? null, setAttribute: (name, value) => attributes.set(name, value), removeAttribute: name => attributes.delete(name)};
}

function attributes(tag) {
  return Object.fromEntries([...tag.matchAll(/\s([\w-]+)="([^"]*)"/g)].map(([, name, value]) => [name, value]));
}

test('responsive candidates exist, increase in width and never upscale the original', () => {
  for (const [src, item] of Object.entries(metadata)) {
    assert.ok(item.width > 0 && item.height > 0, src);
    let previous = 0;
    for (const variant of item.variants) {
      assert.ok(variant.width > previous && variant.width <= item.width, variant.src);
      assert.ok(fs.statSync(path.join(root, variant.src)).size > 0, variant.src);
      previous = variant.width;
    }
    if (item.variants.length) assert.equal(item.variants.at(-1).src, src);
  }
});

test('SVG fingerprints ignore checkout line endings while detecting real changes and binary differences', () => {
  const lf = Buffer.from('<svg>\n<rect width="10"/>\n</svg>\n');
  const crlf = Buffer.from(lf.toString().replace(/\n/g, '\r\n'));
  assert.equal(imageFingerprint('logo.svg', lf), imageFingerprint('logo.svg', crlf));
  assert.notEqual(imageFingerprint('logo.svg', lf), imageFingerprint('logo.svg', Buffer.from(lf.toString().replace('10', '20'))));
  assert.notEqual(imageFingerprint('photo.webp', lf), imageFingerprint('photo.webp', crlf));
});

test('switching a responsive image updates its dimensions and candidates without changing alt', () => {
  const image = element();
  images.apply(image, 'assets/tech-filter.webp', '600px');
  assert.match(image.getAttribute('srcset'), /tech-filter-/);
  images.apply(image, '/assets/tech-quiet.webp');
  assert.equal(image.getAttribute('src'), '/assets/tech-quiet.webp');
  assert.equal(image.getAttribute('width'), '1600');
  assert.equal(image.getAttribute('height'), '726');
  assert.equal(image.getAttribute('sizes'), '600px');
  assert.match(image.getAttribute('srcset'), /^\/assets\/responsive\/tech-quiet-/);
  assert.doesNotMatch(image.getAttribute('srcset'), /tech-filter/);
  assert.equal(image.getAttribute('alt'), 'Keep the authored alternative text');
  images.apply(image, 'https://example.com/replacement.webp');
  assert.equal(image.getAttribute('src'), 'https://example.com/replacement.webp');
  assert.equal(image.getAttribute('srcset'), null);
  assert.equal(image.getAttribute('sizes'), null);
});

test('mobile picture sources and matching preloads share the same candidates', () => {
  const source = element('SOURCE');
  const preload = element('LINK');
  images.apply(source, 'assets/holiday-mobile.webp');
  images.apply(preload, 'assets/holiday-mobile.webp');
  assert.equal(source.getAttribute('srcset'), preload.getAttribute('imagesrcset'));
  assert.equal(source.getAttribute('sizes'), preload.getAttribute('imagesizes'));
  assert.equal(source.getAttribute('width'), String(metadata['assets/holiday-mobile.webp'].width));
  assert.equal(source.getAttribute('height'), String(metadata['assets/holiday-mobile.webp'].height));
  assert.equal(preload.getAttribute('href'), 'assets/holiday-mobile.webp');
});

test('published image blocks require an explicit alt and can intentionally be decorative', () => {
  const data = source(1);
  const block = {type: 'image', src: 'assets/factory-03.webp', alt: ''};
  data.articles[0].locales.en.blocks.push(block);
  assert.doesNotThrow(() => core.published(data));
  delete block.alt;
  assert.throws(() => core.published(data), /image.alt/);
});

test('built homepage and bilingual articles declare alt, real dimensions and responsive sources', () => {
  const data = source(1);
  for (const language of core.languages) data.articles[0].locales[language].blocks.push({type: 'image', src: 'assets/factory-03.webp', alt: ''});
  build({outDir: output, data});
  for (const file of ['index.html', 'stories/index.html', 'stories/story-1/index.html', 'es/stories/story-1/index.html']) {
    const html = fs.readFileSync(path.join(output, file), 'utf8');
    assert.match(html, /src="\/?image-data\.js\?v=[a-f0-9]{12}"/);
    assert.match(html, /src="\/?image-assets\.js\?v=[a-f0-9]{12}"/);
    for (const tag of html.match(/<img\b[^>]*>/g) || []) {
      const attrs = attributes(tag);
      assert.ok(Object.hasOwn(attrs, 'alt'), file + ': ' + tag);
      assert.ok(Number(attrs.width) > 0 && Number(attrs.height) > 0, tag);
      if (!attrs.src) continue; // The closed photo dialog acquires a source when opened.
      const item = images.get(attrs.src);
      assert.ok(item, attrs.src);
      assert.equal(Number(attrs.width), item.width, tag);
      assert.equal(Number(attrs.height), item.height, tag);
      if (item.variants.length > 1) {
        assert.equal(attrs.srcset, images.srcset(attrs.src));
        assert.ok(attrs.sizes, tag);
      }
    }
  }
  const home = fs.readFileSync(path.join(output, 'index.html'), 'utf8');
  assert.match(home, /data-copy="copy\.introduction\.title">[^<]+<\/span>/, 'Homepage bindings must include readable text after image preprocessing');
  assert.match(home, /class="brand-logo"[^>]*alt=""/);
  assert.match(home, /alt="A blue armchair, wrapped gifts and a white air purifier/);
  const spanish = fs.readFileSync(path.join(output, 'es/stories/story-1/index.html'), 'utf8');
  assert.match(spanish, /src="\/assets\/factory-03.webp" alt=""[^>]*width="1279" height="1706"/);
});
