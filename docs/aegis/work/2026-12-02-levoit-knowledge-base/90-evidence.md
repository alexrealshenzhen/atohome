# Levoit clone 知识库与复刻资产沉淀 - Evidence

No evidence has been recorded yet.

## EvidenceBundleDraft

- Artifact key: project-source-readback
- Type: source-review
- Source: README.md; site.config.js; locales/en.js; locales/es.js; scripts/build-site.cjs; admin/README.md; google-apps-script/README.md; docs/stories.md; .github/workflows/pages.yml; .birdview/review.json
- Summary: 核实静态站边界、21 个商品、5 个类别、双语结构、文章生成、外部表单与后台发布边界。
- Verifier: 逐文件读取并用 Node vm 汇总当前共享配置数据；未调用生产服务。

## EvidenceBundleDraft

- Artifact key: documentation-diff-check
- Type: command
- Source: git diff --check; docs/knowledge-base/*; CONTEXT.md
- Summary: 新增知识库文件的 whitespace diff 检查无错误；记录用户现存未提交源码改动，不覆盖。
- Verifier: git diff --check 返回退出码 0；新文件通过状态与文件清单确认。

## EvidenceBundleDraft

- Artifact key: client-acceptance-asset-register
- Type: documentation-review
- Source: docs/knowledge-base/client-acceptance-asset-register.md; docs/knowledge-base/README.md
- Summary: 新增详细客户验收资产清单，涵盖当前交付文件、功能、商品、素材、构建边界、排除项及签收模板。
- Verifier: 自定义只读核验：73 个行内素材引用均存在，Markdown 本地链接有效，文本无尾随空格且不含服务端点 ID 或本机源路径。
