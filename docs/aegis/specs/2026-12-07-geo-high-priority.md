# GEO 高优先级修复方案（待评审）

## 最终效果稿实施更新（2026-12-07）

用户已授权“按照最后这版本开发”。本地代码按 `sketches/geo-pages/refined-a/` 最终效果稿落实；下方早期“普通点击打开分类弹窗”已被本次确认替代：普通点击进入独立分类页，保留搜索/收藏演示所需弹窗。首页视觉与完整页脚保持原状；分类、详情、404 共用精简页脚，不含 About us / Our factories，版权与首页同源；404 正文填充屏幕。无账号或线上部署操作。实施、验证与外部验收边界见 `../plans/2026-12-07-catalog-final.md`。

## 目标与依据

用户要求先给方案，覆盖全部高优先级：真实 404、商品可抓取路径、Google/Bing 收录配置及验收。当前阶段仅形成方案，不改代码、不发布、不操作账号。

依据：scripts/build-site.cjs、scripts/search-metadata.cjs、index.html、app.js、product-view.js、i18n.js、tests/geo.test.cjs、docs/domain-closeout.md，以及本次线上只读检查。

已确认：线上不存在 URL 返回首页和 HTTP 200；52 个站点地图地址有效，商品有独立双语页面；首页分类主要为 JS 按钮；删除独立文字目录后，首页静态商品链接主要为四款推荐。尚无 Google/Bing 控制台验收证据。

## 方案选择

1. 推荐：新增真实 404 和静态分类页，将现有入口改成普通链接并保留原弹窗增强；搜索平台使用现有站点资源验收。首页保持原设计，静态链接覆盖全部商品。
2. 只依赖 sitemap：改动更少，但无法修复首页到全部商品的普通链接路径，不满足本次目标。
3. 首页直接新增商品列表：可建立链接，但用户已经要求删除 Product catalogue；本方案不采用。

## 一、真实 404

- 增加根级 404.html，并随构建写入 _site/404.html，使用绝对资源路径，任意深度的未知 URL 都能正确呈现。
- 页面包含品牌、简短英西双语“页面不存在”、英语/西语首页链接和商品入口；不加载业务运行时，不自动跳转首页。
- 明确 noindex；不使用首页 canonical，不进入 sitemap。
- 通过 Cloudflare Pages 的根级 404 文件取消当前未知路径的 SPA 首页回退；若线上仍返回 200，再查实际重写规则或 Functions，不仅凭文件存在宣告成功。
- 验收：随机未知页面、未知商品、未知西语页面、深层未知页面及不存在素材返回 404；已存在首页、分类、商品、文章和静态资源继续正常返回。

## 二、把商品入口融入现有分类

保持首页原有五张分类卡片、顶部导航、页尾和推荐商品设计；不恢复文字目录，不采用此前 A/B 草图的新布局。

### 地址

- 全部商品：/products/、/es/products/。
- 五类商品：/collections/{categoryId}/、/es/collections/{categoryId}/。
- categoryId 使用已有 air、pet-air、car-air、hair-dryer、filters。
- 商品详情继续使用已有 /products/{productId}/ 和 /es/products/{productId}/，不迁移已有地址。

### 入口与交互

- 导航、首页分类卡片、页尾分类和“查看全部”使用普通 a[href]，保留 data-shop；配套 CSS 支持链接元素，确保外观不变。
- 首页普通点击继续打开已有分类弹窗；Ctrl/Cmd/Shift 点击、中键、新标签、复制链接和禁用 JavaScript 时使用实际分类 URL。事件处理不得拦截浏览器原生修饰键行为。
- 分类页由构建生成完整标题、分类切换、当前类别的全部商品图片/名称/摘要及详情链接。沿用已有商品卡片样式，不使用新设计语言，不分页，最多一类 10 款商品。
- 商品详情的“查看同类商品”也提供对应分类链接，保留既有交互所需行为。
- 分类页 JS 启用与禁用时都可浏览全部商品、打开详情；语言切换指向同一分类的另一个语言地址。

### 数据与抓取契约

- 只从 site.config.js 和 locales/en.js、locales/es.js 生成数据，不另建商品清单。
- 复用现有构建与 metadata 所有者；新增分类页有唯一 h1、canonical、双语 hreflang、与可见内容一致的 BreadcrumbList/CollectionPage/ItemList。
- sitemap 新增 12 个分类/全部商品页面，当前总数从 52 到 64；404 不计入。
- 测试从对应语言首页沿真实 a[href] 遍历：每种语言全部 21 款商品均可通过分类页抵达；不能仅以 sitemap 包含 URL 作为通过条件。

## 三、Google / Bing 配置与验收

- 优先使用已有 atohome.cn 站点资源；先核对是否已验证、sitemap 是否已提交，不重复添加。
- Google Search Console：必要时验证 Domain 属性；所需 DNS TXT 仅使用控制台真实提供的值，不猜测、不替换现有业务 DNS。提交或核对 https://atohome.cn/sitemap.xml。
- Google URL Inspection：抽查双语首页、双语分类页、双语代表商品和一个深层商品。记录是否允许索引、实时抓取结果、声明/Google 选择的 canonical、当前索引状态。需要时按控制台可用额度请求编入索引，不使用不适合商品页的 Google Indexing API。
- Bing Webmaster Tools：核对站点验证与同一 sitemap；抽查对应页面抓取及索引状态，按平台允许方式提交 URL。
- 如抓取被拦截，依据控制台和 Cloudflare Security Events 的真实规则命中处理；不全局关闭防护。
- 记录提交时间、发现 URL 数、平台提示及待跟进项。站点地图读取和处理存在延迟，不要求提交瞬间出现全部 64 个地址。
- 本机暂未提供已登录的 Google/Bing 管理能力；实施到此阶段必须使用用户授权的账号会话或由用户完成明确的控制台操作。账号接入与验证值属于外部依赖，不阻塞本地代码修复。
- 工程完成标准：抓取条件正确、站点验证通过、sitemap 已成功提交/读取、代表页面实时检测通过、可用的索引请求已提交。实际是否收录及何时被 AI 引用由平台决定，保留为观察项，不能承诺或伪报。

## 文件与影响范围

- 构建/SEO：scripts/build-site.cjs、scripts/search-metadata.cjs，增加分类静态输出和 404 发布，统一元数据与站点地图。
- 入口/样式：index.html、styles.css、app.js、product-view.js、product-page.js、i18n.js；仅处理分类路由、链接及必要页面识别。
- 文案：两份 locales 文件补充分类页与 404 所需文字；404 可构建生成双语，不建立新数据源。
- 测试：tests/geo.test.cjs 与受影响交互测试；增加真实 HTTP 状态和链接可达性验证。
- 记录：README.md 与 docs/domain-closeout.md 更新实施后的证据；保留历史记录，不把方案写成已完成。
- 不修改商品事实、认证/价格、询盘、订阅、后台上传、现有草图或 Cloudflare 发布所有权。

## 验证与实施顺序

1. 针对性验证：404 构建、分类链接覆盖、双语路由、静态页面、sitemap 数量与 metadata。
2. 运行现有全部测试、相关 JS 语法检查、完整构建和 diff 检查。
3. 桌面/手机浏览器检查：原首页外观、分类弹窗、普通链接/修饰键、新标签、语言切换、商品详情返回和询盘入口；禁用 JS 仍能从首页进入所有分类与商品。
4. 推送与部署仅在用户授权后执行；Cloudflare 正式站检查真实 404、页面 200、canonical、noindex 边界和 sitemap。
5. 进入已授权 Google/Bing 会话完成管理平台验收，保存结果；若无会话则明确列出尚未完成的外部步骤。

## 风险与回退

- 根级 404 会改变未知历史 URL 的响应，先抽查仍受支持的旧 hash/query 地址；不以重定向未知地址来掩盖失效 URL。
- 分类入口由按钮改为链接，需要核对 CSS 和点击处理，避免外观变化或失去新标签行为。
- 分类页复用既有页面壳和卡片，但需显式识别页面类型，避免首页脚本覆盖静态分类内容。
- 修复可通过独立 Git 提交回退；不删除站点资源、业务数据或账号配置。

ArchitectureReviewRequired: yes。TDD Route: light（新增抓取契约及真实 HTTP/浏览器行为验证）。

评审结论：等待用户确认方案后实施；当前无代码改动。
