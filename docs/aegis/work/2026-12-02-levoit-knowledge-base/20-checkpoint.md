# Levoit clone 知识库与复刻资产沉淀 - Checkpoint

- Task ID: 2026-12-02-levoit-knowledge-base
- Current todo: 建立证据清单并编写知识库文档
- Active slice: 项目现状与复刻边界梳理
- Blocked on: none
- Next step: 写入 CONTEXT.md、docs/knowledge-base/* 和证据记录

## Checkpoint Update

- Current todo: 完成文档一致性与工作区结构检查
- Active slice: 证据核对与文档验证
- Completed todos:
- 梳理项目源码、配置、测试、部署和外部服务边界
- 新增领域术语表与四份复刻知识库文档
- Evidence refs:
- CONTEXT.md
- docs/knowledge-base/README.md
- docs/knowledge-base/architecture-and-reuse.md
- docs/knowledge-base/reproduction-playbook.md
- docs/knowledge-base/assets-and-operations.md
- Blocked on: none
- Next step: 运行 Aegis workspace 结构检查并复查知识库链接与 diff

## DriftCheckDraft

- Scope status: 只新增 CONTEXT.md、docs/knowledge-base 文档与 docs/aegis 任务记录；未修改站点运行代码或服务配置。
- Compatibility status: 保持现有三份运行时配置、稳定商品 ID、语言契约和发布流程不变。
- Retirement status: 无旧代码或数据删除；本任务只新增文档资产。
- New risk signals:
- 所有材料按当前未提交工作树阅读；生产表单/发布权限与素材商用许可仍未在本任务中验证。
- Advisory decision: continue

## Checkpoint Update

- Current todo: 已完成：知识库和术语表落盘，文档检查通过
- Active slice: 结束本次文档沉淀
- Completed todos:
- 核实知识库文档本地链接及尾随空格
- 通过 Aegis workspace 结构检查
- Evidence refs:
- git diff --check（退出码 0；显示既有行尾格式提醒）
- 文档链接校验：5 份 Markdown 全部通过
- aegis-workspace.py check：passed
- Blocked on: none
- Next step: 后续复刻项目按知识库手册重新确认品牌事实、授权与外部服务，不直接复制本项目凭据或内容。

## Checkpoint Update

- Current todo: 已完成：客户验收资产清单已整理并完成路径核验
- Active slice: 完成客户验收资产清单交付
- Completed todos:
- 整理源码/页面/构建/后台/服务端脚本等交付文件目录
- 盘点 21 个商品、类别、双语内容、58 张主 WebP、165 张响应式派生图及视频字体图标
- 形成客户可填写的功能验收、问题整改和签收模板
- Evidence refs:
- docs/knowledge-base/client-acceptance-asset-register.md
- docs/knowledge-base/README.md
- 73 个文档素材引用逐项存在性核验通过
- Blocked on: none
- Next step: 客户指定验收版本/网址后，按清单执行实际浏览器与生产服务验收。

## DriftCheckDraft

- Scope status: 本切片在原知识库沉淀目标内新增客户验收版资产清单与导航链接，未扩展业务代码。
- Compatibility status: 未更改运行时页面、配置、素材或发布脚本；数量以当前源码工作树为准。
- Retirement status: 无旧实现或数据删除。
- New risk signals:
- 实际验收版本尚未指定；Google/GitHub 服务、授权及素材权利仍需客户在指定环境确认。
- Advisory decision: continue
