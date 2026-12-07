# atohome

面向家居品牌的响应式展示站，使用原生 HTML、CSS 和 JavaScript 实现，无需安装依赖，使用 Node.js 生成发布文件。

## 本地预览

在项目目录运行：

```bash
node scripts/build-site.cjs
python -m http.server 4173 --directory _site
```

访问 `http://localhost:4173`。构建包含首页、商品详情交互和文章页面，预览应服务 `_site/`。

## 内容配置

商品、图片与服务配置在 `site.config.js` 中维护；英语和西班牙语文案分别在 `locales/en.js`、`locales/es.js` 中维护，修改后刷新页面即可生效。

| 配置项 | 用途 |
| --- | --- |
| `brand` / `defaultLanguage` | 品牌名称与默认语言 |
| 语言文件 `meta` / `copy` | 页面标题、描述、导航、轮播、各内容区块、页尾及表单文案 |
| `media` | Logo、轮播、产品及背景图地址 |
| `products` / `categoryIds` / `featuredProducts` | 共享商品数据、分类 ID 与首页推荐商品 ID |
| 语言文件 `categories` / `productText` | 分类名称与按稳定 ID 关联的商品文案 |
| 语言文件 `ui` / `info` | 按钮、交互提示、无障碍标签及说明弹窗 |
| `factoryGallery` | 工厂图片与视频轮播列表 |
| 语言文件 `copy.faq` | 采购合作 FAQ 标题、五个问答及咨询入口文案 |
| `format` | 金额显示语言与币种 |
| `newsletter` | Google Apps Script 订阅地址、超时时间与联系邮箱 |
| `inquiry` | 页尾需求留言的 Google Apps Script 地址与超时时间 |

图片地址支持相对路径和 HTTP(S) URL；本地素材放在 `assets/`。`products[].image` 引用 `media` 中的键名。图片替代文字由对应区块和 `ui.product.imageAlt` 管理。Shop by Category 使用独立浅蓝分类卡片和圆形实拍图片区，分别配置于 `media.categoryAir`、`categoryPetAir`、`categoryCarAir`、`categoryHairDryer`、`categoryFilter`，当前对应 JH06 Pro、宠物净化器、CP06、HD9901 和最新四色滤芯照片。分类入口仅显示分类名称，不展示型号；点击进入该分类的完整商品列表，具体商品保留原有矩形卡片。桌面每行最多五项；601–850px 三列、末两项居中；600px 及以下两列、奇数末项居中。

工厂区采用左侧介绍、右侧上方大图与缩略图、下方视频轮播。`factoryGallery.photos` 配置 9 张图片；`factoryGallery.videos` 配置 3–6 个视频，每项使用 `video` 和 `poster` 引用 `media` 中的键名。对应标题、替代文字和控件文案在语言文件 `copy.factoryGallery` 中维护，数组顺序须与共享配置一致。图片支持按钮、键盘、触摸切换及放大查看；视频点击播放、保留原比例，切换时暂停，手机和平板每次展示一条。

文案中的 `{brand}` 自动引用 `brand.name`；`{name}`、`{count}` 等占位符由交互提供，修改时请保留。商品 `id` 和分类键应保持稳定，以兼容已有购物车、收藏和导航。页面结构与样式分别由 `index.html` 和 `styles.css` 维护。

语言文件 `productText` 中的 `summary`、`specifications` 和 `features` 管理商品摘要、规格与功能。未提供售价及评分时在共享商品配置中设为 `null`，页面展示详情入口，不显示虚构价格或评分，也不加入购物车。车载类别已收录 CP05 和 CP06，包含产品图片、英西双语规格与功能。CP05 噪音为 35–45 dB；CP06 源文档中互相冲突的噪音数值待确认后补充。两款无型号的红／蓝吹风机已下架，吹风机类别保留 5 款 HD 型号。滤芯类别收录适配小米 1／2／2S／3／Pro 和适配 Levoit 100S／200S 的两款替换滤芯；名称不带图片编号，说明、尺寸及颜色仅按提供的文档维护。

分类为 `air`、`pet-air`、`car-air`、`hair-dryer`、`filters`（Filters & Accessories）；暂无商品的类别显示明确提示。页头可切换 English / Español，语言选择顺序为 URL 的 `?lang=en` 或 `?lang=es`、浏览器保存的偏好、默认英语。切换保留当前筛选、搜索、详情和购物车状态；下架历史商品保留记录并提示不可购买。两份语言文件须保持键、数组长度和占位符一致。

在项目目录运行 `node --test tests/*.test.cjs`，可验证语言覆盖、分类、发布清单和 Google 联系人处理逻辑，不会访问真实通讯录。

## 图片可访问性与响应式资源

信息型图片使用与画面一致的英西双语替代文字；已有文字或按钮标签覆盖含义的 Logo、分类图片、商品卡片和工厂缩略图使用 `alt=""`，商品详情与文章正文保留有意义的描述。

`image-data.js` 记录本地图片的实际尺寸与响应式候选文件，由 `scripts/prepare-images.py` 自动生成；缩小后的 WebP 位于 `assets/responsive/`。页面构建和动态切图共用 `image-assets.js`，同步设置 `width`、`height`、`srcset` 与适合展示位置的 `sizes`，首屏预加载与移动端 `<picture>` 使用一致的候选集。

新增或替换本地图片后，先运行 `python scripts/prepare-images.py`（需要 Pillow），再运行 `node scripts/build-site.cjs`。源图、生成的 WebP 和 `image-data.js` 应一并发布；构建会检查源图指纹与候选文件，缺失或过期时明确报错。外部图片地址沿用原地址，不套用本地图的候选集。

## 部署

推送至 `main` 后，由已关联仓库的 Cloudflare Pages 自动构建并部署正式站。构建命令为 `node scripts/build-site.cjs`，输出目录为 `_site`。GitHub Actions 的 `.github/workflows/verify.yml` 仅执行测试和构建检查，不部署站点；GitHub Pages 发布流程已移除。

### Vercel 内容后台

后台位于 `admin/`，可直接在 Vercel 导入此仓库并使用根目录部署，访问 `/admin/`。它读取现有的 `site.config.js`、`locales/en.js` 和 `locales/es.js`，修改后可以导出配置文件，或在后台填写 GitHub owner、仓库、分支和 fine-grained token，通过 Git Data API 创建单个 commit。提交到生产分支后由 Cloudflare Pages 自动构建发布；提交成功不等于部署成功，生产结果应在 Cloudflare 控制台核对。Token 只保存在当前浏览器，不会写入仓库、配置文件或备份。

日常配置使用分组表单，商品规格逐行编辑；完整 JSON 备份导入位于“导出与发布 → 专家工具”。字段校验失败会阻止保存弹窗、导出和提交，导入成功前会下载当前草稿备份。使用方式见 [后台说明](admin/README.md)。

Vercel 使用仓库根目录的 `vercel.json`；后台是纯静态文件，不需要环境变量、数据库或构建命令。建议给 GitHub token 只授予目标仓库的 Contents Read and write 权限。GitHub Actions 结果仅代表检查状态，不能代表 Cloudflare 部署状态。

正式域名 `atohome.cn` 在 Cloudflare Pages 项目的 Custom domains 中维护。仓库不再使用 GitHub Pages 的 `CNAME` 文件；更换域名时需同步更新 Cloudflare 域名绑定、DNS 和站内绝对 URL。

### 搜索引擎抓取

Cloudflare Pages 发布构建生成的 `_site/robots.txt` 与 `_site/sitemap.xml`，分别通过 `https://atohome.cn/robots.txt` 和 `https://atohome.cn/sitemap.xml` 访问。不要用源码根目录的 sitemap 替代构建产物。

发布用站点地图由构建生成，收录英语首页 `/`、西语首页 `/es/`、双语商品页、About/Contact、文章目录与已发布文章；语言版本通过 `hreflang` 互相关联。`/?lang=en`、`/?lang=es` 和商品 hash 不重复收录；分类和工厂锚点不单独收录。未设置缺乏准确维护依据的 `lastmod`、`changefreq` 或 `priority`。

`robots.txt` 允许抓取公开页面及其样式、脚本和素材，排除内容后台、Google 脚本源码、测试与开发产物目录。更换正式域名时同步修改 `scripts/search-metadata.cjs` 的 origin、浏览器脚本中的正式 URL、`robots.txt` 的 Sitemap 地址及 `sitemap.xml` 中的绝对地址，并核对表单来源白名单；新增独立公开页面或语言时同步更新站点地图。

## 商品详情页

商品卡片打开完整详情视图，地址为 `/#product/jh06-pro?from=air`。详情包含产品主图、关键规格、吸顶分区导航、规格表、相关推荐和手机底部询盘条。首屏只显示型号，不显示型号下方的品类副标题或商品长描述；长描述继续用于页面 metadata。具有适用面积的净化器依次展示 CADR、Applicable area、Net weight，净重取商品原有规格，净重／毛重合并行只提取净重；完整规格表保留所有原始数据。规格区只保留 Specifications 标题和全宽参数表。返回列表保留分类、搜索及滚动位置；收藏沿用原有浏览器存储。页面和样式由 `product-page.js`、`product-page.css` 维护；双语界面文案在语言文件 `copy.productPage` 中维护，商品内容继续使用 `productText`。

点击询盘会进入现有页尾需求表单，选择对应产品类别，并在已有留言前补充所咨询的型号；不自动提交。实际发送沿用现有 Google 表单流程。

详情长图可在 `site.config.js` 的商品项中添加 `detailImages: ["media键名", "另一个media键名"]`，按数组顺序显示；对应两份语言文件的该商品 `productText` 中都须配置等长的 `detailImageAlts`。图片占满内容区宽度、高度按原比例展开；未配置或空数组时隐藏整个长图区及其导航入口，不发布设计稿占位框。新图片仍通过 `media`、`prepare-images.py` 和既有构建流程管理。

商品详情生成英语 `/products/{id}/` 与西语 `/es/products/{id}/` 独立静态页，原首页 `/#product/...` 分享链接继续可用，并在浏览器中将 canonical 指向对应独立页。商品卡片提供普通链接以支持抓取和新标签打开；当前页点击仍保留原目录交互。构建与浏览器共用 `product-view.js`，规格和文案继续来自现有配置。

## GEO 页面生成

首页 `/` 与 `/es/` 构建时输出完整正文、推荐商品及全目录链接，不运行 JavaScript 也可读取；`data-copy` 保留现有语言切换绑定。`/?lang=es` 仍可用于历史入口，搜索索引以 `/es/` 为西语首页。独立页面的语言切换使用对应语言路径。

`/about/`、`/contact/` 及 `/es/` 对应页展示现有品牌/公司介绍与联系入口；公开联系邮箱统一引用 `newsletter.contactEmail`。原有公司名称、地址及电话保留，未据此推断品牌法律归属。

构建通过 `scripts/search-metadata.cjs` 统一生成 canonical、hreflang、Open Graph 与 JSON-LD：公开页面使用 Organization，商品页使用 Product 和 BreadcrumbList，文章页使用 Article 和 BreadcrumbList。商品结构化数据直接映射可见规格，不生成价格、评分、库存或未核实的制造商关系。构建生成的 sitemap 包含双语首页、全部商品、公司页面和已发布文章。

修改后运行 `node --test tests/*.test.cjs` 和 `node scripts/build-site.cjs`。实际发布以部署记录和线上内容核对为准；发布不代表已经收录或被 AI 引用。

Cloudflare Pages 必须执行 `node scripts/build-site.cjs` 并发布 `_site`，不能直接发布源码根目录。构建会复制 `_headers`：仅 `atohome.pages.dev` 及其预览子域名返回 `X-Robots-Tag: noindex`，不影响正式域名。

## 使用边界

本站未接入账号或支付服务。购物车与收藏仅保存在当前浏览器。

Stay Informed 邮件订阅将邮箱保存到 `info.atohome@gmail.com` 的 Google 通讯录，并加入 `atohome Subscribers` 标签。只有 Google 脚本确认保存后才显示成功。未配置 `newsletter.endpoint` 时订阅明确未开放；后续邮件由运营人员在 Gmail 发送，退订请求通过联系邮箱人工处理。

页尾需求表单按三列显示选项。产品包括 Indoor Air Purifier、Pet Air Purifier、Car Air Purifier、Hair Dryer、Filters & Accessories；配置为 WiFi、N-ion、UVC，两组可多选或留空。第 3 个问题内邮箱必填，WhatsApp、Wechat、Line、Tel、Facebook、Telegram 六种渠道可额外选择一种，也可通过清除按钮取消；选择后必须填写非空账号或号码，最多 200 字。“Others (Enter below)” 始终可填写，选填、最多 2000 字。Google 脚本将所选需求、联系方式和留言汇总到一封邮件发送至 `info.atohome@gmail.com`，访客邮箱用作回复地址，不添加到订阅名单。`inquiry.endpoint` 与 `newsletter.endpoint` 共用同一个 Apps Script 地址，须先更新 Web App 至 v5 后再发布前端。两种表单共用受来源和随机请求 ID 校验的传输。更新部署与验收步骤见 [Google 表单接入](google-apps-script/README.md)。

当前前端留言表单复用 `newsletter.endpoint` 指向的 Google Web App；脚本更新到 v5 后使用现有 `/exec` 地址即可，无需新增 OAuth 权限。

首页采购合作 FAQ 使用 `#partner-faq`，五项问答首项默认展开、可独立折叠，语言切换保留展开状态。咨询入口定位现有页尾留言并聚焦，不改已有内容、不自动发送。问题和建议性答案在 `copy.faq` 维护；采购政策、费用与认证等信息仍以具体型号的业务确认为准。工厂介绍使用 `#manufacturing`。浏览器与搜索结果站点图标从 `assets/atohome-logo.svg` 的红色 A 提取，SVG、96px PNG 与 180px Apple 图标均提供静态链接，分别配置于 `media.favicon`、`faviconPng`、`appleTouchIcon`。

素材来源记录于 `assets/asset-sources.json`。品牌、字体和图片权利归原权利人，商用前须确认授权。
