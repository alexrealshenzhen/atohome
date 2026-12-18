import {base64url} from 'jose';
import {AuthenticationError, cookie, OAUTH_COOKIE, OAUTH_SECONDS, privateResponse, readCookie, reject, SESSION_COOKIE, SESSION_SECONDS, signOAuth, signSession, verifyOAuth} from './_auth-session.js';

function redirect(location) {
  return privateResponse(new Response(null, {status: 302, headers: {Location: location}}));
}

class OAuthDenied extends AuthenticationError {
  constructor(code, parameterNames) {
    super('OAuth denied');
    this.code = code;
    this.parameterNames = parameterNames;
  }
}

function consume(response) {
  response.headers.append('Set-Cookie', cookie(OAUTH_COOKIE, '', 0));
  return response;
}

function unexpectedParameterNames(params, allowed) {
  const names = new Set();
  for (const key of params.keys()) {
    if (allowed.has(key)) continue;
    names.add(/^[A-Za-z][A-Za-z\d_-]{0,31}$/.test(key) ? key : 'other');
    if (names.size === 5) break;
  }
  return [...names];
}

async function login(config) {
  const state = base64url.encode(crypto.getRandomValues(new Uint8Array(32)));
  const verifier = base64url.encode(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = base64url.encode(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  const url = new URL('https://github.com/login/oauth/authorize');
  url.search = new URLSearchParams({client_id: config.clientId, redirect_uri: config.origin + '/admin/auth/callback',
    state, code_challenge: challenge, code_challenge_method: 'S256'}).toString();
  const response = redirect(url.href);
  response.headers.append('Set-Cookie', cookie(OAUTH_COOKIE, await signOAuth(config, state, verifier), OAUTH_SECONDS));
  return response;
}

function callbackParameters(url) {
  const params = url.searchParams;
  const allowed = new Set(['state', 'code', 'error', 'error_description', 'error_uri', 'iss']);
  for (const key of params.keys()) {
    if (params.getAll(key).length !== 1) throw new OAuthDenied('oauth_callback_duplicate_parameter');
    if (!allowed.has(key)) throw new OAuthDenied('oauth_callback_unexpected_parameter', unexpectedParameterNames(params, allowed));
  }
  if (!params.has('iss')) throw new OAuthDenied('oauth_callback_issuer_missing');
  if (params.get('iss') !== 'https://github.com/login/oauth') throw new OAuthDenied('oauth_callback_issuer_invalid');
  if (params.has('error')) {
    const errors = {access_denied: 'oauth_authorization_denied', application_suspended: 'github_app_suspended',
      redirect_uri_mismatch: 'github_redirect_uri_mismatch'};
    const providerError = params.get('error');
    throw new OAuthDenied(Object.hasOwn(errors, providerError) ? errors[providerError] : 'github_authorization_rejected');
  }
  if (!params.has('state')) throw new OAuthDenied('oauth_callback_state_missing');
  const state = params.get('state');
  if (!/^[A-Za-z\d_-]{43}$/.test(state || '')) throw new OAuthDenied('oauth_callback_state_invalid');
  if (!params.has('code')) throw new OAuthDenied('oauth_callback_code_missing');
  const code = params.get('code');
  if (!code || code.length > 1024 || !/^[A-Za-z\d._-]+$/.test(code)) throw new OAuthDenied('oauth_callback_code_invalid');
  return {state, code};
}

class ProviderUnavailable extends Error {
  constructor(code, upstreamStatus) {
    super('GitHub provider unavailable');
    this.code = code;
    this.upstreamStatus = upstreamStatus;
  }
}

function tokenExchangeError(error, responseStatus) {
  if (error === 'bad_verification_code') throw new OAuthDenied('github_code_rejected');
  if (error === 'unverified_user_email') throw new OAuthDenied('github_email_unverified');
  const status = responseStatus && responseStatus !== 200 ? responseStatus : undefined;
  if (error === 'incorrect_client_credentials') throw new ProviderUnavailable('github_client_credentials_invalid', status);
  if (error === 'redirect_uri_mismatch') throw new ProviderUnavailable('github_redirect_uri_mismatch', status);
  if (error) throw new ProviderUnavailable('github_token_exchange_rejected', status);
}

function requestFailureCode(prefix, error) {
  return error?.name === 'TimeoutError' ? `${prefix}_timeout` : `${prefix}_failed`;
}

async function githubIdentity(config, code, verifier, fetchImpl) {
  let payload, response;
  try {
    response = await fetchImpl('https://github.com/login/oauth/access_token', {
      method: 'POST', redirect: 'manual', headers: {Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded'},
      body: new URLSearchParams({client_id: config.clientId, client_secret: config.clientSecret, code,
        redirect_uri: config.origin + '/admin/auth/callback', code_verifier: verifier}), signal: AbortSignal.timeout(8000),
    });
  } catch (error) {throw new ProviderUnavailable(requestFailureCode('github_token_request', error));}
  try {payload = await response.json();}
  catch {throw new ProviderUnavailable(response.ok ? 'github_token_response_invalid' : 'github_token_http_error', response.status);}
  tokenExchangeError(payload?.error, response.status);
  if (!response.ok) throw new ProviderUnavailable('github_token_http_error', response.status);
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ProviderUnavailable('github_token_response_invalid', response.status);
  }
  // GitHub may inherit earlier grants. Only optional identity read scopes are harmless here.
  const scopes = typeof payload?.scope === 'string' ? payload.scope.split(/[ ,]+/).filter(Boolean) : null;
  if (!scopes || typeof payload.token_type !== 'string' || payload.token_type.toLowerCase() !== 'bearer' ||
      typeof payload.access_token !== 'string' || !/^[A-Za-z\d_-]{1,512}$/.test(payload.access_token)) {
    throw new ProviderUnavailable('github_token_response_invalid', response.status);
  }
  if (scopes.some(scope => !['read:user', 'user:email'].includes(scope))) throw new OAuthDenied('github_scope_rejected');
  try {
    response = await fetchImpl('https://api.github.com/user', {
      redirect: 'manual', headers: {Authorization: `Bearer ${payload.access_token}`, Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'Atohome-Admin-Login'}, signal: AbortSignal.timeout(8000),
    });
  } catch (error) {throw new ProviderUnavailable(requestFailureCode('github_identity_request', error));}
  if (response.status === 401) throw new OAuthDenied('github_token_rejected');
  if (!response.ok) throw new ProviderUnavailable('github_identity_http_error', response.status);
  const identityScopes = (response.headers.get('X-OAuth-Scopes') || '').split(/[ ,]+/).filter(Boolean);
  if (identityScopes.some(scope => !['read:user', 'user:email'].includes(scope))) throw new OAuthDenied('github_scope_rejected');
  try {payload = await response.json();}
  catch {throw new ProviderUnavailable('github_identity_response_invalid', response.status);}
  if (!Number.isSafeInteger(payload?.id) || payload.id <= 0 || typeof payload.login !== 'string' || !/^[A-Za-z0-9-]{1,39}$/.test(payload.login)) {
    throw new ProviderUnavailable('github_identity_response_invalid', response.status);
  }
  return {id: String(payload.id), login: payload.login};
}

export function createOAuthHandler({fetchImpl = globalThis.fetch, signSessionImpl = signSession} = {}) {
  return async (request, config) => {
    const url = new URL(request.url);
    const isCallback = url.pathname === '/admin/auth/callback';
    const finish = response => isCallback ? consume(response) : response;
    if (request.method !== 'GET') return finish(reject(405, 'method_not_allowed', '登录仅支持 GET 请求。', {Allow: 'GET'}));
    if (!isCallback) {
      if (url.search) return reject(400, 'invalid_login', '登录请求无效。');
      try {return await login(config);}
      catch {return reject(503, 'oauth_login_initialization_failed', '后台登录暂时不可用，请检查登录诊断码后重试。');}
    }
    try {
      const {state, code} = callbackParameters(url);
      const token = readCookie(request, OAUTH_COOKIE);
      if (!token) throw new OAuthDenied('oauth_state_cookie_missing');
      let transient;
      try {transient = await verifyOAuth(token, config);}
      catch {throw new OAuthDenied('oauth_state_invalid');}
      if (state !== transient.state) throw new OAuthDenied('oauth_state_mismatch');
      const identity = await githubIdentity(config, code, transient.verifier, fetchImpl);
      const response = redirect('/admin/');
      let session;
      try {session = await signSessionImpl(config, identity.id, identity.login);}
      catch (error) {
        if (error instanceof AuthenticationError) throw new OAuthDenied('github_account_not_allowed');
        throw new ProviderUnavailable('oauth_session_signing_failed');
      }
      response.headers.append('Set-Cookie', cookie(SESSION_COOKIE, session, SESSION_SECONDS));
      return finish(response);
    } catch (error) {
      if (error instanceof OAuthDenied) {
        const body = {status: 'unavailable', code: error.code, message: 'GitHub 登录未通过，请检查登录诊断码后重试。'};
        if (error.parameterNames) body.parameter_names = error.parameterNames;
        return finish(privateResponse(Response.json(body, {status: 403})));
      }
      if (error instanceof ProviderUnavailable) {
        const body = {status: 'unavailable', code: error.code, message: 'GitHub 登录暂时不可用，请检查登录诊断码后重试。'};
        if (error.upstreamStatus) body.upstream_status = error.upstreamStatus;
        return finish(privateResponse(Response.json(body, {status: 503})));
      }
      return finish(error instanceof AuthenticationError
        ? reject(403, 'access_denied', 'GitHub 登录无效或账号未获授权，请重新登录。')
        : reject(503, 'oauth_callback_internal_error', 'GitHub 登录暂时不可用，请检查登录诊断码后重试。'));
    }
  };
}
