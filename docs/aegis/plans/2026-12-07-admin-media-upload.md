# 后台素材上传

- Goal：运营人员选择文件即可替换媒体和维护画廊，不填写尺寸、文件路径或内部引用名。
- Architecture：配置仍由 config-model 校验；MediaUploads 负责文件处理、IndexedDB 本机暂存及发布文件准备；GitHubPublisher 通过同一原子提交上传二进制素材、响应式图片、image-data.js 和原有三份配置。
- Tech Stack：原生 JS、Canvas、IndexedDB、Git Data API。
- Baseline/Authority Refs：用户本轮反馈、admin/README.md、scripts/build-site.cjs、image-assets.js、admin/config-model.js。
- Compatibility Boundary：保留既有媒体键及画廊位置；不修改用户正在编辑的商品详情、语言文件或 Google 脚本。继续执行构建所需的尺寸、变体与 SHA-256 校验，不削弱校验。
- Verification：文件类型与大小、二进制提交、缺失素材阻止发布、生成元数据与响应式文件；浏览器选择图片/视频、取消选择、失败保留原素材、刷新恢复、缩略图选择、模拟发布及构建。

## 实施顺序

1. 增加独立上传模块：自动命名、图片等比优化、视频封面、事务性本机保存、发布清单。
2. 媒体页改为使用位置和缩略图；通过文件选择替换。画廊提供上传和现有素材缩略图选择，隐藏内部标识。
3. 素材随配置一同发布；提供包含素材的下载与备份，避免仅下载配置后丢失素材。
4. 针对性测试、现有回归、桌面与手机浏览器烟测。仅本机模拟发布，不实际提交或部署。

TDD Route: light。ArchitectureReviewRequired: yes；核查单一配置源、文件完整性及既有构建契约。
