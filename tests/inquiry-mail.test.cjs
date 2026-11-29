const {test} = require('node:test');
const assert = require('node:assert/strict');
const {harness} = require('./helpers/google-harness.cjs');

const emptySelections = {product: [], configuration: [], messenger: []};
const selected = {
  product: ['indoor_air_purifier', 'pet_air_purifier', 'filters_accessories'],
  configuration: ['wifi', 'uvc'], messenger: ['line'],
};
const selectedContacts = {line: 'line-user'};
const selections = values => JSON.stringify(values);
const inquire = (h, overrides = {}, length) => h.post({
  source: 'inquiry', selections: selections(emptySelections), contactDetails: '{}',
  message: '', language: 'en', ...overrides,
}, length);

test('products, configuration and one messenger are summarized in one fixed-recipient email', () => {
  const h = harness();
  const response = inquire(h, {selections: selections(selected), contactDetails: JSON.stringify(selectedContacts), to: 'attacker@example.com'});
  assert.match(response, /"type":"atohome-inquiry"/);
  assert.match(response, /"code":"sent"/);
  const mail = h.changes.find(change => change.sendMail).sendMail;
  assert.equal(mail.to, 'info.atohome@gmail.com');
  assert.equal(mail.replyTo, 'new@example.com');
  for (const label of ['Indoor Air Purifier', 'Pet Air Purifier', 'Filters & Accessories', 'WiFi', 'UVC', 'Line: line-user']) assert.ok(mail.body.includes('- ' + label), label);
  assert.ok(mail.body.includes('What are your configuration requirements?\n'));
  for (const label of ['Car Air Purifier', 'Hair Dryer', 'N-ion', 'Wechat', 'WhatsApp', 'Facebook', 'Telegram']) assert.ok(!mail.body.includes('- ' + label), label);
  assert.equal(h.changes.filter(change => change.createContact || change.membership || change.createGroup).length, 0);
  assert.equal(h.released(), 1);
});

test('Others is optional and appears in the same plain-text email when filled', () => {
  const h = harness();
  assert.match(inquire(h, {message: '  Need 50 units.\nWiFi and UVC preferred.  ', language: 'es'}), /"code":"sent"/);
  const mail = h.changes[0].sendMail;
  assert.ok(mail.body.includes('Others:\nNeed 50 units.\nWiFi and UVC preferred.'));
  assert.ok(mail.body.includes('Language: es'));
  assert.equal(mail.htmlBody, undefined);
  const withoutMessage = harness();
  assert.match(inquire(withoutMessage), /"code":"sent"/);
  assert.equal(withoutMessage.changes[0].sendMail.body.includes('Others:'), false);
});

test('all products and configurations plus a full message and contact fit the POST limit', () => {
  const choices = {
    product: ['indoor_air_purifier', 'pet_air_purifier', 'car_air_purifier', 'hair_dryer', 'filters_accessories'],
    configuration: ['wifi', 'n_ion', 'uvc'], messenger: ['wechat'],
  };
  const values = {selections: selections(choices), contactDetails: JSON.stringify({wechat: '微'.repeat(200)}), message: '需'.repeat(2000)};
  const length = new URLSearchParams(values).toString().length;
  assert.ok(length > 4096 && length < 24000);
  const h = harness();
  assert.match(inquire(h, values), /"code":"sent"/);
  const body = h.changes[0].sendMail.body;
  for (const label of ['Indoor Air Purifier', 'Pet Air Purifier', 'Car Air Purifier', 'Hair Dryer', 'Filters & Accessories', 'WiFi', 'N-ion', 'UVC']) assert.ok(body.split('\n').includes('- ' + label), label);
  assert.ok(body.includes(values.message));
  assert.ok(body.includes('微'.repeat(200)));
});

test('an email alone is sufficient; email is always required even with a messenger', () => {
  const h = harness();
  assert.match(inquire(h), /"code":"sent"/);
  assert.equal(h.changes[0].sendMail.replyTo, 'new@example.com');
  for (const email of ['', '   ', undefined, 'bad']) {
    for (const choices of [emptySelections, selected]) {
      const missing = harness();
      assert.match(inquire(missing, {email, selections: selections(choices), contactDetails: JSON.stringify(selectedContacts)}), /"code":"invalid"/);
      assert.equal(missing.changes.length, 0);
    }
  }
});

test('each of the six messenger choices requires its own nonempty detail', () => {
  for (const [id, label] of Object.entries({whatsapp: 'WhatsApp', wechat: 'Wechat', line: 'Line', tel: 'Tel', facebook: 'Facebook', telegram: 'Telegram'})) {
    const choices = {...emptySelections, messenger: [id]};
    const h = harness();
    assert.match(inquire(h, {selections: selections(choices), contactDetails: JSON.stringify({[id]: '  contact-user  '})}), /"code":"sent"/, id);
    assert.ok(h.changes[0].sendMail.body.includes('- ' + label + ': contact-user'));
    for (const contactDetails of ['{}', undefined, '', JSON.stringify({[id]: ''}), JSON.stringify({[id]: ' \t '})]) {
      const empty = harness();
      assert.match(inquire(empty, {selections: selections(choices), contactDetails}), /"code":"invalid"/, id);
      assert.equal(empty.changes.length, 0);
    }
  }
});

test('multiple messengers, unselected details and invalid contact values never send', () => {
  const invalidContacts = [
    'not json', 'null', '[]',
    JSON.stringify({...selectedContacts, whatsapp: 'unselected-account'}),
    JSON.stringify({...selectedContacts, email: 'unexpected@example.com'}),
    JSON.stringify({line: 'x'.repeat(201)}), JSON.stringify({line: 'account\ninjected line'}),
    JSON.stringify({line: 123}),
  ];
  for (const contactDetails of invalidContacts) {
    const h = harness();
    assert.match(inquire(h, {selections: selections(selected), contactDetails}), /"code":"invalid"/, contactDetails);
    assert.equal(h.changes.length, 0);
  }
  const multiple = harness();
  assert.match(inquire(multiple, {
    selections: selections({...emptySelections, messenger: ['whatsapp', 'line']}),
    contactDetails: JSON.stringify({whatsapp: '+14155550123', line: 'line-user'}),
  }), /"code":"invalid"/);
  assert.equal(multiple.changes.length, 0);
  const unselected = harness();
  assert.match(inquire(unselected, {contactDetails: JSON.stringify(selectedContacts)}), /"code":"invalid"/);
  assert.equal(unselected.changes.length, 0);
});

test('malformed, duplicate, retired or unknown choices and oversized messages never send', () => {
  const invalidSelections = [
    '', 'not json',
    selections({...emptySelections, product: ['unknown']}),
    selections({...emptySelections, product: ['air_purifier']}),
    selections({...emptySelections, configuration: ['negative_ion']}),
    selections({...emptySelections, configuration: ['uv_functions']}),
    selections({...emptySelections, messenger: ['email']}),
    selections({...emptySelections, product: ['indoor_air_purifier', 'indoor_air_purifier']}),
    selections({...emptySelections, product: 'indoor_air_purifier'}),
    selections({...emptySelections, messenger: ['other']}),
    JSON.stringify({...emptySelections, extra: ['other']}),
  ];
  for (const value of invalidSelections) {
    const h = harness();
    assert.match(inquire(h, {selections: value}), /"code":"invalid"/, value);
    assert.equal(h.changes.length, 0);
  }
  for (const values of [{message: '需'.repeat(2001)}, {website: 'bot'}, {language: 'unknown'}, {source: 'footer'}]) {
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

test('mail and lock failures return a failure receipt without exposing an email', () => {
  for (const options of [{failMail: true}, {failLock: true}]) {
    const h = harness(options);
    assert.match(inquire(h), /"code":"failed"/);
    assert.ok(!JSON.stringify(h.changes.filter(change => change.error)).includes('private@example.com'));
  }
});

test('the retired footer topic protocol cannot send or save contacts', () => {
  const h = harness();
  assert.match(inquire(h, {selections: undefined, topic: 'product'}), /"code":"invalid"/);
  assert.equal(h.changes.length, 0);
});

test('mail setup and v5 readiness do not send mail or change contacts', () => {
  const h = harness();
  h.context.setupInquiry();
  assert.match(h.context.doGet({parameter: {action: 'inquiry-health'}}).html, /atohome inquiry v5 ready/);
  assert.equal(h.changes.length, 0);
});
