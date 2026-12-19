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
    categoryIds:'商品分类', defaultLanguage:'默认语言', inquiry:'询盘设置', geo:'GEO 规则与文章',
  };
  const localeLabels = {
    meta:'页面标题与 SEO', format:'语言格式', categories:'分类文案', copy:'页面文案',
    ui:'按钮与交互文案', info:'帮助与政策文案', productText:'商品文案',
  };
  const siteSettingKeys = new Set(['brand', 'newsletter', 'format', 'defaultLanguage', 'inquiry']);
  const forbiddenKeys = new Set(['__proto__', 'prototype', 'constructor']);
  const detailLabels = {
    name:'名称', title:'标题', title2:'副标题', description:'内容介绍', summary:'简短摘要',
    label:'标签', value:'内容', note:'补充说明', action:'按钮文字', link:'链接',
    endpoint:'服务地址', timeoutMs:'超时（毫秒）', contactEmail:'联系邮箱', currency:'币种', locale:'地区格式',
    hero:'首页主视觉', slides:'轮播列表', photos:'图片列表', videos:'视频列表',
    image:'图片', imageAlt:'图片说明文字', poster:'视频封面', specs:'规格', features:'功能特点',
    llms:'llms.txt 索引', stories:'文章', categoryDescriptions:'分类页描述',
  };
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const ownValue = (value, key) => value != null && Object.hasOwn(value, key) ? value[key] : undefined;

  function assertPath(path) {
    if (!Array.isArray(path) || !path.length
      || Array.from(path).some(key => typeof key !== 'string' || !key.length || forbiddenKeys.has(key))
      || !(path[0] === 'config' && path.length >= 2
        || path[0] === 'locales' && languages.includes(path[1]) && path.length >= 3)) {
      throw new TypeError('不支持的发布差异路径');
    }
  }

  function equal(before, after) {
    if (before === after) return true;
    if (Array.isArray(before) || Array.isArray(after)) {
      return Array.isArray(before) && Array.isArray(after) && before.length === after.length
        && before.every((value, index) => equal(value, after[index]));
    }
    if (!object(before) || !object(after)) return false;
    const keys = Object.keys(before);
    return keys.length === Object.keys(after).length
      && keys.every(key => Object.hasOwn(after, key) && equal(before[key], after[key]));
  }

  function differenceLabel(path) {
    const isConfig = path[0] === 'config';
    const scope = isConfig ? '站点配置' : path[1] === 'en' ? '英文内容' : '西班牙文内容';
    const parts = path.slice(isConfig ? 1 : 2);
    const labels = isConfig ? configLabels : localeLabels;
    const section = parts.shift();
    const group = Object.hasOwn(labels, section) ? labels[section] : section;
    return [scope, group, ...parts.map(key => Object.hasOwn(detailLabels, key) ? detailLabels[key] : key)].join(' / ');
  }

  function differences({originalConfig, config, originalLocales, locales}) {
    const entries = [];
    function fields(before, after, prefix) {
      for (const key of new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])) {
        const path = [...prefix, key];
        assertPath(path);
        const oldValue = ownValue(before, key), newValue = ownValue(after, key);
        if (object(oldValue) && object(newValue)) {
          fields(oldValue, newValue, path);
        } else if (!equal(oldValue, newValue)) {
          // New/deleted objects stay whole so restoring them leaves no empty parent fields.
          entries.push({path, label:differenceLabel(path), before:structuredClone(oldValue), after:structuredClone(newValue)});
        }
      }
    }
    fields(originalConfig, config, ['config']);
    for (const language of languages) {
      fields(ownValue(originalLocales, language), ownValue(locales, language), ['locales', language]);
    }
    return entries;
  }

  function restore(snapshot, entry) {
    assertPath(entry?.path);
    const result = structuredClone(snapshot);
    const {path, before} = entry;
    let parent = result;
    for (const key of path.slice(0, -1)) {
      if (!object(parent)) throw new TypeError('恢复路径不能穿过数组或非对象值');
      if (!Object.hasOwn(parent, key)) {
        if (before === undefined) return result;
        parent[key] = {};
      }
      parent = parent[key];
    }
    if (!object(parent)) throw new TypeError('恢复路径不能穿过数组或非对象值');
    const key = path.at(-1);
    if (before === undefined) delete parent[key];
    else parent[key] = structuredClone(before);
    return result;
  }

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

  return {create, differences, restore};
});
