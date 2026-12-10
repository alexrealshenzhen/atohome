# Cloudflare 后台迁移验证

- `node --test tests/*.test.cjs`：143 tests、143 pass、0 fail。包括迁移后的原生 Request/Response API、错误/凭证边界、精确生产 SHA、轮询终止、后台构建依赖、静态路径绕过 Functions、媒体原始路径及完整官网回归。
- `node scripts/build-site.cjs`：exit 0，保留 42 商品页、12 分类页、2 首页、4 公司页、2 文章页及独立 404；新增 `_site/admin/` 的 10 个运行文件。
- Wrangler 4.172.1 `pages functions build functions --outfile=artifacts/cloudflare-migration/worker.mjs`：Compiled Worker successfully。无 nodejs_compat 依赖。
- Wrangler `pages dev _site --port 4187 --ip 127.0.0.1 --compatibility-date 2026-12-09`：运行成功，4 条 `_headers` 规则有效。
- `artifacts/cloudflare-migration/http-smoke.json`：12 个 HTTP 检查通过。官网/双语/商品/后台/素材 200；后台 no-store + noindex，官网无 noindex；未配状态凭证 503；非法 SHA 400；POST 405 + Allow GET；后台 README 与 Functions 源码 404。
- `git -c safe.directory=E:/projects/all-in-monitor/levoit-clone diff --check`：exit 0。仅为当前命令允许项目目录，不修改全局 Git 配置。
- 当前 README、后台说明、架构/运维/复刻/交付说明均已同步；运行路径不再引用 Vercel。旧 spec/plan/work 保留为历史设计证据，新计划明确取代其托管约束。

## 调试与复杂度

- 全套首轮 141/143：后台新 HTML 未复用版本流程，且原 SEO 测试只认旧规则。修正构建 owner，把后台 JS/CSS 转成绝对 URL 并复用 SHA-256 版本；测试保留官网约束并纳入后台类型后 143/143 通过。
- HTTP 首轮由 PowerShell here-string 的编码影响中文断言，实际 API 返回正确 JSON；移除依赖 shell 中文编码的断言，按状态/错误结构及凭证泄漏检查，12/12 通过。无需修改应用逻辑。
- 最大维护源码 `scripts/build-site.cjs`：228 → 237 行；新 handler 76 行，替换旧 81 行 Vercel handler。无文件越过 800 行，无双平台 adapter/fallback。
- 原始配置副本是构建产物，仅一个 authored owner，不是第二内容源。后台 JS/CSS 白名单按当前依赖完整发布，不复制整个目录。

## 线上证据边界

- 初次 `wrangler whoami`：未登录。用户明确选择登录后由代理继续部署。
- OAuth 使用 account:read、user:read、pages:write 最小范围（offline_access 由 Wrangler 自动加入）。等待用户浏览器授权。
- 尚未取得真实 Cloudflare Pages 环境变量，不记录任何 token 值；真实状态查询与生产部署待后续验收。
