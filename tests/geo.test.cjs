const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {build, loadConfiguration} = require('../scripts/build-site.cjs');
const journal = require('../journal-core.js');
const search = require('../scripts/search-metadata.cjs');
const catalog = require('../catalog-view.js');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'artifacts/geo-unit-build');
const read = pathname => fs.readFileSync(path.join(output, pathname, 'index.html'), 'utf8');
const {config, locales} = loadConfiguration();
const schemas = html => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(match => JSON.parse(match[1])['@graph']);
const text = html => html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '').replace(/<[^>]*>/g, ' ');
before(() => build({outDir: output}));
after(() => fs.rmSync(output, {recursive: true, force: true}));

for (const disabled of ['includeProducts', 'includeCollections']) {
  test(`GEO counts match ${disabled}=false and public files exclude draft copy`, t => {
    const geo = require('../admin/geo-workbench.js');
    const target = fs.mkdtempSync(path.join(root, 'artifacts/geo-rules-'));
    t.after(() => fs.rmSync(target, {recursive:true, force:true}));
    const source = path.join(root, 'site.config.js');
    const original = fs.readFileSync;
    const marker = 'internal-story-body-qa';
    const draft = {slug:'draft-story-qa', topic:'craft', status:'draft', locales:{en:{body:marker}}};
    const script = original(source,'utf8') + `\nwindow.SITE_CONFIG.geo.stories.push(${JSON.stringify(draft)});\nwindow.SITE_CONFIG.geo.sitemap.${disabled}=false;`;
    t.mock.method(fs, 'readFileSync', (file, ...args) => file === source ? script : original(file, ...args));
    const result = build({outDir:target});
    const readFile = file => original(path.join(target,file),'utf8');
    const sitemap = readFile('sitemap.xml');
    const template = JSON.parse(readFile('admin/publication-template.json'));
    assert.ok(template.config.geo.stories.some(item => item.locales.en.body === marker));
    assert.equal(sitemap.match(/<loc>/g).length, geo.countSitemap(template.config, result.publishedArticles).total);
    for (const prefix of ['', '/es']) {
      assert.equal(sitemap.includes(`<loc>${search.origin}${prefix}/products/</loc>`), disabled !== 'includeCollections');
      assert.equal(sitemap.includes(`<loc>${search.origin}${prefix}/products/jh01/</loc>`), disabled !== 'includeProducts');
    }
    for (const file of ['site.config.js','journal-data.js','llms.txt','llms-full.txt','sitemap.xml']) {
      assert.ok(!readFile(file).includes(marker) && !readFile(file).includes(draft.slug), file);
    }
  });
}

test('static category paths lead from each homepage to every product without JavaScript', () => {
  for (const language of ['en', 'es']) {
    const prefix = language === 'es' ? 'es/' : '';
    const homepage = read(prefix);
    const reachable = new Set();
    for (const category of ['all', ...config.categoryIds]) {
      const pathname = catalog.href(language, category);
      assert.ok(homepage.includes(`href="${pathname}"`), pathname);
      const html = read(pathname);
      const expectedDesc = locales[language].copy.catalog.categoryDescriptions[category];
      assert.ok(html.includes(`name="description" content="${journal.escape(expectedDesc)}"`), pathname);
      assert.ok(text(html).includes(journal.escape(expectedDesc)), pathname);
      assert.equal((html.match(/<h1\b/g) || []).length, 1);
      assert.ok(html.includes(`rel="canonical" href="${search.origin + pathname}"`));
      assert.ok(schemas(html).some(item => item['@type'] === 'CollectionPage'));
      const ids = [...html.matchAll(/class="catalog-product"[^>]*href="[^"]*\/products\/([^/]+)\/"/g)].map(match => match[1]);
      assert.doesNotMatch(html, /\?from=/);
      assert.deepEqual(ids.sort(), Array.from(config.products.filter(p => category === 'all' || p.category === category), p => p.id).sort());
      ids.forEach(id => reachable.add(id));
    }
    assert.equal(reachable.size, config.products.length);
  }
});

test('all catalog surfaces share the minimal footer, while home keeps its original footer', () => {
  for (const language of ['en', 'es']) {
    for (const pathname of [catalog.href(language), catalog.href(language, 'air'), (language === 'es' ? 'es/' : '') + 'products/jh06-pro/']) {
      const html = read(pathname);
      assert.equal((html.match(/<footer\b/g) || []).length, 1, pathname);
      const footer = html.match(/<footer\b[\s\S]*?<\/footer>/)[0];
      assert.match(footer, /class="inner-footer"/);
      assert.doesNotMatch(footer, /About us|Our factories|Sobre nosotros|Nuestras fábricas|#manufacturing|#factory-gallery/);
      assert.ok(footer.includes(journal.escape(locales[language].copy.footer.legal.note.replaceAll('{brand}', config.brand.name))));
    }
    assert.match(read(language === 'es' ? 'es/' : ''), /class="footer-main"/);
  }
});

test('404 is a non-indexable standalone page with absolute assets and no homepage canonical', () => {
  for (const filename of ['404.html', 'es/404.html']) {
    const html = fs.readFileSync(path.join(output, filename), 'utf8');
    assert.match(html, /name="robots" content="noindex"/);
    assert.match(html, /catalog-error-page/);
    assert.doesNotMatch(html, /rel="canonical"|src="(?!\/|https?:)|href="(?:\.\.\/|assets\/)|src="\/app\.js"/);
    assert.equal((html.match(/<footer\b/g) || []).length, 1);
    assert.match(html, /href="\/es\/"/);
  }
  assert.doesNotMatch(fs.readFileSync(path.join(output, 'sitemap.xml'), 'utf8'), /404/);
});

test('both homepages contain readable translated body copy and crawlable links without JavaScript', () => {
  for (const language of ['en', 'es']) {
    const prefix = language === 'es' ? 'es/' : '';
    const html = read(prefix);
    const local = locales[language];
    assert.doesNotMatch(html, /<!--copy:/);
    for (const copy of [local.copy.hero.slides[0].title, local.copy.introduction.title, local.copy.faq.questions[0].answer]) {
      assert.ok(text(html).includes(journal.escape(copy)), language + ': ' + copy);
    }
    assert.match(html, /data-copy="copy\.introduction\.title">[^<]+<\/span>/);
    assert.ok(html.includes('rel="canonical" href="https://atohome.cn/' + prefix + '"'));
    assert.equal((html.match(/<h1\b/g) || []).length, 1);
    assert.doesNotMatch(html, /catalogue-links|data-catalogue-product/);
    for (const id of config.featuredProducts) {
      assert.ok(html.includes(`href="/${prefix}products/${id}/"`));
    }
    for (const kind of ['about', 'contact']) assert.ok(html.includes(`href="/${prefix}${kind}/"`));
    assert.ok(html.includes(`href="${language === 'es' ? '/' : '/es/'}"`));
    const homeGraph = schemas(html);
    const org = homeGraph.find(item => item['@type'] === 'Organization');
    assert.equal(org.legalName, 'Shenzhen XTS Technology Co.,Ltd.');
    assert.equal(org.telephone, '+86-13637463575');
    assert.equal(org.image, search.absolute(config.media.factoryPhoto01));
    assert.equal(org.address?.addressLocality, 'Shenzhen');
    assert.equal(org.address?.postalCode, '518118');
    assert.equal(org.sameAs?.length, 4);
    const site = homeGraph.find(item => item['@type'] === 'WebSite');
    assert.equal(site.name, config.brand.name);
    assert.equal(site.url, 'https://atohome.cn/');
    assert.deepEqual(site.inLanguage, ['en', 'es']);
    assert.ok(html.includes(`property="og:site_name" content="${config.brand.name}"`));
    assert.ok(html.includes(`property="og:locale" content="${language === 'es' ? 'es_ES' : 'en_US'}"`));
    assert.ok(html.includes(`property="og:locale:alternate" content="${language === 'es' ? 'en_US' : 'es_ES'}"`));
    assert.ok(html.includes('name="twitter:card" content="summary_large_image"'));
    const faq = homeGraph.find(item => item['@type'] === 'FAQPage');
    assert.equal(faq.mainEntity.length, local.copy.faq.questions.length);
    assert.equal(faq.mainEntity[0].name, local.copy.faq.questions[0].title);
  }
});

test('every product has consistent bilingual static content, metadata and truthful structured facts', () => {
  for (const language of ['en', 'es']) {
    const prefix = language === 'es' ? 'es/' : '';
    for (const product of config.products) {
      const pathname = prefix + 'products/' + product.id + '/';
      const html = read(pathname);
      const local = locales[language].productText[product.id];
      assert.ok(html.includes('data-product-id="' + product.id + '"'));
      assert.equal((html.match(/<main\b/g) || []).length, 1);
      assert.equal((html.match(/<h1\b/g) || []).length, 1);
      assert.ok(text(html).includes(journal.escape(local.summary)));
      for (const row of local.specifications) assert.ok(html.includes(`<th scope="row">${journal.escape(row.label)}</th><td>${journal.escape(row.value)}</td>`));
      assert.ok(html.includes(`rel="canonical" href="https://atohome.cn/${pathname}"`));
      assert.ok(html.includes(`hreflang="en" href="https://atohome.cn/products/${product.id}/"`));
      assert.ok(html.includes(`hreflang="es" href="https://atohome.cn/es/products/${product.id}/"`));
      assert.equal((html.match(/rel="canonical"/g) || []).length, 1);
      const graph = schemas(html);
      assert.equal(graph.some(item => item['@type'] === 'Product'), false);
      const schema = graph.find(item => item['@type'] === 'ItemPage');
      assert.equal(schema.name, local.name);
      assert.equal(schema.description, local.summary);
      assert.equal(schema.inLanguage, language);
      assert.deepEqual(schema.image, [search.absolute(config.media[product.image])]);
      for (const key of ['offers', 'aggregateRating', 'review', 'manufacturer', 'additionalProperty']) assert.equal(schema[key], undefined);
      const trail = graph.find(item => item['@type'] === 'BreadcrumbList');
      assert.deepEqual(trail.itemListElement.map(({position, name, item}) => ({position, name, item})), [
        {position: 1, name: language === 'es' ? 'Inicio' : 'Home', item: search.absolute(search.home(language))},
        {position: 2, name: locales[language].categories[product.category], item: search.absolute(catalog.href(language, product.category))},
        {position: 3, name: local.name, item: search.absolute('/' + pathname)},
      ]);
      assert.doesNotMatch(html, /src="assets\//);
    }
  }
});

test('company pages use the shared contact and preserve existing company facts without demo copy', () => {
  for (const language of ['en', 'es']) {
    const prefix = language === 'es' ? 'es/' : '';
    for (const kind of ['about', 'contact']) {
      const html = read(prefix + kind + '/');
      assert.ok(html.includes(`mailto:${config.newsletter.contactEmail}`));
      assert.doesNotMatch(html, /info\.xts\.tech@gmail\.com/);
      assert.doesNotMatch(html.match(/<main id="main">([\s\S]*?)<\/main>/)[1], /storefront preview|tienda de demostración/);
      assert.ok(schemas(html).some(item => item['@type'] === 'Organization' && item.email === config.newsletter.contactEmail && item.logo === search.absolute(config.media.appleTouchIcon)));
    }
    assert.ok(text(read(prefix + 'about/')).includes('Shenzhen XTS Technology Co.,Ltd.'));
    const contactHtml = read(prefix + 'contact/');
    assert.ok(text(contactHtml).includes('Shenzhen XTS Technology Co.,Ltd.'));
    assert.ok(contactHtml.includes(`href="${catalog.href(language)}"`));
    assert.ok(contactHtml.includes(`href="${language === 'es' ? '/contact/' : '/es/contact/'}"`));
  }
});

test('every sitemap entry resolves to a static page and no language-query or hash products are indexed', () => {
  const sitemap = fs.readFileSync(path.join(output, 'sitemap.xml'), 'utf8');
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => new URL(match[1]));
  assert.equal(urls.length, new Set(urls.map(url => url.href)).size);
  for (const url of urls) {
    assert.equal(url.search, '');
    assert.equal(url.hash, '');
    assert.ok(fs.existsSync(path.join(output, url.pathname, 'index.html')), url.href);
  }
  const entries = [...sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(match => match[1]);
  assert.equal(entries.length, urls.length);
  for (const entry of entries) {
    assert.match(entry, /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
    assert.match(entry, /hreflang="en"/);
    assert.match(entry, /hreflang="es"/);
    assert.match(entry, /hreflang="x-default"/);
  }
  const storyEntry = entries.find(entry => entry.includes('/stories/meet-atohome-products-factories-contact/'));
  assert.match(storyEntry, /<lastmod>2026-12-01<\/lastmod>/);
  for (const product of config.products) {
    assert.ok(urls.some(url => url.pathname === '/products/' + product.id + '/'));
    assert.ok(urls.some(url => url.pathname === '/es/products/' + product.id + '/'));
  }
});

test('preview indexing rules ship without applying noindex to the production domain', () => {
  const headers = fs.readFileSync(path.join(output, '_headers'), 'utf8');
  assert.equal(fs.existsSync(path.join(output, 'CNAME')), false);
  assert.equal(fs.existsSync(path.join(output, '.nojekyll')), false);
  const rules = headers.split(/\r?\n/).filter(line => line && !line.startsWith('#') && !/^\s/.test(line));
  assert.deepEqual(rules, ['https://atohome.pages.dev/*', 'https://:deployment.atohome.pages.dev/*', '/admin', '/admin/*']);
  assert.equal((headers.match(/X-Robots-Tag: noindex/g) || []).length, 4);
  for (const language of ['', 'es/']) {
    assert.doesNotMatch(read(language), /<meta\b[^>]*name="robots"[^>]*content="[^"]*noindex/i);
  }
});

test('articles carry real published author, dates and publisher without invented modification dates', () => {
  const data = JSON.parse(fs.readFileSync(path.join(root, 'content/stories.json'), 'utf8'));
  for (const language of ['en', 'es']) {
    const archiveTrail = schemas(read((language === 'es' ? 'es/' : '') + 'stories/')).find(node => node['@type'] === 'BreadcrumbList');
    assert.deepEqual(archiveTrail.itemListElement.map(({position, name, item}) => ({position, name, item})), [
      {position: 1, name: language === 'es' ? 'Inicio' : 'Home', item: search.absolute(search.home(language))},
      {position: 2, name: language === 'es' ? 'Artículos' : 'Stories', item: search.absolute(journal.href(language))},
    ]);
  }
  for (const item of journal.published(data)) for (const language of ['en', 'es']) {
    const html = read((language === 'es' ? 'es/' : '') + 'stories/' + item.slug + '/');
    const schema = schemas(html).find(node => node['@type'] === 'Article');
    assert.equal(schema.headline, item.locales[language].title);
    assert.equal(schema.author.name, item.locales[language].author);
    assert.equal(schema.author.url, search.absolute((language === 'es' ? '/es' : '') + '/about/'));
    assert.equal(schema.datePublished, item.date);
    assert.equal(schema.dateModified, undefined);
  }
});

test('structured metadata escapes script terminators and rendered titles', () => {
  const title = '</script><script>alert("x")</script>';
  const html = search.metadata('<html><head><title>old</title><meta name="description" content="old"></head></html>', {language: 'en', pathname: '/', title, description: title, graph: [{'@type': 'Product', name: title}], config});
  assert.equal((html.match(/<script\b/g) || []).length, 1);
  assert.equal(schemas(html).find(node => node['@type'] === 'Product').name, title);
  assert.match(html, /&lt;script&gt;/);
});

test('productGraph emits Product only with real offers or aggregateRating and respects geo toggle', () => {
  const baseProduct = {...config.products[0], ...locales.en.productText[config.products[0].id]};
  const pathname = '/products/' + baseProduct.id + '/';

  const quoteOnly = search.productGraph(baseProduct, 'en', config, pathname);
  assert.equal(quoteOnly[0]['@type'], 'ItemPage');
  assert.equal(quoteOnly.some(node => node['@type'] === 'Product'), false);

  const priced = search.productGraph({...baseProduct, price: 129}, 'en', config, pathname);
  assert.equal(priced[0]['@type'], 'Product');
  assert.deepEqual(priced[0].offers, {'@type': 'Offer', url: search.absolute(pathname), priceCurrency: config.format.currency, price: 129});
  assert.equal(priced[0].aggregateRating, undefined);
  assert.deepEqual(Array.from(priced[0].additionalProperty, ({name, value}) => ({label: name, value})), JSON.parse(JSON.stringify(baseProduct.specifications)));

  const rated = search.productGraph({...baseProduct, rating: 4.8, reviews: 12}, 'en', config, pathname);
  assert.equal(rated[0]['@type'], 'Product');
  assert.equal(rated[0].offers, undefined);
  assert.deepEqual(rated[0].aggregateRating, {'@type': 'AggregateRating', ratingValue: 4.8, reviewCount: 12});

  const disabledConfig = {...config, geo: {...config.geo, structuredData: {...config.geo.structuredData, product: false}}};
  const disabledHtml = search.metadata('<html><head><title>x</title><meta name="description" content="x"></head></html>', {language: 'en', pathname, title: baseProduct.name, description: baseProduct.summary, graph: quoteOnly, config: disabledConfig});
  const disabledGraph = schemas(disabledHtml);
  assert.equal(disabledGraph.some(node => node['@type'] === 'ItemPage' || node['@type'] === 'Product'), false);
  assert.ok(disabledGraph.some(node => node['@type'] === 'Organization'));
  assert.ok(disabledGraph.some(node => node['@type'] === 'BreadcrumbList'));
});

test('build emits truthful llms.txt and GeoWorkbench preflight detects real risks and thin products', () => {
  const llms = fs.readFileSync(path.join(output, 'llms.txt'), 'utf8');
  assert.match(llms, /^# atohome/m);
  assert.match(llms, /Shenzhen XTS Technology Co\.,Ltd\./);
  assert.match(llms, /https:\/\/atohome\.cn\/llms-full\.txt/);
  assert.match(llms, /https:\/\/atohome\.cn\/products\/jh05\//);
  assert.match(llms, /https:\/\/atohome\.cn\/stories\/meet-atohome-products-factories-contact\//);

  const llmsFull = fs.readFileSync(path.join(output, 'llms-full.txt'), 'utf8');
  assert.match(llmsFull, /^# atohome — Full Product & Manufacturing Reference/m);
  assert.match(llmsFull, /## Products \(Complete Specifications\)/);
  assert.match(llmsFull, /## Partner FAQ/);
  assert.match(llmsFull, /## Published Stories/);
  assert.match(llmsFull, /Key features:/);
  assert.match(llmsFull, /Specifications:/);
  assert.match(llmsFull, /22 injection molding machines/);

  const GeoWorkbench = require('../admin/geo-workbench.js');
  const ConfigEditorModel = require('../admin/config-model.js');
  const model = ConfigEditorModel.create({config, locales});
  const baseline = structuredClone({config, locales});
  assert.deepEqual(model.validate(baseline), []);

  const diag = GeoWorkbench.diagnose(baseline, [], [{slug: 'meet-atohome-products-factories-contact', status: 'published'}]);
  assert.equal(diag.counts.error, 0);
  assert.equal(diag.sitemapCounts.total, 64);
  assert.ok(diag.thinProducts.some(item => item.id === 'filter-h13'));
  assert.ok(diag.thinProducts.some(item => item.id === 'filter-levoit'));
  assert.match(diag.robotsText, /Disallow: \/admin/);

  const risky = structuredClone(baseline);
  risky.config.geo.robots.disallowPaths.push('/');
  risky.config.geo.sitemap.includeProducts = false;
  const riskyDiag = GeoWorkbench.diagnose(risky, model.validate(risky), [{slug: 'meet-atohome-products-factories-contact', status: 'published'}]);
  assert.ok(riskyDiag.checks.some(item => item.id === 'robots' && item.level === 'error'));
  assert.equal(riskyDiag.sitemapCounts.products, 0);
  assert.equal(riskyDiag.sitemapCounts.total, 22);

  const badStory = structuredClone(baseline);
  badStory.config.geo.stories.push({slug: 'Bad Slug!', status: 'published', topic: 'craft', date: '2026-12-19', image: 'factoryPhoto01', locales: {en: {title: '', description: '', imageAlt: '', author: '', body: ''}, es: {title: '', description: '', imageAlt: '', author: '', body: ''}}});
  assert.ok(model.validate(badStory).some(err => err.path === 'config.geo.stories.0.slug'));
});
