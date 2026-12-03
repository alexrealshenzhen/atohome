'use strict';

const assert = require('node:assert/strict');
const {test} = require('node:test');
const {create} = require('../admin/github-publisher.js');

const settings = {owner: 'atohome', repo: 'storefront', branch: 'main', token: 'test-token'};
const jsonResponse = value => ({ok: true, json: async () => value, text: async () => JSON.stringify(value)});
const errorResponse = body => ({ok: false, json: async () => ({}), text: async () => body});

test('Git Data API commits the supplied files in one ordered commit with UTF-8 blobs', async () => {
  const calls = [];
  const responses = [
    {object: {sha: 'parent'}},
    {tree: {sha: 'base-tree'}},
    {sha: 'blob-1'},
    {sha: 'blob-2'},
    {sha: 'blob-3'},
    {sha: 'new-tree'},
    {sha: 'new-commit'},
    {object: {sha: 'new-commit'}},
  ];
  const publisher = create({fetchImpl: async (url, options) => {
    calls.push({url, options});
    return jsonResponse(responses[calls.length - 1]);
  }});

  const result = await publisher.commit(settings, 'content: 配置更新', [
    ['site.config.js', 'window.value = "中文";'],
    ['locales/en.js', 'english'],
    ['locales/es.js', 'español'],
  ]);

  assert.deepEqual(result, {sha: 'new-commit'});
  assert.deepEqual(calls.map(({url, options}) => [new URL(url).pathname, options.method || 'GET']), [
    ['/repos/atohome/storefront/git/ref/heads/main', 'GET'],
    ['/repos/atohome/storefront/git/commits/parent', 'GET'],
    ['/repos/atohome/storefront/git/blobs', 'POST'],
    ['/repos/atohome/storefront/git/blobs', 'POST'],
    ['/repos/atohome/storefront/git/blobs', 'POST'],
    ['/repos/atohome/storefront/git/trees', 'POST'],
    ['/repos/atohome/storefront/git/commits', 'POST'],
    ['/repos/atohome/storefront/git/refs/heads/main', 'PATCH'],
  ]);
  for (const {options} of calls) {
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    assert.equal(options.headers['X-GitHub-Api-Version'], '2022-11-28');
  }
  const blob = JSON.parse(calls[2].options.body);
  assert.equal(Buffer.from(blob.content, 'base64').toString('utf8'), 'window.value = "中文";');
  const tree = JSON.parse(calls[5].options.body);
  assert.equal(tree.base_tree, 'base-tree');
  assert.deepEqual(tree.tree.map(item => item.path), ['site.config.js', 'locales/en.js', 'locales/es.js']);
  assert.deepEqual(JSON.parse(calls[6].options.body), {message: 'content: 配置更新', tree: 'new-tree', parents: ['parent']});
  assert.deepEqual(JSON.parse(calls[7].options.body), {sha: 'new-commit', force: false});
});

test('each GitHub API failure stops the commit and preserves the API error', async () => {
  const responses = [
    {object: {sha: 'parent'}}, {tree: {sha: 'base-tree'}}, {sha: 'blob-1'},
    {sha: 'blob-2'}, {sha: 'blob-3'}, {sha: 'new-tree'}, {sha: 'new-commit'}, {object: {sha: 'new-commit'}},
  ];

  for (let failedIndex = 0; failedIndex < responses.length; failedIndex++) {
    let calls = 0;
    const publisher = create({fetchImpl: async () => {
      const index = calls++;
      return index === failedIndex ? errorResponse('API stage ' + index + ' failed') : jsonResponse(responses[index]);
    }});
    await assert.rejects(publisher.commit(settings, 'update', [
      ['site.config.js', 'config'], ['locales/en.js', 'english'], ['locales/es.js', 'español'],
    ]), new RegExp('API stage ' + failedIndex + ' failed'));
    assert.equal(calls, failedIndex + 1);
  }
});

test('repository connection returns only the fields needed by the settings view', async () => {
  let call;
  const publisher = create({fetchImpl: async (url, options) => {
    call = {url, options};
    return jsonResponse({full_name: 'atohome/storefront', default_branch: 'main', private: true});
  }});

  assert.deepEqual(await publisher.getRepository(settings), {fullName: 'atohome/storefront', defaultBranch: 'main'});
  assert.equal(call.url, 'https://api.github.com/repos/atohome/storefront');
  assert.equal(call.options.headers.Authorization, 'Bearer test-token');
});

test('Actions query represents no run, running and completed states for the published commit', async () => {
  const results = [
    {workflow_runs: []},
    {workflow_runs: [{status: 'in_progress', conclusion: null, html_url: 'https://github.com/atohome/storefront/actions/runs/1'}]},
    {workflow_runs: [{status: 'completed', conclusion: 'success', html_url: 'https://github.com/atohome/storefront/actions/runs/2'}]},
  ];
  const calls = [];
  const publisher = create({fetchImpl: async (url, options) => {
    calls.push({url, options});
    return jsonResponse(results[calls.length - 1]);
  }});

  assert.equal(await publisher.latestAction(settings, 'commit-sha'), null);
  assert.deepEqual(await publisher.latestAction(settings, 'commit-sha'), {status: 'in_progress', conclusion: null, url: 'https://github.com/atohome/storefront/actions/runs/1'});
  assert.deepEqual(await publisher.latestAction(settings, 'commit-sha'), {status: 'completed', conclusion: 'success', url: 'https://github.com/atohome/storefront/actions/runs/2'});
  assert.equal(new URL(calls[0].url).searchParams.get('branch'), 'main');
  assert.equal(new URL(calls[0].url).searchParams.get('head_sha'), 'commit-sha');
  assert.equal(new URL(calls[0].url).searchParams.get('per_page'), '1');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer test-token');
});

test('Actions query failures remain visible to the page controller', async () => {
  const publisher = create({fetchImpl: async () => errorResponse('Actions access denied')});
  await assert.rejects(publisher.latestAction(settings, 'commit-sha'), /Actions access denied/);
});
