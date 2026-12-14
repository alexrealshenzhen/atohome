'use strict';

((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PublicationContent = api;
})(typeof window === 'object' ? window : globalThis, () => {
  const json = value => JSON.stringify(value, null, 2);
  function files({config, locales}) {
    return [
      ['site.config.js', "'use strict';\n\nwindow.SITE_CONFIG = " + json(config) + ';\n\nwindow.SITE_CONFIG.inquiry.endpoint = window.SITE_CONFIG.newsletter.endpoint;\n'],
      ['locales/en.js', "'use strict';\n\nwindow.SITE_LOCALES = { en: " + json(locales.en) + ' };\n'],
      ['locales/es.js', "'use strict';\n\nwindow.SITE_LOCALES.es = " + json(locales.es) + ';\n'],
    ];
  }
  function imageIndex(metadata) {
    return "'use strict';\n((root, data) => {\n  if (typeof module === 'object' && module.exports) module.exports = data;\n  else root.ATOHOME_IMAGE_DATA = data;\n})(typeof window === 'undefined' ? globalThis : window, " + json(metadata) + ');\n';
  }
  return {files, imageIndex, maxAssetBytes: 25 * 1024 * 1024};
});
