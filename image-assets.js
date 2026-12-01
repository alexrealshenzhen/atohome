'use strict';

((root, factory) => {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./image-data.js'));
  else root.AtohomeImages = factory(root.ATOHOME_IMAGE_DATA);
})(typeof window === 'undefined' ? globalThis : window, data => {
  if (!data) throw new Error('Image metadata is missing. Run python scripts/prepare-images.py.');
  const escape = value => String(value).replace(/[&"<>]/g, char => ({'&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;'})[char]);
  const get = src => data[src.replace(/^(?:\.\/|\/)/, '')];

  function srcset(src) {
    const item = get(src);
    if (!item || item.variants.length < 2) return '';
    const prefix = src.startsWith('/') ? '/' : '';
    return item.variants.map(variant => `${prefix}${variant.src} ${variant.width}w`).join(', ');
  }

  function attributes(src, sizes = '100vw') {
    const item = get(src);
    if (!item) return '';
    const candidates = srcset(src);
    return `width="${item.width}" height="${item.height}"${candidates ? ` srcset="${escape(candidates)}" sizes="${escape(sizes)}"` : ''}`;
  }

  function apply(element, src, sizes = element.getAttribute('sizes') || '100vw') {
    const item = get(src);
    const candidates = srcset(src);
    if (element.tagName === 'LINK') {
      if (candidates) {
        element.setAttribute('imagesrcset', candidates);
        element.setAttribute('imagesizes', sizes);
      } else {
        element.removeAttribute('imagesrcset');
        element.removeAttribute('imagesizes');
      }
      element.setAttribute('href', src);
      return;
    }
    if (item) {
      element.setAttribute('width', String(item.width));
      element.setAttribute('height', String(item.height));
    }
    if (element.tagName === 'SOURCE') {
      element.setAttribute('sizes', sizes);
      element.setAttribute('srcset', candidates || src);
      return;
    }
    // Replace candidates before src so a switched image cannot retain the old set.
    if (candidates) {
      element.setAttribute('sizes', sizes);
      element.setAttribute('srcset', candidates);
    } else {
      element.removeAttribute('srcset');
      element.removeAttribute('sizes');
    }
    if (element.getAttribute('src') !== src) element.setAttribute('src', src);
  }

  return {get, srcset, attributes, apply};
});
