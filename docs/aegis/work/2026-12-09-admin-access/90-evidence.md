# 后台授权验证证据

- `node --test tests/*.test.cjs`：155 tests、155 pass、0 fail。
- `node scripts/build-site.cjs`：exit 0；生成官网、商品、分类、公司、文章、404 与后台资源。
- Wrangler Functions build：Compiled Worker successfully。
- `artifacts/admin-access/resume-http-smoke.cjs`：25/25；缺少 Access 配置时后台和状态 API 拒绝，官网与素材公开，源码路径 404。
- `artifacts/admin-access/resume-browser-smoke.cjs`：模拟 401 时提示重新登录并停止轮询；1440/375 无横向溢出；退出清 GitHub 凭证、保留草稿，page errors 0。
- `git -c safe.directory=E:/projects/all-in-monitor/levoit-clone diff --check`：通过。

以上 2026-12-09 本地验证未覆盖：真实 Access 应用、邮箱 OTP、Allow 策略、正式 HTTPS 登录、非白名单拒绝、撤销会话、边缘缓存和生产环境变量。当日本地验证没有调用真实 Cloudflare API，也没有写入任何凭证。

## 2026-12-10 真实配置

- `configure-pages-known.cjs --apply`：exit 0。真实 Pages GET → PATCH → GET 完成，构建命令、输出目录、已知变量和原有 Secret 名称/类型断言通过。结果位于 `artifacts/admin-access/pages-known-config-result.json`；仅含变量名称/类型及公开构建设置。
- Production 新增 `ADMIN_ORIGIN`；Preview 新增 `ADMIN_ORIGIN`、`CLOUDFLARE_ACCOUNT_ID`、`CLOUDFLARE_PAGES_PROJECT`。原有 Secret 保留；未部署。
- 当前 Access 应用查询：403/code 9999、`access.api.error.not_enabled`；组织查询：403/code 10000。不能据此宣称 Access 应用已创建或管理员邮箱已授权。
- 用户完成了 Wrangler OAuth 登录；没有将 OAuth 或 refresh token 复制到环境变量或网站运行时。
- 待验证：Zero Trust 启用与专用权限、应用/邮箱策略/OTP、Access 环境绑定、Pages Read 运行时 token、生产发布及真实登录/撤权/缓存。
