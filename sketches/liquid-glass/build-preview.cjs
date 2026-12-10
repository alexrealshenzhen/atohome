const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const source=fs.readFileSync(path.join(root,'_site/collections/car-air/index.html'),'utf8');
const css=fs.readFileSync(path.join(root,'catalog.css'),'utf8');
const script=fs.readFileSync(path.join(root,'catalog-page.js'),'utf8');
const shared=`
.catalog-page{--ink:#202c34;--muted:#63717c;--teal:#315d67;background:#fcfdfd}
.catalog-announcement{background:linear-gradient(105deg,#edf3f5c9,#f9fbfcc9 45%,#e7f0f3bf);color:#405960;border-bottom:1px solid #fff;box-shadow:0 1px 0 #d9e4e850,inset 0 1px 0 #fff;backdrop-filter:blur(26px) saturate(150%)}
.catalog-main{padding-bottom:72px}.catalog-categories a[aria-current=page]{background:linear-gradient(145deg,#fff,#e8f0f3b3);border-color:#c9d9df;color:#254952;box-shadow:inset 0 1px 0 #fff,0 3px 10px #3459650c}.catalog-categories a[aria-current=page] span{color:#5b727d}
.glass-ground{position:relative;isolation:isolate;padding:30px 24px 24px;background:#eef3f5;overflow:hidden}
.glass-ground::before{content:'';position:absolute;inset:-90px;z-index:-1;background:radial-gradient(ellipse at 18% 50%,#bad9e4 0,transparent 40%),radial-gradient(ellipse at 74% 110%,#cadad1 0,transparent 41%),radial-gradient(ellipse at 90% 0,#ece3d7 0,transparent 35%);filter:blur(25px)}
.glass-ground .inner-footer{position:relative;background:#ffffff70;color:#30434d;border:1px solid #fffffff0;border-radius:28px;box-shadow:inset 0 1px 1px #fff,inset 0 -1px 0 #ffffff90,0 16px 40px #435e6a0a;backdrop-filter:blur(30px) saturate(145%);-webkit-backdrop-filter:blur(30px) saturate(145%)}
.glass-ground .inner-footer::before{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:linear-gradient(130deg,#ffffff65,transparent 28%,transparent 70%,#ffffff65)}
.glass-ground .inner-width{width:calc(100% - 72px)}
.inner-footer-products a,.inner-footer-bottom{color:#526570}.inner-footer-bottom{border-top:1px solid #738b961f}.inner-footer-language{border-color:#738b9633}.inner-footer-language a[aria-current=page]{color:#223c49}
.inner-footer-grid{padding-top:34px;padding-bottom:30px}.inner-footer-contact>a:last-child{display:inline-flex;align-items:center;min-height:36px;padding:6px 15px;border-radius:99px;border:1px solid #ffffffed;background:#ffffff8c;box-shadow:0 3px 8px #38556108,inset 0 1px 0 #fff;color:#2b525e;transition:background .2s,box-shadow .2s}
.inner-footer-contact>a:last-child:hover{background:#fff;box-shadow:0 4px 14px #38556115;text-decoration:none}.inner-footer a:focus-visible{outline:2px solid #426e84}
.preview-switch{position:fixed;right:20px;bottom:18px;z-index:50;display:flex;align-items:center;gap:4px;padding:5px;border-radius:99px;border:1px solid #ffffffd9;background:#f9fcfce8;backdrop-filter:blur(20px);box-shadow:0 4px 24px #173e4c1a;font:12px/1.4 Gilroy,sans-serif}.preview-switch span{padding:6px 10px;color:#667980}.preview-switch a{padding:7px 13px;border-radius:99px}.preview-switch a[aria-current]{background:#e0ebef;color:#234653}
@media(max-width:600px){.glass-ground{padding:18px 12px 12px}.glass-ground .inner-width{width:calc(100% - 40px)}.glass-ground .inner-footer{border-radius:24px}.inner-footer-grid{gap:22px;padding-top:28px;padding-bottom:24px}.preview-switch{right:12px;bottom:12px}.preview-switch span{display:none}}
`;
const variants={
 'clear':{label:'Clear Glass',note:'通透白玻璃；连续的横向玻璃面板，更轻、更接近现有网站。',style:`.glass-ground{padding:0;background:#eff4f7}.glass-ground::before{background:radial-gradient(ellipse at 5% 100%,#c7dfe9,transparent 46%),radial-gradient(ellipse at 95% 5%,#e9e1d6,transparent 38%),radial-gradient(ellipse at 60% 100%,#d5e8e4,transparent 45%)}.glass-ground .inner-footer{border-radius:0;border-left:0;border-right:0;border-bottom:0;background:#ffffff6e;box-shadow:inset 0 1px 1px #fff}.glass-ground .inner-width{width:calc(100% - 96px)}.inner-footer-contact>a:last-child{background:#ffffff65}@media(max-width:600px){.glass-ground{padding:0}.glass-ground .inner-footer{border-radius:0}.glass-ground .inner-width{width:calc(100% - 36px)}}`},
 'tinted':{label:'Tinted Glass',note:'淡青色悬浮玻璃；独立圆角面板，保留品牌色气质。',style:`.glass-ground{background:#eaf1f3}.glass-ground::before{background:radial-gradient(ellipse at 12% 60%,#91c6d8 0,transparent 47%),radial-gradient(ellipse at 75% 100%,#c3d8cc 0,transparent 48%),radial-gradient(ellipse at 90% 0,#e9dac5 0,transparent 34%)}.glass-ground .inner-footer{background:linear-gradient(120deg,#ffffff80,#e8f6f67a 55%,#ffffff80)}.catalog-announcement{margin:10px 24px 0;border:1px solid #fff;border-radius:99px;background:linear-gradient(110deg,#dceef0b3,#f4f8f9d9,#e1eeeea6);color:#385a63}.catalog-header{min-height:78px}@media(max-width:600px){.catalog-announcement{margin:8px 12px 0;padding-inline:10px}.catalog-header{min-height:66px}}`}
};
for(const [id,v] of Object.entries(variants)){
 const dir=path.join(__dirname,id);fs.mkdirSync(dir,{recursive:true});
 let html=source.replace(/<link rel="stylesheet"[^>]+>/,`<style>${css}\n${shared}\n${v.style}</style>`).replace(/<script src="\/catalog-page.js[^>]*><\/script>/,'');
 html=html.replace('src="/assets/atohome-logo-light.svg"','src="/assets/atohome-logo.svg"');
 html=html.replace('<footer class="inner-footer">','<div class="glass-ground"><footer class="inner-footer">').replace('</footer>','</footer></div>');
 html=html.replace('</body>',`<nav class="preview-switch" aria-label="Preview designs"><span>DESIGN PREVIEW</span><a href="../clear/" ${id==='clear'?'aria-current="page"':''}>Clear</a><a href="../tinted/" ${id==='tinted'?'aria-current="page"':''}>Tinted</a></nav><script>${script}</script></body>`);
 fs.writeFileSync(path.join(dir,'index.html'),html);
 fs.writeFileSync(path.join(dir,'README.md'),`# ${v.label}\n\n${v.note}\n\n- 复用真实分类页内容，只比较绿色公告条、选中标签与页脚的材质。\n- 支持搜索、政策弹窗、设计切换；商品链接仍指向现有本地页面。\n- 玻璃背景使用 CSS 渐变、半透明面板、背景模糊与高光边缘。\n- Clear 更克制、适合直接替换；Tinted 更强调材质、增加了页脚外侧留白。\n- 不修改首页及线上文件；此稿未覆盖其他页面。\n`);
}
fs.writeFileSync(path.join(__dirname,'README.md'),'# Liquid Glass 分类页效果稿\n\n按 iOS Liquid Glass 的半透明、圆角、高光边缘和背景模糊理解。\n\n预览：http://127.0.0.1:4187/sketches/liquid-glass/clear/ 与 http://127.0.0.1:4187/sketches/liquid-glass/tinted/\n\n设计参考：https://www.apple.com/os/ios/\n\n使用 build-preview.cjs 从当前构建的 car-air 分类页生成隔离稿，未改变生产代码。\n');
console.log('Generated Clear and Tinted glass previews');
