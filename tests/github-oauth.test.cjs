const {test, before} = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {env, invoke, signed, cookieValue} = require('./auth-fixtures.cjs');
let createMiddleware, sessions, jose;

before(async () => {
  ({createMiddleware} = await import('../functions/_middleware.js'));
  sessions = await import('../functions/_auth-session.js');
  jose = await import('jose');
});

async function initiated(options = {}) {
  const {result} = await invoke({path: '/admin/auth/login', ...options});
  assert.equal(result.status, 302);
  const authorization = new URL(result.headers.get('Location'));
  const transient = cookieValue(result, sessions.OAUTH_COOKIE);
  return {result, authorization, transient, state: authorization.searchParams.get('state')};
}

function callback({state, transient, handler, iss = 'https://github.com/login/oauth', ...options}) {
  const parameters = new URLSearchParams({state, code: 'one-use-code'});
  if (iss !== null) parameters.set('iss', iss);
  return invoke({path: '/admin/auth/callback?' + parameters,
    cookie: sessions.OAUTH_COOKIE + '=' + transient, handler, ...options});
}

function provider({token = {access_token: 'github-private-token', token_type: 'bearer', scope: ''}, user = {id: 123},
  tokenStatus = 200, userStatus = 200, userHeaders = {}, tokenError, userError} = {}) {
  const calls = [];
  return {calls, handler: createMiddleware({fetchImpl: async (url, options) => {
    calls.push({url, options});
    if (url === 'https://github.com/login/oauth/access_token') {
      if (tokenError) throw tokenError;
      return Response.json(token, {status: tokenStatus});
    }
    assert.equal(url, 'https://api.github.com/user');
    if (userError) throw userError;
    return Response.json(user, {status: userStatus, headers: userHeaders});
  }})};
}

function assertConsumed(response) {
  assert.ok(response.headers.getSetCookie().includes(sessions.cookie(sessions.OAUTH_COOKIE, '', 0)));
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(response.headers.get('Referrer-Policy'), 'no-referrer');
  assert.equal(response.headers.get('X-Robots-Tag'), 'noindex, nofollow');
}

async function assertFailure(response, status = 403, code) {
  assert.equal(response.status, status);
  assertConsumed(response);
  assert.equal(cookieValue(response, sessions.SESSION_COOKIE), undefined);
  const text = await response.text();
  const body = JSON.parse(text);
  if (code) assert.equal(body.code, code);
  for (const sensitive of ['one-use-code', 'github-private-token', env.GITHUB_OAUTH_CLIENT_SECRET, 'private-provider-message']) assert.ok(!text.includes(sensitive), sensitive);
  return body;
}

test('login uses fresh signed transient cookies, S256 PKCE and no OAuth scopes', async () => {
  const first = await initiated();
  const second = await initiated();
  const config = sessions.configuration(env);
  for (const {result, authorization, transient, state} of [first, second]) {
    assert.equal(authorization.origin + authorization.pathname, 'https://github.com/login/oauth/authorize');
    assert.equal(authorization.searchParams.get('client_id'), env.GITHUB_OAUTH_CLIENT_ID);
    assert.equal(authorization.searchParams.get('redirect_uri'), env.ADMIN_ORIGIN + '/admin/auth/callback');
    assert.equal(authorization.searchParams.has('scope'), false);
    assert.equal(authorization.searchParams.has('client_secret'), false);
    assert.equal(authorization.searchParams.get('code_challenge_method'), 'S256');
    const payload = await sessions.verifyOAuth(transient, config);
    assert.equal(payload.state, state);
    assert.equal(payload.exp - payload.iat, 600);
    assert.equal(authorization.searchParams.get('code_challenge'), createHash('sha256').update(payload.verifier).digest('base64url'));
    assert.equal(result.headers.getSetCookie()[0], sessions.cookie(sessions.OAUTH_COOKIE, transient, 600));
    assert.equal(result.headers.get('Cache-Control'), 'private, no-store');
    assert.equal(result.headers.get('Referrer-Policy'), 'no-referrer');
  }
  assert.notEqual(first.state, second.state);
  assert.notEqual(jose.decodeJwt(first.transient).verifier, jose.decodeJwt(second.transient).verifier);
});

test('successful callback validates GitHub issuer, exchanges code server-side, and unlocks admin with real session', async () => {
  const {state, transient} = await initiated();
  const {handler, calls} = provider();
  const {result, calls: downstream} = await callback({state, transient, handler});
  assert.equal(result.status, 302);
  assert.equal(result.headers.get('Location'), '/admin/');
  assert.equal(downstream, 0);
  assertConsumed(result);
  assert.equal(calls.length, 2);
  const exchange = calls[0].options;
  assert.equal(exchange.method, 'POST');
  assert.equal(exchange.redirect, 'error');
  assert.equal(exchange.headers.Accept, 'application/json');
  assert.equal(exchange.body.get('client_secret'), env.GITHUB_OAUTH_CLIENT_SECRET);
  assert.equal(exchange.body.get('redirect_uri'), env.ADMIN_ORIGIN + '/admin/auth/callback');
  assert.equal(exchange.body.get('code_verifier'), jose.decodeJwt(transient).verifier);
  assert.equal(exchange.body.get('code'), 'one-use-code');
  assert.equal(calls[1].options.headers.Authorization, 'Bearer github-private-token');
  assert.equal(calls[1].options.redirect, 'error');
  assert.ok(exchange.signal instanceof AbortSignal);
  const session = cookieValue(result, sessions.SESSION_COOKIE);
  const payload = await sessions.verifySession(session, sessions.configuration(env));
  assert.equal(payload.sub, '123');
  assert.equal(payload.exp - payload.iat, 28800);
  assert.equal(payload.purpose, 'admin-session');
  assert.ok(!JSON.stringify(payload).includes('github-private-token'));
  assert.equal(result.headers.getSetCookie()[0], sessions.cookie(sessions.SESSION_COOKIE, session, 28800));
  assert.ok(!(await result.text()).includes('github-private-token'));
  assert.ok(!result.headers.get('Location').includes('one-use-code'));
  const admin = await invoke({token: session});
  assert.equal(admin.result.status, 200);
  assert.equal(admin.calls, 1);
  await assert.rejects(sessions.verifyOAuth(session, sessions.configuration(env)));
  await assert.rejects(sessions.verifySession(transient, sessions.configuration(env)));
});

test('callback failures report safe diagnostic codes without contacting GitHub', async () => {
  const {state, transient} = await initiated();
  for (const {code, parameterNames, ...options} of [
    {state: 'x'.repeat(43), code: 'oauth_state_mismatch'},
    {cookie: '', code: 'oauth_state_cookie_missing'},
    {cookie: sessions.OAUTH_COOKIE + '=forged', code: 'oauth_state_invalid'},
    {path: '/admin/auth/callback?iss=https%3A%2F%2Fgithub.com%2Flogin%2Foauth&code=one-use-code', code: 'oauth_callback_state_missing'},
    {path: '/admin/auth/callback?iss=https%3A%2F%2Fgithub.com%2Flogin%2Foauth&state=bad&code=one-use-code', code: 'oauth_callback_state_invalid'},
    {path: '/admin/auth/callback?iss=https%3A%2F%2Fgithub.com%2Flogin%2Foauth&state=' + state, code: 'oauth_callback_code_missing'},
    {path: '/admin/auth/callback?iss=https%3A%2F%2Fgithub.com%2Flogin%2Foauth&state=' + state + '&code=one-use-code&state=' + state, code: 'oauth_callback_duplicate_parameter'},
    {path: '/admin/auth/callback?iss=https%3A%2F%2Fgithub.com%2Flogin%2Foauth&state=' + state + '&error=access_denied&error_description=private-provider-message', code: 'oauth_authorization_denied'},
    {iss: null, code: 'oauth_callback_issuer_missing'},
    {iss: 'https://attacker.example', code: 'oauth_callback_issuer_invalid'},
    {path: '/admin/auth/callback?state=' + state + '&code=one-use-code&iss=https%3A%2F%2Fgithub.com%2Flogin%2Foauth&iss=https%3A%2F%2Fgithub.com%2Flogin%2Foauth', code: 'oauth_callback_duplicate_parameter'},
    {path: '/admin/auth/callback?state=' + state + '&code=one-use-code&return=private-param-value', code: 'oauth_callback_unexpected_parameter', parameterNames: ['return']},
    {path: '/admin/auth/callback?state=' + state + '&code=one-use-code&x%0Asecret=private-param-value', code: 'oauth_callback_unexpected_parameter', parameterNames: ['other']},
    {path: '/admin/auth/callback?state=' + state + '&code=one-use-code&a=1&b=2&c=3&d=4&e=5&f=6', code: 'oauth_callback_unexpected_parameter', parameterNames: ['a', 'b', 'c', 'd', 'e']},
    {path: '/admin/auth/callback?iss=https%3A%2F%2Fgithub.com%2Flogin%2Foauth&state=' + state + '&code=%3Cscript%3E', code: 'oauth_callback_code_invalid'},
    {path: '/admin/auth/callback', code: 'oauth_callback_issuer_missing'},
  ]) {
    const {handler, calls} = provider();
    const {result} = await callback({state, transient, handler, ...options});
    const body = await assertFailure(result, 403, code);
    if (parameterNames) {
      assert.deepEqual(body.parameter_names, parameterNames);
      assert.ok(!JSON.stringify(body).includes('private-param-value'));
    }
    assert.equal(calls.length, 0);
  }
});

test('expired, forged and wrong-purpose transient tokens are rejected before exchange', async () => {
  const {state, transient} = await initiated();
  const payload = jose.decodeJwt(transient);
  const now = Math.floor(Date.now() / 1000);
  const valid = {state, verifier: payload.verifier};
  const invalid = [await signed(), await signed({...valid, iat: now - 601, exp: now - 1}, {purpose: 'admin-oauth'}),
    await signed({...valid, iat: now, exp: now + 601}, {purpose: 'admin-oauth'}),
    await signed({...valid, purpose: 'admin-session'}, {purpose: 'admin-oauth'}),
    await signed({...valid, verifier: 'short'}, {purpose: 'admin-oauth'}),
    await signed(valid, {purpose: 'admin-oauth', key: Buffer.alloc(32, 1)})];
  for (const token of invalid) {
    const {handler, calls} = provider();
    const {result} = await callback({state, transient: token, handler});
    await assertFailure(result, 403, 'oauth_state_invalid');
    assert.equal(calls.length, 0);
  }
});

test('callback allows only current numeric GitHub IDs and ignores login names and browser hints', async () => {
  for (const user of [{id: 789, login: 'allowed-admin'}, {id: '123'}, {id: 0}, {id: -123}, {id: 123.5}, {id: 9007199254740992}, null]) {
    const {state, transient} = await initiated();
    const {handler} = provider({user});
    const {result} = await callback({state, transient, handler});
    await assertFailure(result, user?.id === 789 ? 403 : 503,
      user?.id === 789 ? 'github_account_not_allowed' : 'auth_unavailable');
  }
  const {state, transient} = await initiated();
  const {handler} = provider({user: {id: 123, login: 'anything'}});
  const {result} = await callback({state, transient, handler, bindings: {...env, ADMIN_GITHUB_IDS: '456'}});
  await assertFailure(result, 403, 'github_account_not_allowed');
});

test('inherited repository, write and administrative scopes are rejected before requesting identity', async () => {
  for (const scope of ['repo', 'public_repo', 'repo:status', 'workflow', 'admin:repo_hook', 'write:org', 'user', 'delete_repo', 'user:email,repo']) {
    const {state, transient} = await initiated();
    const {handler, calls} = provider({token: {access_token: 'github-private-token', token_type: 'bearer', scope}});
    const {result} = await callback({state, transient, handler});
    await assertFailure(result, 403, 'github_scope_rejected');
    assert.equal(calls.length, 1);
  }
  const {state, transient} = await initiated();
  const {handler} = provider({userHeaders: {'X-OAuth-Scopes': 'repo'}});
  await assertFailure((await callback({state, transient, handler})).result, 403, 'github_scope_rejected');
});

test('existing read-only identity scopes are accepted without requesting them', async () => {
  const {state, transient} = await initiated();
  const {handler} = provider({token: {access_token: 'github-private-token', token_type: 'bearer', scope: 'read:user,user:email'}});
  assert.equal((await callback({state, transient, handler})).result.status, 302);
});

test('upstream rejection, malformed payloads, network errors and rate limits fail explicitly without leaking secrets', async () => {
  for (const options of [{tokenError: new Error('private-provider-message')}, {userError: new Error('private-provider-message')},
    {tokenStatus: 500}, {userStatus: 500}, {userStatus: 403}, {token: null}, {token: {}},
    {token: {access_token: 'github-private-token', token_type: 4, scope: ''}},
    {token: {access_token: 'github-private-token', token_type: 'bearer'}}, {token: {error: 'incorrect_client_credentials'}},
    {token: {error: 'bad_verification_code'}, expected: 403}, {userStatus: 401, expected: 403}]) {
    const {state, transient} = await initiated();
    const {handler} = provider(options);
    const {result} = await callback({state, transient, handler});
    const code = options.token?.error === 'bad_verification_code' ? 'github_code_rejected'
      : options.userStatus === 401 ? 'github_token_rejected' : 'auth_unavailable';
    await assertFailure(result, options.expected || 503, code);
  }
});

test('callback consumes transient cookie even with invalid configuration, aliases and wrong methods', async () => {
  for (const options of [{bindings: {}, expected: 503}, {origin: 'https://preview.pages.dev', expected: 403}, {method: 'POST', expected: 405}]) {
    const {state, transient} = await initiated();
    const {result} = await callback({state, transient, ...options});
    await assertFailure(result, options.expected);
  }
});

test('login rejects query, method and path abuse instead of accepting attacker redirect URLs', async () => {
  for (const options of [{path: '/admin/auth/login?scope=repo', expected: 400},
    {path: '/admin/auth/login?redirect_uri=https://attacker.example', expected: 400},
    {method: 'POST', expected: 405}, {method: 'HEAD', expected: 405},
    {origin: 'https://www.atohome.cn', expected: 403}, {path: '/admin/auth/login/extra', expected: 404}]) {
    const {handler, calls} = provider();
    const {result, calls: downstream} = await invoke({path: '/admin/auth/login', handler, ...options});
    assert.equal(result.status, options.expected);
    assert.equal(result.headers.get('Location'), null);
    assert.equal(result.headers.get('Set-Cookie'), null);
    assert.equal(calls.length, 0);
    assert.equal(downstream, 0);
  }
});
