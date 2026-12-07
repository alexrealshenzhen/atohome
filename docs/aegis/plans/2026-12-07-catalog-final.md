# 最终分类、详情与 404 实施

授权：按 refined-a 最终效果稿本地开发，不提交、推送或发布。首页页脚不变；分类入口普通点击进入独立页面，取代旧方案的弹窗优先行为。

## 不变量与边界

- 商品和分类仍只来自 site.config.js + locales/{en,es}.js。
- /products/ 与 /collections/{category}/、对应 /es/ 地址生成静态全文；现有商品地址不迁移。
- 三类内页共用精简页脚：Logo、五类商品、邮箱/询盘、首页同源版权、政策和语言；不含 About us / Our factories。
- 首页保留完整页脚及分类卡片视觉；普通链接支持无 JS、新标签与修饰键。
- 404 使用绝对资源，noindex，不进入 sitemap，无首页 canonical；正文与页脚填满屏幕。
- 详情保留商品询盘区；退休 pd-footer，不产生重复页脚。询盘继续回到首页原表单并保留产品上下文。
- 不改后台、公司页进行中的排版、服务端表单或账号。线上 404 状态必须部署后另验。

## 实施与验证

1. 新增 catalog-view.js 作为分类/404 展示和内页页脚唯一生成器；新增 catalog-page.js 仅负责搜索、政策弹窗等渐进增强。复用已确认设计 CSS，不引用 sketches 或另建商品数据。
2. 在 build-site.cjs 内生成双语分类、404 与 sitemap/schema；首页 data-shop 按钮改普通链接，其他内容保持原状。
3. product-view.js 使用相同页脚；商品分类、返回、询盘改普通链接，运行时保留 legacy hash 路径。i18n 更新链接和分类路由。
4. 增加静态链接遍历、双语页脚、404 边界测试；运行针对性测试、全套测试、语法检查和构建。
5. 本地 HTTP/浏览器验证桌面/手机、无 JS、语言/搜索/政策、详情返回/询盘；输出证据和未发布边界。

ArchitectureReviewRequired: yes。TDD Route: light。新展示模块承担构建与浏览器共用的内页页脚，避免三份副本；原 pd-footer 和预览式运行时重写不进入正式实现。结构复核与最终 diff 检查在同一任务中完成。

## 完成证据

- `node --test tests/*.test.cjs`：113/113 通过，包含静态分类遍历、单一页脚、404 noindex/绝对资源、资源内容版本校验。
- `node scripts/build-site.cjs`：生成 12 分类页、42 商品页、2 错误页及其余原有页面，sitemap 不包含 404。
- `node artifacts/catalog-final-check.cjs`：英西双语 375/390/768/1024/1440 宽度；首页→分类→详情→询盘、搜索无结果、语言、政策弹窗、返回来源分类、无 JS 导航均通过，无脚本错误、无横向溢出。
- 首页 footer 与 HEAD 逐段比较：除分类按钮改成普通链接外，结构与内容完全相同。
- 相关 JS 语法检查与 `git diff --check` 通过；截图位于忽略目录 `artifacts/catalog-final-*.png`。
- 结构复核：页脚只由 catalog-view.js 生成；无第二商品数据源，无遗留 pd-footer 或重复信息栏；未改变持久化/表单所有者。现有搜索/收藏弹窗仍有消费者，保留其功能。
- 复杂度：新模块 catalog-view.js 52 行、catalog-page.js 29 行，构建模块 228 行；无文件新增超过 800 行，无新增 fallback/兼容层。
- 边界：本地开发完成，未提交、推送或发布。线上未知路径的 HTTP 404、Google/Bing 管理平台状态及收录未验证。
