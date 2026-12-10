# Cloudflare 后台迁移 intent

- Goal：落实本轮用户批准的 Cloudflare 统一部署方案。
- Success evidence：单一 Pages handler 保持 API 合约；`_site/admin/` 可运行；静态路径不触发函数；所有回归通过；明确真实部署状态。
- Scope：Functions、构建/响应头/路由清单、针对性测试、当前部署文档；不改内容与账号体系。
- Stop：本地完整验证后核对生产权限，有权限则完成发布验收；缺权限明确所需配置，不伪报线上成功。
- BaselineReadSet / BaselineUsage：见 `../../plans/2026-12-09-cloudflare-admin-migration.md`，均已读取；真实生产权限未知。
- Impact：Cloudflare 成为官网、后台、状态接口唯一运行平台；配置源码及 GitHub 提交仍是原 owner。
- Anti-Entropy：删除旧 Vercel 配置/handler，无数据删除，无兼容 fallback。
- ArchitectureReviewRequired：yes。TDD Route：light。
