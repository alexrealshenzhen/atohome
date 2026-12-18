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

function provider({token = {access_token: 'github-private-token', token_type: 'bearer', scope: 'read:user,user:email'}, user = {id: 123, login: 'allowed-admin'},
  tokenStatus = 200, userStatus = 200, userHeaders = {}, tokenError, userError, tokenResponse, userResponse} = {}) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({url, options});
    if (url === 'https://github.com/login/oauth/access_token') {
      if (tokenError) throw tokenError;
      return tokenResponse || Response.json(token, {status: tokenStatus});
    }
    assert.equal(url, 'https://api.github.com/user');
    if (userError) throw userError;
    return userResponse || Response.json(user, {status: userStatus, headers: userHeaders});
  };
  return {calls, fetchImpl, handler: createMiddleware({fetchImpl})};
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
  assert.equal(exchange.redirect, 'manual');
  assert.equal(exchange.headers.Accept, 'application/json');
  assert.equal(exchange.body.get('client_secret'), env.GITHUB_OAUTH_CLIENT_SECRET);
  assert.equal(exchange.body.get('redirect_uri'), env.ADMIN_ORIGIN + '/admin/auth/callback');
  assert.equal(exchange.body.get('code_verifier'), jose.decodeJwt(transient).verifier);
  assert.equal(exchange.body.get('code'), 'one-use-code');
  assert.equal(calls[1].options.headers.Authorization, 'Bearer github-private-token');
  assert.equal(calls[1].options.redirect, 'manual');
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
    {path: '/admin/auth/callback?iss=https%3A%2F%2Fgithub.com%2Flogin%2Foauth&state=' + state + '&error=redirect_uri_mismatch&error_description=' + encodeURIComponent(env.GITHUB_OAUTH_CLIENT_SECRET), code: 'github_redirect_uri_mismatch'},
    {path: '/admin/auth/callback?iss=https%3A%2F%2Fgithub.com%2Flogin%2Foauth&state=' + state + '&error=application_suspended&error_description=private-provider-message', code: 'github_app_suspended'},
    {path: '/admin/auth/callback?iss=https%3A%2F%2Fgithub.com%2Flogin%2Foauth&state=' + state + '&error=private-provider-message&error_description=private-provider-message', code: 'github_authorization_rejected'},
    {path: '/admin/auth/callback?iss=https%3A%2F%2Fgithub.com%2Flogin%2Foauth&state=' + state + '&error=constructor', code: 'github_authorization_rejected'},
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
      user?.id === 789 ? 'github_account_not_allowed' : 'github_identity_response_invalid');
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

test('provider failures identify the boundary without returning upstream text or credentials', async t => {
  const cases = [
    {name: 'token network error', tokenError: new Error('private-provider-message'), code: 'github_token_request_failed'},
    {name: 'token timeout', tokenError: new DOMException('private-provider-message', 'TimeoutError'), code: 'github_token_request_timeout'},
    {name: 'identity network error', userError: new Error('private-provider-message'), code: 'github_identity_request_failed'},
    {name: 'identity timeout', userError: new DOMException('private-provider-message', 'TimeoutError'), code: 'github_identity_request_timeout'},
    {name: 'token HTTP error', tokenStatus: 500, code: 'github_token_http_error', upstream: 500},
    {name: 'token non-JSON HTTP error', tokenResponse: new Response('private-provider-message', {status: 502}), code: 'github_token_http_error', upstream: 502},
    {name: 'identity HTTP error', userStatus: 500, code: 'github_identity_http_error', upstream: 500},
    {name: 'identity forbidden', userStatus: 403, code: 'github_identity_http_error', upstream: 403},
    {name: 'identity rate limit', userStatus: 429, code: 'github_identity_http_error', upstream: 429},
    {name: 'null token', token: null, code: 'github_token_response_invalid', upstream: 200},
    {name: 'empty token', token: {}, code: 'github_token_response_invalid', upstream: 200},
    {name: 'invalid token type', token: {access_token: 'github-private-token', token_type: 4, scope: ''}, code: 'github_token_response_invalid', upstream: 200},
    {name: 'missing scope', token: {access_token: 'github-private-token', token_type: 'bearer'}, code: 'github_token_response_invalid', upstream: 200},
    {name: 'token JSON error', tokenResponse: new Response('private-provider-message'), code: 'github_token_response_invalid', upstream: 200},
    {name: 'identity JSON error', userResponse: new Response('private-provider-message'), code: 'github_identity_response_invalid', upstream: 200},
    {name: 'client credentials rejected', token: {error: 'incorrect_client_credentials'}, code: 'github_client_credentials_invalid'},
    {name: 'client credentials HTTP rejection', tokenStatus: 401, token: {error: 'incorrect_client_credentials'}, code: 'github_client_credentials_invalid', upstream: 401},
    {name: 'redirect mismatch', token: {error: 'redirect_uri_mismatch'}, code: 'github_redirect_uri_mismatch'},
    {name: 'unknown provider error', token: {error: 'private-provider-message', error_description: env.GITHUB_OAUTH_CLIENT_SECRET}, code: 'github_token_exchange_rejected'},
    {name: 'unverified primary email', token: {error: 'unverified_user_email', error_description: 'private-provider-message'}, code: 'github_email_unverified', expected: 403},
    {name: 'authorization code rejected', token: {error: 'bad_verification_code'}, code: 'github_code_rejected', expected: 403},
    {name: 'identity token rejected', userStatus: 401, code: 'github_token_rejected', expected: 403},
    {name: 'non-JSON identity token rejection', userResponse: new Response('private-provider-message', {status: 401}), code: 'github_token_rejected', expected: 403},
  ];
  for (const {name, code, upstream, expected = 503, ...options} of cases) {
    await t.test(name, async () => {
      const {state, transient} = await initiated();
      const {handler, calls} = provider(options);
      const {result} = await callback({state, transient, handler});
      const body = await assertFailure(result, expected, code);
      assert.equal(body.upstream_status, upstream);
      assert.deepEqual(Object.keys(body).sort(), ['code', 'message', 'status', ...(upstream ? ['upstream_status'] : [])].sort());
      assert.equal(calls.length, code.startsWith('github_identity_') || code === 'github_token_rejected' ? 2 : 1);
      assert.ok(!JSON.stringify(body).includes(state));
      assert.ok(!JSON.stringify(body).includes(transient));
    });
  }
});

test('session signing failures are distinct from GitHub provider failures', async () => {
  const {state, transient} = await initiated();
  const {fetchImpl, calls} = provider();
  const {createOAuthHandler} = await import('../functions/_github-oauth.js');
  const sessionHandler = async context => createOAuthHandler({fetchImpl,
    signSessionImpl: async () => {throw new Error('private-provider-message');}})(context.request, sessions.configuration(context.env));
  await assertFailure((await callback({state, transient, handler: sessionHandler})).result, 503, 'oauth_session_signing_failed');
  assert.equal(calls.length, 2);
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
