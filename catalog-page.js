'use strict';

// Static links and product content remain usable when JavaScript is disabled.
const search = document.querySelector('#catalog-search');
if (search) {
  search.closest('label').hidden = false;
  search.addEventListener('input', () => {
    const query = search.value.trim().toLocaleLowerCase(document.documentElement.lang);
    let count = 0;
    for (const product of document.querySelectorAll('[data-catalog-search]')) {
      product.hidden = !product.dataset.catalogSearch.toLocaleLowerCase(document.documentElement.lang).includes(query);
      if (!product.hidden) count++;
    }
    document.querySelector('#catalog-count').textContent = count;
    document.querySelector('.catalog-empty').hidden = count > 0;
  });
}
const policy = document.querySelector('.catalog-policy');
document.addEventListener('click', event => {
  const card = event.target.closest('a[data-catalog-from]');
  if (card) {
    try { sessionStorage.setItem('atohome-catalog-from', JSON.stringify({category: card.dataset.catalogFrom, path: new URL(card.href, location.origin).pathname})); } catch {}
    return;
  }
  const link = event.target.closest('[data-info]');
  if (!link) return;
  const template = document.getElementById('catalog-policy-' + link.dataset.info);
  if (!template) return;
  event.preventDefault();
  policy.querySelector('h2').textContent = template.content.querySelector('h2').textContent;
  policy.querySelector('p').textContent = template.content.querySelector('p').textContent;
  policy.showModal();
});
document.querySelector('[data-policy-close]').addEventListener('click', () => policy.close());
