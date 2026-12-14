'use strict';

const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {build} = require('../scripts/build-site.cjs');
const {create} = require('../admin/config-model.js');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'artifacts', 'cloudflare-admin-test');
const read = file => fs.readFileSync(path.join(output, file), 'utf8');

before(() => build({outDir: output}));
after(() => fs.rmSync(output, {recursive: true, force: true}));

test('ships the admin and all local page dependencies without exposing internal files', () => {
  const html = read('admin/index.html');
  for (const [, url] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (/^(?:#|https?:)/.test(url)) continue;
    const pathname = new URL(url, 'https://atohome.cn/admin/').pathname;
    const file = path.join(output, pathname);
    assert.ok(file.startsWith(output + path.sep), url + ' must stay in the deployment');
    assert.ok(fs.existsSync(file), url + ' must resolve in the built admin');
  }
  for (const file of ['admin/README.md', 'admin/github-publisher.js', 'migrations', 'wrangler.json', 'content', 'tests', 'docs', 'functions', 'api', 'vercel.json', '.git', '.dev.vars', 'node_modules', 'package.json', 'package-lock.json']) {
    assert.equal(fs.existsSync(path.join(output, file)), false, file + ' must not be a public static asset');
  }
});

test('the editor receives original repository media paths from the single authored config', () => {
  assert.equal(read('admin/site.config.js'), fs.readFileSync(path.join(root, 'site.config.js'), 'utf8'));
  assert.match(read('admin/index.html'), /src="\/admin\/site\.config\.js\?v=[a-f0-9]{12}"/);
  const context = vm.createContext({window: {}});
  for (const file of ['admin/site.config.js', 'locales/en.js', 'locales/es.js']) vm.runInContext(read(file), context);
  const snapshot = JSON.parse(JSON.stringify({config: context.window.SITE_CONFIG, locales: context.window.SITE_LOCALES}));
  assert.deepEqual(create(snapshot).validate(snapshot), []);
  assert.ok(Object.values(snapshot.config.media).some(value => value.startsWith('assets/')));
  assert.equal(Object.values(snapshot.config.media).some(value => value.startsWith('/assets/')), false);
  assert.match(read('site.config.js'), /"\/assets\//, 'storefront URLs must still work on nested pages');
});

test('all paths reach canonical authorization before Pages resolves encoded static file paths', () => {
  const routes = JSON.parse(read('_routes.json'));
  assert.equal(routes.version, 1);
  const matches = (pattern, pathname) => new RegExp('^' + pattern.split('*').map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$').test(pathname);
  const invokesFunction = pathname => routes.include.some(pattern => matches(pattern, pathname)) && !routes.exclude.some(pattern => matches(pattern, pathname));
  for (const pathname of ['/api/deployments', '/api/deployments/' + 'a'.repeat(40), '/admin', '/admin/', '/admin/admin.js', '/admin/site.config.js', '/%61dmin/', '/admin%2fadmin.js', '//admin/admin.js', '/ADMIN/admin.js', '/', '/es/', '/products/jh18/', '/assets/factory-01.webp', '/site.config.js', '/api/other']) {
    assert.equal(invokesFunction(pathname), true, pathname + ' must require authorization');
  }
});

test('admin is uncached and excluded from search while the official storefront stays indexable', () => {
  const headers = read('_headers');
  assert.match(headers, /\/admin\r?\n\s+Cache-Control: no-store\r?\n\s+X-Robots-Tag: noindex/);
  assert.match(headers, /\/admin\/\*\r?\n\s+Cache-Control: no-store\r?\n\s+X-Robots-Tag: noindex/);
  assert.match(read('admin/index.html'), /name="robots" content="noindex, nofollow"/);
  assert.doesNotMatch(read('index.html'), /name="robots" content="noindex/);
  assert.doesNotMatch(read('sitemap.xml'), /\/admin/);
  assert.match(read('robots.txt'), /Disallow: \/admin/);
});
