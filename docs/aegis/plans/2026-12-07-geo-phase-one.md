# GEO 第一批实施计划

授权：用户批准首页静态正文、独立产品页、品牌资料统一、结构化数据；仅本地修改，不提交、不推送、不发布。

## 基线与不变量

- 依据 README.md、CONTEXT.md、scripts/build-site.cjs、i18n.js、product-page.js、site.config.js 与两份语言文件。
- 商品事实仍只有 site.config.js + locales/{en,es}.js 一个来源；构建与浏览器共用商品展示函数。
- 首页 HTML 直接包含正文，语言切换继续绑定同一文字节点，不产生重复文案。
- 英语 /products/{id}/、西语 /es/products/{id}/ 为独立静态商品地址；历史首页 hash 分享链接继续可用，canonical 指向独立页。
- 品牌联系邮箱引用 newsletter.contactEmail；已有公司名、地址和电话保留在 About 资料中，不推断品牌法律归属。不新增认证、历史、价格、评论或库存承诺。
- 结构化数据只描述页面可见内容：Organization、Product、Article、BreadcrumbList；不输出虚构 offers/ratings。
- 保持原首页设计、询盘、收藏、目录交互；不修改账号、DNS、线上接口或部署流程。既有 admin 与草图未提交修改不属于本任务。

## 实施

1. 首页构建输出可绑定的静态文字，i18n 复用这些节点；生成西语首页。
2. 从商品页提取纯展示模块，构建和浏览器共用；生成全部商品双语独立页、普通链接、metadata 与 sitemap。
3. 基于现有双语 About/Support 信息生成独立 About/Contact 页面，移除旧预览占位及硬编码重复联系邮箱。
4. 复用构建管线输出 JSON-LD、canonical 与语言替代链接；JSON 安全序列化。
5. 增加无 JS 正文、语言切换、商品数据一致性、链接与结构化数据针对性测试；执行全部测试、语法检查、构建及本地 HTTP/浏览器可用范围烟测。

## 收口与风险

不删除持久化数据。仅删除内部重复展示逻辑；保留历史 hash 的外部分享兼容边界。静态生成由现有 build-site.cjs 统一负责，避免另建构建器。单个新模块保持短小。

验收：关闭 JS 的 HTML 可读且含真实商品、联系与文章资料；页面 URL/canonical/hreflang/sitemap 一致；全套测试通过。实际搜索收录、AI 引用和线上发布不在本次验收范围。
