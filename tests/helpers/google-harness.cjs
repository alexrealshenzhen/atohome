const crypto = require('node:crypto');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../../google-apps-script/Code.gs'), 'utf8');

function harness(options = {}) {
  const contacts = options.contacts || [];
  const properties = new Map();
  const cache = new Map();
  const changes = [];
  let released = 0;
  const group = {resourceName: 'contactGroups/subscribers', name: 'atohome Subscribers', groupType: 'USER_CONTACT_GROUP'};
  const context = {
    console: {log() {}, error(message) {changes.push({error: message});}},
    Session: {getEffectiveUser: () => ({getEmail: () => options.owner || 'info.atohome@gmail.com'})},
    LockService: {getScriptLock: () => ({tryLock: () => {if (options.failLock) throw new Error('Lock service unavailable'); return !options.busy;}, releaseLock: () => released++})},
    CacheService: {getScriptCache: () => ({get: key => cache.get(key), put: (key, value) => cache.set(key, value)})},
    PropertiesService: {getScriptProperties: () => ({getProperty: key => properties.get(key), setProperties: values => Object.entries(values).forEach(([key, value]) => properties.set(key, value))})},
    Utilities: {DigestAlgorithm: {SHA_256:'sha256'}, computeDigest: (_, value) => [...crypto.createHash('sha256').update(value).digest()], formatDate: () => '2026-11-28'},
    HtmlService: {XFrameOptionsMode: {ALLOWALL:'ALLOWALL'}, createHtmlOutput: html => ({html, setXFrameOptionsMode() {return this;}})},
    MailApp: {getRemainingDailyQuota: () => options.mailQuota ?? 100, sendEmail: mail => {if (options.failMail) throw new Error('Mail rejected private@example.com'); changes.push({sendMail: mail});}},
    People: {
      ContactGroups: {
        list: () => ({contactGroups: options.noGroup ? [] : [group]}),
        create: body => {changes.push({createGroup:body}); return group;},
        Members: {modify: (body, name) => {changes.push({membership: body, group:name}); return options.membershipMissing ? {notFoundResourceNames: body.resourceNamesToAdd} : {}; }},
      },
      People: {
        Connections: {list: (_, params) => {
          if (options.failRead) throw new Error('Failed to read contacts for private@example.com');
          if (options.paginate && !params.pageToken) return {connections:[], nextPageToken:'page-2'};
          return {connections:contacts};
        }},
        createContact: body => {
          if (options.failCreate) throw new Error('Google rejected private@example.com');
          changes.push({createContact:body});
          return {resourceName:'people/new-contact', memberships:options.missingCreatedLabel ? [] : body.memberships};
        },
      },
    },
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  function post(overrides = {}, rawLength) {
    const parameter = {origin:'https://atohome.cn', requestId:'a'.repeat(32), email:' New@Example.com ', source:'newsletter', consent:'yes', website:'', ...overrides};
    const length = rawLength ?? new URLSearchParams(parameter).toString().length;
    return context.doPost({postData:{length}, parameter}).html;
  }
  return {context, post, changes, properties, cache, released: () => released};
}

module.exports = {harness};
