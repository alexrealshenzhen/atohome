# 不填写账单信息的后台登录方案

状态：用户已批准 GitHub OAuth 方案，进入实施；未发布。

## 目标与边界

用户明确不愿填写账单信息，因此停止 Cloudflare Access 首次开通流程。后台页面和部署状态 API 仍必须在服务端授权后才能访问，配置缺失时拒绝。继续使用现有 Cloudflare Pages；保留内容、浏览器草稿、上传素材及 GitHub 发布流程，不新增付费服务或购买动作。

基线：`2026-12-09-admin-access-design.md`、当前 `functions/_middleware.js`、`admin/access-session.js`、`admin/deployment-status.js`、后台 README 与 2026-12-10 配置检查点。Pages 已知变量和依赖构建命令已配置；Access 从未启用或验收，现有本地实现不能等同于生产保护已上线。

## 可选方案

| 方案 | 进入方式 | 配置与维护成本 |
| --- | --- | --- |
| GitHub OAuth（推荐） | GitHub 登录后，服务端核对管理员固定账号 ID | 注册 OAuth App，配置 Client ID/Secret、会话密钥及账号名单；维护者需有 GitHub 账号 |
| Google OAuth | Google 登录后，服务端核对已验证邮箱白名单 | 创建 Google OAuth 客户端并配置同意屏幕和发布状态；需处理测试用户及应用发布限制 |
| 本站账号密码 | 各管理员账号与密码 | 需自行承担密码存储、登录限流、会话与重置机制，长期维护更多 |

GitHub OAuth 注册官方说明允许个人账号或具有管理权限的组织创建应用，没有要求启用 Cloudflare Access；这条路径不申请付费服务或账单开通。实际 Pages 用量仍受账号现有额度约束，不承诺无限免费。

来源：https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app （本轮读取 HTTP 200）。Cloudflare setup 文档本轮返回 403，因此不据此承诺 Access 存在免账单的开通入口。

## 推荐方案的实际行为

1. 管理员访问 `/admin/` 后进入 GitHub 授权页；只有服务器配置的管理员固定 GitHub ID 可进入，不能用客户端填写的用户名或仅凭“登录成功”放行。
2. Pages Functions 处理登录、回调及退出；回调校验一次性 state 和有效期，用服务端 Client Secret 交换授权码并查询当前 GitHub 身份。请求超时、身份不匹配、配置缺失均拒绝；错误不回显授权码、token 或密钥。
3. 登录成功签发最长 8 小时的签名会话，使用 Secure、HttpOnly、SameSite=Lax 的 cookie。每次受保护请求验证签名、有效期、正式域名及当前管理员名单；移除名单中的账号立即拒绝后续请求。第一版撤销全部既有会话可轮换会话密钥，不宣称已下载内容或本地凭证可被收回。
4. 页面、脚本、配置副本和部署 API 复用现有根级中间件及路径规范化；仍拒绝其他域名和预览域名，受保护响应 private/no-store。公开官网内容保持公开。
5. 退出使用同源 POST 和 Origin 校验，删除会话 cookie、停止轮询并清除本机 GitHub 发布凭证；保留草稿和素材。会话失效时停止查询并提供登录入口。
6. OAuth 仅用于进入后台，不请求仓库写权限，不将 OAuth token 保存到 localStorage。现有 GitHub 发布 Token 仍负责内容发布，授权用途分别说明。

## 实施范围与取舍

- 复用 Pages Functions 和已有 `jose`；不增加身份服务套餐或账号数据库。会话身份与白名单只有一个服务端 owner。
- 选择后替换 Access 专用校验、环境变量、退出地址和对应测试/文档；不保留双登录模式或静默放行。
- 当前账号没有已上线的 Access 应用，因此本次替换不涉及删除真实 Access 身份、策略或业务数据。
- 测试：OAuth state/回调拒绝、真实签名会话、账号名单及过期、配置缺失、编码路径、别名、私有缓存、退出；随后全套回归、Functions 打包和真实 GitHub 登录验收。
- 此处只定义方案，不存储真实管理员标识或凭证，不创建 OAuth App，不发布代码。

## 待确认

用户已选择 GitHub 登录（维护者均需 GitHub 账号）。真实 OAuth App 凭证及管理员 GitHub ID 在配置阶段确认，不写入公开文档。
