'use strict';

// This model owns editor validation. Storefront configuration remains the data source.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ConfigEditorModel = api;
})(typeof window === 'object' ? window : globalThis, () => {
  const languages = ['en', 'es'];
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const cloneValue = value => typeof structuredClone === 'function' ? structuredClone(value) : JSON.parse(JSON.stringify(value));
  const unsafeKeys = new Set(['__proto__', 'prototype', 'constructor', 'token', 'github']);
  function hasUnsafeKey(value) {
    if (!value || typeof value !== 'object') return false;
    for (const [key, item] of Object.entries(value)) {
      if (unsafeKeys.has(key) || hasUnsafeKey(item)) return true;
    }
    return false;
  }
  const get = (value, path) => path.split('.').reduce((node, key) => node?.[key], value);
  const tokenNames = value => [...String(value).matchAll(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g)].map(match => match[1]);
  const tokens = value => tokenNames(value).sort().join(',');
  const globalPlaceholders = ['brand', 'contactEmail', 'slideCount'];
  const contextualPlaceholders = {
    'copy.factoryGallery.showPhoto': ['index', 'title'],
    'copy.factoryGallery.photoCount': ['current', 'total'],
    'copy.factoryGallery.playVideo': ['title'],
  };
  function localizedPath(path) {
    return path.replace(/^locales\.(?:en|es)\./, '');
  }
  function allowedPlaceholders(path) {
    if (!path.startsWith('locales.')) return [];
    const localPath = localizedPath(path);
    return [...new Set([...globalPlaceholders, ...(contextualPlaceholders[localPath] || [])])];
  }
  function placeholderLabel(names) {
    return names.length ? names.map(name => '{' + name + '}').join('、') : '无';
  }
  const stableId = value => typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
  function address(value, remoteOnly = false) {
    if (typeof value !== 'string' || !value.trim() || /[\s\\\u0000-\u001f]/.test(value)) return false;
    if (/^https?:\/\//i.test(value)) {
      try { const url = new URL(value); return Boolean(url.hostname) && !url.username && !url.password; }
      catch { return false; }
    }
    return !remoteOnly && !/[:?#]/.test(value) && !value.startsWith('//') && !value.split('/').includes('..');
  }
  function create(baseline) {
    function fieldError(path, value, template = get(baseline, path)) {
      if (typeof template === 'string') {
        if (typeof value !== 'string') return '请填写文字。';
        if (template.trim() && !value.trim()) return '此项不能为空。';
        // Existing runtime placeholders are part of the field contract. The
        // global placeholders remain available even when a newer baseline
        // removed them from a particular sentence, which keeps old drafts
        // editable without allowing arbitrary template expressions.
        const allowed = [...new Set([...allowedPlaceholders(path), ...tokenNames(template)])];
        const valueNames = [...new Set(tokenNames(value))];
        const required = [...new Set(tokenNames(template))];
        const unknown = valueNames.filter(name => !allowed.includes(name));
        const missing = required.filter(name => !valueNames.includes(name));
        if (unknown.length) return '不支持占位符：' + placeholderLabel(unknown) + '。可用占位符：' + placeholderLabel(allowed) + '。';
        if (missing.length) return '请保留原有占位符：' + placeholderLabel(missing) + '。';
      }
      if (path.startsWith('config.media.') && !address(value)) return '请填写本地文件路径或完整的 HTTP(S) 地址。';
      if (/\.(name|label|value)$/.test(path) && /\.productText\./.test(path) && (typeof value !== 'string' || !value.trim())) return '此项不能为空。';
      if (/^config\.(newsletter|inquiry)\.endpoint$/.test(path) && !address(value, true)) return '请填写完整的 HTTP(S) 服务地址。';
      if (/\.timeoutMs$/.test(path) && (!Number.isInteger(value) || value <= 0)) return '超时必须为正整数毫秒。';
      if (path === 'config.defaultLanguage' && !languages.includes(value)) return '请选择 English 或 Español。';
      if (/^locales\.(en|es)\.meta\.language$/.test(path) && value !== path.split('.')[1]) return '语言标识不能更改。';
      if (path === 'config.newsletter.contactEmail' && (typeof value !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))) return '请填写有效邮箱。';
      if (path === 'config.format.currency' && (typeof value !== 'string' || !/^[A-Z]{3}$/.test(value))) return '请填写三位大写币种代码，例如 USD。';
      if (/^locales\.(en|es)\.format\.locale$/.test(path)) {
        try { if (typeof value !== 'string' || !Intl.getCanonicalLocales(value).length) return '请填写有效地区格式，例如 en-US。'; }
        catch { return '请填写有效地区格式，例如 en-US。'; }
      }
      return '';
    }
    function validate(snapshot) {
      const errors = [];
      const add = (path, message, fatal = false) => { if (!errors.some(error => error.path === path && error.message === message)) errors.push({path, message, fatal}); };
      function safeKeys(value, path = '') {
        if (!value || typeof value !== 'object') return;
        for (const [key, item] of Object.entries(value)) {
          if (['__proto__', 'prototype', 'constructor', 'token', 'github'].includes(key)) add(path + '.' + key, '备份不应包含凭证或特殊对象键。', true);
          safeKeys(item, path ? path + '.' + key : key);
        }
      }
      safeKeys(snapshot);
      if (!object(snapshot) || !object(snapshot.config) || !object(snapshot.locales) || !languages.every(lang => object(snapshot.locales[lang]))) {
        add('backup', '备份必须包含 config、locales.en 和 locales.es 对象。', true);
        return errors;
      }
      const {config, locales} = snapshot;
      for (const lang of languages) {
        for (const key of ['categories', 'productText']) if (!object(locales[lang][key])) add('locales.' + lang + '.' + key, '此项必须为对象。', true);
      }
      const dynamic = new Set(['config.products', 'config.media', 'config.categoryIds', 'config.featuredProducts', 'config.factoryGallery', 'config.geo.robots.disallowPaths', 'config.geo.stories', ...languages.flatMap(lang => ['categories', 'productText', 'copy.catalog.categoryDescriptions', 'copy.factoryGallery.photos', 'copy.factoryGallery.videos'].map(path => 'locales.' + lang + '.' + path))]);
      function shape(value, template, path) {
        if (dynamic.has(path)) return;
        if (Array.isArray(template)) {
          if (!Array.isArray(value)) return add(path, '此项必须为列表。', true);
          if (value.length !== template.length) add(path, '列表项数应为 ' + template.length + '。');
          value.forEach((item, i) => shape(item, template[i] ?? template[0], path + '.' + i));
        } else if (object(template)) {
          if (!object(value)) return add(path, '此项必须为对象。', true);
          for (const [key, item] of Object.entries(template)) shape(value[key], item, path + '.' + key);
        } else if (template !== null && typeof value !== typeof template) add(path, '字段类型不正确或字段缺失。', true);
        else { const message = fieldError(path, value, template); if (message) add(path, message); }
      }
      shape(config, baseline.config, 'config');
      for (const lang of languages) shape(locales[lang], baseline.locales[lang], 'locales.' + lang);
      const list = (value, path, nonempty = false) => {
        if (!Array.isArray(value)) { add(path, '此项必须为列表。', true); return []; }
        if (nonempty && !value.length) add(path, '至少保留一项。');
        return value;
      };
      const geoRobots = object(config.geo?.robots) ? config.geo.robots : {};
      list(geoRobots.disallowPaths, 'config.geo.robots.disallowPaths').forEach((path, index) => {
        if (typeof path !== 'string' || !path.trim() || !path.startsWith('/') || /[\r\n]/.test(path)) add('config.geo.robots.disallowPaths.' + index, '路径必须以 / 开头，且每行只能填写一条路径。');
      });
      if (typeof geoRobots.sitemapUrl === 'string') {
        try {
          const url = new URL(geoRobots.sitemapUrl);
          if (!['http:', 'https:'].includes(url.protocol)) add('config.geo.robots.sitemapUrl', 'sitemap 地址必须使用 HTTP 或 HTTPS。');
        } catch {
          add('config.geo.robots.sitemapUrl', '请输入有效的 sitemap 地址。');
        }
      }
      if (config.geo?.llms !== undefined) {
        if (!object(config.geo.llms)) add('config.geo.llms', 'llms.txt 配置必须为对象。', true);
        else {
          if (typeof config.geo.llms.enabled !== 'boolean') add('config.geo.llms.enabled', '请选择启用或停用 llms.txt。', true);
          if (typeof config.geo.llms.summary !== 'string' || !config.geo.llms.summary.trim()) add('config.geo.llms.summary', '请填写 llms.txt 品牌摘要。');
        }
      }
      const geoStories = config.geo?.stories === undefined ? [] : list(config.geo.stories, 'config.geo.stories');
      const storySlugs = new Set();
      geoStories.forEach((story, index) => {
        const prefix = 'config.geo.stories.' + index;
        if (!object(story)) return add(prefix, '文章必须为对象。', true);
        if (!stableId(story.slug) || storySlugs.has(story.slug)) add(prefix + '.slug', '文章 slug 必须为小写字母、数字和短横线，且不能重复。');
        storySlugs.add(story.slug);
        if (!['draft', 'published'].includes(story.status)) add(prefix + '.status', '文章状态必须为 draft 或 published。');
        if (!['craft', 'air', 'design'].includes(story.topic)) add(prefix + '.topic', '请选择有效文章主题（craft / air / design）。');
        if (story.status === 'published') {
          if (typeof story.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(story.date) || !Number.isFinite(Date.parse(story.date)) || new Date(story.date).toISOString().slice(0, 10) !== story.date) add(prefix + '.date', '发布日期格式应为 YYYY-MM-DD。');
          const img = typeof story.image === 'string' && Object.hasOwn(config.media || {}, story.image) ? config.media[story.image] : story.image;
          if (typeof img !== 'string' || !/^assets\/[a-zA-Z0-9/_-]+\.(?:webp|png|jpe?g|svg)$/.test(img)) add(prefix + '.image', '请选择有效的封面图片素材。');
          for (const lang of languages) {
            const local = story.locales?.[lang];
            if (!object(local)) { add(prefix + '.locales.' + lang, '请补全双语文章内容。', true); continue; }
            for (const key of ['title', 'description', 'imageAlt', 'author', 'body']) {
              if (typeof local[key] !== 'string' || !local[key].trim()) add(prefix + '.locales.' + lang + '.' + key, '已发布文章的此项不能为空。');
            }
          }
        }
      });
      const ids = (value, path) => {
        const items = list(value, path, true);
        items.forEach((id, i) => { if (!stableId(id) || items.indexOf(id) !== i) add(path + '.' + i, 'ID 必须有效且不重复。'); });
        return items;
      };
      const categories = ids(config.categoryIds, 'config.categoryIds');
      const media = object(config.media) ? config.media : {};
      if (!object(config.media)) add('config.media', '媒体库必须为对象。', true);
      for (const key of Object.keys(baseline.config.media)) if (!(key in media)) add('config.media.' + key, '不能移除站点正在使用的媒体引用。');
      for (const [key, value] of Object.entries(media)) {
        if (!/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(key)) add('config.media.' + key, '媒体 key 只能包含字母、数字、下划线和短横线。');
        const message = fieldError('config.media.' + key, value); if (message) add('config.media.' + key, message);
      }
      function reference(key, path, kind = 'image') {
        if (typeof key !== 'string' || !Object.hasOwn(media, key)) return add(path, '请选择媒体库中已存在的引用。');
        const value = media[key];
        const video = /\.(mp4|webm|mov)(?:[?#]|$)/i.test(value);
        const image = /\.(webp|png|jpe?g|gif|svg|avif|ico)(?:[?#]|$)/i.test(value);
        if (kind === 'video' && image || kind === 'image' && video) add(path, kind === 'video' ? '请选择视频文件引用。' : '请选择图片文件引用。');
      }
      const products = list(config.products, 'config.products');
      const productIds = products.map(item => item?.id);
      products.forEach((item, i) => {
        const path = 'config.products.' + i;
        if (!object(item)) return add(path, '商品必须为对象。', true);
        for (const key of ['id','category','image']) if (typeof item[key] !== 'string') add(path + '.' + key, '商品引用字段必须是文字。', true);
        if (!stableId(item.id) || productIds.indexOf(item.id) !== i) add(path + '.id', '商品 ID 必须有效且不重复。');
        if (!categories.includes(item.category)) add(path + '.category', '请选择已存在的分类。');
        reference(item.image, path + '.image');
        const detailImages = item.detailImages === undefined ? null : list(item.detailImages, path + '.detailImages');
        if (detailImages) detailImages.forEach((key, index) => reference(key, path + '.detailImages.' + index, 'image'));
        if (item.price === null && item.regular !== null) add(path + '.price', '填写原价时必须同时填写售价。');
        if ((item.rating === null) !== (item.reviews === null)) {
          add(path + (item.rating === null ? '.rating' : '.reviews'), '评分和评价数须同时填写或同时留空。');
        }
        for (const key of ['price', 'regular', 'rating', 'reviews']) {
          const value = item[key];
          if (value !== null && (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || key === 'rating' && value > 5 || key === 'reviews' && !Number.isInteger(value))) add(path + '.' + key, key === 'rating' ? '评分应为 0–5 或留空。' : '请填写非负数或留空；评价数需为整数。');
        }
        for (const lang of languages) {
          const text = locales[lang].productText?.[item.id], prefix = 'locales.' + lang + '.productText.' + item.id;
          if (!object(text)) { add(prefix, '请补全商品双语内容。', true); continue; }
          for (const key of ['name', 'badge', 'summary', 'description']) {
            if (typeof text[key] !== 'string' || key === 'name' && !text[key].trim()) add(prefix + '.' + key, '请填写商品文字；商品名不能为空。');
          }
          if (detailImages && detailImages.length) {
            const alts = list(text.detailImageAlts, prefix + '.detailImageAlts');
            if (alts.length !== detailImages.length) add(prefix + '.detailImageAlts', '详情图说明数量必须与详情图一致。');
            alts.forEach((alt, index) => { if (typeof alt !== 'string' || !alt.trim()) add(prefix + '.detailImageAlts.' + index, '请填写详情图说明文字。'); });
          } else if (text.detailImageAlts !== undefined && (!Array.isArray(text.detailImageAlts) || text.detailImageAlts.length)) {
            add(prefix + '.detailImageAlts', '未设置详情图时不应保留多余的详情图说明。');
          }
          list(text.features, prefix + '.features').forEach((feature, index) => { if (typeof feature !== 'string' || !feature.trim()) add(prefix + '.features.' + index, '产品特点不能为空。'); });
          const specifications = list(text.specifications, prefix + '.specifications');
          // product-view.metrics selects the same row indices in both languages using English labels.
          if (lang === 'en') {
            const labels = new Set(specifications.map(row => row?.label));
            if (labels.has('Applicable area')) {
              if (!labels.has('CADR')) add(prefix + '.specifications', item.id + ' 的英文概览规格缺少 CADR。');
              if (!labels.has('Net weight') && !labels.has('Net / gross weight')) add(prefix + '.specifications', item.id + ' 的英文概览规格需包含 Net weight 或 Net / gross weight。');
            }
          }
          specifications.forEach((spec, index) => {
            if (!object(spec)) return add(prefix + '.specifications.' + index, '规格必须为对象。', true);
            for (const key of ['label', 'value']) if (typeof spec?.[key] !== 'string' || !spec[key].trim()) add(prefix + '.specifications.' + index + '.' + key, '请填写规格名称及内容，或删除整行。');
          });
        }
      });
      const featured = list(config.featuredProducts, 'config.featuredProducts', true);
      featured.forEach((id, i) => { if (!productIds.includes(id) || featured.indexOf(id) !== i) add('config.featuredProducts.' + i, '推荐商品必须存在且不重复。'); });
      for (const lang of languages) {
        for (const id of ['all', 'favorites', ...categories]) if (typeof locales[lang].categories?.[id] !== 'string' || !locales[lang].categories[id].trim()) add('locales.' + lang + '.categories.' + id, '请填写分类名称。');
        const catDescs = locales[lang].copy?.catalog?.categoryDescriptions;
        if (catDescs !== undefined) {
          if (!object(catDescs)) add('locales.' + lang + '.copy.catalog.categoryDescriptions', '分类页描述必须为对象。', true);
          else {
            for (const id of ['all', ...categories]) if (typeof catDescs[id] !== 'string' || !catDescs[id].trim()) add('locales.' + lang + '.copy.catalog.categoryDescriptions.' + id, '请填写分类页描述。');
            for (const id of Object.keys(catDescs)) if (!['all', ...categories].includes(id)) add('locales.' + lang + '.copy.catalog.categoryDescriptions.' + id, '分类已不存在，请同步删除旧描述。');
          }
        }
        for (const id of Object.keys(locales[lang].categories || {})) if (!['all', 'favorites', ...categories].includes(id)) add('locales.' + lang + '.categories.' + id, '分类已不存在，请同步删除旧名称。');
        for (const id of Object.keys(locales[lang].productText || {})) if (!productIds.includes(id)) add('locales.' + lang + '.productText.' + id, '商品已不存在，请同步删除旧文案。');
        if (locales[lang].meta?.language !== lang) add('locales.' + lang + '.meta.language', '语言标识必须保持为 ' + lang + '。');
      }
      for (const [kind, fields] of [['photos', ['image']], ['videos', ['video', 'poster']]]) {
        const entries = list(config.factoryGallery?.[kind], 'config.factoryGallery.' + kind, true);
        if (kind === 'photos' && entries.length !== 9) add('config.factoryGallery.photos', '首页固定展示 9 张工厂图片。');
        if (kind === 'videos' && (entries.length < 3 || entries.length > 6)) add('config.factoryGallery.videos', '工厂视频应为 3–6 段。');
        entries.forEach((entry, i) => { if (!object(entry)) return add('config.factoryGallery.' + kind + '.' + i, '媒体项目必须为对象。', true);fields.forEach(key => reference(entry[key], 'config.factoryGallery.' + kind + '.' + i + '.' + key, key === 'video' ? 'video' : 'image')); });
        for (const lang of languages) {
          const texts = list(locales[lang].copy?.factoryGallery?.[kind], 'locales.' + lang + '.copy.factoryGallery.' + kind);
          if (texts.length !== entries.length) add('locales.' + lang + '.copy.factoryGallery.' + kind, '画廊文案数量必须与媒体项目一致。');
          texts.forEach((entry, i) => {
            const path = 'locales.' + lang + '.copy.factoryGallery.' + kind + '.' + i;
            if (!object(entry)) return add(path, '画廊文字必须为对象。', true);
            for (const key of ['title', 'alt']) if (typeof entry[key] !== 'string' || !entry[key].trim()) add(path + '.' + key, '请填写画廊文字。');
          });
        }
      }
      function parity(left, right, path) {
        if (Array.isArray(left)) {
          if (!Array.isArray(right) || left.length !== right.length) return add('locales.es.' + path, '两种语言的列表项数必须一致。');
          left.forEach((value, i) => parity(value, right[i], path + '.' + i));
        } else if (object(left)) {
          if (!object(right)) return add('locales.es.' + path, '两种语言的字段结构必须一致。');
          const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
          for (const key of keys) parity(left[key], right[key], path ? path + '.' + key : key);
        } else if (typeof left !== 'string' || typeof right !== 'string') add('locales.es.' + path, '语言资源的所有末级字段必须是文字。', true);
        else if (tokens(left) !== tokens(right)) add('locales.es.' + path, '两种语言的占位符必须一致。');
      }
      parity(locales.en, locales.es, '');
      if (config.inquiry?.endpoint !== config.newsletter?.endpoint) add('config.inquiry.endpoint', '两种表单必须使用相同服务地址。');
      return errors;
    }
    function migrate(snapshot) {
      if (!object(snapshot) || !object(snapshot.config) || !object(snapshot.locales) || !languages.every(lang => object(snapshot.locales[lang]))) {
        return {snapshot, migrated: false, added: []};
      }
      if (hasUnsafeKey(snapshot)) return {snapshot, migrated: false, added: []};
      const coreConfig = ['brand', 'format', 'media', 'products', 'categoryIds', 'featuredProducts', 'factoryGallery', 'newsletter', 'inquiry'];
      const coreLocale = ['meta', 'categories', 'productText', 'copy', 'info', 'format'];
      if (!coreConfig.every(key => Object.hasOwn(snapshot.config, key)) || !Array.isArray(snapshot.config.products) || !Array.isArray(snapshot.config.categoryIds) || !languages.every(lang => coreLocale.every(key => Object.hasOwn(snapshot.locales[lang], key)))) {
        return {snapshot, migrated: false, added: []};
      }
      const next = cloneValue(snapshot);
      const added = [];
      function fillMissing(target, template, path, skipKeys = new Set()) {
        if (!object(target) || !object(template)) return;
        for (const [key, item] of Object.entries(template)) {
          if (skipKeys.has(key)) continue;
          const full = path ? path + '.' + key : key;
          if (target[key] === undefined) {
            target[key] = cloneValue(item);
            added.push(full);
          } else if (object(target[key]) && object(item)) {
            fillMissing(target[key], item, full);
          }
        }
      }
      // Backfill additive schema fields introduced across v2 storefront updates without altering existing draft values.
      if (object(baseline.config?.geo)) {
        if (next.config.geo === undefined) {
          next.config.geo = cloneValue(baseline.config.geo);
          added.push('config.geo');
        } else if (object(next.config.geo)) {
          fillMissing(next.config.geo, baseline.config.geo, 'config.geo');
        }
      }
      const categories = next.config.categoryIds.filter(stableId);
      for (const lang of languages) {
        const copyNode = next.locales[lang]?.copy;
        const baseCopy = baseline.locales[lang]?.copy;
        if (!object(copyNode) || !object(baseCopy)) continue;
        if (object(baseCopy.catalog)) {
          if (copyNode.catalog === undefined) {
            const freshCatalog = cloneValue(baseCopy.catalog);
            delete freshCatalog.categoryDescriptions;
            copyNode.catalog = freshCatalog;
            added.push('locales.' + lang + '.copy.catalog');
          } else if (object(copyNode.catalog)) {
            fillMissing(copyNode.catalog, baseCopy.catalog, 'locales.' + lang + '.copy.catalog', new Set(['categoryDescriptions']));
          }
          if (object(copyNode.catalog) && object(baseCopy.catalog.categoryDescriptions)) {
            const fallback = typeof copyNode.catalog.description === 'string' && copyNode.catalog.description.trim() ? copyNode.catalog.description : (baseCopy.catalog.description || '');
            if (copyNode.catalog.categoryDescriptions === undefined) {
              const descriptions = {};
              for (const id of ['all', ...categories]) descriptions[id] = baseCopy.catalog.categoryDescriptions[id] || fallback;
              copyNode.catalog.categoryDescriptions = descriptions;
              added.push('locales.' + lang + '.copy.catalog.categoryDescriptions');
            } else if (object(copyNode.catalog.categoryDescriptions)) {
              for (const id of ['all', ...categories]) {
                if (copyNode.catalog.categoryDescriptions[id] === undefined && (baseCopy.catalog.categoryDescriptions[id] || fallback)) {
                  copyNode.catalog.categoryDescriptions[id] = baseCopy.catalog.categoryDescriptions[id] || fallback;
                  added.push('locales.' + lang + '.copy.catalog.categoryDescriptions.' + id);
                }
              }
            }
          }
        }
        if (object(baseCopy.companyPages)) {
          if (copyNode.companyPages === undefined) {
            copyNode.companyPages = cloneValue(baseCopy.companyPages);
            added.push('locales.' + lang + '.copy.companyPages');
          } else if (object(copyNode.companyPages)) {
            fillMissing(copyNode.companyPages, baseCopy.companyPages, 'locales.' + lang + '.copy.companyPages');
          }
        }
        if (object(copyNode.productPage) && object(baseCopy.productPage)) {
          fillMissing(copyNode.productPage, baseCopy.productPage, 'locales.' + lang + '.copy.productPage');
        }
        if (object(copyNode.hero?.controls) && object(baseCopy.hero?.controls)) {
          fillMissing(copyNode.hero.controls, baseCopy.hero.controls, 'locales.' + lang + '.copy.hero.controls');
        }
      }
      return {snapshot: added.length ? next : snapshot, migrated: added.length > 0, added};
    }
    return {fieldError, validate, migrate, canRestore: snapshot => !validate(snapshot).some(error => error.fatal)};
  }
  return {create, address, tokens, tokenNames, allowedPlaceholders, stableId};
});
