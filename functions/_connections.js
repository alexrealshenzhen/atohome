import {AdminError, decrypt, requireValue} from './_config-store.js';
import {githubClient, validateCloudflare, validateGithub, validateToken} from './_github-api.js';
import {exactKeys} from './_publication-content.js';

export function publicConfig(row) {
  function info(value, validate) {
    if (!value) return null;
    return {...validate(value), updatedAt: value.updatedAt, updatedBy: value.updatedBy};
  }
  return {revision: row.revision, github: info(row.github, validateGithub), cloudflare: info(row.cloudflare, validateCloudflare), activeOperation: row.active_operation};
}

async function checkProject(env, target, token, github, fetchImpl) {
  const endpoint = 'https://api.cloudflare.com/client/v4/accounts/' + target.accountId + '/pages/projects/' + target.project;
  let value;
  try {
    const response = await fetchImpl(endpoint, {headers: {Authorization: 'Bearer ' + token}, redirect: 'manual', signal: AbortSignal.timeout(8000)});
    if (!response.ok) throw new AdminError(400, 'cloudflare_test_failed');
    value = await response.json();
  } catch (error) {
    if (error instanceof AdminError) throw error;
    throw new AdminError(503, 'cloudflare_test_failed');
  }
  const project = value?.result, source = project?.source;
  requireValue(value?.success === true && project?.name === target.project && Array.isArray(project.domains) &&
    project.domains.includes(new URL(env.ADMIN_ORIGIN).hostname) && source?.type === 'github', 'pages_project_mismatch');
  if (!github) return;
  const config = source.config;
  requireValue(config?.owner?.toLowerCase() === github.owner.toLowerCase() && config.repo_name?.toLowerCase() === github.repo.toLowerCase() &&
    project.production_branch === github.branch && config.production_deployments_enabled !== false, 'pages_target_mismatch', 409);
}

export async function verifyTarget(env, row, fetchImpl, github = row.github) {
  requireValue(row.cloudflare, 'cloudflare_required', 409);
  await checkProject(env, validateCloudflare(row.cloudflare), await decrypt(env, 'cloudflare', row.cloudflare.secret), github, fetchImpl);
}

export async function candidateConfig(env, row, kind, value, fetchImpl, saving) {
  const target = kind === 'github' ? validateGithub(value) : validateCloudflare(value);
  exactKeys(value, [...Object.keys(target), 'token']);
  const saved = row[kind];
  const same = saved && Object.keys(target).every(key => target[key] === saved[key]);
  const token = same && (value.token === '' || value.token === undefined) ? await decrypt(env, kind, saved.secret) : validateToken(value.token);
  if (kind === 'github') {
    const client = githubClient(target, token, fetchImpl);
    const repo = await client.request('');
    requireValue(repo.permissions?.push === true && !repo.archived && repo.full_name?.toLowerCase() === (target.owner + '/' + target.repo).toLowerCase(), 'repository_not_writable');
    await client.head();
    if (saving || row.cloudflare) await verifyTarget(env, row, fetchImpl, target);
  } else {
    await checkProject(env, target, token, row.github, fetchImpl);
  }
  return {target, token};
}
