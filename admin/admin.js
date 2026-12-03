'use strict';
(() => {
  const originConfig = window.SITE_CONFIG;
  const originLocales = window.SITE_LOCALES;
  if (!originConfig || !originLocales?.en || !originLocales?.es) {
    document.body.innerHTML = '<main><h1>配置加载失败</h1><p>请通过 HTTP 从站点根目录打开后台。</p></main>';
    return;
  }
  const copy = value => JSON.parse(JSON.stringify(value));
  const safe = value => String(value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const stringify = value => JSON.stringify(value, null, 2);
  const splitLines = value => String(value || '').split(/\r?\n/).map(row => row.trim()).filter(Boolean);
  const fieldLabels = {
    eyebrow:'眉题',title:'标题',title2:'副标题',description:'内容介绍',summary:'简短摘要',badge:'特点标签',name:'商品名称',
    imageAlt:'图片说明文字',holidayHeroImageAlt:'节日主图说明',blackFridayImageAlt:'促销图说明',petHeroImageAlt:'宠物主图说明',airHeroImageAlt:'空气净化主图说明',
    label:'标签',label2:'第二标签',label3:'第三标签',label4:'第四标签',label5:'第五标签',note:'补充说明',note2:'第二条说明',
    action:'按钮文字',action2:'第二按钮',allAction:'查看全部按钮',airAction:'空气净化按钮',link:'链接按钮',
    heroCaption:'首页图片标题',heroAriaLabel:'无障碍描述',copy:'说明内容',supportAction:'客服联系按钮',
    fact1Value:'第一项数据',fact1Label:'第一项说明',fact2Value:'第二项数据',fact2Label:'第二项说明',fact3Value:'第三项数据',fact3Label:'第三项说明',
    photoHeading:'图片区标题',photoMeta:'图片区说明',videoHeading:'视频区标题',
    sectionLabel:'区块标识',title1:'第一行标题',helpTitle:'咨询提示标题',helpDescription:'咨询提示内容',helpAction:'咨询入口文字',helpful:'提示标签',answer:'回答',hint:'建议提供的信息',listNote:'问题列表备注',
    legal:'法律说明',contact:'联系方式',link2:'链接文字',link3:'第三链接',
  };
  const groupLabels = {
    common:'通用',announcement:'顶部公告',navigation:'导航栏',hero:'首页轮播',introduction:'品牌介绍',factoryGallery:'工厂与产品画廊',
    solutions:'产品解决方案',categories:'产品分类区',faq:'采购与合作 FAQ',ecosystem:'品牌故事',newsletter:'邮件订阅',journal:'品牌文章',
    trending:'首页推荐区',footer:'页脚',brand:'品牌信息',legal:'法律与政策链接',inquiry:'产品询价表单',meta:'搜索与浏览器标题',
    ui:'按钮与交互反馈',info:'帮助和政策弹窗',support:'客户支持',about:'品牌介绍',manuals:'产品说明书',social:'社交账号',
    account:'账户说明',shipping:'运输政策',returns:'退换政策',privacy:'隐私说明',terms:'使用条款',
    English:'English',Español:'Español',
  };
  const cleanObject = value => JSON.parse(JSON.stringify(value, (key, item) => key === 'github' || key === 'token' ? undefined : item));
  const state = {config:copy(originConfig), locales:{en:copy(originLocales.en),es:copy(originLocales.es)}, language:'en', view:'dashboard', filter:'all', query:'', page:1, dirty:false, saved:null};
  const model = window.ConfigEditorModel.create({config:originConfig,locales:originLocales});
  const publisher = window.GitHubPublisher.create({fetchImpl: window.fetch.bind(window)});
  const titles = {dashboard:'总览',products:'商品与分类',home:'首页内容',content:'双语文案',media:'媒体与画廊',settings:'站点设置',publish:'导出与发布'};
  const DRAFT = 'atohome-admin-draft-v2', GITHUB = 'atohome-admin-github-v2';
  let toastTimer, pollTimer, publishing=false;
  function toast(message, error = false) { const el=$('#toast');el.textContent=message;el.className='toast is-visible'+(error?' toast-error':'');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.className='toast',3600); }
  function setPath(object,path,value) { const parts=path.split('.'),last=parts.pop();if(parts.concat(last).some(key=>['__proto__','prototype','constructor'].includes(key)))throw new Error('不支持的字段路径');let parent=object;for(const key of parts){if(!parent[key]||typeof parent[key]!=='object')parent[key]={};parent=parent[key]}parent[last]=value; }
  function fieldLabel(key) {return fieldLabels[key]||String(key).replace(/([A-Z])/g,' $1').replace(/[-_]/g,' ').replace(/^./,c=>c.toUpperCase())}
  function pathLabel(path) {const key=path.split('.').filter(part=>!/^\d+$/.test(part)).pop()||path;return fieldLabels[key]||groupLabels[key]||fieldLabel(key)}
  function pathValue(object,path) {return path.split('.').reduce((value,key)=>value?.[key],object)}
  function escapePath(path) {return path.replace(/\\/g,'\\\\').replace(/"/g,'\\"')}
  function removePath(object,path) { const parts=path.split('.'),last=parts.pop();const parent=parts.reduce((value,key)=>value?.[key],object);if(parent)delete parent[last]; }
  function imageUrl(value) { if(!window.ConfigEditorModel.address(value))return '';return /^(https?:|\/)/i.test(value)?value:'../'+value.replace(/^\.?\//,''); }
  function category(id,lang=state.language) { return state.locales[lang]?.categories?.[id]||id; }
  function product(id) { return state.config.products.find(item=>item.id===id); }
  function featured() { return (state.config.featuredProducts||[]).map(product).filter(Boolean); }
  function remember() { try { const saved=new Date().toISOString();localStorage.setItem(DRAFT,JSON.stringify({config:state.config,locales:state.locales,saved,dirty:state.dirty}));state.saved=saved;return true; } catch { toast('本地存储不可用，请立即下载备份。',true);return false; } }
  function dirty(message='尚有未发布的草稿') { state.dirty=true;const saved=remember();const el=$('#draft-state');if(el){el.classList.add('is-dirty');el.querySelector('span:last-child').textContent=message}$('#nav-draft-dot').hidden=false;$('#sidebar-save-time').textContent=saved?'已自动保存在此浏览器':'保存失败，请下载备份'; }
  function clean() { state.dirty=false;$('#draft-state').classList.remove('is-dirty');$('#draft-state').querySelector('span:last-child').textContent='已同步';$('#nav-draft-dot').hidden=true; }
  function load() { try {const raw=localStorage.getItem(DRAFT);if(!raw)return;const d=JSON.parse(raw);if(!model.canRestore(d)){toast('本机草稿结构无效，原草稿保留。请在专家工具中下载恢复后修正。',true);return}state.config=d.config;state.locales=d.locales;state.saved=d.saved;state.dirty=d.dirty!==false;if(state.dirty)toast('已恢复本机保存的未发布修改。')}catch{toast('本机草稿无法读取，未删除原始数据。',true)} }
  function tokenSettings() { try{return JSON.parse(localStorage.getItem(GITHUB)||'{}')}catch{return {}} }
  function saveToken(settings) { try{localStorage.setItem(GITHUB,JSON.stringify(settings));return true}catch{toast('浏览器无法保存 GitHub 设置。',true);return false} }
  function download(name,text,type='text/javascript') {const url=URL.createObjectURL(new Blob([text],{type:type+';charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500)}
  function source(name) {if(name==='site.config.js')return "'use strict';\n\nwindow.SITE_CONFIG = "+stringify(state.config)+";\n\nwindow.SITE_CONFIG.inquiry.endpoint = window.SITE_CONFIG.newsletter.endpoint;\n";const lang=name==='locales/en.js'?'en':'es';return lang==='en'?"'use strict';\n\nwindow.SITE_LOCALES = { en: "+stringify(state.locales.en)+" };\n":"'use strict';\n\nwindow.SITE_LOCALES.es = "+stringify(state.locales.es)+";\n"}
  function files() {return [['site.config.js',source('site.config.js')],['locales/en.js',source('locales/en.js')],['locales/es.js',source('locales/es.js')]]}
  function exportAll() {if(!validateSnapshot())return;const entries=files();entries.forEach(([name,text],i)=>setTimeout(()=>download(name.split('/').pop(),text),i*180));toast('3 份配置文件已通过校验并开始下载。')}
  function backup() {download('atohome-content-backup.json',stringify(cleanObject({config:state.config,locales:state.locales})),'application/json')}
  function modelPath(el) {
    if(el.dataset.localePath)return 'locales.'+el.dataset.sourceLang+'.'+el.dataset.localePath;
    if(el.dataset.setting)return el.dataset.setting.startsWith('locale.')?'locales.'+el.dataset.setting.slice(7):'config.'+el.dataset.setting;
    if(el.dataset.media)return 'config.media.'+el.dataset.media;
    if(el.dataset.category)return 'locales.'+el.dataset.lang+'.categories.'+el.dataset.category;
    if(el.dataset.copyField)return 'locales.'+state.language+'.productText.'+el.dataset.id+'.'+el.dataset.copyField;
    if(el.dataset.specField){const list=el.closest('[data-spec-list]');return 'locales.'+list.dataset.specLang+'.productText.'+list.dataset.specList+'.specifications.'+el.dataset.index+'.'+el.dataset.specField}
    return el.dataset.modelPath||'';
  }
  function fieldError(el,message) {
    el.setAttribute('aria-invalid',String(Boolean(message)));
    let error=el.parentElement.querySelector('.field-error');
    if(!error){error=document.createElement('small');error.className='field-error';error.id='error-'+Math.random().toString(36).slice(2);el.after(error);el.setAttribute('aria-describedby',error.id)}
    error.textContent=message;error.hidden=!message;
  }
  function showErrors(errors,root=$('#view-'+state.view)) {
    root.querySelector('.validation-summary')?.remove();
    root.querySelectorAll('input,textarea,select').forEach(el=>{const path=modelPath(el);const error=errors.find(item=>item.path===path);if(path)fieldError(el,error?.message||'')});
    if(!errors.length)return;
    const summary=document.createElement('div');summary.className='validation-summary';summary.setAttribute('role','alert');summary.innerHTML='<strong>请修正以下内容后再保存、导出或发布</strong><ul>'+errors.slice(0,12).map(error=>'<li>'+safe(error.path)+'：'+safe(error.message)+'</li>').join('')+'</ul>'+(errors.length>12?'<p>另有 '+(errors.length-12)+' 项待修正。</p>':'');root.prepend(summary);
  }
  function validateSnapshot(snapshot={config:state.config,locales:state.locales},root) {const errors=model.validate(snapshot);showErrors(errors,root);if(errors.length)toast('校验未通过：'+errors[0].message,true);return errors.length===0}
  function inlineSaved(el) {const path=modelPath(el);fieldError(el,model.fieldError(path,pathValue({config:state.config,locales:state.locales},path)));dirty()}
  function productCard(item) {const t=state.locales.en.productText?.[item.id]||{};return '<article class="product-card"><div class="product-thumb"><img loading="lazy" src="'+safe(imageUrl(state.config.media?.[item.image]))+'" alt="'+safe(t.name||item.id)+'"></div><div class="product-info"><span class="product-meta">'+safe(category(item.category,'en').toUpperCase())+'</span><h3>'+safe(t.name||item.id)+'</h3><p>'+safe(t.summary||'尚无商品摘要')+'</p><div class="product-footer"><span class="featured-label">● 首页推荐</span><button class="edit-link" data-action="product" data-id="'+safe(item.id)+'">编辑详情</button></div></div></article>'}
  function pageHead(kicker,title,description,actions='') {return '<div class="page-kicker">'+kicker+'</div><div class="page-heading"><div><h1>'+title+'</h1><p>'+description+'</p></div><div class="heading-actions">'+actions+'</div></div>'}
  function action(view,label,primary=false) {return '<button class="button '+(primary?'button-primary':'button-secondary')+'" data-action="view" data-view="'+view+'">'+label+'</button>'}

  function renderDashboard() {
    const hero=state.locales.en.copy.hero?.slides?.[0]||{};
    $('#view-dashboard').innerHTML=pageHead('ATOHOME CONTENT STUDIO','内容工作台','商品、页面、媒体和发布配置，集中管理。',action('publish','打开 GitHub 发布',true)+action('home','编辑首页'))+
    '<div class="metric-grid"><div class="metric"><span class="metric-label">商品</span><strong class="metric-value">'+state.config.products.length+'<span class="metric-note">个商品</span></strong></div><div class="metric"><span class="metric-label">分类</span><strong class="metric-value">'+state.config.categoryIds.length+'<span class="metric-note">个分类</span></strong></div><div class="metric"><span class="metric-label">首页推荐</span><strong class="metric-value">'+state.config.featuredProducts.length+'<span class="metric-note">个首页位置</span></strong></div><div class="metric"><span class="metric-label">可编辑语言</span><strong class="metric-value">02<span class="metric-note">English · Español</span></strong></div></div>'+
    '<section class="hero-card"><div class="hero-copy"><div class="page-kicker">CURRENT STOREFRONT STORY</div><h2>'+safe(hero.title||'A little more comfort.')+'</h2><p>'+safe(hero.description||'管理首页内容，准备下一次站点发布。')+'</p>'+action('home','管理首页文案')+'</div><div class="hero-image"><img src="'+safe(imageUrl(state.config.media.holidayHero))+'" alt=""><span class="hero-tag">STOREFRONT · '+safe(state.config.brand.name)+'</span></div></section>'+
    '<section class="section-block"><div class="section-header"><div><h2>首页推荐商品</h2><p>与线上商店共享真实产品图片、规格和价格。</p></div><button class="button-link" data-action="view" data-view="products">管理全部商品 →</button></div><div class="product-grid">'+featured().map(productCard).join('')+'</div></section>'+
    '<section class="split-grid section-block"><article class="panel"><div class="panel-title">双语内容</div><p class="panel-description">商品标题、首页文案、交互提示和说明弹窗可分别编辑。</p><div class="language-row"><span class="language-badge">EN</span><div><strong>English</strong><small>默认语言：'+(state.config.defaultLanguage==='en'?'是':'否')+'</small></div><span class="language-status">● 已配置</span></div><div class="language-row"><span class="language-badge">ES</span><div><strong>Español</strong><small>西班牙语站点内容</small></div><span class="language-status">● 已配置</span></div>'+action('content','编辑双语文案')+'</article><article class="panel"><div class="panel-title">三份配置文件</div><p class="panel-description">一次性提交共享配置和两种语言文案。</p><div class="file-list"><div><span>共享配置</span><code>site.config.js</code></div><div><span>英文文案</span><code>locales/en.js</code></div><div><span>西班牙文案</span><code>locales/es.js</code></div></div>'+action('publish','前往 GitHub 发布',true)+'</article></section>'+
    '<div class="save-banner"><div class="save-banner-copy"><span class="status-dot"></span><div><strong>修改自动保存到当前浏览器。</strong><p>配置导出后可提交 GitHub 并触发 GitHub Pages 自动部署。</p></div></div><button class="button button-secondary button-small" data-action="backup">下载 JSON 备份</button></div>';
  }
  function productRow(item) {const en=state.locales.en.productText?.[item.id]||{},es=state.locales.es.productText?.[item.id]||{},featuredId=state.config.featuredProducts.includes(item.id);return '<tr><td><div class="table-product"><img class="table-thumb" loading="lazy" src="'+safe(imageUrl(state.config.media[item.image]))+'" alt=""><span><strong>'+safe(en.name||item.id)+'</strong><small>'+safe(item.id)+'</small></span></div></td><td>'+safe(category(item.category))+'</td><td><span class="status-pill '+(featuredId?'':'neutral')+'">'+(featuredId?'<i class="status-dot"></i>推荐':'—')+'</span></td><td><span class="status-pill"><i class="status-dot"></i>'+(en.name&&es.name?'EN · ES':'待补充')+'</span></td><td>'+(item.price==null?'未设置':safe(item.price))+'</td><td><button class="table-action" data-action="product" data-id="'+safe(item.id)+'">编辑</button></td></tr>'}
  function localeEditor(path,value) {
    if(typeof value==='string'){
      const multi=value.length>100||/(description|copy|consent|privacy|terms|success|failure|empty)/i.test(path);
      const source=pathValue(originLocales[state.language],path)??value;
      const supported=[...new Set([...window.ConfigEditorModel.allowedPlaceholders('locales.'+state.language+'.'+path), ...window.ConfigEditorModel.tokenNames(source)])];
      const hasTokens=window.ConfigEditorModel.tokenNames(source).length>0;
      const showSupported=supported.length>0 && (hasTokens || /ImageAlt$|\.title$|showPhoto$|photoCount$|playVideo$/.test(path));
      const hint=showSupported?'<small class="field-help">可用占位符：'+safe(supported.map(token=>'{'+token+'}').join('、'))+(hasTokens?'；原有占位符必须保留':'')+'</small>':'';
      return '<div class="field locale-field '+(multi?'full':'')+'"><label for="locale-'+safe(escapePath(path))+'">'+safe(pathLabel(path))+' '+hint+'</label>'+(multi?'<textarea id="locale-'+safe(escapePath(path))+'" data-locale-path="'+safe(path)+'" data-source-lang="'+state.language+'">'+safe(value)+'</textarea>':'<input id="locale-'+safe(escapePath(path))+'" data-locale-path="'+safe(path)+'" data-source-lang="'+state.language+'" value="'+safe(value)+'">')+'</div>';
    }
    if(Array.isArray(value))return '<div class="locale-array">'+value.map((item,index)=>'<details class="locale-array-row"><summary>'+safe(pathLabel(path)+' · '+(index+1))+'</summary><div class="form-grid">'+localeEditor(path+'.'+index,item)+'</div></details>').join('')+'</div>';
    if(value&&typeof value==='object')return '<div class="form-grid locale-object">'+Object.entries(value).map(([key,item])=>typeof item==='object'&&item!==null?'<details class="copy-item locale-group"><summary>'+safe(groupLabels[key]||fieldLabel(key))+'</summary><div class="copy-item-body">'+localeEditor(path+'.'+key,item)+'</div></details>':localeEditor(path+'.'+key,item)).join('')+'</div>';
    return '';
  }
  function specificationEditor(id,lang,specifications=[]) {
    return '<div class="spec-editor" data-spec-list="'+safe(id)+'" data-spec-lang="'+lang+'">'+specifications.map((item,index)=>'<div class="spec-row"><div class="field"><label>规格名称</label><input data-spec-field="label" data-index="'+index+'" value="'+safe(item.label||'')+'" placeholder="例如：CADR"></div><div class="field"><label>规格内容</label><input data-spec-field="value" data-index="'+index+'" value="'+safe(item.value||'')+'" placeholder="例如：300 m³/h"></div><button class="remove-row" data-action="remove-spec" data-id="'+safe(id)+'" data-lang="'+lang+'" data-index="'+index+'" aria-label="删除这条规格">×</button></div>').join('')+'</div><button class="inline-add" data-action="add-spec" data-id="'+safe(id)+'" data-lang="'+lang+'">＋ 添加一项产品规格</button>';
  }
  function modalSpecifications(lang,specifications=[]) {
    return '<div class="modal-spec-editor" data-modal-specs="'+lang+'">'+specifications.map((item,index)=>'<div class="spec-row"><div class="field"><label>规格名称</label><input data-modal-spec-field="label" data-index="'+index+'" value="'+safe(item.label||'')+'" placeholder="例如：CADR"></div><div class="field"><label>规格内容</label><input data-modal-spec-field="value" data-index="'+index+'" value="'+safe(item.value||'')+'" placeholder="例如：300 m³/h"></div><button class="remove-row" data-action="modal-remove-spec" data-lang="'+lang+'" data-index="'+index+'" aria-label="删除这条规格">×</button></div>').join('')+'</div><button class="inline-add" data-action="modal-add-spec" data-lang="'+lang+'">＋ 添加一项产品规格</button>';
  }
  function localeGroups() {
    return [
      {title:'页面与导航',keys:['meta','copy.common','copy.announcement','copy.navigation','copy.hero','copy.introduction','copy.solutions','copy.categories','copy.faq','copy.ecosystem','copy.trending']},
      {title:'工厂画廊与品牌文章',keys:['copy.factoryGallery','copy.journal']},
      {title:'邮件订阅与询价',keys:['copy.newsletter','copy.inquiry']},
      {title:'页脚与法律信息',keys:['copy.footer','info.terms','info.privacy']},
      {title:'客户支持与政策说明',keys:Object.keys(state.locales.en.info).filter(key=>!['terms','privacy'].includes(key)).map(key=>'info.'+key)},
      {title:'按钮、状态与图片说明',keys:['ui']},
    ];
  }
  function renderProducts() {
    const list=state.config.products.filter(item=>{const t=state.locales.en.productText?.[item.id]||{};return (state.filter==='all'||item.category===state.filter)&&(!state.query||(item.id+' '+t.name+' '+t.summary).toLowerCase().includes(state.query.toLowerCase()))});
    const pages=Math.max(1,Math.ceil(list.length/8));state.page=Math.min(state.page,pages);
    const shown=list.slice((state.page-1)*8,state.page*8);
    const tabs=[['all','全部'],...state.config.categoryIds.map(id=>[id,category(id)])];
    $('#view-products').innerHTML=pageHead('PRODUCT CATALOGUE','商品与分类','统一维护稳定 ID、商品详情、价格、首页推荐和英西双语内容。','<button class="button button-secondary" data-action="add-category">新增分类</button><button class="button button-primary" data-action="product">＋ 新增商品</button>')+
    '<div class="metric-grid"><div class="metric"><span class="metric-label">全部商品</span><strong class="metric-value">'+state.config.products.length+'</strong></div><div class="metric"><span class="metric-label">首页推荐</span><strong class="metric-value">'+state.config.featuredProducts.length+'</strong></div><div class="metric"><span class="metric-label">商品分类</span><strong class="metric-value">'+state.config.categoryIds.length+'</strong></div><div class="metric"><span class="metric-label">符合筛选</span><strong class="metric-value" id="filtered-count">'+list.length+'</strong></div></div>'+
    '<section class="toolbar"><input class="search-field" id="product-search" placeholder="搜索商品型号、名称" value="'+safe(state.query)+'" aria-label="搜索商品"><span class="toolbar-spacer"></span><div class="filter-tabs" aria-label="商品分类">'+tabs.map(([id,label])=>'<button class="filter-tab '+(state.filter===id?'is-active':'')+'" data-action="filter" data-id="'+safe(id)+'">'+safe(label)+'</button>').join('')+'</div></section><div class="data-table-wrap"><table class="data-table"><thead><tr><th>商品</th><th>分类</th><th>首页</th><th>语言</th><th>售价</th><th>操作</th></tr></thead><tbody>'+(shown.length?shown.map(productRow).join(''):'<tr><td colspan="6"><div class="empty">没有找到符合条件的商品。</div></td></tr>')+'</tbody></table></div>'+
    '<div class="table-foot"><span>显示 '+(list.length?(state.page-1)*8+1:0)+'–'+Math.min(state.page*8,list.length)+' 项，共 '+list.length+' 项</span><div class="pager">'+Array.from({length:pages},(_,i)=>'<button class="'+(state.page===i+1?'is-active':'')+'" data-action="page" data-id="'+(i+1)+'">'+(i+1)+'</button>').join('')+'</div></div>'+
    '<section class="section-block"><div class="section-header"><div><h2>分类显示名称</h2><p>分类 ID 保持稳定；英西双语名称分别维护。</p></div></div><div class="category-list">'+state.config.categoryIds.map(id=>'<div class="category-row"><code class="category-key">'+safe(id)+'</code>'+['en','es'].map(lang=>'<input data-category="'+safe(id)+'" data-lang="'+lang+'" aria-label="'+lang+' '+safe(id)+'" placeholder="'+(lang==='en'?'English':'Español')+'" value="'+safe(state.locales[lang].categories[id]||'')+'">').join('')+'<button class="icon-button" data-action="delete-category" data-id="'+safe(id)+'" aria-label="删除分类">×</button></div>').join('')+'</div></section>';
  }
  function renderHome() {
    const slides=state.locales[state.language].copy.hero.slides;
    $('#view-home').innerHTML=pageHead('STOREFRONT CONTENT','首页内容','编辑展示顺序、四张首页主视觉和导航入口。','<button class="button button-secondary" data-action="view" data-view="media">编辑首页图片</button><button class="button button-primary" data-action="view" data-view="publish">提交 GitHub</button>')+
    '<section class="form-section"><div class="form-section-header"><div><h2>首页推荐商品</h2><p>上下移动即可调整真实首页的展示顺序。</p></div><span class="status-pill"><i class="status-dot"></i>'+featured().length+' 个位置</span></div><div class="featured-order">'+state.config.featuredProducts.map((id,i)=>{const p=product(id);return p?'<article class="featured-item"><img src="'+safe(imageUrl(state.config.media[p.image]))+'" alt=""><div class="featured-item-body"><strong>'+safe(state.locales.en.productText[id]?.name||id)+'</strong><small>位置 '+(i+1)+' · '+safe(category(p.category,'en'))+'</small><div class="featured-item-actions">'+(i?'<button data-action="move-featured" data-id="'+i+'" data-direction="-1">← 上移</button>':'<span></span>')+(i<state.config.featuredProducts.length-1?'<button data-action="move-featured" data-id="'+i+'" data-direction="1">下移 →</button>':'')+'</div></div></article>':'<div class="empty">缺少 '+safe(id)+'</div>'}).join('')+'</div><button class="button button-secondary button-small" style="margin-top:11px" data-action="choose-featured">更换首页推荐商品</button></section>'+
    '<section class="form-section"><div class="form-section-header"><div><h2>主视觉轮播 · '+(state.language==='en'?'English':'Español')+'</h2><p>主页目前固定使用 4 张结构；可改对应文案与替代文字。</p></div><button class="button button-secondary button-small" data-action="toggle-lang">切换 '+(state.language==='en'?'Español':'English')+'</button></div><div class="hero-slide-list">'+slides.map((slide,i)=>'<div class="slide-row"><span class="slide-number">'+String(i+1).padStart(2,'0')+'</span><div><strong>'+safe(slide.title)+' · '+safe(slide.title2)+'</strong><small>'+safe(slide.eyebrow)+'</small></div><button class="icon-button" data-action="slide" data-id="'+i+'" aria-label="编辑主视觉">✎</button></div>').join('')+'</div></section>'+
    '<div class="split-grid section-block"><article class="panel"><div class="panel-title">站点导航</div><p class="panel-description">主页导航、说明、表单按钮和页脚内容。</p><button class="button button-secondary button-small" style="margin-top:11px" data-action="view" data-view="content">打开双语文案 →</button></article><article class="panel"><div class="panel-title">首页图片资源</div><p class="panel-description">'+safe(state.config.media.holidayHero)+' · '+safe(state.config.media.atohomeLogo)+'</p><button class="button button-secondary button-small" style="margin-top:11px" data-action="view" data-view="media">打开媒体管理 →</button></article></div>';
  }
  function renderContent() {
    const locale=state.locales[state.language],lang=state.language;
    const productCopy=state.config.products.map(item=>{
      const text=locale.productText[item.id]||{};
      return '<details class="copy-item"><summary>'+safe(text.name||item.id)+'<small style="display:block;color:var(--muted);font-size:var(--text-small)">'+safe(category(item.category,'en'))+' · '+safe(item.id)+'</small></summary><div class="copy-item-body"><div class="form-grid"><div class="field"><label>商品名称</label><input data-copy-field="name" data-id="'+safe(item.id)+'" value="'+safe(text.name||'')+'"></div><div class="field"><label>特点标签</label><input data-copy-field="badge" data-id="'+safe(item.id)+'" value="'+safe(text.badge||'')+'"></div><div class="field full"><label>商品摘要</label><input data-copy-field="summary" data-id="'+safe(item.id)+'" value="'+safe(text.summary||'')+'"></div><div class="field full"><label>商品介绍</label><textarea data-copy-field="description" data-id="'+safe(item.id)+'">'+safe(text.description||'')+'</textarea></div><div class="field full"><label>产品特点 <span class="field-help">每行一条</span></label><textarea data-copy-field="features" data-id="'+safe(item.id)+'" placeholder="每行填写一条产品特点">'+safe((text.features||[]).join('\n'))+'</textarea><small class="field-help">一行对应一个要点，会显示在产品详情里。</small></div><div class="field full"><label>产品规格</label><small class="field-help">例如风量、适用面积、尺寸和功率。空白规格不会显示。</small>'+specificationEditor(item.id,lang,text.specifications||[])+'</div></div></div></details>';
    }).join('');
    const groups=localeGroups().map(group=>'<details class="copy-item content-group"><summary>'+safe(group.title)+'<small style="display:block;color:var(--muted);font-size:var(--text-small);font-weight:400;margin-top:3px">'+group.keys.length+' 个内容区块 · 点击展开编辑</small></summary><div class="copy-item-body"><div class="content-group-list">'+group.keys.map(path=>{
      const value=pathValue(locale,path);
      if(value===undefined)return '';
      const label=groupLabels[path.split('.').pop()]||fieldLabel(path.split('.').pop());
      return '<details class="locale-panel"><summary>'+safe(label)+'</summary><div class="locale-panel-body">'+localeEditor(path,value)+'</div></details>';
    }).join('')+'</div></div></details>').join('');
    $('#view-content').innerHTML=pageHead('LANGUAGE WORKSPACE','双语文案','按内容分区编辑文字。系统自动保存，并检查两种语言与商品字段是否匹配。','<button class="button button-secondary" data-action="set-lang" data-id="'+(lang==='en'?'es':'en')+'">切换 '+(lang==='en'?'Español':'English')+'</button><button class="button button-primary" data-action="view" data-view="publish">发布双语文案</button>')+
    '<section class="form-section content-intro"><div><h2 style="font-size:var(--text-section)">正在编辑 '+(lang==='en'?'English · 英语':'Español · 西班牙语')+'</h2><p class="panel-description">商品详情和页面文案均可直接使用表单修改，不需要编写 JSON。</p></div><div class="content-tabs"><button class="locale-tab '+(lang==='en'?'is-active':'')+'" data-action="set-lang" data-id="en">EN · English</button><button class="locale-tab '+(lang==='es'?'is-active':'')+'" data-action="set-lang" data-id="es">ES · Español</button></div></section>'+
    '<section class="form-section"><div class="form-section-header"><div><h2>产品分类名称</h2><p>每个分类分别设置英语和西班牙语显示名称；稳定 key 不需要修改。</p></div></div><div class="category-list">'+['all',...state.config.categoryIds,'favorites'].map(id=>'<div class="category-row"><span class="category-key">'+(lang==='en'?'English':'Español')+'</span><input data-category="'+safe(id)+'" data-lang="'+lang+'" value="'+safe(locale.categories[id]||'')+'" aria-label="'+safe((lang==='en'?'English ':'Español ')+category(id,'en'))+'"></div>').join('')+'</div></section>'+
    '<section class="form-section"><div class="form-section-header"><div><h2>产品目录文字</h2><p>逐款维护商品名称、介绍、产品特点和规格。</p></div><span class="status-pill">'+state.config.products.length+' 款商品</span></div><div class="copy-accordion">'+productCopy+'</div></section>'+
    '<section class="form-section"><div class="form-section-header"><div><h2>商店页面文字</h2><p>首页、导航、工厂介绍、表单和政策说明按页面分组。</p></div></div><div class="copy-accordion">'+groups+'</div></section>';
  }

  function renderMedia() {
    const entries=Object.entries(state.config.media);
    const photos=state.config.factoryGallery?.photos||[];
    const videos=state.config.factoryGallery?.videos||[];
    $('#view-media').innerHTML=pageHead('IMAGE AND VIDEO LIBRARY','媒体与画廊','维护图片、视频地址以及首页工厂画廊。','<button class="button button-secondary" data-action="add-media">＋ 媒体引用</button><button class="button button-primary" data-action="view" data-view="publish">打开发布</button>')+
    '<section class="form-section"><div class="form-section-header"><div><h2>媒体库 · '+entries.length+' 个项目</h2><p>更换地址只会修改配置引用，新增文件仍需加入 Git 仓库。</p></div></div><div class="media-grid">'+entries.map(([key,value])=>'<div class="media-item"><div class="media-preview">'+( /\.(mp4|webm|mov)/i.test(value)?'<span>▶ 视频</span>':'<img loading="lazy" src="'+safe(imageUrl(value))+'" alt="">')+'</div><div><div class="media-key">'+safe(key)+'</div><input class="media-url" data-media="'+safe(key)+'" aria-label="'+safe(key)+' 文件地址" value="'+safe(value)+'"></div></div>').join('')+'</div></section>'+
    '<section class="form-section"><div class="form-section-header"><div><h2>工厂画廊</h2><p>'+photos.length+' 张图片 · '+videos.length+' 段视频；替代文字编辑于双语文案页。</p></div><div class="heading-actions"><button class="button button-secondary button-small" data-action="gallery" data-kind="videos" '+(videos.length>=5?'disabled':'')+'>＋ 视频</button></div></div><div class="gallery-list">'+photos.map((item,i)=>galleryRow(item,i,'photos')).join('')+videos.map((item,i)=>galleryRow(item,i,'videos')).join('')+'</div></section>';
  }
  function galleryRow(item,index,kind) {const key=item.image||item.video||'',poster=item.poster||item.image||'',path=state.config.media[poster]||poster;return '<div class="gallery-row"><img class="gallery-thumb" src="'+safe(imageUrl(path))+'" alt=""><div><code>factoryGallery.'+kind+'.'+index+'</code><small>'+safe(key)+'</small></div><button class="icon-button" data-action="edit-gallery" data-kind="'+kind+'" data-id="'+index+'" aria-label="编辑项目">✎</button></div>'}

  function renderSettings() {
    const config=state.config,gh=tokenSettings(),hasToken=Boolean(gh.owner&&gh.repo&&gh.branch&&gh.token);
    $('#view-settings').innerHTML=pageHead('SITE CONFIGURATION','站点设置','品牌、语言、货币、表单连接和 GitHub 自动部署。',action('publish','发布设置',true))+
    '<div class="settings-grid"><section class="form-section"><div class="form-section-header"><div><h2>站点和货币</h2><p>设置 storefront 的品牌标识、默认语言和金额格式。</p></div></div><div class="form-grid"><div class="field"><label>品牌名称</label><input data-setting="brand.name" value="'+safe(config.brand.name)+'"></div><div class="field"><label>默认语言</label><select data-setting="defaultLanguage"><option value="en" '+(config.defaultLanguage==='en'?'selected':'')+'>English</option><option value="es" '+(config.defaultLanguage==='es'?'selected':'')+'>Español</option></select></div><div class="field"><label>币种</label><input data-setting="format.currency" value="'+safe(config.format.currency)+'"></div><div class="field"><label>Newsletter 联系邮箱</label><input data-setting="newsletter.contactEmail" value="'+safe(config.newsletter.contactEmail)+'"></div><div class="field"><label>English 地区格式</label><input data-setting="locale.en.format.locale" value="'+safe(state.locales.en.format.locale)+'"></div><div class="field"><label>Español 地区格式</label><input data-setting="locale.es.format.locale" value="'+safe(state.locales.es.format.locale)+'"></div></div></section>'+
    '<section class="form-section"><div class="form-section-header"><div><h2>订阅和询盘服务</h2><p>页面表单与现有 Google Apps Script 连接。</p></div></div><div class="form-grid"><div class="field full"><label>Newsletter endpoint</label><input data-setting="newsletter.endpoint" value="'+safe(config.newsletter.endpoint)+'"></div><div class="field"><label>Newsletter timeout (ms)</label><input type="number" data-setting="newsletter.timeoutMs" value="'+safe(config.newsletter.timeoutMs)+'"></div><div class="field"><label>Inquiry timeout (ms)</label><input type="number" data-setting="inquiry.timeoutMs" value="'+safe(config.inquiry.timeoutMs)+'"></div><div class="field full"><label>Inquiry endpoint <span class="field-help">当前部署共享 Newsletter endpoint。</span></label><input value="'+safe(config.newsletter.endpoint)+'" readonly disabled></div></div></section></div>'+
    '<section class="form-section"><div class="form-section-header"><div><h2>GitHub Pages 发布连接</h2><p>GitHub Token 只存于这台设备的浏览器本地，不进入下载文件或 storefront 配置。</p></div><span class="status-pill '+(hasToken?'':'neutral')+'">'+(hasToken?'<i class="status-dot"></i>已连接':'未连接')+'</span></div><div class="form-grid"><div class="field"><label>GitHub owner</label><input data-gh="owner" value="'+safe(gh.owner||'')+'" placeholder="github username or organization"></div><div class="field"><label>仓库名称</label><input data-gh="repo" value="'+safe(gh.repo||'')+'" placeholder="atohome"></div><div class="field"><label>部署分支</label><input data-gh="branch" value="'+safe(gh.branch||'main')+'"></div><div class="field"><label>Fine-grained personal access token</label><input type="password" autocomplete="off" data-gh="token" value="'+safe(gh.token||'')+'" placeholder="Contents write · Actions read"></div></div><div class="heading-actions" style="margin-top:11px;justify-content:flex-start"><button class="button button-secondary button-small" data-action="test-gh">测试仓库连接</button><button class="button button-primary button-small" data-action="save-gh">保存本机连接</button></div><div class="warning"><span>!</span><div><strong>授权建议：</strong>创建 Fine-grained token，只选目标仓库，授予 Contents Read and write；若要读取页面部署状态，再授予 Actions Read-only。GitHub Actions 部署保持现有 GitHub 官方 Pages 工作流。</div></div></section>';
  }

  function renderPublish() {
    const gh=tokenSettings(),ready=Boolean(gh.owner&&gh.repo&&gh.branch&&gh.token);
    $('#view-publish').innerHTML=pageHead('GITHUB ACTIONS · AUTOMATIC PUBLISHING','GitHub 自动部署','把修改提交到 Git 仓库，直接触发仓库现有的 GitHub Pages 自动部署。',ready?'<button class="button button-secondary" data-action="export">下载三个配置文件</button><button class="button button-primary" data-action="commit">提交 GitHub 并部署</button>':'<button class="button button-primary" data-action="view" data-view="settings">先连接 GitHub</button>')+
    '<div class="publish-grid"><article class="export-card"><h2>三个可审查的配置文件</h2><p>也可以先下载文件，手动 review，再用本地 Git 部署。</p><div class="file-list"><div><span>商品、图像、服务</span><code>site.config.js</code></div><div><span>英文文案</span><code>locales/en.js</code></div><div><span>西班牙文案</span><code>locales/es.js</code></div></div><button class="button button-secondary button-small" data-action="export">下载三份配置文件</button></article><article class="export-card"><h2>本机草稿备份</h2><p>本地浏览器保存编辑草稿；JSON 备份可用于跨设备迁移。</p><div class="file-list"><div><span>草稿状态</span><code>'+(state.dirty?'待提交':'与初始配置相同')+'</code></div><div><span>最近保存</span><code>'+safe(state.saved?new Date(state.saved).toLocaleTimeString():'—')+'</code></div><div><span>下载内容</span><code>不含 GitHub Token</code></div></div><button class="button button-secondary button-small" data-action="backup">下载 JSON 备份</button></article><article class="export-card"><h2>GitHub Pages</h2><p>'+(ready?'已配置目标，API 提交会创建一个原子 commit，避免并发触发三次部署。':'尚未连接目标仓库。')+'</p><div class="file-list"><div><span>目标</span><code>'+safe(ready?gh.owner+'/'+gh.repo:'未连接')+'</code></div><div><span>Branch</span><code>'+safe(ready?gh.branch:'—')+'</code></div><div><span>自动部署工作流</span><code>.github/workflows/pages.yml</code></div></div><button class="button button-secondary button-small" data-action="view" data-view="settings">'+(ready?'检查连接设置':'添加 GitHub token')+'</button></article></div>'+
    '<section class="form-section"><div class="form-section-header"><div><h2>提交配置</h2><p>每次提交使用单个 Git commit 原子更新三个 storefront 配置文件。</p></div></div><div class="form-grid"><div class="field full"><label>Git commit message</label><input id="commit-message" value="content: update storefront configuration"></div></div><div class="warning"><span>!</span><div><strong>部署边界：</strong>提交仅覆盖 site.config.js 与 locales/ 下两份语言文件，不覆盖 admin、工作流或 GitHub Pages 站点地址。Token 不会写入 commit。</div></div><div class="heading-actions" style="justify-content:flex-start;margin-top:12px"><button class="button button-secondary" data-action="export">先下载文件</button><button class="button button-primary" data-action="commit" '+(ready?'':'disabled')+'>提交到 GitHub 并等待 Actions</button><button class="button button-secondary" data-action="reset">恢复初始配置</button></div></section>'+
    '<section class="form-section"><div class="form-section-header"><div><h2>发布流程</h2><p>静态前端不需要数据库、环境变量或部署服务器。</p></div></div><div class="publish-steps"><article class="publish-step"><b>01</b><strong>编辑并自动保存</strong><p>所有可配置文案和数据保存在本地浏览器草稿。</p></article><article class="publish-step"><b>02</b><strong>建立单个 Git commit</strong><p>Git Data API 更新三个配置文件并写入目标分支。</p></article><article class="publish-step"><b>03</b><strong>GitHub Actions 部署</strong><p>现有 Pages workflow 发布完成后会显示真实运行状态。</p></article></div><div id="deployment-status" class="empty" style="margin-top:10px">尚未执行本轮部署。</div></section>'+expertTools();
  }

  function render(name=state.view) {
    state.view=name;$$('.view').forEach(el=>el.classList.remove('is-visible'));$('#view-'+name)?.classList.add('is-visible');$$('.nav-item').forEach(el=>el.classList.toggle('is-active',el.dataset.view===name));$('#breadcrumb-current').textContent=titles[name]||name;
    ({dashboard:renderDashboard,products:renderProducts,home:renderHome,content:renderContent,media:renderMedia,settings:renderSettings,publish:renderPublish}[name]||renderDashboard)();
    $('#nav-product-count').textContent=state.config.products.length;
    showErrors(model.validate({config:state.config,locales:state.locales}));
  }

  function modal(html) {
    $('#modal-root').innerHTML='<div class="modal-backdrop" data-modal-backdrop>'+html+'</div>';
  }
  function closeModal() { $('#modal-root').innerHTML=''; }
  function productModal(id='') {
    const item=id?copy(product(id)):{id:'new-product',category:state.config.categoryIds[0],image:Object.keys(state.config.media).find(key=>/\.webp$|\.png$|\.jpg$|\.svg$/i.test(state.config.media[key]))||'',price:null,regular:null,rating:null,reviews:null};
    const isNew=!id;
    const mediaOptions=Object.entries(state.config.media).filter(([,value])=>!/\.(mp4|webm|mov)/i.test(value)).map(([key])=>'<option value="'+safe(key)+'" '+(item.image===key?'selected':'')+'>'+safe(key)+'</option>').join('');
    const categoryOptions=state.config.categoryIds.map(key=>'<option value="'+safe(key)+'" '+(item.category===key?'selected':'')+'>'+safe(category(key))+'</option>').join('');
    const localeFields=lang=>{const t=state.locales[lang].productText?.[id]||{name:'',badge:'',summary:'',description:'',features:[],specifications:[]};return '<div class="modal-section"><h3>'+lang.toUpperCase()+' · '+(lang==='en'?'English':'Español')+'</h3><div class="form-grid"><div class="field"><label>商品名</label><input data-modal-locale="'+lang+'" data-field="name" value="'+safe(t.name)+'"></div><div class="field"><label>徽章</label><input data-modal-locale="'+lang+'" data-field="badge" value="'+safe(t.badge)+'"></div><div class="field full"><label>摘要</label><input data-modal-locale="'+lang+'" data-field="summary" value="'+safe(t.summary)+'"></div><div class="field full"><label>详细描述</label><textarea data-modal-locale="'+lang+'" data-field="description">'+safe(t.description)+'</textarea></div><div class="field full"><label>功能列表 · 每行一条</label><textarea data-modal-locale="'+lang+'" data-field="features">'+safe((t.features||[]).join('\n'))+'</textarea></div><div class="field full"><label>产品规格</label>'+modalSpecifications(lang,t.specifications||[])+'</div></div></div>'};
    modal('<section class="modal" role="dialog" aria-modal="true" aria-labelledby="product-modal-title"><header class="modal-header"><div><h2 id="product-modal-title">'+(isNew?'新增商品':'编辑商品 · '+safe(id))+'</h2><p>共享字段写入 site.config.js；文案分别写入 EN / ES。</p></div><button class="modal-close" data-action="close-modal" aria-label="关闭">×</button></header><div class="modal-body"><div class="form-grid"><div class="field"><label>稳定 ID</label><input data-modal-shared="id" value="'+safe(item.id)+'" '+(isNew?'':'readonly')+'></div><div class="field"><label>分类</label><select data-modal-shared="category">'+categoryOptions+'</select></div><div class="field"><label>图片 key</label><select data-modal-shared="image">'+mediaOptions+'</select></div><div class="field"><label>售价</label><input type="number" step="0.01" data-modal-shared="price" value="'+safe(item.price??'')+'"></div><div class="field"><label>原价</label><input type="number" step="0.01" data-modal-shared="regular" value="'+safe(item.regular??'')+'"></div><div class="field"><label>评分</label><input type="number" step="0.1" data-modal-shared="rating" value="'+safe(item.rating??'')+'"></div><div class="field"><label>评价数</label><input type="number" data-modal-shared="reviews" value="'+safe(item.reviews??'')+'"></div></div>'+localeFields('en')+localeFields('es')+'</div><footer class="modal-footer"><button class="button button-danger button-small" data-action="delete-product" data-id="'+safe(id)+'" '+(isNew?'hidden':'')+'>删除商品</button><span style="flex:1"></span><button class="button button-secondary button-small" data-action="close-modal">取消</button><button class="button button-primary button-small" data-action="save-product" data-id="'+safe(id)+'">保存商品</button></footer></section>');
  }
  function saveProduct(button) {
    const modalEl=$('.modal'),id=button.dataset.id,shared=id?copy(product(id)):{},candidate=copy({config:state.config,locales:state.locales});
    modalEl.querySelectorAll('[data-modal-shared]').forEach(input=>{const key=input.dataset.modalShared;shared[key]=['price','regular','rating','reviews'].includes(key)?(input.value===''?null:Number(input.value)):input.value.trim()});
    if(!window.ConfigEditorModel.stableId(shared.id)){const input=modalEl.querySelector('[data-modal-shared="id"]');fieldError(input,'ID 只能使用小写字母、数字和短横线。');return}
    if(id)Object.assign(candidate.config.products.find(item=>item.id===id),shared);else candidate.config.products.push(shared);
    const index=candidate.config.products.length-1;
    modalEl.querySelectorAll('[data-modal-shared]').forEach(input=>input.dataset.modelPath='config.products.'+(id?candidate.config.products.findIndex(item=>item.id===id):index)+'.'+input.dataset.modalShared);
    ['en','es'].forEach(lang=>{const target=candidate.locales[lang].productText[shared.id]??={};modalEl.querySelectorAll('[data-modal-locale="'+lang+'"]').forEach(input=>{const key=input.dataset.field;target[key]=key==='features'?splitLines(input.value):input.value.trim();input.dataset.modelPath='locales.'+lang+'.productText.'+shared.id+'.'+key});target.specifications=readModalSpecs(lang);modalEl.querySelectorAll('[data-modal-specs="'+lang+'"] [data-modal-spec-field]').forEach(input=>input.dataset.modelPath='locales.'+lang+'.productText.'+shared.id+'.specifications.'+input.dataset.index+'.'+input.dataset.modalSpecField)});
    if(!validateSnapshot(candidate,modalEl.querySelector('.modal-body')))return;
    state.config=candidate.config;state.locales=candidate.locales;
    dirty();closeModal();render('products');toast('商品已保存到本地草稿。');
  }
  function readModalSpecs(lang) {return [...$('.modal [data-modal-specs="'+lang+'"]') .querySelectorAll('.spec-row')].map(row=>({label:row.querySelector('[data-modal-spec-field="label"]').value.trim(),value:row.querySelector('[data-modal-spec-field="value"]').value.trim()}))}
  function changeSpecs(el,inModal=false) {
    const lang=el.dataset.lang;
    if(inModal){const list=$('.modal [data-modal-specs="'+lang+'"]');const specs=readModalSpecs(lang);if(el.dataset.action==='modal-add-spec')specs.push({label:'',value:''});else specs.splice(Number(el.dataset.index),1);list.parentElement.innerHTML='<label>产品规格</label>'+modalSpecifications(lang,specs);return}
    const specs=state.locales[lang].productText[el.dataset.id].specifications;
    if(el.dataset.action==='add-spec')specs.push({label:'',value:''});else specs.splice(Number(el.dataset.index),1);
    const list=$$('[data-spec-list]').find(list=>list.dataset.specList===el.dataset.id&&list.dataset.specLang===lang);
    list.parentElement.innerHTML='<label>产品规格</label>'+specificationEditor(el.dataset.id,lang,specs);dirty();
  }
  function deleteProduct(id) {
    if(!id||!product(id)||!confirm('删除 '+id+'？这会同步移除两种语言文案。'))return;
    state.config.products=state.config.products.filter(item=>item.id!==id);state.config.featuredProducts=state.config.featuredProducts.filter(item=>item!==id);delete state.locales.en.productText[id];delete state.locales.es.productText[id];dirty();closeModal();render('products');toast('商品已从草稿移除。');
  }
  function slideModal(index) {
    const fields=['eyebrow','title','title2','description','allAction','airAction','link','holidayHeroImageAlt','blackFridayImageAlt','petHeroImageAlt','airHeroImageAlt'];
    const content=lang=>{const slide=state.locales[lang].copy.hero.slides[index]||{};return '<div class="modal-section"><h3>'+lang.toUpperCase()+' · '+(lang==='en'?'English':'Español')+'</h3><div class="form-grid">'+fields.filter(key=>Object.hasOwn(slide,key)).map(key=>'<div class="field '+(['description','holidayHeroImageAlt','blackFridayImageAlt','petHeroImageAlt','airHeroImageAlt'].includes(key)?'full':'')+'"><label>'+safe(fieldLabel(key))+'</label><input data-slide-lang="'+lang+'" data-slide-field="'+key+'" value="'+safe(slide[key]||'')+'"></div>').join('')+'</div></div>'};
    modal('<section class="modal" role="dialog" aria-modal="true"><header class="modal-header"><div><h2>编辑主视觉 · '+String(index+1).padStart(2,'0')+'</h2><p>图片引用在媒体页维护，双语文本在这里保存。</p></div><button class="modal-close" data-action="close-modal">×</button></header><div class="modal-body">'+content('en')+content('es')+'</div><footer class="modal-footer"><button class="button button-secondary button-small" data-action="close-modal">取消</button><button class="button button-primary button-small" data-action="save-slide" data-id="'+index+'">保存轮播</button></footer></section>');
  }
  function saveSlide(index) {
    const candidate=copy({config:state.config,locales:state.locales});
    ['en','es'].forEach(lang=>{const slide=candidate.locales[lang].copy.hero.slides[index];$('.modal').querySelectorAll('[data-slide-lang="'+lang+'"]').forEach(input=>{const key=input.dataset.slideField;if(key in slide)slide[key]=input.value.trim();input.dataset.modelPath='locales.'+lang+'.copy.hero.slides.'+index+'.'+key})});
    if(!validateSnapshot(candidate,$('.modal-body')))return;
    state.locales=candidate.locales;dirty();closeModal();render('home');toast('主视觉文案已保存。');
  }
  function mediaModal(key='') {
    modal('<section class="modal" role="dialog" aria-modal="true"><header class="modal-header"><div><h2>'+(key?'编辑':'新增')+'媒体引用</h2><p>这里只保存路径；二进制文件仍需由 Git 一起提交。</p></div><button class="modal-close" data-action="close-modal">×</button></header><div class="modal-body"><div class="form-grid"><div class="field"><label>媒体 key</label><input data-media-modal="key" value="'+safe(key)+'" '+(key?'readonly':'')+'></div><div class="field"><label>地址</label><input data-media-modal="value" value="'+safe(state.config.media[key]||'')+'" placeholder="assets/example.webp 或 https://..."></div></div></div><footer class="modal-footer"><button class="button button-secondary button-small" data-action="close-modal">取消</button><button class="button button-primary button-small" data-action="save-media">保存媒体</button></footer></section>');
  }
  function saveMedia() {
    const keyInput=$('.modal [data-media-modal="key"]'),urlInput=$('.modal [data-media-modal="value"]'),key=keyInput.value.trim(),value=urlInput.value.trim();
    if(!/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(key)||Object.hasOwn(state.config.media,key)){fieldError(keyInput,'请输入有效且未使用的媒体 key。');return}
    const candidate=copy({config:state.config,locales:state.locales});candidate.config.media[key]=value;urlInput.dataset.modelPath='config.media.'+key;
    if(!validateSnapshot(candidate,$('.modal-body')))return;
    state.config=candidate.config;dirty();closeModal();render('media');toast('媒体引用已保存。');
  }
  function galleryModal(kind,index='') {
    const item=index===''?{}:state.config.factoryGallery[kind][Number(index)];
    const fields=kind==='photos'?['image']:['video','poster'];
    const labels={image:'图片引用',video:'视频引用',poster:'视频封面引用'};
    const mediaFields=fields.map(key=>'<div class="field"><label>'+labels[key]+'</label><select data-gallery-field="'+key+'">'+Object.keys(state.config.media).filter(media=>key==='video'?/\.(mp4|webm|mov)(?:[?#]|$)/i.test(state.config.media[media]):!/\.(mp4|webm|mov)(?:[?#]|$)/i.test(state.config.media[media])).map(media=>'<option value="'+safe(media)+'" '+(item[key]===media?'selected':'')+'>'+safe(media)+'</option>').join('')+'</select></div>').join('');
    const texts=['en','es'].map(lang=>{const text=index===''?{title:'',alt:''}:state.locales[lang].copy.factoryGallery[kind][Number(index)];return '<div class="modal-section"><h3>'+lang.toUpperCase()+'</h3><div class="form-grid">'+['title','alt'].map(key=>'<div class="field"><label>'+(key==='title'?'标题':'媒体说明')+'</label><input data-gallery-lang="'+lang+'" data-gallery-copy="'+key+'" value="'+safe(text[key])+'"></div>').join('')+'</div></div>'}).join('');
    modal('<section class="modal" role="dialog" aria-modal="true" aria-label="编辑画廊项目"><header class="modal-header"><h2>'+(index===''?'新增':'编辑')+(kind==='photos'?'工厂图片':'工厂视频')+'</h2><button class="modal-close" data-action="close-modal" aria-label="关闭">×</button></header><div class="modal-body"><div class="form-grid">'+mediaFields+'</div>'+texts+'</div><footer class="modal-footer"><button class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" data-action="save-gallery" data-kind="'+kind+'" data-id="'+index+'">保存项目</button></footer></section>');
  }
  function saveGallery(kind,index) {
    const candidate=copy({config:state.config,locales:state.locales}),list=candidate.config.factoryGallery[kind],i=index===''?list.length:Number(index),item={};
    $('.modal').querySelectorAll('[data-gallery-field]').forEach(input=>{item[input.dataset.galleryField]=input.value;input.dataset.modelPath='config.factoryGallery.'+kind+'.'+i+'.'+input.dataset.galleryField});
    list[i]=item;
    for(const lang of ['en','es']){const text={};$('.modal').querySelectorAll('[data-gallery-lang="'+lang+'"]').forEach(input=>{text[input.dataset.galleryCopy]=input.value.trim();input.dataset.modelPath='locales.'+lang+'.copy.factoryGallery.'+kind+'.'+i+'.'+input.dataset.galleryCopy});candidate.locales[lang].copy.factoryGallery[kind][i]=text}
    if(!validateSnapshot(candidate,$('.modal-body')))return;
    state.config=candidate.config;state.locales=candidate.locales;dirty();closeModal();render('media');toast('画廊及双语内容已保存。');
  }

  function addCategory() {const raw=prompt('输入新的稳定分类 key，例如 humidifier');if(!raw)return;const id=raw.trim();if(!window.ConfigEditorModel.stableId(id)||state.config.categoryIds.includes(id))return toast('分类 key 无效或已存在。',true);state.config.categoryIds.push(id);state.locales.en.categories[id]=id;state.locales.es.categories[id]=id;dirty();render('products')}
  function deleteCategory(id) {if(state.config.products.some(item=>item.category===id))return toast('该分类仍有商品，请先调整商品分类。',true);if(!confirm('删除分类 '+id+'？'))return;state.config.categoryIds=state.config.categoryIds.filter(item=>item!==id);removePath(state.locales.en,'categories.'+id);removePath(state.locales.es,'categories.'+id);dirty();render('products')}
  function chooseFeatured() {const value=prompt('输入首页推荐商品 ID，用逗号分隔',state.config.featuredProducts.join(', '));if(value==null)return;const ids=value.split(',').map(id=>id.trim()).filter(Boolean);if(!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!product(id)))return toast('推荐列表必须是已存在且不重复的商品 ID。',true);state.config.featuredProducts=ids;dirty();render('home')}

  function ghFromForm() {const settings=tokenSettings();$$('[data-gh]').forEach(input=>settings[input.dataset.gh]=input.value.trim());return settings}
  async function testGithub() {const settings=ghFromForm();if(!settings.owner||!settings.repo||!settings.branch||!settings.token)return toast('owner、repo、branch 和 token 都要填写。',true);toast('正在检查 GitHub 仓库连接…');try{const repo=await publisher.getRepository(settings);if(!saveToken(settings))return;toast('连接成功：'+repo.fullName+' · 当前仓库分支 '+(repo.defaultBranch||settings.branch));render('settings')}catch(error){toast('连接失败：'+error.message.slice(0,120),true)}}
  async function commit() {
    if(publishing||!validateSnapshot())return;
    const settings=tokenSettings();
    if(!settings.owner||!settings.repo||!settings.branch||!settings.token)return toast('先在站点设置中连接 GitHub。',true);
    const message=$('#commit-message')?.value.trim()||'content: update storefront configuration';
    if(!confirm('将把三份配置文件作为一个 commit 提交到 '+settings.owner+'/'+settings.repo+'@'+settings.branch+'，继续吗？'))return;
    const entries=files();publishing=true;toast('正在创建 GitHub 原子提交…');
    try{
      const published=await publisher.commit(settings,message,entries);
      const unchanged=JSON.stringify(entries)===JSON.stringify(files());
      if(unchanged)clean();
      remember();render('publish');
      toast(unchanged?'配置已提交。':'配置已提交；提交期间的新修改仍保留在草稿。');
      pollActions(settings,published.sha);
    }catch(error){toast('提交失败：'+error.message.slice(0,160),true)}
    finally{publishing=false}
  }
  async function pollActions(settings,headSha) {clearTimeout(pollTimer);const target=$('#deployment-status');if(!target)return;target.textContent='正在查询 GitHub Actions 最新运行状态…';try{const run=await publisher.latestAction(settings,headSha);if(!run){target.textContent='已提交；尚未读到 Actions 运行记录。请稍后刷新 GitHub。';return}target.innerHTML='最近一次 Actions：<strong>'+safe(run.status==='completed'?run.conclusion||'完成中':run.status)+'</strong> · <a href="'+safe(run.url)+'" target="_blank" rel="noopener">打开 GitHub 查看</a>';if(run.status!=='completed')pollTimer=setTimeout(()=>pollActions(settings,headSha),7000)}catch(error){target.textContent='提交成功，但暂时无法读取 Actions 状态：'+error.message.slice(0,100)}}
  function reset() {if(!confirm('放弃当前本机草稿并恢复仓库初始配置？'))return;localStorage.removeItem(DRAFT);state.config=copy(originConfig);state.locales={en:copy(originLocales.en),es:copy(originLocales.es)};clean();render(state.view);toast('已恢复初始配置。')}
  function expertTools() {
    return '<details class="expert-tools json-card"><summary>专家工具 · JSON 备份与导入</summary><p>导入会先校验完整内容，再下载当前草稿备份。失败时保留现有草稿。</p><div class="heading-actions"><button class="button button-secondary" data-action="backup">下载当前备份</button><button class="button button-secondary" data-action="recover-draft">下载浏览器原始草稿</button><button class="button button-secondary" data-action="import-backup">选择 JSON 备份</button></div><div class="field"><label for="expert-json">完整备份对象（config、locales.en、locales.es）</label><textarea class="code-editor" id="expert-json">'+safe(stringify(cleanObject({config:state.config,locales:state.locales})))+'</textarea></div><button class="button button-secondary" data-action="apply-backup">校验、备份并应用</button></details>';
  }
  function applyBackup(text) {
    let candidate;
    try{candidate=JSON.parse(text)}catch{toast('JSON 格式错误，现有草稿未改动。',true);return}
    if(!validateSnapshot(candidate))return;
    backup();state.config=candidate.config;state.locales=candidate.locales;dirty('已导入本地备份');render(state.view);toast('校验通过；已备份原草稿并导入。');
  }
  function importBackup(file) {
    const reader=new FileReader();reader.onload=()=>applyBackup(reader.result);reader.onerror=()=>toast('无法读取备份文件，现有草稿未改动。',true);reader.readAsText(file);
  }

  function input(event) {
    const el=event.target;
    if(el.id==='product-search'){const position=el.selectionStart;state.query=el.value;state.page=1;render('products');const search=$('#product-search');search.focus();search.setSelectionRange(position,position);return}
    if(el.dataset.localePath){setPath(state.locales[el.dataset.sourceLang],el.dataset.localePath,el.value);inlineSaved(el);return}
    if(el.dataset.specField){const list=el.closest('[data-spec-list]');state.locales[list.dataset.specLang].productText[list.dataset.specList].specifications[Number(el.dataset.index)][el.dataset.specField]=el.value;inlineSaved(el);return}
    if(el.dataset.category){state.locales[el.dataset.lang].categories[el.dataset.category]=el.value;inlineSaved(el);return}
    if(el.dataset.media){state.config.media[el.dataset.media]=el.value;inlineSaved(el);return}
    if(el.dataset.setting){const path=el.dataset.setting;if(path.startsWith('locale.')){const parts=path.split('.');setPath(state.locales[parts[1]],parts.slice(2).join('.'),el.value)}else setPath(state.config,path,el.type==='number'?(el.value===''?null:Number(el.value)):el.value);if(path==='newsletter.endpoint')state.config.inquiry.endpoint=el.value;inlineSaved(el);return}
    if(el.dataset.copyField){const target=state.locales[state.language].productText[el.dataset.id],key=el.dataset.copyField;target[key]=key==='features'?splitLines(el.value):el.value;inlineSaved(el)}
  }

  function click(event) {
    const el=event.target.closest('[data-action]');if(!el)return;
    const action=el.dataset.action;
    if(action==='view')render(el.dataset.view);
    else if(action==='product')productModal(el.dataset.id||'');
    else if(action==='close-modal')closeModal();
    else if(action==='save-product')saveProduct(el);
    else if(action==='delete-product')deleteProduct(el.dataset.id);
    else if(action==='filter'){state.filter=el.dataset.id;state.page=1;render('products')}
    else if(action==='page'){state.page=Number(el.dataset.id);render('products')}
    else if(action==='add-category')addCategory();
    else if(action==='delete-category')deleteCategory(el.dataset.id);
    else if(action==='move-featured'){const i=Number(el.dataset.id),to=i+Number(el.dataset.direction),list=state.config.featuredProducts;if(to>=0&&to<list.length)[list[i],list[to]]=[list[to],list[i]];dirty();render('home')}
    else if(action==='choose-featured')chooseFeatured();
    else if(action==='toggle-lang'){state.language=state.language==='en'?'es':'en';render(state.view)}
    else if(action==='set-lang'){state.language=el.dataset.id;render('content')}
    else if(action==='slide')slideModal(Number(el.dataset.id));
    else if(action==='save-slide')saveSlide(Number(el.dataset.id));
    else if(action==='add-spec'||action==='remove-spec')changeSpecs(el);
    else if(action==='modal-add-spec'||action==='modal-remove-spec')changeSpecs(el,true);
    else if(action==='import-backup')$('#import-file').click();
    else if(action==='apply-backup')applyBackup($('#expert-json').value);
    else if(action==='recover-draft'){try{const raw=localStorage.getItem(DRAFT);if(!raw)return toast('浏览器中没有原始草稿。');download('atohome-recovered-draft.json',raw,'application/json')}catch{toast('无法读取浏览器草稿。',true)}}
    else if(action==='add-media')mediaModal();
    else if(action==='save-media')saveMedia();
    else if(action==='gallery')galleryModal(el.dataset.kind);
    else if(action==='edit-gallery')galleryModal(el.dataset.kind,el.dataset.id);
    else if(action==='save-gallery')saveGallery(el.dataset.kind,el.dataset.id);
    else if(action==='backup')backup();
    else if(action==='export')exportAll();
    else if(action==='reset')reset();
    else if(action==='test-gh')testGithub();
    else if(action==='save-gh'){if(saveToken(ghFromForm())){toast('GitHub 设置已保存到当前浏览器。');render('settings')}}
    else if(action==='commit')commit();
  }
  function init() {
    load();
    $$('.nav-item').forEach(item=>item.addEventListener('click',()=>render(item.dataset.view)));
    document.addEventListener('click',click);
    document.addEventListener('input',input);
    $('#preview-storefront').addEventListener('click',()=>window.open('../index.html','_blank','noopener'));
    $('#import-file').addEventListener('change',event=>{if(event.target.files?.[0])importBackup(event.target.files[0]);event.target.value=''});
    window.addEventListener('beforeunload',event=>{if(state.dirty){event.preventDefault();event.returnValue=''}});
    if(state.dirty)dirty();
    render('dashboard');
  }
  init();
})();
