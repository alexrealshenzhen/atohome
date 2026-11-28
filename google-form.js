'use strict';

(() => {
  const statuses = {
    'atohome-newsletter': ['subscribed', 'invalid', 'rate_limited', 'daily_limit', 'busy', 'failed'],
    'atohome-inquiry': ['sent', 'invalid', 'rate_limited', 'daily_limit', 'busy', 'failed'],
  };

  function endpoint(value) {
    if (typeof value !== 'string' || !value) return null;
    try {
      const url = new URL(value);
      return url.origin === 'https://script.google.com' && /^\/macros\/s\/[a-zA-Z0-9_-]+\/exec$/.test(url.pathname) && !url.search && !url.hash ? url.href : null;
    } catch {return null;}
  }

  function trustedOrigin(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.port && (url.hostname === 'script.googleusercontent.com' || /^[a-z0-9-]+-script\.googleusercontent\.com$/.test(url.hostname));
    } catch {return false;}
  }

  function post({url, type, fields, timeoutMs, title}) {
    const destination = endpoint(url);
    if (!destination || !statuses[type] || !Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error('Invalid Google form configuration');
    const id = [...crypto.getRandomValues(new Uint8Array(16))].map(value => value.toString(16).padStart(2, '0')).join('');
    return new Promise(resolve => {
      const frame = document.createElement('iframe');
      frame.name = 'google-form-' + id;
      frame.title = title;
      frame.hidden = true;
      const transport = document.createElement('form');
      transport.method = 'POST';
      transport.acceptCharset = 'UTF-8';
      transport.action = destination;
      transport.target = frame.name;
      transport.hidden = true;
      for (const [name, value] of Object.entries({...fields, origin: location.origin, requestId: id})) {
        const input = document.createElement('input');
        input.type = 'hidden'; input.name = name; input.value = value;
        transport.append(input);
      }
      let finished = false;
      function finish(code) {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        window.removeEventListener('message', receive);
        frame.remove(); transport.remove();
        resolve(code);
      }
      function receive(event) {
        if (event.data?.type !== type || event.data.requestId !== id || !trustedOrigin(event.origin)) return;
        if (statuses[type].includes(event.data.code)) finish(event.data.code);
      }
      const timer = setTimeout(() => finish('timeout'), timeoutMs);
      window.addEventListener('message', receive);
      document.body.append(frame, transport);
      try {HTMLFormElement.prototype.submit.call(transport);}
      catch {finish('failed');}
    });
  }

  window.GoogleForms = {endpoint, post};
})();
