# 资产与运营边界

## 1. 仓库资产分类

| 路径 | 内容 | 复刻处理 |
| --- | --- | --- |
| `assets/` | 页面图片、商品图、品牌 SVG、字体、工厂视频、素材来源清单 | 逐项审查权利；不要因已在仓库中而默认可商用。 |
| `assets/responsive/` | 从主图生成的 WebP 候选图 | 通常可由获批原图重建，不必把不同品牌候选图复制过去。 |
| `image-data.js` | 图片像素尺寸、变体与 SHA-256 元数据 | 通过脚本生成，勿手工编辑。 |
| `site.config.js` | 当前品牌、商品、媒体 key、表单端点和图库列表 | 新项目必须重建；不得复制真实服务 URL。 |
| `locales/` | 英语/西班牙语文本内容 | 作为结构样例；品牌文案及事实全部重新审核。 |
| `content/stories.json` | 结构化文章内容源 | 只移植 schema/渲染思路，不带入未授权正文和媒体。 |
| `admin/` | 纯静态配置编辑器 | 适用于有 GitHub 仓库管理权限的编辑者；不是用户 CMS 或多租户服务。 |
| `google-apps-script/` | 服务端脚本、清单和部署说明 | 含具体业务邮箱/白名单思路；目标项目应复制后重新配置与授权。 |
| `tests/` | 配置、语言、图片、交互与传输模拟检查 | 选取契约层面的测试模式，夹具和期望值按新 schema 重写。 |
| `_site/` | 本地生成产物 | 不作为源码编辑；构建后可重新生成。 |
| `.birdview/` | 当前配置后台架构审查结果 | 是检查时的分析快照，不等于当前源码的完整或实时描述。 |
| `artifacts/` | 浏览器验收和截图记录，忽略提交 | 仅作本机证据；复刻时建立新的验收记录。 |

## 2. 素材来源与授权

`assets/asset-sources.json` 为素材列出本地文件、部分源 URL、本机原始文件路径、哈希或转换说明。它能帮助追溯来源，但不能证明已获商标、字体、照片、产品图或视频的商用许可。

新项目建立自己的素材登记，最少记录：

- 项目内相对路径和稳定素材名。
- 原始来源（提交者、原始文件或 URL）及取得日期。
- 权利人、许可/合同来源、允许用途与有效期。
- 是否裁切、去背景、压缩、改色或叠加文本。
- 发布尺寸、替代文字及需要的署名。

现有清单包含 `E:/ai-img/...` 等开发机绝对路径和 `levoit.com`/Shopify 外部资源记录；复刻时不要照搬不可用的本机路径。若不能确认授权，使用目标品牌自有/已许可素材替代。

## 3. 外部服务

### Google Apps Script

当前脚本同时接收订阅和询盘，但目的不同：订阅写入指定 Google 联系人和订阅标签；询盘发送到固定业务邮箱且不写订阅名单。页面通过隐藏表单提交，再用 `postMessage` 与随机请求 ID 识别 Apps Script 返回结果，避免把 iframe 加载当作成功。

文档描述的安全与运行限制包括输入校验、隐藏反机器人字段、速率/每日计数、锁和脱敏日志。来源参数不是身份认证，匿名公开端点也不能防住所有自动化请求。部署访问权限、People API、MailApp 授权和每日配额都依赖真实 Google 账号。

复刻前应明确：谁拥有脚本、谁接收邮件、收集哪些个人信息、保留多久、访客告知/同意文案、失效处理和人工退订流程。新项目部署后必须在目标账号下做真实提交并核对结果；本地模拟测试不能证明线上保存成功。

### GitHub 内容后台

后台页面由 GitHub OAuth 和 Pages Functions 中间件保护；Functions 管理固定数字账号 ID 白名单、OAuth state/PKCE 和签名会话，GitHub 发布 token 仍是独立用途，不自建账号库。配置草稿和 GitHub token 保存在当前浏览器 localStorage，没有云端草稿。GitHub token 有权代表编辑者写目标仓库，应使用最小仓库范围和最小权限，不在共享设备留存，不导入备份或配置文件。退出删除本机 GitHub 连接，保留草稿。真实 GitHub 登录、撤权和边缘缓存仍待线上验收。

本地 API mock 可以验证请求顺序和错误传播，但不验证真实 token scope、分支保护、Actions 权限、并发覆盖或 Pages 部署结果。审查快照指出 `admin.js` 仍耦合页面状态、草稿、序列化和 GitHub 传输；如目标后台继续增大，应先抽出独立发布传输边界并单独测试。

## 4. 部署与 SEO

- GitHub Actions 的 verify workflow 使用 Node.js 22 执行测试和构建检查，不部署站点；Cloudflare Pages 关联 main 分支，执行 `node scripts/build-site.cjs` 并发布 `_site/`，同一项目托管官网与 `/admin/`。后台通过 Pages Functions 使用服务端只读凭证查询与 commit SHA 匹配的生产部署状态。
- `_headers` 对后台设置不缓存和 noindex；中间件统一设置 private/no-store 与 noindex。为防编码路径绕过，`_routes.json` 将所有请求交给 Functions，公开官网不要求登录，但同样消耗函数额度。锁定依赖安装、GitHub OAuth 环境变量、缓存核查及本机验证见 `admin/README.md`。
- 正式域名由 Cloudflare Pages Custom domains 管理；站内正式 URL、robots 和生成的 sitemap 必须一致。GitHub Pages 专用 `CNAME` 和 `.nojekyll` 已移除。
- 文章生成页面使用独立 canonical/URL；首页 hash 商品详情仍以首页 canonical 为准。
- 发布白名单由 `scripts/build-site.cjs` 维护；新增公开资源时需要明确加入并检查输出，不能直接改成全仓复制。

## 5. 当前仓库状态及证据限制

整理知识库时，项目目录和父仓库都存在其他未提交改动。本文只记录读到的当前文件状态，不代表一个干净提交，也不对现有未提交修改作取舍。

已读取的权威材料包括项目 README、后台 README、文章说明、Google Apps Script README、当前共享配置和语言包、构建脚本、Apps Script 源码、后台模型/发布器、Pages workflow 及 `.birdview/review.json`。没有读取全部 `index.html`/`styles.css` 内容逐像素分析，也没有访问真实 Google 项目或 GitHub token。

本知识库写入过程不触发站点构建、表单、邮件、联系人修改、GitHub 发布或部署。若要确认生产环境状态，需在目标环境使用授权账号执行单独的线上验收。
