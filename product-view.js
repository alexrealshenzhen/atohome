'use strict';

((root, factory) => {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AtohomeProductView = factory();
})(typeof window === 'undefined' ? globalThis : window, () => {
  function href(language, id) {
    return (language === 'es' ? '/es' : '') + '/products/' + encodeURIComponent(id) + '/';
  }

  function create(store) {
    const esc = store.escape;
    const icon = store.icon;
    const copy = key => store.text('copy.productPage.' + key);
    const config = store.config;
    const model = product => product.name.match(/^(?:JH\d+|HD-\d+|CP\d+)(?: Pro)?/)?.[0] || product.name;
    const route = id => href(store.language(), id);
    function favorite(product, extra = '') {
      const saved = store.state.favorites.includes(product.id);
      return `<button type="button" class="pd-favorite ${extra}" data-favorite="${esc(product.id)}" aria-pressed="${saved}" aria-label="${esc(store.text(saved ? 'ui.product.favoriteRemove' : 'ui.product.favoriteAdd', {name: product.name}))}">${icon('heart')}</button>`;
    }

    function image(product, sizes, loading = '') {
      const src = store.image(product.image);
      return `<img src="${esc(src)}" alt="${esc(product.name)}" ${store.images.attributes(src, sizes)} ${loading}>`;
    }

    function metrics(product) {
      // Match against the English source indices so translated labels never change which facts are shown.
      const reference = store.reference.productText[product.id].specifications;
      let indices = reference.some(row => row.label === 'Applicable area')
        ? [/^CADR$/, /^Applicable area$/, /^Net(?: \/ gross)? weight$/].map(label => reference.findIndex(row => label.test(row.label)))
        : reference.flatMap((row, index) => /CADR|Maximum noise|Noise level|Airflow|Power$|Net weight|Filter size|100S filter size|200S filter size/.test(row.label) ? [index] : []);
      if (indices.includes(-1)) throw new Error('Missing overview specifications for product: ' + product.id);
      if (indices.length < 3) indices = reference.map((_, index) => index);
      return `<div class="pd-metrics">${indices.slice(0, 3).map(index => {
        const row = product.specifications[index];
        const combinedWeight = reference[index].label === 'Net / gross weight';
        const value = combinedWeight ? row.value.split('/')[0].trim() : row.value;
        const label = combinedWeight ? copy('netWeight') : row.label;
        return `<div><strong class="${value.length > 15 ? 'is-long' : ''}">${esc(value)}</strong><span>${esc(label)}</span></div>`;
      }).join('')}</div>`;
    }

    function detailImages(product) {
      if (!product.detailImages?.length) return '';
      return `<section class="pd-section pd-art" id="product-details" aria-labelledby="pd-art-title"><div class="pd-wrap"><div class="pd-heading"><div><p class="pd-kicker">${esc(copy('detailKicker'))}</p><h2 id="pd-art-title">${esc(copy('detailImages'))}</h2></div></div><div class="pd-art-stack">${product.detailImages.map((key, index) => {
        const src = store.image(key);
        const alt = product.detailImageAlts[index];
        return `<img src="${esc(src)}" alt="${esc(alt)}" ${store.images.attributes(src, '(max-width: 600px) calc(100vw - 40px), 1080px')} loading="lazy">`;
      }).join('')}</div></div></section>`;
    }

    function navigation(product) {
      const parts = [['product-overview', 'overview']];
      if (product.detailImages?.length) parts.push(['product-details', 'detailImages']);
      if (product.specifications.length) parts.push(['product-specifications', 'specs']);
      parts.push(['product-related', 'detailRelated']);
      return `<nav class="pd-nav" aria-label="${esc(product.name)}"><div class="pd-wrap"><span class="pd-nav-model">${esc(model(product))}</span><div class="pd-nav-links">${parts.map(([id, key], index) => `<a href="#${id}" data-pd-section="${id}" ${index ? '' : 'class="is-current" aria-current="location"'}>${esc(copy(key))}</a>`).join('')}</div><span class="pd-nav-model">${esc(config().brand.name)}</span></div></nav>`;
    }

    function specifications(product) {
      if (!product.specifications.length) return '';
      return `<section class="pd-section pd-specs" id="product-specifications" aria-labelledby="pd-specs-title"><div class="pd-wrap pd-spec-layout"><h2 class="pd-kicker" id="pd-specs-title">${esc(copy('specs'))}</h2><table><caption class="sr-only">${esc(product.name)} — ${esc(copy('specs'))}</caption><tbody>${product.specifications.map(row => `<tr><th scope="row">${esc(row.label)}</th><td>${esc(row.value)}</td></tr>`).join('')}</tbody></table></div></section>`;
    }

    function card(product) {
      const href = esc(route(product.id));
      return `<article class="pd-card">${favorite(product)}<a class="pd-card-image" href="${href}" aria-label="${esc(store.text('ui.product.view', {name: product.name}))}">${image(product, '(max-width: 600px) 45vw, 400px', 'loading="lazy"')}<span class="pd-badge">${esc(product.badge)}</span><span class="pd-round-arrow">${icon('arrow')}</span></a><div class="pd-card-copy"><a class="pd-card-model" href="${href}">${esc(model(product))}</a><p>${esc(product.summary)}</p><a class="pd-text-link" href="${href}">${esc(copy('view'))}${icon('arrow')}</a></div></article>`;
    }

    function related(product) {
      const products = store.products().filter(item => item.category === product.category && item.id !== product.id).slice(0, 3);
      return `<section class="pd-section" id="product-related"><div class="pd-wrap">${products.length ? `<div class="pd-heading"><div><p class="pd-kicker">${esc(copy('related'))}</p><h2>${esc(copy('relatedIntro'))}</h2></div><button class="pd-text-link" data-pd-collection="${esc(product.category)}">${esc(copy('collection'))}${icon('arrow')}</button></div><div class="pd-related-grid">${products.map(card).join('')}</div>` : ''}<div class="pd-inquiry-band"><div><h3>${esc(copy('ask'))}</h3><p>${esc(copy('askBody'))}</p></div><button class="pd-button pd-primary" data-pd-quote>${esc(copy('quote'))}${icon('arrow')}</button></div></div></section>`;
    }


    function render(product) {
      const name = model(product);
      const category = esc(store.text('categories.' + product.category));
      return `<div class="pd-wrap pd-breadcrumb"><nav aria-label="${esc(copy('breadcrumb'))}"><a href="${store.home()}" data-pd-home>${esc(copy('home'))}</a><span>/</span><button data-pd-collection="${esc(product.category)}">${category}</button><span>/</span><span aria-current="page">${esc(name)}</span></nav><button class="pd-text-link pd-back" data-pd-back aria-label="${esc(copy('back'))}">${icon('back')}${esc(copy('back'))}</button></div>
        <main id="product-main"><section class="pd-wrap pd-hero" id="product-overview"><div class="pd-stage"><span class="pd-stage-label">${esc(copy('image'))} / 01</span>${image(product, '(max-width: 600px) calc(100vw - 70px), 490px', 'fetchpriority="high"')}<div class="pd-stage-bottom"><span>${esc(name)} · ${esc(config().brand.name)}</span><button class="pd-zoom" data-pd-zoom aria-label="${esc(copy('enlarge'))}">${icon('zoom')}</button></div></div><div class="pd-hero-copy"><div class="pd-category">${category}</div><h1 tabindex="-1">${esc(name)}</h1>${metrics(product)}<div class="pd-product-note">${icon('check')}<span>${esc(product.summary)}</span></div><div class="pd-actions"><a href="${store.home()}?product=${esc(product.id)}#inquiry" class="pd-button pd-primary" data-pd-quote>${esc(copy('quote'))}${icon('arrow')}</a>${product.specifications.length ? `<a href="#product-specifications" class="pd-button pd-secondary" data-pd-section="product-specifications">${esc(copy('specs'))}${icon('chevron')}</a>` : ''}${favorite(product, 'pd-favorite-detail')}</div><p class="pd-small-note">${esc(copy('priceNote'))}</p></div></section>${navigation(product)}${detailImages(product)}${specifications(product)}${related(product)}</main>
        <footer class="pd-footer"><div class="pd-wrap"><a href="${store.home()}" data-pd-home aria-label="${esc(store.text('ui.shared.homeLabel'))}"><img src="${esc(store.image('atohomeLogoLight'))}" alt="" width="256" height="69"></a><p>© ${new Date().getFullYear()} ${esc(config().brand.name)}. ${esc(copy('detailNote'))}.</p><button class="pd-text-link" data-pd-collection="all">${esc(copy('products'))}${icon('arrow')}</button></div></footer>
        <div class="pd-mobile-cta"><div><strong>${esc(name)}</strong><span>${esc(copy('contactDetail'))}</span></div>${favorite(product, 'pd-favorite-mobile')}<button class="pd-button pd-primary" data-pd-quote>${esc(copy('quoteShort'))}${icon('arrow')}</button></div>`;
    }
    return {render, image};
  }
  return {create, href};
});
