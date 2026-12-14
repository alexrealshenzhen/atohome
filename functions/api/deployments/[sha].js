import {createStore, decrypt} from '../../_config-store.js';

const API = 'https://api.cloudflare.com/client/v4';
const PAGE_SIZE = 25;
const MAX_PAGES = 4;

function reply(status, body, cacheControl = 'private, no-store', headers = {}) {
  return Response.json(body, {status, headers: {'Cache-Control': cacheControl, ...headers}});
}

function deploymentStatus(deployment) {
  const status = String(deployment.latest_stage?.status || '').toLowerCase();
  if (status === 'success') return deployment.latest_stage.name === 'deploy' ? 'success' : 'building';
  return {failure: 'failed', active: 'building', idle: 'waiting', canceled: 'canceled', skipped: 'skipped'}[status] || null;
}

function deploymentUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && (url.hostname === 'pages.dev' || url.hostname.endsWith('.pages.dev'))) return url.href;
  } catch {}
  return null;
}

export async function loadCloudflare(env) {
  const row = await createStore(env).config();
  if (!row.cloudflare) return {};
  const {accountId, project, secret} = row.cloudflare;
  return {accountId, project, token: await decrypt(env, 'cloudflare', secret)};
}

export function createHandler({fetchImpl = globalThis.fetch, readConfig = loadCloudflare} = {}) {
  return async function deploymentStatusHandler({request, env, params}) {
    if (request.method !== 'GET') {
      return reply(405, {status: 'unavailable', message: '只支持 GET 请求。'}, 'private, no-store', {Allow: 'GET'});
    }

    const sha = params.sha;
    if (typeof sha !== 'string' || !/^[a-f\d]{40}$/i.test(sha)) {
      return reply(400, {status: 'unavailable', message: '提交 SHA 格式无效。'});
    }

    let token, accountId, project;
    try {({token, accountId, project} = await readConfig(env));}
    catch {return reply(503, {status: 'unavailable', message: '部署配置读取失败，请检查 D1 和加密密钥。'});}
    if (!token || !accountId || !project || typeof fetchImpl !== 'function') {
      return reply(503, {status: 'unavailable', message: '部署状态查询未配置。'});
    }

    const endpoint = `${API}/accounts/${encodeURIComponent(accountId)}/pages/projects/${encodeURIComponent(project)}/deployments`;
    try {
      const signal = AbortSignal.timeout(8000);
      const deployments = [];
      for (let page = 1; page <= MAX_PAGES; page++) {
        const response = await fetchImpl(`${endpoint}?env=production&per_page=${PAGE_SIZE}&page=${page}`, {
          headers: {Authorization: `Bearer ${token}`, Accept: 'application/json'},
          signal, redirect: 'manual',
        });
        if (!response.ok) return reply(503, {status: 'unavailable', message: '暂时无法读取 Cloudflare 部署状态。'});

        const payload = await response.json();
        if (payload.success !== true || !Array.isArray(payload.result)) {
          return reply(503, {status: 'unavailable', message: 'Cloudflare 返回了无法识别的部署状态。'});
        }
        deployments.push(...payload.result);
        if (payload.result.length < PAGE_SIZE || page >= payload.result_info?.total_pages) break;
      }

      const matching = deployments
        .filter(item => item.environment === 'production' && item.deployment_trigger?.metadata?.commit_hash?.toLowerCase() === sha.toLowerCase())
        .sort((left, right) => Date.parse(right.created_on || '') - Date.parse(left.created_on || ''));
      const deployment = matching[0];
      if (!deployment) return reply(200, {status: 'waiting', sha: sha.toLowerCase()});

      const status = deploymentStatus(deployment);
      if (!status) return reply(503, {status: 'unavailable', message: 'Cloudflare 返回了无法识别的部署阶段。'});
      const createdAt = typeof deployment.created_on === 'string' ? deployment.created_on : null;
      const stage = typeof deployment.latest_stage?.name === 'string' ? deployment.latest_stage.name.slice(0, 100) : null;
      return reply(200, {
        status,
        sha: sha.toLowerCase(),
        stage,
        url: deploymentUrl(deployment.url),
        createdAt,
      });
    } catch {
      return reply(503, {status: 'unavailable', message: 'Cloudflare 部署状态查询失败，请稍后重试。'});
    }
  };
}

export const onRequest = createHandler();
