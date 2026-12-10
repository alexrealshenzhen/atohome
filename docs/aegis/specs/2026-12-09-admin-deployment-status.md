# 后台部署状态回传 Spec Brief

## 目标

后台提交配置到 GitHub 后，自动在“导出与发布”中显示与该 commit SHA 对应的 Cloudflare Pages 部署状态。编辑者无需离开后台查看部署是否排队、构建中、成功或失败。

## 当前基线与边界

- `docs/domain-closeout.md`：Cloudflare Pages 是正式网站唯一发布者；GitHub Actions 仅做测试和构建。
- `docs/knowledge-base/architecture-and-reuse.md`：内容后台独立部署在 Vercel；公开网站由 Cloudflare Pages 发布。
- `admin/README.md`：后台当前是浏览器端编辑器，GitHub Token 保存在浏览器；不提供后台账号或云端草稿。
- `scripts/build-site.cjs`：Cloudflare Pages 从仓库构建并发布 `_site/`。
- 保留现有发布所有权和内容源；本需求不触发额外提交、推送或部署。

## 用户流程

1. 编辑者确认并提交配置及素材到 GitHub。
2. 后台取得新 commit SHA，明确显示 GitHub 提交成功，并为该 SHA 开始查询部署。
3. 后台只接受 SHA 完全匹配的 Cloudflare Pages 部署记录，依次呈现等待、构建中、成功或失败；成功时显示部署地址，失败时显示安全筛选后的阶段信息。
4. 状态查询有界轮询并提供手动重试。刷新后台后，从浏览器草稿记录恢复最近 SHA 并重新查询；“尚未找到部署”不能误报为失败。
5. 状态接口未配置或暂时不可用时，后台明确显示状态服务不可用，与 GitHub 提交结果分开呈现。

## 运行时设计

- 后台继续作为 Vercel 上的静态页面提供。
- 新增同源 Vercel API 作为部署状态查询唯一入口，由服务端使用只读 Cloudflare API Token 查询 Pages 部署记录。
- Cloudflare API Token、Account ID、Pages 项目名只配置在 Vercel 环境变量，不下发到浏览器，不写入 localStorage、备份、站点配置或 Git。
- 浏览器只保存最近一次 commit SHA 与必要的显示上下文；状态真相仍以 Cloudflare API 的该 SHA 部署记录为准，不新增数据库。
- API 只返回规范化状态、匹配的 SHA、部署地址和必要阶段提示；校验输入，不提供任意 Cloudflare API 代理能力。

## 状态与错误语义

| 后台状态 | 含义 |
| --- | --- |
| 等待部署 | GitHub 提交成功，但 Cloudflare 尚未出现匹配 SHA |
| 构建中 | Cloudflare 对应部署仍在进行 |
| 部署成功 | 匹配 SHA 的生产部署成功 |
| 部署失败 | 匹配 SHA 的生产部署进入失败终态 |
| 部署已取消 / 已跳过 | Cloudflare 明确取消或跳过匹配 SHA 的部署；不视为成功 |
| 状态不可用 | Vercel 配置缺失、Cloudflare API 错误或限流；不改变 GitHub 提交结果 |

不能把 GitHub ref 更新成功视为部署成功，也不能把查询失败、未知 Cloudflare 阶段或尚未出现的部署记录视为构建失败。未知阶段显示状态不可用，等待人工核对。

只有 `latest_stage.name === 'deploy'` 且状态为 `success` 才认定部署成功。中间阶段完成后继续查询。查询最新 100 条生产部署；更早记录不在本次查询范围。

## 验收条件

- GitHub 提交函数返回的 SHA 被后台用于查询，并在刷新后可恢复查询。
- 状态关联必须精确匹配该 SHA 和生产环境；其他分支或旧部署不得覆盖当前状态。
- 等待、进行中、成功、失败、接口不可用分别有清楚文案；成功链接指向 Cloudflare 部署。
- Cloudflare Token 不出现在客户端响应、浏览器存储、导出文件、Git 变更或日志中。
- 自动化测试覆盖部署查询状态映射、SHA 匹配、配置缺失、API 错误、限流及轮询停止条件。
- 本地静态预览不伪造线上部署结果；没有配置服务端环境变量时显示未配置/不可用状态。

## 非目标

- 不改变 Cloudflare Pages 生产发布者、构建命令、输出目录或 GitHub Actions 职责。
- 不自动回滚、重试部署、修改 Cloudflare 配置或创建 GitHub commit。
- 不增加服务端账号、云端草稿、部署历史数据库或多项目管理。

## 部署配置前提

上线状态回传前，Vercel 项目需配置仅有 Cloudflare Pages 部署读取权限的 API Token、Account ID 与 Pages 项目名。相关环境变量名称、部署步骤和本地预览边界应在实施时写入 `admin/README.md`。

## 设计审查

- Requirement Ready：目标、发布触发点、状态来源、状态语义和安全边界已由用户确认；具体轮询时限由实施计划确定。
- ArchitectureReviewRequired：yes。新增的服务端查询 API 是有证据的新边界；现有静态编辑器没有可复用的 Cloudflare 部署查询 owner。
- Baseline Alignment：需求侧为新增能力；架构侧沿用 Vercel 承载后台、Cloudflare Pages 承载正式站的现有职责，扩展 Vercel 仅服务只读状态查询。
- ADR Backfill Signal：实施后评估是否需要记录 Vercel API 与 Cloudflare API 的服务端边界。
