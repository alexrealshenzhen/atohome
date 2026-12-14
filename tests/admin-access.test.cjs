const {test, before} = require('node:test');
const assert = require('node:assert/strict');
const {env, invoke, signed} = require('./auth-fixtures.cjs');
let createMiddleware, sessions;

before(async () => {
  ({createMiddleware} = await import('../functions/_middleware.js'));
  sessions = await import('../functions/_auth-session.js');
});

test('anonymous assets, API and encoded admin paths are blocked before static routing', async () => {
  for (const path of ['/admin', '/admin/', '/admin/index.html', '/admin/admin.js?v=1', '/admin/site.config.js',
    '/api/admin/config', '/api/admin/publish', '/api%2fadmin/config', '/API/ADMIN/config', '/api/deployments', '/api/deployments/' + 'a'.repeat(40), '/%61dmin/', '//admin/', '/foo%2f..%2fadmin/',
    '/foo%5c..%5cadmin/', '/ADMIN/', '/api%2fdeployments/a', '/%61dmin%2fadmin.js']) {
    const {result, calls} = await invoke({path});
    assert.equal(result.status, 401, path);
    assert.equal(calls, 0, path);
    assert.equal(result.headers.get('cache-control'), 'private, no-store');
  }
});

test('only anonymous admin document entry points redirect to login', async () => {
  for (const path of ['/admin', '/admin/', '/admin/index.html']) {
    const {result, calls} = await invoke({path, headers: {Accept: 'text/html,application/xhtml+xml', 'Sec-Fetch-Dest': 'document'}});
    assert.equal(result.status, 302);
    assert.equal(result.headers.get('Location'), '/admin/auth/login');
    assert.equal(calls, 0);
  }
  for (const options of [{path: '/admin/admin.js'}, {path: '/api/deployments/a'}, {method: 'POST'}, {headers: {Accept: 'text/html', 'Sec-Fetch-Dest': 'empty'}}]) {
    const {result} = await invoke({headers: {Accept: 'text/html'}, ...options});
    assert.equal(result.status, 401);
  }
});

test('missing or invalid configuration fails closed even with a signed session', async () => {
  const token = await signed();
  for (const bindings of [{}, {...env, GITHUB_OAUTH_CLIENT_ID: ''}, {...env, GITHUB_OAUTH_CLIENT_SECRET: ''},
    {...env, ADMIN_GITHUB_IDS: ''}, {...env, ADMIN_GITHUB_IDS: '0123'}, {...env, ADMIN_GITHUB_IDS: '123,NaN'},
    {...env, ADMIN_GITHUB_IDS: '9007199254740992'}, {...env, ADMIN_SESSION_SECRET: 'a'.repeat(43)},
    {...env, ADMIN_SESSION_SECRET: Buffer.alloc(31).toString('base64url')}, {...env, ADMIN_ORIGIN: 'http://atohome.cn'},
    {...env, ADMIN_ORIGIN: 'https://atohome.cn/path'}, {...env, ADMIN_ORIGIN: 'https://test.pages.dev'}]) {
    const {result, calls} = await invoke({bindings, token});
    assert.equal(result.status, 503, JSON.stringify(Object.keys(bindings)));
    assert.equal(calls, 0);
  }
});

test('aliases and previews cannot serve admin resources with a valid session', async () => {
  const token = await signed();
  for (const origin of ['https://atohome.pages.dev', 'https://branch.atohome.pages.dev', 'https://www.atohome.cn', 'http://atohome.cn']) {
    const {result, calls} = await invoke({origin, token});
    assert.equal(result.status, 403);
    assert.equal(calls, 0);
  }
});

test('real signed sessions unlock admin and deployment resources and prohibit caching', async () => {
  const config = sessions.configuration(env);
  const token = await sessions.signSession(config, '123');
  for (const path of ['/api/admin/config', '/api/admin/publish', '/admin/', '/admin/admin.js', '/api/deployments/' + 'a'.repeat(40)]) {
    const {result, calls} = await invoke({token, path});
    assert.equal(result.status, 200);
    assert.equal(calls, 1);
    assert.equal(await result.text(), 'private admin');
    assert.equal(result.headers.get('cache-control'), 'private, no-store');
    assert.equal(result.headers.get('x-robots-tag'), 'noindex, nofollow');
    assert.equal(result.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(result.headers.get('x-content-type-options'), 'nosniff');
  }
});

test('expired, premature, wrong claims and sessions lasting beyond eight hours are rejected', async () => {
  const now = Math.floor(Date.now() / 1000);
  for (const claims of [{exp: now - 1}, {nbf: now + 100}, {iat: now + 10}, {iat: now - 28801}, {iat: now, exp: now + 28801},
    {iss: 'https://attacker.example'}, {aud: env.ADMIN_ORIGIN}, {purpose: 'admin-oauth'}, {sub: '789'}, {sub: 123},
    {iss: undefined}, {aud: undefined}, {exp: undefined}, {iat: undefined}, {sub: undefined}, {purpose: undefined}]) {
    const {result, calls} = await invoke({token: await signed(claims)});
    assert.equal(result.status, 403, JSON.stringify(claims));
    assert.equal(calls, 0);
  }
});

test('removing an administrator or rotating the signing key invalidates existing sessions immediately', async () => {
  const token = await signed();
  for (const bindings of [{...env, ADMIN_GITHUB_IDS: '456'}, {...env, ADMIN_SESSION_SECRET: Buffer.alloc(32, 7).toString('base64url')}]) {
    const {result, calls} = await invoke({bindings, token});
    assert.equal(result.status, 403);
    assert.equal(calls, 0);
  }
});

test('stale or revoked document sessions clear cookies and redirect to login without trapping navigation', async () => {
  const now = Math.floor(Date.now() / 1000);
  for (const options of [{token: await signed({exp: now - 1})}, {token: 'forged'},
    {token: await signed(), bindings: {...env, ADMIN_GITHUB_IDS: '456'}}]) {
    const {result, calls} = await invoke({...options, headers: {Accept: 'text/html', 'Sec-Fetch-Dest': 'document'}});
    assert.equal(result.status, 302);
    assert.equal(result.headers.get('Location'), '/admin/auth/login');
    assert.ok(result.headers.getSetCookie().includes(sessions.cookie(sessions.SESSION_COOKIE, '', 0)));
    assert.equal(calls, 0);
    for (const path of ['/admin/admin.js', '/api/deployments/' + 'a'.repeat(40)]) {
      const asset = await invoke({...options, path, headers: {Accept: 'text/html'}});
      assert.equal(asset.result.status, 403);
      assert.equal(asset.calls, 0);
    }
  }
});

test('forged, duplicate and wrong-purpose cookies cannot reach downstream handlers', async () => {
  for (const token of [await signed({}, {key: Buffer.alloc(32, 2)}), 'invalid.jwt.token',
    await signed({}, {purpose: 'admin-oauth'}), await signed({}, {header: {alg: 'HS256'}})]) {
    const {result, calls} = await invoke({token});
    assert.equal(result.status, 403);
    assert.equal(calls, 0);
  }
  const token = await signed();
  for (const cookie of ['__Host-atohome-admin=' + 'x'.repeat(4097), `__Host-atohome-admin=${token}; __Host-atohome-admin=${token}`]) {
    const {result, calls} = await invoke({cookie});
    assert.equal(result.status, 401);
    assert.equal(calls, 0);
  }
});

test('unexpected verification failures are explicit and cannot fall through', async () => {
  const {result, calls} = await invoke({token: await signed(), handler: createMiddleware({verifyToken: async () => {throw new TypeError('private failure');}})});
  assert.equal(result.status, 503);
  assert.equal(calls, 0);
  assert.equal((await result.json()).code, 'auth_unavailable');
});

test('malformed encoded paths and ambiguous auth paths are rejected', async () => {
  for (const path of ['/admin/%xx', '/%E0%A4%A']) {
    const {result, calls} = await invoke({path});
    assert.equal(result.status, 400);
    assert.equal(calls, 0);
  }
  for (const path of ['/%61dmin/auth/login', '//admin/auth/login', '/ADMIN/auth/login', '/admin/auth/unknown', '/admin/auth/login/']) {
    const {result, calls} = await invoke({path});
    assert.equal(result.status, 404);
    assert.equal(calls, 0);
  }
});

test('public storefront bypasses authentication configuration and keeps original caching', async () => {
  for (const path of ['/', '/es/', '/products/jh18/', '/assets/factory.webp', '/site.config.js', '/administrator/']) {
    const {result, calls} = await invoke({path, bindings: {}});
    assert.equal(result.status, 200);
    assert.equal(calls, 1);
    assert.equal(result.headers.get('cache-control'), 'public, max-age=600');
    assert.equal(result.headers.get('x-robots-tag'), null);
  }
});

test('same-origin POST logout expires both cookies with no active session and broken OAuth configuration', async () => {
  for (const bindings of [env, {ADMIN_ORIGIN: env.ADMIN_ORIGIN}]) {
    const {result, calls} = await invoke({path: '/admin/auth/logout', method: 'POST', bindings, headers: {Origin: env.ADMIN_ORIGIN}});
    assert.equal(result.status, 200);
    assert.deepEqual(await result.json(), {success: true});
    assert.equal(calls, 0);
    assert.equal(result.headers.get('cache-control'), 'private, no-store');
    const cookies = result.headers.getSetCookie();
    assert.equal(cookies.length, 2);
    for (const name of [sessions.SESSION_COOKIE, sessions.OAUTH_COOKIE]) assert.ok(cookies.some(value => value === sessions.cookie(name, '', 0)));
  }
});

test('GET logout, forged origins and logout aliases never mutate session cookies', async () => {
  for (const options of [{method: 'GET', expected: 405}, {method: 'POST', expected: 403},
    {method: 'POST', headers: {Origin: 'https://attacker.example'}, expected: 403},
    {method: 'POST', headers: {Origin: env.ADMIN_ORIGIN}, origin: 'https://alias.pages.dev', expected: 403},
    {method: 'POST', headers: {Origin: env.ADMIN_ORIGIN}, path: '/admin/auth/logout?return=https://attacker.example', expected: 403}]) {
    const {result, calls} = await invoke({path: '/admin/auth/logout', token: await signed(), ...options});
    assert.equal(result.status, options.expected);
    assert.equal(result.headers.get('set-cookie'), null);
    assert.equal(calls, 0);
  }
});
