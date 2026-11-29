# Google 表单接入：订阅与需求留言

## 页尾需求留言

产品和配置按三列排列、允许多选或留空。产品为 Indoor Air Purifier、Pet Air Purifier、Car Air Purifier、Hair Dryer、Filters & Accessories；配置为 WiFi、N-ion、UVC。第 3 个问题内的邮箱必填，并用作邮件 `replyTo`；额外即时通讯渠道可选一种：WhatsApp、Wechat、Line、Tel、Facebook、Telegram，可清除选择。选中渠道后，其账号或号码必须非空、最多 200 字。Others (Enter below) 始终可填写，选填、最多 2000 字。所有需求、联系方式和留言通过 MailApp 汇总成一封邮件发到固定的 `info.atohome@gmail.com`。不写通讯录、不发给访客、不自动订阅。

前端 POST 的 `selections` 为三个数组组成的 JSON：`product`、`configuration`、`messenger`，其中 messenger 只能有 0 或 1 项。`contactDetails` 的键必须与所选渠道完全对应，选择后校验非空，不能夹带未选中的联系方式。产品、配置、留言均可留空，仅填写有效邮箱即可提交。邮件使用服务端白名单中的英文标签，不接受客户端指定收件人。v5 不再接受原 `air_purifier`、`negative_ion`、`uv_functions` 或 messenger 中的 `email` 选项；新前端与 v5 需同步发布，不保留旧协议回退。

### 更新现有 Google 项目

1. 用 `info.atohome@gmail.com` 打开原 Apps Script 项目，将本目录当前的 `Code.gs` 全部复制到项目中。
2. 清单 `appsscript.json` 与已有留言版本相同；多选更新不新增权限。若此前尚未授权 MailApp，再使用本目录清单启用 `https://www.googleapis.com/auth/script.send_mail`。
3. 在编辑器运行 **setupInquiry**，核对账号和剩余发送配额，必要时完成 Google 授权。此步骤不发送测试邮件或改动联系人。
4. 进入 **部署 → 管理部署 → 编辑现有网络应用 → 选择新版本 → 部署**。执行身份保持“我”，访问权限保持“任何人”。更新现有部署可保留原 `/exec` 地址；仅保存编辑器代码不会更新线上版本。
5. 打开该 `/exec` 地址并追加 `?action=inquiry-health`，应显示 **`atohome inquiry v5 ready`**。若显示较旧版本，只更新了编辑器、尚未将新代码发布至该 Web App；若 unavailable，则需检查执行账号或授权。
6. 健康检查通过后部署前端。`inquiry.endpoint` 复用 `newsletter.endpoint` 指向的同一 Apps Script 地址；v5 新增的产品和 Line 选项会被旧服务端拒绝，必须先更新脚本再发布 Pages。

本机没有 Google 项目部署凭据；GitHub 推送只发布前端，不会更新 Apps Script。请在自己的 Google 账号完成以上授权，不要分享密码或 OAuth 令牌。

### 留言验收

- 邮箱为空或格式无效时拒绝。仅填写有效邮箱可以提交；产品、配置和即时通讯渠道都可留空。
- 六种即时通讯渠道最多选择一种；选中时必须填写账号或号码，纯空白拒绝；清除选择后不提交隐藏的旧账号草稿。
- 产品、配置可多选；确认邮件汇总 Indoor / Pet / Car Air Purifier、N-ion、UVC 和新增 Line 等所选标签及联系方式。
- Others 留言框始终可填写；空留言可提交，2000 字可提交，2001 字拒绝，选项不占用留言的 2000 字额度。
- 页面仅在 Google 返回 `sent` 后显示成功；失败或超时保留草稿，不根据 iframe 加载完成推断成功。
- 同一邮箱一分钟内限制重复请求；实际邮件配额从 MailApp 查询，配额不足明确返回上限提示。公开端点不接受客户端指定收件人。
- 确认页尾留言未新增订阅联系人，原 Stay Informed 订阅仍可使用。

自动测试使用模拟 MailApp，不发送真实邮件；真实投递须在更新部署后单独验收。

## 原有 Stay Informed 订阅

网站提交的邮箱保存到 **info.atohome@gmail.com** 的 Google 通讯录，并加入 **atohome Subscribers** 标签。已有联系人只增加标签，不修改姓名、备注或其他标签；重复订阅复用联系人。此版本直接保存，不发送确认邮件或欢迎邮件，不使用 SMTP、邮箱密码、QQ 授权码、独立数据库或服务器。

## 一次性部署

1. 使用 `info.atohome@gmail.com` 登录 [Google Apps Script](https://script.google.com/home)，新建独立项目。
2. 将本目录 `Code.gs` 的全部内容复制到项目的同名文件。
3. 在项目设置中启用“在编辑器中显示 appsscript.json 清单文件”，用本目录 `appsscript.json` 替换清单。清单开启 **People API v1** 和联系人访问权限。若使用自建 Google Cloud 项目，还需在该 Cloud 项目启用 Google People API；默认 Apps Script Cloud 项目通常自动启用。
4. 在编辑器中选择并运行 `setupNewsletter`，按 Google 授权页允许该项目访问通讯录。该操作会创建订阅标签，不新增测试联系人。运行账号必须与脚本配置的邮箱一致。
5. 选择“部署 → 新部署 → 网络应用”：**执行身份选择我（info.atohome@gmail.com）**，访问权限选择 **任何人**。如果账号策略没有“任何人”，此方案无法接收匿名网站访客，不能以“仅限已登录用户”替代。
6. 复制部署地址，格式为 `https://script.google.com/macros/s/部署ID/exec`，填入项目 `site.config.js` 的 `newsletter.endpoint`。使用 `/exec` 正式地址，不使用 `/dev` 测试地址。
7. 提交并部署网站。初次可以先在 `Code.gs` 的 `NEWSLETTER.origins` 中添加本地 HTTP 预览地址的精确来源（例如 `http://127.0.0.1:4173`），在本地测试后移除。脚本更新后通过“管理部署 → 编辑 → 新版本”更新同一部署。

**需要在你自己的 Google 账号内授权。** 提供 Gmail 地址无法代替账号授权；不要将邮箱密码或授权令牌发送到代码仓库。

## 名单与发送

- 打开 [Google 通讯录](https://contacts.google.com/)，确认当前账号是 `info.atohome@gmail.com`，点击 **atohome Subscribers** 查看/导出名单。
- 在 Gmail 收件人栏输入标签名，可以选择该组联系人。向多个联系人发送时使用密送，避免公开收件人地址；发送数量仍受 Gmail 账号额度限制。
- 后续活动内容、发送频率和实际群发由运营人员在 Gmail 维护，本版本不自动发送邮件。
- 网站明确提供退订邮箱 `info.atohome@gmail.com`。收到退订请求后，从该联系人移除 **atohome Subscribers** 标签即可；保留其他联系人资料和标签。后续发信只选此标签，避免继续发送给已退订者。
- 移除标签属于人工退订，本版本没有自动退订链接或退订抑制名单，不应对外承诺这些能力。

## 配置与运行行为

- `Code.gs` 中的 `NEWSLETTER.owner`、`label`、`origins` 分别管理接收账号、订阅标签和允许页面来源。
- 来源白名单用于约束页面响应目标，不是匿名公开端点的身份认证。公开接口还使用输入校验、隐藏反机器人字段、同地址一分钟间隔、每日 250 次处理上限和串行锁，限制接口消耗；无法防住所有自动化提交。地址所有权在本版本未经邮件确认。
- Apps Script 的来源参数由客户端发送，不能作为可信 HTTP Origin；没有将它当作服务鉴权。新增验证码或双重确认需另行设计。
- 订阅邮箱只保存在 Google 通讯录；脚本缓存只临时保存邮箱摘要/重试窗口，脚本属性只保存每日计数，不保留第二份名单。
- 修改人数上限应结合 Google 配额；服务失败会记录脱敏日志并向表单返回失败，不能根据 iframe 加载完成推断保存成功。
- 新增联系人与标签使用 People API；精确邮箱查重使用联系人分页读取，未用可能延迟更新的模糊搜索结果作唯一依据。Google 联系人更新仍可能存在短暂延迟，缓存与脚本锁用于降低短时间重复。
- 网站通过隐藏表单 POST 提交，Google 的 HtmlService 响应发送带随机请求 ID 的消息。网站只接受 Google 脚本内容域、匹配请求 ID 和已知状态，避免读取被浏览器跨域限制的 fetch 结果，也不使用 `no-cors` 假成功。
- 地址未配置或配置不合法时显示“Email subscriptions are not available yet”，禁用按钮。离线 `file://` 预览不支持订阅；线上使用 HTTPS。

## 验收

1. 先用一个由你控制的邮箱提交，页面显示订阅成功后，到 Google 通讯录对应标签下核对。
2. 等待至少一分钟重复提交同一邮箱，确认复用联系人，不额外新增；已有联系人加入标签时原姓名和标签不变。
3. 分别验证 Stay Informed 和页尾入口：无效邮箱、未勾选同意、提交中、成功、脚本权限/配额错误和请求超时。
4. 退订验收：从标签移除测试联系人，下一次群发时只使用该标签，确认不再包含该地址。
5. 检查未启用 People API、部署账号错误或访问权限不是“任何人”时，不显示虚假成功。

本地模拟测试只覆盖代码与跨域响应协议；**真实 Google 账号授权、部署和通讯录保存需单独验收**。没有填写实际部署 URL 前，网站不会收集订阅邮箱。

联系人处理自动测试：在项目根目录运行 `node --test tests/newsletter-contacts.test.cjs`，无需安装测试依赖，不会访问真实通讯录。

参考：[Apps Script People 服务](https://developers.google.com/apps-script/advanced/people)、[网络应用部署](https://developers.google.com/apps-script/guides/web)、[创建联系人](https://developers.google.com/people/api/rest/v1/people/createContact)、[标签成员](https://developers.google.com/people/api/rest/v1/contactGroups.members/modify)。
