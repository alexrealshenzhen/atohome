'use strict';

((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DeploymentStatus = api;
})(typeof window === 'object' ? window : globalThis, () => {
  const access = typeof module === 'object' && module.exports ? require('./access-session.js') : window.AccessSession;
  const STORAGE_KEY = 'atohome-admin-deployment-v1';
  const STATUSES = new Set(['waiting', 'building', 'success', 'failed', 'canceled', 'skipped']);
  const MAX_CHECKS = 12;
  const POLL_INTERVAL = 10000;

  function readRecord(storage) {
    try {
      const value = JSON.parse(storage?.getItem(STORAGE_KEY) || 'null');
      if (!value || typeof value.sha !== 'string' || !/^[a-f\d]{40}$/i.test(value.sha)) return null;
      return {sha: value.sha.toLowerCase(), submittedAt: typeof value.submittedAt === 'string' ? value.submittedAt : null, persisted: true};
    } catch {
      return null;
    }
  }

  function create({fetchImpl = globalThis.fetch?.bind(globalThis), storage,
    setTimeoutImpl = globalThis.setTimeout.bind(globalThis), clearTimeoutImpl = globalThis.clearTimeout.bind(globalThis)} = {}) {
    if (storage === undefined) {
      try {storage = globalThis.localStorage;} catch {storage = null;}
    }
    let record = readRecord(storage);
    let state = record ? {status: 'waiting', sha: record.sha, submittedAt: record.submittedAt} : {status: 'idle', sha: null};
    let timer = null, attempts = 0, generation = 0;
    const listeners = new Set();

    function current() {return {...state};}
    function notify() {for (const listener of listeners) listener(current());}
    function update(next) {state = next;notify();}
    function stopTimer() {if (timer !== null) clearTimeoutImpl(timer);timer = null;}
    function stop() {generation++;stopTimer();}

    function schedule(run) {
      if (attempts >= MAX_CHECKS) {
        update({...state, pollingComplete: true});
        return;
      }
      timer = setTimeoutImpl(() => {
        timer = null;
        return query(run);
      }, POLL_INTERVAL);
    }

    async function query(run) {
      if (run !== generation || !record) return current();
      attempts++;
      const sha = record.sha;
      update({status: 'checking', sha, submittedAt: record.submittedAt, attempts, persistenceWarning: !record.persisted});
      try {
        if (typeof fetchImpl !== 'function') throw new Error('fetch unavailable');
        const response = await fetchImpl(`/api/deployments/${sha}`, {credentials: 'same-origin', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15000)});
        if (run !== generation) return current();
        if (access.requiresLogin(response)) {
          update({status: 'unauthorized', sha, submittedAt: record.submittedAt, message: '后台登录已失效，请重新登录。本机草稿仍然保留。'});
          return current();
        }
        const result = await response.json();
        if (run !== generation) return current();
        if (!response.ok) {
          update({status: 'unavailable', sha, submittedAt: record.submittedAt, checkedAt: new Date().toISOString(), persistenceWarning: !record.persisted, message: result.message || '部署状态接口不可用，请稍后手动重试。'});
          return current();
        }
        if (result.sha !== sha || !STATUSES.has(result.status)) {
          update({status: 'unavailable', sha, submittedAt: record.submittedAt, checkedAt: new Date().toISOString(), persistenceWarning: !record.persisted, message: result.message || '部署状态接口不可用，请稍后手动重试。'});
          return current();
        }
        update({
          ...result,
          submittedAt: record.submittedAt,
          persistenceWarning: !record.persisted,
          checkedAt: new Date().toISOString(),
          attempts,
          pollingComplete: false,
        });
        if (result.status === 'waiting' || result.status === 'building') schedule(run);
      } catch {
        if (run === generation) update({status: 'unavailable', sha, submittedAt: record.submittedAt, checkedAt: new Date().toISOString(), persistenceWarning: !record.persisted, message: '无法连接部署状态接口，请稍后手动重试。'});
      }
      return current();
    }

    function save(sha) {
      record = {sha: sha.toLowerCase(), submittedAt: new Date().toISOString(), persisted: false};
      try {
        if (!storage) throw new Error('storage unavailable');
        storage.setItem(STORAGE_KEY, JSON.stringify({sha: record.sha, submittedAt: record.submittedAt}));
        record.persisted = true;
      } catch {
        record.persisted = false;
      }
    }

    function start(sha) {
      if (typeof sha !== 'string' || !/^[a-f\d]{40}$/i.test(sha)) throw new TypeError('提交 SHA 格式无效。');
      stop();
      save(sha);
      attempts = 0;
      return query(generation);
    }

    function restore() {
      stop();
      record = readRecord(storage);
      if (!record) {
        update({status: 'idle', sha: null});
        return Promise.resolve(current());
      }
      attempts = 0;
      return query(generation);
    }

    function retry() {
      if (!record) return Promise.resolve(current());
      stop();
      attempts = 0;
      return query(generation);
    }

    function subscribe(listener) {
      listeners.add(listener);
      listener(current());
      return () => listeners.delete(listener);
    }

    return {current, start, restore, retry, stop, subscribe};
  }

  return {create};
});
