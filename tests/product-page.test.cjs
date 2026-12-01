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
  config.products.find(product => product.id === 'jh06-pro').detailImages = ['jh06Pro', 'techFilter'];
  for (const language of ['en', 'es']) locales[language].productText['jh06-pro'].detailImageAlts = [language + ' product', language + ' filtration'];
}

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
