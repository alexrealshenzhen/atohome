# 产品详情页文案精简设计预览

用户要求：移除产品主图旁的介绍长段落（如 “The JH01 is a compact air purifier…”）和型号下方的 “Air Purifier” 品类副标题，先出设计图，再开发。

设计沿用现有详情页布局：型号直接衔接三项核心参数，后接原有简短卖点和询盘按钮。删除文字后由现有布局自然回收空间，不添加替代文案。范围是所有商品详情页的这两个位置，包括对应语言；导航分类名、图片、简短卖点与按钮保持现有设计。

追加要求：净化器首屏的噪音参数统一替换为 `Net weight`，西语对应 `Peso neto`。数值来自同一产品现有的净重规格；对于 `Net / gross weight` 合并规格，只提取斜线前的净重。例如 JH01 显示 `1.8 kg`，JH06 Pro 显示 `4.5 kg`。首屏呈现 CADR、Applicable area、Net weight 三项，下方完整规格表继续保留原有噪音与重量信息。

规格区移除 “A closer look at the details.” 和 “Technical information for this model, all in one place.”，同时覆盖西语对应文案。保留 `SPECIFICATIONS` 区块标签与完整参数表，将原有左右布局改为标签在上、参数表在下，回收介绍列的留白。

这份预览复用本地 `_site/` 产品页，仅在预览 iframe 内调整展示，不修改业务代码。页面提供修改前后切换，以及 JH01 / JH06 Pro 两个示例。

从项目根目录启动静态服务器后访问 `sketches/product-copy-cleanup/`。`?capture=after` 和 `?capture=before` 可隐藏预览工具栏，用于查看完整效果。

- `desktop.png`：电脑端修改后效果。
- `mobile.png`：手机端修改后效果。
- `before-desktop.png`：电脑端原有效果，供对照。
- `specifications-desktop.png`：电脑端规格区精简效果。
- `specifications-mobile.png`：手机端规格区精简效果。

本阶段止于设计预览，待用户确认后再修改产品页渲染与清理对应样式。
