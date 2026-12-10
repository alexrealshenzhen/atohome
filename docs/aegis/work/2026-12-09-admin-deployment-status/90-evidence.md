# 验证证据

## 本地执行

- `node --test tests/deployment-status-api.test.cjs tests/deployment-status.test.cjs`：实施中定向通过；包含 SHA 校验、环境缺失、安全错误、匹配生产部署、预览过滤、未知阶段、状态轮询、刷新恢复、限制、重试和存储失败。
- `node --test tests/*.test.cjs`：138 tests，138 pass，0 fail；耗时约 2.6 秒。
- `node artifacts/deployment-status/browser-smoke.cjs`：隔离浏览器替换图片后模拟 GitHub 原子提交（7 个 blobs），验证 idle/waiting/checking/building/failed/canceled/skipped/unavailable/success、刷新恢复、重查按钮；1440/375 宽度无横向溢出，页面脚本错误为 0。结果与截图位于 `artifacts/deployment-status/`。
- Cloudflare 官方 SDK 类型定义：核对了 `Stage.name`、`Stage.status` 和列表 `env=production` 参数；仅最终 deploy/success 判为成功。来源为 Cloudflare `cloudflare-typescript` 仓库的 `pages/projects/projects.ts` 和 `pages/projects/deployments/deployments.ts`。
- `node --check admin/admin.js`：通过。
- `node --check admin/deployment-status.js`：通过。
- `node --check 'api/deployments/[sha].js'`：通过。
- `node scripts/build-site.cjs`：通过；输出 2 个首页、42 个商品页、12 个分类页及公司、文章、404 页面。
- `http://localhost:4174/admin/`：HTTP 200。
- `/admin/admin.js`、`/admin/deployment-status.js`、`/admin/admin.css`：HTTP 200。
- 本机 Python 静态服务器 `/api/deployments/{sha}`：HTTP 404，符合未运行 Vercel Function 的边界。

## 未覆盖

- Vercel server-side Cloudflare 环境变量尚未配置。
- 未请求真实 Cloudflare API，因此没有验证真实部署响应字段、限流或线上状态更新时间。
- 未执行真实 GitHub commit 或 Cloudflare 部署；浏览器验收使用隔离上下文，GitHub 与状态请求均拦截到本地 mock，不使用用户浏览器数据。

## 安全边界

- 工作树没有读取或写入 Cloudflare 凭证。
- API 测试确认 Token 不进入客户端响应；provider 错误正文不回显。
- GitHub Token 既有浏览器存储边界没有改变。
