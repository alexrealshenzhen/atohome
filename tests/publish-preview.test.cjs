'use strict';

const assert = require('node:assert/strict');
const {test} = require('node:test');
const {create} = require('../admin/publish-preview.js');

const baseline = () => ({
  config:{brand:{name:'Atohome'},products:[{id:'jh02'}],media:{hero:'assets/hero.webp'}},
  locales:{en:{copy:{title:'Home'},productText:{jh02:{name:'Air purifier'}}},es:{copy:{title:'Inicio'},productText:{jh02:{name:'Purificador'}}}},
});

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
