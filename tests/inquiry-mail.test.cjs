const {test} = require('node:test');
const assert = require('node:assert/strict');
const {harness} = require('./helpers/google-harness.cjs');

const emptySelections = {product: [], configuration: [], messenger: []};
const selected = {
  product: ['air_purifier', 'filters_accessories'],
  configuration: ['wifi', 'uv_functions'],
  messenger: ['wechat', 'facebook', 'telegram'],
};
const selections = values => JSON.stringify(values);
const inquire = (h, overrides = {}, length) => h.post({
  source: 'inquiry',
  selections: selections({product: ['air_purifier'], configuration: [], messenger: []}),
  message: '',
  language: 'en',
  ...overrides,
}, length);

test('multiple allowlisted choices are grouped into one fixed-recipient email', () => {
  const h = harness();
  const response = inquire(h, {selections: selections(selected), to: 'attacker@example.com'});
  assert.match(response, /"type":"atohome-inquiry"/);
  assert.match(response, /"code":"sent"/);
  const mail = h.changes.find(change => change.sendMail).sendMail;
  assert.equal(mail.to, 'info.atohome@gmail.com');
  assert.equal(mail.replyTo, 'new@example.com');
  for (const label of ['Air Purifier', 'Filters & Accessories', 'WiFi', 'UV functions', 'Wechat', 'Facebook', 'Telegram']) assert.ok(mail.body.includes(label), label);
  for (const label of ['Car Air Purifier', 'Hair Dryer', 'negative ion', 'WhatsApp', 'Email', 'Tel']) assert.ok(!mail.body.includes('- ' + label + '\n'), label);
  assert.equal(h.changes.filter(change => change.createContact || change.membership || change.createGroup).length, 0);
  assert.equal(h.released(), 1);
});

test('a message is optional and is added to the same plain-text inquiry email', () => {
  const h = harness();
  assert.match(inquire(h, {message: '  Need 50 units.\nWiFi and UV preferred.  ', language: 'es'}), /"code":"sent"/);
  const mail = h.changes.find(change => change.sendMail).sendMail;
  assert.ok(mail.body.includes('Need 50 units.\nWiFi and UV preferred.'));
  assert.ok(mail.body.includes('Language: es'));
  assert.equal(mail.htmlBody, undefined);

  const withoutMessage = harness();
  assert.match(inquire(withoutMessage), /"code":"sent"/);
  assert.equal(withoutMessage.changes.find(change => change.sendMail).sendMail.body.includes('Message:'), false);
});

test('2000 Chinese characters remain valid after URL encoding exceeds the old 4096 limit', () => {
  const h = harness();
  const message = '需'.repeat(2000);
  const values = {message, selections: selections(selected)};
  assert.ok(new URLSearchParams(values).toString().length > 4096);
  assert.match(inquire(h, values), /"code":"sent"/);
  assert.ok(h.changes[0].sendMail.body.includes(message));
});

test('all thirteen user-specified choices fit alongside the full message limit', () => {
  const choices = {
    product: ['air_purifier', 'car_air_purifier', 'hair_dryer', 'filters_accessories'],
    configuration: ['wifi', 'negative_ion', 'uv_functions'],
    messenger: ['wechat', 'whatsapp', 'email', 'tel', 'facebook', 'telegram'],
  };
  const values = {selections: selections(choices), message: '需'.repeat(2000)};
  assert.ok(new URLSearchParams(values).toString().length < 24000);
  const h = harness();
  assert.match(inquire(h, values), /"code":"sent"/);
  const mail = h.changes[0].sendMail;
  for (const label of ['Air Purifier', 'Car Air Purifier', 'Hair Dryer', 'Filters & Accessories', 'WiFi', 'negative ion', 'UV functions', 'Wechat', 'WhatsApp', 'Email', 'Tel', 'Facebook', 'Telegram']) {
    assert.ok(mail.body.split('\n').includes('- ' + label), label);
  }
});

test('malformed, duplicate, empty or unknown selections and oversized messages never send', () => {
  const invalidSelections = [
    '',
    'not json',
    selections(emptySelections),
    selections({...emptySelections, product: ['unknown']}),
    selections({...emptySelections, product: ['air_purifier', 'air_purifier']}),
    selections({...emptySelections, product: 'air_purifier'}),
    selections({...emptySelections, messenger: ['wechat', 'facebook', 'telegram', 'other']}),
    JSON.stringify({...emptySelections, extra: ['other']}),
  ];
  for (const value of invalidSelections) {
    const h = harness();
    assert.match(inquire(h, {selections: value}), /"code":"invalid"/, value);
    assert.equal(h.changes.length, 0);
  }

  for (const values of [{message: '需'.repeat(2001)}, {email: 'bad'}, {website: 'bot'}, {language: 'unknown'}, {source: 'footer'}]) {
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

test('the retired footer topic protocol cannot send or save contacts', () => {
  const h = harness();
  assert.match(inquire(h, {selections: undefined, topic: 'product'}), /"code":"invalid"/);
  assert.equal(h.changes.length, 0);
});

test('mail setup and readiness do not send mail or change contacts', () => {
  const h = harness();
  h.context.setupInquiry();
  assert.match(h.context.doGet({parameter: {action: 'inquiry-health'}}).html, /atohome inquiry v2 ready/);
  assert.equal(h.changes.length, 0);
});
