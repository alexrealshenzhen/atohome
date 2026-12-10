# 后台进入授权方案

日期：2026-12-09。状态：方案及实现基线；本地已实施，线上 Access 尚未配置或验收。

实施核对补充：用户已确认本方案。实际安装并阅读官方插件 1.0.5 后发现，它将校验异常统一转成 302，并允许 JWT 缺少 iss/aud/exp，与文档声称的失败返回 403 不一致。实施改用 `jose` 作为唯一 JWT 验证器，强制要求 issuer、audience、expiry，复用标准库的签名校验与 JWKS 缓存；Access 仍是唯一身份与白名单 owner。以下有关官方插件的选择由此补充替代。退出使用 Cloudflare 原生 `/cdn-cgi/access/logout`，避免会话已经失效时还必须先通过后台鉴权才能退出。

## 1. 结论与范围

推荐使用 **Cloudflare Access 邮箱白名单 + 邮箱一次性验证码（OTP）**，在现有 Pages Functions 中使用 Cloudflare 官方插件验证 Access JWT。只有获准邮箱完成登录后，才能取得后台页面及访问后台接口。

默认场景是站长与少量指定维护者，第一版所有获准人员使用同一后台权限。管理员邮箱在配置时填写，不写入仓库。本方案交付到设计文档，不包含代码实现或控制台变更。

核心不变量：**任何线上入口都不能在未经授权的情况下返回后台页面或后台接口数据；授权配置缺失、校验失败时拒绝访问。**

## 2. 当前事实与依据

- `README.md`、`admin/README.md`：官网与 `/admin/` 共用 Cloudflare Pages，后台没有账号系统，浏览器通过 GitHub Token 发布。
- `scripts/build-site.cjs:14`、`:131`：后台 HTML、JS、CSS 和原始配置副本通过显式清单发布到 `_site/admin/`。
- `_routes.json`：目前只有 `/api/deployments/*` 经过 Functions，后台页面直接静态返回。
- `_headers`：后台设置了 no-store、noindex。这两者分别控制缓存和索引，不构成访问授权。
- `functions/api/deployments/[sha].js`：只读部署状态接口没有用户鉴权，成功响应使用公共缓存策略。
- `admin/admin.js`：GitHub Token 保存在 localStorage，草稿与上传文件也保存在浏览器。GitHub 发布权限与后台进入权限是两种不同权限。
- 当前工作区已有后台迁移等未提交改动，本设计以磁盘上的当前版本为依据，不改动这些实现。

已核对的 Cloudflare 官方文档：

- [自托管应用](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/)：支持一个应用配置多个公开路径；应用默认拒绝，必须匹配 Allow 策略；源站需要验证应用 Token。
- [Pages Access 插件](https://developers.cloudflare.com/pages/functions/plugins/cloudflare-access/)：提供 `@cloudflare/pages-plugin-cloudflare-access`，按团队域名与应用 audience 验证 JWT，失败返回 403，并提供登录、退出 URL 工具。

## 3. 方案比较

| 方案 | 使用方式与代价 | 判断 |
| --- | --- | --- |
| Cloudflare Access | 指定邮箱收验证码；身份、白名单、会话和撤权交由现有云平台管理 | 推荐，契合当前 Pages 架构 |
| 自建管理员密码登录 | 自建密码哈希、会话、限流、CSRF 与密码轮换；少量账号也需要维护这些边界 | 可以实现，但当前收益不足以抵消维护成本 |
| GitHub OAuth | 登录后核对指定账号或仓库权限；需 OAuth 应用、回调、会话和权限映射 | 适合以后明确要求 GitHub 身份统一管理时采用 |

本次复用 Cloudflare 作为身份与授权的唯一管理方。Functions 只校验平台签发的凭证，不再维护第二份管理员白名单，不自写 JWT 加密校验算法。

## 4. 管理员体验

1. 访问 `https://atohome.cn/admin/`，由 Access 展示登录页。
2. 输入管理员邮箱，完成邮件验证码验证；只有匹配邮箱白名单的身份可以进入。仅完成邮箱验证不等于取得后台权限。
3. 进入现有内容后台，继续编辑、导出和使用自己的 GitHub Token 发布。
4. 默认应用会话为 8 小时，到期后重新登录。验证码是邮箱身份验证，本方案不将其称为多因素认证。
5. 增加“退出后台”：停止轮询，清除当前浏览器保存的 GitHub Token，跳转官方 Access 退出地址。草稿和上传素材保留，操作旁说明此设备仍保留草稿。
6. 移除维护者时，在 Access 删除其授权并撤销现有会话。若其也失去发布权限，另行撤销相应 GitHub Token 或仓库权限；两者不能互相替代。

第一版不提供自助注册、找回密码、角色管理或管理员管理页面。白名单由站点负责人在 Cloudflare 控制台维护。

## 5. 访问边界与数据流

```mermaid
flowchart LR
    U[管理员访问后台] --> A[Cloudflare Access\n邮箱验证与白名单]
    A --> M[Pages Functions\n官方插件验证 JWT]
    M --> S[后台静态资源]
    M --> D[只读部署状态 API]
    S --> G[现有 GitHub Token 发布]
```

### 5.1 Access 配置

- 在一个 self-hosted Access 应用中配置正式域名的 `/admin` 及全部子路径、`/api/deployments` 及全部子路径，统一使用一个应用 audience。
- Allow 策略仅列出指定管理员邮箱；不使用 Everyone，不添加 Bypass 策略，不向全公司邮箱域名自动放开。
- 开启邮箱 OTP，设置 8 小时应用会话。名单、会话、登录记录的唯一管理入口是 Access。
- 正式官网首页、商品、文章、图片及公开配置继续按现有公开站点运行；公开站点使用的配置本身不是管理员秘密。

### 5.2 Pages Functions 边界

- 新增根级 `functions/_middleware.js`，集中保护上述后台命名空间，业务 API 不再复制身份校验。
- `_routes.json` 的 include 覆盖 `/admin`、`/admin/*`、`/api/deployments`、`/api/deployments/*`；exclude 不得绕过这些路径。后台静态页面因此也先经过中间件，校验通过后才返回文件。
- 受保护资源仅在配置的正式域名提供。`pages.dev`、分支预览域名和其他别名上的后台路径返回拒绝，不作为后台入口；官方 Access 应用不能替代这层覆盖所有部署入口的边界。
- 使用官方插件验证 JWT 签名及其有效期、issuer、应用 audience；不能仅解码 JWT 或信任传入的邮箱头。拒绝缺失、伪造、过期及属于其他应用的凭证。
- 使用部署配置 `CF_ACCESS_TEAM_DOMAIN`、`CF_ACCESS_AUD`、`ADMIN_ORIGIN`。它们不包含管理员邮箱或私钥；缺少配置返回 503 并关闭后台访问，校验失败返回 401/403。不得因配置缺失而放行。
- 插件校验失败默认返回 403；中间件负责统一后台 API 的 JSON 错误格式。校验服务异常返回 503，明确区分未授权与服务不可用。
- 若未来增加其他后台 API，必须同步纳入同一授权应用、中间件路径与路由验收，不能只给页面加锁。

### 5.3 缓存与前端行为

- 所有受保护响应，包括后台文件、API 成功和错误响应，统一使用 `Cache-Control: private, no-store`。部署状态 API 停用目前的公共短缓存。
- 中间件显式设置响应头；不能依赖静态 `_headers` 覆盖 Functions 返回的响应。后台继续 noindex，官网索引规则不变。
- 上线时核对 Cloudflare Cache Rules，清理可能存在的后台与状态 API 旧缓存，确保缓存不能跳过授权边界。
- Access 在会话失效时可能先返回登录重定向或 HTML，前端需识别 401/403、登录重定向与非 JSON 响应，停止轮询并提示重新登录，不把登录页解析成部署结果。
- 会话过期不自动删除草稿，不自动重试发布。重新登录使用同源后台地址，恢复现有浏览器草稿。

## 6. 改动清单与落地顺序

| 位置 | 计划改动 |
| --- | --- |
| Cloudflare 控制台 | 建立 Access 应用、邮箱 Allow 策略、OTP、会话与 Production/Preview 环境配置 |
| `package.json`、锁文件、`.gitignore` | 引入官方插件依赖，锁定版本并忽略 node_modules；保持 Node.js 22 构建 |
| `functions/_middleware.js` | 统一域名限制、JWT 校验、错误响应与保护资源的响应头 |
| `_routes.json` | 让后台静态资源与部署状态接口进入中间件 |
| `functions/api/deployments/[sha].js` | 移除公共缓存策略，保留原有状态查询契约 |
| `admin/index.html`、`admin/admin.js`、`admin/deployment-status.js` | 增加退出入口、清理本机 GitHub Token、登录失效提示 |
| `tests/` | 路由覆盖、鉴权、缓存、退出与会话失效的针对性测试 |
| `README.md`、`admin/README.md`、架构说明 | 同步授权、配置、撤权和本地验证方式 |

先完成代码与隔离测试，再配置 Access 与部署环境，最后部署并进行匿名和授权访问验收。Pages 构建须先安装锁定依赖；不改变现有 `_site` 输出目录和 Git 集成发布方式。

Production 和 Preview 都默认拒绝未配置授权的后台。Python 静态服务器仅用于本机页面预览，不能证明鉴权有效；使用 Wrangler 验证真实中间件。本方案不引入生产可用的“关闭鉴权”开关。

## 7. 验收标准

| 场景 | 必须观察到的结果 |
| --- | --- |
| 无痕访问 `/admin`、`/admin/`、`/admin/index.html` | 登录挑战或拒绝，不能取得后台 HTML |
| 匿名直接请求 `/admin/admin.js`、`/admin/site.config.js` | 登录挑战或拒绝，不能取得受保护文件 |
| 匿名或伪造凭证请求部署状态 API | 不返回部署数据，不调用 Cloudflare 状态查询 |
| 白名单邮箱完成 OTP | 可以进入后台，编辑、导出、GitHub 提交与状态查询可正常完成 |
| 非白名单邮箱验证成功 | 仍不能进入后台 |
| 缺凭证、伪造签名、过期凭证、错误 issuer/audience | 在中间件处被拒绝 |
| 缺少授权配置或校验服务异常 | 拒绝访问，错误显性可见，没有静态放行 |
| `pages.dev`、分支预览、www 或其他别名上的后台路径 | 拒绝或先规范化至正式域名后要求授权，不能直接返回后台 |
| 直接文件 URL、尾斜杠、查询参数、URL 编码及平台规范化路径 | 不能通过路由与静态文件解析差异绕过授权；必须在真实 Pages 上验证 |
| 已登录用户访问后，再由匿名用户请求同一资源 | 不因缓存取得后台页面或接口数据 |
| 会话失效、退出、撤销现有会话 | 下一次线上受保护请求失败；退出操作移除本机 GitHub Token，草稿仍在 |
| 首页、双语商品页、询盘和订阅 | 正常公开，未误加登录或 noindex |

自动验证复用 `node --test tests/*.test.cjs` 与构建检查，增加真实 Pages/Wrangler HTTP 烟测。`tests/cloudflare-admin.test.cjs` 现有“后台完全绕过 Functions”断言需要改为上述受保护路由契约。

## 8. 明确限制与实施前所需信息

- 实施配置时需要指定管理员邮箱，以及现有 Cloudflare 账号的 Access 配置权限；当前不要求用户先提供这些信息才能评审方案。
- 上线前实测管理员邮箱收验证码的延迟与可达性，并核对账号当前 Access 套餐与席位规则，不预先承诺费用或邮件送达效果。
- Access 控制后续线上请求，不能收回用户已经下载的页面、浏览器草稿或凭证；已加载页面仍可能离线编辑。撤销 GitHub 发布权限必须在 GitHub 完成。
- 当前 GitHub Token 保存在同源 localStorage 的既有风险仍存在。独立后台域名隔离、发布凭证迁移至服务端、细分编辑/发布角色属于后续单独方案，本次不混入实现。
- 本轮只完成方案和源码核对，未配置真实 Access 应用、未测试邮件登录、未部署，也不表示当前后台已经受到保护。

## 9. 设计核对记录

- TaskIntent：解决未经授权进入后台的问题；成功证据是完整的保护范围、唯一身份 owner、明确异常行为和可执行验收；本轮到方案交付停止。
- BaselineReadSet / Usage：已读当前 README、admin README、构建清单、路由、响应头、部署状态 API 和客户端、2026-12-09 Cloudflare 迁移计划及官方文档；没有把历史托管方案当作当前运行事实。
- Requirement Ready：设计所需信息已满足；“少量指定管理员、统一后台权限”为显式默认，具体名单在配置阶段提供。
- ImpactStatement：影响后台访问链路、Functions 路由、私有缓存和退出行为；不改变内容格式、草稿存储结构与 GitHub 发布权限模型。
- Architecture Integrity / Existence Check：复用 Access 身份 owner 和现有 Pages Functions 边界；中间件验证凭证，不创建第二账号系统或白名单；官方插件有明确的签名校验用途。
- Product Risk：取得低维护成本的后台门禁，代价是依赖验证码投递及后台请求消耗 Functions 额度。官网静态请求继续按原路由处理。
- Complexity Check：鉴权放在独立短中间件，避免向现有大型 admin.js 填入身份逻辑。新增依赖仅服务官方 JWT 校验；当前文档变更不增加运行时复杂度。
- ArchitectureReviewRequired：yes，实施后需核对受保护路由、缓存、域名覆盖和唯一授权 owner。
- Baseline Alignment：方案与现有 Cloudflare 部署边界对齐；“无账号系统”细化为“由 Access 管理身份，不自建账号库”。设计仍待评审，运行时需求尚未验收。
- ADR 信号：实施后记录后台由 Access 授权、Pages Functions 验证凭证的边界，并同步架构说明；本轮不把草案写成已接受的架构决策。
- 验证边界：本轮可核对设计与源码、官方文档的一致性；线上访问控制、邮件送达和缓存行为仍需实施后的验收证据。
