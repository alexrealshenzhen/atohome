'use strict';

const {escape} = require('../journal-core.js');
const origin = 'https://atohome.cn';
const home = language => language === 'es' ? '/es/' : '/';
const absolute = value => new URL(value, origin + '/').href;
const json = value => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

const socialProfiles = [
  'https://www.facebook.com/share/1CcTJXUDcK/?mibextid=wwXIfr',
  'https://www.instagram.com/atohome_shenzhen_china?knvt=MXM4MWNlODQ1ZG8zYw%3D%3D&utm_source=qr',
  'https://x.com/paul177494?s=11',
  'https://www.tiktok.com/@smithansonl?_r=1&_t=ZP-9BsxfVCQVWI',
];

function organization(config) {
  const details = config.geo?.structuredData?.organizationDetails !== false;
  return {
    '@type': 'Organization',
    '@id': origin + '/#organization',
    name: config.brand.name,
    url: origin + '/',
    logo: absolute(config.media.appleTouchIcon || config.media.atohomeLogo),
    image: absolute(config.media.factoryPhoto01 || config.media.heroLifestyle || config.media.appleTouchIcon),
    email: config.newsletter.contactEmail,
    ...(details ? {
      legalName: 'Shenzhen XTS Technology Co.,Ltd.',
      telephone: '+86-13637463575',
      address: {
        '@type': 'PostalAddress',
        streetAddress: '1-3/F, No.350 Jinlian Road, Tianxin Community, Pingshan Sub-district Office, Pingshan District',
        addressLocality: 'Shenzhen',
        addressRegion: 'Guangdong',
        postalCode: '518118',
        addressCountry: 'CN',
      },
      sameAs: socialProfiles,
    } : {}),
  };
}

function website(config) {
  return {
    '@type': 'WebSite',
    '@id': origin + '/#website',
    url: origin + '/',
    name: config.brand.name,
    inLanguage: ['en', 'es'],
    publisher: {'@id': origin + '/#organization'},
  };
}

function metadata(html, {language, pathname, title, description, image, type = 'website', graph = [], config}) {
  const canonical = absolute(pathname);
  const isHome = pathname === home(language);
  const english = pathname.replace(/^\/es(?=\/)/, '');
  const alternates = [['en', english], ['es', english === '/' ? '/es/' : '/es' + english], ['x-default', english]];
  html = html.replace(/<html\b[^>]*>/, `<html lang="${language}" data-config-lang="meta.language">`)
    .replace(/<title[^>]*>[\s\S]*?<\/title>/, `<title${isHome ? ' data-config-text="meta.title"' : ''}>${escape(title)}</title>`)
    .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${escape(description)}"${isHome ? ' data-config-content="meta.description"' : ''}>`)
    .replace(/\s*<link\b[^>]*rel="(?:canonical|alternate)"[^>]*>/g, '')
    .replace(/\s*<meta\b[^>]*property="og:[^"]*"[^>]*>/g, '')
    .replace(/\s*<meta\b[^>]*name="twitter:[^"]*"[^>]*>/g, '');
  const rules = config.geo || {};
  const metadataRules = rules.metadata || {};
  const structuredRules = rules.structuredData || {};
  const graphRules = new Map([
    ['Organization', 'organization'], ['WebSite', 'organization'], ['Product', 'product'], ['ItemPage', 'product'], ['Article', 'article'], ['FAQPage', 'faq'], ['BreadcrumbList', 'breadcrumbs'],
  ]);
  const filteredGraph = graph.filter(item => structuredRules[graphRules.get(item['@type'])] !== false);
  const ogTags = [
    ['site_name', config.brand.name],
    ['type', type],
    ['title', title],
    ['description', description],
    ['url', canonical],
    ['locale', language === 'es' ? 'es_ES' : 'en_US'],
    ['locale:alternate', language === 'es' ? 'en_US' : 'es_ES'],
    ...(image ? [['image', absolute(image)]] : []),
  ].map(([key, value]) => `<meta property="og:${key}" content="${escape(value)}">`);
  const twitterTags = [
    ['card', image ? 'summary_large_image' : 'summary'],
    ['title', title],
    ['description', description],
    ...(image ? [['image', absolute(image)]] : []),
  ].map(([key, value]) => `<meta name="twitter:${key}" content="${escape(value)}">`);
  const baseNodes = structuredRules.organization === false
    ? []
    : (isHome ? [organization(config), website(config)] : [organization(config)]);
  const tags = [
    metadataRules.canonical === false ? '' : `<link rel="canonical" href="${escape(canonical)}">`,
    metadataRules.alternates === false ? '' : alternates.map(([code, href]) => `<link rel="alternate" hreflang="${code}" href="${escape(absolute(href))}">`),
    ...ogTags,
    ...twitterTags,
    `<script type="application/ld+json">${json({'@context': 'https://schema.org', '@graph': [...baseNodes, ...filteredGraph].filter(Boolean)})}</script>`,
  ].flat().filter(Boolean);
  return html.replace('</head>', '  ' + tags.join('\n  ') + '\n</head>');
}

function breadcrumbs(language, items) {
  return {'@type': 'BreadcrumbList', itemListElement: [{name: language === 'es' ? 'Inicio' : 'Home', path: home(language)}, ...items].map((item, index) => ({'@type': 'ListItem', position: index + 1, name: item.name, item: absolute(item.path)}))};
}

function productGraph(product, language, config, pathname, categoryCrumb) {
  const url = absolute(pathname);
  const image = absolute(config.media[product.image]);
  const currency = typeof config.format?.currency === 'string' ? config.format.currency.trim() : '';
  const hasOffer = typeof product.price === 'number' && Number.isFinite(product.price) && product.price > 0 && currency !== '';
  const hasRating = typeof product.rating === 'number' && Number.isFinite(product.rating) && product.rating > 0 && product.rating <= 5 && Number.isInteger(product.reviews) && product.reviews > 0;
  // Price, reviews, stock and legal manufacturer ownership are deliberately not inferred.
  // Without genuine offers or ratings, emit ItemPage instead of an invalid Google Product snippet.
  const entity = (hasOffer || hasRating)
    ? {
        '@type': 'Product',
        '@id': url + '#product',
        url,
        name: product.name,
        description: product.summary,
        image: [image],
        additionalProperty: product.specifications.map(row => ({'@type': 'PropertyValue', name: row.label, value: row.value})),
        ...(hasOffer ? {offers: {'@type': 'Offer', url, priceCurrency: currency, price: product.price}} : {}),
        ...(hasRating ? {aggregateRating: {'@type': 'AggregateRating', ratingValue: product.rating, reviewCount: product.reviews}} : {}),
      }
    : {
        '@type': 'ItemPage',
        '@id': url + '#webpage',
        url,
        name: product.name,
        description: product.summary,
        inLanguage: language,
        image: [image],
        publisher: {'@id': origin + '/#organization'},
      };
  return [
    entity,
    breadcrumbs(language, [...(categoryCrumb ? [categoryCrumb] : []), {name: product.name, path: pathname}]),
  ];
}

function articleGraph(item, language, pathname) {
  const local = item.locales[language];
  const prefix = language === 'es' ? '/es' : '';
  return [
    {'@type': 'Article', headline: local.title, description: local.description, image: absolute(item.image), datePublished: item.date, inLanguage: language, author: {'@type': 'Organization', name: local.author, url: absolute(prefix + '/about/')}, publisher: {'@id': origin + '/#organization'}, mainEntityOfPage: absolute(pathname)},
    breadcrumbs(language, [{name: language === 'es' ? 'Artículos' : 'Stories', path: prefix + '/stories/'}, {name: local.title, path: pathname}]),
  ];
}

function faqGraph(questions = []) {
  const mainEntity = questions
    .filter(item => item && typeof item.title === 'string' && item.title.trim() && typeof item.answer === 'string' && item.answer.trim())
    .map(item => ({
      '@type': 'Question',
      name: item.title.trim(),
      acceptedAnswer: {'@type': 'Answer', text: item.answer.trim()},
    }));
  return mainEntity.length ? [{'@type': 'FAQPage', mainEntity}] : [];
}

module.exports = {origin, home, absolute, metadata, breadcrumbs, productGraph, articleGraph, faqGraph};
