# atohome Content Studio

内容后台由静态编辑页面和 Cloudflare Pages Functions 组成，与官网由同一个 Cloudflare Pages 项目托管，入口为 `/admin/`。GitHub OAuth 验证身份，服务端固定账号 ID 白名单决定进入权限；中间件验证签名会话后才返回后台文件或部署状态。它读取站点现有的 site.config.js、locales/en.js 和 locales/es.js，编辑后可以：

- 修改品牌、默认语言、货币、Newsletter / Inquiry 服务配置。
- 新增、编辑和删除商品；维护分类、商品图片、价格、评分和英西双语名称、摘要、描述、规格、功能。
- 调整首页推荐商品顺序；编辑固定的四个主视觉轮播的两种语言。
- 直接上传图片、视频，按使用位置替换站点素材，通过缩略图维护工厂画廊。
- 通过分组表单编辑页面文案、采购合作 FAQ、交互提示和信息弹窗。
- 导出包含配置与素材的 ZIP 发布包，或包含上传素材的 JSON 草稿备份。
- 通过 Git Data API 将配置、上传素材和图片适配信息写入一个 commit，由已连接此仓库的 Cloudflare Pages 构建部署。

GitHub token 只存在当前浏览器的 localStorage，不会进入配置文件、备份或提交。建议使用 fine-grained token，仅授予目标仓库的 Contents Read and write 权限。`github-publisher.js` 通过注入的 `fetch` 处理 Git Data API 提交，不读取页面状态或本地存储；文本及二进制素材一起写入一个原子 commit，由 Cloudflare Pages 的 Git 集成触发部署。后台会通过同源 Pages Functions API 查询与该 commit SHA 完全匹配的 Cloudflare Pages 生产部署，并显示等待、构建中、成功或失败。Cloudflare API Token、Account ID 和 Pages 项目名只配置在 Pages 服务端环境中，不进入浏览器、备份或提交；状态接口未配置或不可用时，仍需在 Cloudflare 控制台核查。

后台不自建密码和账号数据库；进入权限由服务端 GitHub ID 白名单管理，发布权限仍由独立 GitHub Token 管理。草稿保存在当前浏览器，跨设备协作使用 JSON 或 GitHub commit。

## 后台授权配置

当前使用 GitHub 登录，不需要启用 Cloudflare Access、填写其账单信息或注册额外身份服务。实际 Pages 请求仍受账号现有额度约束。部署前配置：

1. 在 [GitHub OAuth Apps](https://github.com/settings/developers) 新建 OAuth App。名称可填 `Atohome Content Studio`，Homepage URL 为 `https://atohome.cn`，Authorization callback URL 必须为 `https://atohome.cn/admin/auth/callback`。OAuth App 创建必须由账号所有者在 GitHub 完成。
2. 在 Pages Production 和 Preview 配置以下变量。所有环境都使用正式 `ADMIN_ORIGIN`；预览域名不开放后台。

| 变量 | 类型及用途 |
| --- | --- |
| `ADMIN_ORIGIN` | Text，`https://atohome.cn`，不带路径 |
| `GITHUB_OAUTH_CLIENT_ID` | OAuth App 的 Client ID |
| `GITHUB_OAUTH_CLIENT_SECRET` | Secret，OAuth App 生成的 Client Secret，仅服务端使用 |
| `ADMIN_SESSION_SECRET` | Secret，至少 32 字节加密随机数的 base64url 编码；轮换会令全部既有会话失效 |
| `ADMIN_GITHUB_IDS` | Secret，逗号分隔的管理员固定数字 ID，由 GitHub `/users/{username}` 核验，不填写邮箱或可更名的 login |

3. 构建使用 `npm ci --ignore-scripts && node scripts/build-site.cjs`，输出 `_site`。Functions、包清单与 `node_modules/` 不复制到静态目录。
4. 核对 Cache Rules，清理后台及状态接口已有缓存；成功与拒绝响应均应带 `Cache-Control: private, no-store` 和 `X-Robots-Tag: noindex, nofollow`。
5. 配置并发布后，分别验证匿名、白名单及非白名单账号、过期会话、直接文件、编码路径和预览域名。白名单可登录；匿名不能读取后台文件与状态；官网继续公开。未配置时返回 503，不提供关闭校验的开关。

登录入口 `/admin/auth/login` 生成随机 state 与 PKCE，回调服务端交换授权码并查询 GitHub 当前账号。登录不请求仓库 scope；GitHub OAuth Token 不返回浏览器、不保存到 localStorage。中间件用 `jose` 验证最多 8 小时的 HS256 会话，要求正确用途、签发方、接收方、账号 ID 和有效期；cookie 使用 `__Host-` 前缀、Secure、HttpOnly、SameSite=Lax 与 Path=/。

### GitHub 登录诊断

登录失败时只根据响应中的 `code` 和可选的数字 `upstream_status` 排查；不要分享完整回调 URL、授权码、Cookie、token、Secret 或带凭据的截图。各 code 仅说明失败边界，不会放宽授权或账号白名单：

| 诊断码 | 下一步 |
| --- | --- |
| `github_redirect_uri_mismatch` | 确认 GitHub OAuth App 的回调 URL 与登录请求中的正式地址完全一致：`https://atohome.cn/admin/auth/callback`；检查应用是否为本次部署使用的同一个 Client ID。 |
| `github_client_credentials_invalid` | 在同一个 OAuth App 核对 Pages Production 的 Client ID 和最新 Client Secret；如已重新生成 Secret，更新 Secret 后重新部署。不在聊天或日志中粘贴凭据。 |
| `github_app_suspended` | 检查 OAuth App 在 GitHub 中的状态。 |
| `github_email_unverified` | 先在 GitHub 验证账号的主邮箱，再重新从本站开始登录。 |
| `github_authorization_rejected`、`oauth_authorization_denied` | 在 GitHub 中重新授权；若重试后仍然发生，提供诊断码，不要分享授权回调参数。 |
| `github_token_request_timeout`、`github_identity_request_timeout` | Pages Functions 到 GitHub 的请求在 8 秒内未完成；检查 Cloudflare 到 GitHub 的出站连通性，稍后重试。 |
| `github_token_request_failed`、`github_identity_request_failed` | Pages Functions 到 GitHub 的请求未建立成功；检查 Cloudflare Functions 运行日志中的异常类型，不要回传异常正文。 |
| `github_token_http_error`、`github_identity_http_error` | 查看安全显示的 `upstream_status`。`429` 表示上游限流；`403` 也可能与 GitHub 拒绝该次 API 请求有关。核实 GitHub 状态与请求额度后再重试。 |
| `github_token_exchange_rejected`、`github_token_response_invalid`、`github_identity_response_invalid` | GitHub 响应未通过预期校验；核实 OAuth App 配置与服务端部署版本，不要把上游正文或 token 加入日志。 |
| `github_code_rejected`、`github_token_rejected` | 授权码只能使用一次；重新从正式域名开始完整登录，不要重复打开旧回调页。 |
| `github_scope_rejected` | 检查 OAuth App 当前授权是否包含超出身份读取所需的权限；不要给后台登录添加仓库写入权限。 |
| `github_account_not_allowed` | 确认当前 GitHub 账号的固定数字 ID 已列入 `ADMIN_GITHUB_IDS`，而不是填写用户名或姓名；更改后重新部署。 |
| `oauth_state_cookie_missing`、`oauth_state_invalid`、`oauth_state_mismatch` | 确认浏览器允许 `atohome.cn` 的安全 Cookie，并从本站 `/admin/` 重新发起登录；不要复用旧回调链接。 |
| `oauth_session_signing_failed`、`oauth_callback_internal_error`、`oauth_login_initialization_failed` | 在 Cloudflare Pages 核实最新部署状态与配置是否已生效；勿将 Secret 内容发到工单或聊天。 |

如果新版本仍返回旧的 `auth_unavailable`，先在 Cloudflare 确认最新 commit 的 Production 部署已成功；该旧码无法确定失败发生在哪个 OAuth 阶段。之后只提供诊断 `code`、可选的数字状态，以及登录是否已完成 GitHub 授权这类现象；不要提供授权码、完整回调地址、Cookie、token 或 Secret。

`_routes.json` 包含 `/*`：全部路径先经过同一处规范化，避免编码或斜杠差异绕过保护；公开路径继续处理但仍消耗 Functions 请求额度。`pages.dev`、分支预览和其他别名上的后台拒绝访问。不要改回只匹配 `/admin/*` 的路由。

点击“退出后台”会停止轮询、尝试清除本机 GitHub 发布连接，再向 `/admin/auth/logout` 发送同源 POST，服务端清理会话 cookie 后回到官网。草稿和 IndexedDB 素材保留。若本机删除失败会明确告知；服务端退出失败则提示重试，不显示假成功。登录失效时自动轮询停止，重新登录不自动重试发布。

撤权时从 `ADMIN_GITHUB_IDS` 删除账号 ID 并部署，后续请求即拒绝；轮换会话密钥可撤销全部会话。此方案不提供独立设备撤销。另行撤销 GitHub 发布 Token 或仓库权限才能移除发布能力；已下载页面、草稿与本机凭证无法收回。

2026-12-10 已通过 Pages API 配置两环境的 `ADMIN_ORIGIN`、预览账号与项目标识及依赖构建命令。GitHub App 凭证及真实登录验收另行完成；不把本地测试等同于线上加锁。旧 Access 方案为历史记录，不是当前配置前置条件。

## 部署状态配置

在 Cloudflare 控制台进入 Workers & Pages → 现有 atohome 项目 → Settings → Variables and Secrets，为 Production 配置以下环境变量，供 `functions/api/deployments/[sha].js` 从 `context.env` 读取：

- `CLOUDFLARE_API_TOKEN`：使用 Secret 类型，仅授予目标 Account 的 Cloudflare Pages Read 权限。
- `CLOUDFLARE_ACCOUNT_ID`：Cloudflare Account ID。
- `CLOUDFLARE_PAGES_PROJECT`：Pages 项目名。

构建命令使用上文的依赖安装与构建命令、输出目录保持 `_site`，`functions/` 留在项目根目录，由 Pages Git 集成识别和编译，不复制为静态资源。保存 GitHub OAuth 及状态环境变量后重新部署，访问 `https://atohome.cn/admin/`。无需 Vercel 账号。不要将个人 Wrangler OAuth Token 或 OAuth App 管理凭证当作 `CLOUDFLARE_API_TOKEN`。

`_site/_routes.json` 将所有路径交给统一中间件。官网、图片仍公开，后台 HTML/JS/CSS 与状态 API 经授权才返回。`_headers` 对后台设置 no-store 和 noindex；中间件为受保护响应显式设置私有缓存及 noindex，后台不加入 sitemap。

后台构建使用显式文件清单，并把同一份原始 `site.config.js` 生成到 `_site/admin/site.config.js` 供编辑器读取，保留仓库相对媒体路径。官网使用原有构建后的 URL；不要手工编辑 `_site/` 中的配置副本。

后台只将最近一次 GitHub commit SHA 保存在当前浏览器，并按 SHA 查询最新 100 条生产部署。Cloudflare Pages API 单页上限为 25 条，服务端每页读取 25 条、最多 4 页，所有分页共用 8 秒查询超时；Token 不会返回给客户端。每 10 秒查询一次，最多自动查询 12 次，之后可以手动重查。只有最后 deploy 阶段成功才显示部署成功并提供 Cloudflare 部署链接，中间构建步骤成功仍继续等待。未找到匹配部署时显示等待；部署失败、已取消、已跳过、查询接口不可用和 GitHub 提交失败分别显示。

本地 `python -m http.server` 只提供静态文件，不运行 Pages Functions，不能验证后台授权；勿暴露公网。验证函数时先安装依赖并构建，再运行 `npx wrangler pages dev _site`。未配置 GitHub 登录时后台返回 503，公开页面正常；本机 HTTP 域名不能作为真实 OAuth 回调。绑定可放在已忽略的 `.dev.vars`，不得提交。真实登录必须在正式 HTTPS 域名验收。

浏览器草稿、上传文件和 GitHub Token 按网站来源隔离。从其他域名迁来时，先在旧后台下载 JSON 备份，再到新地址登录、导入并重新填写 GitHub Token。后台进入身份验证与现有发布权限分别配置；不会自动把登录授权变成仓库写权限。

## 上传与替换素材

1. 打开“媒体与画廊”，点击“上传图片或视频”，或在素材卡片上点击“替换图片／视频”。
2. 编辑工厂画廊时，直接上传文件或展开“从现有素材选择”，点击缩略图。视频上传后自动生成封面，也可单独替换封面。
3. 填写必要的英文、西班牙文标题与媒体说明，点击“保存画廊”。尺寸、文件路径和内部引用名无需填写。
4. 前往“导出与发布”，发布到 GitHub；上传素材与配置一起提交。文件选择成功表示已保存到本机草稿，尚未上线。

图片支持 JPG、PNG、WebP，原文件上限 20 MB／4000 万像素；自动按比例缩小到最长边不超过 2560 像素，生成 WebP、响应式版本、真实尺寸与 SHA-256 元数据。视频支持 MP4、WebM，上限 40 MB，浏览器须能解码所选视频。文件类型错误、读取失败、存储空间不足时显示错误，保留原引用。

配置草稿保存在 localStorage，上传文件保存在同源 IndexedDB，刷新后可恢复。清理浏览器数据会删除未发布文件；跨设备前下载 JSON 备份。备份包含所引用的本机素材，导入时重新处理并自动关联，无需重新填写引用名。发布前若发现引用了本机缺失的上传文件，会阻止提交并提示重新选择。

ZIP 发布包包含三份配置、本机上传且正在引用的素材、响应式文件及更新后的 `image-data.js`，按原路径解压到仓库后可正常构建。它不包含仓库原有全部素材。没有上传文件时只包含三份配置。`media-uploads.js` 负责文件处理和本机存储，`media-editor.js` 负责缩略图选择及编辑；既有配置模型继续统一负责字段和引用校验。

普通编辑路径按页面、语言、商品、媒体和服务分组。商品规格使用可增删的名称／内容行；保存、导出和提交共用字段校验，检查必填项、URL、稳定 ID、媒体引用、双语列表和占位符。错误显示在字段旁，校验失败不替换草稿。画廊保留现有 9 张图片、3–6 段视频。

完整 JSON 位于“导出与发布 → 专家工具”。导入会先校验 `config`、`locales.en` 和 `locales.es`，拒绝凭证、危险对象键和不兼容结构，通过后先下载当前草稿备份。结构有效但尚有字段错误的本机草稿可在刷新后恢复修正；无法读取的原始草稿也可在专家工具中下载。

运行 `node --test tests/*.test.cjs` 验证配置契约及现有站点回归。浏览器验收记录在本机忽略目录 `artifacts/config-editor/`。
