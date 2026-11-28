'use strict';

const NEWSLETTER = Object.freeze({
  owner: 'info.atohome@gmail.com',
  label: 'atohome Subscribers',
  origins: ['https://atohome.cn', 'https://www.atohome.cn'],
  dailyLimit: 250,
  retryAfter: 60,
});

const INQUIRY_GROUPS = Object.freeze({
  product: {
    question: 'What product category and model are you interested in?',
    options: {air_purifier: 'Air Purifier', car_air_purifier: 'Car Air Purifier', hair_dryer: 'Hair Dryer', filters_accessories: 'Filters & Accessories'},
  },
  configuration: {
    question: 'What are your configuration requirements? WiFi, negative ion and UV functions are available as options.',
    options: {wifi: 'WiFi', negative_ion: 'negative ion', uv_functions: 'UV functions'},
  },
  messenger: {
    question: 'Which instant messenger do you prefer us to contact you on?',
    options: {wechat: 'Wechat', whatsapp: 'WhatsApp', email: 'Email', tel: 'Tel', facebook: 'Facebook', telegram: 'Telegram'},
  },
});

// Run once from the editor to authorize the account and create the label.
function setupNewsletter() {
  assertOwner_();
  const group = subscriberGroup_();
  console.log('Newsletter label ready: ' + group.resourceName);
}

function setupInquiry() {
  assertOwner_();
  console.log('Inquiry mail authorization ready. Remaining daily quota: ' + MailApp.getRemainingDailyQuota());
}

function doGet(event) {
  if (event && event.parameter && event.parameter.action === 'inquiry-health') {
    try {
      assertOwner_();
      MailApp.getRemainingDailyQuota();
      return HtmlService.createHtmlOutput('atohome inquiry v4 ready');
    } catch (error) {
      return HtmlService.createHtmlOutput('atohome inquiry v4 unavailable. Run setupInquiry from the editor.');
    }
  }
  return HtmlService.createHtmlOutput('atohome newsletter endpoint. Submit from https://atohome.cn.');
}

function doPost(event) {
  const values = event && event.parameter ? event.parameter : {};
  const inquiry = values.source === 'inquiry';
  const type = inquiry ? 'atohome-inquiry' : 'atohome-newsletter';
  const origin = NEWSLETTER.origins.includes(values.origin) ? values.origin : null;
  const requestId = typeof values.requestId === 'string' && /^[a-f0-9]{32}$/.test(values.requestId) ? values.requestId : null;
  // Never post data to an origin supplied by an untrusted request.
  if (!origin || !requestId) return HtmlService.createHtmlOutput('Invalid subscription request.');

  const reply = code => formReply_(origin, requestId, code, type);
  if (!event.postData || event.postData.length > (inquiry ? 24000 : 4096) || values.website) return reply('invalid');
  const rawEmail = typeof values.email === 'string' ? values.email.trim() : '';
  const email = rawEmail ? normalizeEmail_(rawEmail) : null;
  if ((rawEmail && !email) || (!inquiry && !email)) return reply('invalid');
  let selections;
  let contactDetails;
  if (inquiry) {
    selections = inquirySelections_(values.selections);
    if (!selections || !selections.messenger.length || !['en', 'es'].includes(values.language) || typeof values.message !== 'string' || values.message.length > 2000) return reply('invalid');
    contactDetails = inquiryContactDetails_(values.contactDetails, selections);
    if (!contactDetails) return reply('invalid');
  } else if (values.source !== 'newsletter' || values.consent !== 'yes') return reply('invalid');

  let lock;
  let locked = false;
  try {
    lock = LockService.getScriptLock();
    locked = lock.tryLock(10000);
    if (!locked) return reply('busy');
    assertOwner_();
    const cache = CacheService.getScriptCache();
    const identity = inquiry && !email ? JSON.stringify({selections: selections, contactDetails: contactDetails, message: values.message.trim()}) : email;
    const key = (inquiry ? 'inquiry:' : 'newsletter:') + Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, identity)
      .map(value => ('0' + ((value + 256) % 256).toString(16)).slice(-2)).join('');
    if (cache.get(key)) return reply('rate_limited');
    if (inquiry ? MailApp.getRemainingDailyQuota() < 1 : !reserveDailyRequest_()) return reply('daily_limit');
    cache.put(key, '1', NEWSLETTER.retryAfter);

    if (inquiry) sendInquiry_(email, values, selections, contactDetails);
    else saveSubscriber_(email, subscriberGroup_().resourceName);
    return reply(inquiry ? 'sent' : 'subscribed');
  } catch (error) {
    // Service errors can include addresses. Keep diagnostics without logging PII.
    const message = String(error.message || error).replace(/[^\s@]+@[^\s@]+/g, '[email]').slice(0, 250);
    console.error(JSON.stringify({ event: inquiry ? 'inquiry_send_failed' : 'newsletter_save_failed', requestId: requestId, message: message }));
    return reply('failed');
  } finally {
    if (locked) lock.releaseLock();
  }
}

function inquirySelections_(raw) {
  if (typeof raw !== 'string' || raw.length > 2000) return null;
  let selections;
  try {selections = JSON.parse(raw);}
  catch {return null;}
  const groups = Object.keys(INQUIRY_GROUPS);
  if (!selections || typeof selections !== 'object' || Array.isArray(selections) || Object.keys(selections).length !== groups.length) return null;
  for (const id of groups) {
    const selected = selections[id];
    const options = INQUIRY_GROUPS[id].options;
    if (!Array.isArray(selected) || selected.length > Object.keys(options).length || new Set(selected).size !== selected.length) return null;
    if (!selected.every(value => typeof value === 'string' && Object.prototype.hasOwnProperty.call(options, value))) return null;
  }
  return selections;
}

function inquiryContactDetails_(raw, selections) {
  let contacts = {};
  if (raw !== undefined && raw !== '') {
    if (typeof raw !== 'string' || raw.length > 2000) return null;
    try {contacts = JSON.parse(raw);}
    catch {return null;}
  }
  if (!contacts || typeof contacts !== 'object' || Array.isArray(contacts)) return null;
  const channels = selections.messenger.filter(id => id !== 'email');
  const keys = Object.keys(contacts);
  if (!keys.every(id => channels.includes(id))) return null;
  const result = {};
  for (const id of channels) {
    const value = Object.hasOwn(contacts, id) ? contacts[id] : '';
    if (typeof value !== 'string' || value.length > 200 || /[\x00-\x1f\x7f]/.test(value)) return null;
    result[id] = value.trim();
  }
  return result;
}

function sendInquiry_(email, values, selections, contactDetails) {
  const sections = Object.entries(INQUIRY_GROUPS).filter(([id]) => selections[id].length).map(([id, group]) => {
    const labels = Object.keys(group.options).filter(value => selections[id].includes(value)).map(value => {
      const detail = id === 'messenger' ? (value === 'email' ? email : contactDetails[value]) : '';
      const contact = detail ? ': ' + detail : '';
      return '- ' + group.options[value] + contact;
    });
    return group.question + '\n' + labels.join('\n');
  });
  if (values.message.trim()) sections.push('Others:\n' + values.message.trim());
  const mail = {
    to: NEWSLETTER.owner,
    subject: '[atohome] Product inquiry',
    name: 'atohome website',
    body: sections.concat(email ? ['Reply email: ' + email] : [], ['Language: ' + values.language]).join('\n\n'),
  };
  if (email) mail.replyTo = email;
  MailApp.sendEmail(mail);
}

function assertOwner_() {
  if (Session.getEffectiveUser().getEmail().toLowerCase() !== NEWSLETTER.owner) {
    throw new Error('Deploy the web app as the configured newsletter owner.');
  }
}

function normalizeEmail_(value) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (email.length > 254 || /[\s\x00-\x1f\x7f]/.test(email)) return null;
  const parts = email.split('@');
  if (parts.length !== 2 || !parts[0] || parts[0].length > 64 || !/^[a-z0-9.!#$%&'*+\/=?^_`{|}~-]+$/i.test(parts[0])) return null;
  if (parts[0].startsWith('.') || parts[0].endsWith('.') || parts[0].includes('..')) return null;
  const labels = parts[1].split('.');
  if (labels.length < 2 || !labels.every(label => label.length <= 63 && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label))) return null;
  return email;
}

function reserveDailyRequest_() {
  const properties = PropertiesService.getScriptProperties();
  const today = Utilities.formatDate(new Date(), 'UTC', 'yyyy-MM-dd');
  const day = properties.getProperty('newsletterDay');
  const count = day === today ? Number(properties.getProperty('newsletterRequests') || '0') : 0;
  if (!Number.isFinite(count) || count >= NEWSLETTER.dailyLimit) return false;
  properties.setProperties({ newsletterDay: today, newsletterRequests: String(count + 1) });
  return true;
}

function subscriberGroup_() {
  let pageToken;
  do {
    const result = People.ContactGroups.list({ pageSize: 1000, pageToken: pageToken });
    const group = (result.contactGroups || []).find(group => group.groupType === 'USER_CONTACT_GROUP' && group.name === NEWSLETTER.label);
    if (group) return group;
    pageToken = result.nextPageToken;
  } while (pageToken);
  const group = People.ContactGroups.create({ contactGroup: { name: NEWSLETTER.label } });
  if (!group.resourceName) throw new Error('Contact label creation returned no resource name.');
  return group;
}

function saveSubscriber_(email, groupName) {
  let pageToken;
  do {
    const page = People.People.Connections.list('people/me', {
      personFields: 'emailAddresses,memberships', pageSize: 1000, pageToken: pageToken,
    });
    const contact = (page.connections || []).find(person => (person.emailAddresses || []).some(address => address.value.trim().toLowerCase() === email));
    if (contact) {
      const alreadyMember = (contact.memberships || []).some(member => member.contactGroupMembership && member.contactGroupMembership.contactGroupResourceName === groupName);
      if (alreadyMember) return;
      const result = People.ContactGroups.Members.modify({ resourceNamesToAdd: [contact.resourceName] }, groupName);
      if ((result.notFoundResourceNames || []).length) throw new Error('Contact could not be added to the subscriber label.');
      return;
    }
    pageToken = page.nextPageToken;
  } while (pageToken);

  // Create the contact and its membership together; do not alter other contacts.
  const created = People.People.createContact({
    emailAddresses: [{ value: email }],
    memberships: [{ contactGroupMembership: { contactGroupResourceName: groupName } }],
  }, { personFields: 'emailAddresses,memberships' });
  const labeled = (created.memberships || []).some(member => member.contactGroupMembership && member.contactGroupMembership.contactGroupResourceName === groupName);
  if (!created.resourceName || !labeled) throw new Error('Contact creation did not confirm the subscriber label.');
}

function formReply_(origin, requestId, code, type) {
  const message = JSON.stringify({ type: type, requestId: requestId, code: code })
    .replace(/</g, '\\u003c');
  const target = JSON.stringify(origin);
  // HtmlService runs in Google's sandboxed frame. The site validates its origin
  // and a random per-request ID rather than relying on an opaque fetch response.
  return HtmlService.createHtmlOutput('<!doctype html><html><head><meta name="referrer" content="no-referrer"></head><body><script>window.top.postMessage(' + message + ',' + target + ');</script></body></html>')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
