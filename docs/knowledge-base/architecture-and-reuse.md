# 架构与可复用边界

## 1. 产品定位与不变量

### 产品定位

Atohome 是静态品牌展示与询盘站。页面可以演示目录、收藏和购物车交互，但业务记录没有服务端归属。

### 复刻时应保持的约束

- 商品、分类、媒体引用与语言文案通过稳定 ID/key 关联；改变 ID 可能破坏收藏、购物车、URL 或语言内容对应关系。
- 共享商品/媒体配置由 `site.config.js` 维护；双语文字由 `locales/en.js` 和 `locales/es.js` 维护。不要另建一份并行目录数据。
- 两种语言要有相同结构、商品 ID、数组形状和占位符；配置后台也会检查这些契约。
- 页面只展示有来源支持的价格、评分和规格；当前未提供价格和评分的商品使用 `null`，无真实购买能力。
- 可发布文件必须来自显式构建清单；后台运行资源在 `/admin/` 明确发布，内容源、测试、后台说明、Functions/Apps Script 源码和草稿不应因复制目录而意外公开。
- 询盘和订阅是不同业务动作。当前前端复用一个 Apps Script 地址，但服务端分别校验并处理，询盘不会自动加入订阅名单。

## 2. 模块地图

| 模块 | 主要文件 | 职责与边界 |
| --- | --- | --- |
| 首页结构 | `index.html` | 页面语义结构、导航、首页区块、对话框、表单和 `data-config-*` / `copy:` 绑定。 |
| 视觉系统 | `styles.css`、`product-page.css`、`journal.css` | 首页、商品详情和文章视图样式；结构与样式分离。 |
| 共享品牌数据 | `site.config.js` | 品牌名、默认语言、类别、商品、媒体 key、主推商品、工厂图库、货币与服务端点。 |
| 语言包 | `locales/en.js`、`locales/es.js` | 页面文案、分类名、交互提示、无障碍文案、商品描述和规格。 |
| 运行时语言绑定 | `i18n.js` | 校验语言契约、填充 HTML 文本/属性、解析语言偏好、切换语言并派发事件。 |
| 首页交互与目录状态 | `app.js` | 目录过滤/搜索、商品卡、购物车、收藏、信息弹窗、表单传输、移动导航和 hash 状态。 |
| 商品详情 | `product-view.js`、`product-page.js` | 前者是构建与浏览器共用的纯展示函数；后者处理独立页/历史 hash、返回来源、分区导航、收藏和询盘跳转。 |
| 首页媒体 | `slideshow.js`、`factory-gallery.js` | 轮播控制和工厂照片/视频浏览；切换时管理媒体播放、键盘和触摸输入。 |
| 图片元数据 | `image-data.js`、`image-assets.js`、`scripts/prepare-images.py` | 图片尺寸、哈希与候选文件；运行时/构建时生成响应式图片属性。 |
| 文章模型与页面 | `content/stories.json`、`journal-core.js`、`journal.js`、`scripts/build-site.cjs` | 校验结构化文章，生成静态双语目录和文章页；浏览器脚本增强目录筛选。 |
| 静态抓取与元数据 | `scripts/build-site.cjs`、`scripts/search-metadata.cjs` | 构建双语首页、商品、About/Contact 与文章 HTML；统一 canonical、hreflang、sitemap 和 JSON-LD。商品数据仍来自原配置，不另设目录源。 |
| Google 表单接入 | `google-form.js`、`inquiry.js`、`google-apps-script/Code.gs` | 以前端隐藏表单和窗口消息应答跨域提交；服务端校验并处理订阅/询盘。 |
| 静态编辑器 | `admin/`、`admin/deployment-status.js` | 读取/编辑三份运行时配置，浏览器暂存草稿，字段校验、备份、导出、GitHub API 发布及按 commit SHA 查询 Cloudflare 生产部署状态。 |
| 后台授权 | GitHub OAuth、`functions/_middleware.js`、`admin/access-session.js` | Functions 是 GitHub 数字账号 ID 白名单、一次性 OAuth state/PKCE 与签名会话的唯一 owner；中间件限定正式域名、统一拒绝与私有缓存。退出移除本机 GitHub 凭证，保留草稿。 |
| 发布状态代理 | `functions/api/deployments/[sha].js` | Pages Functions 同源只读 API 从 `context.env` 读取 Cloudflare 凭证，按 commit SHA 返回生产部署规范化状态。 |
| 发布流水线 | `.github/workflows/verify.yml`、`_routes.json`、`_headers`、`scripts/build-site.cjs` | GitHub Actions 安装锁定依赖后测试与构建；Cloudflare Pages 关联仓库发布 `_site`。所有路径先经中间件规范化，官网公开、后台需授权。 |
| 资产来源 | `assets/asset-sources.json`、`assets/` | 图片、视频、字体和来源注记；清单本身不构成授权证明。 |

## 3. 运行时数据流

```text
site.config.js ─┐
                ├─ i18n.js 校验并合并配置/文案 ─ index.html + 页面脚本
locales/*.js ───┘                         │
                                           ├─ app.js：目录、收藏、购物车（localStorage）
                                           ├─ product-page.js：详情 hash 视图
                                           ├─ journal.js：静态文章页增强
                                           └─ inquiry.js / google-form.js → Apps Script
```

- `SITE_CONFIG.products` 放共享字段；运行时配置组合器再把同 ID 的 `productText` 合并到商品视图中。
- 本地 GEO 第一批实现生成 `/products/{id}/` 和 `/es/products/{id}/`；历史商品 hash 地址保留并指向独立页 canonical。首页正文通过可重绑定的 `data-copy` 节点静态输出，文章与公司页面也由同一构建器生成独立 URL。当前改动未发布。
- 收藏/购物车保存在当前浏览器，不同步到其他设备，也不产生真实订单。
- 图片设置 `width`、`height`、`srcset` 和 `sizes` 降低布局位移并按视口加载适当资源；本地图片的主源与响应式副本必须一致。

## 4. 构建与发布数据流

```text
源码 + 配置 + 已发布文章
       │
       ├─ node --test tests/*.test.cjs（Pages 工作流）
       ├─ scripts/build-site.cjs
       │    ├─ 复制显式公开文件清单
       │    ├─ 将首页配置绑定静态化
       │    ├─ 生成英/西文章页、目录和 sitemap 条目
       │    └─ 写入 _site/
       └─ Cloudflare Pages 发布 _site/

GitHub OAuth ─ Functions state/PKCE 与签名会话 ─ admin 浏览器
                                       │
admin 浏览器 ─ GitHub Data API ─ 单 commit（配置与素材）─ Cloudflare Pages 发布
      │                                                ▲
      └─ Pages Functions /api/deployments/{sha} ─ Pages API ┘
          （服务端只读凭证）
```

构建脚本明确选择官网和后台公开文件，而非复制整个仓库。后台使用单独的静态资源白名单，README、测试、原始内容和 Functions/Apps Script 源码不进入发布目录。后台配置副本从原 `site.config.js` 生成，保留仓库相对路径；官网配置继续执行既有 URL 改写，两者共用一个内容源。

配置后台目前读取并编辑三份内容文件：`site.config.js`、`locales/en.js`、`locales/es.js`。上传素材会与配置一同写入一次 Git Data API commit。浏览器只保留最近提交 SHA；Pages Functions 持有 Cloudflare 只读环境变量并按 SHA 返回生产部署状态。Cloudflare Pages 是官网与后台的唯一托管平台；状态 API 的缺失或失败不会改变 GitHub 提交结果。

后台入口和状态 API 共用根级中间件：GitHub OAuth 回调只接受服务端交换的身份，并以固定数字账号 ID 白名单签发签名会话；每次请求校验 issuer、audience、expiry、subject、purpose 与当前白名单，未配置时拒绝访问。只允许 `ADMIN_ORIGIN` 提供后台，别名与预览域名被拒绝。受保护响应一律 private/no-store。为覆盖编码路径与 Pages 静态解析差异，`_routes.json` 使用 `/*`，全部请求消耗 Functions 额度；公开路径不要求登录。Python 静态服务不运行鉴权；Wrangler 可验证默认拒绝边界，真实 GitHub 登录、撤权及边缘缓存仍需线上验收。

## 5. 页面与内容能力

- 首页：多段英雄轮播、品牌/解决方案区、分类入口、商品目录、技术介绍、工厂图库、文章卡、合作 FAQ、订阅和询盘。
- 商品：5 个类别，当前 21 个商品；商品 ID 稳定；当前主推 4 个；`jh18` 有 8 张详情长图。
- 文章：一个结构化 JSON 源；英文和西班牙语静态归档页、文章详情、筛选/搜索 URL 参数、canonical、alternate、Open Graph 和 sitemap。
- 语言：英语和西班牙语；首页根据 URL、保存偏好和默认语言决定初始状态，切换时尽量保留当前交互状态。
- 工厂图库：当前配置 9 张图片和 6 段视频；README 中“3–6 段”是允许范围，不能误读为固定 3 段。

## 6. 复用决策

### 可直接移植的设计模式

- 共享配置与语言内容分离，使用稳定 ID 连接。
- HTML 中的声明式文案/属性绑定，避免页面脚本再维护一份静态文案。
- 基于浏览器原生 `dialog` 的模态层和 Escape 关闭行为。
- 由原始图片生成可追溯尺寸数据及响应式候选图。
- 静态文章源生成可直接打开、刷新、分享的 HTML 页面。
- 发布前显式选择公开文件并检查输出目录。

### 需要按目标重新设计的部分

- `app.js` 集中负责较多首页状态和交互；小型静态站可以沿用，大量页面/并发功能不应直接扩展这个单文件。
- 管理后台对当前字段树和三份 JS 配置有明显领域绑定，不是通用 CMS。
- Hash 商品路由适合当前静态首页详情视图；若目标需要独立 SEO 商品页，应改成构建时生成 URL，而不是继续叠加客户端路由。
- Apps Script 可作为轻量接收端，但其权限、配额、邮件政策、来源声明及个人数据处理须由目标项目重新审查。
- 当前网站品牌已是 Atohome；不要把 Levoit 品牌名、商标、图片、字体或商品文案当作默认可复用资产。

## 7. 当前证据和未知项

- 源码/配置事实：当前 21 个商品、5 类、英语/西班牙语、9 张工厂照片、6 段视频、4 个主推商品、69 个媒体 key。
- 项目 README 记录了 Node 原生测试和站点构建命令；GitHub Actions 使用 Node 22 执行测试和构建检查，正式发布由 Cloudflare Pages 的 Git 集成负责。
- `admin/README.md` 记录 token 只保存在浏览器 localStorage；这是浏览器本地存储边界，不代表可在共享设备上安全保存。
- `google-apps-script/README.md` 区分本地模拟测试与真实 Google 授权/部署；当前材料没有真实账号下的完整生产验收证据。
- 素材清单有些本机源路径和外部 URL；无法仅凭该清单确认每个素材都拥有商业授权。
- 当前工作树有未提交的功能、配置和素材变化；本知识库按当时工作树读取，后续复刻应以目标提交版本重新核对。
