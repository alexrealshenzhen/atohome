'use strict';

((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GitHubPublisher = api;
})(typeof window === 'object' ? window : globalThis, () => {
  const API = 'https://api.github.com';
  const API_VERSION = '2022-11-28';

  function create({fetchImpl} = {}) {
    if (typeof fetchImpl !== 'function') throw new TypeError('GitHub Publisher requires fetch.');

    function repository(settings) {
      return '/repos/' + encodeURIComponent(settings.owner) + '/' + encodeURIComponent(settings.repo);
    }

    async function request(settings, endpoint, options = {}) {
      const headers = {
        Accept: 'application/vnd.github+json',
        Authorization: 'Bearer ' + settings.token,
        'X-GitHub-Api-Version': API_VERSION,
      };
      if (options.body !== undefined) headers['Content-Type'] = 'application/json';
      const response = await fetchImpl(API + endpoint, {...options, headers});
      if (!response.ok) throw new Error(await response.text());
      return response;
    }

    async function json(settings, endpoint, options) {
      return (await request(settings, endpoint, options)).json();
    }

    function utf8Base64(value) {
      let binary = '';
      new TextEncoder().encode(value).forEach(byte => binary += String.fromCharCode(byte));
      return btoa(binary);
    }

    async function getRepository(settings) {
      const result = await json(settings, repository(settings));
      return {fullName: result.full_name, defaultBranch: result.default_branch};
    }

    async function commit(settings, message, entries) {
      const base = repository(settings);
      const branch = encodeURIComponent(settings.branch);
      const ref = await json(settings, base + '/git/ref/heads/' + branch);
      const parent = ref.object.sha;
      const previous = await json(settings, base + '/git/commits/' + parent);
      const tree = [];

      for (const [path, content] of entries) {
        const blob = await json(settings, base + '/git/blobs', {
          method: 'POST',
          body: JSON.stringify({content: utf8Base64(content), encoding: 'base64'}),
        });
        tree.push({path, mode: '100644', type: 'blob', sha: blob.sha});
      }

      const nextTree = await json(settings, base + '/git/trees', {
        method: 'POST',
        body: JSON.stringify({base_tree: previous.tree.sha, tree}),
      });
      const nextCommit = await json(settings, base + '/git/commits', {
        method: 'POST',
        body: JSON.stringify({message, tree: nextTree.sha, parents: [parent]}),
      });
      await json(settings, base + '/git/refs/heads/' + branch, {
        method: 'PATCH',
        body: JSON.stringify({sha: nextCommit.sha, force: false}),
      });
      return {sha: nextCommit.sha};
    }

    async function latestAction(settings, headSha) {
      const query = '?branch=' + encodeURIComponent(settings.branch) + '&head_sha=' + encodeURIComponent(headSha) + '&per_page=1';
      const result = await json(settings, repository(settings) + '/actions/runs' + query);
      const run = result.workflow_runs?.[0];
      if (!run) return null;
      return {status: run.status, conclusion: run.conclusion, url: run.html_url};
    }

    return {getRepository, commit, latestAction};
  }

  return {create};
});
