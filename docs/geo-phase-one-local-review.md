# GEO 第一批本地改动清单

日期：2026-12-07。状态：本地实现与验证完成；未执行 git commit、git push 或任何远端部署，未修改 DNS。

## 交付行为

1. 英语 `/`、西语 `/es/` 输出完整静态正文、FAQ、推荐商品和全部商品普通链接。关闭 JavaScript 仍可读取；`data-copy` 与原配置绑定，语言切换不重复文字。
2. 21 款商品生成 42 个双语独立详情页：`/products/{id}/`、`/es/products/{id}/`。详情规格、主图、长图、推荐使用现有数据；历史首页 hash 分享链接继续可用，canonical 指向独立商品页。
3. 新增双语 `/about/`、`/contact/`。保留原有公司名称、地址和电话；公开邮箱统一引用 `newsletter.contactEmail`，移除 About 中旧硬编码邮箱和公司介绍的演示占位文案。未推断品牌与公司法律归属。
4. 统一生成 canonical、三组语言替代链接和 Open Graph。JSON-LD 使用 Organization、Product、Article、BreadcrumbList；商品规格直接来自页面相同数据，无虚构 offers、评分、库存、制造商关系或文章修改时间。
5. 构建 sitemap 覆盖首页、全部商品、公司页面、文章目录及已发布文章。西语首页 canonical 使用 `/es/`；历史语言查询参数仍可访问，不重复收录。

可见变化：首页底部增加完整商品文字链接；页尾 About/Support 入口改为可抓取独立页面；商品卡图和标题成为普通链接（普通点击继续原交互，新标签可打开独立页）。详情页沿用原设计。

## 源文件清单

| 文件 | 改动 |
| --- | --- |
| `scripts/build-site.cjs` | 同一构建管线生成双语首页、商品和公司页面；静态正文、目录链接及站点地图 |
| `scripts/search-metadata.cjs`（新增） | canonical/hreflang/Open Graph/JSON-LD 的构建所有者，安全序列化 |
| `product-view.js`（新增） | 从原商品页提取纯展示函数，供构建与浏览器共用 |
| `product-page.js` | 保留路由/交互职责；支持静态详情、历史 hash、canonical、询盘刷新与预填 |
| `i18n.js` | 绑定静态正文；识别新语言路径；独立页语言跳转与首页 metadata 更新 |
| `app.js` | 商品普通链接、新标签打开、目录链接的语言同步 |
| `index.html` | 加载共享商品展示模块；About/Contact 普通链接 |
| `journal.js` | 在没有首页文章区块的独立页不执行首页渲染 |
| `locales/en.js`、`locales/es.js` | 公司页双语入口及文案，公开联系邮箱占位符 |
| `styles.css` | 公司正文页面及首页目录链接的基础样式 |
| `tests/geo.test.cjs`（新增） | 无 JS 正文、全部商品事实、公司页、站点地图、文章 schema 和注入边界测试 |
| `tests/images.test.cjs` | 验证静态正文绑定取代旧空占位注释 |
| `tests/journal.test.cjs` | 西语静态首页 sitemap 契约 |
| `tests/product-page.test.cjs` | 使用提取后的同一商品展示模块验证已有详情行为 |
| `README.md` | 新 URL、静态正文、结构化数据与本地验证说明 |
| `docs/knowledge-base/architecture-and-reuse.md` | 更新展示/路由职责与静态生成边界 |
| `docs/aegis/plans/2026-12-07-geo-phase-one.md`、`docs/aegis/INDEX.md` | 本批授权范围、实施计划与索引 |

工作区原有及并行修改的 `admin/`、草图和此前的 Apps Script 白名单不属于本批代码交付；未覆盖或提交这些改动。`_site/` 与 `artifacts/` 为 gitignore 中的本地产物。

## 验证证据

- `node --test tests/*.test.cjs`：最终本地工作区 110 项通过、0 失败（包含并行后台任务新增的测试）；本批新增 6 项 GEO 测试通过。
- 9 个相关 JS/CJS 源文件 `node --check` 通过。
- `node scripts/build-site.cjs`：2 个首页、42 个商品页、4 个公司页、2 个文章目录及2个文章页成功生成，共 52 个静态页面。
- 独立 headless Chrome 本地 HTTP 烟测：23/23 通过，0 JavaScript 异常。覆盖双向语言切换、旧 hash canonical、独立商品、收藏、询盘预填及刷新、手机宽度、文章/公司页面和关闭 JS 后的可读性；未发送真实表单。
- `git diff --check`：本批已跟踪文件通过。
- 浏览器详情见本地 `artifacts/geo-browser-report.json`；测试输出 `artifacts/geo-test-run.txt`；商品截图 `artifacts/geo-product-desktop.png`。

## 边界与维护结论

- 修复：正文不再仅依赖 JS；商品具有独立抓取 URL；品牌联系邮箱引用现有配置；结构化事实与页面共用数据。
- 退役：原商品展示函数从路由模块移到共享模块，无两份参数计算或规格模板；保留首页 hash 只为既有分享与目录状态兼容，今后若取消历史地址需单独评估外部依赖。
- 复杂度：商品路由文件缩短；新增纯展示模块和构建元数据模块均小于 150 行。现有大型语言文件未新增并行数据源。新增页面/metadata 逻辑是已批准范围内的必要增长，未增加依赖、后端或持久化状态。
- 基线：与批准的四项范围一致，README 和架构知识库已同步当前本地实现；独立 ADR 跳过，因沿用现有静态构建与配置所有者、方案可逆，决策和兼容边界已在计划及此记录明确。
- 可信度：本地实现验证 A；线上收录、富结果和 AI 引用尚未验证。Product 未提供价格或评分，因此不承诺商品富结果资格。
- 未包含：发布、正式域名切换、Google/Bing 提交、Cloudflare 爬虫策略与测试站 noindex、认证事实核验、新增营销文章和视频分段加载优化。
