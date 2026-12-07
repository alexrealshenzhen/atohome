'use strict';

(() => {
  const core = window.AtohomeJournal;
  const i18n = window.StoreI18n;
  const articles = window.JOURNAL_ARTICLES;
  if (!core || !Array.isArray(articles)) throw new Error('Journal data is missing. Run node scripts/build-site.cjs and serve _site.');
  const home = document.getElementById('brand-journal');
  const main = document.getElementById('main');
  const isJournal = document.body.classList.contains('journal-page');
  const path = location.pathname.replace(/^\/es/, '');
  const slug = isJournal ? path.split('/').filter(Boolean)[1] || '' : '';
  const item = articles.find(article => article.slug === slug);
  if (isJournal && slug && !item) throw new Error('Published article not found: ' + slug);

  function state() {
    const params = new URL(location.href).searchParams;
    return {topic: core.topics.includes(params.get('topic')) ? params.get('topic') : 'all', q: (params.get('q') || '').slice(0, 200)};
  }

  function updateLinks() {
    const current = state();
    const language = i18n.language;
    document.querySelectorAll('[data-journal-back]').forEach(link => {link.href = core.href(language, '', current);});
    document.querySelectorAll('[data-journal-article]').forEach(link => {link.href = core.href(language, link.dataset.journalArticle, current);});
  }

  function updateResults() {
    const copy = i18n.read('copy.journal');
    const current = state();
    document.getElementById('journal-results').innerHTML = core.results(articles, i18n.language, copy, current);
    document.querySelectorAll('[data-journal-topic]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.journalTopic === current.topic)));
    updateLinks();
  }

  function saveState(values) {
    const current = {...state(), ...values};
    history.replaceState(null, '', core.href(i18n.language, '', current));
    updateResults();
  }

  function render() {
    if (!isJournal) {
      if (home) home.innerHTML = core.home(articles, i18n.language, i18n.read('copy.journal'));
      return;
    }
    const expected = core.href(i18n.language, slug, state());
    if (new URL(expected, location.origin).pathname !== location.pathname) {
      location.replace(expected);
      return;
    }
    // The build provides readable HTML without JavaScript; only the archive has client filters.
    if (!slug) main.innerHTML = core.archive(articles, i18n.language, i18n.read('copy.journal'), state());
    updateLinks();
    const search = document.getElementById('journal-search');
    if (search) search.addEventListener('input', () => saveState({q: search.value}));
  }

  main.addEventListener('click', event => {
    const topic = event.target.closest('[data-journal-topic]');
    if (topic) saveState({topic: topic.dataset.journalTopic});
  });
  window.addEventListener('popstate', render);
  window.addEventListener('site-language-change', () => {
    if (isJournal) location.assign(core.href(i18n.language, slug, state()));
    else render();
  });
  render();
})();
