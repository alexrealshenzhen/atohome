'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {createHash} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const images = require('../image-assets.js');
const journal = require('../journal-core.js');
const productView = require('../product-view.js');
const catalog = require('../catalog-view.js');
const search = require('./search-metadata.cjs');
const root = path.resolve(__dirname, '..');
const publicFiles = ['catalog-view.js', 'catalog-page.js', 'catalog.css', 'glass.css', 'index.html', 'styles.css', 'product-page.css', 'product-page.js', 'product-view.js', 'image-data.js', 'image-assets.js', 'app.js', 'slideshow.js', 'i18n.js', 'google-form.js', 'inquiry.js', 'factory-gallery.js', 'journal-core.js', 'journal.js', 'journal.css', 'robots.txt', 'sitemap.xml', '_headers', '_routes.json'];
const adminFiles = ['index.html', 'admin.css', 'config-model.js', 'publication-content.js', 'server-publisher.js', 'publication-baseline.js', 'media-uploads.js', 'publish-preview.js', 'media-editor.js', 'geo-workbench.js', 'download-archive.js', 'access-session.js', 'deployment-status.js', 'admin.js'];
const {origin} = search;

function imageFingerprint(source, content) {
  // Git can change SVG line endings during checkout without changing the image.
  const bytes = path.extname(source).toLowerCase() === '.svg' ? Buffer.from(content.toString('utf8').replace(/\r\n/g, '\n')) : content;
  return createHash('sha256').update(bytes).digest('hex');
}

function loadConfiguration() {
  const context = vm.createContext({window: {}});
  for (const file of ['site.config.js', 'locales/en.js', 'locales/es.js']) vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
  return {config: context.window.SITE_CONFIG, locales: context.window.SITE_LOCALES};
}

function localizedShell(html, language, config, locales) {
  const local = locales[language];
  const values = {...config, ...local};
  function read(key) {
    const value = key.split('.').reduce((node, part) => node?.[part], values);
    if (typeof value !== 'string') throw new Error(`Missing build translation: ${language}.${key}`);
    return journal.escape(value.replaceAll('{brand}', config.brand.name).replaceAll('{contactEmail}', config.newsletter.contactEmail).replaceAll('{slideCount}', String(local.copy.hero.slides.length).padStart(2, '0')));
  }
  // The same readable nodes are rebound by i18n; no duplicate or JS-only body copy.
  let result = html.replace(/<!--copy:([^>]+)-->/g, (_, key) => `<span data-copy="${key}">${read(key)}</span>`);
  result = result.replace(/<([a-z][\w-]*)(\s[^>]*?)?>/gi, tag => {
    for (const match of [...tag.matchAll(/data-config-([\w-]+)="([^"]+)"/g)]) {
      const [binding, name, key] = match;
      let value = name === 'image' ? read('media.' + read(key)) : read(key);
      if (name === 'srcset') value = images.srcset(value) || value;
      if (name === 'text') continue;
      const attr = name === 'image' ? 'src' : name === 'mailto' ? 'href' : name;
      tag = tag.replace(new RegExp(`(?<![\\w-])${attr}="[^"]*"\\s?`), '');
      tag = tag.replace(binding, `${attr}="${name === 'mailto' ? 'mailto:' : ''}${value}" ${binding}`);
    }
    const src = tag.match(/\ssrc="([^"]+)"/)?.[1];
    if (/^<img\b/i.test(tag) && src) {
      const sizes = tag.match(/\ssizes="([^"]+)"/)?.[1] || '100vw';
      if (images.get(src)) tag = tag.replace(/\s(?:width|height|srcset|sizes)="[^"]*"/g, '').replace(/>$/, ` ${images.attributes(src, sizes)}>`);
      else tag = tag.replace(/\s(?:srcset|sizes)="[^"]*"/g, '');
    }
    if (/^<link\b/i.test(tag) && /\sas="image"/.test(tag)) {
      const href = tag.match(/\shref="([^"]+)"/)?.[1];
      const candidates = href && images.srcset(href);
      tag = tag.replace(/\s(?:imagesrcset|imagesizes)="[^"]*"/g, '');
      if (candidates) tag = tag.replace(/>$/, ` imagesrcset="${journal.escape(candidates)}" imagesizes="100vw">`);
    }
    return tag;
  });
  result = result.replace(/<([a-z][\w-]*)\b([^>]*\bdata-config-text="([^"]+)"[^>]*)>[\s\S]*?<\/\1>/gi, (_, tag, attributes, key) => `<${tag}${attributes}>${read(key)}</${tag}>`);
  result = result.replace(/<a\b[^>]*data-shop="([^"]+)"[^>]*>/g, (tag, category) => tag.replace(/href="[^"]*"/, `href="${catalog.href(language, category)}"`));
  return result.replace(`<option value="${language}"`, `<option selected value="${language}"`);
}

function footerLanguages(html, language, pathname) {
  return html.replace(/<a\b[^>]*data-footer-lang="(en|es)"[^>]*>/g, (_, code) => `<a href="${catalog.alternate(pathname, code)}" data-footer-lang="${code}"${code === language ? ' aria-current="page"' : ''}>`);
}

function documentPage(template, main, language, metadata, config, locales) {
  let html = template.replace(/<main id="main">[\s\S]*?<\/main>/, `<main id="main">${main}</main>`);
  html = html.replace('<body>', `<body class="${metadata.bodyClass || 'journal-page'}">`);
  html = html.replace(/\s*<link rel="preload" as="image"[^>]*>/g, '');
  html = html.replace(/\s*<script src="(?:slideshow|factory-gallery)\.js"[^>]*><\/script>/g, '');
  html = html.replace(/href="#(solutions|partner-faq|factory-gallery|manufacturing)"/g, (_, id) => `href="/?lang=${language}#${id}"`);
  html = html.replace(/href="#"/g, `href="/?lang=${language}"`);
  html = absoluteAssets(html);
  html = localizedShell(html, language, config, locales);
  const pathname = metadata.pathname || journal.href(language, metadata.slug);
  html = footerLanguages(html, language, pathname);
  return search.metadata(html, {...metadata, language, pathname, type: metadata.slug ? 'article' : 'website', config});
}

function absoluteAssets(html) {
  return html.replace(/(src|href|poster)="(?!\/|#|https?:|mailto:)([^"?]+\.(?:js|css|svg|png|webp|woff2|mp4))"/g, '$1="/$2"');
}

function localizedProducts(config, locales, language) {
  return config.products.map(product => ({...product, ...locales[language].productText[product.id]}));
}

function productRenderer(config, locales, language) {
  const products = localizedProducts(config, locales, language);
  return productView.create({
    config: () => config, locale: () => locales[language], language: () => language, home: () => search.home(language), reference: locales.en, images,
    state: {favorites: []}, products: () => products, escape: journal.escape,
    image: key => config.media[key], icon: name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`,
    text: (key, variables = {}) => {
      const value = key.split('.').reduce((node, part) => node?.[part], locales[language]);
      if (typeof value !== 'string') throw new Error(`Missing product build translation: ${language}.${key}`);
      const available = {brand: config.brand.name, contactEmail: config.newsletter.contactEmail, ...variables};
      return value.replace(/\{(\w+)\}/g, (_, name) => {
        if (!Object.hasOwn(available, name)) throw new Error('Unknown build placeholder: ' + name);
        return available[name];
      });
    },
  });
}

function storyBlocks(body) {
  const blocks = [];
  let items = [];
  const flushList = () => { if (items.length) { blocks.push({type: 'list', items}); items = []; } };
  for (const raw of String(body || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) { flushList(); continue; }
    if (line.startsWith('- ')) { items.push(line.slice(2).trim()); continue; }
    flushList();
    if (line.startsWith('## ')) blocks.push({type: 'heading', text: line.slice(3).trim()});
    else blocks.push({type: 'paragraph', text: line});
  }
  flushList();
  return blocks;
}

function mergeStories(baseData, config) {
  const custom = Array.isArray(config.geo?.stories) ? config.geo.stories : [];
  if (!custom.length) return baseData;
  const bySlug = new Map((baseData.articles || []).map(item => [item.slug, item]));
  for (const item of custom) {
    const rawImage = config.media[item.image] || item.image;
    const image = typeof rawImage === 'string' ? rawImage.replace(/^\/+/, '') : rawImage;
    const locales = Object.fromEntries(journal.languages.map(code => {
      const local = item.locales?.[code] || {};
      const blocks = Array.isArray(local.blocks) && local.blocks.length ? local.blocks : storyBlocks(local.body);
      return [code, {title: local.title, description: local.description, imageAlt: local.imageAlt, author: local.author, blocks}];
    }));
    bySlug.set(item.slug, {slug: item.slug, status: item.status, topic: item.topic, date: item.date, image, locales});
  }
  return {articles: [...bySlug.values()]};
}

function llmsManifest(config, locales, articles) {
  const en = locales.en;
  const summary = (config.geo?.llms?.summary || en.meta.description).replaceAll('{brand}', config.brand.name).trim();
  const categories = config.categoryIds.map(id => {
    const desc = en.copy.catalog.categoryDescriptions?.[id] || en.copy.catalog.description;
    return `- [${en.categories[id]}](${origin}${catalog.href('en', id)}) ([ES](${origin}${catalog.href('es', id)})): ${desc}`;
  });
  const products = config.products.map(product => {
    const text = en.productText[product.id];
    const specs = (text.specifications || []).slice(0, 3).map(row => `${row.label}: ${row.value}`).join(' · ');
    return `- [${text.name}](${origin}${productView.href('en', product.id)}): ${text.summary}${specs ? ` (${specs})` : ''}`;
  });
  const stories = articles.map(item => `- [${item.locales.en.title}](${origin}${journal.href('en', item.slug)}) (${item.date}): ${item.locales.en.description}`);
  return [
    `# ${config.brand.name}`,
    '',
    `> ${summary}`,
    '',
    '## Company',
    '- Legal name: Shenzhen XTS Technology Co.,Ltd.',
    '- Factory address: 1-3/F, No.350 Jinlian Road, Tianxin Community, Pingshan Sub-district Office, Pingshan District, Shenzhen City, Guangdong Province, P.R.China',
    `- Contact: ${config.newsletter.contactEmail} · Tel/WeChat/WhatsApp: +86-13637463575`,
    `- About: ${origin}/about/ ([ES](${origin}/es/about/))`,
    `- Contact: ${origin}/contact/ ([ES](${origin}/es/contact/))`,
    `- Sitemap: ${config.geo?.robots?.sitemapUrl || origin + '/sitemap.xml'}`,
    `- Full reference: ${origin}/llms-full.txt`,
    '',
    '## Product Categories',
    `- [All Products](${origin}/products/) ([ES](${origin}/es/products/))`,
    ...categories,
    '',
    '## Products',
    ...products,
    '',
    '## Stories',
    ...stories,
    '',
  ].join('\n');
}

function llmsFullManifest(config, locales, articles) {
  const en = locales.en;
  const summary = (config.geo?.llms?.summary || en.meta.description).replaceAll('{brand}', config.brand.name).trim();
  const format = value => String(value || '').replaceAll('{brand}', config.brand.name).replaceAll('{contactEmail}', config.newsletter.contactEmail);
  const categories = config.categoryIds.map(id => {
    const desc = en.copy.catalog.categoryDescriptions?.[id] || en.copy.catalog.description;
    return `- **${en.categories[id]}** — EN: ${origin}${catalog.href('en', id)} | ES: ${origin}${catalog.href('es', id)}\n  ${desc}`;
  });
  const products = config.products.map(product => {
    const text = en.productText[product.id];
    const lines = [
      `### ${text.name} (\`${product.id}\`)`,
      `- Category: ${en.categories[product.category]}`,
      `- URLs: ${origin}${productView.href('en', product.id)} (EN) | ${origin}${productView.href('es', product.id)} (ES)`,
      `- Summary: ${text.summary}`,
      `- Description: ${text.description}`,
    ];
    if (Array.isArray(text.features) && text.features.length) {
      lines.push('- Key features:');
      for (const feat of text.features) lines.push(`  - ${feat}`);
    }
    if (Array.isArray(text.specifications) && text.specifications.length) {
      lines.push('- Specifications:');
      for (const row of text.specifications) lines.push(`  - ${row.label}: ${row.value}`);
    }
    return lines.join('\n');
  });
  const faqs = (en.copy.faq?.questions || []).map(q => `### ${q.title}\n${q.answer}`);
  const storySections = articles.map(item => {
    const local = item.locales.en;
    const body = local.blocks.map(block => {
      if (block.type === 'heading') return `#### ${block.text}`;
      if (block.type === 'list') return block.items.map(entry => `- ${entry}`).join('\n');
      if (block.type === 'image') return '';
      return block.text;
    }).filter(Boolean).join('\n\n');
    return `### ${local.title}\n- Date: ${item.date}\n- URLs: ${origin}${journal.href('en', item.slug)} (EN) | ${origin}${journal.href('es', item.slug)} (ES)\n- Summary: ${local.description}\n\n${body}`;
  });
  return [
    `# ${config.brand.name} — Full Product & Manufacturing Reference`,
    '',
    `> ${summary}`,
    '',
    '## Company & Factory',
    format(en.info.about.copy),
    '',
    `- About: ${origin}/about/ (EN) | ${origin}/es/about/ (ES)`,
    `- Contact: ${origin}/contact/ (EN) | ${origin}/es/contact/ (ES)`,
    `- Sitemap: ${config.geo?.robots?.sitemapUrl || origin + '/sitemap.xml'}`,
    `- Concise index: ${origin}/llms.txt`,
    '',
    '## Product Categories',
    `- **All Products** — EN: ${origin}/products/ | ES: ${origin}/es/products/\n  ${en.copy.catalog.categoryDescriptions?.all || en.copy.catalog.description}`,
    ...categories,
    '',
    '## Products (Complete Specifications)',
    '',
    products.join('\n\n'),
    '',
    '## Partner FAQ',
    '',
    faqs.join('\n\n'),
    '',
    '## Published Stories',
    '',
    storySections.join('\n\n'),
    '',
  ].join('\n');
}

function sourceLastMod(files) {
  const safeDir = root.replace(/\\/g, '/');
  try {
    const out = execFileSync('git', ['-c', `safe.directory=${safeDir}`, 'log', '-1', '--format=%cs', '--', ...files], {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']}).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(out)) return out;
    const head = execFileSync('git', ['-c', `safe.directory=${safeDir}`, 'log', '-1', '--format=%cs'], {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']}).trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(head) ? head : '';
  } catch {
    return '';
  }
}

function build({outDir = path.join(root, '_site'), data} = {}) {
  const target = path.resolve(outDir);
  const testRoot = path.join(root, 'artifacts') + path.sep;
  if (target !== path.join(root, '_site') && !target.startsWith(testRoot)) throw new Error('Build destination must be _site or a directory inside artifacts');
  const {config, locales} = loadConfiguration();
  const storySource = data ? data : mergeStories(JSON.parse(fs.readFileSync(path.join(root, 'content/stories.json'), 'utf8')), config);
  const articles = journal.published(storySource);
  for (const item of articles) {
    const images = [item.image, ...journal.languages.flatMap(code => item.locales[code].blocks.filter(block => block.type === 'image').map(block => block.src))];
    for (const image of images) if (!fs.existsSync(path.join(root, image))) throw new Error(`Missing story image: ${image}`);
  }
  const geoRules = config.geo || {};
  const referencedImages = new Set([
    ...Object.values(config.media).filter(value => value.startsWith('assets/') && /\.(?:svg|webp|png|jpe?g)$/.test(value)),
    ...articles.flatMap(item => [item.image, ...journal.languages.flatMap(code => item.locales[code].blocks.filter(block => block.type === 'image').map(block => block.src))]),
  ]);
  for (const source of referencedImages) {
    const metadata = images.get(source);
    if (!metadata || metadata.sha256 !== imageFingerprint(source, fs.readFileSync(path.join(root, source)))) throw new Error(`Missing or stale image metadata: ${source}. Run python scripts/prepare-images.py.`);
    for (const variant of metadata.variants) if (!fs.existsSync(path.join(root, variant.src))) throw new Error(`Missing responsive image: ${variant.src}. Run python scripts/prepare-images.py.`);
  }
  const template = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  // Only this generated directory is replaced; authored content is never removed.
  fs.rmSync(target, {recursive: true, force: true});
  fs.mkdirSync(target, {recursive: true});
  for (const file of publicFiles) fs.copyFileSync(path.join(root, file), path.join(target, file));
  for (const directory of ['assets', 'locales']) fs.cpSync(path.join(root, directory), path.join(target, directory), {recursive: true});
  fs.mkdirSync(path.join(target, 'admin'));
  for (const file of adminFiles) fs.copyFileSync(path.join(root, 'admin', file), path.join(target, 'admin', file));
  fs.writeFileSync(path.join(target, 'admin', 'publication-template.json'), JSON.stringify({config, locales, images: require('../image-data.js')}));
  const commit = process.env.CF_PAGES_COMMIT_SHA;
  if (commit && !/^[a-f\d]{40}$/.test(commit)) throw new Error('Invalid CF_PAGES_COMMIT_SHA');
  fs.writeFileSync(path.join(target, 'admin', 'publication-baseline.js'), "'use strict';\nwindow.PUBLICATION_BASELINE = " + JSON.stringify(commit || null) + ';\n');
  // The editor must publish repository-relative paths, not storefront URL rewrites.
  fs.copyFileSync(path.join(root, 'site.config.js'), path.join(target, 'admin', 'site.config.js'));
  const adminHtml = fs.readFileSync(path.join(root, 'admin', 'index.html'), 'utf8')
    .replace('src="../site.config.js"', 'src="/admin/site.config.js"')
    .replace(/(src|href)="([^"?#]+\.(?:js|css))"/g, (_, attribute, asset) => `${attribute}="${path.posix.resolve('/admin/', asset)}"`);
  fs.writeFileSync(path.join(target, 'admin', 'index.html'), adminHtml);
  const robots = geoRules.robots || {};
  const disallow = [...(robots.disallowAdmin === false ? [] : ['/admin']), ...(robots.disallowPaths || [])];
  fs.writeFileSync(path.join(target, 'robots.txt'), ['User-agent: *', ...disallow.map(pathname => `Disallow: ${pathname}`), '', `Sitemap: ${robots.sitemapUrl || origin + '/sitemap.xml'}`, ''].join('\n'));
  if (geoRules.llms?.enabled !== false) {
    fs.writeFileSync(path.join(target, 'llms.txt'), llmsManifest(config, locales, articles));
    fs.writeFileSync(path.join(target, 'llms-full.txt'), llmsFullManifest(config, locales, articles));
  }
  config.media = Object.fromEntries(Object.entries(config.media).map(([key, value]) => [key, value.startsWith('assets/') ? '/' + value : value]));
  // Only the admin config and publication template retain unpublished story overrides.
  if (Array.isArray(geoRules.stories)) geoRules.stories = geoRules.stories.filter(story => story.status === 'published');
  fs.writeFileSync(path.join(target, 'site.config.js'), `'use strict';\nwindow.SITE_CONFIG = ${JSON.stringify(config, null, 2)};\n`);
  fs.writeFileSync(path.join(target, 'journal-data.js'), `'use strict';\nwindow.JOURNAL_ARTICLES = ${JSON.stringify(articles).replace(/</g, '\\u003c')};\n`);
  const urls = [];
  function writePage(pathname, html) {
    const directory = path.join(target, pathname);
    fs.mkdirSync(directory, {recursive: true});
    fs.writeFileSync(path.join(directory, 'index.html'), html);
    urls.push(origin + pathname);
  }
  for (const language of journal.languages) {
    const products = localizedProducts(config, locales, language);
    const renderer = productRenderer(config, locales, language);
    const home = search.home(language);
    let homepage = template.replace(/(<section\b[^>]*id="brand-journal"[^>]*>)[\s\S]*?<\/section>/, (_, start) => `${start}${journal.home(articles, language, locales[language].copy.journal)}</section>`);
    homepage = homepage.replace('<div class="product-grid" id="trending-products"></div>', `<div class="product-grid" id="trending-products">${config.featuredProducts.map(id => {
      const product = products.find(item => item.id === id);
      if (!product) throw new Error('Unknown featured product: ' + id);
      return `<article class="product-card"><a class="product-image-button" href="${productView.href(language, id)}"><img src="${journal.escape(config.media[product.image])}" alt="" ${images.attributes(config.media[product.image], '(max-width: 700px) 45vw, 300px')} loading="lazy"></a><div class="product-card-copy"><a class="product-title" href="${productView.href(language, id)}">${journal.escape(product.name)}</a><p class="product-summary">${journal.escape(product.summary)}</p></div></article>`;
    }).join('')}</div>`);
    homepage = search.metadata(footerLanguages(localizedShell(absoluteAssets(homepage), language, config, locales), language, home), {language, pathname: home, title: locales[language].meta.title.replaceAll('{brand}', config.brand.name), description: locales[language].meta.description, image: config.media.heroLifestyle, graph: search.faqGraph(locales[language].copy.faq.questions), config});
    writePage(home, homepage);

    for (const category of ['all', ...config.categoryIds]) {
      const pathname = catalog.href(language, category);
      const local = locales[language];
      const title = category === 'air' ? local.copy.catalog.airTitle : local.categories[category];
      const items = products.filter(product => category === 'all' || product.category === category);
      const graph = [
        {'@type': 'CollectionPage', name: title, url: origin + pathname},
        {'@type': 'ItemList', numberOfItems: items.length, itemListElement: items.map((product, index) => ({'@type': 'ListItem', position: index + 1, name: product.name, url: origin + productView.href(language, product.id)}))},
        search.breadcrumbs(language, [{name: title, path: pathname}]),
      ];
      const html = catalog.page(config, local, language, pathname, catalog.collection(config, local, language, category, images));
      const categoryDescription = local.copy.catalog.categoryDescriptions?.[category] || local.copy.catalog.description;
      writePage(pathname, search.metadata(html, {language, pathname, title: title + ' | ' + config.brand.name, description: categoryDescription, graph, config}));
    }
    const errorPath = (language === 'es' ? '/es' : '') + '/404.html';
    const errorHTML = catalog.page(config, locales[language], language, errorPath, catalog.error(locales[language], language), true)
      .replace(/<title>[^<]*<\/title>/, `<title>404 | ${journal.escape(config.brand.name)}</title>`);
    fs.writeFileSync(path.join(target, errorPath), errorHTML);

    for (const product of products) {
      const pathname = productView.href(language, product.id);
      const categoryCrumb = {name: locales[language].categories[product.category], path: catalog.href(language, product.category)};
      let html = documentPage(template, '', language, {bodyClass: 'is-product-page', pathname, title: product.name + ' | ' + config.brand.name, description: product.description, image: config.media[product.image], graph: search.productGraph(product, language, config, pathname, categoryCrumb)}, config, locales);
      html = html.replace('<main id="main"></main>', '')
        .replace(/<footer class="footer">[\s\S]*?<\/footer>/, '')
        .replace(/\s*<script src="\/inquiry\.js"[^>]*><\/script>/, '')
        .replace('<div id="product-page" class="pd-page" hidden></div>', `<div id="product-page" class="pd-page" data-product-id="${product.id}">${renderer.render(product)}</div>`)
        .replace('class="skip-link" href="#main"', 'class="skip-link" href="#product-main"');
      writePage(pathname, html);
    }

    for (const kind of ['about', 'contact']) {
      const copy = locales[language].copy.companyPages;
      const format = value => value.replaceAll('{brand}', config.brand.name).replaceAll('{contactEmail}', config.newsletter.contactEmail);
      const pathname = (language === 'es' ? '/es' : '') + '/' + kind + '/';
      const title = format(kind === 'about' ? locales[language].info.about.title : copy.contactTitle);
      const description = format(kind === 'about' ? locales[language].info.about.copy.split('\n\n')[0] : locales[language].info.support.copy);
      const aboutParts = format(locales[language].info.about.copy).split('\n\n');
      const sourceParagraphs = kind === 'about' ? aboutParts : [format(locales[language].info.support.copy), ...aboutParts];
      const paragraphs = sourceParagraphs.map(value => `<p>${journal.escape(value).replaceAll('\n', '<br>')}</p>`).join('');
      const categoryLinks = kind === 'contact' ? `<nav class="company-page-categories" aria-label="${journal.escape(copy.products)}"><a href="${catalog.href(language)}">${journal.escape(locales[language].categories.all)}</a>${config.categoryIds.map(id => `<a href="${catalog.href(language, id)}">${journal.escape(locales[language].categories[id])}</a>`).join('')}<a href="${journal.escape(copy.aboutHref)}">${journal.escape(format(locales[language].info.about.title))}</a></nav>` : '';
      const content = `<article class="company-page page-width"><h1>${journal.escape(title)}</h1><div class="company-page-copy">${paragraphs}${categoryLinks}<p><a href="mailto:${journal.escape(config.newsletter.contactEmail)}">${journal.escape(config.newsletter.contactEmail)}</a></p><p><a href="#inquiry">${journal.escape(copy.inquiry)}</a></p></div></article>`;
      writePage(pathname, documentPage(template, content, language, {bodyClass: 'company-document', pathname, title: title + ' | ' + config.brand.name, description, graph: [search.breadcrumbs(language, [{name: title, path: pathname}])]}, config, locales));
    }

    const copy = locales[language].copy.journal;
    const directory = path.join(target, language === 'es' ? 'es/stories' : 'stories');
    fs.mkdirSync(directory, {recursive: true});
    const archiveCrumb = {name: language === 'es' ? 'Artículos' : 'Stories', path: journal.href(language)};
    fs.writeFileSync(path.join(directory, 'index.html'), documentPage(template, journal.archive(articles, language, copy), language, {title: `${copy.archiveTitle} | ${config.brand.name}`, description: copy.archiveDescription, graph: [search.breadcrumbs(language, [archiveCrumb])]}, config, locales));
    urls.push(origin + journal.href(language));
    for (const item of articles) {
      const local = item.locales[language];
      fs.mkdirSync(path.join(directory, item.slug), {recursive: true});
      fs.writeFileSync(path.join(directory, item.slug, 'index.html'), documentPage(template, journal.article(item, articles, language, copy), language, {slug: item.slug, title: `${local.title} | ${config.brand.name}`, description: local.description, image: item.image, graph: search.articleGraph(item, language, journal.href(language, item.slug))}, config, locales));
      urls.push(origin + journal.href(language, item.slug));
    }
  }
  const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  if ((sitemap.match(/<\/urlset>/g) || []).length !== 1) throw new Error('Source sitemap requires one closing urlset tag');
  const sitemapRules = geoRules.sitemap || {};
  const sitemapUrls = urls.filter(url => {
    if ([origin + '/', origin + '/es/'].includes(url)) return true;
    const pathname = new URL(url).pathname;
    // The bilingual /products/ index is the all-products collection, not a detail page.
    if (/^\/(?:es\/)?(?:products\/$|collections\/)/.test(pathname)) return sitemapRules.includeCollections !== false;
    if (/^\/(?:es\/)?products\//.test(pathname)) return sitemapRules.includeProducts !== false;
    if (/\/stories\//.test(pathname)) return sitemapRules.includeStories !== false;
    return true;
  });
  const siteLastMod = {
    en: sourceLastMod(['site.config.js', 'locales/en.js', 'index.html']),
    es: sourceLastMod(['site.config.js', 'locales/es.js', 'index.html']),
  };
  const articleDateBySlug = new Map(articles.map(item => [item.slug, item.date]));
  const archiveLastMod = articles.length ? articles.map(item => item.date).sort().at(-1) : sourceLastMod(['content/stories.json']);
  const pageLastMod = url => {
    const pathname = new URL(url).pathname;
    const storyMatch = pathname.match(/^\/(?:es\/)?stories\/([^/]+)\/$/);
    if (storyMatch && articleDateBySlug.has(storyMatch[1])) return articleDateBySlug.get(storyMatch[1]);
    if (/^\/(?:es\/)?stories\/$/.test(pathname)) return archiveLastMod || '';
    return pathname.startsWith('/es/') ? (siteLastMod.es || siteLastMod.en) : siteLastMod.en;
  };
  const entries = sitemapUrls.filter(url => ![origin + '/', origin + '/es/'].includes(url)).map(url => {
    const english = new URL(url).pathname.replace(/^\/es/, '');
    const lastmod = pageLastMod(url);
    return `  <url><loc>${journal.escape(url)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}<xhtml:link rel="alternate" hreflang="en" href="${origin + english}" /><xhtml:link rel="alternate" hreflang="es" href="${origin + '/es' + english}" /><xhtml:link rel="alternate" hreflang="x-default" href="${origin + english}" /></url>`;
  }).join('\n');
  let builtSitemap = sitemap.replaceAll(origin + '/?lang=es', origin + '/es/');
  if (siteLastMod.en) builtSitemap = builtSitemap.replace(`<loc>${origin}/</loc>`, `<loc>${origin}/</loc>\n    <lastmod>${siteLastMod.en}</lastmod>`);
  if (siteLastMod.es || siteLastMod.en) builtSitemap = builtSitemap.replace(`<loc>${origin}/es/</loc>`, `<loc>${origin}/es/</loc>\n    <lastmod>${siteLastMod.es || siteLastMod.en}</lastmod>`);
  fs.writeFileSync(path.join(target, 'sitemap.xml'), builtSitemap.replace('</urlset>', entries + '\n</urlset>'));
  // Returning visitors must not combine a new page with cached runtime files.
  // Hash emitted bytes after configuration and journal data have been generated.
  const versions = new Map();
  for (const page of fs.readdirSync(target, {recursive: true}).filter(file => file.endsWith('.html'))) {
    const filename = path.join(target, page);
    const html = fs.readFileSync(filename, 'utf8').replace(/(<(?:script|link)\b[^>]*\b(?:src|href)=")([^"?#]+\.(?:js|css))(")/g, (tag, start, asset, end) => {
      if (!asset.startsWith('/') || asset.startsWith('//')) return tag;
      if (!versions.has(asset)) versions.set(asset, createHash('sha256').update(fs.readFileSync(path.join(target, asset))).digest('hex').slice(0, 12));
      return `${start}${asset}?v=${versions.get(asset)}${end}`;
    });
    fs.writeFileSync(filename, html);
  }
  return {outDir: target, publishedArticles: articles.length, articlePages: articles.length * 2, archivePages: 2, productPages: config.products.length * 2, collectionPages: (config.categoryIds.length + 1) * 2, errorPages: 2, companyPages: 4, homepages: 2};
}

if (require.main === module) console.log(JSON.stringify(build(), null, 2));
module.exports = {build, loadConfiguration, documentPage, imageFingerprint};
