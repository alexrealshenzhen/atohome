'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {test} = require('node:test');
const {create} = require('../admin/config-model.js');
const root = path.resolve(__dirname, '..');
const context = vm.createContext({window: {}});
for (const file of ['site.config.js', 'locales/en.js', 'locales/es.js']) vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
const initial = JSON.parse(JSON.stringify({config:context.window.SITE_CONFIG,locales:context.window.SITE_LOCALES}));
const fresh = () => structuredClone(initial);
const model = create(initial);

test('editor accepts the real storefront configuration', () => assert.deepEqual(model.validate(initial), []));

test('legacy bilingual image descriptions retain supported brand placeholders without losing draft changes', () => {
  const draft = fresh();
  const paths = ['copy.hero.slides.2.blackFridayImageAlt', 'copy.hero.slides.3.petHeroImageAlt', 'copy.hero.slides.4.airHeroImageAlt', 'copy.solutions.items.2.sleepSolutionImageAlt'];
  for (const lang of ['en', 'es']) {
    for (const path of paths) {
      const keys = path.split('.'), last = keys.pop();
      keys.reduce((node, key) => node[key], draft.locales[lang])[last] = lang === 'en' ? 'Legacy image for {brand}' : 'Imagen anterior de {brand}';
    }
  }
  draft.config.brand.name = 'Unpublished draft brand';
  draft.locales.en.productText[draft.config.products[0].id].summary = 'Keep this unrelated draft edit';
  const originalDraft = structuredClone(draft);
  assert.deepEqual(model.validate(draft), []);
  assert.equal(model.canRestore(draft), true);
  assert.deepEqual(draft, originalDraft, 'validation must not replace or rewrite draft content');
});

test('localized fields may add globally available storefront placeholders in both languages', () => {
  const draft = fresh();
  for (const lang of ['en', 'es']) draft.locales[lang].copy.common.link += ' {brand} {contactEmail} {slideCount}';
  assert.deepEqual(model.validate(draft), []);
});

test('unknown and context-specific placeholders still fail with explicit supported-name guidance', () => {
  const path = 'locales.en.copy.hero.slides.2.blackFridayImageAlt';
  for (const name of ['unknownVariable', 'name']) {
    const message = model.fieldError(path, 'Image of {' + name + '}');
    assert.match(message, new RegExp('\\{' + name + '\\}'));
    assert.match(message, /不支持/);
    assert.match(message, /\{brand\}/);
    assert.doesNotMatch(message, /请保留原有占位符：此项不使用占位符/);
  }
  const draft = fresh();
  for (const lang of ['en', 'es']) draft.locales[lang].copy.hero.slides[2].blackFridayImageAlt = 'Image of {unknownVariable}';
  assert.ok(model.validate(draft).some(error => error.path.endsWith('.blackFridayImageAlt')));
});

test('original required and contextual placeholders remain mandatory', () => {
  assert.match(model.fieldError('locales.en.meta.title', 'Plain title'), /\{brand\}/);
  assert.match(model.fieldError('locales.en.copy.factoryGallery.showPhoto', '{brand} {index}'), /\{title\}/);
  assert.ok(model.fieldError('config.media.holidayHero', 'assets/{brand}.webp'), 'shared configuration does not perform localized interpolation');
});

test('optional global placeholders must still agree across English and Spanish', () => {
  const draft = fresh();
  draft.locales.en.copy.hero.slides[2].blackFridayImageAlt = 'Image of {brand}';
  assert.ok(model.validate(draft).some(error => error.path === 'locales.es.copy.hero.slides.2.blackFridayImageAlt' && error.message.includes('两种语言')));
});
test('editor rejects incomplete backup structure and wrong nested types without throwing', () => {
  for (const snapshot of [null, {}, {config:[],locales:initial.locales}, {...initial,config:{products:[]}}, {...initial,locales:{en:{},es:{}}}]) {
    assert.ok(model.validate(snapshot).length);
    assert.equal(model.canRestore(snapshot), false);
  }
});
test('editor rejects unsafe URLs, missing placeholders and empty required fields at their paths', () => {
  const draft = fresh();
  draft.config.media.holidayHero = 'javascript:alert(1)';
  draft.config.newsletter.endpoint = 'relative/path';
  draft.config.inquiry.endpoint = 'relative/path';
  draft.config.brand.name = '';
  draft.locales.en.meta.title = 'Title without its brand placeholder';
  const paths = model.validate(draft).map(error => error.path);
  for (const name of ['config.media.holidayHero','config.newsletter.endpoint','config.brand.name','locales.en.meta.title']) assert.ok(paths.includes(name), name);
  assert.equal(model.canRestore(draft), true, 'incomplete but structurally usable drafts remain recoverable');
});
test('editor rejects duplicate products, dangling references, invalid numbers and blank specs', () => {
  const draft = fresh();
  draft.config.products.push({...draft.config.products[0]});
  draft.config.products[0].rating = 8;
  draft.config.products[0].image = 'missing-media';
  draft.locales.en.productText[draft.config.products[0].id].specifications.push({label:'',value:''});
  const errors = model.validate(draft);
  for (const ending of ['.id','.rating','.image','.label','.value']) assert.ok(errors.some(error => error.path.endsWith(ending)), ending);
});
test('editor checks bilingual arrays, types and placeholders and gallery content counts', () => {
  const draft = fresh();
  draft.locales.es.copy.hero.slides.pop();
  draft.locales.en.copy.factoryGallery.photos.pop();
  draft.locales.es.meta.title = '{unexpected}';
  const errors = model.validate(draft);
  assert.ok(errors.some(error => error.path === 'locales.es.copy.hero.slides'));
  assert.ok(errors.some(error => error.path === 'locales.en.copy.factoryGallery.photos'));
  assert.ok(errors.some(error => error.message.includes('占位符')));
});
test('expert import rejects credentials and prototype keys', () => {
  for (const fragment of ['"__proto__":{"polluted":true}', '"token":"test-only-token"']) {
    const draft = JSON.parse(JSON.stringify(initial).replace('{', '{'+fragment+','));
    assert.equal(model.canRestore(draft), false);
    assert.ok(model.validate(draft).length);
  }
  assert.equal({}.polluted, undefined);
});

test('editor retains fixed storefront gallery positions', () => {
  const draft = fresh();
  for (const key of ['photos','videos']) {
    draft.config.factoryGallery[key].push(...Array.from({length:3},()=>({...draft.config.factoryGallery[key][0]})));
    for (const lang of ['en','es']) draft.locales[lang].copy.factoryGallery[key].push(...Array.from({length:3},()=>({...draft.locales[lang].copy.factoryGallery[key][0]})));
  }
  const paths = model.validate(draft).map(error=>error.path);
  for (const field of ['config.factoryGallery.photos','config.factoryGallery.videos']) assert.ok(paths.includes(field),field);
});

test('editor rejects nontext extra locale fields accepted by neither runtime language', () => {
  const draft = fresh();
  for (const lang of ['en','es']) draft.locales[lang].copy.extra = {number:12};
  assert.equal(model.canRestore(draft),false);
});

test('editor validates the fixed bilingual FAQ without requiring retired technology configuration', () => {
  assert.equal(initial.config.technology, undefined);
  assert.deepEqual(model.validate(initial), []);
  const draft = fresh();
  draft.locales.en.copy.faq.questions[0].answer = '';
  draft.locales.es.copy.faq.questions.pop();
  const paths = model.validate(draft).map(error => error.path);
  assert.ok(paths.includes('locales.en.copy.faq.questions.0.answer'));
  assert.ok(paths.includes('locales.es.copy.faq.questions'));
});

test('migrate backfills additive schema fields for legacy v2 drafts without mutating input or accepting corrupt objects', () => {
  // 1. Pre-3168958 draft (missing organizationDetails, faq, llms, stories, categoryDescriptions) with a custom category
  const pre316 = fresh();
  delete pre316.config.geo.structuredData.organizationDetails;
  delete pre316.config.geo.structuredData.faq;
  delete pre316.config.geo.llms;
  delete pre316.config.geo.stories;
  pre316.config.brand.name = 'Draft Brand';
  for (const lang of ['en', 'es']) delete pre316.locales[lang].copy.catalog.categoryDescriptions;
  const frozenPre316 = structuredClone(pre316);
  assert.equal(model.canRestore(pre316), false);
  const migrated316 = model.migrate(pre316);
  assert.equal(migrated316.migrated, true);
  assert.deepEqual(pre316, frozenPre316, 'migrate must not mutate its input');
  assert.equal(migrated316.snapshot.config.brand.name, 'Draft Brand');
  assert.deepEqual(model.validate(migrated316.snapshot), []);
  assert.equal(model.canRestore(migrated316.snapshot), true);

  // 2. Pre-92af39a draft (no config.geo at all, plus a custom category & deleted baseline category)
  const preGeo = fresh();
  delete preGeo.config.geo;
  preGeo.config.categoryIds = preGeo.config.categoryIds.filter(id => id !== 'filters').concat('humidifiers');
  preGeo.config.products = preGeo.config.products.filter(p => p.category !== 'filters');
  preGeo.config.featuredProducts = preGeo.config.featuredProducts.filter(id => preGeo.config.products.some(p => p.id === id));
  for (const lang of ['en', 'es']) {
    delete preGeo.locales[lang].categories.filters;
    preGeo.locales[lang].categories.humidifiers = lang === 'en' ? 'Humidifiers' : 'Humidificadores';
    for (const id of Object.keys(preGeo.locales[lang].productText)) {
      if (!preGeo.config.products.some(p => p.id === id)) delete preGeo.locales[lang].productText[id];
    }
    delete preGeo.locales[lang].copy.catalog.categoryDescriptions;
  }
  assert.equal(model.canRestore(preGeo), false);
  const migratedGeo = model.migrate(preGeo);
  assert.equal(migratedGeo.migrated, true);
  assert.deepEqual(model.validate(migratedGeo.snapshot), []);
  assert.equal(Object.hasOwn(migratedGeo.snapshot.locales.en.copy.catalog.categoryDescriptions, 'filters'), false);
  assert.ok(migratedGeo.snapshot.locales.en.copy.catalog.categoryDescriptions.humidifiers.length > 0);

  // 3. Corrupt, incomplete, wrong-type, or unsafe objects must never become restorable
  const wrongGeo = fresh();
  wrongGeo.config.geo = 'invalid-string';
  const unsafe = JSON.parse(JSON.stringify(preGeo).replace('{', '{"__proto__":{"polluted":true},'));
  for (const bad of [null, {}, {config: {products: []}, locales: initial.locales}, {config: initial.config, locales: {en: {}, es: {}}}, wrongGeo, unsafe]) {
    const res = model.migrate(bad);
    assert.equal(model.canRestore(res.snapshot), false);
  }
});
