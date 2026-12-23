const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

function validate(mutate, language = 'en') {
  const window = {};
  const context = vm.createContext({window, console, URL});
  for (const file of ['site.config.js', 'locales/en.js', 'locales/es.js']) vm.runInContext(read(file), context);
  if (mutate) mutate(window.SITE_CONFIG, window.SITE_LOCALES);
  vm.runInContext(read('i18n.js'), context);
  const merged = window.StoreI18n.configuration();
  merged.products = merged.products.map(product => ({...product, ...window.SITE_LOCALES[language].productText[product.id]}));
  window.StoreI18n.configuration = () => merged;
  context.document = {baseURI:'https://atohome.cn/',body:{replaceChildren(){}},createElement:()=>({setAttribute(){}})};
  const app = read('app.js');
  vm.runInContext(app.slice(0, app.indexOf('\napplyConfiguration();')) + '\napplyConfiguration();', context);
}

function artwork(config, locales) {
  config.products.find(product => product.id === 'jh06-pro').detailImages = ['jh06Pro', 'jh05'];
  for (const language of ['en', 'es']) locales[language].productText['jh06-pro'].detailImageAlts = [language + ' product', language + ' comparison'];
}

function renderProduct(id, language = 'en', mutate) {
  const window = {addEventListener() {}, scrollTo() {}, AtohomeImages: {attributes: () => ''}};
  const context = vm.createContext({window, console, URL, URLSearchParams, location: {hash: '#product/' + id + '?from=air'}});
  for (const file of ['site.config.js', 'locales/en.js', 'locales/es.js']) vm.runInContext(read(file), context);
  window.SITE_CONFIG.defaultLanguage = language;
  if (mutate) mutate(window.SITE_CONFIG, window.SITE_LOCALES);
  vm.runInContext(read('i18n.js'), context);
  const nodes = new Map();
  context.document = {
    body: {classList: {add() {}}},
    addEventListener() {},
    querySelectorAll: () => [],
    querySelector(selector) {
      if (!nodes.has(selector)) nodes.set(selector, {querySelector: () => null});
      return nodes.get(selector);
    },
  };
  const config = window.StoreI18n.configuration();
  const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
  vm.runInContext(read('catalog-view.js'), context);
  vm.runInContext(read('product-view.js'), context);
  vm.runInContext(read('product-page.js'), context);
  window.AtohomeProductPage.create({
    state: {category: 'air', favorites: []},
    products: () => config.products,
    text: window.StoreI18n.read,
    image: key => config.media[key],
    icon: () => '',
    closeMenus() {},
    escape,
  });
  const html = nodes.get('#product-page').innerHTML;
  const metrics = [...html.match(/<div class="pd-metrics">([\s\S]*?)<div class="pd-product-note">/)[1].matchAll(/<strong class="[^"]*">([^<]*)<\/strong><span>([^<]*)<\/span>/g)].map(([, value, label]) => ({label, value}));
  return {html, metrics, metadata: nodes.get('meta[name="description"]').content, product: config.products.find(product => product.id === id), escape};
}

test('room purifiers show CADR, area and genuine net weight in both languages without changing full specifications', () => {
  const weights = {'jh01':'1.8 kg', 'jh02':'2.78 kg', 'jh05':'3 kg', 'jh06':'4.5 kg', 'jh06-pro':'4.5 kg', 'jh08':'3.8 kg', 'jh12':'4.5 kg', 'jh16':'4.5 kg', 'jh18':'8.2 kg', 'h13-pet-air-purifier':'4.5 kg'};
  for (const language of ['en', 'es']) {
    for (const [id, weight] of Object.entries(weights)) {
      const {metrics, html, product, metadata, escape} = renderProduct(id, language);
      assert.deepEqual(metrics.map(row => row.label), ['CADR', language === 'es' ? 'Superficie recomendada' : 'Applicable area', language === 'es' ? 'Peso neto' : 'Net weight'], language + ': ' + id);
      const expectedWeight = language === 'es' && ['jh18', 'h13-pet-air-purifier'].includes(id) ? weight.replace('.', ',') : weight;
      assert.equal(metrics[2].value, expectedWeight, language + ': ' + id);
      for (const row of product.specifications) assert.ok(html.includes(`<th scope="row">${escape(row.label)}</th><td>${escape(row.value)}</td>`));
      assert.equal(metadata, product.description);
      assert.doesNotMatch(html, /class="pd-type"|class="pd-summary"|pd-spec-aside/);
    }
  }
});

test('missing purifier net weight fails explicitly instead of substituting another metric', () => {
  assert.throws(() => renderProduct('jh01', 'en', (config, locales) => {
    for (const language of ['en', 'es']) locales[language].productText.jh01.specifications.pop();
  }), /Missing overview specifications for product: jh01/);
});

test('editor and storefront agree on paired numeric ratings and optional prices', () => {
  const base = require('../scripts/build-site.cjs').loadConfiguration();
  const model = require('../admin/config-model.js').create(base);
  for (const [fields, valid] of [
    [{rating:4.8, reviews:10, price:80, regular:99}, true],
    [{rating:null, reviews:null, price:null, regular:null}, true],
    [{rating:4.8}, false], [{reviews:10}, false], [{regular:99, price:null}, false],
    [{rating:5.1, reviews:1}, false], [{rating:4, reviews:1.5}, false],
  ]) {
    const draft = structuredClone(base);
    const change = config => Object.assign(config.products[0], fields);
    change(draft.config);
    assert.equal(model.validate(draft).length === 0, valid, JSON.stringify(fields));
    if (valid) assert.doesNotThrow(() => validate(change));
    else assert.throws(() => validate(change), /Invalid (rating|price)/);
  }
});

test('editor checks overview requirements before either language is built', () => {
  const base = require('../scripts/build-site.cjs').loadConfiguration();
  const model = require('../admin/config-model.js').create(base);
  for (const label of ['CADR', 'Net / gross weight']) {
    const draft = structuredClone(base);
    const specs = draft.locales.en.productText.jh01.specifications;
    specs.find(row => row.label === label).label += ' (updated)';
    assert.ok(model.validate(draft).some(error => error.path.startsWith('locales.en.productText.jh01.specifications')));
  }
  const single = structuredClone(base);
  single.locales.en.productText.jh01.specifications.find(row => row.label === 'Net / gross weight').label = 'Net weight';
  assert.deepEqual(model.validate(single), []);
});

test('existing products remain valid without invented detail art', () => {
  assert.doesNotThrow(() => validate());
});

test('multiple detail images use shared media keys and matching bilingual descriptions', () => {
  for (const language of ['en', 'es']) assert.doesNotThrow(() => validate(artwork, language));
});

test('empty detail art is valid while dangling media references fail explicitly', () => {
  assert.doesNotThrow(() => validate((config, locales) => {
    artwork(config, locales);
    config.products.find(product => product.id === 'jh06-pro').detailImages = [];
    for (const language of ['en', 'es']) locales[language].productText['jh06-pro'].detailImageAlts = [];
  }));
  assert.throws(() => validate((config, locales) => {
    artwork(config, locales);
    config.products.find(product => product.id === 'jh06-pro').detailImages.push('missing-media');
  }), /Invalid detailImages/);
});

test('missing, blank or mismatched image descriptions fail before a broken page renders', () => {
  for (const values of [undefined, ['one'], ['', 'second']]) {
    assert.throws(() => validate((config, locales) => {
      artwork(config, locales);
      for (const language of ['en', 'es']) {
        if (values === undefined) delete locales[language].productText['jh06-pro'].detailImageAlts;
        else locales[language].productText['jh06-pro'].detailImageAlts = values;
      }
    }), /Invalid detailImageAlts/);
  }
});

test('detail image translations cannot be configured in only one language', () => {
  assert.throws(() => validate((config, locales) => {
    artwork(config, locales);
    delete locales.es.productText['jh06-pro'].detailImageAlts;
  }), /Translation keys differ/);
});
