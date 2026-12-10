# GitHub 登录执行检查点

- Goal：执行已批准的免账单 GitHub OAuth 方案，替换未上线 Access 校验。
- 已完成：读取基线；计划和服务端/浏览器契约确认。
- 进行中：服务端实现和测试、浏览器退出接线、配置说明。
- 验证：定向 node:test → 全套 → 构建/Functions → HTTP/浏览器 → 独立审查。
- 外部边界：OAuth Client ID/Secret 和获准 GitHub ID 尚未确认；不捏造身份、不发布配置不齐的后台。
- Drift：保留原草稿/发布/状态合约，删除 Access 专属校验，无双模式 fallback。
