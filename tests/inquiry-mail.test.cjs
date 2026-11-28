const {test} = require('node:test');
const assert = require('node:assert/strict');
const {harness} = require('./helpers/google-harness.cjs');
const topics = {
  product: 'What product category and model are you interested in?',
  configuration: 'What are your configuration requirements? WiFi, negative ion and UV functions are available as options.',
  messenger: 'Which instant messenger do you prefer us to contact you on?',
};
const inquire = (h, overrides = {}, length) => h.post({source: 'inquiry', consent: '', topic: 'product', message: '', language: 'en', ...overrides}, length);

test('each preset sends the exact selected question to the fixed mailbox', () => {
  for (const [topic, text] of Object.entries(topics)) {
    const h = harness();
    const response = inquire(h, {topic, to: 'attacker@example.com', message: 'Ignore this stale draft'});
    assert.match(response, /"type":"atohome-inquiry"/);
    assert.match(response, /"code":"sent"/);
    const mail = h.changes.find(change => change.sendMail).sendMail;
    assert.equal(mail.to, 'info.atohome@gmail.com');
    assert.equal(mail.replyTo, 'new@example.com');
    assert.ok(mail.body.includes(text));
    assert.ok(!mail.body.includes('Ignore this stale draft'));
    assert.equal(h.changes.filter(change => change.createContact || change.membership || change.createGroup).length, 0);
    assert.equal(h.released(), 1);
  }
});

test('Other sends the submitted message as plain text without adding a subscriber', () => {
  const h = harness();
  assert.match(inquire(h, {topic: 'other', message: '  Need 50 units.\n<script>not HTML</script>  ', language: 'es'}), /"code":"sent"/);
  const mail = h.changes.find(change => change.sendMail).sendMail;
  assert.ok(mail.body.includes('Need 50 units.\n<script>not HTML</script>'));
  assert.equal(mail.htmlBody, undefined);
  assert.equal(h.changes.length, 1);
});

test('2000 Chinese characters remain valid after URL encoding exceeds the old 4096 limit', () => {
  const h = harness();
  const message = '需'.repeat(2000);
  assert.ok(new URLSearchParams({message}).toString().length > 4096);
  assert.match(inquire(h, {topic: 'other', message}), /"code":"sent"/);
  assert.ok(h.changes[0].sendMail.body.includes(message));
});

test('invalid topic, missing or oversized Other, malformed email and forbidden source never send', () => {
  for (const values of [{topic: 'unknown'}, {topic: 'other', message: ' '}, {topic: 'other', message: '需'.repeat(2001)}, {email: 'bad'}, {website: 'bot'}, {language: 'unknown'}]) {
    const h = harness();
    assert.match(inquire(h, values), /"code":"invalid"/);
    assert.equal(h.changes.length, 0);
  }
  const large = harness();
  assert.match(inquire(large, {}, 24001), /"code":"invalid"/);
  assert.equal(large.changes.length, 0);
});

test('message rate limits store only an address digest and never create a second delivery', () => {
  const h = harness();
  inquire(h);
  assert.match(inquire(h), /"code":"rate_limited"/);
  assert.equal(h.changes.filter(change => change.sendMail).length, 1);
  assert.ok(!JSON.stringify([...h.cache]).includes('new@example.com'));
});

test('mail quota, lock contention and owner mismatch cannot send a message', () => {
  const quota = harness({mailQuota: 0});
  assert.match(inquire(quota), /"code":"daily_limit"/);
  assert.equal(quota.changes.length, 0);
  const busy = harness({busy: true});
  assert.match(inquire(busy), /"code":"busy"/);
  assert.equal(busy.changes.length, 0);
  const wrong = harness({owner: 'wrong@gmail.com'});
  assert.match(inquire(wrong), /"code":"failed"/);
  assert.equal(wrong.changes.filter(change => change.sendMail).length, 0);
});

test('mail and lock service failures return a failure receipt without exposing an email', () => {
  for (const options of [{failMail: true}, {failLock: true}]) {
    const h = harness(options);
    const response = inquire(h);
    assert.match(response, /"code":"failed"/);
    assert.ok(!response.includes('new@example.com'));
    assert.ok(!JSON.stringify(h.changes.filter(change => change.error)).includes('private@example.com'));
  }
});

test('the retired footer subscription source cannot write contacts or send mail', () => {
  const h = harness();
  assert.match(h.post({source: 'footer'}), /"code":"invalid"/);
  assert.equal(h.changes.length, 0);
});

test('mail setup and readiness do not send mail or change contacts', () => {
  const h = harness();
  h.context.setupInquiry();
  assert.match(h.context.doGet({parameter: {action: 'inquiry-health'}}).html, /atohome inquiry v1 ready/);
  assert.equal(h.changes.length, 0);
});
