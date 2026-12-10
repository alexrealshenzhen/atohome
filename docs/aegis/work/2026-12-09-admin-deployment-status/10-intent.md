# 后台部署状态回传

## TaskIntentDraft

- Goal：GitHub 发布提交成功后，在后台显示与该 commit SHA 匹配的 Cloudflare Pages 生产部署状态。
- Success evidence：状态 API 只读 Cloudflare；提交 SHA 精确关联；等待/构建/成功/失败/服务不可用分别展示；刷新恢复最近 SHA；有界轮询和手动重试；全套测试与静态构建通过。
- Stop condition：三个实施任务及本地验证完成；真实 Vercel 环境凭证配置和生产 API 核对属于上线前验证。
- Non-goals：不提交、不推送、不触发 Cloudflare 部署，不读写真实 Cloudflare 凭证，不改正式发布 owner，不增加数据库或账号系统。
- Scope：`api/deployments/[sha].js`、`admin/deployment-status.js`、发布页接线、README/架构文档与针对性测试。
- Risks：Cloudflare API 实际字段需线上验证；Vercel 环境变量尚未配置；Python 静态预览不执行 `/api`。

## BaselineReadSetHint

- Required：`docs/domain-closeout.md`、`docs/knowledge-base/architecture-and-reuse.md`、`admin/README.md`、`vercel.json`、`admin/github-publisher.js`、已确认的 spec/plan。
- Acknowledged：Cloudflare Pages 是唯一生产发布者；Vercel 承载后台；GitHub commit 返回 SHA。
- Missing：真实 Vercel 环境变量和 Cloudflare Pages API 线上样例；不影响 mock/local 实现，但限制线上验证。

## ImpactStatementDraft

- Affected owners：新增 Vercel server handler 只读 Cloudflare 状态；浏览器模块保存 SHA/轮询；`admin.js` 负责视图接线。
- Contracts：`GET /api/deployments/{sha}`；响应状态规范化；只匹配 production 与相同 SHA。
- Compatibility：GitHub 发布请求不变，Cloudflare Pages 仍通过现有 Git 集成生产发布；GitHub 成功与生产部署结果分开。
- Retirement：移除发布页中“成功后去 Cloudflare 控制台查看”的主路径说明；保留服务不可用时的人工核对说明。
