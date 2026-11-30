const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const context = vm.createContext({window: {}});
for (const file of ['site.config.js', 'locales/en.js', 'locales/es.js']) vm.runInContext(read(file), context);
const {SITE_CONFIG: config, SITE_LOCALES: locales} = context.window;

test('factory gallery references nine distinct local photos and three to five local videos with posters', () => {
  const {photos, videos} = config.factoryGallery;
  assert.equal(photos.length, 9);
  assert.ok(videos.length >= 3 && videos.length <= 5);
  assert.equal(new Set(photos.map(item => item.image)).size, photos.length);
  assert.equal(new Set(videos.map(item => item.video)).size, videos.length);
  const keys = [...photos.map(item => item.image), ...videos.flatMap(item => [item.video, item.poster])];
  for (const key of keys) {
    assert.match(config.media[key], /^assets\/factory-[a-z0-9.-]+$/);
    const file = path.join(root, config.media[key]);
    assert.ok(fs.statSync(file).size > 0, file);
  }
  for (const item of photos) assert.match(config.media[item.image], /\.webp$/);
  for (const item of videos) {
    assert.match(config.media[item.video], /\.mp4$/);
    assert.match(config.media[item.poster], /-poster\.webp$/);
  }
});

test('factory media captions and accessible controls are complete in English and Spanish', () => {
  for (const code of ['en', 'es']) {
    const copy = locales[code].copy.factoryGallery;
    for (const kind of ['photos', 'videos']) {
      assert.equal(copy[kind].length, config.factoryGallery[kind].length, code + '.' + kind);
      for (const item of copy[kind]) for (const field of ['title', 'alt']) assert.ok(item[field].trim());
    }
    for (const key of ['photoPrevious', 'photoNext', 'videoPrevious', 'videoNext', 'openPhoto', 'closePhoto', 'showPhoto', 'playVideo', 'videoError']) {
      assert.ok(copy[key].trim(), code + '.' + key);
    }
  }
});

test('factory section replaces the promotional banner and every local anchor resolves', () => {
  const html = read('index.html');
  assert.match(html, /id="factory-gallery"/);
  assert.match(html, /<dialog[^>]*id="factory-photo-dialog"/);
  assert.doesNotMatch(html, /promo-banner|count-days|holiday-deals|<!--factory:/);
  assert.doesNotMatch(read('app.js'), /updateCountdown|promotionEnd|saleBanner/);
  assert.doesNotMatch(read('styles.css'), /\.promo-banner|\.promo-wrap|\.countdown/);
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]));
  for (const [, id] of html.matchAll(/\bhref="#([^"]+)"/g)) assert.ok(ids.has(id), id);
  assert.equal(config.promotion, undefined);
  for (const code of ['en', 'es']) {
    assert.equal(locales[code].promotion, undefined);
    assert.equal(locales[code].copy.promotion, undefined);
  }
});

test('Pages publishes the factory runtime and local media through the existing workflow', () => {
  const html = read('index.html');
  const workflow = read('.github/workflows/pages.yml');
  assert.match(html, /src="factory-gallery\.js"/);
  assert.match(workflow, /node scripts\/build-site\.cjs/);
  assert.match(read('scripts/build-site.cjs'), /'factory-gallery\.js'/);
  assert.match(read('scripts/build-site.cjs'), /\['assets', 'locales'\]/);
  assert.doesNotMatch(workflow, /cp -R (?:tests|artifacts|google-apps-script)/);
});
