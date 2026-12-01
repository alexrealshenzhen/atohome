'use strict';

((root, factory) => {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./image-assets.js'));
  else root.AtohomeJournal = factory(root.AtohomeImages);
})(typeof window === 'undefined' ? globalThis : window, images => {
  const languages = ['en', 'es'];
  const topics = ['craft', 'air', 'design'];
  const escape = value => String(value).replace(/[&<>"']/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[char]);
  const arrow = '<svg class="icon" aria-hidden="true"><use href="#i-arrow"></use></svg>';
  const imageSizes = {
    feature: '(max-width: 700px) calc(100vw - 40px), (max-width: 1000px) calc(100vw - 48px), 730px',
    card: '(max-width: 700px) 38vw, (max-width: 1000px) 22vw, 220px',
    'archive-card': '(max-width: 700px) calc(100vw - 40px), (max-width: 1000px) 45vw, 420px',
    cover: '(max-width: 700px) calc(100vw - 40px), (max-width: 1400px) calc(100vw - 96px), 1320px',
    body: '(max-width: 768px) calc(100vw - 40px), 720px',
  };

  function requireText(value, name) {
    if (typeof value !== 'string' || !value.trim()) throw new Error(`Invalid story text: ${name}`);
  }

  function requireImage(value) {
    if (typeof value !== 'string' || !/^assets\/[a-zA-Z0-9/_-]+\.(?:webp|png|jpe?g|svg)$/.test(value)) throw new Error(`Invalid story image: ${value}`);
  }

  function validate(data) {
    if (!data || !Array.isArray(data.articles)) throw new Error('Story source requires an articles array');
    const slugs = new Set();
    for (const item of data.articles) {
      if (!item || typeof item.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.slug) || slugs.has(item.slug)) throw new Error(`Invalid or duplicate story slug: ${item?.slug}`);
      slugs.add(item.slug);
      if (!['draft', 'published'].includes(item.status)) throw new Error(`Invalid story status: ${item.slug}`);
      if (item.status === 'draft') continue;
      if (!topics.includes(item.topic)) throw new Error(`Invalid story topic: ${item.slug}`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(item.date) || !Number.isFinite(Date.parse(item.date)) || new Date(item.date).toISOString().slice(0, 10) !== item.date) throw new Error(`Invalid story date: ${item.slug}`);
      requireImage(item.image);
      for (const language of languages) {
        const copy = item.locales?.[language];
        for (const key of ['title', 'description', 'imageAlt', 'author']) requireText(copy?.[key], `${item.slug}.${language}.${key}`);
        if (!Array.isArray(copy.blocks) || !copy.blocks.length) throw new Error(`Story body required: ${item.slug}.${language}`);
        for (const block of copy.blocks) {
          if (!block || !['paragraph', 'heading', 'quote', 'image', 'list'].includes(block.type)) throw new Error(`Invalid story block: ${item.slug}.${language}`);
          if (block.type === 'image') {
            requireImage(block.src);
            if (typeof block.alt !== 'string' || (block.alt && !block.alt.trim())) throw new Error('Invalid story text: image.alt');
          }
          else if (block.type === 'list') {
            if (!Array.isArray(block.items) || !block.items.length) throw new Error('Story list requires items');
            block.items.forEach(value => requireText(value, 'list.item'));
          } else requireText(block.text, block.type);
          if (block.caption !== undefined) requireText(block.caption, 'image.caption');
        }
      }
    }
    return data;
  }

  function published(data) {
    validate(data);
    return data.articles.filter(item => item.status === 'published').sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
  }

  function href(language, slug = '', state = {}) {
    const path = `${language === 'es' ? '/es' : ''}/stories/${slug ? slug + '/' : ''}`;
    const params = new URLSearchParams();
    if (topics.includes(state.topic)) params.set('topic', state.topic);
    if (state.q) params.set('q', state.q);
    return path + (params.size ? '?' + params : '');
  }

  function homeHref(language, hash = '') {return `/?lang=${language}${hash}`;}

  function filter(articles, language, state, labels) {
    const query = (state.q || '').trim().toLocaleLowerCase(language);
    return articles.filter(item => (!topics.includes(state.topic) || item.topic === state.topic) &&
      (!query || `${item.locales[language].title} ${item.locales[language].description} ${labels[item.topic]}`.toLocaleLowerCase(language).includes(query)));
  }

  function duration(item, language) {
    const words = item.locales[language].blocks.map(block => block.type === 'list' ? block.items.join(' ') : block.text || '').join(' ').trim().split(/\s+/).length;
    return Math.max(1, Math.ceil(words / 200));
  }

  function date(item, language) {return new Intl.DateTimeFormat(language === 'es' ? 'es-ES' : 'en-US', {dateStyle: 'long', timeZone: 'UTC'}).format(new Date(item.date));}

  function meta(item, language, copy) {
    return `<span class="journal-meta"><time datetime="${escape(item.date)}">${escape(date(item, language))}</time><span aria-hidden="true">·</span><span>${duration(item, language)} ${escape(copy.minutes)}</span></span>`;
  }

  function empty(copy) {
    return `<div class="journal-empty"><span class="journal-empty-mark" aria-hidden="true">a.</span><h2>${escape(copy.emptyTitle)}</h2><p>${escape(copy.emptyDescription)}</p><span class="journal-empty-caption">${escape(copy.emptyCaption)}</span></div>`;
  }

  function card(item, language, copy, kind, state = {}, fullWidth = false) {
    const local = item.locales[language];
    const description = `<p class="journal-story-description">${escape(local.description)}</p>`;
    return `<a class="journal-story journal-${kind}" href="${escape(href(language, item.slug, state))}"><img src="/${escape(item.image)}" alt="${escape(local.imageAlt)}" ${images.attributes('/' + item.image, fullWidth ? imageSizes.cover : imageSizes[kind])} loading="lazy"><span class="journal-${kind === 'feature' ? 'feature-copy' : 'card-copy'}"><span class="journal-tag">${escape(copy.topics[item.topic])}</span><h3 class="journal-story-title">${escape(local.title)}</h3>${description}${meta(item, language, copy)}${kind !== 'feature' ? `<span class="journal-story-action">${escape(copy.read)} ${arrow}</span>` : ''}</span>${kind === 'feature' ? `<span class="journal-arrow" aria-hidden="true">${arrow}</span>` : ''}</a>`;
  }

  function home(articles, language, copy) {
    const selected = articles.slice(0, 3);
    const all = selected.length ? `<a class="journal-heading-link" href="${href(language)}">${escape(copy.allAction)} ${arrow}</a>` : '';
    const grid = selected.length ? `<div class="journal-grid journal-count-${selected.length}">${card(selected[0], language, copy, 'feature', {}, selected.length === 1)}${selected.length > 1 ? `<div class="journal-aside">${selected.slice(1).map(item => card(item, language, copy, 'card')).join('')}</div>` : ''}</div><div class="journal-footnote"><span>${escape(copy.footnote)}</span><span>${String(selected.length).padStart(2, '0')} · ${escape(copy.footnoteLabel)}</span></div>` : empty(copy);
    return `<div class="journal-heading"><div><span class="section-kicker">${escape(copy.eyebrow)}</span><h2 id="journal-title">${escape(copy.title)}</h2><p>${escape(copy.description)}</p></div>${all}</div>${grid}`;
  }

  function crumbs(language, copy, topic) {
    return `<nav class="journal-crumbs" aria-label="${escape(copy.breadcrumb)}"><a href="${homeHref(language, '#brand-journal')}">${escape(copy.home)}</a><span aria-hidden="true">/</span>${topic ? `<a data-journal-back href="${href(language)}">${escape(copy.allAction)}</a><span aria-hidden="true">/</span><span aria-current="page">${escape(copy.topics[topic])}</span>` : `<span aria-current="page">${escape(copy.allAction)}</span>`}</nav>`;
  }

  function results(articles, language, copy, state) {
    const matches = filter(articles, language, state, copy.topics);
    const count = (matches.length === 1 ? copy.resultCountOne : copy.resultCount).replace('{count}', String(matches.length));
    return `<p class="journal-result-count" role="status">${escape(count)}</p><div class="journal-archive-grid">${matches.length ? matches.map(item => card(item, language, copy, 'archive-card', state)).join('') : `<div class="journal-no-results"><h2>${escape(copy.noResults)}</h2><p>${escape(copy.searchHint)}</p></div>`}</div>`;
  }

  function archive(articles, language, copy, state = {}) {
    const controls = `<div class="journal-tools"><div class="journal-filters" role="group" aria-label="${escape(copy.filterLabel)}">${['all', ...topics].map(topic => `<button type="button" data-journal-topic="${topic}" aria-pressed="${(state.topic || 'all') === topic}">${escape(topic === 'all' ? copy.allTopics : copy.topics[topic])}</button>`).join('')}</div><label class="journal-search"><span class="sr-only">${escape(copy.search)}</span><svg class="icon" aria-hidden="true"><use href="#i-search"></use></svg><input type="search" id="journal-search" maxlength="200" autocomplete="off" placeholder="${escape(copy.search)}" value="${escape(state.q || '')}"></label></div><div id="journal-results">${results(articles, language, copy, state)}</div>`;
    return `<section class="journal-archive page-width">${crumbs(language, copy)}<div class="journal-page-heading"><span class="section-kicker">${escape(copy.archiveEyebrow)}</span><h1>${escape(copy.archiveTitle)}</h1><p>${escape(copy.archiveDescription)}</p></div>${articles.length ? controls : empty(copy)}<a class="journal-back" href="${homeHref(language, '#brand-journal')}">← ${escape(copy.backHome)}</a></section>`;
  }

  function body(blocks) {
    return blocks.map(block => {
      if (block.type === 'image') return `<figure><img src="/${escape(block.src)}" alt="${escape(block.alt)}" ${images.attributes('/' + block.src, imageSizes.body)} loading="lazy">${block.caption ? `<figcaption>${escape(block.caption)}</figcaption>` : ''}</figure>`;
      if (block.type === 'list') return `<ul>${block.items.map(item => `<li>${escape(item)}</li>`).join('')}</ul>`;
      const tag = {paragraph: 'p', heading: 'h2', quote: 'blockquote'}[block.type];
      return `<${tag}>${escape(block.text)}</${tag}>`;
    }).join('\n');
  }

  function article(item, articles, language, copy) {
    const local = item.locales[language];
    const related = articles.filter(other => other.slug !== item.slug).slice(0, 3);
    return `<article class="journal-article page-width"><header class="journal-article-heading">${crumbs(language, copy, item.topic)}<span class="journal-tag">${escape(copy.topics[item.topic])}</span><h1>${escape(local.title)}</h1><p class="journal-lead">${escape(local.description)}</p><div class="journal-byline"><span>${escape(copy.authorLabel)}: ${escape(local.author)}</span>${meta(item, language, copy)}</div></header><figure class="journal-article-cover"><img src="/${escape(item.image)}" alt="${escape(local.imageAlt)}" ${images.attributes('/' + item.image, imageSizes.cover)} fetchpriority="high"></figure><div class="journal-body">${body(local.blocks)}<a class="journal-back" data-journal-back href="${href(language)}">← ${escape(copy.back)}</a></div>${related.length ? `<section class="journal-related" aria-labelledby="journal-related-title"><div class="journal-related-heading"><h2 id="journal-related-title">${escape(copy.related)}</h2><a class="journal-heading-link" data-journal-back href="${href(language)}">${escape(copy.allAction)} ${arrow}</a></div><div class="journal-related-grid">${related.map(other => `<a data-journal-article="${escape(other.slug)}" class="journal-related-card" href="${href(language, other.slug)}"><img src="/${escape(other.image)}" alt="" ${images.attributes('/' + other.image, '86px')} loading="lazy"><span>${escape(other.locales[language].title)}</span></a>`).join('')}</div></section>` : ''}</article>`;
  }

  return {languages, topics, escape, validate, published, href, homeHref, filter, home, archive, results, article};
});
