'use strict';

const assert = require('node:assert/strict');
const {test} = require('node:test');
const {create, differences, restore} = require('../admin/publish-preview.js');

const baseline = () => ({
  config:{brand:{name:'Atohome'},products:[{id:'jh02'}],media:{hero:'assets/hero.webp'}},
  locales:{en:{copy:{title:'Home'},productText:{jh02:{name:'Air purifier'}}},es:{copy:{title:'Inicio'},productText:{jh02:{name:'Purificador'}}}},
});

const diff = (original, current) => differences({
  originalConfig:original.config, config:current.config,
  originalLocales:original.locales, locales:current.locales,
});

function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

test('preview lists changed sections and generates a short message from the actual changed areas', () => {
  const original=baseline(), current=structuredClone(original);
  current.config.products.push({id:'jh03'});
  current.locales.en.productText.jh02.name='Updated product';
  current.config.media.hero='assets/uploads/hero.webp';

  assert.deepEqual(create({...original,...current,originalConfig:original.config,originalLocales:original.locales,mediaCount:2}), {
    changes:['站点配置：商品目录、媒体引用','英文内容：商品文案','本次引用的上传素材：2 项'],
    message:'content: update catalog, media, and English copy',
  });
});

test('preview never includes changed secret-like values in its visible summary', () => {
  const original=baseline(), current=structuredClone(original);
  original.config.newsletter={endpoint:'https://example.test/old-private-path'};
  current.config.newsletter={endpoint:'https://example.test/new-private-path'};
  const result=create({originalConfig:original.config,config:current.config,originalLocales:original.locales,locales:current.locales});

  assert.deepEqual(result.changes,['站点配置：订阅设置']);
  assert.equal(result.message,'content: update site settings');
  assert.doesNotMatch(JSON.stringify(result),/example\.test|private-path/);
});

test('preview handles bilingual copy, media-only changes, and a no-diff republish', () => {
  const original=baseline(), current=structuredClone(original);
  current.locales.en.copy.title='Updated home';
  current.locales.es.copy.title='Inicio actualizado';
  assert.equal(create({originalConfig:original.config,config:current.config,originalLocales:original.locales,locales:current.locales}).message,'content: update bilingual copy');

  assert.equal(create({originalConfig:original.config,config:original.config,originalLocales:original.locales,locales:original.locales,mediaCount:1}).message,'content: add media assets');
  assert.deepEqual(create({originalConfig:original.config,config:original.config,originalLocales:original.locales,locales:original.locales}), {
    changes:['未检测到配置或上传素材差异'],
    message:'content: republish storefront',
  });
});

test('differences reports only net changes and ignores object key order', () => {
  const original=baseline(), current=structuredClone(original);
  current.config.brand.name='Temporary name';
  current.config.brand.name=original.config.brand.name;
  current.config.products.push({id:'temporary'});
  current.config.products.pop();
  current.config.media={hero:'temporary.webp', extra:'temporary.webp'};
  current.config.media={hero:original.config.media.hero};
  current.locales.en.copy.title='Temporary title';
  current.locales.en.copy.title=original.locales.en.copy.title;
  current.config={media:current.config.media,products:current.config.products,brand:current.config.brand};

  assert.deepEqual(diff(original, current), []);
  assert.deepEqual(differences({}), []);
  assert.deepEqual(diff(current, structuredClone(current)), []);
});

test('differences recurses through config and preserves literal media path segments', () => {
  const original=baseline(), current=structuredClone(original);
  current.config.brand.name='New brand';
  current.config.media.hero='assets/uploads/new-hero.webp';
  current.config.media['detail.front']='assets/uploads/detail.webp';

  assert.deepEqual(diff(original, current), [
    {path:['config','brand','name'],label:'站点配置 / 品牌资料 / 名称',before:'Atohome',after:'New brand'},
    {path:['config','media','hero'],label:'站点配置 / 媒体引用 / 首页主视觉',before:'assets/hero.webp',after:'assets/uploads/new-hero.webp'},
    {path:['config','media','detail.front'],label:'站点配置 / 媒体引用 / detail.front',before:undefined,after:'assets/uploads/detail.webp'},
  ]);
  const entry=diff(original, current).at(-1);
  const restored=restore(current, entry);
  assert.equal(Object.hasOwn(restored.config.media, 'detail.front'), false);
  assert.equal(Object.hasOwn(restored.config.media, 'detail'), false);
});

test('differences identifies English and Spanish copy and ignores other locales', () => {
  const original=baseline(), current=structuredClone(original);
  current.locales.en.copy.title='New home';
  current.locales.es.productText.jh02.name='Nuevo purificador';
  current.locales.fr={copy:{title:'Accueil'}};

  assert.deepEqual(diff(original, current), [
    {path:['locales','en','copy','title'],label:'英文内容 / 页面文案 / 标题',before:'Home',after:'New home'},
    {path:['locales','es','productText','jh02','name'],label:'西班牙文内容 / 商品文案 / jh02 / 名称',before:'Purificador',after:'Nuevo purificador'},
  ]);
});

test('sorting arrays produces one atomic difference per list', () => {
  const original=baseline();
  original.config.featuredProducts=['jh02','jh03'];
  original.config.categoryIds=['air','filters'];
  original.locales.en.copy.hero={slides:[{title:'First'},{title:'Second'}]};
  const current=structuredClone(original);
  current.config.featuredProducts.reverse();
  current.config.categoryIds.reverse();
  current.locales.en.copy.hero.slides.reverse();

  const entries=diff(original, current);
  assert.deepEqual(entries.map(entry => entry.path), [
    ['config','featuredProducts'], ['config','categoryIds'], ['locales','en','copy','hero','slides'],
  ]);
  assert.deepEqual(entries[0].before, ['jh02','jh03']);
  assert.deepEqual(entries[0].after, ['jh03','jh02']);
  assert.deepEqual(entries.reduce(restore, current), original);
});

test('product insertion, deletion, reordering and edits restore the whole array safely', () => {
  const original=baseline();
  original.config.products=[{id:'jh02',price:10},{id:'jh03',price:20},{id:'jh04',price:30}];
  const variants=[
    [...original.config.products,{id:'jh05',price:40}],
    original.config.products.slice(1),
    [...original.config.products].reverse(),
    [{id:'jh02',price:11},...original.config.products.slice(1)],
    [],
  ];
  for (const products of variants) {
    const current={...structuredClone(original),config:{...structuredClone(original.config),products}};
    const entries=diff(original, current);
    assert.deepEqual(entries, [{path:['config','products'],label:'站点配置 / 商品目录',before:original.config.products,after:products}]);
    assert.deepEqual(restore(current, entries[0]), original);
  }
});

test('object property order inside arrays does not create a difference', () => {
  const original=baseline(), current=structuredClone(original);
  original.config.products=[{id:'jh02',details:{price:10,active:true}}];
  current.config.products=[{details:{active:true,price:10},id:'jh02'}];
  assert.deepEqual(diff(original, current), []);
});

test('added and deleted fields carry undefined and restore with deletion or insertion', () => {
  const original=baseline(), current=structuredClone(original);
  current.config.brand.tagline='Fresh air';
  delete current.config.media.hero;
  current.locales.en.copy.description='Welcome';
  delete current.locales.es.copy.title;

  const entries=diff(original, current);
  assert.deepEqual(entries.map(({path,before,after}) => ({path,before,after})), [
    {path:['config','brand','tagline'],before:undefined,after:'Fresh air'},
    {path:['config','media','hero'],before:'assets/hero.webp',after:undefined},
    {path:['locales','en','copy','description'],before:undefined,after:'Welcome'},
    {path:['locales','es','copy','title'],before:'Inicio',after:undefined},
  ]);
  for (const entry of entries) {
    assert.equal(Object.hasOwn(entry, 'before'), true);
    assert.equal(Object.hasOwn(entry, 'after'), true);
  }
  assert.deepEqual(entries.reduce(restore, current), original);
  assert.equal(Object.hasOwn(restore(current, entries[0]).config.brand, 'tagline'), false);
});

test('object creation, deletion, empty objects and type changes restore exactly', () => {
  const values=[undefined,{}, {nested:{title:'Original'}}, null, [], ['item'], '', false, 0];
  for (const before of values) {
    for (const after of values) {
      const original={config:{},locales:{en:{},es:{}}};
      const current=structuredClone(original);
      if (before !== undefined) original.config.extra=before;
      if (after !== undefined) current.config.extra=after;
      const entries=diff(original, current);
      if (before === after) assert.deepEqual(entries, []);
      else assert.ok(entries.length > 0);
      assert.deepEqual(entries.reduce(restore, current), original);
    }
  }
});

test('restoring one entry preserves other pending changes and never mutates frozen inputs', () => {
  const original=baseline(), current=structuredClone(original);
  current.config.brand.name='New brand';
  current.locales.en.copy.title='New home';
  const originalCopy=structuredClone(original), currentCopy=structuredClone(current);
  freeze(original);
  freeze(current);
  const entries=freeze(diff(original, current));
  const restored=restore(current, entries[0]);

  assert.equal(restored.config.brand.name, 'Atohome');
  assert.equal(restored.locales.en.copy.title, 'New home');
  assert.deepEqual(diff(original, restored), [entries[1]]);
  assert.deepEqual(original, originalCopy);
  assert.deepEqual(current, currentCopy);
  assert.notEqual(restored, current);
  assert.notEqual(restored.locales, current.locales);
});

test('difference values and restored values share no mutable references with inputs or entries', () => {
  const original=baseline(), current=structuredClone(original);
  current.config.products.push({id:'jh03'});
  const entry=diff(original, current)[0];
  entry.before[0].id='Restored ID';
  entry.after[0].id='Preview ID';
  assert.equal(original.config.products[0].id, 'jh02');
  assert.equal(current.config.products[0].id, 'jh02');

  const entryCopy=structuredClone(entry);
  const restored=restore(current, freeze(entry));
  restored.config.products[0].id='Changed after restore';
  restored.locales.en.copy.title='Changed copy';
  assert.deepEqual(entry, entryCopy);
  assert.equal(current.locales.en.copy.title, 'Home');
  assert.equal(current.config.products[0].id, 'jh02');
});

test('restore creates missing object parents but does not create parents when deleting an absent field', () => {
  const snapshot=freeze({config:{},locales:{}});
  const path=['locales','es','copy','title'];
  assert.deepEqual(restore(snapshot, {path,before:'Inicio'}), {config:{},locales:{es:{copy:{title:'Inicio'}}}});
  const restored=restore(snapshot, {path,before:undefined});
  assert.deepEqual(restored, snapshot);
  assert.notEqual(restored, snapshot);
});

test('restore rejects prototype keys, unsupported roots and malformed paths', () => {
  const snapshot=freeze(baseline());
  const paths=[
    ['config','__proto__','polluted'], ['config','brand','constructor','polluted'],
    ['locales','en','copy','prototype'], ['locales','es','__proto__'],
    ['config'], ['locales'], ['locales','en'], ['locales','fr','copy','title'],
    ['other','brand'], ['config',''], ['config',0], ['config',null], ['config',{}],
    ['config',Symbol('key')], ['config',,'name'], 'config.brand.name', [], null, undefined,
  ];
  for (const path of paths) {
    assert.throws(() => restore(snapshot, {path,before:'polluted'}), TypeError);
  }
  assert.throws(() => restore(snapshot, null), TypeError);
  assert.equal(Object.hasOwn(Object.prototype, 'polluted'), false);
  assert.deepEqual(snapshot, baseline());
});

test('differences rejects prototype paths rather than hiding or emitting unsafe entries', () => {
  for (const key of ['__proto__','prototype','constructor']) {
    const original=baseline(), current=structuredClone(original);
    Object.defineProperty(current.config.brand, key, {value:'unsafe',enumerable:true});
    assert.throws(() => diff(original, current), TypeError);
    assert.throws(() => diff(current, current), TypeError);
    const localized=baseline();
    Object.defineProperty(localized.locales.es.copy, key, {value:'unsafe',enumerable:true});
    assert.throws(() => diff(original, localized), TypeError);
  }
});

test('restore refuses paths into array indices or existing scalar parents', () => {
  const snapshot=freeze(baseline());
  for (const path of [
    ['config','products','0','id'],
    ['config','brand','name','title'],
    ['locales','en','copy','title','value'],
  ]) {
    assert.throws(() => restore(snapshot, {path,before:'old'}), TypeError);
  }
  assert.deepEqual(snapshot, baseline());
});
