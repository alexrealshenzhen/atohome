'use strict';

((root, factory) => {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AtohomeCatalogView = factory();
})(typeof window === 'undefined' ? globalThis : window, () => {
  const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
  const home = language => language === 'es' ? '/es/' : '/';
  const href = (language, category = 'all') => home(language) + (category === 'all' ? 'products/' : 'collections/' + encodeURIComponent(category) + '/');
  const alternate = (pathname, language) => (language === 'es' ? '/es' : '') + pathname.replace(/^\/es(?=\/)/, '');
  const arrow = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>';
  const format = (value, config) => value.replaceAll('{brand}', config.brand.name).replaceAll('{contactEmail}', config.newsletter.contactEmail);

  function footer(config, local, language, pathname) {
    const copy = local.copy.catalog;
    return `<footer class="inner-footer"><div class="glass-panel"><div class="inner-width"><div class="inner-footer-grid">
      <a class="inner-footer-brand" href="${home(language)}" aria-label="${escape(config.brand.name)}"><img src="${escape(config.media.atohomeLogo)}" alt="${escape(config.brand.name)}" width="128" height="35"></a>
      <nav class="inner-footer-products" aria-label="${escape(copy.products)}">${config.categoryIds.map(id => `<a href="${href(language, id)}">${escape(local.categories[id])}</a>`).join('')}</nav>
      <div class="inner-footer-contact"><a class="inner-footer-email" href="mailto:${escape(config.newsletter.contactEmail)}">${escape(config.newsletter.contactEmail)}</a><a href="${home(language)}#inquiry">${escape(copy.inquiry)} ↗</a></div>
    </div><div class="inner-footer-bottom"><span>${escape(format(local.copy.footer.legal.note, config))}</span><nav aria-label="${escape(copy.legal)}"><a href="#privacy" data-info="privacy">${escape(local.ui.shared.privacy)}</a><a href="#terms" data-info="terms">${escape(local.ui.shared.terms)}</a><span class="inner-footer-language"><a href="${alternate(pathname, 'en')}" ${language === 'en' ? 'aria-current="page"' : ''}>English</a> / <a href="${alternate(pathname, 'es')}" ${language === 'es' ? 'aria-current="page"' : ''}>Español</a></span></nav></div></div></div></footer>`;
  }

  function header(config, local, language, pathname) {
    const copy = local.copy.catalog;
    return `<div class="catalog-announcement">${escape(copy.announcement)}</div><header class="catalog-header inner-width"><a class="catalog-logo" href="${home(language)}"><img src="${escape(config.media.atohomeLogo)}" alt="${escape(config.brand.name)}" width="148" height="40"></a><nav aria-label="${escape(copy.navigation)}"><a href="${href(language)}">${escape(copy.products)}</a><a href="${home(language)}#factory-gallery">${escape(copy.factory)}</a><a href="${home(language)}#partner-faq">${escape(copy.partnership)}</a></nav><a class="catalog-language" href="${alternate(pathname, language === 'en' ? 'es' : 'en')}">${language === 'en' ? 'Español' : 'English'} ↗</a></header>`;
  }

  function collection(config, local, language, category, images) {
    const copy = local.copy.catalog;
    const products = config.products.filter(product => category === 'all' || product.category === category);
    const title = category === 'air' ? copy.airTitle : local.categories[category];
    const description = copy.categoryDescriptions?.[category] || copy.description;
    return `<main id="main" class="catalog-main inner-width"><nav class="catalog-breadcrumb" aria-label="${escape(local.copy.productPage.breadcrumb)}"><a href="${home(language)}">${escape(copy.home)}</a><span>/</span><a href="${href(language)}">${escape(copy.products)}</a>${category !== 'all' ? `<span>/</span><span aria-current="page">${escape(local.categories[category])}</span>` : ''}</nav>
      <div class="catalog-heading"><div><p class="catalog-eyebrow">${escape(copy.eyebrow)}</p><h1>${escape(title)}</h1><p>${escape(description)}</p></div><p class="catalog-heading-note"><strong>OEM &amp; ODM</strong>${escape(copy.project)}</p></div>
      <nav class="catalog-categories" aria-label="${escape(copy.browse)}">${['all', ...config.categoryIds].map(id => `<a href="${href(language, id)}" ${id === category ? 'aria-current="page"' : ''}>${escape(local.categories[id])}<span>${config.products.filter(product => id === 'all' || product.category === id).length}</span></a>`).join('')}</nav>
      <div class="catalog-toolbar"><p role="status" aria-live="polite"><strong id="catalog-count">${products.length}</strong> ${escape(copy.products.toLowerCase())}</p><label class="catalog-search" hidden><span class="catalog-sr-only">${escape(copy.search)}</span><input id="catalog-search" type="search" placeholder="${escape(copy.search)}" autocomplete="off"></label></div>
      <div class="catalog-products">${products.map(product => {
        const text = local.productText[product.id];
        const image = config.media[product.image];
        return `<a class="catalog-product" data-catalog-search="${escape(product.id + ' ' + text.name + ' ' + text.summary)}" data-catalog-from="${escape(category)}" href="${home(language)}products/${encodeURIComponent(product.id)}/"><div class="catalog-product-image"><img src="${escape(image)}" alt="${escape(text.name)}" ${images.attributes(image, '(max-width: 600px) 45vw, 320px')} loading="lazy"></div><div class="catalog-product-copy"><h2>${escape(text.name)}</h2><p>${escape(text.summary)}</p><span class="catalog-detail">${escape(copy.view)}${arrow}</span></div></a>`;
      }).join('')}</div><p class="catalog-empty" hidden>${escape(copy.empty)}</p></main>`;
  }

  function error(local, language) {
    const copy = local.copy.catalog;
    return `<main id="main" class="catalog-error inner-width"><div class="catalog-error-content"><div class="catalog-error-number" aria-hidden="true">404</div><p class="catalog-eyebrow">${escape(copy.errorKicker)}</p><h1>${escape(copy.errorTitle)}</h1><p class="catalog-error-description">${escape(copy.errorText)}</p><p class="catalog-error-secondary">${escape(copy.errorSecondary)}</p><div class="catalog-error-actions"><a class="catalog-button catalog-primary" href="${home(language)}">${escape(copy.backHome)}</a><a class="catalog-button" href="${href(language)}">${escape(copy.explore)}${arrow}</a></div><nav class="catalog-error-languages"><a href="/">English home</a><a href="/es/">Inicio en español</a></nav></div><div class="catalog-error-help"><span>${escape(copy.needHelp)}</span><a href="${home(language)}#inquiry">${escape(copy.contact)}</a></div></main>`;
  }

  function page(config, local, language, pathname, content, isError = false) {
    return `<!doctype html><html lang="${language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#eaf1f3"><title>${escape(local.copy.catalog.products)} | ${escape(config.brand.name)}</title><meta name="description" content="${escape(local.copy.catalog.description)}">${isError ? '<meta name="robots" content="noindex">' : ''}<link rel="icon" href="${escape(config.media.favicon)}"><link rel="preload" href="/assets/gilroy-regular.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/catalog.css"><link rel="stylesheet" href="/glass.css"><script src="/catalog-page.js" defer></script></head><body class="catalog-page${isError ? ' catalog-error-page' : ''}"><a class="catalog-sr-only catalog-skip" href="#main">${escape(local.copy.catalog.skip)}</a>${header(config, local, language, pathname)}${content}${footer(config, local, language, pathname)}<dialog class="catalog-policy"><button type="button" data-policy-close aria-label="${escape(local.copy.catalog.close)}">×</button><h2></h2><p></p></dialog>${['privacy', 'terms'].map(key => `<template id="catalog-policy-${key}"><h2>${escape(format(local.info[key].title, config))}</h2><p>${escape(format(local.info[key].copy, config))}</p></template>`).join('')}</body></html>`;
  }
  return {href, alternate, footer, collection, error, page};
});
