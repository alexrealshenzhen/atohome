const {test} = require('node:test');
const assert = require('node:assert/strict');
const {logout, requiresLogin, GITHUB_SETTINGS_KEY} = require('../admin/access-session.js');

test('recognizes expired admin sessions without treating service outages as login requests', () => {
  for (const status of [401, 403]) assert.equal(requiresLogin(Response.json({code: 'access_denied'}, {status})), true);
  assert.equal(requiresLogin({status: 0, type: 'opaqueredirect'}), true);
  assert.equal(requiresLogin({status: 200, redirected: true}), true);
  assert.equal(requiresLogin(new Response('<html>Login</html>', {headers: {'content-type': 'text/html; charset=utf-8'}})), true);
  for (const status of [200, 400, 500, 503]) assert.equal(requiresLogin(Response.json({status: 'unavailable'}, {status})), false);
});

test('logout stops polling, clears only GitHub credentials, and ends server session before navigating', async () => {
  const values = new Map([[GITHUB_SETTINGS_KEY, '{"token":"test-token"}'], ['atohome-admin-draft-v2', 'draft'], ['uploaded-files', 'media']]);
  const actions = [];
  await logout({
    storage: {removeItem(key) {actions.push('clear');values.delete(key);}},
    stopPolling() {actions.push('stop');},
    async fetchImpl(url, options) {
      actions.push('request');
      assert.equal(url, '/admin/auth/logout');
      assert.equal(options.method, 'POST');
      assert.equal(options.credentials, 'same-origin');
      assert.equal(options.redirect, 'manual');
      return Response.json({success: true});
    },
    navigate(url) {actions.push('navigate');assert.equal(url, '/?admin=logged-out');},
  });
  assert.deepEqual(actions, ['stop', 'clear', 'request', 'navigate']);
  assert.equal(values.has(GITHUB_SETTINGS_KEY), false);
  assert.equal(values.get('atohome-admin-draft-v2'), 'draft');
  assert.equal(values.get('uploaded-files'), 'media');
});

test('failed credential deletion is visible while server logout still clears the login session', async () => {
  let navigated = false, warned = false, requested = false;
  await logout({
    storage: {removeItem() {throw new Error('Storage blocked');}},
    stopPolling() {},
    warn(message) {warned = true;assert.match(message, /GitHub/);},
    async fetchImpl() {requested = true;return Response.json({success: true});},
    navigate() {navigated = true;},
  });
  assert.equal(warned, true);
  assert.equal(requested, true);
  assert.equal(navigated, true);
});

test('failed server logout cannot claim success or navigate away', async () => {
  for (const fetchImpl of [async () => {throw new Error('Network failure');}, async () => Response.json({success: false}, {status: 503}), async () => Response.json({}), async () => new Response('<p>Login</p>', {headers: {'content-type': 'text/html'}}), async () => ({type: 'opaqueredirect', status: 0})]) {
    let navigated = false;
    await assert.rejects(logout({storage: {removeItem() {}}, stopPolling() {}, fetchImpl, navigate() {navigated = true;}}));
    assert.equal(navigated, false);
  }
});
