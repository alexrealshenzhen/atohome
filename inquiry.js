'use strict';

(() => {
  const form = document.querySelector('[data-inquiry]');
  const email = form.elements.email;
  const editor = form.elements.message;
  const feedback = document.querySelector('#inquiry-feedback');
  const button = form.querySelector('[type=submit]');
  const counter = document.querySelector('#inquiry-counter');
  const groups = [...form.querySelectorAll('[data-inquiry-group]')];
  const options = [...form.querySelectorAll('[data-inquiry-option]')];
  const clearContact = document.querySelector('#inquiry-clear-contact');
  const contactFields = [...form.querySelectorAll('[data-inquiry-contact]')].map(group => ({
    group,
    input: group.querySelector('input'),
    option: options.find(input => input.value === group.dataset.inquiryContact),
  }));
  document.querySelectorAll('[data-inquiry-focus]').forEach(link => link.addEventListener('click', () => {
    requestAnimationFrame(() => editor.focus({preventScroll: true}));
  }));
  let pending = false;
  let messageKey = '';
  let messageError = false;
  const config = () => window.StoreI18n.configuration().inquiry;
  const text = (path, values) => window.StoreI18n.format(window.StoreI18n.read(path), values);

  function notice(key, error = false) {
    messageKey = key; messageError = error;
    feedback.textContent = key ? text('ui.inquiry.' + key) : '';
    feedback.dataset.message = key;
    feedback.dataset.state = error ? 'error' : 'notice';
  }

  function render() {
    editor.disabled = pending;
    email.readOnly = pending;
    options.forEach(input => {input.disabled = pending;});
    clearContact.hidden = !contactFields.some(({option}) => option.checked);
    clearContact.disabled = pending;
    contactFields.forEach(({group, input, option}) => {
      const selected = option.checked;
      group.hidden = !selected;
      input.disabled = !selected || pending;
      input.readOnly = pending;
    });
    const available = Boolean(window.GoogleForms.endpoint(config().endpoint));
    button.disabled = pending || !available;
    button.textContent = text(pending ? 'ui.inquiry.submitting' : 'copy.footer.inquiry.action');
    counter.textContent = text('ui.inquiry.counter', {count: editor.value.length, limit: editor.maxLength});
    form.setAttribute('aria-busy', String(pending));
    if (!available && !messageKey) notice('unavailable');
    else if (messageKey) notice(messageKey, messageError);
  }

  function invalid(key, target) {
    target.setAttribute('aria-invalid', 'true');
    notice(key, true);
    target.focus();
  }

  form.addEventListener('input', event => {
    if (pending) return;
    event.target.removeAttribute('aria-invalid');
    if (event.target.type === 'radio') contactFields.forEach(({input}) => input.removeAttribute('aria-invalid'));
    notice('');
    render();
  });

  clearContact.addEventListener('click', () => {
    if (pending) return;
    contactFields.forEach(({option, input}) => {
      option.checked = false;
      input.removeAttribute('aria-invalid');
    });
    notice('');
    render();
    contactFields[0].option.focus();
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (pending) return;
    const url = window.GoogleForms.endpoint(config().endpoint);
    if (!url) return notice('unavailable');
    if (!window.isSecureContext || !window.crypto?.getRandomValues) return notice('secureContext', true);
    email.value = email.value.trim();
    if (!email.validity.valid) return invalid('invalidEmail', email);
    const selections = Object.fromEntries(groups.map(group => [group.dataset.inquiryGroup,
      [...group.querySelectorAll(':checked')].map(input => input.value)]));
    const contact = contactFields.find(({option}) => option.checked);
    if (contact) {
      contact.input.value = contact.input.value.trim();
      if (!contact.input.value || contact.input.value.length > contact.input.maxLength || /[\x00-\x1f\x7f]/.test(contact.input.value)) return invalid('invalidContact', contact.input);
    }
    const contactDetails = Object.fromEntries(contactFields
      .filter(({option}) => option.checked)
      .map(({group, input}) => [group.dataset.inquiryContact, input.value.trim()]));
    const message = editor.value;
    if (message.length > editor.maxLength) return invalid('tooLong', editor);
    pending = true;
    notice('sending');
    render();
    const fields = {source: 'inquiry', email: email.value, selections: JSON.stringify(selections), contactDetails: JSON.stringify(contactDetails), message, language: window.StoreI18n.language, website: form.elements.website.value};
    window.GoogleForms.post({url, type: 'atohome-inquiry', fields, timeoutMs: config().timeoutMs, title: text('ui.inquiry.frameTitle')})
      .then(code => {
        pending = false;
        if (code === 'sent') form.reset();
        const keys = {sent: 'success', invalid: 'invalid', rate_limited: 'rateLimited', daily_limit: 'dailyLimit', busy: 'busy', failed: 'failed', timeout: 'timeout'};
        notice(keys[code] || 'failed', code !== 'sent');
        render();
      })
      .catch(error => {
        pending = false;
        console.error('Inquiry transport failed:', error.name);
        notice('failed', true);
        render();
      });
  });

  window.addEventListener('site-language-change', render);
  if (!window.GoogleForms.endpoint(config().endpoint)) notice('unavailable');
  render();
})();
