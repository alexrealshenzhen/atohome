# Atohome

双语家居品牌展示站：[atohome.cn](https://atohome.cn/)。包含商品、工厂、文章、询盘和邮件订阅，未接入账号或支付服务。

## 本地运行

需要 Node.js 22、Python 3；Pages Functions 使用锁定的 `jose` 依赖验证 GitHub 后台会话。

```bash
npm ci --ignore-scripts
node scripts/build-site.cjs
python -m http.server 4173 --directory _site
```

访问 <http://localhost:4173>。修改内容后重新构建，预览和发布均使用 `_site/`。Python 仅供本机静态预览，不执行后台鉴权；验证 Pages Functions 使用后台说明中的 Wrangler 命令。

## 内容维护

| 文件或目录 | 内容 |
| --- | --- |
| `site.config.js` | 品牌、商品、媒体和表单服务配置 |
| `locales/en.js`、`locales/es.js` | 英语、西班牙语文案及商品规格 |
| `content/stories.json` | 文章内容 |
| `assets/` | 图片、视频、字体等素材 |
| `admin/` | 静态内容编辑后台 |

两份语言文件须保持结构一致。更换本地图片后，先运行 `python scripts/prepare-images.py`（需要 Pillow），再构建。

操作说明：[内容后台](admin/README.md) · [文章管理](docs/stories.md) · [询盘与订阅接入](google-apps-script/README.md)

## 检查与部署

```bash
node --test tests/*.test.cjs
```

推送至 `main`，Cloudflare Pages 自动发布：

- 构建命令：`npm ci --ignore-scripts && node scripts/build-site.cjs`
- 输出目录：`_site`
- 正式域名：`atohome.cn`，在 Cloudflare Pages 的 Custom domains 中维护

GitHub Actions 仅做测试和构建检查。官网与内容后台由同一个 Cloudflare Pages 项目部署，后台入口为 `/admin/`。管理员通过 GitHub OAuth、固定数字 ID 白名单和最长 8 小时的签名会话访问。一个 `ADMIN_DB` D1 绑定保存单站点仓库/分支、Cloudflare 查询配置和发布记录；PAT/Token 使用独立 `CONFIG_ENCRYPTION_KEY` 做 AES-GCM 加密，不返回浏览器。发布只经过同源 `/api/admin/*`，校验 revision 和草稿原始基线，逐文件二进制上传、单 commit、超时核对；保留按 SHA 查询部署状态。`_routes.json` 将全部路径交给根中间件，官网继续公开，所有请求计入 Functions 用量。部署迁移、密钥和生产验收边界见 [内容后台](admin/README.md)。

构建自动生成双语页面、SEO 元数据、sitemap 和 404 页面；发布后检查未知地址返回 HTTP 404。`pages.dev` 测试域名设置 `noindex`。

询盘与订阅需单独部署 Google Apps Script；询盘不会自动订阅。购物车与收藏仅保存在当前浏览器。素材来源见 `assets/asset-sources.json`，商用前须确认授权。
