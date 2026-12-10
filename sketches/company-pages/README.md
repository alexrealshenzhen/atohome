# About / Contact 原内容排版稿

本轮根据用户要求：不额外添加要素或文案。效果稿直接读取现有构建页面，保留原有标题、正文、邮箱、询盘入口和页头页脚，只调整排版与样式。

- A：editorial/about.html、editorial/contact.html。桌面标题与正文左右分栏，手机纵向排列。
- B：minimal/about.html、minimal/contact.html。居中单栏资料布局。
- 西语：文件名使用 about-es.html、contact-es.html，也可使用原有语言选择器切换。
- 截图：各目录下 about-desktop.png、contact-desktop.png、about-mobile.png、contact-mobile.png 和对应 spanish.png。截图聚焦页头及本次重设计正文；原有页脚仍保留在 HTML 中。

旧版新增的宣传标题、图片、分类块、联系卡片、简化表单和评审浮条均已撤除。正式站未修改，效果稿不参与发布。表单提交在预览中禁用，不发送邮件或写入联系人。

预览：http://127.0.0.1:4193/sketches/company-pages/editorial/about.html

生成：node sketches/company-pages/generate.cjs
验证：node artifacts/company-original-check.cjs
报告：artifacts/company-original-check.json

8 个页面版本的正文与原页面逐一比对完全一致；375、390、768、1440px 无横向溢出，无新增图片和表单，设计稿无 JavaScript 异常。旧 company-design-check 脚本及报告仅适用于已撤回的上一版。
