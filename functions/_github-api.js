import {AdminError, requireValue} from './_config-store.js';

// Encode multiples of three to avoid intermediate padding or a second full-size JSON copy.
function blobBody(bytes) {
  const step = 3 * 8192;
  const encode = part => part.toBase64 ? part.toBase64() : btoa(String.fromCharCode(...part));
  if (bytes.length <= step) return JSON.stringify({encoding:'base64', content:encode(bytes)});
  const encoder = new TextEncoder();
  let offset = 0;
  return new ReadableStream({
    start(controller) {controller.enqueue(encoder.encode('{"encoding":"base64","content":"'));},
    pull(controller) {
      if (offset < bytes.length) {
        controller.enqueue(encoder.encode(encode(bytes.subarray(offset, offset + step))));
        offset += step;
      } else {
        controller.enqueue(encoder.encode('"}'));
        controller.close();
      }
    },
  });
}

export const shaPattern = /^[a-f\d]{40}$/;
export function githubClient(settings, token, fetchImpl = globalThis.fetch) {
  const base = 'https://api.github.com/repos/' + encodeURIComponent(settings.owner) + '/' + encodeURIComponent(settings.repo);
  async function request(path, method = 'GET', body) {
    let response;
    try {
      response = await fetchImpl(base + path, {
        method, redirect: 'manual', signal: AbortSignal.timeout(15000),
        headers: {Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token, 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'atohome-admin', ...(body === undefined ? {} : {'Content-Type': 'application/json'})},
        ...(body === undefined ? {} : {body: body instanceof Uint8Array ? blobBody(body) : JSON.stringify(body)}),
      });
    } catch { throw new AdminError(503, method === 'GET' ? 'github_read_failed' : 'github_request_uncertain'); }
    if ([400,401,403,404,409,422].includes(response.status)) throw new AdminError(409, method === 'GET' ? 'github_read_denied' : 'github_write_denied');
    if (!response.ok) throw new AdminError(503, 'github_request_rejected');
    try { return await response.json(); }
    catch { throw new AdminError(503, 'github_response_invalid'); }
  }
  async function head() {
    const ref = await request('/git/ref/heads/' + encodeURIComponent(settings.branch));
    requireValue(shaPattern.test(ref.object?.sha), 'github_response_invalid', 503);
    return ref.object.sha;
  }
  return {request, head};
}

export function validateGithub(value) {
  requireValue(value && typeof value === 'object');
  requireValue(typeof value.owner === 'string' && /^[a-z\d](?:[a-z\d-]{0,38})$/i.test(value.owner));
  requireValue(typeof value.repo === 'string' && /^(?!\.{1,2}$)[a-z\d._-]{1,100}$/i.test(value.repo));
  requireValue(typeof value.branch === 'string' && value.branch.length <= 200 && /^[a-z\d_-][a-z\d._/-]*$/i.test(value.branch) && !/\.\.|\/\/|@\{|\.lock(?:\/|$)|[/.]$/.test(value.branch));
  return {owner: value.owner, repo: value.repo, branch: value.branch};
}
export function validateCloudflare(value) {
  requireValue(value && typeof value.accountId === 'string' && /^[a-f\d]{32}$/i.test(value.accountId));
  requireValue(typeof value.project === 'string' && /^[a-z\d][a-z\d-]{0,57}$/.test(value.project));
  return {accountId: value.accountId, project: value.project};
}
export function validateToken(value) {
  requireValue(value !== undefined && value !== null && value !== '', 'token_required');
  requireValue(typeof value === 'string' && /^[\x21-\x7e]{10,1024}$/.test(value), 'token_invalid');
  return value;
}
