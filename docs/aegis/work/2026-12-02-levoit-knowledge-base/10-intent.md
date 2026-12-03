# Levoit clone 知识库与复刻资产沉淀 - Intent

## TaskIntentDraft

- Requested outcome: 将现有静态品牌展示站整理为可供其他项目复刻的知识库、术语表、资产目录和复刻手册
- Goal: 形成一套以当前源码为证据、能指导品牌换皮和功能复用的项目资产
- Success evidence:
- 知识库覆盖产品模型、运行时架构、外部服务、资产来源、验证边界和复刻步骤；文档引用当前文件；工作区检查通过
- Stop condition: 文档与证据边界完成，未扩展到业务代码重构；若有外部服务无法本地验证则明确记录为残余风险
- Non-goals:
- 不重构 admin 发布耦合，不重新部署 Google Apps Script，不替换素材，不提交或回退当前工作树改动
- Scope: 读取 levoit-clone 当前代码、配置、测试、部署与外部服务说明，新增知识库文档和 CONTEXT.md
- Change kinds:
- documentation
- Risk hints:
- 项目当前工作树含未提交代码和素材改动，知识库必须描述当前工作树并避免覆盖既有文件；素材权利和真实 Google/GitHub 部署仍需外部确认

## BaselineReadSetHint

- README.md; site.config.js; locales/en.js; locales/es.js; scripts/build-site.cjs; admin/README.md; google-apps-script/README.md; docs/stories.md; .birdview/review.json

## BaselineUsageDraft

- Required baseline refs:
- README.md; site.config.js; locales/en.js; locales/es.js; scripts/build-site.cjs; admin/README.md; google-apps-script/README.md; docs/stories.md; .birdview/review.json
- Acknowledged before plan:
- none
- Cited in plan:
- none
- Missing refs:
- README.md; site.config.js; locales/en.js; locales/es.js; scripts/build-site.cjs; admin/README.md; google-apps-script/README.md; docs/stories.md; .birdview/review.json
- Advisory decision: needs-baseline-readback

## ImpactStatementDraft

- Compatibility boundary: 仅新增文档与项目上下文，不修改现有页面逻辑、配置数据、素材和发布流程
- Affected layers:
- knowledge-base
- Owners:
- docs/knowledge-base and CONTEXT.md
- Invariants:
- 三份运行时发布源及其稳定 ID、双语键、占位符、媒体引用和构建清单必须保持一致
- Non-goals:
- 不重构 admin 发布耦合，不重新部署 Google Apps Script，不替换素材，不提交或回退当前工作树改动

These records are Method Pack drafts / hints, not authoritative runtime decisions.

## BaselineUsageDraft

- Required baseline refs:
- README.md
- site.config.js
- locales/en.js
- locales/es.js
- scripts/build-site.cjs
- admin/README.md
- google-apps-script/README.md
- docs/stories.md
- .birdview/review.json
- Delivered context refs:
- none
- Acknowledged before plan:
- README.md
- site.config.js
- locales/en.js
- locales/es.js
- scripts/build-site.cjs
- admin/README.md
- google-apps-script/README.md
- docs/stories.md
- .birdview/review.json
- Cited in plan:
- README.md
- site.config.js
- locales/en.js
- locales/es.js
- scripts/build-site.cjs
- admin/README.md
- google-apps-script/README.md
- docs/stories.md
- .birdview/review.json
- Missing refs:
- none
- Advisory decision: continue
