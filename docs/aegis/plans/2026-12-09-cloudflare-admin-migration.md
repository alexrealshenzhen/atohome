# 后台统一迁至 Cloudflare Pages

## Goal

用户已确认把后台静态页面和部署状态 API 迁至 Cloudflare，省去 Vercel 注册与运维。方案依据本轮已确认的 `/admin/` + Pages Functions 设计，直接实施，不重复请求方案确认。

## Architecture

- 同一 Cloudflare Pages 项目从 main 构建 `_site/`，托管官网与 `/admin/`。
- `functions/api/deployments/[sha].js` 是部署状态接口唯一 owner，使用原生 Request/Response 和 `context.env`；URL、SHA 匹配、状态映射、查询上限与客户端轮询不变。
- `_routes.json` 仅包含 `/api/deployments/*`，官网、素材与后台静态访问不调用函数。
- 静态后台通过显式文件清单构建，拒绝全目录复制；配置编辑器使用从同一源码生成的配置副本，保留仓库相对媒体路径，避免把官网构建时的 `/assets/` 改写提交回源码。
- 后台脚本和样式在构建时转成绝对路径，复用现有 SHA-256 资源版本流程；源码本地预览仍用原相对路径。
- 迁移原 `/admin/` 不缓存策略，追加后台 noindex；不创建账号、数据库或新内容源。

## Tech Stack

Node.js 22+ 构建与 node:test，原生浏览器 JS，Cloudflare Pages Functions；Wrangler 仅用于本机打包与运行时烟测。

## Baseline / Authority Refs

- 用户“那就迁移”及“继续”：批准以上 Cloudflare 统一方案。
- `README.md`、`admin/README.md`、`docs/domain-closeout.md`：生产项目、现有发布入口及 main → `_site/` 流程。
- `docs/knowledge-base/architecture-and-reuse.md`、`scripts/build-site.cjs`、`admin/github-publisher.js`、`admin/media-uploads.js`：构建白名单、Git Data API 原子提交与媒体路径契约。
- 原部署状态 spec/plan 是历史 Vercel 实现依据；本计划替代其中的托管平台约束，保留状态 API 行为。
- BaselineUsage：上述文件已读；缺少生产 Cloudflare 登录/环境变量权限，线上状态需另验。
- Requirement Ready：ready。ArchitectureReviewRequired：yes。TDD Route：light，复用状态测试并增加构建隔离和路由契约测试。

## Compatibility Boundary

- 保留 `/api/deployments/{sha}`、三个 Cloudflare 环境变量、GitHub 提交流程和 localStorage/IndexedDB 草稿格式。
- Token 仅在 Functions 的服务端环境绑定，客户端、构建产物与备份不包含 Cloudflare 凭证。
- 现有未提交的媒体编辑与发布状态工作是迁移基线；先备份相关文件，不回退其他用户修改。
- 不删除业务内容或浏览器草稿；不更改 Google Apps Script。

## Tasks / Verification

1. 将原 API 移至 Pages Functions，原生 Response 返回；迁移现有 API 测试并覆盖网络异常/不合法 SHA。运行 `node --test tests/deployment-status-api.test.cjs tests/deployment-status.test.cjs`。
2. 构建白名单纳入后台、原始配置副本与 `_routes.json`；保持 docs/tests/functions 源码不出现在静态目录。迁移缓存响应头，增加构建与路由测试，更新既有“后台不公开”断言。运行 `node --test tests/cloudflare-admin.test.cjs tests/journal.test.cjs`。
3. 删除 `api/deployments/[sha].js` 与 `vercel.json`，同步 README/架构/运维说明。执行全套 `node --test tests/*.test.cjs`、`node scripts/build-site.cjs`、`git diff --check`。
4. 尽可能使用 Wrangler 完成函数打包与 HTTP 烟测，确认静态后台、API 原生请求和缺配置错误；检查当前授权是否可完成真实 Pages 部署。未取得生产权限时，交付可部署代码与明确的配置步骤，不声称已上线。

## Retirement / Risks

- Anti-Entropy：code-retirement + contract-carrying code；delete-first。仅迁移代码与可重建产物，无持久业务数据风险，不保留双平台 fallback。
- 唯一新入口是替换旧 Vercel handler 的 Pages handler；无并行状态实现。构建脚本小幅增加白名单和后台配置输出，不向大型 admin.js 填逻辑；复杂度预算 within-budget。
- 回滚：本机忽略目录 `artifacts/cloudflare-migration/before/` 保留修改前副本。不要用全仓 checkout/reset 回滚用户其他工作。
- 真实部署需要 Pages 服务端环境变量；`python -m http.server` 不运行 Functions。迁移域名不会自动带走其他来源的浏览器草稿，须使用现有 JSON 备份导入。
- ADR 信号：后台与状态 API 的平台 owner 从 Vercel 变为 Cloudflare；完成时同步架构基线。生产验证缺口必须单独保留。
