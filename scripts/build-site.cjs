'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {createHash} = require('node:crypto');
const images = require('../image-assets.js');
const journal = require('../journal-core.js');
const root = path.resolve(__dirname, '..');
const publicFiles = ['index.html', 'styles.css', 'product-page.css', 'product-page.js', 'image-data.js', 'image-assets.js', 'app.js', 'slideshow.js', 'i18n.js', 'google-form.js', 'inquiry.js', 'factory-gallery.js', 'site.config.js', 'journal-core.js', 'journal.js', 'journal.css', 'robots.txt', 'sitemap.xml', 'CNAME', '.nojekyll'];
const origin = 'https://atohome.cn';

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

function localizedShell(html, language, config, locales, localizeCopy = true) {
  const local = locales[language];
  const values = {...config, ...local, technology: {images: config.technology.images.map((item, index) => ({...item, alt: local.technology.alts[index]}))}};
  function read(key) {
    const value = key.split('.').reduce((node, part) => node?.[part], values);
    if (typeof value !== 'string') throw new Error(`Missing build translation: ${language}.${key}`);
    return journal.escape(value.replaceAll('{brand}', config.brand.name).replaceAll('{contactEmail}', config.newsletter.contactEmail).replaceAll('{slideCount}', '04'));
  }
  // Homepage comments remain the runtime bindings for in-place language switching.
  let result = localizeCopy ? html.replace(/<!--copy:([^>]+)-->/g, (_, key) => read(key)) : html;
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
  return result.replace(`<option value="${language}"`, `<option selected value="${language}"`);
}

function documentPage(template, main, language, metadata, config, locales) {
  let html = template.replace(/<main id="main">[\s\S]*?<\/main>/, `<main id="main">${main}</main>`);
  html = html.replace('<body>', '<body class="journal-page">').replace('<html ', `<html lang="${language}" `);
  html = html.replace(/<title[^>]*>[\s\S]*?<\/title>/, `<title>${journal.escape(metadata.title)}</title>`);
  html = html.replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${journal.escape(metadata.description)}">`);
  html = html.replace(/\s*<link rel="preload" as="image"[^>]*>/g, '');
  html = html.replace(/\s*<script src="(?:slideshow|factory-gallery)\.js"[^>]*><\/script>/g, '');
  html = html.replace(/href="#(solutions|technology|factory-gallery|manufacturing)"/g, (_, id) => `href="/?lang=${language}#${id}"`);
  html = html.replace(/href="#"/g, `href="/?lang=${language}"`);
  html = html.replace(/(src|href)="(?!\/|#|https?:|mailto:)([^"?]+\.(?:js|css|svg|png|webp|woff2))"/g, '$1="/$2"');
  html = html.replace(/\s*<link rel="canonical"[^>]*>/g, '');
  const canonical = origin + journal.href(language, metadata.slug);
  const alternate = journal.languages.map(code => `<link rel="alternate" hreflang="${code}" href="${origin + journal.href(code, metadata.slug)}">`).join('\n  ');
  html = html.replace('</head>', `  <link rel="canonical" href="${canonical}">\n  ${alternate}\n  <meta property="og:type" content="${metadata.slug ? 'article' : 'website'}">\n  <meta property="og:title" content="${journal.escape(metadata.title)}">\n  <meta property="og:description" content="${journal.escape(metadata.description)}">\n  <meta property="og:url" content="${canonical}">${metadata.image ? `\n  <meta property="og:image" content="${origin}/${journal.escape(metadata.image)}">` : ''}\n</head>`);
  return localizedShell(html, language, config, locales);
}

function build({outDir = path.join(root, '_site'), data = JSON.parse(fs.readFileSync(path.join(root, 'content/stories.json'), 'utf8'))} = {}) {
  const target = path.resolve(outDir);
  const testRoot = path.join(root, 'artifacts') + path.sep;
  if (target !== path.join(root, '_site') && !target.startsWith(testRoot)) throw new Error('Build destination must be _site or a directory inside artifacts');
  const articles = journal.published(data);
  for (const item of articles) {
    const images = [item.image, ...journal.languages.flatMap(code => item.locales[code].blocks.filter(block => block.type === 'image').map(block => block.src))];
    for (const image of images) if (!fs.existsSync(path.join(root, image))) throw new Error(`Missing story image: ${image}`);
  }
  const {config, locales} = loadConfiguration();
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
  config.media = Object.fromEntries(Object.entries(config.media).map(([key, value]) => [key, value.startsWith('assets/') ? '/' + value : value]));
  fs.writeFileSync(path.join(target, 'site.config.js'), `'use strict';\nwindow.SITE_CONFIG = ${JSON.stringify(config, null, 2)};\n`);
  fs.writeFileSync(path.join(target, 'journal-data.js'), `'use strict';\nwindow.JOURNAL_ARTICLES = ${JSON.stringify(articles).replace(/</g, '\\u003c')};\n`);
  const homepage = template.replace(/(<section\b[^>]*id="brand-journal"[^>]*>)[\s\S]*?<\/section>/, (_, start) => `${start}${journal.home(articles, 'en', locales.en.copy.journal)}</section>`);
  fs.writeFileSync(path.join(target, 'index.html'), localizedShell(homepage, 'en', config, locales, false));
  const urls = [];
  for (const language of journal.languages) {
    const copy = locales[language].copy.journal;
    const directory = path.join(target, language === 'es' ? 'es/stories' : 'stories');
    fs.mkdirSync(directory, {recursive: true});
    fs.writeFileSync(path.join(directory, 'index.html'), documentPage(template, journal.archive(articles, language, copy), language, {title: `${copy.archiveTitle} | ${config.brand.name}`, description: copy.archiveDescription}, config, locales));
    urls.push(origin + journal.href(language));
    for (const item of articles) {
      const local = item.locales[language];
      fs.mkdirSync(path.join(directory, item.slug), {recursive: true});
      fs.writeFileSync(path.join(directory, item.slug, 'index.html'), documentPage(template, journal.article(item, articles, language, copy), language, {slug: item.slug, title: `${local.title} | ${config.brand.name}`, description: local.description, image: item.image}, config, locales));
      urls.push(origin + journal.href(language, item.slug));
    }
  }
  const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  if ((sitemap.match(/<\/urlset>/g) || []).length !== 1) throw new Error('Source sitemap requires one closing urlset tag');
  const entries = urls.map(url => {
    const english = new URL(url).pathname.replace(/^\/es/, '');
    return `  <url><loc>${journal.escape(url)}</loc><xhtml:link rel="alternate" hreflang="en" href="${origin + english}" /><xhtml:link rel="alternate" hreflang="es" href="${origin + '/es' + english}" /></url>`;
  }).join('\n');
  fs.writeFileSync(path.join(target, 'sitemap.xml'), sitemap.replace('</urlset>', entries + '\n</urlset>'));
  return {outDir: target, publishedArticles: articles.length, articlePages: articles.length * 2, archivePages: 2};
}

if (require.main === module) console.log(JSON.stringify(build(), null, 2));
module.exports = {build, loadConfiguration, documentPage, imageFingerprint};
