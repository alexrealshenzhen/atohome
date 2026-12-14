const {test} = require('node:test');
const assert = require('node:assert/strict');
const {create} = require('../admin/server-publisher.js');
const id = '12345678-1234-4123-8123-123456789012';
const sha = 'a'.repeat(40);
const settings = {revision: 3};
function memory() {const values = new Map(); return {getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key)};}

test('publisher uses only same-origin APIs, binary file requests, hashes, and one commit', async () => {
  const calls = [], binary = new Uint8Array([0, 255, 128, 13, 10]);
  const publisher = create({storage: memory(), randomUUID: () => id, fetchImpl: async (url, options) => {
    calls.push({url, options});
    assert.ok(url.startsWith('/api/admin/'));
    assert.equal(options.credentials, 'same-origin');
    assert.equal(options.redirect, 'manual');
    assert.equal(options.headers?.Authorization, undefined);
    if (url === '/api/admin/publish') return Response.json({state: 'ready', uploaded: []});
    return Response.json(url.endsWith('/commit') ? {state: 'success', sha} : {success: true});
  }});
  assert.deepEqual(await publisher.commit(settings, 'update', [['site.config.js', '中文'], ['assets/uploads/a.webp', binary]], sha), {sha});
  const started = JSON.parse(calls[0].options.body);
  assert.equal(started.revision, 3);
  assert.equal(started.baseline, sha);
  assert.match(started.files[0].sha256, /^[a-f\d]{64}$/);
  assert.deepEqual(calls[2].options.body, binary);
  assert.equal(calls[2].options.headers['Content-Type'], 'application/octet-stream');
  assert.equal(new TextDecoder().decode(calls[1].options.body), '中文');
  assert.equal(calls.filter(call => call.url.endsWith('/commit')).length, 1);
  assert.equal(publisher.pending(), null);
  assert.equal(await publisher.matches([['site.config.js', '中文'], ['assets/uploads/a.webp', binary]],started.files),true);
  assert.equal(await publisher.matches([['site.config.js', 'changed']],started.files),false);
});

test('timeout preserves operation identity, retry skips uploaded files and reconciliation clears success', async () => {
  let failed = false; const ids = [], storage = memory();
  const publisher = create({storage, randomUUID: () => id, fetchImpl: async (url, options) => {
    if (url === '/api/admin/publish') {ids.push(JSON.parse(options.body).id); return Response.json({state: 'ready', uploaded: failed ? ['site.config.js'] : []});}
    if (url.endsWith('/commit') && !failed) {failed = true; throw new Error('private token');}
    return Response.json(url.endsWith('/commit') ? {state: 'success', sha} : {success: true});
  }});
  await assert.rejects(publisher.commit(settings, 'update', [['site.config.js', 'x']], sha), /超时/);
  assert.equal(publisher.pending().id, id);
  await assert.rejects(publisher.commit(settings, 'update', [['site.config.js', 'changed']], sha), /原发布/);
  await publisher.commit(settings, 'update', [['site.config.js', 'x']], sha);
  assert.deepEqual(ids, [id, id]);
  assert.equal(publisher.pending(), null);
});

test('login HTML and authentication failures never look like successful publishing', async () => {
  for (const result of [new Response('<html>login</html>'), Response.json({}, {status:401}), Response.json({}, {status:403})]) {
    const publisher = create({storage: memory(), fetchImpl: async () => result});
    await assert.rejects(publisher.request('config'), /登录失效/);
  }
});

test('pending storage failure prevents any upload or commit', async () => {
  let called = false;
  const publisher = create({randomUUID: () => id, storage: {getItem: () => null, setItem: () => {throw new Error('disk full');}}, fetchImpl: async () => {called = true;}});
  await assert.rejects(publisher.commit(settings, 'update', [['site.config.js','x']], sha), /disk full/);
  assert.equal(called, false);
});
