const env = Object.freeze({
  ADMIN_ORIGIN: 'https://atohome.cn',
  ADMIN_SESSION_SECRET: Buffer.from('test-session-key-not-a-real-secret-32-bytes').toString('base64url'),
  GITHUB_OAUTH_CLIENT_ID: 'test-client',
  GITHUB_OAUTH_CLIENT_SECRET: 'test-client-secret',
  ADMIN_GITHUB_IDS: '123, 456, 48919385',
});

async function invoke({path = '/admin/', origin = env.ADMIN_ORIGIN, bindings = env, token, cookie, headers = {}, method = 'GET', handler, body = 'private admin'} = {}) {
  handler ||= (await import('../functions/_middleware.js')).createMiddleware();
  const requestHeaders = new Headers(headers);
  if (token) requestHeaders.set('Cookie', '__Host-atohome-admin=' + token);
  if (cookie !== undefined) requestHeaders.set('Cookie', cookie);
  let calls = 0;
  const result = await handler({
    request: new Request(origin + path, {method, headers: requestHeaders}), env: bindings,
    next: async () => {calls++; return new Response(body, {headers: {'Cache-Control': 'public, max-age=600'}});},
  });
  return {result, calls};
}

async function signed(overrides = {}, {purpose = 'admin-session', key, header = {alg: 'HS256', typ: 'JWT'}} = {}) {
  const {SignJWT} = await import('jose');
  const now = Math.floor(Date.now() / 1000);
  const claims = {iss: env.ADMIN_ORIGIN, aud: env.ADMIN_ORIGIN + (purpose === 'admin-session' ? '/admin' : '/admin/auth/callback'),
    sub: purpose === 'admin-session' ? '123' : 'github-oauth', iat: now, exp: now + (purpose === 'admin-session' ? 28800 : 600), purpose, ...overrides};
  for (const key of Object.keys(claims)) if (claims[key] === undefined) delete claims[key];
  return new SignJWT(claims).setProtectedHeader(header).sign(key || Buffer.from(env.ADMIN_SESSION_SECRET, 'base64url'));
}

function cookieValue(response, name) {
  return response.headers.getSetCookie().find(value => value.startsWith(name + '='))?.split(';')[0].slice(name.length + 1);
}

module.exports = {env, invoke, signed, cookieValue};
