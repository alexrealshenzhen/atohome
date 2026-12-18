import {privateResponse, reject} from '../../_auth-session.js';
import {AdminError, createStore, decrypt, encrypt, requireValue} from '../../_config-store.js';
import {githubClient, shaPattern} from '../../_github-api.js';
import {candidateConfig, publicConfig, verifyTarget} from '../../_connections.js';
import {digest, exactKeys, manifest, validateContent, validateMedia, loadTemplate} from '../../_publication-content.js';

const idPattern = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/;
const reply = body => privateResponse(Response.json(body));
const connectionMessages = new Map([
  ['token_required', '首次连接或更改目标时，请输入凭据后点“验证并保存”。'],
  ['token_invalid', '凭据格式不正确。请只粘贴 Token 或 PAT 原文，不要附加 Bearer 或空格。'],
  ['github_read_failed', '暂时无法读取 GitHub 仓库或分支，请稍后重试。'],
  ['github_request_uncertain', 'GitHub 写入结果尚未确认。请先核对原发布操作。'],
  ['github_request_rejected', 'GitHub 请求未被接受，请检查仓库地址和服务状态。'],
]);

async function limitedBytes(request, limit) {
  requireValue(!request.headers.get('Content-Encoding'), 'unsupported_encoding');
  const size = request.headers.get('Content-Length');
  requireValue(size === null || /^\d+$/.test(size) && Number(size) <= limit, 'body_too_large', 413);
  const reader = request.body?.getReader();
  requireValue(reader, 'body_required');
  const chunks = []; let length = 0;
  while (true) {
    const {value, done} = await reader.read();
    if (done) break;
    length += value.length;
    if (length > limit) {await reader.cancel(); throw new AdminError(413, 'body_too_large');}
    chunks.push(value);
  }
  const result = new Uint8Array(length); let offset = 0;
  for (const chunk of chunks) {result.set(chunk, offset); offset += chunk.length;}
  return result;
}
async function readJson(request, limit = 65536) {
  requireValue(request.headers.get('Content-Type')?.split(';')[0] === 'application/json', 'json_required', 415);
  try {return JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(await limitedBytes(request, limit)));}
  catch (error) {if (error instanceof AdminError) throw error; throw new AdminError(400, 'invalid_json');}
}
function revision(value) {requireValue(Number.isSafeInteger(value) && value >= 0, 'revision_required');}
async function published(client, candidate, head) {
  if (candidate === head) return true;
  const compared = await client.request('/compare/' + candidate + '...' + head + '?per_page=1');
  requireValue(['ahead','identical','behind','diverged'].includes(compared.status), 'github_response_invalid', 503);
  return ['ahead','identical'].includes(compared.status);
}
function operationResult(op) {return {id: op.id, state: op.state, sha: op.state === 'success' ? op.candidate : null, candidate: op.candidate, uploaded: Object.keys(JSON.parse(op.blobs)), revision: op.revision, baseline: op.baseline};}

export function createHandler({fetchImpl = globalThis.fetch, storeFactory = createStore, now = Date.now} = {}) {
  return async context => {
    const {request, env} = context;
    const url = new URL(request.url);
    try {
      // The root middleware authenticates this namespace; unsafe requests also need exact Origin.
      requireValue(!url.search, 'unexpected_query');
      if (!['GET', 'POST', 'PUT', 'DELETE'].includes(request.method)) throw new AdminError(405, 'method_not_allowed');
      if (request.method !== 'GET') requireValue(request.headers.get('Origin') === url.origin && !['cross-site', 'same-site'].includes(request.headers.get('Sec-Fetch-Site')), 'origin_denied', 403);
      requireValue(context.data?.adminId, 'authentication_required', 401);
      const path = url.pathname.slice('/api/admin/'.length).split('/');
      if (path[0] === 'session') {
        if (request.method === 'GET' && path.length === 1) return reply({githubId: context.data.adminId, githubLogin: context.data.githubLogin || ''});
        requireValue(false, 'not_found', 404);
      }
      if (path[0] === 'geo') {
        requireValue(context.data.canManageGeo, 'geo_forbidden', 403);
        if (request.method === 'GET' && path.length === 1) return reply({enabled: true, githubId: context.data.adminId});
        requireValue(false, 'not_found', 404);
      }
      const store = storeFactory(env);
      const row = await store.config();
      if (path[0] === 'config') {
        if (path.length === 1 && request.method === 'GET') return reply(publicConfig(row));
        const kind = path[1]; requireValue(['github', 'cloudflare'].includes(kind), 'not_found', 404);
        const body = await readJson(request); exactKeys(body, ['revision', 'value']); revision(body.revision);
        requireValue(body.revision === row.revision && !row.active_operation, 'configuration_changed_or_publish_active', 409);
        if (request.method === 'DELETE' && path.length === 2) {
          await store.save(kind, null, row.revision); return reply(publicConfig(await store.config()));
        }
        requireValue((request.method === 'POST' && path[2] === 'test' && path.length === 3) || (request.method === 'PUT' && path.length === 2), 'method_not_allowed', 405);
        const {target, token} = await candidateConfig(env, row, kind, body.value, fetchImpl, request.method === 'PUT');
        if (request.method === 'POST') return reply({success: true});
        const updatedAt = new Date(now()).toISOString();
        await store.save(kind, {...target, updatedAt, updatedBy: context.data.adminId, secret: await encrypt(env, kind, token)}, row.revision);
        return reply(publicConfig(await store.config()));
      }
      if (path[0] === 'publish' && path.length === 2 && idPattern.test(path[1])) {
        const record = await store.operation(path[1]);
        requireValue(record, 'operation_not_found', 404);
        if (request.method === 'GET' && (!record.candidate || !['committing','uncertain'].includes(record.state))) return reply(operationResult(record));
        if (request.method === 'DELETE') {
          await store.abort(record.id, now());
          return reply({id: record.id, state:'aborted'});
        }
      }
      requireValue(row.github, 'github_not_connected', 409);
      const client = githubClient(row.github, await decrypt(env, 'github', row.github.secret), fetchImpl);
      if (path.join('/') === 'baseline' && request.method === 'GET') return reply({revision: row.revision, head: await client.head()});
      requireValue(path[0] === 'publish', 'not_found', 404);
      if (path.length === 1 && request.method === 'POST') {
        const body = await readJson(request, 9 * 1024 * 1024); exactKeys(body, ['id', 'revision', 'baseline', 'message', 'files','snapshot']);
        requireValue(typeof body.id === 'string' && idPattern.test(body.id), 'invalid_operation_id'); revision(body.revision);
        requireValue(typeof body.baseline === 'string' && shaPattern.test(body.baseline), 'baseline_required');
        requireValue(typeof body.message === 'string' && body.message.length > 0 && body.message.length <= 500 && !/[\x00-\x1f\x7f]/.test(body.message), 'invalid_message');
        const serialized = manifest(body.files);
        const existing = await store.operation(body.id);
        if (existing) {
          requireValue(existing.revision === body.revision && existing.baseline === body.baseline && existing.manifest === serialized && existing.message === body.message, 'operation_id_reused', 409);
          return reply(operationResult(existing));
        }
        requireValue(row.revision === body.revision && !row.active_operation, 'configuration_changed_or_publish_active', 409);
        await validateContent(body.snapshot, body.files, await loadTemplate(env));
        await verifyTarget(env, row, fetchImpl);
        requireValue(await client.head() === body.baseline, 'draft_baseline_conflict', 409);
        const op = {id: body.id, revision: row.revision, baseline: body.baseline, message: body.message, manifest: serialized, created_at: new Date(now()).toISOString()};
        await store.start(op); return reply(operationResult(await store.operation(op.id)));
      }
      requireValue(idPattern.test(path[1]), 'invalid_operation_id');
      const op = await store.operation(path[1]); requireValue(op, 'operation_not_found', 404);
      if (request.method === 'GET' && path.length === 2) {
        if (op.candidate && ['uncertain', 'committing'].includes(op.state)) {
          const head = await client.head();
          if (head !== op.baseline) {
            if (await published(client, op.candidate, head)) await store.finish(op.id, 'success');
            else if (op.lease_until < now()) await store.finish(op.id, 'conflict', op.lease_id);
          }
        }
        return reply(operationResult(await store.operation(op.id)));
      }
      requireValue(row.revision === op.revision && row.active_operation === op.id, 'configuration_changed_or_operation_finished', 409);

      let blobs = JSON.parse(op.blobs);
      if (request.method === 'PUT' && path[2] === 'files' && path.length === 4) {
        const index = Number(path[3]); const item = JSON.parse(op.manifest)[index];
        requireValue(/^\d+$/.test(path[3]) && item, 'invalid_file_index');
        requireValue(request.headers.get('Content-Type') === 'application/octet-stream', 'binary_required', 415);
        const bytes = await limitedBytes(request, item.size);
        requireValue(bytes.length === item.size && await digest(bytes) === item.sha256, 'file_hash_mismatch');
        validateMedia(item.path, bytes);
        if (blobs[item.path]) return reply({success: true});
        const lease = await store.claim(op.id, 'uploading', now());
        blobs = JSON.parse((await store.operation(op.id)).blobs);
        try {
          const blob = blobs[item.path] ? {sha:blobs[item.path]} : await client.request('/git/blobs', 'POST', bytes);
          requireValue(shaPattern.test(blob.sha), 'github_response_invalid', 503);
          blobs[item.path] = blob.sha;
          await store.progress(op.id, blobs, null, 'ready', lease);
        } catch (error) {await store.progress(op.id, blobs, null, 'ready', lease); throw error;}
        return reply({success: true});
      }
      requireValue(request.method === 'POST' && path[2] === 'commit' && path.length === 3, 'method_not_allowed', 405);
      exactKeys(await readJson(request), []);
      const entries = JSON.parse(op.manifest);
      requireValue(entries.every(item => shaPattern.test(blobs[item.path])), 'uploads_incomplete', 409);
      const lease = await store.claim(op.id, 'committing', now());
      const current = await store.operation(op.id);
      blobs = JSON.parse(current.blobs);
      let candidate = current.candidate;
      let updating = false;
      try {
        const head = await client.head();
        if (candidate && head !== op.baseline && await published(client, candidate, head)) {await store.finish(op.id, 'success', lease); return reply(operationResult(await store.operation(op.id)));}
        if (head !== op.baseline) {await store.finish(op.id, 'conflict', lease); throw new AdminError(409, 'draft_baseline_conflict');}
        await verifyTarget(env, row, fetchImpl);
        if (!candidate) {
          const parent = await client.request('/git/commits/' + op.baseline);
          requireValue(shaPattern.test(parent.tree?.sha), 'github_response_invalid', 503);
          const tree = await client.request('/git/trees', 'POST', {base_tree: parent.tree.sha, tree: entries.map(item => ({path: item.path, mode: '100644', type: 'blob', sha: blobs[item.path]}))});
          requireValue(shaPattern.test(tree.sha), 'github_response_invalid', 503);
          // Fixed metadata makes a retry after a lost create-commit response produce the same SHA.
          const identity = {name: 'Atohome Content Studio', email: 'content-studio@users.noreply.github.com', date: op.created_at};
          const commit = await client.request('/git/commits', 'POST', {message: op.message + '\n\nPublication-ID: ' + op.id, tree: tree.sha, parents: [op.baseline], author: identity, committer: identity});
          requireValue(shaPattern.test(commit.sha), 'github_response_invalid', 503); candidate = commit.sha;
        }
        await store.progress(op.id, blobs, candidate, 'committing', lease);
        const latestHead = await client.head();
        if (latestHead !== op.baseline && latestHead !== candidate) {await store.finish(op.id, 'conflict', lease); throw new AdminError(409, 'draft_baseline_conflict');}
        if (latestHead !== candidate) {
          updating = true;
          const ref = await client.request('/git/refs/heads/' + encodeURIComponent(row.github.branch), 'PATCH', {sha: candidate, force: false});
          requireValue(ref.object?.sha === candidate, 'github_response_invalid', 503);
        }
        await store.finish(op.id, 'success', lease);
        return reply(operationResult(await store.operation(op.id)));
      } catch (error) {
        if (error.code !== 'draft_baseline_conflict') {
          const latest = await store.operation(op.id);
          if (latest.state === 'success') return reply(operationResult(latest));
          if (error.code === 'github_write_denied' && !current.candidate) {
            await store.finish(op.id, 'aborted', lease);
          } else {
            const uncertain = updating || current.candidate || error.code === 'github_request_uncertain';
            await store.progress(op.id, blobs, candidate, uncertain ? 'uncertain' : 'ready', lease);
          }
        }
        throw error;
      }
    } catch (error) {
      const failure = error instanceof AdminError ? error : new AdminError(503, 'admin_service_unavailable');
      return reject(failure.status, failure.code, connectionMessages.get(failure.code) || '操作未完成。请核对连接、配置版本、草稿基线或原发布操作结果。');
    }
  };
}
export const onRequest = createHandler();
