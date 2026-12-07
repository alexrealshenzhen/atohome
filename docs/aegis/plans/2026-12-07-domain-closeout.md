# 正式域名收尾

授权依据：用户要求“继续完成收尾”，范围为前述域名检查遗留项。此前 GEO 计划的仅本地边界，在本次任务中仅对正式站页面与站点地图发布解除；后台编辑器、草图和 Google 脚本改动不随本次提交。

## 基线与不变量

- README、GEO 实施计划及当前 GitHub Pages 配置：主域名为 https://atohome.cn，生产分支 main，发布目录 _site。
- 页面、canonical、hreflang、sitemap 均由既有构建生成；不建立第二套页面生成器，不修改 DNS、产品事实或表单协议。
- Cloudflare Pages 测试域名 noindex 规则必须限定 hostname；主域名不得出现 noindex。
- 不发送真实邮件，不写联系人，不读取或记录凭据内容。真实表单测试需要用户提供测试邮箱并明确发送范围。
- ArchitectureReviewRequired: yes（发布配置与既有生成页面）；验证只对已观测的部署负责，不把 GitHub 成功视为 Cloudflare 生效。

## 实施与验证

1. 读取 GitHub Pages/Actions 与线上 robots、sitemap，确认生产来源和已有凭据权限。
2. 添加 Cloudflare 原生 _headers，沿用 build-site.cjs 发布清单；测试主机限定规则、完整生成 sitemap 和页面链接。
3. 运行全套 node 测试、构建及 diff 检查；从当前工作树选取 GEO 必需文件，不纳入无关修改。
4. 提交并推送生产分支，核对 Actions；逐项复查线上 canonical、sitemap、实际内容、HTTP/www 跳转和测试域名响应头。
5. Cloudflare 控制台、Search Console/Bing 无权限时记录具体未完成项及精确操作，不声称完成。

## 最小性与收口

复用现有静态发布流程，仅新增声明式响应头；不引入 JS 重定向、全站 noindex、重复校验或 fallback。旧 hash 分享路径保留既有兼容策略。复杂度预算：仅对清单增加一个文件，测试使用既有构建测试；无新运行时分支。ADR 跳过：未更换平台或数据所有者，仅落实既有域名运维要求，可通过移除 _headers 回退。
