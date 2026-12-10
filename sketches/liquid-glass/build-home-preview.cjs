const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const dir=path.join(__dirname,'home-tinted');
fs.mkdirSync(dir,{recursive:true});
let html=fs.readFileSync(path.join(root,'_site/index.html'),'utf8');
const css=`
.home-glass-ground{position:relative;isolation:isolate;padding:30px 24px 24px;background:#eaf1f3;overflow:hidden}
.home-glass-ground:before{content:'';position:absolute;inset:-90px;z-index:-1;background:radial-gradient(ellipse at 8% 35%,#9fc9d9,transparent 48%),radial-gradient(ellipse at 75% 100%,#c3d8cc,transparent 48%),radial-gradient(ellipse at 96% 5%,#e9dac5,transparent 38%);filter:blur(30px)}
.home-glass-ground .footer{position:relative;background:linear-gradient(120deg,#ffffff80,#e8f6f67a 55%,#ffffff80);color:#30434d;border:1px solid #fffffff0;border-radius:28px;box-shadow:inset 0 1px 1px #fff,inset 0 -1px 0 #ffffff90,0 16px 40px #435e6a0a;backdrop-filter:blur(30px) saturate(145%);-webkit-backdrop-filter:blur(30px) saturate(145%)}
.home-glass-ground .footer:before{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:linear-gradient(130deg,#ffffff55,transparent 28%,transparent 70%,#ffffff45)}
.footer-newsletter,.footer-bottom{border-color:#738b9626}
.footer-newsletter p,.footer-newsletter small,.footer-brand p,.footer-column a,.footer-column>button,.footer-bottom,.inquiry-counter,.footer .inquiry-privacy{color:#526570}
.footer-column a:hover,.footer-column>button:hover,.footer-bottom button:hover{color:#254e5d}
.footer .inquiry-option{border-color:#708d9c33;background:#ffffff38;color:#344e5b;box-shadow:inset 0 1px 0 #ffffff80}
.footer .inquiry-option:has(input:checked){border-color:#6f9eaf;background:#d0e6eea3}
.footer .inquiry-option input{accent-color:#477587}
.footer .inquiry-form input[type=email],.footer .inquiry-form input[type=text],.footer .inquiry-form input[type=tel],.footer .inquiry-form textarea{background:#ffffff9c;border-color:#ffffffeb;box-shadow:inset 0 1px 0 #fff,0 2px 8px #355c6905;color:#30434d}
.footer .inquiry-form input::placeholder,.footer .inquiry-form textarea::placeholder{color:#657985}
.footer .button-sky{background:linear-gradient(135deg,#ffffffd9,#e5f1f4b3);border:1px solid #fff;color:#2c5363;box-shadow:0 4px 12px #3855610c,inset 0 1px 0 #fff}
.footer .button-sky:hover{background:#fff}
.footer .social-links a{border-color:#ffffffd9;background:#ffffff52;color:#355d6b;box-shadow:inset 0 1px 0 #fff}
.footer .social-links a:hover{background:#fff}
.footer a:focus-visible,.footer button:focus-visible,.footer input:focus-visible,.footer textarea:focus-visible{outline:2px solid #477587;outline-offset:3px}
.footer .inquiry-clear-contact{color:#355d6b}
@media(max-width:700px){.home-glass-ground{padding:18px 12px 12px}.home-glass-ground .footer{border-radius:24px}.home-glass-ground .page-width{width:calc(100% - 40px)}}
`;
html=html.replace(/<script\b[^>]*src=[^>]*>[\s\S]*?<\/script>/g,'');
html=html.replace('</head>',`<style>${css}</style></head>`);
html=html.replace('<footer class="footer"','<div class="home-glass-ground"><footer class="footer"').replace('</footer>','</footer></div>');
html=html.replaceAll('data-config-src="media.atohomeLogoLight"','data-config-src="media.atohomeLogo"').replaceAll('/assets/atohome-logo-light.svg','/assets/atohome-logo.svg');
html=html.replace('</body>',`<script>
document.querySelectorAll('form').forEach(form=>form.addEventListener('submit',e=>{e.preventDefault();alert('Design preview only. No inquiry is sent.')}));
document.querySelectorAll('[name="messenger"]').forEach(input=>input.addEventListener('change',()=>{document.querySelectorAll('.inquiry-contact').forEach(panel=>{panel.hidden=!panel.querySelector('[id="inquiry-contact-'+input.value+'"]')})}));
</script></body>`);
fs.writeFileSync(path.join(dir,'index.html'),html);
fs.writeFileSync(path.join(dir,'README.md'),'# 首页淡青玻璃效果稿\n\n沿用 Tinted Glass 方向，保留首页原有询盘、品牌、导航及版权布局。只覆盖页脚材质和配色；浅色背景采用深色标志和文字。\n\n未改动生产源文件、未部署。预览表单不发送数据。\n');
console.log('Generated homepage footer preview');
