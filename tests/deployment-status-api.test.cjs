'use strict';

const assert = require('node:assert/strict');
const {test, before} = require('node:test');
let createHandler;
before(async () => {({createHandler} = await import('../functions/api/deployments/[sha].js'));});

const sha = 'a'.repeat(40);
const env = {
  CLOUDFLARE_API_TOKEN: 'private-test-token',
  CLOUDFLARE_ACCOUNT_ID: 'account-id',
  CLOUDFLARE_PAGES_PROJECT: 'atohome',
};

function response(value, status = 200) {
  return {ok: status >= 200 && status < 300, status, json: async () => value};
}

async function invoke(handler, {method = 'GET', value = sha, bindings = env} = {}) {
  const request = new Request('https://atohome.cn/api/deployments/' + value, {method});
  const result = await handler({request, env: bindings, params: {sha: value}});
  assert.ok(result instanceof Response);
  assert.match(result.headers.get('content-type'), /application\/json/);
  return {statusCode: result.status, headers: Object.fromEntries(result.headers), body: await result.json()};
}

function deployment(overrides = {}) {
  return {
    environment: 'production',
    url: 'https://abc.atohome.pages.dev',
    created_on: '2026-12-09T10:00:00.000Z',
    deployment_trigger: {metadata: {commit_hash: sha}},
    latest_stage: {name: 'deploy', status: 'success'},
    ...overrides,
  };
}

test('rejects unsupported methods and malformed commit SHAs before calling Cloudflare', async () => {
  let calls = 0;
  const handler = createHandler({fetchImpl: async () => {calls++; return response({success: true, result: []});}});

  const method = await invoke(handler, {method: 'POST'});
  assert.equal(method.statusCode, 405);
  assert.equal(method.headers.allow, 'GET');
  assert.equal((await invoke(handler, {value: 'not-a-sha'})).statusCode, 400);
  assert.equal((await invoke(handler, {value: ['a'.repeat(40)]})).statusCode, 400);
  assert.equal(calls, 0);
});

test('reports missing Cloudflare configuration without making a request', async () => {
  let calls = 0;
  const result = await invoke(createHandler({fetchImpl: async () => {calls++;}}), {bindings: {}});

  assert.equal(result.statusCode, 503);
  assert.equal(result.body.status, 'unavailable');
  assert.equal(calls, 0);
});

test('returns only the newest production deployment for the exact commit SHA', async () => {
  let requested;
  const handler = createHandler({fetchImpl: async (url, options) => {
    requested = {url, options};
    return response({success: true, result: [
      deployment({created_on: '2026-12-09T10:01:00.000Z', url: 'javascript:alert(1)'}),
      deployment({environment: 'preview'}),
      deployment({deployment_trigger: {metadata: {commit_hash: 'b'.repeat(40)}}}),
      deployment({created_on: '2026-12-09T09:00:00.000Z', latest_stage: {name: 'build', status: 'active'}}),
    ]});
  }});

  const result = await invoke(handler);

  assert.equal(requested.url, 'https://api.cloudflare.com/client/v4/accounts/account-id/pages/projects/atohome/deployments?env=production&per_page=100');
  assert.equal(requested.options.headers.Authorization, 'Bearer private-test-token');
  assert.equal(result.statusCode, 200);
  assert.equal(result.headers['cache-control'], 'private, no-store');
  assert.deepEqual(result.body, {
    status: 'success', sha, stage: 'deploy', url: null, createdAt: '2026-12-09T10:01:00.000Z',
  });
  assert.equal(JSON.stringify(result.body).includes(env.CLOUDFLARE_API_TOKEN), false);
});

test('reports waiting when no production deployment matches the requested SHA', async () => {
  const handler = createHandler({fetchImpl: async () => response({success: true, result: [deployment({environment: 'preview'})]})});

  const result = await invoke(handler);

  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.body, {status: 'waiting', sha});
});

test('maps active and failed Cloudflare stages to stable status values', async () => {
  const stages = ['active', 'failure'];
  for (const [index, expected] of stages.entries()) {
    const handler = createHandler({fetchImpl: async () => response({
      success: true,
      result: [deployment({latest_stage: {name: 'build', status: stages[index]}})],
    })});
    const result = await invoke(handler);
    assert.equal(result.body.status, expected === 'active' ? 'building' : 'failed');
    assert.equal(result.body.stage, 'build');
  }
});

test('does not interpret an unknown Cloudflare stage as success or ongoing work', async () => {
  const handler = createHandler({fetchImpl: async () => response({
    success: true,
    result: [deployment({latest_stage: {name: 'deploy', status: 'unknown'}})],
  })});

  const result = await invoke(handler);

  assert.equal(result.statusCode, 503);
  assert.equal(result.body.status, 'unavailable');
});

test('only the final deploy stage can signal a completed production deployment', async () => {
  for (const [name, status, expected] of [
    ['build', 'success', 'building'], ['clone_repo', 'success', 'building'],
    ['queued', 'idle', 'waiting'], ['deploy', 'idle', 'waiting'],
    ['build', 'canceled', 'canceled'], ['deploy', 'skipped', 'skipped'],
    ['deploy', 'success', 'success'],
  ]) {
    const handler = createHandler({fetchImpl: async () => response({
      success: true, result: [deployment({latest_stage: {name, status}})],
    })});
    const result = await invoke(handler);
    assert.equal(result.statusCode, 200, name + '/' + status);
    assert.equal(result.body.status, expected, name + '/' + status);
  }
});

test('keeps Cloudflare API errors and credentials out of the public response', async () => {
  const handler = createHandler({fetchImpl: async () => response({success: false, errors: [{message: 'private-test-token raw provider detail'}]}, 429)});

  const result = await invoke(handler);

  assert.equal(result.statusCode, 503);
  assert.equal(result.body.status, 'unavailable');
  assert.equal(JSON.stringify(result.body).includes(env.CLOUDFLARE_API_TOKEN), false);
  assert.equal(JSON.stringify(result.body).includes('raw provider detail'), false);
});

test('reports upstream network failures without leaking provider details', async () => {
  const result = await invoke(createHandler({fetchImpl: async () => {throw new Error('private-test-token network detail');}}));
  assert.equal(result.statusCode, 503);
  assert.equal(result.body.status, 'unavailable');
  assert.equal(result.headers['cache-control'], 'private, no-store');
  assert.doesNotMatch(JSON.stringify(result.body), /private-test-token|network detail/);
});
