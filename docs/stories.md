# 文章内容与发布

“Stories behind the everyday.” 已使用独立文章页。文章唯一人工内容源为 [content/stories.json](../content/stories.json)；不要修改构建生成的 `_site/`。

## 本地预览与检查

需要 Node.js 22 或更新版本，无第三方依赖。站点现在需要生成文章页面，再从生成目录预览：

```powershell
node --test tests/*.test.cjs
node scripts/build-site.cjs
python -m http.server 4173 --directory _site
```

访问 `http://localhost:4173/`。英语目录为 `/stories/`，西班牙语目录为 `/es/stories/`。文章路径是对应目录下的 `<slug>/`，刷新、打开新标签页和分享链接均可使用。

推送至 `main` 后，由 Cloudflare Pages 构建并发布 `_site/`；GitHub Actions 仅执行测试和构建检查。不需要手动提交 `_site/`，生成目录只包含明确列入清单的公开资源。

只有通过校验且标记为已发布的文章会生成页面；没有已发布文章时显示 Coming soon。草稿和测试示例不会上线。

## 添加文章

在 `articles` 数组里添加对象。每篇包含下列字段：

| 字段 | 说明 |
| --- | --- |
| `slug` | 唯一、稳定的 URL 名称，仅限小写字母、数字和中划线 |
| `status` | `draft` 或 `published`；只有 published 会生成公开页面和数据 |
| `topic` | `craft`、`air` 或 `design` |
| `date` | 真实发布日期，格式 `YYYY-MM-DD`；文章按日期从新到旧排序，同日按 slug 排序 |
| `image` | 封面图片路径，如 `assets/workshop-story.webp`，文件必须存在 |
| `locales.en` / `locales.es` | 两种语言的标题、摘要、图片替代文字、作者和正文 |

语言对象格式如下。这仅说明数据结构，替换为审核后的真实内容再发布：

```json
{
  "title": "Article title",
  "description": "A short introduction to the article.",
  "imageAlt": "Describe what the cover photo shows.",
  "author": "Author name",
  "blocks": [
    {"type": "paragraph", "text": "Opening paragraph."},
    {"type": "heading", "text": "Section heading"},
    {"type": "paragraph", "text": "Body paragraph."},
    {"type": "quote", "text": "An editorial quotation."},
    {"type": "list", "items": ["First item", "Second item"]},
    {"type": "image", "src": "assets/workshop-detail.webp", "alt": "Describe the image.", "caption": "Optional caption."}
  ]
}
```

正文使用结构化纯文本块，不接受原始 HTML。阅读时长由实际正文长度计算，不需要手填。图片允许 assets 中的 WebP、PNG、JPEG、SVG；路径不接受外部地址或目录跳转。

封面与信息型正文图片需提供准确的双语描述；正文装饰图可显式设置 `"alt": ""`，不能省略 `alt` 字段。新增或替换图片后运行 `python scripts/prepare-images.py` 更新实际尺寸与响应式 WebP，再重新构建。正文、封面与推荐卡片会按各自展示宽度生成 `srcset` / `sizes`。

发布前需同时提供完整英语和西班牙语，包括 `title`、`description`、`imageAlt`、`author` 和至少一个有效正文块。字段缺失、重复 slug、错误日期或不存在的图片会使构建明确失败。草稿可暂时只有 `slug` 和 `status`，不会出现在公开数据、推荐卡片、文章目录、独立页或 sitemap 中。

把已发布文章改成 `draft` 后重新构建，对应页面和 sitemap 项会从输出移除；内容源中的草稿保留。

## 展示规则

- 首页显示最新三篇：一篇主推、两张次要卡片；只有一两篇时自适应布局，不复制补位。
- 零篇时显示 Coming soon，并隐藏首页的“查看全部”和文章卡片。
- 目录支持主题筛选及按当前语言标题、摘要、主题搜索，显示实际结果数量与无结果状态。
- 筛选和搜索保存在 URL 的 `topic`、`q` 参数中。进入文章后返回目录会保留它们。
- 独立页语言由路径确定；切换语言保留当前文章和目录条件。首页继续使用站点已有的 `?lang=` 和语言偏好。
- 相关文章显示当前文章以外最新的三篇；不足三篇按实际数量展示，没有其他文章时隐藏该区。

## 页面生成边界

`journal-core.js` 是构建与浏览器共用的校验/渲染模块，避免两套推荐与目录规则。`scripts/build-site.cjs` 从现有 `index.html` 提取页头、页脚、商品与信息弹窗，不另维护一份页面壳。

独立页生成时直接写入标题、摘要、正文、canonical、两种语言的 alternate 链接与 Open Graph 信息。没有 JavaScript 仍可阅读文章与浏览完整目录；筛选、搜索和语言选择需要 JavaScript。`journal.js` 只增强目录交互和语言导航，不使用 hash 路由模拟文章地址。

所有站内素材地址在构建时统一转为根目录地址，保证多级文章路径里的 Logo、产品弹窗图片和页脚素材都能加载。原首页轮播移至仅首页加载的 `slideshow.js`；目录和文章页不初始化轮播或工厂媒体。

根目录 `robots.txt` 保留为抓取规则来源并原样复制。根目录 `sitemap.xml` 管理已有主页入口和语言关系，构建时在其基础上追加文章目录及已发布文章的双语地址；不要手动把文章 URL 同时写进该文件。

该生成方式使用原生 Node.js 和 GitHub Pages 的目录索引，服务于此次确认的独立文章页；相较客户端路由增加了生成步骤，换取静态正文和可分享的文章 URL。站点未接入文章后台、评论或数据库。
