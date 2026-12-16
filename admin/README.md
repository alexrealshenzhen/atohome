# Atohome Content Studio

## 编辑工作区

七页共用现有的浏览器本地草稿。手机从顶栏菜单打开导航，退出入口在导航底部。

每页顶栏均有「引导」，按需展开当前页的操作说明。「定位」将对应控件滚至视口中部、短暂描边并提示目标，不替用户填写、上传或提交；透明的文件输入会标出可见的上传按钮。切换页面会收起引导，同页切换语言、分组或筛选时保留展开状态；Esc 优先关闭弹窗，再收起引导。首页保留推荐排序的实时进度，其余页面不显示排序进度。

- 首页推荐可上移、下移，或勾选更换商品。引导按需展开，定位只聚焦按钮，不修改顺序。
- 商品页支持搜索及分类筛选，手机列表直接显示编辑入口。分类名称在列表下方展开管理。
- 双语文案只有一组语言切换，按页面、商品、分类选择编辑范围。
- 媒体按首页、商品、工厂、品牌与分类筛选。上传保存本地素材，发布后才上线。
- 设置按基础信息、订阅与询盘、部署连接分组。连接凭据仍仅经同源服务端验证保存。
- 导出与发布页对照当前加载版本展示净差异。单项还原先通过整体模型校验，关联字段无法单独还原时会提示错误，草稿保持原样。数组按整体还原。
- 预览展示当前草稿的首页首图与推荐商品，按站点默认语言显示。它不替代完整站点验收，线上网站有单独入口。

提交仍经过改动核对与目标确认两步。恢复初始配置位于独立维护区，并保留确认。部署成功以对应提交 SHA 的 Cloudflare 生产结果为准。

后台入口为 `/admin/`，与官网由同一个 Cloudflare Pages 项目托管。GitHub OAuth 仅验证身份；管理员固定数字 ID 白名单和签名会话决定访问权限。仓库发布使用独立 PAT，Cloudflare 部署查询使用独立只读 Token，两者只经同源 Pages Functions 使用，不返回浏览器。

## 生产配置

部署前由项目维护者在已有 Pages 项目完成以下设置。本次实现不创建数据库、不配置真实 Secret、不推送或部署。

| 绑定或变量 | 类型与用途 |
| --- | --- |
| `ADMIN_ORIGIN` | Text，正式 HTTPS origin，例如 `https://atohome.cn`，无尾斜线 |
| `GITHUB_OAUTH_CLIENT_ID` | OAuth App Client ID |
| `GITHUB_OAUTH_CLIENT_SECRET` | Secret，OAuth App Client Secret |
| `ADMIN_GITHUB_IDS` | Secret，逗号分隔的管理员固定数字 ID，不使用可更名的 login |
| `ADMIN_SESSION_SECRET` | Secret，至少 32 字节随机数的 base64url 编码；轮换使现有会话失效 |
| `CONFIG_ENCRYPTION_KEY` | Secret，独立随机 32 字节、无填充 base64url 编码（43 字符）；不得复用会话密钥 |
| `ADMIN_DB` | 一个 D1 绑定，保存单站点配置及发布操作记录 |

OAuth App 的 callback 必须与正式 origin 一致，例如 `https://atohome.cn/admin/auth/callback`。登录使用 state 和 PKCE，不请求仓库写权限；OAuth Token 不持久化或返回浏览器。会话保持原有 HS256 校验和最长 8 小时有效期，Cookie 使用 `__Host-`、Secure、HttpOnly、SameSite=Lax、Path=/。

为已有数据库绑定 `ADMIN_DB`，将 `migrations/` 配置为迁移目录，审核备份后由维护者应用 `0001_admin_config.sql`。下面的命令仅供部署阶段使用。先准备指向现有 D1 的本地 Wrangler 配置并复核目标数据库，不要直接使用占位值。

```bash
npx wrangler d1 migrations apply ADMIN_DB --config <reviewed-config-path> --remote
```

`site_config` 的唯一记录 `id=1` 保存仓库、生产分支、Cloudflare 查询目标、加密凭据、递增 revision 和活动发布槽。`publish_operations` 保存 manifest、blob SHA、固定提交元数据、候选 SHA、状态和带独立标识的租约。配置保存与发布占用使用 D1 条件更新/事务，过期请求不能覆盖新租约进度或终态。

Production 和 Preview 不共享 D1 或加密密钥；Preview 若配置认证，仍固定正式 `ADMIN_ORIGIN`，预览域名不开放后台。不要将生产凭据放入仓库、构建变量、静态产物、日志或 `.dev.vars` 示例。旧 `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`、`CLOUDFLARE_PAGES_PROJECT` 环境变量不再参与读取，迁移后可由维护者移除。

PAT/Token 使用 AES-GCM、每次独立随机 IV 和提供方用途认证加密。密钥丢失后无法恢复凭据，须重新录入；更换密钥前必须先规划重录或专门迁移，不能直接轮换后期待旧密文继续可读。D1 备份包含历史密文，需按凭据资料保护。断开仅删除当前配置中的凭据，不撤销提供方 Token；需要撤权时到 GitHub/Cloudflare 撤销，历史备份也不因此消失。

## 后台连接

先在设置页保存 Cloudflare 只读连接，再配置 GitHub owner、repo、生产分支和 PAT。项目必须绑定 ADMIN_ORIGIN 对应域名，使用 GitHub 源和匹配的生产分支。保存 GitHub、创建发布和提交时核对实际项目。断开只读连接会暂停新发布。切换仓库先修改 Pages 源，再更新后台。建议 fine-grained PAT 仅授权该仓库 Contents Read and write，不授予工作流写权限。Cloudflare 配置填写 Account ID、Pages project 和仅允许目标 Account 的 Pages Read Token。

输入凭据后直接点“验证并保存”，后台会先验证再按 revision 条件更新。“仅测试”只查询连接，提交请求时即清空密码框。若选择仅测试，保存新凭据前需要重新输入。GitHub 验证只读取仓库权限和分支，不创建测试提交。密码框始终为空，留空保留同一目标的已有凭据；更换目标必须提供新 Token。“断开”删除当前连接；活动发布结束前不允许保存、更换或断开。页面只返回公开目标、操作人 GitHub 数字 ID、更新时间、活动操作 ID 和 revision，不返回 Token、密文或掩码占位值。Cloudflare 的 GET 测试仅证明可查询项目，不能证明 Token 没有额外写权限，最小权限须在提供方审核。

升级首次打开时删除旧 localStorage PAT；退出也保留清理旧 key 的行为。新客户端 `server-publisher.js` 不保存凭据，也不直连 GitHub。退出会清会话，草稿与 IndexedDB 素材保留；服务端连接供已授权管理员共同使用。

## 发布与冲突

构建命令为 `npm ci --ignore-scripts && node scripts/build-site.cjs`，输出 `_site/`。Functions 留在项目根目录，不能作为静态文件复制。构建从 `CF_PAGES_COMMIT_SHA` 写入 `/admin/publication-baseline.js`，没有合法构建 SHA 时基线为 null，禁止在线发布。

草稿和 JSON 备份保存原始基线；旧草稿/旧备份缺基线时拒绝发布，不能用当前 HEAD 自动补成有效基线。需要手动比对、迁移到最新构建的草稿。多人编辑或外部提交导致生产分支 HEAD 改变时返回冲突，不自动覆盖或自动重基。

发布 API 全部位于 `/api/admin/*`：

| 接口 | 用途 |
| --- | --- |
| `GET /config` | 读取脱敏配置、revision、活动操作 ID |
| `POST /config/{github,cloudflare}/test` | 测试候选连接，不保存 |
| `PUT /config/{github,cloudflare}` | 测试并保存/更换，revision 条件更新 |
| `DELETE /config/{github,cloudflare}` | 断开连接，revision 条件更新 |
| `GET /baseline` | 查询已保存固定目标 HEAD |
| `POST /publish` | 以 UUID、revision、草稿基线、结构化内容和 manifest 创建/恢复操作 |
| `PUT /publish/{id}/files/{index}` | 一文件一次二进制上传，核对长度和 SHA-256 |
| `POST /publish/{id}/commit` | 固定父 SHA，创建一个 tree/commit，以 `force:false` 更新固定分支 |
| `GET /publish/{id}` | 超时核对候选 SHA/祖先关系及操作结果 |
| `DELETE /publish/{id}` | 取消 ready 操作或租约过期且尚未生成候选的上传和提交；不允许取消正在提交或结果不明的操作 |

根中间件保护 `/admin`、`/api/admin` 和 `/api/deployments`，包括编码及大小写路径变体。`_routes.json` 保持 `/*`，公开页面仍公开，但会消耗 Functions 请求额度。写请求必须使用精确同源 Origin，拒绝 cross-site/same-site Fetch Metadata。服务端只访问保存的 GitHub 仓库与分支，不接受请求覆盖目标，不跟随上游重定向。所有后台响应 private/no-store/noindex，生产 Cache Rules 不得覆盖。

manifest 只允许 `site.config.js`、`locales/en.js`、`locales/es.js`、`image-data.js`、`assets/uploads/*.{webp,mp4,webm}` 和 `assets/responsive/uploads/*-<width>w.webp`，必须包含三份主配置，不允许发布 Functions、HTML 或工作流。最多 128 文件，总计 200 MiB，JS 每文件 2 MiB，媒体每文件 25 MiB。发布前对照当前构建的 `/admin/publication-template.json`，复用编辑器校验模型，服务端重建三份配置和图片索引并绑定哈希，不执行上传的脚本。媒体校验文件头、引用关系和摘要，不做完整解码。每个文件原始二进制独立请求，服务端验证后转 Git blob，不把整批媒体装入一个 JSON 请求。上传过但未提交的 blob/候选 commit 可能成为 Git 孤立对象，不会单独上线。

浏览器在发请求前保存无凭据的发布 UUID/manifest，续传沿用同一操作，成功文件不重复上传。提交身份、时间、父 SHA、内容和 Publication-ID 固定，即使创建 commit 响应丢失，重试仍产生相同 Git 对象。更新 ref 响应丢失时先“核对原操作”；服务端确认 HEAD 等于候选或候选为其祖先后标记成功，不新建第二次发布。120 秒租约用于崩溃恢复，不代表发布失败；结果不明时不能删除记录、重置数据库或新建发布来绕过。

生产分支必须禁止 force push、删除和历史重写。GitHub ref API 不提供 expected-old-SHA CAS；即使再次读取 HEAD，读取与 PATCH 之间仍有竞态，普通向前并发由 non-force 更新拒绝，但外部强制回退不能得到相同保证。D1 与 GitHub 也不是同一事务；上游请求已发送后即使租约失效仍可能完成，只能借固定候选 SHA 和结果核对收敛。若分支保护禁止该 PAT 直接写入，将显式失败，需维护者决定发布权限策略。

## 部署状态

保留 `/api/deployments/{sha}`，从 D1 解密 Cloudflare 只读配置，只匹配完整 commit SHA 的 production 部署。每页 25 条、最多 4 页，共用 8 秒查询窗口；每 10 秒轮询一次，最多自动 12 次，可手动重查。只有最终 deploy 阶段成功才显示成功。查询不可用不等于发布失败，GitHub commit 成功也不等于 Cloudflare 构建成功。

## 本地验证

```bash
node --test tests/*.test.cjs
node scripts/build-site.cjs
node scripts/prepare-local-pages.cjs
cd artifacts/pages-local
npx --yes wrangler@4.173.1 d1 migrations apply atohome-local-only --local --config wrangler.jsonc
cd ../..
node scripts/run-local-pages.cjs "<Wrangler 4.173.1 安装目录>/bin/wrangler.js"
```

启动脚本显式传入测试变量和本地 D1 ID。直接运行 pages dev 在本机未加载这些绑定。隔离准备脚本只复制 Functions、共享模块、迁移和构建产物，生成明确虚构的本地认证/加密配置，不读取或复制根 `.dev.vars`；本地数据库在忽略目录中。`node:sqlite` 测试需要支持该内置模块的 Node 版本。真实鉴权继续要求正式 HTTPS origin，在项目根目录运行 `node scripts/check-local-pages.cjs`，用测试夹具签发的会话检查回环地址上的 HTTPS 服务；需要检查布局时从项目根目录执行 `node scripts/preview-local-pages.cjs`，访问 `http://127.0.0.1:8799/admin/`。它只转发到本地 8788，使用测试会话且仅接受指定 GET 请求，不能作为线上鉴权验收。检查后关闭两个服务。

生产仍须单独验收：真实 OAuth/白名单/过期会话、D1 绑定及迁移、Secret 注入、目标仓库权限和分支保护、Cloudflare Pages Read 权限、真实上传资源预算及速率限制、超时恢复和最终部署 SHA。Wrangler 4.173.1 的 Pages 静态文件校验上限为 25 MiB。25 MiB 素材编码后约 33.3 MiB，服务端一次读取单个文件并按 24 KiB 流式编码 GitHub 请求体，仍有内存与 CPU 开销，需按实际 Pages 套餐与运行时压力测试，不能用本地通过代替生产容量保证。

## 内容与素材

草稿保存在当前来源的 localStorage，上传素材在 IndexedDB；清浏览器数据会丢失未发布内容。可导出 JSON 草稿备份或 ZIP 发布包，备份包含本地引用素材及基线，不含服务端 Token。跨来源迁移需先导出再导入并检查冲突。

图片支持 JPG/PNG/WebP，原文件上限 20 MB，自动生成 WebP、响应式版本及元数据；视频支持 MP4/WebM，本地编辑和导出上限 40 MiB。在线发布须先压缩至 25 MiB 以内。选择文件仅保存本地草稿，发布成功后才进入 Git。配置、素材和图片索引在同一 commit 中发布。校验失败不覆盖原引用或原草稿。

管理员撤权从 `ADMIN_GITHUB_IDS` 删除固定 ID 并部署；轮换会话密钥可撤销全部会话。已下载页面和本地草稿无法收回，发布凭据需在提供方独立撤销。
