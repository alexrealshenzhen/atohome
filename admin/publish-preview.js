'use strict';

((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PublishPreview = api;
})(typeof window === 'object' ? window : globalThis, () => {
  const languages = ['en', 'es'];
  const configLabels = {
    brand:'品牌资料', newsletter:'订阅设置', format:'货币与格式', media:'媒体引用',
    featuredProducts:'首页推荐商品', factoryGallery:'工厂画廊', products:'商品目录',
    categoryIds:'商品分类', defaultLanguage:'默认语言', inquiry:'询盘设置',
  };
  const localeLabels = {
    meta:'页面标题与 SEO', format:'语言格式', categories:'分类文案', copy:'页面文案',
    ui:'按钮与交互文案', info:'帮助与政策文案', productText:'商品文案',
  };
  const siteSettingKeys = new Set(['brand', 'newsletter', 'format', 'defaultLanguage', 'inquiry']);

  function changedKeys(before = {}, after = {}) {
    return [...new Set([...Object.keys(before || {}), ...Object.keys(after || {})])]
      .filter(key => JSON.stringify(before?.[key]) !== JSON.stringify(after?.[key]));
  }

  function unique(values) {return [...new Set(values)]}

  function joinAreas(areas) {
    if (areas.length === 1) return areas[0];
    if (areas.length === 2) return areas.join(' and ');
    return areas.slice(0, -1).join(', ') + ', and ' + areas.at(-1);
  }

  function create({originalConfig, config, originalLocales, locales, mediaCount = 0}) {
    const configKeys = changedKeys(originalConfig, config);
    const localeKeys = Object.fromEntries(languages.map(language => [
      language, changedKeys(originalLocales?.[language], locales?.[language]),
    ]));
    const hasLocaleChanges = languages.some(language => localeKeys[language].length > 0);
    const changes = [];

    if (configKeys.length) {
      const labels = unique(configKeys.map(key => configLabels[key] || '其他站点设置'));
      changes.push('站点配置：' + labels.join('、'));
    }
    for (const language of languages) {
      if (!localeKeys[language].length) continue;
      const labels = unique(localeKeys[language].map(key => localeLabels[key] || '其他文案'));
      changes.push((language === 'en' ? '英文内容：' : '西班牙文内容：') + labels.join('、'));
    }
    if (mediaCount > 0) changes.push('本次引用的上传素材：' + mediaCount + ' 项');
    if (!changes.length) changes.push('未检测到配置或上传素材差异');

    const areas = [];
    if (configKeys.some(key => ['products', 'categoryIds'].includes(key))
      || languages.some(language => localeKeys[language].some(key => ['categories', 'productText'].includes(key)))) areas.push('catalog');
    if (configKeys.includes('featuredProducts')) areas.push('homepage');
    if (configKeys.includes('factoryGallery')) areas.push('factory gallery');
    if (configKeys.includes('media') || mediaCount > 0) areas.push('media');
    if (configKeys.some(key => siteSettingKeys.has(key))
      || configKeys.some(key => !Object.hasOwn(configLabels, key))) areas.push('site settings');
    if (hasLocaleChanges) {
      const changedLanguages = languages.filter(language => localeKeys[language].length);
      areas.push(changedLanguages.length === 2 ? 'bilingual copy' : changedLanguages[0] === 'en' ? 'English copy' : 'Spanish copy');
    }

    const uniqueAreas = unique(areas);
    const message = !uniqueAreas.length
      ? 'content: republish storefront'
      : uniqueAreas.length === 1 && uniqueAreas[0] === 'media' && mediaCount > 0
        ? 'content: add media assets'
        : 'content: update ' + (uniqueAreas.length > 3 ? 'storefront content' : joinAreas(uniqueAreas));

    return {changes, message};
  }

  return {create};
});
