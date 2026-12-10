# 后台授权实施检查点

- 目标：实施已确认的后台进入授权方案。
- 当前阶段：本地实现和验证完成，等待线上 Cloudflare Access 配置验收。
- 已完成：源码与测试阅读；用户确认方案与管理员邮箱；已有文件快照。
- 已完成：`jose` JWT 校验中间件、全路径路由保护、私有缓存、退出与会话失效处理、配置文档、全套测试、Wrangler 打包、25 项 HTTP 烟测和隔离浏览器烟测。
- 当前证据：`artifacts/admin-access/resume-http-smoke.json`、`resume-browser-smoke.json`、`resume-1440.png`、`resume-375.png`、`worker-resume.mjs`。
- 外部边界：Cloudflare Access 配置权限、团队域名与 audience 尚未核实；不把本地测试等同于邮箱授权已上线。
- DriftCheck：与确认方案一致，不自建账号、不重写 GitHub 发布；保留当前用户未提交改动。
- 下一步：在 Cloudflare 控制台配置 Access 后，用匿名、白名单、非白名单、过期会话和预览域名完成真实 Pages 验收。

## 2026-12-10 配置续接

- 用户已授权继续配置，并完成 Wrangler OAuth 浏览器登录。
- 已执行并读回验证：Pages 构建命令设为 `npm ci --ignore-scripts && node scripts/build-site.cjs`；Production 新增 `ADMIN_ORIGIN`；Preview 新增 `ADMIN_ORIGIN`、`CLOUDFLARE_ACCOUNT_ID`、`CLOUDFLARE_PAGES_PROJECT`。Production 两个原有 Secret 的名称与类型保留。输出目录仍为 `_site`。
- 证据：忽略目录 `artifacts/admin-access/pages-known-config-result.json`，记录修改前后变量名称与类型，不保存凭证。
- 实际阻塞：Access 应用 API 返回 HTTP 403、code 9999、`access.api.error.not_enabled`；组织 API 返回 403/code 10000。Wrangler OAuth 没有 Access 管理 scope，重新登录不能代替 Zero Trust 首次启用及应用管理授权。
- 待配置：Access 组织启用、应用/邮箱 Allow/OTP；两环境的 `CF_ACCESS_TEAM_DOMAIN`、`CF_ACCESS_AUD`；专用 Pages Read 运行时 `CLOUDFLARE_API_TOKEN`。不把个人 OAuth 或管理 token 写入网站运行时。
- 已通过异步问题请用户在 Zero Trust 控制台启用 Access Free；依赖该操作的配置保持待办，没有推送或触发部署。

## 最新约束：不填写账单信息

- 用户不接受填写账单信息，停止要求启用 Access；前述“请启用 Access”的待办由本约束替代。
- 已形成备选方案 `../../specs/2026-12-10-admin-login-without-billing.md`：推荐 GitHub OAuth，另列 Google OAuth、本站账号密码及取舍，等待选择。
- 保留已完成的 Pages 已知变量与构建配置；没有切换代码、创建 OAuth App、填写账单或发布。Access 不能标为已上线。
