# atohome Content Studio

这是一个纯静态内容后台，可直接部署到 Vercel。它读取站点现有的 site.config.js、locales/en.js 和 locales/es.js，编辑后可以：

- 修改品牌、默认语言、货币、Newsletter / Inquiry 服务配置。
- 新增、编辑和删除商品；维护分类、图片 key、价格、评分和英西双语名称、摘要、描述、规格、功能。
- 调整首页推荐商品顺序；编辑固定的四个主视觉轮播的两种语言。
- 修改所有媒体 URL，维护工厂图片/视频引用。
- 通过分组表单编辑页面文案、采购合作 FAQ、交互提示和信息弹窗。
- 导出三个配置文件或 JSON 备份。
- 通过 Git Data API 将三个配置文件写入一个 commit，触发现有 .github/workflows/pages.yml 自动部署 GitHub Pages。

GitHub token 只存在当前浏览器的 localStorage，不会进入配置文件、备份或提交。建议使用 fine-grained token，仅授予目标仓库的 Contents Read and write 权限；如果要读取 Actions 部署状态，再增加 Actions Read-only。`github-publisher.js` 通过注入的 `fetch` 处理 Git Data API 和 Actions 查询，不读取页面状态或本地存储；它把三个文件写入一个原子 commit，再触发一次 Pages 工作流。

后台不提供服务端账号和数据库；草稿保存在当前浏览器，跨设备协作使用 JSON 或 GitHub commit。

普通编辑路径按页面、语言、商品、媒体和服务分组。商品规格使用可增删的名称／内容行；保存、导出和提交共用字段校验，检查必填项、URL、稳定 ID、媒体引用、双语列表和占位符。错误显示在字段旁，校验失败不替换草稿。画廊保留现有 9 张图片、3–6 段视频。

完整 JSON 位于“导出与发布 → 专家工具”。导入会先校验 `config`、`locales.en` 和 `locales.es`，拒绝凭证、危险对象键和不兼容结构，通过后先下载当前草稿备份。结构有效但尚有字段错误的本机草稿可在刷新后恢复修正；无法读取的原始草稿也可在专家工具中下载。

运行 `node --test tests/*.test.cjs` 验证配置契约及现有站点回归。浏览器验收记录在本机忽略目录 `artifacts/config-editor/`。
