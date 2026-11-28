const {test} = require('node:test');
const assert = require('node:assert/strict');
const {harness} = require('./helpers/google-harness.cjs');

test('new signup creates one normalized contact with subscriber membership', () => {
  const h = harness();
  assert.match(h.post(), /"code":"subscribed"/);
  const creation = h.changes.find(change => change.createContact).createContact;
  assert.equal(creation.emailAddresses[0].value, 'new@example.com');
  assert.equal(creation.memberships[0].contactGroupMembership.contactGroupResourceName, 'contactGroups/subscribers');
  assert.equal(h.released(), 1);
  assert.ok(h.cache.size === 1);
  assert.ok(![...h.cache.keys()][0].includes('new@example.com'));
});

test('existing contact gains only the newsletter label, including paginated contacts', () => {
  const h = harness({paginate:true, contacts:[{resourceName:'people/existing', names:[{givenName:'Keep me'}], emailAddresses:[{value:'NEW@example.com'}], memberships:[]}]});
  assert.match(h.post(), /"code":"subscribed"/);
  assert.equal(h.changes.length, 1);
  assert.equal(h.changes[0].membership.resourceNamesToAdd[0], 'people/existing');
});

test('an already subscribed contact does not get created or mutated', () => {
  const h = harness({contacts:[{resourceName:'people/member', emailAddresses:[{value:'new@example.com'}], memberships:[{contactGroupMembership:{contactGroupResourceName:'contactGroups/subscribers'}}]}]});
  assert.match(h.post(), /"code":"subscribed"/);
  assert.equal(h.changes.length, 0);
});

test('duplicate requests are limited without storing the email in cache or properties', () => {
  const h = harness();
  h.post();
  assert.match(h.post(), /"code":"rate_limited"/);
  assert.equal(h.changes.filter(change => change.createContact).length, 1);
  assert.ok(!JSON.stringify([...h.properties]).includes('new@example.com'));
});

test('origin, request ID, consent, honeypot and email are checked before contact changes', () => {
  for (const values of [{origin:'https://evil.example'}, {requestId:'invalid'}, {consent:'no'}, {website:'bot'}, {email:'bad'}, {email:'a..b@example.com'}, {email:'a@-bad.com'}, {source:'unknown'}, {email:'private\r\n@example.com'}]) {
    const h = harness();
    assert.doesNotMatch(h.post(values), /"code":"subscribed"/);
    assert.equal(h.changes.length, 0);
  }
});

test('wrong deployment account fails visibly without modifying contacts', () => {
  const h = harness({owner:'wrong@gmail.com'});
  assert.match(h.post(), /"code":"failed"/);
  assert.equal(h.changes.filter(change => change.createContact || change.membership).length, 0);
  assert.equal(h.released(), 1);
});

test('Google read/write/membership errors fail and redact email in diagnostics', () => {
  for (const options of [{failRead:true}, {failCreate:true}, {missingCreatedLabel:true}, {membershipMissing:true, contacts:[{resourceName:'people/missing',emailAddresses:[{value:'new@example.com'}]}]}]) {
    const h = harness(options);
    assert.match(h.post(), /"code":"failed"/);
    const error = h.changes.find(change => change.error).error;
    assert.ok(!error.includes('private@example.com'));
    assert.equal(h.released(), 1);
  }
});

test('busy and daily cap return recoverable statuses without touching contacts', () => {
  const busy = harness({busy:true});
  assert.match(busy.post(), /"code":"busy"/);
  assert.equal(busy.changes.length, 0);
  const capped = harness();
  capped.properties.set('newsletterDay','2026-11-28');
  capped.properties.set('newsletterRequests','250');
  assert.match(capped.post(), /"code":"daily_limit"/);
  assert.equal(capped.changes.length, 0);
});

test('setup creates the label only; responses send no address and use an exact target origin', () => {
  const h = harness({noGroup:true});
  h.context.setupNewsletter();
  assert.equal(h.changes.length, 1);
  assert.equal(h.changes[0].createGroup.contactGroup.name, 'atohome Subscribers');
  const result = h.context.formReply_('https://atohome.cn', 'a'.repeat(32), 'subscribed', 'atohome-newsletter').html;
  assert.ok(!result.includes('new@example.com'));
  assert.match(result, /window.top.postMessage/);
  assert.match(result, /,"https:\/\/atohome.cn"/);
});
