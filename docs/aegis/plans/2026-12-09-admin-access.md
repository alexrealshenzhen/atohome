# 后台进入授权实施计划

## Goal

实现已确认的 `docs/aegis/specs/2026-12-09-admin-access-design.md`：后台进入必须取得 Cloudflare Access 授权，页面与状态 API 共用唯一鉴权边界；未配置授权时默认拒绝。用户已确认方案并提供三个管理员邮箱，名单仅用于控制台配置，不写入仓库。

## Architecture

实施前修订：官方插件 1.0.5 源码的 generateValidator 对 iss/aud/exp 使用可选检查、onRequest 吞掉校验异常并返回 302；与文档及确认的严格边界不符。改用 `jose` 的 jwtVerify（RS256 + requiredClaims + 精确 issuer/audience）和 createRemoteJWKSet（有界缓存与超时），不自行实现密码算法。退出直接使用 Cloudflare 原生 `/cdn-cgi/access/logout`，保持会话失效后也可退出；不增加服务端退出业务接口。下文插件与退出接口的原始分解由此修订替代。

- Access 是身份、白名单与会话的唯一 owner；`functions/_middleware.js` 复用官方 Pages 插件验证 JWT，校验后才返回后台页面或执行状态查询。
- `_routes.json` 使用 `/*` 让所有请求先经过根级中间件；公开官网继续公开处理。默认只允许 `ADMIN_ORIGIN` 指定的正式域名提供后台，编码路径不能绕过规范化。
- 受保护响应一律 private/no-store；Access 缺配置、凭证无效或校验异常均不能放行。
- 退出通过现有 `/admin/` 命名空间中的受保护服务端退出路径调用官方 URL 工具；客户端先停止轮询、移除 GitHub Token，再导航退出，保留草稿。

## Tech Stack

Node.js 22+、原生浏览器 JS、Cloudflare Pages Functions、`jose`、node:test。保留 CommonJS 浏览器模块与 ESM Functions 的既有格式，不改整个项目的模块类型。

## Baseline / Authority Refs

- 用户“好的”确认上一轮授权设计；白名单由当前会话明确提供，不写入文档或测试。
- 已读取：设计、README、admin README、现有构建白名单、路由、响应头、状态 API、后台客户端、Cloudflare 迁移计划、相关测试和 Cloudflare 官方插件文档。
- BaselineUsage：现有磁盘状态为执行基线，保留已有未提交修改；不创建脱离这些修改的干净 checkout。
- Requirement Ready：ready；ArchitectureReviewRequired：yes；TDD Route：light，安全边界使用真实签名凭证及针对性测试。

## Compatibility Boundary

- 保留配置与草稿结构、IndexedDB 素材、GitHub 提交与部署状态 URL；增加未授权的错误分支，不修改业务状态语义。
- 不提交、推送或部署未验收的工作；不写入管理员邮箱、现有凭证或私有环境配置。
- 已将准备修改的现有文件快照保存于忽略目录 `artifacts/admin-access/before/`。需要恢复时按文件对比本次修改，不回退其他工作。

## Verification

1. 中间件：有效签名、过期/伪造/错误应用、缺配置、别名、缓存、异常、API 未执行。
2. 客户端：401/403、Access 重定向/HTML、网络故障、退出保留草稿而清除 Token。
3. 路由与构建：后台资源进入 Functions，公开站点不进入；无依赖/内部源码泄露。
4. `node --test tests/*.test.cjs`、`node scripts/build-site.cjs`、Functions 打包及 HTTP 烟测、`git diff --check`。
5. 控制台环境可用后配置 Access 并完成真实邮箱登录、匿名与别名绕过验收；没有控制台权限时明确保留该外部边界，不宣称上线。

## Tasks

### 1. 接入依赖与统一中间件

- 文件：新增 package.json/锁文件、functions/_middleware.js、tests/admin-access.test.cjs；调整 .gitignore、CI。
- 安装并固定官方插件版本，核对插件对失效和签名校验异常的真实行为；测试通过本地 JWKS 服务提供测试公钥，不访问真实账号。
- 中间件使用注入插件工厂测试平台异常边界，成功路径必须同时覆盖真实插件和真实签名。响应头与配置校验集中表达。
- 对受保护资源校验规范 URL、正式域名、Access 环境配置；所有拒绝响应禁止缓存；公开资源直接交给后续处理。
- `node --test tests/admin-access.test.cjs`。

### 2. 封闭路由与公共缓存

- 文件：_routes.json、functions/api/deployments/[sha].js、tests/cloudflare-admin.test.cjs、tests/deployment-status-api.test.cjs。
- include 覆盖 `/admin`、`/admin/*`、`/api/deployments`、`/api/deployments/*`；不添加绕过排除项。
- 删除状态 API 公共缓存常量和调用参数，所有状态响应为 private/no-store；保留错误、状态映射与 SHA 匹配。
- `node --test tests/admin-access.test.cjs tests/cloudflare-admin.test.cjs tests/deployment-status-api.test.cjs`。

### 3. 退出与登录失效处理

- 文件：新增 admin/access-session.js、tests/access-session.test.cjs；修改 admin/index.html、admin/admin.js、admin/deployment-status.js、scripts/build-site.cjs 与状态客户端测试。
- 短客户端模块负责检测 Access 登录响应和退出的 Token 清理，不管理第二份身份或会话。
- 后台增加退出入口，明示草稿保留；清理失败时显式提示并仍退出 Access，不声称本机凭证已删除。
- 状态查询禁用登录重定向跟随，401/403、opaque redirect 与登录 HTML 显示重新登录入口，停止自动轮询；正常接口故障仍显示服务不可用。
- `node --test tests/access-session.test.cjs tests/deployment-status.test.cjs tests/cloudflare-admin.test.cjs tests/asset-versions.test.cjs`。

### 4. 配置、回归与收尾

- 文件：README、admin README、知识库架构说明、设计状态、工作记录与索引；实施后记录 ADR 与基线同步。
- 文档提供管理员 Allow 邮箱策略、OTP、8 小时会话、应用两组路径、Production/Preview 三项配置、依赖安装、会话撤销与缓存清理步骤。
- 在授权和工具可用范围内完成账号配置；配置前先验证代码，不绕过账号权限或写入已有秘密文件。
- 执行全套验证、查看本次相对快照的 diff，记录未覆盖的真实邮箱、缓存与线上域名边界。

## Complexity / Integrity / Retirement

- 将身份逻辑放在独立短中间件和短客户端模块；现有 admin.js 仅增加接线，不引入另一个授权源或账号库。
- 公开后台与公共 API 缓存属于本次替换的旧路径；删除原缓存常量，更新“后台静态绕过函数”测试和文档，不保留可切换放行模式。
- 新依赖只服务官方 JWT 校验，锁定版本；构建清单不复制 node_modules、包清单、函数源码或控制台配置。
- ADR 信号：由 Access 管理身份、Functions 验证授权凭证，后台静态访问进入函数边界；记录测试证据及真实部署验收缺口。
