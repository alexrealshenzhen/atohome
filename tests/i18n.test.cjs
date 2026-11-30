const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

function harness({url = 'https://atohome.cn/', saved, mutate} = {}) {
  const values = new Map(saved === undefined ? [] : [['atohome-language', saved]]);
  const events = [];
  const document = {
    body: {replaceChildren() {}},
    createElement: () => ({setAttribute() {}}),
    createTreeWalker: () => ({nextNode: () => false}),
    querySelectorAll: () => [],
    querySelector: () => ({textContent: ''}),
  };
  const window = {
    location: {href: url},
    localStorage: {getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value)},
    history: {replaceState: (_, __, next) => {window.location.href = String(next);}},
    dispatchEvent: event => events.push(event.type),
  };
  const context = vm.createContext({window, document, URL, console, NodeFilter: {SHOW_COMMENT: 128}, CustomEvent: class {constructor(type) {this.type = type;}}});
  for (const file of ['site.config.js', 'locales/en.js', 'locales/es.js']) vm.runInContext(read(file), context);
  if (mutate) mutate(window);
  vm.runInContext(read('i18n.js'), context);
  return {window, values, events, i18n: window.StoreI18n};
}

test('catalog retains five canonical categories, valid product IDs and four JH featured products', () => {
  const {window} = harness();
  const config = window.SITE_CONFIG;
  assert.deepEqual(Array.from(config.categoryIds), ['air', 'pet-air', 'car-air', 'hair-dryer', 'filters']);
  assert.equal(new Set(config.products.map(product => product.id)).size, config.products.length);
  assert.ok(config.products.every(product => config.categoryIds.includes(product.category)));
  assert.deepEqual(Array.from(config.featuredProducts), ['jh02', 'jh05', 'jh06', 'jh08']);
  assert.ok(config.featuredProducts.every(id => config.products.some(product => product.id === id)));
  assert.deepEqual(Array.from(config.products.filter(product => product.category === 'car-air'), product => product.id), ['cp06', 'cp05']);
  assert.deepEqual(Array.from(config.products.filter(product => product.category === 'filters'), product => product.id), ['filter-h13', 'filter-levoit']);
  for (const language of ['en', 'es']) {
    assert.deepEqual(Object.keys(window.SITE_LOCALES[language].categories).sort(), ['air', 'all', 'car-air', 'favorites', 'filters', 'hair-dryer', 'pet-air']);
  }
  assert.equal(window.SITE_LOCALES.en.categories.filters, 'Filters & Accessories');
});

test('new JH models use local media, complete translations and explicit no-price state', () => {
  const {window} = harness();
  const ids = ['jh01', 'jh06-pro', 'jh12', 'jh16'];
  assert.deepEqual(Array.from(window.SITE_CONFIG.products.filter(product => ids.includes(product.id)).map(product => product.id)), ids);
  for (const product of window.SITE_CONFIG.products.filter(product => ids.includes(product.id))) {
    assert.equal(product.category, 'air');
    for (const field of ['price', 'regular', 'rating', 'reviews']) assert.equal(product[field], null);
    assert.ok(fs.statSync(path.join(root, window.SITE_CONFIG.media[product.image])).size > 0);
    for (const language of ['en', 'es']) {
      const text = window.SITE_LOCALES[language].productText[product.id];
      assert.ok(text.name && text.summary && text.description);
      assert.ok(text.specifications.length > 0);
      assert.ok(text.features.length > 0);
    }
  }
});

test('the supplied HD dryers, purifiers and replacement filters use their categories, local images and complete copy', () => {
  const {window} = harness();
  const expected = [
    ['hd-8820', 'hair-dryer', 'hd8820'],
    ['hd-8821', 'hair-dryer', 'hd8821'],
    ['hd-8822', 'hair-dryer', 'hd8822'],
    ['hd-8801', 'hair-dryer', 'hd8801'],
    ['hd-9901', 'hair-dryer', 'hd9901'],
    ['h13-pet-air-purifier', 'pet-air', 'h13PetAir'],
    ['cp06', 'car-air', 'cp06'],
    ['cp05', 'car-air', 'cp05'],
    ['filter-h13', 'filters', 'filterH13'],
    ['filter-levoit', 'filters', 'filterLevoit'],
  ];
  const added = window.SITE_CONFIG.products.filter(product => expected.some(([id]) => id === product.id));
  assert.deepEqual(Array.from(added, product => product.id), expected.map(([id]) => id));

  for (const [id, category, image] of expected) {
    const product = added.find(item => item.id === id);
    assert.equal(product.category, category, id);
    assert.equal(product.image, image, id);
    for (const field of ['price', 'regular', 'rating', 'reviews']) assert.equal(product[field], null, `${id}.${field}`);
    assert.ok(fs.statSync(path.join(root, window.SITE_CONFIG.media[image])).size > 0, image);
    for (const language of ['en', 'es']) {
      const copy = window.SITE_LOCALES[language].productText[id];
      assert.ok(copy?.name && copy.badge && copy.summary && copy.description, `${language}.${id}`);
      assert.ok(copy.specifications.length > 0, `${language}.${id}.specifications`);
      if (category === 'filters') {
        assert.deepEqual(Array.from(copy.features), [], `${language}.${id}.features`);
        assert.equal(copy.description, language === 'en' ? 'OEM & ODM is available.' : 'OEM y ODM disponibles.');
        assert.doesNotMatch(JSON.stringify(copy), /RFID|H13|photo|pictured|versión|imagen/i);
      } else assert.ok(copy.features.length > 0, `${language}.${id}.features`);
    }
  }

  const specs = Object.fromEntries(added.map(product => [product.id, window.SITE_LOCALES.en.productText[product.id].specifications]));
  for (const [id, field, value] of [
    ['hd-8820', 'Power', '1800 W'],
    ['hd-8821', 'Power', '1500 W'],
    ['hd-8822', 'Power', '1500 W'],
    ['hd-8801', 'Power', '800 W'],
    ['hd-9901', 'Power', '1400–1600 W'],
    ['h13-pet-air-purifier', 'CADR', '300 m³/h'],
    ['cp06', 'Airflow', '60 m³/h'],
    ['cp06', 'Maximum power', '5 W'],
    ['cp06', 'Power connection', 'Micro USB'],
    ['cp05', 'CADR', '40 m³/h'],
    ['cp05', 'Maximum power', '2 W'],
    ['cp05', 'Net weight', '174 g'],
    ['cp05', 'Noise level', '35–45 dB'],
    ['cp05', 'Power connection', 'Micro USB'],
    ['filter-h13', 'Filter size', 'Ø200 × 290 mm'],
    ['filter-h13', 'Model', '1 / 2 / 2S / 3 / Pro'],
    ['filter-h13', 'Color', 'Purple / Green / Blue / Grey'],
    ['filter-levoit', '100S filter size', '286 × 316 × 35 mm'],
    ['filter-levoit', '200S filter size', '340 × 398 × 49 mm'],
    ['filter-levoit', 'Color', 'Yellow / White / Blue / Green'],
  ]) assert.ok(specs[id].some(spec => spec.label === field && spec.value === value), `${id}.${field}`);
});

test('announcement reaches the footer inquiry and removes the old brand-family block', () => {
  const html = read('index.html');
  assert.match(html, /class="announcement-copy"[\s\S]*copy:copy\.announcement\.label[\s\S]*<a class="announcement-link" href="#inquiry">[\s\S]*copy:copy\.announcement\.label2/);
  assert.match(html, /id="inquiry"/);
  assert.doesNotMatch(html, /class="brand-family"/);
  assert.doesNotMatch(read('styles.css'), /brand-family|top-divider/);
});

test('brand journal replaces the app promotion and links all three stories to useful sections', () => {
  const {window} = harness();
  const html = read('index.html');
  const css = read('styles.css');
  const journal = html.match(/<section\b(?=[^>]*\bid="brand-journal")(?=[^>]*\bclass="journal-section\b)[\s\S]*?<\/section>/)?.[0];

  assert.ok(journal, 'brand journal section exists');
  assert.equal((journal.match(/class="journal-story (?:journal-feature|journal-card)"/g) || []).length, 3);
  assert.equal((journal.match(/<h3 class="journal-story-title">/g) || []).length, 3);
  for (const target of ['factory-gallery', 'technology', 'inquiry']) assert.match(journal, new RegExp(`href="#${target}"`));
  assert.doesNotMatch(html, /app-section|copy:copy\.app\./);

  const {SITE_CONFIG: config, SITE_LOCALES: locales} = window;
  for (const media of ['factoryPhoto02', 'techFilter', 'factoryPhoto01']) {
    assert.ok(fs.statSync(path.join(root, config.media[media])).size > 0, media);
    assert.ok(journal.includes(`data-config-src="media.${media}"`), media);
  }
  for (const language of ['en', 'es']) {
    const copy = locales[language].copy.journal;
    for (const key of ['eyebrow', 'title', 'description', 'allAction', 'factoryTag', 'factoryTitle', 'factoryDescription', 'factoryAlt', 'technologyTag', 'technologyTitle', 'technologyDescription', 'technologyAlt', 'partnershipsTag', 'partnershipsTitle', 'partnershipsDescription', 'partnershipsAlt', 'technologyAction', 'partnershipsAction']) {
      assert.ok(copy[key].trim(), `${language}.journal.${key}`);
    }
  }
  assert.match(html, /class="announcement-copy"[\s\S]*?class="announcement-message"[\s\S]*?class="announcement-link" href="#inquiry"/);
  assert.match(css, /\.announcement-copy\{[^}]*gap:(?:clamp\([^}]+\)|\d+px)/);
  assert.match(css, /@media\(max-width:700px\)[\s\S]*?\.announcement-copy\{[^}]*gap:\d+px/);
});

test('retired sample products cannot appear in the catalog or either language', () => {
  const {window} = harness();
  const retired = ['vital-200s', 'core-300', 'core-mini', 'eleva-300x', 'hair-dryer-red', 'hair-dryer-blue'];
  for (const id of retired) {
    assert.ok(!window.SITE_CONFIG.products.some(product => product.id === id), id);
    assert.ok(!window.SITE_CONFIG.featuredProducts.includes(id), id);
    for (const language of ['en', 'es']) assert.ok(!Object.hasOwn(window.SITE_LOCALES[language].productText, id), `${language}.${id}`);
  }
});

test('all category navigation surfaces include the canonical catalog categories', () => {
  const {window} = harness();
  const html = read('index.html');
  const surfaces = {
    desktop: /<nav\b[^>]*class="desktop-nav"[^>]*>([\s\S]*?)<\/nav>/,
    mobile: /<nav\b[^>]*id="mobile-menu"[^>]*>([\s\S]*?)<\/nav>/,
    cards: /<div class="category-grid">([\s\S]*?)<\/div>/,
    footer: /<div class="footer-column"><h3><!--copy:categories.all--><\/h3>([\s\S]*?)<\/div>/,
    filters: /<div class="filter-tabs"[^>]*>([\s\S]*?)<\/div>/,
  };
  for (const [name, pattern] of Object.entries(surfaces)) {
    const section = html.match(pattern)?.[1];
    assert.ok(section, `Missing category surface: ${name}`);
    const categories = [...section.matchAll(/data-(?:shop|filter)="([^"]+)"/g)].map(match => match[1]).filter(id => !['all', 'favorites'].includes(id));
    assert.deepEqual(categories, Array.from(window.SITE_CONFIG.categoryIds), name);
  }
});

test('only the five supplied HD hair dryers remain listed without invented prices or ratings', () => {
  const {window} = harness();
  const dryers = window.SITE_CONFIG.products.filter(product => product.category === 'hair-dryer');
  assert.deepEqual(Array.from(dryers, product => product.id), ['hd-8820', 'hd-8821', 'hd-8822', 'hd-8801', 'hd-9901']);
  for (const product of dryers) {
    for (const field of ['price', 'regular', 'rating', 'reviews']) assert.equal(product[field], null);
    assert.ok(fs.existsSync(path.join(root, window.SITE_CONFIG.media[product.image])));
    for (const language of ['en', 'es']) {
      const specifications = window.SITE_LOCALES[language].productText[product.id].specifications;
      assert.ok(specifications.length > 0);
    }
  }
  assert.equal(window.SITE_CONFIG.media.hairDryerRed, undefined);
  assert.equal(window.SITE_CONFIG.media.hairDryerBlue, undefined);
});

test('every static text and attribute binding resolves in both languages', () => {
  const {i18n} = harness();
  const html = read('index.html');
  const paths = [...html.matchAll(/<!--copy:([^>]+)-->/g), ...html.matchAll(/data-config-[a-z-]+="([^"]+)"/g)].map(match => match[1]);
  assert.ok(paths.length > 150);
  for (const language of ['en', 'es']) {
    i18n.selectLanguage(language);
    for (const key of paths) assert.equal(typeof i18n.read(key), 'string', `${language}.${key}`);
  }
});

test('missing translation keys fail explicitly', () => {
  assert.throws(() => harness({mutate: window => {delete window.SITE_LOCALES.es.ui.shared.emailLabel;}}), /Translation keys differ/);
});

test('placeholder mismatches fail explicitly', () => {
  assert.throws(() => harness({mutate: window => {window.SITE_LOCALES.es.meta.title += ' {missing}';}}), /Placeholders differ/);
});

test('translation arrays and product translations must cover the shared catalog', () => {
  assert.throws(() => harness({mutate: window => {window.SITE_LOCALES.es.technology.alts.pop();}}), /Translation keys differ|Array length differs/);
  assert.throws(() => harness({mutate: window => {window.SITE_CONFIG.products.push({...window.SITE_CONFIG.products[0], id: 'untranslated'});}}), /Product translations differ/);
});

test('URL language takes priority over the saved preference', () => {
  assert.equal(harness({url: 'https://atohome.cn/?lang=es', saved: 'en'}).i18n.language, 'es');
  assert.equal(harness({url: 'https://atohome.cn/?lang=en', saved: 'es'}).i18n.language, 'en');
});

test('saved preference and explicit invalid URL use documented defaults', () => {
  assert.equal(harness({saved: 'es'}).i18n.language, 'es');
  assert.equal(harness({saved: 'invalid'}).i18n.language, 'en');
  assert.equal(harness({url: 'https://atohome.cn/?lang=invalid', saved: 'es'}).i18n.language, 'en');
  assert.equal(harness().i18n.language, 'en');
});

test('EN to ES to EN preserves shared product data and stores the preference', () => {
  const {i18n, window, values, events} = harness();
  const original = JSON.stringify(window.SITE_CONFIG);
  const english = i18n.read('categories.air');
  i18n.selectLanguage('es');
  assert.notEqual(i18n.read('categories.air'), english);
  assert.equal(new URL(window.location.href).searchParams.get('lang'), 'es');
  assert.equal(values.get('atohome-language'), 'es');
  i18n.selectLanguage('en');
  assert.equal(i18n.read('categories.air'), english);
  assert.equal(JSON.stringify(window.SITE_CONFIG), original);
  assert.deepEqual(events, ['site-language-change', 'site-language-change']);
});

test('unknown language, missing text and unknown placeholders fail explicitly', () => {
  const {i18n} = harness();
  assert.throws(() => i18n.selectLanguage('fr'), /Unsupported language/);
  assert.throws(() => i18n.read('ui.missing'), /Missing/);
  assert.throws(() => i18n.format('{unknown}'), /Unknown placeholder/);
});

test('inquiry options agree with the mail allowlist and the main subscription remains separate', () => {
  const {window} = harness();
  const html = read('index.html');
  assert.equal([...html.matchAll(/data-newsletter=/g)].length, 1);
  assert.equal([...html.matchAll(/data-inquiry\s/g)].length, 1);
  assert.ok(!/type="radio" name="topic"/.test(html));
  assert.match(html, /name="message"[^>]*maxlength="2000"/);
  const messengerStart = html.indexOf('data-inquiry-group="messenger"');
  const messengerEnd = html.indexOf('</fieldset>', messengerStart);
  const emailLabel = html.indexOf('for="inquiry-email"');
  assert.ok(emailLabel > messengerStart && emailLabel < messengerEnd, 'Reply email belongs to the contact preference group');
  const channels = [...html.matchAll(/data-inquiry-contact="([^"]+)"/g)].map(match => match[1]).sort();
  assert.equal(channels.join(','), 'facebook,line,tel,telegram,wechat,whatsapp');
  for (const channel of channels) {
    const wrapper = html.match(new RegExp(`<div class="inquiry-contact" data-inquiry-contact="${channel}" hidden>([\\s\\S]*?)</div>`));
    assert.ok(wrapper, `${channel} input starts hidden`);
    assert.match(wrapper[1], new RegExp(`for="inquiry-contact-${channel}"`));
    assert.match(wrapper[1], new RegExp(`id="inquiry-contact-${channel}"[^>]*disabled`));
    assert.match(wrapper[1], /\brequired\b/);
  }
  const emailInput = html.match(/<input id="inquiry-email"[^>]*>/)?.[0];
  assert.ok(emailInput);
  assert.match(emailInput, /\brequired\b/);
  const {harness: googleHarness} = require('./helpers/google-harness.cjs');
  const groups = vm.runInContext('INQUIRY_GROUPS', googleHarness().context);
  for (const [id, group] of Object.entries(groups)) {
    const options = [...html.matchAll(/type="(?:checkbox|radio)" name="([^"]+)" value="([^"]+)" data-inquiry-option><span><!--copy:([^>]+)-->/g)].filter(match => match[1] === id);
    assert.deepEqual(options.map(match => match[2]), Object.keys(group.options));
    for (const option of options) {
      let label = window.SITE_LOCALES.en;
      for (const key of option[3].split('.')) label = label[key];
      assert.equal(label, group.options[option[2]], option[2]);
    }
  }
  for (const language of ['en', 'es']) {
    assert.equal(window.SITE_LOCALES[language].copy.footer.newsletter, undefined);
    assert.equal(window.SITE_LOCALES[language].copy.footer.inquiry.topics, undefined);
    assert.equal(window.SITE_LOCALES[language].copy.footer.inquiry.messageLabel,
      language === 'en' ? 'Others (Enter below)' : 'Otros (escribe abajo)');
    assert.match(window.SITE_LOCALES[language].copy.footer.inquiry.emailLabel, /required|obligatorio/);
    for (const channel of channels) {
      assert.ok(window.SITE_LOCALES[language].copy.footer.inquiry.contactDetails[channel]);
    }
    assert.ok(window.SITE_LOCALES[language].ui.inquiry.invalidContact);
    assert.ok(window.SITE_LOCALES[language].copy.footer.inquiry.clearContact);
  }
  assert.equal([...html.matchAll(/type="radio" name="messenger"/g)].length, 6);
  assert.doesNotMatch(html, /type="checkbox" name="messenger"/);
  assert.match(html, /id="inquiry-clear-contact"[^>]*type="button"/);
  assert.ok(JSON.parse(read('google-apps-script/appsscript.json')).oauthScopes.includes('https://www.googleapis.com/auth/script.send_mail'));
});

test('Pages includes all runtime scripts and language resources', () => {
  const workflow = read('.github/workflows/pages.yml');
  for (const file of ['index.html', 'styles.css', 'app.js', 'i18n.js', 'google-form.js', 'inquiry.js', 'factory-gallery.js', 'site.config.js', 'CNAME', '.nojekyll']) {
    assert.ok(workflow.includes(file), `Missing publication entry: ${file}`);
    assert.ok(fs.existsSync(path.join(root, file)));
  }
  assert.match(workflow, /cp -R locales _site\/locales/);
  assert.match(workflow, /cp -R assets _site\/assets/);
});

test('inquiry v5 uses the shared Google endpoint and the concise question labels', () => {
  const {window} = harness();
  const appScript = read('google-apps-script/Code.gs');
  assert.match(appScript, /atohome inquiry v5 ready/);
  assert.match(appScript, /inquiryContactDetails_\(values\.contactDetails, selections\)/);
  assert.match(read('inquiry.js'), /contactDetails: JSON\.stringify\(contactDetails\)/);
  assert.equal(window.SITE_LOCALES.en.copy.footer.inquiry.configurationLabel, 'What are your configuration requirements?');
  assert.equal(window.SITE_CONFIG.inquiry.endpoint, window.SITE_CONFIG.newsletter.endpoint);
});
