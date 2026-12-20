const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('GEO permission has one fixed owner and the admin shell hides the menu by default', async () => {
  const sessions = await import('../functions/_auth-session.js');
  assert.equal(sessions.GEO_ADMIN_ID, '48919385');
  assert.equal(sessions.canManageGeo('48919385'), true);
  assert.equal(sessions.canManageGeo('123'), false);
  assert.equal(sessions.canManageGeo(48919385), false);

  const html = fs.readFileSync('admin/index.html', 'utf8');
  const js = fs.readFileSync('admin/admin.js', 'utf8');
  const geoJs = fs.readFileSync('admin/geo-workbench.js', 'utf8');
  assert.match(html, /data-view="geo" data-geo-only hidden/);
  assert.match(html, /src="geo-workbench\.js"/);
  assert.match(js, /publisher\.request\('geo'\)/);
  assert.match(js, /state\.canManageGeo/);
  assert.match(js, /view!=='geo'\|\|state\.canManageGeo/);
  assert.match(js, /window\.GeoWorkbench/);
  assert.match(js, /geo:\{title:'按页面检查 GEO 与发布前体检'/);
  assert.match(js, /data-admin-login/);
  assert.match(js, /categoryDescriptions\[id\]/);
  assert.match(geoJs, /meta\.title/);
  assert.match(geoJs, /meta\.description/);
});

test('GEO API gate consumes server session capability and denies ordinary admins', async () => {
  const {createHandler} = await import('../functions/api/admin/[[path]].js');
  const request = new Request('https://atohome.cn/api/admin/geo');
  const base = {env:{}, request};
  const denied = await createHandler({storeFactory: () => { throw new Error('store must not be opened'); }} )({...base, data:{adminId:'123', canManageGeo:false}});
  assert.equal(denied.status, 403);
  const allowed = await createHandler({storeFactory: () => { throw new Error('store must not be opened'); }} )({...base, data:{adminId:'48919385', canManageGeo:true}});
  assert.equal(allowed.status, 200);
  assert.deepEqual(await allowed.json(), {enabled:true, githubId:'48919385'});
});

test('categoryDescriptions stays in sync when categories are added or removed', () => {
  const {loadConfiguration} = require('../scripts/build-site.cjs');
  const ConfigEditorModel = require('../admin/config-model.js');
  const baseline = loadConfiguration();
  const model = ConfigEditorModel.create(baseline);

  const missingDesc = structuredClone(baseline);
  missingDesc.config.categoryIds.push('humidifier');
  missingDesc.locales.en.categories.humidifier = 'Humidifier';
  missingDesc.locales.es.categories.humidifier = 'Humidificador';
  assert.ok(model.validate(missingDesc).some(e => e.path === 'locales.en.copy.catalog.categoryDescriptions.humidifier'));

  missingDesc.locales.en.copy.catalog.categoryDescriptions.humidifier = 'Explore OEM & ODM humidifier models.';
  missingDesc.locales.es.copy.catalog.categoryDescriptions.humidifier = 'Explora los modelos OEM y ODM de humidifier.';
  assert.deepEqual(model.validate(missingDesc), []);

  const orphanDesc = structuredClone(missingDesc);
  orphanDesc.config.categoryIds = orphanDesc.config.categoryIds.filter(id => id !== 'humidifier');
  delete orphanDesc.locales.en.categories.humidifier;
  delete orphanDesc.locales.es.categories.humidifier;
  assert.ok(model.validate(orphanDesc).some(e => e.path === 'locales.en.copy.catalog.categoryDescriptions.humidifier'));

  delete orphanDesc.locales.en.copy.catalog.categoryDescriptions.humidifier;
  delete orphanDesc.locales.es.copy.catalog.categoryDescriptions.humidifier;
  assert.deepEqual(model.validate(orphanDesc), []);
});

test('detailImages validation enforces matching bilingual alts and GeoWorkbench converts story lists', () => {
  const {loadConfiguration} = require('../scripts/build-site.cjs');
  const ConfigEditorModel = require('../admin/config-model.js');
  const GeoWorkbench = require('../admin/geo-workbench.js');
  const baseline = loadConfiguration();
  const model = ConfigEditorModel.create(baseline);

  const missingAlt = structuredClone(baseline);
  missingAlt.config.products[0].detailImages = ['jh01'];
  missingAlt.locales.en.productText[missingAlt.config.products[0].id].detailImageAlts = ['Front view'];
  missingAlt.locales.es.productText[missingAlt.config.products[0].id].detailImageAlts = [''];
  assert.ok(model.validate(missingAlt).some(e => e.path.includes('detailImageAlts')));

  missingAlt.locales.es.productText[missingAlt.config.products[0].id].detailImageAlts = ['Vista frontal'];
  assert.deepEqual(model.validate(missingAlt), []);

  delete missingAlt.config.products[0].detailImages;
  delete missingAlt.locales.en.productText[missingAlt.config.products[0].id].detailImageAlts;
  delete missingAlt.locales.es.productText[missingAlt.config.products[0].id].detailImageAlts;
  assert.deepEqual(model.validate(missingAlt), []);

  const body = GeoWorkbench.blocksToBody([
    {type: 'paragraph', text: 'Intro paragraph.'},
    {type: 'heading', text: 'Models'},
    {type: 'list', items: ['JH01: 100 m3/h', 'JH02: 120 m3/h']},
  ]);
  assert.equal(body, 'Intro paragraph.\n\n## Models\n\n- JH01: 100 m3/h\n- JH02: 120 m3/h');

  const js = fs.readFileSync('admin/admin.js', 'utf8');
  for (const token of ['move-product', 'duplicate-product', 'modal-add-detail', 'check-baseline', 'reload-latest', 'geo-load-story']) {
    assert.ok(js.includes(token), token);
  }
});
