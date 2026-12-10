# 后台部署状态回传计划

- Goal：在后台显示当前 GitHub commit 对应的 Cloudflare Pages 生产部署状态，支持刷新恢复和手动重查。
- Architecture：新增 Vercel Node API 作为 Cloudflare 查询的服务端 owner；后台浏览器只提供 commit SHA 并消费规范化状态。Cloudflare Pages 仍是正式站唯一发布者。
- Tech Stack：Vercel Node function、原生 JavaScript、Cloudflare Pages API、Node `node:test`。
- Baseline/Authority Refs：`docs/aegis/specs/2026-12-09-admin-deployment-status.md`、`docs/domain-closeout.md`、`docs/knowledge-base/architecture-and-reuse.md`、`admin/README.md`、`vercel.json`、`admin/github-publisher.js`。
- Compatibility Boundary：不更换 Cloudflare 发布 owner、GitHub Data API 原子提交、静态后台/草稿存储或 Vercel 托管入口；部署失败不回滚 GitHub commit。所有现存未提交文件均保留。
- Verification：Vercel handler mock 测试、前端状态模块 mock 测试、`node --test tests/*.test.cjs`、`node scripts/build-site.cjs`、本机后台路由/API 冒烟；不实际推送、触发部署或读取真实 Cloudflare 凭证。
- User Boundary：用户已选择 Vercel 同源 API 代理方案，并要求不提交；计划不包含 git add/commit/push/deploy 步骤。

## Plan Basis

- Fact：生产站由 Cloudflare Pages 监听 `main` 并构建 `_site/`；GitHub Actions 仅测试和构建。
- Fact：管理页面是 Vercel 静态部署，GitHub 发布器已返回 `{sha}`；当前成功提示只表达 GitHub commit 状态。
- Fact：后台没有服务端账号或数据库，浏览器负责本地草稿；不能把 Cloudflare Token 放到浏览器。
- Assumption：Cloudflare Pages 部署 API 返回的生产部署记录带有 `deployment_trigger.metadata.commit_hash`、`environment`、`latest_stage`、`url` 等字段；用 mock 测试契约，不依赖在线账号。
- Unknown：Vercel 线上项目是否已配置 Cloudflare API Token、Account ID 和项目名；运行时缺少配置时必须清晰反馈状态服务不可用。

## BaselineUsageDraft

- Required baseline refs：`docs/domain-closeout.md`、`docs/knowledge-base/architecture-and-reuse.md`、本次用户确认的 spec。
- Delivered context refs：当前本机工作树中的后台、Vercel 配置和发布文档。
- Acknowledged before plan refs：上述正式发布 owner、后台托管方式及 GitHub SHA 返回契约。
- Cited in plan refs：spec、域名收尾、架构知识库、后台 README、Vercel 配置、GitHub publisher。
- Missing refs：Cloudflare 账号 API Token/Account/项目名的真实部署设置；仅影响线上状态验证，不阻止本地实现。
- Decision：continue。

## Requirement Ready Check

- Requirement source refs：用户明确要求部署状态同步反馈到后台，并确认推荐实现方向；spec 为 `docs/aegis/specs/2026-12-09-admin-deployment-status.md`。
- Goals and scope refs：spec 的目标、用户流程、运行时设计、状态语义和非目标。
- User / scenario refs：本机或线上后台编辑内容、提交 GitHub 后查看 Pages 部署状态。
- Requirement item refs：最近 commit SHA 精确关联、刷新恢复、轮询/手动重试、配置缺失与查询失败状态。
- Acceptance / verification criteria refs：spec 验收条件；本计划的测试命令和 API mock。
- Open blocker questions：无实现阻塞项；真实 Cloudflare 凭证尚未知。
- Decision：ready（线上凭证只作为上线配置前提）。

## Existence Check

- Proposed new surface：`api/deployments/[sha].js` Vercel API 和 `admin/deployment-status.js` 浏览器客户端。
- Existing owner / reuse candidate：GitHub publisher 有提交 SHA，但不拥有 Cloudflare 查询；`admin.js` 只负责页面编排；Vercel 没有现成 API。
- Why existing surface is insufficient：Cloudflare 凭证必须留在服务端，静态浏览器不能安全地直接访问 Cloudflare API；将所有查询逻辑继续塞入 `admin.js` 会扩大已拥挤控制器职责。
- Creation proof：需要同源服务端密钥边界和可独立测试的浏览器查询/轮询边界。
- Entropy / retirement impact：增加一个只读代理 owner 和一个小型客户端状态 owner；不保留或复制旧 Cloudflare 查询路径。
- Decision：add-with-proof。

## Architecture Integrity Lens

- Invariant：GitHub commit 成功与 Pages 部署成功是不同事件；仅匹配当前提交 SHA 的生产部署能改变当前部署显示。
- Canonical owner / contract：Cloudflare API 是部署状态源；Vercel API 独占 Cloudflare Token；客户端只负责呈现规范化状态。
- Responsibility overlap：不存在旧部署状态查询 owner；GitHub Data API 发布仍由 `GitHubPublisher` 负责。
- Higher-level simplification：沿用 Vercel 后台同源 API，无需新增 Cloudflare Function、服务端数据库或直接浏览器授权。
- Retirement / falsifier：替换“请去控制台查看”说明为状态组件；若 Cloudflare API 不含 commit SHA/生产标记，需停止并回到设计而非猜测关联。
- Verdict：owner 清晰，可实施。

## Plan Pressure Test

- Owner / contract / retirement：新增独立只读 API 和小型状态客户端；保留现有 GitHub 提交契约，页面成功 toast 明确限定为“提交成功”。
- Architecture integrity / higher-level path：Vercel 服务端代理利用现有后台部署平台；无 token 到浏览器的回退路径。
- Verification scope：mock 测试检查精确 SHA、生产环境、错误语义及轮询退出；不把 mock 当作真实账号验收。
- Task executability：分三个任务，依次服务端契约、前端和发布 UI、文档/全量回归。
- Pressure result：proceed。

## Plan-Time Complexity Check

- Target files：新建 `api/deployments/[sha].js`、`admin/deployment-status.js`、两份测试；小幅修改 `admin/index.html`、`admin/admin.js`、`admin/admin.css`、`admin/README.md`。
- Existing size / shape signals：`admin/admin.js` 约 63 KB、事件/渲染职责较多；不在其中实现 Cloudflare HTTP、响应映射或轮询细节。
- Owner fit：Vercel 路由负责 Cloudflare API 调用；浏览器状态模块负责最近 SHA 持久化和 API 轮询；页面控制器只调用状态模块和渲染状态。
- Add-in-place risk：在 `admin.js` 增加业务分支会增加维护压力；将 API/轮询抽成两个已证明需要的边界。
- Better file boundary：使用新的独立模块，admin.js 只新增少量生命周期接线。
- Recommendation：add owner file。
- Complexity Budget：现有代码与两项新边界；预期 within-budget，新增分支限于状态映射且由测试覆盖。

## Tasks

### Task 1：Cloudflare 生产部署只读 API

Files：新建 `api/deployments/[sha].js`、`tests/deployment-status-api.test.cjs`。

Why：Cloudflare 凭证只在 Vercel serverless 环境使用；浏览器不能持有 Cloudflare Token。

Impact/Compatibility：只允许 GET 和 40 位十六进制 SHA；Cloudflare URL 由服务端固定构造，不接受任意 URL/account/project 参数。缺少环境配置返回 `503`；Cloudflare 限流/错误只返回不含原始响应正文的安全错误。最多读取 100 条生产部署记录，筛选 environment 与 commit SHA 完全匹配，取最新一条。无匹配记录或 idle 为 waiting；active 和中间阶段 success 为 building；仅 deploy/success 为成功，failure/canceled/skipped 分别映射为 failed/canceled/skipped，未知值为 unavailable。可识别状态按 SHA 缓存 10 秒。

Verification：`node --test tests/deployment-status-api.test.cjs`。

1. [x] Write test：创建 fake req/res/fetch 测试，覆盖 SHA 校验、非 GET、缺失配置、生产 SHA 精确匹配、不同 SHA/preview 排除、等待、进行中、成功、失败、未知阶段、Cloudflare 429/API 失败和 Token 不泄露。
2. [x] Verify RED：运行 `node --test tests/deployment-status-api.test.cjs`，初始因 handler 缺失失败。
3. [x] Minimal code：加入 CommonJS Vercel handler，从 `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`、`CLOUDFLARE_PAGES_PROJECT` 读取服务端配置；请求固定的 `/accounts/{account}/pages/projects/{project}/deployments?env=production&per_page=100` 路由，按上述 contract 规范化响应。设置按 SHA 缓存 10 秒；响应体不回显凭证、原始 API 错误或用户输入之外的数据。
4. [x] Verify GREEN：运行 `node --test tests/deployment-status-api.test.cjs`，所有 mocked handler 场景通过，随后执行 `node --check 'api/deployments/[sha].js'`。
5. [ ] Commit：不执行；本轮用户要求保留本地未提交状态。

### Task 2：最近提交状态持久化、有限轮询与后台状态视图

Files：新建 `admin/deployment-status.js`、`tests/deployment-status.test.cjs`；修改 `admin/index.html`、`admin/admin.js`、`admin/admin.css`。

Why：让编辑者在同一个发布页看到提交后对应的真实生产部署进展，刷新后仍能恢复查询。

Impact/Compatibility：状态模块用专用 localStorage key 只保存最近 SHA 和提交时间；状态值始终从服务端重新读取。每 10 秒最多轮询 12 次（最多约 2 分钟），只有 `waiting`/`building` 继续轮询；失败、成功、不可用停止自动轮询，提供手动重试。提交失败维持原错误可见；GitHub commit 成功只显示“已提交，等待部署状态”，不视为站点上线。不要改变媒体、草稿和 token key。

Verification：`node --test tests/deployment-status.test.cjs tests/deployment-status-api.test.cjs`。

1. [x] Write test：为浏览器模块注入 fake fetch、storage 和 timer，覆盖 SHA 保存/恢复、API URL、状态映射、12 次上限、终态停止、手动重试、存储失败和网络错误。
2. [x] Verify RED：运行 `node --test tests/deployment-status.test.cjs`，初始因模块缺失失败。
3. [x] Minimal code：实现 `create({fetchImpl, storage, setTimeoutImpl, clearTimeoutImpl})`，提供 `start(sha)`、`current()`、`restore()`、`retry()`、`stop()`；校验 SHA，向同源 `/api/deployments/{sha}` 请求，管理轮询边界。发布页新增明确的 GitHub 提交/Cloudflare 部署状态区、状态更新时间、失败阶段提示、手动重试；部署成功时链接 Cloudflare 返回 URL。`admin.js` 在 commit 成功拿到 `{sha}` 后保存 SHA 并开始查询，初始化恢复最近 SHA；更改现有成功 toast 以免混淆 commit 和 deployment。`index.html` 在 `admin.js` 前载入新模块；样式复用后台状态 pill/提示体系。
4. [x] Verify GREEN：运行定向测试；`node --check admin/deployment-status.js`、`node --check admin/admin.js`；确认轮询在 12 次后停止且手动按钮可再发起查询。
5. [ ] Commit：不执行；本轮用户要求保留本地未提交状态。

### Task 3：部署配置说明与集成回归

Files：修改 `admin/README.md`；必要时更新 `docs/knowledge-base/assets-and-operations.md`，仅补充后台部署状态 API 与环境变量边界。

Why：使 Vercel 项目上线时可正确配置只读 Cloudflare Token，并说明本地静态预览的边界。

Impact/Compatibility：不给仓库添加真实凭证；写明 `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`、`CLOUDFLARE_PAGES_PROJECT` 需要配置在 Vercel server-side environment；说明本地 Python 静态服务器没有 API route，故不会显示真实线上状态。旧的“部署结果请在 Cloudflare 控制台查看”替换为“后台显示匹配提交 SHA 的状态；状态接口未配置或不可用时仍需在 Cloudflare 核查”。

Verification：`node --test tests/*.test.cjs`、`node scripts/build-site.cjs`、`Invoke-WebRequest http://localhost:4174/api/deployments/<valid-sha>` 在 Python 静态服务应返回 `404`（它不执行 Vercel Functions）；通过 mocked handler 确认无 Cloudflare 环境变量时返回安全 `503`；`Invoke-WebRequest http://localhost:4174/admin/` 返回 `200`。不得调用真实 Cloudflare API 或 GitHub commit。

1. [x] Write test：全量测试命令 `node --test tests/*.test.cjs` 会发现新增 API/client 测试；搜索后台旧“离开后台查状态”说明并核对对应视图已替换。
2. [x] Verify RED：API 和客户端各自先运行了缺模块的红灯测试。
3. [x] Minimal code：更新后台 README 的 Vercel 环境变量配置、无凭证响应和本地预览边界；同步架构知识库的 API owner 与数据流。
4. [x] Verify GREEN：运行全量测试和构建；本机检查 `/admin/` 及必要脚本返回 200、静态 API 路由返回预期 404；mock handler 无凭证返回安全 503。检查工作树保留既有改动且不包含任何 Cloudflare 凭证。
5. [ ] Commit：不执行；本轮用户要求保留本地未提交状态。

## Risks

- Cloudflare Pages API 字段和状态枚举必须以 mock contract 对照官方接口定义；若真实返回字段不符，保持 `waiting`/`building` 或显示不可用，不推测成功/失败。
- Pages API 可能有最终一致性延迟；无 SHA 匹配先显示等待并有界轮询。
- Vercel 项目需人工配置仅部署读取权限的 Cloudflare Token、Account ID 和项目名；本地无凭证时只能验证配置错误反馈，不能验收真实线上部署状态。
- 该状态 API 对访问后台的用户公开可读部署状态；不得返回 Cloudflare 原始 payload、凭证或任意请求代理能力。

## Repair Track

- Root cause：后台仅区分 GitHub 提交，没有 Cloudflare 部署状态的服务端读取路径。
- Canonical owner：Vercel 部署状态 handler 读取 Cloudflare；后台状态模块呈现 commit SHA 对应结果。
- Minimal sufficient repair：新建受环境变量约束的只读路由及小型浏览器状态模块。
- Compatibility boundary：保留 GitHub 提交 API、Cloudflare 发布触发、草稿及用户本地设置。
- Verification：API/frontend mock tests、全套 Node 测试、构建及本地无凭证烟测。

## Retirement Track

- Old behavior：发布页指引用户离开后台去 Cloudflare 控制台查看结果。
- Active status：当前仍是唯一反馈方式。
- Keep reason：无；成功/失败由同 SHA 的 Cloudflare 部署 API 替代。Cloudflare 控制台仅作为状态接口不可用时的人工诊断入口。
- Deletion trigger：新增状态面板通过测试后，移除主路径上的旧静态说明。
- Verification：搜索 `admin/` 与后台 README 中旧指引，确认只保留准确的接口不可用说明。

## ADR Backfill Check

- Trigger：yes，新增 Vercel server-side API/Cloudflare API 依赖边界，且部署状态通过一个稳定 SHA contract 反馈给浏览器。
- Suggested action：skip；本次方案已由经用户确认的 `docs/aegis/specs/2026-12-09-admin-deployment-status.md` 明确记录，目标项目没有既存 ADR owner 或 ADR 目录，新增一份 ADR 会重复记录同一决策。
- Evidence source：上述 spec、本计划和 `docs/knowledge-base/architecture-and-reuse.md` 的当前架构图。
- Baseline sync：needed，已在 `docs/knowledge-base/architecture-and-reuse.md` 记录 Vercel API 为只读状态代理及 Cloudflare Pages 发布 owner 不变。
- Boundary：advisory method-pack signal only。
