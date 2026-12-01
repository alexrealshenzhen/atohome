'use strict';

// The page owns presentation and navigation; catalog, saved items and forms keep their existing owners.
window.AtohomeProductPage = {
  create(store) {
    const root = document.querySelector('#product-page');
    const shop = document.querySelector('#shop-dialog');
    const zoom = document.querySelector('#product-image-dialog');
    const main = document.querySelector('#main');
    const esc = store.escape;
    const icon = store.icon;
    const copy = key => store.text('copy.productPage.' + key);
    const config = () => window.StoreI18n.configuration();
    const model = product => product.name.match(/^(?:JH\d+|HD-\d+|CP\d+)(?: Pro)?/)?.[0] || product.name;
    let currentId = '';
    let returnTo = null;
    let lastRoute = '';

    function route(id) {
      const params = new URLSearchParams({from: returnTo?.category || store.state.category});
      const query = returnTo?.query || '';
      if (query) params.set('q', query);
      return '#product/' + id + '?' + params;
    }

    function favorite(product, extra = '') {
      const saved = store.state.favorites.includes(product.id);
      return `<button type="button" class="pd-favorite ${extra}" data-favorite="${esc(product.id)}" aria-pressed="${saved}" aria-label="${esc(store.text(saved ? 'ui.product.favoriteRemove' : 'ui.product.favoriteAdd', {name: product.name}))}">${icon('heart')}</button>`;
    }

    function image(product, sizes, loading = '') {
      const src = store.image(product.image);
      return `<img src="${esc(src)}" alt="${esc(product.name)}" ${window.AtohomeImages.attributes(src, sizes)} ${loading}>`;
    }

    function metrics(product) {
      // Match against the English source indices so translated labels never change which facts are shown.
      const reference = window.SITE_LOCALES.en.productText[product.id].specifications;
      let indices = reference.flatMap((row, index) => /CADR|Applicable area|Maximum noise|Noise level|Airflow|Power$|Net weight|Filter size|100S filter size|200S filter size/.test(row.label) ? [index] : []);
      if (indices.length < 3) indices = reference.map((_, index) => index);
      return `<div class="pd-metrics">${indices.slice(0, 3).map(index => {
        const row = product.specifications[index];
        return `<div><strong class="${row.value.length > 15 ? 'is-long' : ''}">${esc(row.value)}</strong><span>${esc(row.label)}</span></div>`;
      }).join('')}</div>`;
    }

    function detailImages(product) {
      if (!product.detailImages?.length) return '';
      return `<section class="pd-section pd-art" id="product-details" aria-labelledby="pd-art-title"><div class="pd-wrap"><div class="pd-heading"><div><p class="pd-kicker">${esc(copy('detailKicker'))}</p><h2 id="pd-art-title">${esc(copy('detailImages'))}</h2></div></div><div class="pd-art-stack">${product.detailImages.map((key, index) => {
        const src = store.image(key);
        const alt = product.detailImageAlts[index];
        return `<img src="${esc(src)}" alt="${esc(alt)}" ${window.AtohomeImages.attributes(src, '(max-width: 600px) calc(100vw - 40px), 1080px')} loading="lazy">`;
      }).join('')}</div></div></section>`;
    }

    function navigation(product) {
      const parts = [['product-overview', 'overview']];
      if (product.detailImages?.length) parts.push(['product-details', 'detailImages']);
      if (product.specifications.length) parts.push(['product-specifications', 'specs']);
      parts.push(['product-related', 'detailRelated']);
      return `<nav class="pd-nav" aria-label="${esc(product.name)}"><div class="pd-wrap"><span class="pd-nav-model">${esc(model(product))}</span><div class="pd-nav-links">${parts.map(([id, key], index) => `<a href="#${id}" data-pd-section="${id}" ${index ? '' : 'class="is-current" aria-current="location"'}>${esc(copy(key))}</a>`).join('')}</div><span class="pd-nav-model">${esc(config().brand.name)}</span></div></nav>`;
    }

    function features(product) {
      if (!product.features.length) return '';
      return `<section class="pd-section" id="product-features"><div class="pd-wrap"><div class="pd-heading"><div><p class="pd-kicker">${esc(copy('features'))}</p><h2>${esc(copy('benefits'))}</h2></div><p>${esc(copy('featureDescription'))}</p></div><div class="pd-feature-layout"><div class="pd-feature-intro">${icon(product.category === 'hair-dryer' ? 'wind' : 'filter')}<div><h3>${esc(copy('featureIntro'))}</h3><p>${esc(product.summary)}</p></div></div><ol class="pd-feature-list">${product.features.map((feature, index) => `<li><span>${String(index + 1).padStart(2, '0')}</span><p>${esc(feature)}</p></li>`).join('')}</ol></div></div></section>`;
    }

    function specifications(product) {
      if (!product.specifications.length) return '';
      return `<section class="pd-section pd-specs" id="product-specifications"><div class="pd-wrap pd-spec-layout"><div class="pd-spec-aside"><div><p class="pd-kicker">${esc(copy('specs'))}</p><h2>${esc(copy('specIntro'))}</h2></div><p>${esc(copy('specDescription'))}</p></div><table><caption class="sr-only">${esc(product.name)} — ${esc(copy('specs'))}</caption><tbody>${product.specifications.map(row => `<tr><th scope="row">${esc(row.label)}</th><td>${esc(row.value)}</td></tr>`).join('')}</tbody></table></div></section>`;
    }

    function card(product) {
      const href = esc(route(product.id));
      return `<article class="pd-card">${favorite(product)}<a class="pd-card-image" href="${href}" aria-label="${esc(store.text('ui.product.view', {name: product.name}))}">${image(product, '(max-width: 600px) 45vw, 400px', 'loading="lazy"')}<span class="pd-badge">${esc(product.badge)}</span><span class="pd-round-arrow">${icon('arrow')}</span></a><div class="pd-card-copy"><a class="pd-card-model" href="${href}">${esc(model(product))}</a><p>${esc(product.summary)}</p><a class="pd-text-link" href="${href}">${esc(copy('view'))}${icon('arrow')}</a></div></article>`;
    }

    function related(product) {
      const products = store.products().filter(item => item.category === product.category && item.id !== product.id).slice(0, 3);
      return `<section class="pd-section" id="product-related"><div class="pd-wrap">${products.length ? `<div class="pd-heading"><div><p class="pd-kicker">${esc(copy('related'))}</p><h2>${esc(copy('relatedIntro'))}</h2></div><button class="pd-text-link" data-pd-collection="${esc(product.category)}">${esc(copy('collection'))}${icon('arrow')}</button></div><div class="pd-related-grid">${products.map(card).join('')}</div>` : ''}<div class="pd-inquiry-band"><div><h3>${esc(copy('ask'))}</h3><p>${esc(copy('askBody'))}</p></div><button class="pd-button pd-primary" data-pd-quote>${esc(copy('quote'))}${icon('arrow')}</button></div></div></section>`;
    }

    function render() {
      if (!currentId) return;
      const product = store.products().find(item => item.id === currentId);
      document.body.classList.add('is-product-page');
      root.hidden = false;
      main.inert = true;
      document.querySelector('.skip-link').href = '#product-main';
      document.querySelector('.pd-header-contact').textContent = copy('contact');
      document.querySelector('.pd-announcement').textContent = config().brand.name + ' · ' + copy('detailNote');
      if (!product) {
        root.innerHTML = `<main id="product-main" class="pd-wrap pd-not-found"><h1 tabindex="-1">${esc(copy('notFound'))}</h1><button class="pd-button pd-primary" data-pd-back>${esc(copy('back'))}</button></main>`;
        document.title = copy('notFound') + ' | ' + config().brand.name;
        return;
      }
      const name = model(product);
      const type = name === product.name ? '' : product.name.slice(name.length).replace(/^[\s—–-]+/, '');
      const category = esc(store.text('categories.' + product.category));
      document.title = product.name + ' | ' + config().brand.name;
      document.querySelector('meta[name="description"]').content = product.description;
      root.innerHTML = `<div class="pd-wrap pd-breadcrumb"><nav aria-label="${esc(copy('breadcrumb'))}"><a href="#" data-pd-home>${esc(copy('home'))}</a><span>/</span><button data-pd-collection="${esc(product.category)}">${category}</button><span>/</span><span aria-current="page">${esc(name)}</span></nav><button class="pd-text-link pd-back" data-pd-back aria-label="${esc(copy('back'))}">${icon('back')}${esc(copy('back'))}</button></div>
        <main id="product-main"><section class="pd-wrap pd-hero" id="product-overview"><div class="pd-stage"><span class="pd-stage-label">${esc(copy('image'))} / 01</span>${image(product, '(max-width: 600px) calc(100vw - 70px), 490px', 'fetchpriority="high"')}<div class="pd-stage-bottom"><span>${esc(name)} · ${esc(config().brand.name)}</span><button class="pd-zoom" data-pd-zoom aria-label="${esc(copy('enlarge'))}">${icon('zoom')}</button></div></div><div class="pd-hero-copy"><div class="pd-category">${category}</div><h1 tabindex="-1">${esc(name)}</h1>${type ? `<p class="pd-type">${esc(type)}</p>` : ''}<p class="pd-summary">${esc(product.description)}</p>${metrics(product)}<div class="pd-product-note">${icon('check')}<span>${esc(product.summary)}</span></div><div class="pd-actions"><button class="pd-button pd-primary" data-pd-quote>${esc(copy('quote'))}${icon('arrow')}</button>${product.specifications.length ? `<a href="#product-specifications" class="pd-button pd-secondary" data-pd-section="product-specifications">${esc(copy('specs'))}${icon('chevron')}</a>` : ''}${favorite(product, 'pd-favorite-detail')}</div><p class="pd-small-note">${esc(copy('priceNote'))}</p></div></section>${navigation(product)}${detailImages(product)}${features(product)}${specifications(product)}${related(product)}</main>
        <footer class="pd-footer"><div class="pd-wrap"><a href="#" data-pd-home aria-label="${esc(store.text('ui.shared.homeLabel'))}"><img src="${esc(store.image('atohomeLogoLight'))}" alt="" width="256" height="69"></a><p>© ${new Date().getFullYear()} ${esc(config().brand.name)}. ${esc(copy('detailNote'))}.</p><button class="pd-text-link" data-pd-collection="all">${esc(copy('products'))}${icon('arrow')}</button></div></footer>
        <div class="pd-mobile-cta"><div><strong>${esc(name)}</strong><span>${esc(copy('contactDetail'))}</span></div>${favorite(product, 'pd-favorite-mobile')}<button class="pd-button pd-primary" data-pd-quote>${esc(copy('quoteShort'))}${icon('arrow')}</button></div>`;
      document.querySelectorAll('.desktop-nav > [data-shop]').forEach(button => button.classList.toggle('pd-active', button.dataset.shop === product.category));
      syncSections();
    }

    function leave() {
      root.hidden = true;
      root.replaceChildren();
      document.body.classList.remove('is-product-page');
      main.inert = false;
      document.querySelector('.skip-link').href = '#main';
      currentId = '';
      document.title = store.text('meta.title');
      document.querySelector('meta[name="description"]').content = store.text('meta.description');
    }

    function restoreCollection() {
      const saved = returnTo;
      if (!saved) return;
      store.openShop(saved.category);
      store.state.query = saved.query;
      document.querySelector('#product-search').value = saved.query;
      store.renderShop();
      requestAnimationFrame(() => {
        shop.scrollTop = saved.scroll;
        const target = shop.querySelector(`[data-product="${saved.focusId}"]`);
        target?.focus({preventScroll: true});
      });
    }

    function readRoute() {
      const hash = location.hash;
      if (hash === lastRoute) return;
      lastRoute = hash;
      const match = hash.match(/^#product\/([^?]+)(?:\?(.*))?$/);
      if (!match) {
        if (currentId) {
          leave();
          if (returnTo && hash === returnTo.hash) restoreCollection();
          else requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView());
        }
        return;
      }
      const params = new URLSearchParams(match[2]);
      if (!returnTo) {
        const category = params.get('from');
        returnTo = {category: ['all', 'favorites', ...config().categoryIds].includes(category) ? category : 'all', query: params.get('q') || '', scroll: 0, focusId: match[1], hash: '#products'};
      }
      document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
      store.closeMenus();
      currentId = match[1];
      render();
      window.scrollTo({top: 0, behavior: 'instant'});
      root.querySelector('h1')?.focus({preventScroll: true});
      if (returnTo?.fromShop && hash === returnTo.hash) restoreCollection();
    }

    function open(id) {
      if (shop.open || !currentId) {
        returnTo = {category: store.state.category, query: store.state.query, scroll: shop.scrollTop, focusId: id, hash: location.hash, fromShop: shop.open};
      }
      const next = route(id);
      if (document.body.classList.contains('journal-page')) {
        location.assign('/?lang=' + window.StoreI18n.language + next);
        return;
      }
      if (location.hash === next) {
        document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
        render();
        window.scrollTo({top: 0, behavior: 'instant'});
        root.querySelector('h1')?.focus({preventScroll: true});
        return;
      }
      location.hash = next;
    }

    function quote() {
      const product = store.products().find(item => item.id === currentId);
      if (!product) return;
      const editor = document.querySelector('#inquiry-message');
      if (!editor.disabled && !editor.value.includes(product.name)) {
        const next = [product.name, editor.value].filter(Boolean).join('\n');
        if (next.length <= editor.maxLength) editor.value = next;
      }
      const values = {'air': 'indoor_air_purifier', 'pet-air': 'pet_air_purifier', 'car-air': 'car_air_purifier', 'hair-dryer': 'hair_dryer', filters: 'filters_accessories'};
      const option = document.querySelector(`[name="product"][value="${values[product.category]}"]`);
      if (option && !option.disabled) option.checked = true;
      editor.dispatchEvent(new Event('input', {bubbles: true}));
      location.hash = 'inquiry';
      readRoute();
      requestAnimationFrame(() => {
        document.querySelector('#inquiry').scrollIntoView({behavior: 'instant', block: 'start'});
        document.querySelector('#inquiry-email').focus({preventScroll: true});
      });
    }

    function syncSections() {
      const nav = root.querySelector('.pd-nav');
      if (!nav) return;
      const links = [...nav.querySelectorAll('[data-pd-section]')];
      const threshold = document.querySelector('#site-header').getBoundingClientRect().height + nav.offsetHeight + 40;
      let current = links[0];
      for (const link of links) if (document.getElementById(link.dataset.pdSection).getBoundingClientRect().top <= threshold) current = link;
      for (const link of links) {
        link.classList.toggle('is-current', link === current);
        if (link === current) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      }
    }

    document.addEventListener('click', event => {
      const target = event.target.closest('a,button');
      if (!target) return;
      if (currentId && target.matches('.skip-link')) {
        event.preventDefault(); root.querySelector('h1')?.focus();
      } else if (target.hasAttribute('data-pd-home') || currentId && target.matches('#site-header .logo')) {
        event.preventDefault(); returnTo = null; location.hash = ''; readRoute(); window.scrollTo(0, 0);
      } else if (target.hasAttribute('data-pd-back')) {
        if (location.hash === returnTo?.hash) restoreCollection();
        else { location.hash = returnTo?.hash ?? '#products'; readRoute(); }
      } else if (target.hasAttribute('data-pd-collection')) {
        if (returnTo?.category !== target.dataset.pdCollection) returnTo = {category: target.dataset.pdCollection, query: '', scroll: 0, focusId: '', hash: '#products'};
        restoreCollection();
      } else if (target.hasAttribute('data-pd-quote')) quote();
      else if (target.dataset.pdSection) {
        event.preventDefault();
        document.getElementById(target.dataset.pdSection)?.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
      } else if (target.hasAttribute('data-pd-zoom')) {
        const product = store.products().find(item => item.id === currentId);
        zoom.querySelector('.pd-zoom-content').innerHTML = image(product, '(max-width: 600px) 90vw, 1000px');
        zoom.setAttribute('aria-label', copy('enlarge') + ' — ' + product.name);
        zoom.showModal();
      }
    });
    window.addEventListener('hashchange', readRoute);
    window.addEventListener('scroll', syncSections, {passive: true});
    window.addEventListener('resize', syncSections);
    window.addEventListener('site-language-change', render);
    readRoute();
    return {open};
  },
};
