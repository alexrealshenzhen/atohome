'use strict';

((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AccessSession = api;
})(typeof window === 'object' ? window : globalThis, () => {
  const GITHUB_SETTINGS_KEY = 'atohome-admin-github-v2';

  function requiresLogin(response) {
    return response.status === 401 || response.status === 403 || response.type === 'opaqueredirect' ||
      response.redirected || /text\/html/i.test(response.headers.get('content-type') || '');
  }

  async function logout({storage, stopPolling, navigate, warn = () => {}, fetchImpl = globalThis.fetch?.bind(globalThis)}) {
    stopPolling();
    try {storage.removeItem(GITHUB_SETTINGS_KEY);}
    catch {warn('无法清除本机 GitHub 连接。后台登录仍会退出；请在共享设备上清理浏览器网站数据。');}
    const response = await fetchImpl('/admin/auth/logout', {
      method: 'POST', credentials: 'same-origin', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15000),
    });
    if (!response.ok || requiresLogin(response)) throw new Error('未能退出后台登录，请重试。');
    const result = await response.json();
    if (result.success !== true) throw new Error('退出响应无效，请重试。');
    navigate('/?admin=logged-out');
  }

  return {requiresLogin, logout, GITHUB_SETTINGS_KEY};
});
