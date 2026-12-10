'use strict';

const assert = require('node:assert/strict');
const {test} = require('node:test');
const {create} = require('../admin/deployment-status.js');

const sha = 'c'.repeat(40);

function storage(seed) {
  const values = new Map(seed ? [['atohome-admin-deployment-v1', JSON.stringify(seed)]] : []);
  return {
    getItem(key) {return values.get(key) ?? null;},
    setItem(key, value) {values.set(key, value);},
  };
}

function timers() {
  const pending = [];
  return {
    pending,
    setTimeout(callback, delay) {pending.push({callback, delay}); return pending.length;},
    clearTimeout(id) {if (id) pending[id - 1] = null;},
    async runNext() {
      const index = pending.findIndex(item => item);
      if (index < 0) return false;
      const item = pending[index];
      pending[index] = null;
      await item.callback();
      return true;
    },
  };
}

function jsonResponse(value, status = 200) {
  return Response.json(value, {status});
}

test('persists the submitted SHA and queries its same-origin deployment route', async () => {
  const clock = timers(), saved = storage();
  let requested;
  const client = create({
    storage: saved,
    setTimeoutImpl: clock.setTimeout,
    clearTimeoutImpl: clock.clearTimeout,
    fetchImpl: async (url, options) => {
      requested = {url, options};
      return jsonResponse({status: 'building', sha, stage: 'build'});
    },
  });

  await client.start(sha);

  const savedRecord = JSON.parse(saved.getItem('atohome-admin-deployment-v1'));
  assert.equal(savedRecord.sha, sha);
  assert.equal(typeof savedRecord.submittedAt, 'string');
  assert.equal(requested.url, `/api/deployments/${sha}`);
  assert.equal(requested.options.credentials, 'same-origin');
  assert.equal(requested.options.redirect, 'manual');
  assert.equal(requested.options.signal instanceof AbortSignal, true);
  assert.equal(client.current().status, 'building');
  assert.equal(clock.pending.length, 1);
});

test('restores the latest SHA after reload and stops polling on success', async () => {
  const clock = timers();
  const client = create({
    storage: storage({sha, submittedAt: '2026-12-09T10:00:00.000Z'}),
    setTimeoutImpl: clock.setTimeout,
    clearTimeoutImpl: clock.clearTimeout,
    fetchImpl: async () => jsonResponse({status: 'success', sha, url: 'https://a.pages.dev'}),
  });

  await client.restore();

  assert.equal(client.current().status, 'success');
  assert.equal(client.current().url, 'https://a.pages.dev');
  assert.equal(clock.pending.length, 0);
});

test('rejects a response for a different commit and exposes service unavailability', async () => {
  const clock = timers();
  const client = create({
    storage: storage(),
    setTimeoutImpl: clock.setTimeout,
    clearTimeoutImpl: clock.clearTimeout,
    fetchImpl: async () => jsonResponse({status: 'success', sha: 'd'.repeat(40)}),
  });

  await client.start(sha);

  assert.equal(client.current().status, 'unavailable');
  assert.equal(clock.pending.length, 0);
});

test('keeps deployment failure separate from query errors and stops terminal polling', async () => {
  const clock = timers();
  const client = create({
    storage: storage(),
    setTimeoutImpl: clock.setTimeout,
    clearTimeoutImpl: clock.clearTimeout,
    fetchImpl: async () => jsonResponse({status: 'failed', sha, stage: 'build'}),
  });

  await client.start(sha);

  assert.equal(client.current().status, 'failed');
  assert.equal(client.current().stage, 'build');
  assert.equal(clock.pending.length, 0);
});

test('bounds automatic polling to twelve checks and allows a manual retry', async () => {
  const clock = timers();
  let calls = 0;
  const client = create({
    storage: storage(),
    setTimeoutImpl: clock.setTimeout,
    clearTimeoutImpl: clock.clearTimeout,
    fetchImpl: async () => {calls++; return jsonResponse({status: 'waiting', sha});},
  });

  await client.start(sha);
  while (await clock.runNext()) {}
  assert.equal(calls, 12);
  assert.equal(client.current().pollingComplete, true);
  assert.equal(clock.pending.filter(item => item).length, 0);

  await client.retry();
  assert.equal(calls, 13);
  assert.equal(client.current().pollingComplete, false);
});

test('stops automatic polling when the status endpoint is unavailable', async () => {
  const clock = timers();
  const client = create({
    storage: storage(),
    setTimeoutImpl: clock.setTimeout,
    clearTimeoutImpl: clock.clearTimeout,
    fetchImpl: async () => jsonResponse({status: 'unavailable', message: '部署状态服务尚未配置。'}, 503),
  });

  await client.start(sha);

  assert.equal(client.current().status, 'unavailable');
  assert.equal(client.current().message, '部署状态服务尚未配置。');
  assert.equal(typeof client.current().checkedAt, 'string');
  assert.equal(clock.pending.length, 0);
});

test('reports when browser storage prevents restoring the submitted SHA', async () => {
  const client = create({
    storage: {getItem() {return null;}, setItem() {throw new Error('quota exceeded');}},
    fetchImpl: async () => jsonResponse({status: 'waiting', sha}),
  });

  await client.start(sha);

  assert.equal(client.current().status, 'waiting');
  assert.equal(client.current().persistenceWarning, true);
  client.stop();
});

test('canceled and skipped deployments stop automatic polling', async () => {
  for (const status of ['canceled', 'skipped']) {
    const clock = timers();
    const client = create({storage: storage(), setTimeoutImpl: clock.setTimeout,
      clearTimeoutImpl: clock.clearTimeout, fetchImpl: async () => jsonResponse({status, sha})});
    await client.start(sha);
    assert.equal(client.current().status, status);
    assert.equal(clock.pending.length, 0);
  }
});

test('an older request cannot replace the status of a newer submission', async () => {
  let finishOld;
  const otherSha = 'e'.repeat(40);
  const client = create({storage: storage(), fetchImpl: async url => {
    if (url.endsWith(sha)) return new Promise(resolve => {finishOld = resolve;});
    return jsonResponse({status: 'success', sha: otherSha});
  }});
  const old = client.start(sha);
  await client.start(otherSha);
  finishOld(jsonResponse({status: 'failed', sha}));
  await old;
  assert.equal(client.current().sha, otherSha);
  assert.equal(client.current().status, 'success');
});

test('expired sessions and login pages stop polling and preserve the submitted commit', async () => {
  for (const response of [Response.json({}, {status: 401}), Response.json({}, {status: 403}), new Response('<html>Login</html>', {headers: {'content-type': 'text/html'}}), {status: 0, type: 'opaqueredirect'}]) {
    const clock = timers(), saved = storage();
    const client = create({storage: saved, setTimeoutImpl: clock.setTimeout, clearTimeoutImpl: clock.clearTimeout, fetchImpl: async () => response});
    await client.start(sha);
    assert.equal(client.current().status, 'unauthorized');
    assert.equal(clock.pending.length, 0);
    assert.equal(JSON.parse(saved.getItem('atohome-admin-deployment-v1')).sha, sha);
  }
});
