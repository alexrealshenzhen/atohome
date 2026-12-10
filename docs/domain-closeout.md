# 域名切换收尾与验收

检查日期：2026-12-07。正式域名：https://atohome.cn/

## 最终部署方式：仅 Cloudflare Pages

用户确认 Cloudflare 自定义域名 Active 后，已提交并推送 `ed39d210c27cf09249329de754ae23eea3fcc78b`。

- Cloudflare Pages 是唯一正式站发布者。该提交的 Cloudflare 检查成功，GitHub 的 verify 检查也成功；GitHub Actions 仅测试和构建。
- 已移除旧 Pages workflow、CNAME、.nojekyll、构建与测试依赖，并同步当前部署知识库。
- GitHub Pages 停用 API 返回 204；随后查询 Pages 返回 404，确认旧站点已关闭。源码仓库、历史记录与历史部署审计保留。
- 停用后再次检查 https://atohome.cn/ 返回 200，sitemap 返回 200 且仍包含 52 个地址。
- 单平台提交快照测试 106/106 通过；Cloudflare 正式域名无 noindex，测试域名返回 noindex，双语商品抽查 canonical 正确。
- 证据：`artifacts/cloudflare-only-verification.json`；[GitHub 检查](https://github.com/alexrealshenzhen/atohome/actions/runs/47774900046)。
- 退役分类为代码与可重建站点；不涉及商品、联系人或业务数据删除。结构复杂度减少一个发布所有者，无新运行时分支；基线与 README/部署知识库已同步。工程收口可信度 A；搜索引擎和真实投递仍按下文单独验收。

以下“已发布与验证”记录的是先前双部署过渡阶段，最终平台状态以上述结果为准。旧 github.io 地址不再保证跳转。

## 已发布与验证

功能提交：`cdc5fe54a098035464e88c3f6c449c7c82b1ec21`，已推送 `main`。

- GitHub Pages：[部署成功](https://github.com/alexrealshenzhen/atohome/actions/runs/47771795946)。Pages 自定义域名为 atohome.cn，HTTPS enforcement 已开启。
- Cloudflare Pages：同一提交的检查成功，部署 ID `26b1e925-e097-4ea9-827d-633a5c33a703`。已确认与该 GitHub 仓库关联，无需另行手动上传或改 DNS。
- 正式站与 atohome.pages.dev 的 sitemap 均为 52 个地址，和本地构建完全一致：2 个首页、42 个商品页、4 个公司页面、2 个文章目录、2 个文章页。
- 正式站抽查 8 页：双语首页、双语 JH06 Pro 商品页、About、Contact、双语文章目录。均 HTTP 200、唯一 h1、canonical 与当前正式 URL 一致、无 noindex。
- HTTP 主域名、HTTP www、HTTPS www 均 301 至 https://atohome.cn/。GitHub 原地址复查最终到达正式域名。
- atohome.pages.dev 响应头为 `X-Robots-Tag: noindex`；正式域名无该限制。
- robots.txt 返回 200，Sitemap 指向正式地址。Google Apps Script 只读健康接口复查返回 200 与 `atohome inquiry v5 ready`。
- 工作树全套测试 111/111 通过；实际提交快照排除无关后台修改后测试 106/106 通过，构建成功，相关 JS 语法检查和 staged diff 检查通过。

证据：本机 `artifacts/domain-closeout-check.json`、`artifacts/domain-closeout-recheck.json`。网络检查曾出现 TLS 中断，表单健康和 GitHub 原地址复查成功；部署预览子域名因 TLS 中断未完成线上验证。

## 用户控制台操作

### Google Search Console

1. 使用拥有站点权限的 Google 账号打开 https://search.google.com/search-console 。优先选择现有 atohome.cn 资源，避免重复验证。
2. 若尚未验证，添加 Domain 属性 `atohome.cn`，将 Google 提供的 TXT 写入 Cloudflare DNS，然后返回验证。不要修改现有 A/CNAME 记录。
3. 在 Sitemaps 提交 `https://atohome.cn/sitemap.xml`；已有相同地址时确认读取时间、读取状态与发现页面数，不重复建立其它 sitemap。
4. 对以下地址执行 URL inspection → Test live URL，确认允许抓取和索引后请求编入索引：
   - https://atohome.cn/
   - https://atohome.cn/es/
   - https://atohome.cn/products/jh06-pro/
   - https://atohome.cn/es/products/jh06-pro/
5. 只有实时测试失败时，再到 Cloudflare Security Events 核对对应时间和命中规则，针对实际阻断调整；不要全局关闭防护。

### Bing Webmaster Tools

1. 打开 https://www.bing.com/webmasters/ ，选择现有站点；或在拥有权限时从 Search Console 导入站点验证。
2. 提交相同 sitemap，使用 URL Inspection 抽查首页与商品页。

### Cloudflare（仅核对）

1. Workers & Pages → atohome → Deployments：核对生产版本包含 `cdc5fe5`。
2. 构建命令为 `node scripts/build-site.cjs`，输出目录为 `_site`。线上现已生成 52 地址，配置正常时不要重复改动。
3. `_headers` 已随构建发布，测试主域名 noindex 已实测生效，无需再加全站 noindex。部署预览子域名可在浏览器开发者工具 Network 中核对 `X-Robots-Tag`；此项本机因 TLS 中断未验收。

### 真实表单验收

尚未自动执行，不使用虚构邮箱或真实客户信息。

1. 在正式站用自己拥有的邮箱提交一次带明确“网站验收测试”标记的询盘。
2. 确认页面显示成功，收件箱收到一封询盘，内容正确，reply-to 为测试邮箱。
3. 另执行一次订阅，确认测试邮箱进入 Google 通讯录的 atohome Subscribers 标签；询盘本身不得自动创建订阅。
4. 同一邮箱若触发限流，应等待一分钟再测。不要用页面成功提示代替收件箱和联系人结果。

## 范围与剩余风险

- 工程发布与域名收尾已验证；搜索引擎提交、实时抓取和真实表单验收由用户控制台完成，不能声称已经收录。
- 只提交 GEO 页面及域名收尾必需文件，保留原有后台、Google 脚本和草图的未提交改动；未修改 DNS 或账号权限，未发送邮件或修改联系人。
- Aegis 验证边界：以线上响应和实际提交快照为证据，未把部署成功等同于业务验收。基线沿用原静态构建和同一商品数据来源，未增加发布平台或重复数据源。
- 复杂度：收尾新增声明式 _headers 和一个测试，无新运行时分支；既有大型语言文件各增加 11 行，没有新文件跨越 800 行。后续语言文件拆分不属于本次收尾。
- 原 hash 分享兼容保留；不新增 JS 重定向或全站 noindex。修复轨为页面/站点地图/测试域名索引策略；退役轨为正式索引不再使用西语 query 首页和商品 hash。
- 可信度 B：主域名及测试主域名有直接证据，搜索控制台和真实投递尚未验收。
