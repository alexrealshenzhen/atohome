# GitHub 后台登录实施计划

## Goal

执行用户已批准的 `../specs/2026-12-10-admin-login-without-billing.md` GitHub OAuth 方案，替换未上线的 Access 实现，不填写账单信息。成功证据：OAuth 回调、签名会话、当前账号白名单、静态文件与状态 API 保护、退出及官网回归通过；真实登录受 OAuth App 配置边界约束。

## Architecture / Tech Stack

现有 Cloudflare Pages Functions + 原生浏览器 JS + `jose`。`functions/_middleware.js` 保持所有请求的路径规范化和统一门禁；独立短服务器模块负责配置/会话及 GitHub OAuth。`/admin/auth/login`、`callback`、`logout` 是唯一认证端点；会话 cookie 使用 `__Host-`、Secure、HttpOnly、SameSite=Lax、Path=/，8 小时有效。OAuth state cookie 最长 10 分钟，签名绑定随机 state 和 PKCE verifier，回调一次消费，GitHub 授权码只能使用一次。

配置：`ADMIN_ORIGIN`、`GITHUB_OAUTH_CLIENT_ID`、`GITHUB_OAUTH_CLIENT_SECRET`、`ADMIN_SESSION_SECRET`（至少 32 随机字节的 base64url）、`ADMIN_GITHUB_IDS`（固定数字 ID 列表）。身份只取 GitHub `/user` 响应的数字 ID，不申请仓库 scope；发布继续使用现有独立 GitHub Token。

## Baseline / Authority Refs

- 用户“好的”明确批准 GitHub 登录替代方案。此前“继续配置”授权延续；不重问已授权工作。
- 已读：替代 spec、Access 检查点、当前中间件/客户端、构建白名单、node:test、README 和后台说明。
- 当前工作树包含用户已有未提交工作，直接在其上窄改；备份本次文件到忽略的 artifacts，不 reset、不创建丢失未提交工作的工作树。
- Requirement Ready：ready。ArchitectureReviewRequired：yes。TDD Route：light；安全边界以真实签名和模拟 OAuth 交换测试，不访问真实 token。

## Compatibility / Retirement / Complexity

- 保留草稿与 IndexedDB、配置格式、GitHub 发布及部署状态 URL；退出改同源 POST 并验证 Origin。无会话时只给页面导航登录跳转，API 与静态脚本拒绝。
- 用单一 GitHub 会话 owner 替换 Access JWT/JWKS/团队变量/退出地址，不保留第二登录模式。删除对象均为 code-retirement，无持久身份或业务数据删除。
- 根路由仍 `/*`，别名仍拒绝，未配配置拒绝。服务端响应私有且 noindex；认证错误不回显 token、code 或秘密。
- 预期会话及 OAuth 模块各小于 250 行，避免扩张 admin.js；两者分工为纯会话契约和外部身份交换。

## Tasks / Verification

1. 服务端：新增短认证模块，替换 middleware 和 admin-access 测试，新增 OAuth 流程测试。覆盖配置缺失、有效/伪造/过期/错误用途会话、移除白名单、路径/别名、签名 state/过期/重放限制、PKCE、交换错误、无仓库 scope、退出 CSRF。`node --test tests/admin-access.test.cjs tests/github-oauth.test.cjs`。
2. 浏览器：`admin/access-session.js` 改异步 POST logout、清本机 GitHub 设置、显示清理失败；`admin/admin.js` 接线与登录恢复，保留草稿；更新 targeted tests。`node --test tests/access-session.test.cjs tests/deployment-status.test.cjs tests/cloudflare-admin.test.cjs`。
3. 更新 README/后台/架构/工作记录，移除活跃 Access 配置说明，提供 OAuth App 注册链接和精确回调。准备私有凭证配置入口，明确哪些必须由用户注册。不得在网页/命令输出/备份记录秘密。
4. 独立两阶段评审：先符合已批准 spec，再检查安全与维护性；处理重要发现。全套 Node 测试、构建、Functions 打包、Wrangler HTTP 及隔离浏览器烟测、diff check。
5. 实际 OAuth App/账号白名单信息可用则继续配置；缺少凭证不捏造，不使用个人 OAuth 当网站密钥，不发布无法登录的生产后台。

## Stop / Risks

本地实现和验证全部完成、线上缺口可具体操作后报告。真实邮箱名单不能直接转为 GitHub 账号名单；用户需要提供获准 GitHub 用户名或 ID。OAuth App 注册需要 GitHub 所有者控制台，不能假设当前工具有创建接口。单个会话撤销依赖白名单删除或全体会话密钥轮换，不虚报独立设备撤销。
