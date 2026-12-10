const {test, after} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../journal-core.js');
const {build, loadConfiguration} = require('../scripts/build-site.cjs');
const {article, source} = require('./fixtures/journal.cjs');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'artifacts', 'journal-unit-build');
const {locales} = loadConfiguration();
const read = file => fs.readFileSync(path.join(output, file), 'utf8');
after(() => fs.rmSync(output, {recursive: true, force: true}));

test('only validated published content is emitted; no prototype text or drafts ship', () => {
  const data = source(2);
  data.articles.push({slug: 'private-draft', status: 'draft', locales: {en: {title: 'UNPUBLISHED SECRET'}}});
  build({outDir: output, data});
  const manifest = read('journal-data.js');
  assert.doesNotMatch(manifest, /private-draft|UNPUBLISHED SECRET/);
  assert.ok(!fs.existsSync(path.join(output, 'stories/private-draft')));
  assert.ok(!fs.existsSync(path.join(output, 'content')));
  assert.ok(fs.existsSync(path.join(output, 'admin/index.html')));
  assert.ok(!fs.existsSync(path.join(output, 'admin/README.md')));
  assert.ok(!fs.existsSync(path.join(output, 'tests')));
  assert.equal(core.published(data).length, 2);
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'content/stories.json'), 'utf8'), /This test text|UNPUBLISHED SECRET/, 'Test content must not enter the authored source');
});

test('build rejects ambiguous IDs, invalid dates, images, translation gaps and raw HTML blocks', () => {
  for (const [change, pattern] of [
    [data => data.articles.push(article(0)), /duplicate/],
    [data => data.articles[0].slug = '../escape', /slug/],
    [data => data.articles[0].status = 'silent-default', /status/],
    [data => data.articles[0].date = '2026-02-30', /date/],
    [data => data.articles[0].topic = 'unknown', /topic/],
    [data => data.articles[0].image = '../private.png', /image/],
    [data => delete data.articles[0].locales.es, /story text/],
    [data => data.articles[0].locales.en.blocks = [], /body/],
    [data => data.articles[0].locales.en.blocks = [{type: 'html', text: '<script>bad()</script>'}], /block/],
    [data => data.articles[0].image = 'assets/missing-file.webp', /Missing story image/],
  ]) {
    const data = source(1);
    change(data);
    assert.throws(() => build({outDir: output, data}), pattern);
  }
});

test('each language has static readable article content, canonical URLs and matching alternates', () => {
  const data = source(3);
  const result = build({outDir: output, data});
  assert.equal(result.articlePages, 6);
  for (const language of core.languages) {
    const prefix = language === 'es' ? 'es/' : '';
    const html = read(prefix + 'stories/story-1/index.html');
    const local = data.articles[0].locales[language];
    assert.ok(html.includes(`<h1>${core.escape(local.title)}</h1>`));
    assert.ok(html.includes(core.escape(local.blocks[0].text)));
    assert.match(html, /class="journal-body"/);
    assert.match(html, new RegExp(`rel="canonical" href="https://atohome.cn/${prefix}stories/story-1/"`));
    assert.equal((html.match(/<link\b[^>]*\brel="canonical"/g) || []).length, 1);
    assert.equal((read(prefix + 'stories/index.html').match(/<link\b[^>]*\brel="canonical"/g) || []).length, 1);
    for (const code of core.languages) assert.match(html, new RegExp(`hreflang="${code}" href="https://atohome.cn${core.href(code, 'story-1')}"`));
    assert.match(html, /property="og:type" content="article"/);
    assert.doesNotMatch(html, /<!--copy:|<section class="hero"|slideshow\.js|factory-gallery\.js/);
    assert.match(html, /id="inquiry"/);
    assert.match(html, /id="shop-dialog"/);
    assert.match(html, /src="\/assets\/atohome-logo.svg"/);
    assert.ok(read('sitemap.xml').includes(core.href(language, 'story-1')));
  }
});

test('zero, one, two and three recommendations render only real published cards', () => {
  for (const count of [0, 1, 2, 3, 6]) {
    const html = core.home(core.published(source(count)), 'en', locales.en.copy.journal);
    assert.equal((html.match(/class="journal-story /g) || []).length, Math.min(count, 3));
    if (!count) {assert.match(html, /Good stories take a little time/); assert.doesNotMatch(html, /href=/);}
    else assert.match(html, new RegExp(`journal-count-${Math.min(count, 3)}`));
  }
});

test('filtering composes topic with localized search and round-trips reserved URL characters', () => {
  const articles = core.published(source(6));
  const labels = locales.en.copy.journal.topics;
  assert.equal(core.filter(articles, 'en', {topic: 'air', q: 'pets'}, labels).length, 1);
  assert.equal(core.filter(articles, 'en', {topic: 'design', q: 'pets'}, labels).length, 0);
  assert.equal(core.filter(articles, 'es', {q: 'mascotas'}, locales.es.copy.journal.topics).length, 1);
  const state = {topic: 'air', q: 'a & b/#? español'};
  const url = new URL(core.href('es', 'story-2', state), 'https://atohome.cn');
  assert.equal(url.searchParams.get('q'), state.q);
  assert.equal(url.searchParams.get('topic'), 'air');
  assert.equal(url.pathname, '/es/stories/story-2/');
});

test('article text, query values and structured body blocks cannot inject HTML', () => {
  const item = article(0);
  item.locales.en.blocks[0].text = '<script>alert("unsafe")</script>';
  item.locales.en.title = 'Title <img src=x onerror=alert(1)>';
  const html = core.article(item, [item], 'en', locales.en.copy.journal);
  assert.doesNotMatch(html, /<script>|<img src=x/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(core.archive([item], 'en', locales.en.copy.journal, {q: '"><script>x</script>'}), /&quot;&gt;&lt;script&gt;/);
});

test('rebuilding removes retired article pages and drafts from every language', () => {
  build({outDir: output, data: source(3)});
  build({outDir: output, data: {articles: [{slug: 'story-1', status: 'draft'}]}});
  assert.ok(!fs.existsSync(path.join(output, 'stories/story-1')));
  assert.ok(!fs.existsSync(path.join(output, 'es/stories/story-1')));
  assert.match(read('stories/index.html'), /Good stories take a little time/);
  assert.match(read('es/stories/index.html'), /Las buenas historias llevan su tiempo/);
  assert.doesNotMatch(read('sitemap.xml'), /story-1/);
  assert.throws(() => build({outDir: root}), /destination/);
});

test('article generation preserves existing robots exclusions and homepage sitemap alternates', () => {
  build({outDir: output, data: source(1)});
  assert.equal(read('robots.txt'), fs.readFileSync(path.join(root, 'robots.txt'), 'utf8'));
  assert.match(read('robots.txt'), /Disallow: \/admin/);
  assert.match(read('sitemap.xml'), /<loc>https:\/\/atohome.cn\/es\/<\/loc>/);
  assert.match(read('sitemap.xml'), /hreflang="x-default"/);
  assert.match(read('sitemap.xml'), /hreflang="es" href="https:\/\/atohome.cn\/es\/stories\/story-1\/"/);
});
