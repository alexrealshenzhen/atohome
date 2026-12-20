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
