'use strict';

((root, factory) => {
  const api = factory(typeof module === 'object' && module.exports ? require('./publication-content.js') : root.PublicationContent);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ServerPublisher = api;
})(typeof window === 'object' ? window : globalThis, content => {
  const PENDING = 'atohome-admin-publication-v1';
  const messages = {
    configuration_changed_or_publish_active:'连接已变更或有发布进行中。请刷新状态，再确认目标。',
    draft_baseline_conflict:'生产分支已有新提交。请先备份草稿，载入最新生产版本后手动合并修改。',
    cloudflare_required:'请先保存 Cloudflare 只读连接，以核对生产目标。',
    pages_project_mismatch:'Pages 项目未绑定当前正式域名或 GitHub 源。',
    pages_target_mismatch:'请核对 Pages 绑定的仓库、生产分支和自动部署设置。',
    cloudflare_test_failed:'无法读取 Pages 项目，请检查账号、项目和只读凭据。',
    github_read_denied:'无法读取仓库或分支，请检查目标与 PAT 权限。',
    github_write_denied:'GitHub 拒绝写入，请检查 PAT 和分支保护规则，并核对原操作。',
    github_request_uncertain:'GitHub 请求超时，请先核对原操作。',
    token_required:'首次连接或更改目标时需要重新输入凭据。',
    invalid_request:'请检查仓库、分支或项目参数格式。',
    cannot_abort_active_operation:'操作仍在进行或可能已经提交，请先核对结果。',
    operation_not_found:'服务端未找到该操作，请核对发布记录。',
    config_decryption_failed:'连接凭据读取失败，请检查加密密钥。',
    content_hash_mismatch:'发布文件与内容不一致，请备份并刷新后台。',
  };
  async function describe(entries) {
    const bytes = entries.map(([path, value]) => [path, typeof value === 'string' ? new TextEncoder().encode(value) : value]);
    const files = [];
    for (const [path, value] of bytes) files.push({path, size: value.length, sha256: [...new Uint8Array(await crypto.subtle.digest('SHA-256', value))].map(n => n.toString(16).padStart(2, '0')).join('')});
    return {bytes, files};
  }
  function create({fetchImpl = globalThis.fetch?.bind(globalThis), storage = globalThis.localStorage, randomUUID = () => crypto.randomUUID()} = {}) {
    async function request(path, method = 'GET', body, binary = false) {
      let response;
      try {
        response = await fetchImpl('/api/admin/' + path, {method, credentials: 'same-origin', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(60000),
          ...(body === undefined ? {} : {headers: {'Content-Type': binary ? 'application/octet-stream' : 'application/json'}, body: binary ? body : JSON.stringify(body)})});
      } catch {throw new Error('网络中断或超时。请核对原发布操作，保留草稿。');}
      if ([401, 403].includes(response.status) || response.redirected || response.type === 'opaqueredirect' || !response.headers.get('Content-Type')?.includes('application/json')) throw new Error('登录失效或请求被拒绝，请重新登录后核对原操作。');
      const result = await response.json();
      if (!response.ok) {const error=new Error(messages[result.code] || result.code || '服务请求失败。');error.status=response.status;error.code=result.code;throw error;}
      return result;
    }
    function pending() {
      const raw = storage.getItem(PENDING);
      if (!raw) return null;
      const value = JSON.parse(raw);
      if (!/^[a-f\d-]{36}$/.test(value.id)) throw new Error('原发布记录无效，请核对服务端操作。');
      return value;
    }
    function clear(id) {
      if (pending()?.id === id) storage.removeItem(PENDING);
    }
    async function commit(settings, message, entries, baseline, snapshot) {
      if (entries.some(([,value]) => value.byteLength > content.maxAssetBytes)) throw new Error('Pages 单文件上限为 25 MiB，请压缩素材后重试。');
      const {bytes, files} = await describe(entries);
      let op = pending();
      const fresh = !op;
      if (op && (op.baseline !== baseline || op.revision !== settings.revision || JSON.stringify(op.files) !== JSON.stringify(files))) throw new Error('原发布仍待核对，当前草稿已变化。请先查询或取消原操作。');
      if (!op) {
        op = {id: randomUUID(), revision: settings.revision, baseline, message, files};
        storage.setItem(PENDING, JSON.stringify(op));
      }
      let started;
      try {started = await request('publish', 'POST', {...op, snapshot});}
      catch(error) {
        if (fresh && [400,409,413].includes(error.status) && error.code !== 'operation_id_reused') clear(op.id);
        throw error;
      }
      if (started.state === 'success') {clear(op.id); return {sha: started.sha};}
      if (['aborted', 'conflict'].includes(started.state)) throw new Error('原发布已结束，请核对结果并清除原操作记录。');
      for (let i = 0; i < bytes.length; i++) if (!started.uploaded.includes(bytes[i][0])) await request('publish/' + op.id + '/files/' + i, 'PUT', bytes[i][1], true);
      const result = await request('publish/' + op.id + '/commit', 'POST', {});
      if (result.state !== 'success') throw new Error('发布结果待核对。');
      clear(op.id); return {sha: result.sha};
    }
    async function reconcile(id = pending()?.id) {
      if (!id) throw new Error('没有待核对操作。');
      let result;
      try {result = await request('publish/' + id);}
      catch (error) {
        if (error.code === 'operation_not_found') clear(id);
        throw error;
      }
      if (['success', 'aborted', 'conflict'].includes(result.state)) clear(id);
      return result;
    }
    async function abort(id = pending()?.id) {
      await request('publish/' + id, 'DELETE'); clear(id);
    }
    const matches = async (entries, files) => JSON.stringify((await describe(entries)).files) === JSON.stringify(files);
    return {request, commit, pending, reconcile, abort, matches};
  }
  return {create};
});
