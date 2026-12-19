'use strict';

// The page owns presentation and navigation; catalog, saved items and forms keep their existing owners.
window.AtohomeProductPage = {
  create(store) {
    const root = document.querySelector('#product-page');
    const shop = document.querySelector('#shop-dialog');
    const zoom = document.querySelector('#product-image-dialog');
    const main = document.querySelector('#main');
    const esc = store.escape;
    const copy = key => store.text('copy.productPage.' + key);
    const config = () => window.StoreI18n.configuration();
    const view = window.AtohomeProductView.create({...store, config, locale: () => window.SITE_LOCALES[window.StoreI18n.language], language: () => window.StoreI18n.language, home: () => window.StoreI18n.language === 'es' ? '/es/' : '/', reference: window.SITE_LOCALES.en, images: window.AtohomeImages});
    const pageId = root.dataset?.productId || '';
    let currentId = '';
    let returnTo = null;
    let lastRoute = '';

    function route(id) {
      const params = new URLSearchParams({from: returnTo?.category || store.state.category});
      const query = returnTo?.query || '';
      if (query) params.set('q', query);
      return '#product/' + id + '?' + params;
    }

    function render() {
      if (!currentId) return;
      const product = store.products().find(item => item.id === currentId);
      document.body.classList.add('is-product-page');
      root.hidden = false;
      if (main) main.inert = true;
      document.querySelector('.skip-link').href = '#product-main';
      document.querySelector('.pd-header-contact').textContent = copy('contact');
      document.querySelector('.pd-announcement').textContent = config().brand.name + ' · ' + copy('detailNote');
      if (!product) {
        root.innerHTML = `<main id="product-main" class="pd-wrap pd-not-found"><h1 tabindex="-1">${esc(copy('notFound'))}</h1><button class="pd-button pd-primary" data-pd-back>${esc(copy('back'))}</button></main>`;
        document.title = copy('notFound') + ' | ' + config().brand.name;
        return;
      }
      document.title = product.name + ' | ' + config().brand.name;
      document.querySelector('meta[name="description"]').content = product.description;
      document.querySelector('link[rel="canonical"]').href = 'https://atohome.cn' + window.AtohomeProductView.href(window.StoreI18n.language, product.id);
      root.innerHTML = view.render(product);
      if (pageId && returnTo) root.querySelector('[data-pd-back]').href = window.AtohomeCatalogView.href(window.StoreI18n.language, returnTo.category);
      document.querySelectorAll('.desktop-nav > [data-shop]').forEach(button => button.classList.toggle('pd-active', button.dataset.shop === product.category));
      syncSections();
    }

    function leave() {
      root.hidden = true;
      root.replaceChildren();
      document.body.classList.remove('is-product-page');
      if (main) main.inert = false;
      document.querySelector('.skip-link').href = '#main';
      currentId = '';
      if (!pageId) {
        document.title = store.text('meta.title');
        document.querySelector('meta[name="description"]').content = store.text('meta.description');
        document.querySelector('link[rel="canonical"]').href = 'https://atohome.cn' + (window.StoreI18n.language === 'es' ? '/es/' : '/');
      }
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
      if (hash === lastRoute && !pageId) return;
      lastRoute = hash;
      const match = hash.match(/^#product\/([^?]+)(?:\?(.*))?$/) || (pageId && hash !== '#inquiry' ? [hash, pageId, ''] : null);
      if (!match) {
        if (currentId || pageId && hash === '#inquiry') {
          leave();
          if (returnTo && hash === returnTo.hash) restoreCollection();
          else requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView());
        }
        return;
      }
      const params = new URLSearchParams(pageId ? location.search : match[2]);
      if (!returnTo) {
        let category = params.get('from');
        if (!category && pageId) {
          try {
            const stored = JSON.parse(sessionStorage.getItem('atohome-catalog-from') || 'null');
            if (stored && stored.path === location.pathname) {
              category = stored.category;
              sessionStorage.removeItem('atohome-catalog-from');
            }
          } catch {}
        }
        if (!category && pageId && document.referrer) {
          try {
            const ref = new URL(document.referrer);
            if (ref.origin === location.origin) {
              const refMatch = ref.pathname.match(/^\/(?:es\/)?(products|collections\/([^/]+))\/$/);
              if (refMatch) category = refMatch[1] === 'products' ? 'all' : decodeURIComponent(refMatch[2]);
            }
          } catch {}
        }
        const defaultCategory = pageId ? store.products().find(product => product.id === pageId)?.category : 'all';
        returnTo = {category: ['all', 'favorites', ...config().categoryIds].includes(category) ? category : defaultCategory, query: params.get('q') || '', scroll: 0, focusId: match[1], hash: '#products'};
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
      if (pageId) {
        location.assign(window.AtohomeProductView.href(window.StoreI18n.language, id));
        return;
      }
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

    const viewHome = () => window.StoreI18n.language === 'es' ? '/es/' : '/';

    function quote() {
      const product = store.products().find(item => item.id === currentId);
      if (!product) return;
      if (pageId) { location.assign(viewHome() + '?product=' + encodeURIComponent(product.id) + '#inquiry'); return; }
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
      if (target.tagName === 'A' && (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) return;
      if (target.tagName === 'A' && (pageId && target.closest('.pd-card') || target.hasAttribute('data-pd-collection') || target.hasAttribute('data-pd-back'))) return;
      if (currentId && target.matches('.skip-link')) {
        event.preventDefault(); root.querySelector('h1')?.focus();
      } else if (target.hasAttribute('data-pd-home') || currentId && target.matches('#site-header .logo')) {
        event.preventDefault();
        if (pageId) { location.assign(window.StoreI18n.language === 'es' ? '/es/' : '/'); return; }
        returnTo = null; location.hash = ''; readRoute(); window.scrollTo(0, 0);
      } else if (target.hasAttribute('data-pd-back')) {
        if (pageId) { location.assign((window.StoreI18n.language === 'es' ? '/es/' : '/') + '#products'); return; }
        if (location.hash === returnTo?.hash) restoreCollection();
        else { location.hash = returnTo?.hash ?? '#products'; readRoute(); }
      } else if (target.hasAttribute('data-pd-collection')) {
        if (returnTo?.category !== target.dataset.pdCollection) returnTo = {category: target.dataset.pdCollection, query: '', scroll: 0, focusId: '', hash: '#products'};
        restoreCollection();
      } else if (target.hasAttribute('data-pd-quote')) { event.preventDefault(); quote(); }
      else if (target.dataset.pdSection) {
        event.preventDefault();
        document.getElementById(target.dataset.pdSection)?.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
      } else if (target.hasAttribute('data-pd-zoom')) {
        const product = store.products().find(item => item.id === currentId);
        zoom.querySelector('.pd-zoom-content').innerHTML = view.image(product, '(max-width: 600px) 90vw, 1000px');
        zoom.setAttribute('aria-label', copy('enlarge') + ' — ' + product.name);
        zoom.showModal();
      }
    });
    window.addEventListener('hashchange', readRoute);
    window.addEventListener('scroll', syncSections, {passive: true});
    window.addEventListener('resize', syncSections);
    window.addEventListener('site-language-change', render);
    readRoute();
    // A non-JS product enquiry link also works after arriving at the homepage.
    const requestedProduct = new URLSearchParams(location.search || '').get('product');
    if (!pageId && location.hash === '#inquiry' && requestedProduct && store.products().some(product => product.id === requestedProduct)) {
      currentId = requestedProduct;
      quote();
      currentId = '';
    }
    return {open};
  },
};
