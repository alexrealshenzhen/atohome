import {errors} from 'jose';
import {adminOrigin, AuthenticationError, canManageGeo, configuration, cookie, GEO_ADMIN_ID, OAUTH_COOKIE, privateResponse, readCookie, reject, SESSION_COOKIE, verifySession} from './_auth-session.js';
import {createOAuthHandler} from './_github-oauth.js';

function canonicalPath(path) {
  const decoded = decodeURIComponent(path).replace(/[\\/]+/g, '/');
  return new URL('https://path.invalid' + decoded).pathname;
}

function documentNavigation(request, pathname) {
  return request.method === 'GET' && ['/admin', '/admin/', '/admin/index.html'].includes(pathname) &&
    request.headers.get('Accept')?.split(',').some(value => /^text\/html(?:\s*;|\s*$)/i.test(value.trim())) &&
    [null, 'document'].includes(request.headers.get('Sec-Fetch-Dest'));
}

function loginRedirect(clearSession = false) {
  const response = privateResponse(new Response(null, {status: 302, headers: {Location: '/admin/auth/login'}}));
  if (clearSession) response.headers.append('Set-Cookie', cookie(SESSION_COOKIE, '', 0));
  return response;
}

function logout(request, url, env) {
  let origin;
  try {origin = adminOrigin(env);}
  catch {return reject(503, 'auth_not_configured', '后台登录尚未配置，请联系管理员。');}
  if (url.origin !== origin) return reject(403, 'access_denied', '请通过正式域名进入后台。');
  if (request.method !== 'POST') return reject(405, 'method_not_allowed', '退出登录仅支持 POST 请求。', {Allow: 'POST'});
  if (url.search || request.headers.get('Origin') !== origin) return reject(403, 'access_denied', '退出请求来源无效。');
  const response = privateResponse(Response.json({success: true}));
  response.headers.append('Set-Cookie', cookie(SESSION_COOKIE, '', 0));
  response.headers.append('Set-Cookie', cookie(OAUTH_COOKIE, '', 0));
  return response;
}

function failedCallback(response, pathname) {
  if (pathname === '/admin/auth/callback') response.headers.append('Set-Cookie', cookie(OAUTH_COOKIE, '', 0));
  return response;
}

export function createMiddleware({verifyToken = verifySession, fetchImpl = globalThis.fetch} = {}) {
  const oauth = createOAuthHandler({fetchImpl});
  return async context => {
    const {request, env} = context;
    const url = new URL(request.url);
    let pathname;
    try {pathname = canonicalPath(url.pathname);}
    catch {return reject(400, 'invalid_path', '请求路径无效。');}
    if (!/^\/(?:admin|api\/(?:deployments|admin))(?:\/|$)/i.test(pathname)) return context.next();

    if (/^\/admin\/auth(?:\/|$)/i.test(pathname)) {
      if (pathname !== url.pathname || !['/admin/auth/login', '/admin/auth/callback', '/admin/auth/logout'].includes(pathname)) {
        return reject(404, 'invalid_auth_path', '登录入口不存在。');
      }
      if (pathname === '/admin/auth/logout') return logout(request, url, env);
    }
    let config;
    try {config = configuration(env);}
    catch {return failedCallback(reject(503, 'auth_not_configured', '后台登录尚未配置，请联系管理员。'), pathname);}
    if (url.origin !== config.origin) return failedCallback(reject(403, 'access_denied', '请通过正式域名进入后台。'), pathname);
    if (pathname.startsWith('/admin/auth/')) return oauth(request, config);

    const token = readCookie(request, SESSION_COOKIE);
    if (!token) {
      if (documentNavigation(request, pathname)) return loginRedirect();
      return reject(401, 'authentication_required', '后台登录已失效，请重新登录。');
    }
    try {
      const session = await verifyToken(token, config);
      (context.data ??= {}).adminId = session.sub;
      context.data.githubLogin = typeof session.login === 'string' ? session.login : '';
      context.data.canManageGeo = canManageGeo(session.sub);
    }
    catch (error) {
      if (error instanceof errors.JOSEError || error instanceof AuthenticationError) {
        if (documentNavigation(request, pathname)) return loginRedirect(true);
        return reject(403, 'access_denied', '后台登录无效或已过期，请重新登录。');
      }
      return reject(503, 'auth_unavailable', '后台授权服务暂时不可用，请稍后重试。');
    }
    return privateResponse(await context.next());
  };
}

export const onRequest = createMiddleware();
