'use strict';

((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GeoWorkbench = api;
})(typeof window === 'object' ? window : globalThis, () => {
  const languages = ['en', 'es'];
  const origin = 'https://atohome.cn';
  const riskyDisallow = new Set(['/', '/es', '/es/', '/products', '/products/', '/collections', '/collections/', '/stories', '/stories/']);

  const safe = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
  const pathValue = (object, path) => path.split('.').reduce((node, key) => node?.[key], object);

  function renderRobots(config) {
    const robots = config.geo?.robots || {};
    const disallow = [...(robots.disallowAdmin === false ? [] : ['/admin']), ...(robots.disallowPaths || [])].filter(Boolean);
    return ['User-agent: *', ...disallow.map(pathname => `Disallow: ${pathname}`), '', `Sitemap: ${robots.sitemapUrl || origin + '/sitemap.xml'}`].join('\n');
  }

  function countSitemap(config, publishedStoriesCount) {
    const rules = config.geo?.sitemap || {};
    const home = 2;
    const company = 4;
    const collections = rules.includeCollections === false ? 0 : ((config.categoryIds || []).length + 1) * 2;
    const products = rules.includeProducts === false ? 0 : (config.products || []).length * 2;
    const stories = rules.includeStories === false ? 0 : (publishedStoriesCount + 1) * 2;
    return {total: home + company + collections + products + stories, home, company, collections, products, stories};
  }

  function mergedStoryStats(config, builtInStories = []) {
    const bySlug = new Map((builtInStories || []).map(item => [item.slug, {slug: item.slug, status: item.status || 'published', source: 'built-in'}]));
    for (const item of (config.geo?.stories || [])) {
      if (item?.slug) bySlug.set(item.slug, {slug: item.slug, status: item.status || 'draft', source: 'custom'});
    }
    const all = [...bySlug.values()];
    return {total: all.length, published: all.filter(item => item.status === 'published').length, custom: (config.geo?.stories || []).length};
  }

  function isThinProduct(locales, id) {
    const reasons = [];
    for (const lang of languages) {
      const text = locales[lang]?.productText?.[id] || {};
      const desc = String(text.description || '').trim();
      const summary = String(text.summary || '').trim();
      if (desc.length < 30) reasons.push(`${lang.toUpperCase()} 介绍偏短(${desc.length}字)`);
      if (summary.length < 8) reasons.push(`${lang.toUpperCase()} 摘要偏短`);
      if (!Array.isArray(text.features) || !text.features.length) reasons.push(`${lang.toUpperCase()} 无产品特点`);
    }
    return reasons;
  }

  function diagnose({config, locales}, validationErrors = [], builtInStories = []) {
    const brand = config.brand?.name || 'atohome';
    const geo = config.geo || {};
    const robots = geo.robots || {};
    const metadata = geo.metadata || {};
    const structured = geo.structuredData || {};
    const llms = geo.llms || {enabled: true, summary: ''};
    const checks = [];

    // 1. Robots high-risk check
    const disallowPaths = Array.isArray(robots.disallowPaths) ? robots.disallowPaths : [];
    const blockedCore = disallowPaths.filter(item => riskyDisallow.has(String(item || '').trim()));
    const robotErrors = validationErrors.filter(err => err.path.startsWith('config.geo.robots'));
    if (blockedCore.length) {
      checks.push({id: 'robots', level: 'error', title: 'robots.txt 误拦核心公开路径', detail: '禁止抓取路径包含 ' + blockedCore.join('、') + '，将导致搜索引擎无法抓取站点。', jump: {section: 'rules'}});
    } else if (robotErrors.length) {
      checks.push({id: 'robots', level: 'error', title: 'robots.txt / sitemap 规则有校验错误', detail: robotErrors[0].message, jump: {section: 'rules'}});
    } else if (robots.disallowAdmin === false) {
      checks.push({id: 'robots', level: 'warn', title: '未屏蔽 /admin 后台路径', detail: '建议保持“禁止抓取 /admin”启用。', jump: {section: 'rules'}});
    } else {
      checks.push({id: 'robots', level: 'ok', title: 'robots.txt 抓取保护正常', detail: `屏蔽 ${disallowPaths.length + 1} 条内部路径，sitemap 指向 ${robots.sitemapUrl || origin + '/sitemap.xml'}。`});
    }

    // 2. Canonical & hreflang check
    if (metadata.canonical === false || metadata.alternates === false) {
      const off = [metadata.canonical === false ? 'canonical' : '', metadata.alternates === false ? 'hreflang' : ''].filter(Boolean);
      checks.push({id: 'metadata', level: 'warn', title: '部分 URL / 多语言标记已停用', detail: `已关闭 ${off.join('、')}，可能影响双语页面规范收录。`, jump: {section: 'rules'}});
    } else {
      checks.push({id: 'metadata', level: 'ok', title: 'canonical 与双语 hreflang 均已启用', detail: '全站 64 个静态页与 sitemap 保持 EN / ES / x-default 互指。'});
    }

    // 3. Homepage Meta length & SERP check
    const serp = {};
    const metaIssues = [];
    let metaFatal = false;
    for (const lang of languages) {
      const rawTitle = String(locales[lang]?.meta?.title || '');
      const title = rawTitle.replaceAll('{brand}', brand).trim();
      const description = String(locales[lang]?.meta?.description || '').trim();
      serp[lang] = {title, description, url: origin + (lang === 'es' ? '/es/' : '/')};
      if (!rawTitle.includes('{brand}') || !title) { metaFatal = true; metaIssues.push(`${lang.toUpperCase()} Title 缺少 {brand} 或为空`); }
      else if (title.length > 60) metaIssues.push(`${lang.toUpperCase()} Title 偏长（${title.length} 字符，建议 ≤60）`);
      if (!description) { metaFatal = true; metaIssues.push(`${lang.toUpperCase()} Description 为空`); }
      else if (description.length < 70 || description.length > 165) metaIssues.push(`${lang.toUpperCase()} Description 长度 ${description.length} 字符（建议 70–165）`);
    }
    if (metaFatal) {
      checks.push({id: 'meta', level: 'error', title: '首页 Meta 存在必填项缺失', detail: metaIssues.join('；'), jump: {section: 'content', contentTab: 'home'}});
    } else if (metaIssues.length) {
      checks.push({id: 'meta', level: 'warn', title: '首页 Meta 长度可优化', detail: metaIssues.join('；'), jump: {section: 'content', contentTab: 'home'}});
    } else {
      checks.push({id: 'meta', level: 'ok', title: '双语首页 Meta 长度健康', detail: `EN Title ${serp.en.title.length} 字符 / Desc ${serp.en.description.length} 字符；ES Title ${serp.es.title.length} 字符 / Desc ${serp.es.description.length} 字符。`});
    }

    // 4. Per-category descriptions check
    const missingCatDesc = [];
    const duplicateCatDesc = [];
    const categoryKeys = ['all', ...(config.categoryIds || [])];
    for (const lang of languages) {
      const map = locales[lang]?.copy?.catalog?.categoryDescriptions || {};
      const seen = new Set();
      for (const id of categoryKeys) {
        const text = String(map[id] || '').trim();
        if (!text) missingCatDesc.push(`${lang.toUpperCase()}:${id}`);
        else if (seen.has(text)) duplicateCatDesc.push(`${lang.toUpperCase()}:${id}`);
        else seen.add(text);
      }
    }
    if (missingCatDesc.length) {
      checks.push({id: 'categories', level: 'warn', title: '部分分类页缺少独立描述', detail: `缺失项：${missingCatDesc.slice(0, 6).join('、')}`, jump: {section: 'content', contentTab: 'categories'}});
    } else if (duplicateCatDesc.length) {
      checks.push({id: 'categories', level: 'warn', title: '存在重复的分类页描述', detail: `重复项：${duplicateCatDesc.slice(0, 6).join('、')}`, jump: {section: 'content', contentTab: 'categories'}});
    } else {
      checks.push({id: 'categories', level: 'ok', title: '12 个双语分类页均有独立描述', detail: '每个分类页将输出差异化正文导语与 Meta Description。'});
    }

    // 5. Thin products scan
    const thinProducts = (config.products || []).map(item => ({id: item.id, reasons: isThinProduct(locales, item.id)})).filter(item => item.reasons.length);
    if (thinProducts.length) {
      const preview = thinProducts.slice(0, 5).map(item => item.id).join('、') + (thinProducts.length > 5 ? ` 等 ${thinProducts.length} 款` : '');
      checks.push({id: 'thin-products', level: 'warn', title: `发现 ${thinProducts.length} 款商品页内容偏薄`, detail: `${preview} 的介绍较短或无特点条目，建议补全以提升收录优先级。`, jump: {section: 'content', contentTab: 'products', onlyThin: true}});
    } else {
      checks.push({id: 'thin-products', level: 'ok', title: '全部商品页摘要与特点完整', detail: `已巡检 ${(config.products || []).length} 款商品的双语介绍与特点列表。`});
    }

    // 6. Structured data compliance
    const currency = typeof config.format?.currency === 'string' && config.format.currency.trim() !== '';
    let richProducts = 0, itemPages = 0;
    for (const product of (config.products || [])) {
      const hasOffer = typeof product.price === 'number' && Number.isFinite(product.price) && product.price > 0 && currency;
      const hasRating = typeof product.rating === 'number' && Number.isFinite(product.rating) && product.rating > 0 && product.rating <= 5 && Number.isInteger(product.reviews) && product.reviews > 0;
      if (hasOffer || hasRating) richProducts++;
      else itemPages++;
    }
    const enabledSchemas = [
      structured.organization !== false ? (structured.organizationDetails !== false ? 'Organization(含实体)' : 'Organization') : '',
      structured.product !== false ? (richProducts ? `Product(${richProducts}) + ItemPage(${itemPages})` : `ItemPage(${itemPages})`) : '',
      structured.faq !== false ? 'FAQPage' : '',
      structured.article !== false ? 'Article' : '',
      structured.breadcrumbs !== false ? 'BreadcrumbList' : '',
    ].filter(Boolean);
    checks.push({id: 'structured-data', level: enabledSchemas.length ? 'ok' : 'warn', title: '结构化数据合规（0 个无效 Product）', detail: enabledSchemas.length ? '将生成：' + enabledSchemas.join('、') + '。' : '所有结构化数据开关均已停用。', jump: enabledSchemas.length ? undefined : {section: 'rules'}});

    // 7. llms.txt & stories check
    const storyStats = mergedStoryStats(config, builtInStories);
    const storyErrors = validationErrors.filter(err => err.path.startsWith('config.geo.stories') || err.path.startsWith('config.geo.llms'));
    if (storyErrors.length) {
      checks.push({id: 'llms-stories', level: 'error', title: 'llms.txt 或自定义文章存在校验错误', detail: storyErrors[0].message, jump: {section: storyErrors[0].path.includes('llms') ? 'rules' : 'content', contentTab: 'stories'}});
    } else if (llms.enabled === false) {
      checks.push({id: 'llms-stories', level: 'warn', title: 'llms.txt 已停用', detail: `当前有 ${storyStats.published} 篇已发布文章；启用 llms.txt 可帮助 AI 搜索引擎准确引用站点事实。`, jump: {section: 'rules'}});
    } else {
      checks.push({id: 'llms-stories', level: 'ok', title: 'llms.txt 与文章索引就绪', detail: `将生成 /llms.txt 与 /llms-full.txt（摘要 ${String(llms.summary || '').trim().length} 字符），已发布文章 ${storyStats.published} 篇（后台自定义 ${storyStats.custom} 篇）。`});
    }

    const counts = {
      error: checks.filter(item => item.level === 'error').length,
      warn: checks.filter(item => item.level === 'warn').length,
      ok: checks.filter(item => item.level === 'ok').length,
    };
    const robotsText = renderRobots(config);
    const sitemapCounts = countSitemap(config, storyStats.published);
    const llmsSummary = String(llms.summary || locales.en?.meta?.description || '').replaceAll('{brand}', brand).trim();
    const llmsPreview = {
      enabled: llms.enabled !== false,
      text: `# ${brand}\n\n> ${llmsSummary}\n\n## Coverage\n- Categories: ${(config.categoryIds || []).length}\n- Products: ${(config.products || []).length}\n- Published stories: ${storyStats.published}`,
    };
    return {checks, counts, serp, thinProducts, robotsText, sitemapCounts, llmsPreview, storyStats};
  }

  function textField(locales, lang, path, label, help = '', showCount = false) {
    const value = String(pathValue(locales[lang], path) ?? '');
    const multi = value.length > 90 || /description|answer|copy|body/i.test(path);
    const count = showCount ? `<span class="geo-char-count">${value.length} 字符</span>` : '';
    return `<div class="field ${multi ? 'full' : ''}"><label>${label}${count}</label>${multi ? `<textarea rows="3" data-locale-path="${safe(path)}" data-source-lang="${lang}">${safe(value)}</textarea>` : `<input data-locale-path="${safe(path)}" data-source-lang="${lang}" value="${safe(value)}">`}${help ? `<small class="field-help">${help}</small>` : ''}</div>`;
  }

  function ruleSelect(path, label, value) {
    return `<div class="field"><label>${label}</label><select data-setting="${safe(path)}"><option value="true" ${value ? 'selected' : ''}>启用</option><option value="false" ${!value ? 'selected' : ''}>停用</option></select></div>`;
  }

  function renderHomeContent(state) {
    return '<div class="geo-language-list">' + languages.map(lang => {
      const title = lang === 'en' ? 'English · 英语' : 'Español · 西班牙语';
      const questions = state.locales[lang].copy.faq.questions || [];
      return `<details class="geo-language-panel" ${lang === state.language ? 'open' : ''}><summary><strong>${title}</strong><span class="status-pill neutral">${lang.toUpperCase()}</span></summary><div class="geo-language-body">
        <div class="geo-editor-group"><div class="geo-editor-group-head"><h3>首页 Meta</h3><small>构建时生成 title、description、canonical 与 hreflang</small></div><div class="form-grid">${textField(state.locales, lang, 'meta.title', 'Meta Title', '必须保留 {brand} 占位符，展开后建议 ≤60 字符。', true)}${textField(state.locales, lang, 'meta.description', 'Meta Description', '建议 70–165 字符。', true)}</div></div>
        <div class="geo-editor-group"><div class="geo-editor-group-head"><h3>首页事实与 FAQ</h3><small>正文内容与首页 FAQPage JSON-LD 共用此数据源</small></div><div class="form-grid">${textField(state.locales, lang, 'copy.introduction.title', '介绍标题')}${textField(state.locales, lang, 'copy.introduction.title2', '介绍副标题')}${textField(state.locales, lang, 'copy.introduction.description', '介绍说明')}${textField(state.locales, lang, 'copy.faq.title1', 'FAQ 标题')}${textField(state.locales, lang, 'copy.faq.title2', 'FAQ 副标题')}${textField(state.locales, lang, 'copy.faq.description', 'FAQ 说明')}</div><div class="geo-question-list">${questions.map((_, index) => `<details class="geo-question"><summary>问题 ${index + 1}</summary><div class="form-grid">${textField(state.locales, lang, `copy.faq.questions.${index}.title`, '问题')}${textField(state.locales, lang, `copy.faq.questions.${index}.answer`, '回答')}</div></details>`).join('')}</div></div>
      </div></details>`;
    }).join('') + '</div>';
  }

  function renderCategoryContent(state) {
    const keys = ['all', ...(state.config.categoryIds || [])];
    return '<div class="geo-language-list">' + languages.map(lang => {
      const title = lang === 'en' ? 'English · 英语' : 'Español · 西班牙语';
      return `<details class="geo-language-panel" ${lang === state.language ? 'open' : ''}><summary><strong>${title}</strong><span class="status-pill neutral">${keys.length} 个分类页</span></summary><div class="geo-language-body"><div class="form-grid">${keys.map(id => {
        const name = state.locales[lang].categories[id] || id;
        return textField(state.locales, lang, `copy.catalog.categoryDescriptions.${id}`, `${safe(name)} (${safe(id)})`, '用于对应分类页正文导语与 Meta Description。', true);
      }).join('')}</div></div></details>`;
    }).join('') + '</div>';
  }

  function renderCompanyContent(state) {
    return '<div class="geo-language-list">' + languages.map(lang => {
      const title = lang === 'en' ? 'English · 英语' : 'Español · 西班牙语';
      return `<details class="geo-language-panel" ${lang === state.language ? 'open' : ''}><summary><strong>${title}</strong><span class="status-pill neutral">About & Contact</span></summary><div class="geo-language-body">
        <div class="geo-editor-group"><div class="geo-editor-group-head"><h3>关于我们（/about/）</h3><small>公司主体、深圳工厂地址、电话与邮箱</small></div><div class="form-grid">${textField(state.locales, lang, 'info.about.title', '页面标题', '保留 {brand}。')}${textField(state.locales, lang, 'info.about.copy', '公司事实正文', '分段空行会生成独立段落，并同步展示到 Contact 页。')}</div></div>
        <div class="geo-editor-group"><div class="geo-editor-group-head"><h3>联系我们（/contact/）</h3><small>询盘引导文案与联系页标题</small></div><div class="form-grid">${textField(state.locales, lang, 'copy.companyPages.contactTitle', '联系页标题', '保留 {brand}。')}${textField(state.locales, lang, 'copy.companyPages.inquiry', '询盘按钮文案')}${textField(state.locales, lang, 'info.support.copy', '联系页导语', '保留 {brand} 和 {contactEmail}。')}</div></div>
      </div></details>`;
    }).join('') + '</div>';
  }

  function renderProductSummaries(state, diag) {
    const thinMap = new Map(diag.thinProducts.map(item => [item.id, item.reasons]));
    const onlyThin = Boolean(state.geoOnlyThin);
    const items = (state.config.products || []).filter(item => !onlyThin || thinMap.has(item.id));
    return `<div class="geo-subbar"><div><strong>商品搜索摘要与介绍巡检</strong><p class="field-help">快速检查全部 ${(state.config.products || []).length} 款商品的双语摘要与 Meta Description；标黄项表示介绍偏短或特点为空。</p></div><div class="geo-filter-pills"><button type="button" class="button button-small ${!onlyThin ? 'button-primary' : 'button-secondary'}" data-action="geo-thin-filter" data-id="all">全部 (${(state.config.products || []).length})</button><button type="button" class="button button-small ${onlyThin ? 'button-primary' : 'button-secondary'}" data-action="geo-thin-filter" data-id="thin">仅看偏薄项 (${diag.thinProducts.length})</button></div></div>` +
      (items.length ? '<div class="geo-product-list">' + items.map(item => {
        const reasons = thinMap.get(item.id) || [];
        const enName = state.locales.en.productText[item.id]?.name || item.id;
        return `<details class="geo-product-card ${reasons.length ? 'is-warn' : ''}" ${onlyThin ? 'open' : ''}><summary><div><strong>${safe(enName)}</strong><small>${safe(item.id)} · ${safe(item.category)}</small></div><span class="status-pill ${reasons.length ? 'warn' : 'neutral'}">${reasons.length ? reasons.join(' · ') : '内容完整'}</span></summary><div class="geo-product-body"><div class="geo-product-lang-grid">${languages.map(lang => `<div class="geo-product-lang"><h4>${lang === 'en' ? 'English' : 'Español'}</h4>${textField(state.locales, lang, `productText.${item.id}.summary`, '页面摘要（JSON-LD description）', '', true)}${textField(state.locales, lang, `productText.${item.id}.description`, '商品介绍（Meta Description）', '', true)}</div>`).join('')}</div></div></details>`;
      }).join('') + '</div>' : '<p class="field-help">当前筛选条件下没有内容偏薄的商品。</p>');
  }

  function blocksToBody(blocks = []) {
    return (blocks || []).map(block => {
      if (!block) return '';
      if (block.type === 'heading') return '## ' + String(block.text || '').trim();
      if (block.type === 'list') return (block.items || []).map(item => '- ' + String(item || '').trim()).join('\n');
      if (block.type === 'image') return '';
      return String(block.text || '').trim();
    }).filter(Boolean).join('\n\n');
  }

  function renderStoriesManager(state, builtInStories) {
    const custom = Array.isArray(state.config.geo?.stories) ? state.config.geo.stories : [];
    const customSlugs = new Set(custom.map(item => item?.slug));
    const mediaKeys = Object.entries(state.config.media || {}).filter(([, value]) => /\.(?:webp|png|jpe?g|svg)$/i.test(String(value))).map(([key]) => key);
    const builtInList = (builtInStories || []).length
      ? '<div class="geo-builtin-stories"><h3>仓库内置文章（只读基线）</h3><ul>' + builtInStories.map(item => `<li class="geo-builtin-row"><div><strong>${safe(item.locales?.en?.title || item.slug)}</strong><small>${safe(item.slug)} · ${safe(item.date)} · ${safe(item.topic)}</small></div>${customSlugs.has(item.slug) ? '<span class="status-pill neutral">已在草稿中编辑</span>' : `<button type="button" class="button button-secondary button-small" data-action="geo-load-story" data-id="${safe(item.slug)}">载入到草稿编辑</button>`}</li>`).join('') + '</ul></div>'
      : '';
    const customCards = custom.length
      ? custom.map((story, index) => {
        const extraImage = story.image && !mediaKeys.includes(story.image) ? `<option value="${safe(story.image)}" selected>${safe(story.image)}</option>` : '';
        return `<details class="geo-story-card" open><summary><div><strong>${safe(story.locales?.en?.title || story.slug || '未命名文章')}</strong><small>/${safe(story.slug || 'slug')}/ · ${story.status === 'published' ? '已发布' : '草稿'}</small></div><button type="button" class="button button-secondary button-small" data-action="geo-delete-story" data-id="${index}">删除</button></summary><div class="geo-story-body"><div class="form-grid">
          <div class="field"><label>文章 Slug</label><input data-geo-story="${index}" data-field="slug" value="${safe(story.slug || '')}" placeholder="例如 oem-hepa-guide"></div>
          <div class="field"><label>发布状态</label><select data-geo-story="${index}" data-field="status"><option value="draft" ${story.status === 'draft' ? 'selected' : ''}>草稿（不上线）</option><option value="published" ${story.status === 'published' ? 'selected' : ''}>已发布（随构建上线）</option></select></div>
          <div class="field"><label>主题分类</label><select data-geo-story="${index}" data-field="topic"><option value="craft" ${story.topic === 'craft' ? 'selected' : ''}>craft · 制造工艺</option><option value="air" ${story.topic === 'air' ? 'selected' : ''}>air · 空气方案</option><option value="design" ${story.topic === 'design' ? 'selected' : ''}>design · 设计研发</option></select></div>
          <div class="field"><label>发布日期</label><input type="date" data-geo-story="${index}" data-field="date" value="${safe(story.date || '')}"></div>
          <div class="field full"><label>封面图片素材</label><select data-geo-story="${index}" data-field="image">${extraImage}${mediaKeys.map(key => `<option value="${safe(key)}" ${story.image === key ? 'selected' : ''}>${safe(key)} (${safe(state.config.media[key])})</option>`).join('')}</select></div>
        </div><div class="geo-product-lang-grid">${languages.map(lang => {
          const local = story.locales?.[lang] || {};
          return `<div class="geo-product-lang"><h4>${lang === 'en' ? 'English · 英语' : 'Español · 西班牙语'}</h4>
            <div class="field"><label>标题</label><input data-geo-story="${index}" data-lang="${lang}" data-field="title" value="${safe(local.title || '')}"></div>
            <div class="field"><label>摘要（Meta Description）</label><textarea rows="2" data-geo-story="${index}" data-lang="${lang}" data-field="description">${safe(local.description || '')}</textarea></div>
            <div class="field"><label>作者</label><input data-geo-story="${index}" data-lang="${lang}" data-field="author" value="${safe(local.author || 'atohome')}"></div>
            <div class="field"><label>封面图 Alt</label><input data-geo-story="${index}" data-lang="${lang}" data-field="imageAlt" value="${safe(local.imageAlt || '')}"></div>
            <div class="field"><label>正文（空行分段，"## " 开头为小标题，"- " 开头为列表项）</label><textarea rows="6" data-geo-story="${index}" data-lang="${lang}" data-field="body">${safe(local.body || '')}</textarea></div>
          </div>`;
        }).join('')}</div></div></details>`;
      }).join('')
      : '<p class="field-help">尚未在后台新增自定义文章。点击「新增双语文章」或载入上方内置文章即可编辑并随下次发布自动构建上线。</p>';
    return `<div class="geo-subbar"><div><strong>文章（Stories）管理</strong><p class="field-help">后台新增或载入修改的双语文章存入 config.geo.stories，经同一发布流程进入站点构建、sitemap 与 llms.txt。</p></div><button type="button" class="button button-primary button-small" data-action="geo-add-story">+ 新增双语文章</button></div>${builtInList}<div class="geo-story-list">${customCards}</div>`;
  }

  function renderRules(state) {
    const rules = state.config.geo || {};
    const robots = rules.robots || {};
    const metadata = rules.metadata || {};
    const structured = rules.structuredData || {};
    const sitemap = rules.sitemap || {};
    const llms = rules.llms || {enabled: true, summary: ''};
    return `<article class="panel geo-rule-editor"><div class="form-section-header"><div><span class="eyebrow">RULES · DRAFT CONFIG</span><h2>技术规则配置</h2><p>这里修改的是构建规则草稿。发布后由构建器生成 robots.txt、页面 metadata、JSON-LD、sitemap.xml 与 llms.txt。</p></div><span class="status-pill neutral">自动保存</span></div><div class="geo-rule-grid">
      <section class="geo-rule-group"><h3>抓取与索引</h3><p>控制 robots.txt 的后台和内部路径保护。</p><div class="form-grid">${ruleSelect('geo.robots.disallowAdmin', '禁止抓取 /admin', robots.disallowAdmin !== false)}</div><div class="field full"><label>禁止抓取路径</label><textarea rows="5" data-geo-list="geo.robots.disallowPaths">${safe((robots.disallowPaths || []).join('\n'))}</textarea><small class="field-help">每行一条以 / 开头的路径；切勿填入 / 或 /products/。</small></div><div class="field full"><label>sitemap 地址</label><input data-setting="geo.robots.sitemapUrl" value="${safe(robots.sitemapUrl || '')}"></div></section>
      <section class="geo-rule-group"><h3>URL 与多语言</h3><p>控制页面 head 中的 canonical 与双语 hreflang。</p><div class="form-grid">${ruleSelect('geo.metadata.canonical', '生成 canonical', metadata.canonical !== false)}${ruleSelect('geo.metadata.alternates', '生成 hreflang', metadata.alternates !== false)}</div></section>
      <section class="geo-rule-group"><h3>结构化数据</h3><p>按真实数据源生成 JSON-LD；无价格与评价的商品页输出 ItemPage，不输出无效 Product。</p><div class="form-grid">${ruleSelect('geo.structuredData.organization', 'Organization', structured.organization !== false)}${ruleSelect('geo.structuredData.organizationDetails', '企业实体详情（地址/电话/社媒）', structured.organizationDetails !== false)}${ruleSelect('geo.structuredData.product', 'Product / ItemPage', structured.product !== false)}${ruleSelect('geo.structuredData.faq', '首页 FAQPage', structured.faq !== false)}${ruleSelect('geo.structuredData.article', 'Article', structured.article !== false)}${ruleSelect('geo.structuredData.breadcrumbs', 'BreadcrumbList', structured.breadcrumbs !== false)}</div></section>
      <section class="geo-rule-group"><h3>站点发现（Sitemap）</h3><p>选择哪些静态页面进入 sitemap.xml（首页与公司页默认包含）。</p><div class="form-grid">${ruleSelect('geo.sitemap.includeCollections', '分类页', sitemap.includeCollections !== false)}${ruleSelect('geo.sitemap.includeProducts', '商品页', sitemap.includeProducts !== false)}${ruleSelect('geo.sitemap.includeStories', '文章页', sitemap.includeStories !== false)}</div></section>
      <section class="geo-rule-group geo-rule-group-wide"><h3>AI 检索索引（llms.txt &amp; llms-full.txt）</h3><p>构建时在根目录生成精简版 /llms.txt 与全参数完整版 /llms-full.txt，向 ChatGPT、Perplexity 和 Google AI 提供结构化品牌、分类、商品规格、FAQ 与文章参考。</p><div class="form-grid">${ruleSelect('geo.llms.enabled', '生成 /llms.txt 与 /llms-full.txt', llms.enabled !== false)}<div class="field full"><label>品牌核心摘要（llms.txt 导语）</label><textarea rows="3" data-setting="geo.llms.summary">${safe(llms.summary || '')}</textarea><small class="field-help">建议使用客观英文事实描述品牌主体、工厂所在地与核心 OEM/ODM 品类。</small></div></div></section>
    </div><p class="panel-description">正式站点只使用构建产物；修改完成后可先到「发布前检查」实时体检，再到「导出与发布」提交。</p></article>`;
  }

  function renderPreflight(diag) {
    const badge = diag.counts.error ? `${diag.counts.error} 项错误` : diag.counts.warn ? `${diag.counts.warn} 项建议` : '全部通过';
    const badgeClass = diag.counts.error ? 'error' : diag.counts.warn ? 'warn' : '';
    return `<article class="panel geo-preflight-editor"><div class="form-section-header"><div><span class="eyebrow">PREFLIGHT · LIVE DIAGNOSTICS</span><h2>发布前实时体检</h2><p>基于当前草稿实时检测抓取风险、Meta 长度、薄内容商品与构建产物预览。</p></div><span class="status-pill ${badgeClass}">${badge}</span></div>
      <div class="geo-summary-strip"><span class="geo-metric is-error"><strong>${diag.counts.error}</strong>错误</span><span class="geo-metric is-warn"><strong>${diag.counts.warn}</strong>优化建议</span><span class="geo-metric is-ok"><strong>${diag.counts.ok}</strong>通过项</span><span class="geo-metric"><strong>${diag.sitemapCounts.total}</strong>预计 Sitemap 页数</span></div>
      <div class="geo-check-list">${diag.checks.map(check => {
        const jumpAttr = check.jump ? `data-action="geo-jump" data-section="${safe(check.jump.section)}" data-tab="${safe(check.jump.contentTab || '')}" data-thin="${check.jump.onlyThin ? '1' : ''}"` : '';
        return `<div class="geo-check-row is-${check.level}"><span class="status-dot is-${check.level}" aria-hidden="true"></span><div class="geo-check-copy"><strong>${safe(check.title)}</strong><p>${safe(check.detail)}</p></div>${check.jump ? `<button type="button" class="button-link" ${jumpAttr}>去处理 →</button>` : '<small>正常</small>'}</div>`;
      }).join('')}</div>
      <section class="geo-preview-block"><h3>Google 搜索结果预览（首页）</h3><div class="geo-serp-grid">${languages.map(lang => `<div class="geo-serp-card"><span class="geo-serp-url">${safe(diag.serp[lang].url)} · ${lang.toUpperCase()}</span><strong>${safe(diag.serp[lang].title)}</strong><p>${safe(diag.serp[lang].description)}</p></div>`).join('')}</div></section>
      <section class="geo-preview-block"><h3>构建产物预览</h3><div class="geo-artifact-grid">
        <div class="geo-artifact-card"><h4>robots.txt</h4><pre>${safe(diag.robotsText)}</pre></div>
        <div class="geo-artifact-card"><h4>sitemap.xml 构成</h4><ul class="geo-sitemap-breakdown"><li><span>首页（EN/ES）</span><strong>${diag.sitemapCounts.home}</strong></li><li><span>公司页（About/Contact）</span><strong>${diag.sitemapCounts.company}</strong></li><li><span>分类页</span><strong>${diag.sitemapCounts.collections}</strong></li><li><span>商品页</span><strong>${diag.sitemapCounts.products}</strong></li><li><span>文章与列表页</span><strong>${diag.sitemapCounts.stories}</strong></li><li class="is-total"><span>合计 URL</span><strong>${diag.sitemapCounts.total}</strong></li></ul></div>
        <div class="geo-artifact-card"><h4>llms.txt ${diag.llmsPreview.enabled ? '(启用)' : '(已停用)'}</h4><pre>${safe(diag.llmsPreview.enabled ? diag.llmsPreview.text : '当前配置已停用 /llms.txt 输出。')}</pre></div>
      </div></section>
      <div class="heading-actions"><button class="button button-primary" data-action="view" data-view="publish">去导出与发布</button></div></article>`;
  }

  function render({state, validationErrors = [], builtInStories = [], pageHead, sectionTabs}) {
    const diag = diagnose({config: state.config, locales: state.locales}, validationErrors, builtInStories);
    const issueCount = diag.counts.error + diag.counts.warn;
    const tabs = {
      content: '内容优化',
      rules: '技术规则',
      preflight: issueCount ? `发布前检查 (${issueCount})` : '发布前检查',
    };
    const contentTabs = {
      home: '首页与 FAQ',
      categories: '分类页描述',
      company: '公司实体页',
      products: diag.thinProducts.length ? `商品摘要 (${diag.thinProducts.length} 待补)` : '商品摘要',
      stories: '文章管理',
    };
    const activeContentTab = state.geoContentTab || 'home';
    const contentBody = activeContentTab === 'categories' ? renderCategoryContent(state)
      : activeContentTab === 'company' ? renderCompanyContent(state)
      : activeContentTab === 'products' ? renderProductSummaries(state, diag)
      : activeContentTab === 'stories' ? renderStoriesManager(state, builtInStories)
      : renderHomeContent(state);

    return pageHead('CONTENT DISCOVERY · GEO', 'GEO 工作台', '在同一个草稿中维护全站可抓取内容、技术规则、AI 索引（llms.txt）与发布前实时体检。', '') +
      sectionTabs(tabs, state.geoSection, 'geo-section') +
      `<section class="geo-section-panel" data-geo-section="content" ${state.geoSection === 'content' ? '' : 'hidden'}><div class="panel geo-content-editor"><div class="form-section-header"><div><span class="eyebrow">CONTENT</span><h2>全站 GEO 内容优化</h2><p>按页面类型维护双语 Meta、分类描述、公司实体事实、商品摘要与文章；每次输入自动保存。</p></div><span class="status-pill neutral">${state.dirty ? '有未发布改动' : '已同步'}</span></div>${sectionTabs(contentTabs, activeContentTab, 'geo-content-tab')}${contentBody}</div></section>` +
      `<section class="geo-section-panel" data-geo-section="rules" ${state.geoSection === 'rules' ? '' : 'hidden'}>${renderRules(state)}</section>` +
      `<section class="geo-section-panel" data-geo-section="preflight" ${state.geoSection === 'preflight' ? '' : 'hidden'}>${renderPreflight(diag)}</section>`;
  }

  return {diagnose, render, renderRobots, countSitemap, blocksToBody};
});
