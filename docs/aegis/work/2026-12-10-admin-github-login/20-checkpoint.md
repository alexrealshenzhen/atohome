# GitHub 登录执行检查点

- Goal：执行已批准的免账单 GitHub OAuth 方案，替换未上线 Access 校验。
- 已完成：读取基线；计划和服务端/浏览器契约确认。
- 进行中：服务端实现和测试、浏览器退出接线、配置说明。
- 验证：定向 node:test → 全套 → 构建/Functions → HTTP/浏览器 → 独立审查。
- 外部边界：OAuth Client ID/Secret 和获准 GitHub ID 尚未确认；不捏造身份、不发布配置不齐的后台。
- Drift：保留原草稿/发布/状态合约，删除 Access 专属校验，无双模式 fallback。

## 2026-12-12：`auth_unavailable` 诊断切片

- 目标：在既有登录计划内区分服务端令牌交换、身份查询和会话签发失败；没有真实登录证据前不宣称根因已修复。
- 基线：已读本目录检查点、`../../plans/2026-12-10-admin-github-login.md`、替代登录 spec、当前 README、后台说明、OAuth/会话/中间件及测试；工作树为 `225c13d`，仅有未跟踪的 `debug.log`，不读取或修改。
- 已知证据：OAuth 定向测试 10/10；`githubIdentity` 的全部外部失败均被无字段的 `ProviderUnavailable` 及回调兜底合并为 `auth_unavailable`。先前 `iss` 修复不在本切片改动范围。
- 边界不变量：失败不签发会话；保留 state、PKCE、issuer、scope、ID 白名单及超时校验；只返回本地定义的诊断码和数字 HTTP 状态，不回显上游正文、异常、授权码、token 或配置值。
- 计划 / TDD Route：light，为现有被合并的失败分支添加回归测试并确认原实现失败，再在 OAuth 唯一 owner 原位分类，更新后台排查说明；不新增登录模式、依赖、配置开关或真实 GitHub 请求。
- 补丁形态 / 规范 owner：`functions/_github-oauth.js` 负责外部 GitHub 协议边界；替换已有无信息错误，复用请求及 JSON 边界，不在浏览器加判断。不据此推断线上是凭据错误或网络故障。
- 复杂度预算：OAuth 模块保持 250 行内、单一函数约 80 行内；测试继续在现有文件内用具名用例表覆盖，无新维护模块。ArchitectureReviewRequired：yes；门禁 owner、内容源、会话契约不变，无需新增 ADR。
- 已完成：增加授权阶段的有限诊断码、脱敏数字上游状态和登录排查表；旧回调通用兜底改为可区分的初始化 / 内部错误；保留所有拒绝、白名单和 scope 校验。上游错误描述、响应正文、token、授权码和 secret 均不进入响应。
- TDD 证据：定向测试首次复现旧实现仍将已知网络、HTTP、响应格式和凭据错误合并为 `auth_unavailable`；实施后定向 OAuth + 后台鉴权测试 47/47，全套 `npm.cmd test` 196/196，`npm.cmd run build` 成功。最终 `git diff --check` 与实际 diff 复核待推送前执行。
- 局限：模拟测试没有真实 OAuth 凭据或 Cloudflare 生产运行证据，不能确定当前线上请求具体失败点；此补丁只会在部署后使下一次失败可定位。
- 部署 / 退休：诊断切片已随提交 `788ab0e` 推送；旧通用 OAuth 诊断分支已替换。通用的 API 会话验证 `auth_unavailable` 仍服务不同失败边界，因此保留，不涉及本次 OAuth 回调。
- 2026-12-12 追加：提交 `3e76aec` 将 `TimeoutError` 安全分类为 `github_token_request_timeout` / `github_identity_request_timeout`，其他请求异常仍返回原失败码；未回显异常正文、授权码、token 或配置值。定向失败矩阵、全套 `npm.cmd test`（196/196）、`npm.cmd run build` 和 `git diff --check` 均通过。GitHub Actions 对 `3e76aec` 成功；正式登录入口 HTTP 验证返回 302 和 `private, no-store`。
- 当前状态：代码已推送并触发生产发布；真实 GitHub 回调验收待用户从正式域名重新发起登录。若仍为 `github_token_request_failed`，下一步只查 Cloudflare Functions 日志中的异常类型；若为 `github_token_request_timeout`，按出站连通性方向处理。当前代码诊断置信度 B，生产根因仍是 C。
