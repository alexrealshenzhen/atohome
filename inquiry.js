'use strict';

(() => {
  const form = document.querySelector('[data-inquiry]');
  const email = form.elements.email;
  const editor = form.elements.message;
  const other = document.querySelector('#inquiry-other');
  const feedback = document.querySelector('#inquiry-feedback');
  const button = form.querySelector('[type=submit]');
  const counter = document.querySelector('#inquiry-counter');
  const radios = [...form.querySelectorAll('[name=topic]')];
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
    const isOther = form.elements.topic.value === 'other';
    other.hidden = !isOther;
    editor.disabled = !isOther || pending;
    editor.required = isOther;
    email.readOnly = pending;
    radios.forEach(radio => {radio.disabled = pending;});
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
    notice('');
    render();
  });
  radios.forEach(radio => radio.addEventListener('change', () => {
    radios.forEach(input => input.removeAttribute('aria-invalid'));
    render();
    if (radio.value === 'other' && radio.checked) editor.focus();
  }));

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (pending) return;
    const url = window.GoogleForms.endpoint(config().endpoint);
    if (!url) return notice('unavailable');
    if (!window.isSecureContext || !window.crypto?.getRandomValues) return notice('secureContext', true);
    email.value = email.value.trim();
    if (!email.validity.valid) return invalid('invalidEmail', email);
    const topic = form.elements.topic.value;
    if (!topic) return invalid('selectTopic', radios[0]);
    const message = topic === 'other' ? editor.value : '';
    if (topic === 'other' && !message.trim()) return invalid('messageRequired', editor);
    if (message.length > editor.maxLength) return invalid('tooLong', editor);
    pending = true;
    notice('sending');
    render();
    const fields = {source: 'inquiry', email: email.value, topic, message, language: window.StoreI18n.language, website: form.elements.website.value};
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
