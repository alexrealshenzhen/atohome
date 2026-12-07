# Atohome

Atohome 家居品牌展示站，支持英语与西班牙语，包含商品目录、独立详情页、工厂图库、文章、询盘和邮件订阅。

网站：[atohome.cn](https://atohome.cn/)

使用原生 HTML、CSS、JavaScript 和 Node.js 静态构建，无需安装 npm 依赖。购物车与收藏仅保存在当前浏览器，未接入账号或支付服务。

## 本地运行

需要 Node.js 22 和 Python 3。

```bash
node scripts/build-site.cjs
python -m http.server 4173 --directory _site
```

访问 <http://localhost:4173>。修改内容后重新构建，预览和发布均使用 `_site/`。

## 内容维护

| 文件或目录 | 内容 |
| --- | --- |
| `site.config.js` | 品牌、商品、媒体和表单服务配置 |
| `locales/en.js`、`locales/es.js` | 英语、西班牙语文案及商品规格 |
| `content/stories.json` | 文章内容 |
| `assets/` | 图片、视频、字体等素材 |
| `admin/` | 静态内容编辑后台 |

商品 ID、分类键及文案占位符应保持稳定；两份语言文件须保持结构一致。新增或替换本地图片后，先生成响应式资源（需要 Pillow），再构建：

```bash
python scripts/prepare-images.py
node scripts/build-site.cjs
```

操作说明：[内容后台](admin/README.md) · [文章管理](docs/stories.md) · [询盘与订阅接入](google-apps-script/README.md)

## 检查与部署

```bash
node --test tests/*.test.cjs
```

推送至 `main` 后，Cloudflare Pages 自动构建并发布：

- 构建命令：`node scripts/build-site.cjs`
- 输出目录：`_site`
- 正式域名：`atohome.cn`，在 Cloudflare Pages 的 Custom domains 中维护

GitHub Actions 仅运行测试和构建检查。发布结果以 Cloudflare 部署记录及线上内容为准。

构建生成双语页面、canonical、hreflang、结构化数据和 sitemap。`_headers` 仅对 `pages.dev` 测试域名设置 `noindex`，正式域名保持可索引。

商品入口使用独立分类页：`/products/` 展示全部商品，`/collections/{category}/` 展示指定类别，西语地址增加 `/es` 前缀。分类、商品详情与 404 使用同一精简页脚；首页保留原有完整页脚。分类内容由构建直接输出，关闭 JavaScript 仍可浏览商品。

构建同时生成根级 `404.html` 与西语 `es/404.html`，使用绝对资源路径及 `noindex`，不加入 sitemap。Cloudflare Pages 发布后应检查未知地址是否真实返回 HTTP 404；本地 Python 静态服务器的默认错误页不等同于 Cloudflare 的自定义 404 行为。

后台可独立部署至 Vercel，使用仓库根目录的 `vercel.json`，访问 `/admin/`。

## 使用说明

询盘和订阅通过 Google Apps Script 处理，需要单独配置并部署；询盘不会自动加入订阅名单。

素材来源见 `assets/asset-sources.json`。品牌、字体和图片权利归原权利人，商用前须确认授权。
