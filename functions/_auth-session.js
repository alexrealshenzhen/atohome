import {base64url, jwtVerify, SignJWT} from 'jose';

export const SESSION_COOKIE = '__Host-atohome-admin';
export const OAUTH_COOKIE = '__Host-atohome-oauth';
export const SESSION_SECONDS = 8 * 60 * 60;
export const OAUTH_SECONDS = 10 * 60;
export const GEO_ADMIN_ID = '48919385';

export class AuthenticationError extends Error {}

export function adminOrigin(env) {
  const origin = new URL(env.ADMIN_ORIGIN);
  if (origin.protocol !== 'https:' || origin.port || origin.username || origin.password ||
      origin.pathname !== '/' || origin.search || origin.hash ||
      !/^(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z]{2,}$/i.test(origin.hostname) ||
      /(?:^|\.)pages\.dev$/i.test(origin.hostname)) throw new Error('Invalid admin origin');
  return origin.origin;
}

export function validGithubId(value) {
  return typeof value === 'string' && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value));
}

export function configuration(env) {
  const origin = adminOrigin(env);
  const secret = env.ADMIN_SESSION_SECRET;
  if (typeof secret !== 'string' || !/^[A-Za-z\d_-]{43,1024}$/.test(secret)) throw new Error('Invalid session key');
  const key = base64url.decode(secret);
  if (key.length < 32 || base64url.encode(key) !== secret) throw new Error('Invalid session key');
  if (typeof env.GITHUB_OAUTH_CLIENT_ID !== 'string' || !/^[A-Za-z\d._-]{1,200}$/.test(env.GITHUB_OAUTH_CLIENT_ID) ||
      typeof env.GITHUB_OAUTH_CLIENT_SECRET !== 'string' || !/^[A-Za-z\d_-]{1,200}$/.test(env.GITHUB_OAUTH_CLIENT_SECRET) ||
      typeof env.ADMIN_GITHUB_IDS !== 'string' || env.ADMIN_GITHUB_IDS.length > 10000) throw new Error('Invalid OAuth configuration');
  const ids = env.ADMIN_GITHUB_IDS.split(',').map(value => value.trim());
  if (!ids.length || !ids.every(validGithubId)) throw new Error('Invalid administrator IDs');
  return {origin, key, ids: new Set(ids), clientId: env.GITHUB_OAUTH_CLIENT_ID, clientSecret: env.GITHUB_OAUTH_CLIENT_SECRET};
}

export function privateResponse(response) {
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'private, no-store');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('X-Content-Type-Options', 'nosniff');
  return new Response(response.body, {status: response.status, statusText: response.statusText, headers});
}

export function reject(status, code, message, headers = {}) {
  return privateResponse(Response.json({status: 'unavailable', code, message}, {status, headers}));
}

export function cookie(name, value, seconds) {
  return `${name}=${value}; Max-Age=${seconds}; Path=/; HttpOnly; Secure; SameSite=Lax`;
}

export function readCookie(request, name) {
  const matches = (request.headers.get('Cookie') || '').split(';').map(part => part.trim()).filter(part => part.startsWith(name + '='));
  if (matches.length !== 1) return null;
  const value = matches[0].slice(name.length + 1);
  return value.length > 0 && value.length <= 4096 ? value : null;
}

function audience(config, purpose) {
  return config.origin + (purpose === 'admin-session' ? '/admin' : '/admin/auth/callback');
}

async function sign(config, purpose, seconds, claims) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({...claims, purpose}).setProtectedHeader({alg: 'HS256', typ: 'JWT'})
    .setIssuer(config.origin).setAudience(audience(config, purpose)).setIssuedAt(now).setExpirationTime(now + seconds).sign(config.key);
}

async function verify(token, config, purpose, seconds) {
  const {payload, protectedHeader} = await jwtVerify(token, config.key, {
    algorithms: ['HS256'], issuer: config.origin, audience: audience(config, purpose), maxTokenAge: seconds,
    requiredClaims: ['iss', 'aud', 'sub', 'iat', 'exp', 'purpose'],
  });
  const now = Math.floor(Date.now() / 1000);
  if (protectedHeader.typ !== 'JWT' || payload.purpose !== purpose ||
      !Number.isInteger(payload.iat) || !Number.isInteger(payload.exp) || payload.iat > now ||
      payload.exp <= payload.iat || payload.exp - payload.iat > seconds) throw new AuthenticationError('Invalid authentication');
  return payload;
}

export function signSession(config, githubId, githubLogin = '') {
  if (!validGithubId(githubId) || !config.ids.has(githubId)) throw new AuthenticationError('Administrator denied');
  const login = typeof githubLogin === 'string' && /^[A-Za-z0-9-]{1,39}$/.test(githubLogin) ? githubLogin : '';
  return sign(config, 'admin-session', SESSION_SECONDS, {sub: githubId, login});
}

export async function verifySession(token, config) {
  const payload = await verify(token, config, 'admin-session', SESSION_SECONDS);
  if (!validGithubId(payload.sub) || !config.ids.has(payload.sub)) throw new AuthenticationError('Administrator denied');
  return payload;
}

export function canManageGeo(adminId) {
  return adminId === GEO_ADMIN_ID;
}

export function signOAuth(config, state, verifier) {
  return sign(config, 'admin-oauth', OAUTH_SECONDS, {sub: 'github-oauth', state, verifier});
}

export async function verifyOAuth(token, config) {
  const payload = await verify(token, config, 'admin-oauth', OAUTH_SECONDS);
  if (payload.sub !== 'github-oauth' || typeof payload.state !== 'string' || !/^[A-Za-z\d_-]{43}$/.test(payload.state) ||
      typeof payload.verifier !== 'string' || !/^[A-Za-z\d_-]{43}$/.test(payload.verifier)) throw new AuthenticationError('Invalid OAuth state');
  return payload;
}
