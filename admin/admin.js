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
    sectionLabel:'区块标识',title1:'第一行标题',helpTitle:'咨询提示标题',helpDescription:'咨询提示内容',helpAction:'咨询入口文字',answer:'回答',hint:'建议提供的信息',listNote:'问题列表备注',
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
  const state = {config:copy(originConfig), locales:{en:copy(originLocales.en),es:copy(originLocales.es)}, comparison:copy({config:originConfig,locales:originLocales}), baseline:window.PUBLICATION_BASELINE, language:'en', contentSection:'pages', geoSection:'content', geoContentTab:'home', geoOnlyThin:false, settingsSection:'basic', view:'dashboard', filter:'all', query:'', page:1, dirty:false, saved:null, canManageGeo:false, geoGithubId:''};
  let comparisonNotice='';
  const model = window.ConfigEditorModel.create({config:originConfig,locales:originLocales});
  const publisher = window.ServerPublisher.create({fetchImpl: window.fetch.bind(window)});
  let serverConfig = {revision:null,github:null,cloudflare:null,activeOperation:null}, configError='正在读取服务端连接';
  const deploymentStatus = window.DeploymentStatus.create();
  const uploads = window.MediaUploads.create();
  const mediaEditor = window.MediaEditor.create({state, uploads, safe, imageUrl, dirty, toast, modal, closeModal, validateSnapshot, render, pageHead});
  const titles = {dashboard:'总览',products:'商品与分类',home:'首页内容',content:'双语文案',geo:'GEO 工作台',media:'媒体与画廊',settings:'站点设置',publish:'导出与发布'};
  const geoAction = () => { if (!state.canManageGeo) { toast('当前账号没有 GEO 菜单权限。', true); return false; } return true; };
  const pageGuides = {
    dashboard:{title:'从首页开始',steps:[
      ['start','编辑首页','调整推荐商品顺序和主视觉文案。','.overview [data-view="home"]'],
      ['drafts','核对草稿','编辑后到草稿页比较差异，再确认发布。','.save-banner [data-view="publish"]'],
    ]},
    products:{title:'找到并编辑商品',steps:[
      ['search','搜索商品','输入型号或名称，配合分类筛选缩小范围。','#product-search'],
      ['edit','编辑商品','打开商品详情修改双语名称、价格和规格，保存后核对草稿。','tbody [data-action="product"]'],
      ['categories','管理分类','展开列表下方的分类管理，修改显示名称。','.category-manager > summary'],
    ]},
    content:{title:'先选语言，再选内容',steps:[
      ['language','选择语言','确认当前编辑 English 或 Español，另一种语言独立维护。','.content-tabs .is-active'],
      ['scope','选择范围','按页面、商品、分类分组，直接找到对应内容。','.section-tabs [aria-pressed="true"]'],
      ['edit','展开编辑','展开内容区或填写分类名称，输入会自动保存到本机草稿。','[data-content-section]:not([hidden]) summary, [data-content-section]:not([hidden]) input'],
    ]},
    geo:{title:'按页面检查 GEO 与发布前体检',steps:[
      ['content','编辑可抓取内容','按页面类型维护双语 Meta、分类描述、公司实体、商品摘要与文章。','[data-action="geo-section"][data-id="content"]'],
      ['rules','核对技术规则','检查 robots、canonical/hreflang、结构化数据与 llms.txt 开关。','[data-action="geo-section"][data-id="rules"]'],
      ['preflight','运行发布前体检','查看实时错误、优化建议与产物预览，确认无高危拦截后再发布。','[data-action="geo-section"][data-id="preflight"]'],
    ]},
    media:{title:'按使用位置管理素材',steps:[
      ['groups','选择分组','首页、商品、工厂和品牌素材分别查找。','.media-tabs [aria-pressed="true"]'],
      ['upload','上传新素材','上传仅加入当前素材分组；需要再在对应编辑页选择引用。','[data-library-upload]'],
      ['replace','替换现有素材','替换会更新原引用；图片、视频和封面随发布一起上线。','[data-replace-media]'],
    ]},
    settings:{title:'按用途检查设置',steps:[
      ['groups','选择设置分组','基础信息、订阅与询盘、部署连接分别管理。','.section-tabs [aria-pressed="true"]'],
      ['fields','检查当前字段','品牌和表单设置自动保存草稿；部署连接需点击验证并保存。','[data-settings-section]:not([hidden]) input:not([disabled])'],
    ]},
    publish:{title:'核对后再发布',steps:[
      ['review','检查发布目标','核对仓库、分支、草稿差异；单项还原会先检查关联内容。','.release-summary'],
      ['preview','预览草稿','预览当前默认语言的首页主视觉和推荐商品。','[data-action="draft-preview"]'],
      ['submit','确认发布','提交前还会核对改动和仓库；上线以对应 SHA 的部署成功为准。','[data-action="commit"]'],
    ]},
  };
  const DRAFT = 'atohome-admin-draft-v2';
  let featuredTarget, checklistOpen=false, draftSaved=false;
  let toastTimer, activeToast;
  let locateTimer, locatedControl, locatedNotice=false;
  let publishing=false, modalTrigger, modalRequest=null, leaving=false, loggingOut=false, pendingPublication=null, modalUploads={}, remoteBaseline={status:'idle',head:null,error:''};
  function toast(message, error=false, el=$('#toast')) {
    locatedNotice=false;
    clearTimeout(toastTimer);
    if(activeToast && activeToast!==el)activeToast.className='toast';
    activeToast=el;
    el.textContent=message;
    el.className='toast is-visible'+(error?' toast-error':'');
    toastTimer=setTimeout(()=>{el.className='toast';activeToast=null},3600);
  }
  function setPath(object,path,value) { const parts=path.split('.'),last=parts.pop();if(parts.concat(last).some(key=>['__proto__','prototype','constructor'].includes(key)))throw new Error('不支持的字段路径');let parent=object;for(const key of parts){if(!parent[key]||typeof parent[key]!=='object')parent[key]={};parent=parent[key]}parent[last]=value; }
  function fieldLabel(key) {return fieldLabels[key]||String(key).replace(/([A-Z])/g,' $1').replace(/[-_]/g,' ').replace(/^./,c=>c.toUpperCase())}
  function pathLabel(path) {const key=path.split('.').filter(part=>!/^\d+$/.test(part)).pop()||path;return fieldLabels[key]||groupLabels[key]||fieldLabel(key)}
  function pathValue(object,path) {return path.split('.').reduce((value,key)=>value?.[key],object)}
  function escapePath(path) {return path.replace(/\\/g,'\\\\').replace(/"/g,'\\"')}
  function removePath(object,path) { const parts=path.split('.'),last=parts.pop();const parent=parts.reduce((value,key)=>value?.[key],object);if(parent)delete parent[last]; }
  function imageUrl(value) { if(!window.ConfigEditorModel.address(value))return '';return uploads.preview(value)||(/^(https?:|\/)/i.test(value)?value:'../'+value.replace(/^\.?\//,'')); }
  function category(id,lang=state.language) { return state.locales[lang]?.categories?.[id]||id; }
  function product(id) { return state.config.products.find(item=>item.id===id); }
  function featured() { return (state.config.featuredProducts||[]).map(product).filter(Boolean); }
  function remember({inlineFeedback=false}={}) {
    try {
      const saved=new Date().toISOString();
      localStorage.setItem(DRAFT,JSON.stringify({config:state.config,locales:state.locales,comparison:state.comparison,baseline:state.baseline,saved,dirty:state.dirty,comparisonNotice}));
      state.saved=saved;
      return true;
    } catch {
      if(!inlineFeedback)toast('本地存储不可用，请立即下载备份。',true);
      return false;
    }
  }
  function draftStatus() { return draftSaved?'已自动保存在此浏览器':'保存失败，请下载备份'; }
  function dirty({message='尚有未发布的草稿',inlineFeedback=false}={}) {
    state.dirty=true;
    draftSaved=remember({inlineFeedback});
    const el=$('#draft-state');
    if(el){el.classList.add('is-dirty');el.querySelector('span:last-child').textContent=draftSaved?message:'保存失败，请下载备份'}
    $('#nav-draft-dot').hidden=false;
    $('#sidebar-save-time').textContent=draftStatus();
    return draftSaved;
  }
  function clean() { featuredTarget=null;state.dirty=false;$('#draft-state').classList.remove('is-dirty');$('#draft-state').querySelector('span:last-child').textContent='已同步';$('#nav-draft-dot').hidden=true; }
  function restoreDraftSnapshot(candidate) {
    if(model.canRestore(candidate))return {snapshot:candidate,migrated:false};
    if(typeof model.migrate==='function'){
      const upgraded=model.migrate(candidate);
      if(upgraded.migrated&&model.canRestore(upgraded.snapshot))return {snapshot:upgraded.snapshot,migrated:true};
    }
    return null;
  }
  function load() {
    let draft;
    try {
      const raw=localStorage.getItem(DRAFT);
      if(!raw)return;
      draft=JSON.parse(raw);
    } catch {
      return toast('本机草稿无法读取，未删除原始数据。',true);
    }
    const restored=restoreDraftSnapshot(draft);
    if(!restored)return toast('本机草稿结构无效，原草稿保留。请在专家工具中下载恢复后修正。',true);
    const recoveredComparison=draft.comparison?restoreDraftSnapshot(draft.comparison):null;
    const hasComparison=Boolean(recoveredComparison);
    // A comparison is for displaying changes only, never for inferring the original commit.
    const originalBaseline=typeof draft.baseline==='string'&&draft.baseline.trim()?draft.baseline:null;
    if(draft.dirty===false){
      if(restored.migrated||(window.PUBLICATION_BASELINE&&draft.baseline===window.PUBLICATION_BASELINE)){
        try{localStorage.removeItem(DRAFT);}catch{}
        return;
      }
      state.comparison=hasComparison?copy({config:recoveredComparison.snapshot.config,locales:recoveredComparison.snapshot.locales}):copy({config:originConfig,locales:originLocales});
      comparisonNotice=typeof draft.comparisonNotice==='string'?draft.comparisonNotice:hasComparison?'':'旧本机草稿没有比较快照，现按当前页面静态配置比较；服务器 SHA 未更改，这不代表草稿已发布。';
      if(hasComparison)state.baseline=originalBaseline;
      if(hasComparison){state.config=copy(state.comparison.config);state.locales=copy(state.comparison.locales);state.saved=draft.saved;}
      if(comparisonNotice)toast(comparisonNotice,true,$('#draft-recovery'));
      return;
    }
    state.comparison=hasComparison?copy({config:recoveredComparison.snapshot.config,locales:recoveredComparison.snapshot.locales}):copy({config:originConfig,locales:originLocales});
    comparisonNotice=typeof draft.comparisonNotice==='string'?draft.comparisonNotice:hasComparison?'':'旧本机草稿没有比较快照，现按当前页面静态配置比较；服务器 SHA 未更改，这不代表草稿已发布。';
    state.baseline=originalBaseline;
    state.config=restored.snapshot.config;
    state.locales=restored.snapshot.locales;
    state.saved=draft.saved;
    state.dirty=true;
    toast(comparisonNotice||(restored.migrated?'已恢复本机未发布修改，并自动补齐新版配置字段。':'已恢复本机保存的未发布修改。'),Boolean(comparisonNotice),$('#draft-recovery'));
  }
  function tokenSettings() {return {...(serverConfig.github||{}),revision:serverConfig.revision};}
  let adminIdentity = {login: '读取账号中', githubId: '—', avatar: '?'};
  function syncAdminIdentityNodes() {
    const loginEl = $('#admin-github-login');
    const idEl = $('#admin-github-id');
    const avatarEl = $('#admin-avatar');
    if (loginEl) loginEl.textContent = adminIdentity.login;
    if (idEl) idEl.textContent = adminIdentity.githubId;
    if (avatarEl) avatarEl.textContent = adminIdentity.avatar;
    $$('[data-admin-login]').forEach(el => { el.textContent = adminIdentity.login; });
    $$('[data-admin-id]').forEach(el => { el.textContent = adminIdentity.githubId; });
    $$('[data-admin-avatar]').forEach(el => { el.textContent = adminIdentity.avatar; });
  }
  function renderAdminIdentity(identity) {
    const login = typeof identity?.githubLogin === 'string' && identity.githubLogin ? identity.githubLogin : '账号名暂不可用';
    const githubId = typeof identity?.githubId === 'string' && /^\d+$/.test(identity.githubId) ? identity.githubId : '—';
    const avatar = login === '账号名暂不可用' ? '?' : login.slice(0, 1).toUpperCase();
    adminIdentity = {login, githubId, avatar};
    syncAdminIdentityNodes();
  }
  async function loadAdminIdentity() {
    try {
      const response = await fetch('/api/admin/session', {headers:{Accept:'application/json'}});
      if (!response.ok) throw new Error('session_request_failed');
      renderAdminIdentity(await response.json());
    } catch {
      renderAdminIdentity({githubId:'', githubLogin:''});
    }
  }
  async function refreshConnection() {
    try {serverConfig=await publisher.request('config');configError='';}
    catch(error){configError=error.message;}
    if(!configError&&serverConfig.github)await checkRemoteBaseline({silent:true});
    else remoteBaseline={status:'idle',head:null,error:''};
  }
  async function checkRemoteBaseline({silent=false}={}) {
    if(configError||!serverConfig.github)return;
    const check={status:'checking',head:remoteBaseline.head,error:''};
    remoteBaseline=check;
    if(state.view==='publish')renderPublish();
    try {
      const result=await publisher.request('baseline');
      if(remoteBaseline!==check)return;
      const head=typeof result?.head==='string'?result.head:null;
      if(!state.dirty&&head&&window.PUBLICATION_BASELINE&&head===window.PUBLICATION_BASELINE&&state.baseline!==head){
        state.config=copy(originConfig);
        state.locales={en:copy(originLocales.en),es:copy(originLocales.es)};
        state.comparison=copy({config:originConfig,locales:originLocales});
        state.baseline=head;
        comparisonNotice='';
        try{localStorage.removeItem(DRAFT);}catch{}
        remoteBaseline={status:'current',head,error:''};
        render(state.view);
        return;
      }
      if(!head)throw new Error('未返回远端分支版本');
      const status=!state.baseline?'missing':head===state.baseline?'current':'stale';
      remoteBaseline={status,head,error:''};
      if(!silent)toast(status==='missing'?'草稿缺少原始基线，不能直接提交。':status==='stale'?'检测到远端主分支已有新提交，请先备份后再刷新同步。':'远端基线检查完成：当前草稿与远端一致。',status!=='current');
    } catch(error) {
      if(remoteBaseline!==check)return;
      remoteBaseline={status:'unavailable',head:check.head,error:error.message};
      if(!silent)toast('远端基线检查失败：'+error.message,true);
    }
    if(state.view==='publish')renderPublish();
  }
  async function reloadLatestVersion() {
    if(state.dirty&&!await requestModal({title:'拉取最新线上版本？',description:'当前浏览器仍有未发布的草稿修改。建议先点击「下载 JSON 备份」，确认后将清除本机旧草稿并重新加载最新线上版本。',confirmLabel:'清除旧草稿并刷新',danger:true}))return;
    try{localStorage.removeItem(DRAFT);}catch{}
    leaving=true;
    location.reload();
  }
  function download(name,text,type='text/javascript') {const url=URL.createObjectURL(new Blob([text],{type:type+';charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500)}
  function files() {return window.PublicationContent.files(state);}
  async function exportAll() {
    if(mediaEditor.busy()||!validateSnapshot())return;
    const entries=files(),media=copy(state.config.media);
    try{
      entries.push(...await window.MediaUploads.publication(media,uploads.records(),window.ATOHOME_IMAGE_DATA,Object.values(originConfig.media)));
      download('atohome-publish.zip',window.DownloadArchive.zip(entries),'application/zip');
      toast('发布包已下载，包含配置与本机上传的素材。');
    }catch(error){toast('导出失败：'+error.message,true)}
  }
  async function backup() {
    try{
      const snapshot=copy({config:state.config,locales:state.locales,comparison:state.comparison,baseline:state.baseline});
      snapshot.uploads=await uploads.backup(snapshot.config.media);
      download('atohome-content-backup.json',stringify(cleanObject(snapshot)),'application/json');
      return true;
    }catch(error){toast('备份失败：'+error.message,true);return false}
  }
  function modelPath(el) {
    if(el.dataset.localePath)return 'locales.'+el.dataset.sourceLang+'.'+el.dataset.localePath;
    if(el.dataset.setting)return el.dataset.setting.startsWith('locale.')?'locales.'+el.dataset.setting.slice(7):'config.'+el.dataset.setting;
    if(el.dataset.category)return 'locales.'+el.dataset.lang+'.categories.'+el.dataset.category;
    if(el.dataset.copyField)return 'locales.'+state.language+'.productText.'+el.dataset.id+'.'+el.dataset.copyField;
    if(el.dataset.specField){const list=el.closest('[data-spec-list]');return 'locales.'+list.dataset.specLang+'.productText.'+list.dataset.specList+'.specifications.'+el.dataset.index+'.'+el.dataset.specField}
    if(el.dataset.geoList)return 'config.'+el.dataset.geoList;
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
  function productCard(item) {const t=state.locales.en.productText?.[item.id]||{};return '<article class="product-card"><div class="product-thumb"><img loading="lazy" src="'+safe(imageUrl(state.config.media?.[item.image]))+'" alt=""></div><div class="product-info"><h3>'+safe(t.name||item.id)+'</h3><button class="edit-link" data-action="product" data-id="'+safe(item.id)+'">编辑详情</button></div></article>'}
  function pageHead(kicker,title,description,actions='') {return '<div class="page-heading"><div><h2>'+title+'</h2>'+(description?'<p>'+description+'</p>':'')+'</div><div class="heading-actions">'+actions+'</div></div>'}

  function action(view,label,primary=false) {return '<button class="button '+(primary?'button-primary':'button-secondary')+'" data-action="view" data-view="'+view+'">'+label+'</button>'}

  function renderDashboard() {
    const hero=state.locales[state.config.defaultLanguage].copy.hero;
    $('#view-dashboard').innerHTML='<div class="overview"><section class="overview-hero"><img src="'+safe(imageUrl(state.config.media.heroLifestyle))+'" alt=""><div><small>首页主视觉</small><h2>'+safe([hero.title,hero.title2].filter(Boolean).join(' ')||hero.slides[0].title)+'</h2>'+action('home','编辑首页')+'</div></section><section class="shortcuts panel"><h2>常用操作</h2>'+[['products','管理商品',state.config.products.length+' 件商品'],['content','编辑文案','English / Español'],['media','管理素材',Object.keys(state.config.media).length+' 项素材']].map(([view,label,sub])=>'<button data-action="view" data-view="'+view+'"><span>'+label+'<small>'+sub+'</small></span><span aria-hidden="true">→</span></button>').join('')+'</section></div>'+
    '<section class="section-block"><div class="section-header"><h2>首页推荐商品</h2>'+action('home','调整顺序 →')+'</div><div class="product-grid">'+featured().map(productCard).join('')+'</div></section>'+
    '<div class="save-banner"><div><strong>'+(state.dirty?'有尚未发布的草稿':'草稿与当前页面版本一致')+'</strong><p>编辑自动保存在此浏览器，发布前逐项核对。</p></div>'+action('publish','查看草稿')+'</div>';
  }

  function filteredProducts() {
    return state.config.products.filter(item=>{const t=state.locales.en.productText?.[item.id]||{};return (state.filter==='all'||(state.filter==='@featured'?state.config.featuredProducts.includes(item.id):item.category===state.filter))&&(!state.query||(item.id+' '+t.name+' '+t.summary).toLowerCase().includes(state.query.toLowerCase()))});
  }
  function productRow(item,index,total) {const en=state.locales.en.productText?.[item.id]||{},es=state.locales.es.productText?.[item.id]||{},featuredId=state.config.featuredProducts.includes(item.id),canOrder=state.filter!=='@featured';return '<tr><td><div class="table-product"><img class="table-thumb" loading="lazy" src="'+safe(imageUrl(state.config.media[item.image]))+'" alt=""><span><strong>'+safe(en.name||item.id)+'</strong><small>'+safe(item.id)+(item.detailImages?.length?' · '+item.detailImages.length+' 张详情图':'')+(featuredId?'<em class="mobile-rank">推荐 '+(state.config.featuredProducts.indexOf(item.id)+1)+'</em>':'')+'</small></span></div></td><td>'+safe(category(item.category))+'</td><td><span class="status-pill '+(featuredId?'':'neutral')+'">'+(featuredId?'<i class="status-dot"></i>推荐':'—')+'</span></td><td><span class="status-pill"><i class="status-dot"></i>'+(en.name&&es.name?'EN · ES':'待补充')+'</span></td><td>'+(item.price==null?'未设置':safe(item.price))+'</td><td><div class="table-actions">'+(canOrder?'<button type="button" class="table-order-btn" data-action="move-product" data-id="'+safe(item.id)+'" data-direction="-1" aria-label="上移 '+safe(en.name||item.id)+'" '+(index===0?'disabled':'')+'>↑</button><button type="button" class="table-order-btn" data-action="move-product" data-id="'+safe(item.id)+'" data-direction="1" aria-label="下移 '+safe(en.name||item.id)+'" '+(index>=total-1?'disabled':'')+'>↓</button>':'')+'<button type="button" class="table-action" data-action="duplicate-product" data-id="'+safe(item.id)+'">复制</button><button type="button" class="table-action" data-action="product" data-id="'+safe(item.id)+'">编辑</button></div></td></tr>'}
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
    const list=filteredProducts();
    const pages=Math.max(1,Math.ceil(list.length/8));state.page=Math.min(state.page,pages);
    const offset=(state.page-1)*8;
    const shown=list.slice(offset,offset+8);
    const tabs=[['all','全部分类'],['@featured','首页推荐'],...state.config.categoryIds.map(id=>[id,category(id)])];
    $('#view-products').innerHTML=pageHead('PRODUCT CATALOGUE','商品与分类','统一维护稳定 ID、商品详情、详情图、目录排序和英西双语内容。','<button class="button button-secondary" data-action="add-category">新增分类</button><button class="button button-primary" data-action="product">＋ 新增商品</button>')+
    '<section class="toolbar"><input class="search-field" id="product-search" placeholder="搜索商品型号、名称" value="'+safe(state.query)+'" aria-label="搜索商品"><select id="catalog-filter" aria-label="筛选商品分类">'+tabs.map(([id,label])=>'<option value="'+safe(id)+'" '+(state.filter===id?'selected':'')+'>'+safe(label)+'</option>').join('')+'</select><small>共 '+list.length+' 件</small></section><div class="data-table-wrap"><table class="data-table"><thead><tr><th>商品</th><th>分类</th><th>首页</th><th>语言</th><th>售价</th><th>操作</th></tr></thead><tbody>'+(shown.length?shown.map((item,i)=>productRow(item,offset+i,list.length)).join(''):'<tr><td colspan="6"><div class="empty">没有找到符合条件的商品。</div></td></tr>')+'</tbody></table></div>'+
    '<div class="table-foot"><span>显示 '+(list.length?(state.page-1)*8+1:0)+'–'+Math.min(state.page*8,list.length)+' 项，共 '+list.length+' 项</span><div class="pager">'+Array.from({length:pages},(_,i)=>'<button class="'+(state.page===i+1?'is-active':'')+'" data-action="page" data-id="'+(i+1)+'">'+(i+1)+'</button>').join('')+'</div></div>'+
    '<details class="section-block category-manager"><summary>管理分类名称</summary><div class="section-header"><div><h2>分类显示名称</h2><p>分类 ID 保持稳定；英西双语名称分别维护。</p></div></div><div class="category-list">'+state.config.categoryIds.map(id=>'<div class="category-row"><code class="category-key">'+safe(id)+'</code>'+['en','es'].map(lang=>'<input data-category="'+safe(id)+'" data-lang="'+lang+'" aria-label="'+lang+' '+safe(id)+'" placeholder="'+(lang==='en'?'English':'Español')+'" value="'+safe(state.locales[lang].categories[id]||'')+'">').join('')+'<button class="icon-button" data-action="delete-category" data-id="'+safe(id)+'" aria-label="删除分类">×</button></div>').join('')+'</div></details>';
  }
  function featuredName(id) {
    // A recoverable draft may have an invalid name. Keep the original value for validation.
    const name=state.locales.en.productText[id]?.name;
    return typeof name==='string' && name.trim() ? name : id;
  }
  function checklistSteps(label,index,completed) {
    const locate=`<button type="button" class="button-link" data-action="locate-featured" aria-label="定位到 ${label} 的上移按钮">定位</button>`;
    const move=index ? `位置 ${index+1} · 上移 ${index} 次` : `${label} 已在位置 1`;
    const status=state.dirty?draftStatus():draftSaved?'已自动保存在此浏览器':'草稿尚未修改';
    return `<div class="checklist-compact${completed===3?' is-done':''}">
      <span id="checklist-title"><strong>将 ${label} 移至首位</strong> · 已完成 ${completed} / 3<small>${move} · ${status}${completed===3?' · 尚未发布':''}</small></span>${index ? locate : ''}
      <button class="button-link" type="button" data-action="toggle-checklist">收起</button>
    </div>`;
  }
  function renderChecklist(errors) {
    const ids=state.config.featuredProducts;
    const invalid=errors.some(error=>error.path.startsWith('config.featuredProducts'));
    let completed=0, content='', hint='';
    if(invalid || ids.length<2) {
      hint=invalid?'推荐商品缺失或重复，请点「更换首页推荐商品」。':'请点「更换首页推荐商品」，至少保留两件商品。';
    } else if(featuredTarget && !ids.includes(featuredTarget)) {
      hint='原商品已移出推荐列表，请按当前顺序重新开始。';
      content='<button type="button" class="button-link" data-action="restart-checklist">重新开始</button>';
    } else {
      // Pick the first movable item once. Reordering or collapsing must not change the target.
      featuredTarget??=ids[1];
      const index=ids.indexOf(featuredTarget);
      const name=featuredName(featuredTarget);
      const [modelName]=name.split(' ');
      const label=safe(modelName.toLowerCase()===featuredTarget ? modelName : name);
      completed=index ? 1 : draftSaved ? 3 : 2;
      content=checklistSteps(label,index,completed);
      if(state.dirty&&!draftSaved)hint=draftStatus()+' · 请到「导出与发布」下载 JSON 备份。';
    }
    const panel=$('#featured-checklist');
    panel.hidden=!checklistOpen;
    $('#featured-count').textContent=completed+'/3';
    panel.innerHTML=hint?`<div class="checklist-compact"><span id="checklist-title">${hint}<small>已完成 ${completed} / 3</small></span>${content}<button class="button-link" type="button" data-action="toggle-checklist">收起</button></div>`:content;
  }
  function focusFeatured(node,area=node) {
    node.focus({preventScroll:true});
    area.scrollIntoView({block:'nearest',behavior:'instant'});
  }
  function clearGuideTarget() {
    clearTimeout(locateTimer);
    locatedControl?.classList.remove('is-guide-target');
    locatedControl=null;
    if(locatedNotice){clearTimeout(toastTimer);$('#toast').className='toast';activeToast=null;locatedNotice=false}
  }
  function locateControl(target,label) {
    clearGuideTarget();
    // File inputs are transparent overlays; mark the visible upload button instead.
    locatedControl=target.closest('.upload-button')||target;
    target.focus({preventScroll:true});
    locatedControl.classList.add('is-guide-target');
    locatedControl.scrollIntoView({block:'center',behavior:'instant'});
    toast('已定位：'+label);
    locatedNotice=true;
    locateTimer=setTimeout(clearGuideTarget,2600);
  }
  function toggleChecklist() {
    checklistOpen=!checklistOpen;
    $('#featured-toggle').setAttribute('aria-expanded',checklistOpen);
    const panel=state.view==='home'?'#featured-checklist':'#page-guide';
    $(panel).hidden=!checklistOpen;
    focusFeatured($(checklistOpen?panel:'#featured-toggle'));
  }
  function renderGuide(errors) {
    const home=state.view==='home',toggle=$('#featured-toggle'),panel=$('#page-guide');
    toggle.hidden=false;
    toggle.setAttribute('aria-controls',home?'featured-checklist':'page-guide');
    toggle.setAttribute('aria-expanded',String(checklistOpen));
    $('#featured-count').hidden=!home;
    panel.hidden=home||!checklistOpen;
    if(home){panel.innerHTML='';renderChecklist(errors);return}
    $('#featured-count').textContent='';
    const guide=pageGuides[state.view];
    if(!guide){toggle.hidden=true;panel.hidden=true;panel.innerHTML='';return}
    panel.innerHTML='<div class="page-guide-heading"><h2 id="page-guide-title">'+guide.title+'</h2><button type="button" class="button-link" data-action="toggle-checklist">收起</button></div><ol>'+guide.steps.map(([id,label,description])=>'<li><div><strong>'+label+'</strong><p>'+description+'</p></div><button type="button" class="button-link" data-action="locate-guide" data-id="'+id+'" aria-label="定位：'+label+'">定位</button></li>').join('')+'</ol>';
  }
  function locateGuide(id) {
    const step=pageGuides[state.view]?.steps.find(step=>step[0]===id);
    if(!step)return;
    const target=$('#view-'+state.view+' '+step[3].split(', ').join(', #view-'+state.view+' '));
    if(!target)return toast('当前筛选下没有这个操作，请调整筛选或切换分组后重试。');
    if(target.disabled)return toast('此操作暂不可用，请先完成页面上的检查或等待当前处理结束。');
    if(!target.matches('button,input,select,textarea,a[href],summary,[tabindex]'))target.setAttribute('tabindex','-1');
    locateControl(target,step[1]);
  }
  function moveButton(index,direction) {
    return $(`[data-action="move-featured"][data-id="${index}"][data-direction="${direction}"]`);
  }
  function moveFeatured(button) {
    const list=state.config.featuredProducts;
    const from=Number(button.dataset.id), direction=Number(button.dataset.direction), to=from+direction;
    if(!list[from] || !list[to])return;
    [list[from],list[to]]=[list[to],list[from]];
    saveFeatured(to,direction);
  }
  function saveFeatured(index,direction) {
    // Keep the result in the same layout as the action, even when the checklist is off screen.
    const saved=dirty({inlineFeedback:true});
    render('home');
    const feedback=$('#featured-feedback');
    const card=index===undefined ? null : $(`[data-featured-index="${index}"]`);
    if(card) {
      card.append(feedback);
      const name=featuredName(state.config.featuredProducts[index]);
      card.setAttribute('aria-label',`${name} 已移至位置 ${index+1}`);
    }
    feedback.className=saved?'':'save-error';
    const progress=checklistOpen ? $('#featured-count').textContent+' · ' : '';
    feedback.textContent=progress+draftStatus();
    const next=card ? moveButton(index,direction)||card : $('[data-action="choose-featured"]');
    next.setAttribute('aria-describedby','featured-feedback');
    focusFeatured(next,card||feedback);
  }
  function featuredCard(id,index,ids) {
    const item=product(id);
    if(!item)return `<div class="empty">缺少 ${safe(id)}</div>`;
    const name=safe(featuredName(id));
    const position=index+1;
    const label=`${name}，当前位置 ${position}`;
    const up=index>0 ? `<button class="${id===(featuredTarget??ids[1])?'sort-primary':''}" data-action="move-featured" data-id="${index}" data-direction="-1" aria-label="上移 ${label}">← 上移</button>` : '<span></span>';
    const down=position<ids.length ? `<button data-action="move-featured" data-id="${index}" data-direction="1" aria-label="下移 ${label}">下移 →</button>` : '';
    return `<article class="featured-item" tabindex="-1" data-featured-index="${index}">
      <img src="${safe(imageUrl(state.config.media[item.image]))}" alt="">
      <div class="featured-item-body">
        <strong>${name}</strong><small>位置 ${position} · ${safe(category(item.category,'en'))}</small>
        <div class="featured-item-actions">${up}${down}</div>
      </div>
    </article>`;
  }
  function renderHome() {
    const slides=state.locales[state.language].copy.hero.slides,keys=['heroLifestyle','holidayHero','blackFriday','petHero','airHero'];
    $('#view-home').innerHTML=pageHead('','首页推荐商品','', '<button class="button-link" data-action="choose-featured">更换商品</button>')+
    '<section id="featured-checklist" aria-labelledby="checklist-title" tabindex="-1"></section>'+
    '<section class="featured-section"><div class="featured-order">'+state.config.featuredProducts.map(featuredCard).join('')+'</div><output id="featured-feedback"></output></section>'+
    '<section class="section-block"><div class="section-header"><h2>主视觉轮播</h2><button class="button button-secondary button-small" data-action="toggle-lang">'+(state.language==='en'?'English → Español':'Español → English')+'</button><button class="button-link" data-action="view" data-view="media">编辑首页图片</button></div><div class="hero-slide-list">'+slides.map((slide,i)=>'<button class="slide-row" data-action="slide" data-id="'+i+'" aria-label="编辑轮播 '+(i+1)+'"><img src="'+safe(imageUrl(state.config.media[keys[i]]))+'" alt=""><strong>'+safe(slide.title)+' '+safe(slide.title2)+'</strong></button>').join('')+'</div></section>'+
    '<div class="save-banner"><p>编辑导航、公告和其他页面文字。</p>'+action('content','打开双语文案 →')+'</div>';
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
    $('#view-content').innerHTML='<section class="content-intro"><div><h2 style="font-size:var(--text-section)">正在编辑 '+(lang==='en'?'English · 英语':'Español · 西班牙语')+'</h2><p class="panel-description">商品详情和页面文案均可直接使用表单修改，不需要编写 JSON。</p></div><div class="content-tabs"><button class="locale-tab '+(lang==='en'?'is-active':'')+'" data-action="set-lang" data-id="en">EN · English</button><button class="locale-tab '+(lang==='es'?'is-active':'')+'" data-action="set-lang" data-id="es">ES · Español</button></div></section>'+
    sectionTabs({pages:'页面',products:'商品',categories:'分类'},state.contentSection,'content-section')+
    '<section data-content-section="categories" class="form-section"><div class="form-section-header"><div><h2>产品分类名称</h2><p>每个分类分别设置英语和西班牙语显示名称；稳定 key 不需要修改。</p></div></div><div class="category-list">'+['all',...state.config.categoryIds,'favorites'].map(id=>'<div class="category-row"><span class="category-key">'+(lang==='en'?'English':'Español')+'</span><input data-category="'+safe(id)+'" data-lang="'+lang+'" value="'+safe(locale.categories[id]||'')+'" aria-label="'+safe((lang==='en'?'English ':'Español ')+category(id,'en'))+'"></div>').join('')+'</div></section>'+
    '<section data-content-section="products" class="form-section"><div class="form-section-header"><div><h2>产品目录文字</h2><p>逐款维护商品名称、介绍、产品特点和规格。</p></div><span class="status-pill">'+state.config.products.length+' 款商品</span></div><div class="copy-accordion">'+productCopy+'</div></section>'+
    '<section data-content-section="pages" class="form-section"><div class="form-section-header"><div><h2>商店页面文字</h2><p>首页、导航、工厂介绍、表单和政策说明按页面分组。</p></div></div><div class="copy-accordion">'+groups+'</div></section>';
    $$('[data-content-section]').forEach(el=>el.hidden=el.dataset.contentSection!==state.contentSection);
  }

  function renderGeo() {
    if (!geoAction()) return renderDashboard();
    const errors = model.validate({config: state.config, locales: state.locales});
    const builtInStories = Array.isArray(window.JOURNAL_ARTICLES) ? window.JOURNAL_ARTICLES : [];
    if (window.GeoWorkbench) {
      $('#view-geo').innerHTML = window.GeoWorkbench.render({state, validationErrors: errors, builtInStories, pageHead, sectionTabs});
      return;
    }
    $('#view-geo').innerHTML = pageHead('CONTENT DISCOVERY · GEO', 'GEO 工作台', 'GEO 工作台模块未加载。', '');
  }

  function renderMedia() { mediaEditor.render(); }

  function renderSettings() {
    const config=state.config;
    $('#view-settings').innerHTML=sectionTabs({basic:'基础信息',forms:'订阅与询盘',connections:'部署连接'},state.settingsSection,'settings-section')+
    '<div class="settings-grid"><section data-settings-section="basic" class="form-section"><div class="form-section-header"><div><h2>站点和货币</h2><p>设置 storefront 的品牌标识、默认语言和金额格式。</p></div></div><div class="form-grid"><div class="field"><label>品牌名称</label><input data-setting="brand.name" value="'+safe(config.brand.name)+'"></div><div class="field"><label>默认语言</label><select data-setting="defaultLanguage"><option value="en" '+(config.defaultLanguage==='en'?'selected':'')+'>English</option><option value="es" '+(config.defaultLanguage==='es'?'selected':'')+'>Español</option></select></div><div class="field"><label>币种</label><input data-setting="format.currency" value="'+safe(config.format.currency)+'"></div><div class="field"><label>Newsletter 联系邮箱</label><input data-setting="newsletter.contactEmail" value="'+safe(config.newsletter.contactEmail)+'"></div><div class="field"><label>English 地区格式</label><input data-setting="locale.en.format.locale" value="'+safe(state.locales.en.format.locale)+'"></div><div class="field"><label>Español 地区格式</label><input data-setting="locale.es.format.locale" value="'+safe(state.locales.es.format.locale)+'"></div></div></section>'+
    '<section data-settings-section="forms" class="form-section"><div class="form-section-header"><div><h2>订阅和询盘服务</h2><p>页面表单与现有 Google Apps Script 连接。</p></div></div><div class="form-grid"><div class="field full"><label>Newsletter endpoint</label><input data-setting="newsletter.endpoint" value="'+safe(config.newsletter.endpoint)+'"></div><div class="field"><label>Newsletter timeout (ms)</label><input type="number" data-setting="newsletter.timeoutMs" value="'+safe(config.newsletter.timeoutMs)+'"></div><div class="field"><label>Inquiry timeout (ms)</label><input type="number" data-setting="inquiry.timeoutMs" value="'+safe(config.inquiry.timeoutMs)+'"></div><div class="field full"><label>Inquiry endpoint <span class="field-help">当前部署共享 Newsletter endpoint。</span></label><input value="'+safe(config.newsletter.endpoint)+'" readonly disabled></div></div></section></div>'+
    '<div data-settings-section="connections">'+connectionSection('cloudflare')+connectionSection('github')+'</div>';
    $$('[data-settings-section]').forEach(el=>el.hidden=el.dataset.settingsSection!==state.settingsSection);
  }
  function connectionSection(kind) {
    const saved=serverConfig[kind],github=kind==='github';
    const fields=github?[['owner','GitHub owner'],['repo','仓库名称'],['branch','生产分支']]:[['accountId','Cloudflare Account ID'],['project','Pages 项目名']];
    const note=github?'仅授权目标仓库。验证只读取仓库和分支，不创建提交。':'请先验证并保存 Pages 只读连接，再配置 GitHub。';
    const audit=saved?.updatedAt?' · 管理员 '+saved.updatedBy+' · '+new Date(saved.updatedAt).toLocaleString('zh-CN'):'';
    const status=configError||('修订号 '+serverConfig.revision+audit);
    const inputs=fields.map(([key,label])=>`<div class="field"><label for="connection-${kind}-${key}">${label}</label><input id="connection-${kind}-${key}" data-connection="${kind}" data-key="${key}" value="${safe(saved?.[key]||'')}" autocomplete="off" spellcheck="false"></div>`).join('');
    return `<section class="form-section connection-card">
      <div class="form-section-header"><div><h2>${github?'GitHub 仓库连接':'Cloudflare 部署查询'}</h2><p>${note}</p></div>
        <span class="status-pill ${saved?'':'neutral'}">${configError?'状态未知':saved?'已配置':'未连接'}</span></div>
      <div class="form-grid">${inputs}<div class="field">
        <label for="connection-${kind}-token">${github?'Fine-grained PAT':'只读 API Token'}</label>
        <input id="connection-${kind}-token" data-connection="${kind}" data-key="token" type="password" autocomplete="new-password" ${saved?'':'required'} placeholder="${saved?'留空保留，填写新值更换':'输入凭据'}"></div></div>
      <small>直接点“验证并保存”即可。“仅测试”不会保存，测试后会清空凭据输入框。</small>
      <div class="connection-footer"><div class="heading-actions">
        <button class="button button-primary button-small" data-action="connection-save" data-kind="${kind}">验证并保存</button>
        <button class="button button-secondary button-small" data-action="connection-test" data-kind="${kind}">仅测试</button>
        <button class="button button-secondary button-small" data-action="connection-disconnect" data-kind="${kind}" ${saved?'':'disabled'}>断开连接</button>
        <button class="button button-secondary button-small" data-action="connection-refresh">刷新状态</button>
      </div><small>${safe(status)}</small></div></section>`;
  }

  function draftDifferences() {
    const current={config:state.config,locales:state.locales};
    return window.PublishPreview.differences({originalConfig:state.comparison.config,config:current.config,originalLocales:state.comparison.locales,locales:current.locales});
  }
  function publishPreview(snapshot,mediaCount=0) {
    return window.PublishPreview.create({originalConfig:state.comparison.config,config:snapshot.config,originalLocales:state.comparison.locales,locales:snapshot.locales,mediaCount});
  }
  function differenceValue(value,entry,side) {
    const text=item=>item===undefined?"字段不存在":item===null?"未设置":item===""?"空文字":typeof item==="boolean"?(item?"是":"否"):String(item);
    const labels={id:"商品 ID",category:"分类",image:"主图引用",detailImages:"详情图",price:"价格",regular:"原价",rating:"评分",reviews:"评价数",features:"特点",specifications:"规格",value:"内容"};
    const field=key=>labels[key]||fieldLabels[key]||groupLabels[key]||key;
    const renderValue=item=>{
      if(Array.isArray(item)){
        if(!item.length)return "<p>空列表</p>";
        if(item.every(part=>part===null||typeof part!=="object"))return "<p>"+item.map(part=>safe(text(part))).join(" → ")+"</p>";
        const list="<ol>"+item.map(part=>"<li>"+renderValue(part)+"</li>").join("")+"</ol>";
        return item.length>6?"<details><summary>共 "+item.length+" 项，展开查看</summary>"+list+"</details>":list;
      }
      if(item&&typeof item==="object"){
        const fields=Object.entries(item);
        return fields.length?"<dl>"+fields.map(([key,part])=>"<div><dt>"+safe(field(key))+"</dt><dd>"+renderValue(part)+"</dd></div>").join("")+"</dl>":"<p>空对象</p>";
      }
      return "<p>"+safe(text(item))+"</p>";
    };
    if(entry.path[0]==="config"&&entry.path[1]==="products"&&Array.isArray(value)){
      const other=entry[side==="before"?"after":"before"];
      const peers=new Map((Array.isArray(other)?other:[]).map(item=>[item.id,item]));
      const changes=value.flatMap(item=>{
        const peer=peers.get(item.id);
        const keys=Object.keys(item).filter(key=>key!=="id"&&(!peer||JSON.stringify(item[key])!==JSON.stringify(peer[key])));
        const missing=peer?Object.keys(peer).filter(key=>key!=="id"&&!Object.hasOwn(item,key)):[];
        if(peer&&!keys.length&&!missing.length)return [];
        const locale=side==="before"?originLocales[state.config.defaultLanguage]:state.locales[state.config.defaultLanguage];
        const name=locale?.productText?.[item.id]?.name||item.id;
        return ["<li><strong>"+safe(name)+" · "+safe(item.id)+"</strong>"+(!peer?" · "+(side==="before"?"已删除":"新增"):"")+"<dl>"+[...keys,...missing].map(key=>"<div><dt>"+safe(field(key))+"</dt><dd>"+renderValue(item[key])+"</dd></div>").join("")+"</dl></li>"];
      });
      const order="<p>"+(value.length?value.map(item=>safe(item.id)).join(" → "):"空商品列表")+"</p>";
      return "<small>商品顺序 · "+value.length+" 件</small>"+order+(changes.length?"<details open><summary>商品字段 · "+changes.length+" 件</summary><ul>"+changes.join("")+"</ul></details>":"");
    }
    if(entry.path[0]==="config"&&entry.path[1]==="media"&&typeof value==="string"){
      const src=/\.(?:avif|gif|ico|jpe?g|png|svg|webp)(?:[?#]|$)/i.test(value)?imageUrl(value):"";
      return (src?'<img class="difference-image table-thumb" loading="lazy" src="'+safe(src)+'" alt="'+safe(entry.label)+'">':"")+"<p>"+safe(text(value))+"</p>";
    }
    return renderValue(value);
  }
  function restoreDifference(path) {
    if(publishing||mediaEditor.busy())return toast("请等待当前发布或素材处理完成。",true);
    const entry=draftDifferences().find(item=>JSON.stringify(item.path)===path);
    if(!entry)return toast("这项差异已不存在，请重新核对草稿。");
    const candidate=window.PublishPreview.restore({config:state.config,locales:state.locales},entry);
    if(!validateSnapshot(candidate))return;
    state.config=candidate.config;
    state.locales=candidate.locales;
    dirty({message:"已还原一项草稿修改"});
    render("publish");
    toast("已还原："+entry.label+"。");
  }
  function draftPreview() {
    if(!validateSnapshot())return;
    const config=state.config,language=config.defaultLanguage,locale=state.locales[language];
    const hero=locale.copy.hero,slide=hero.slides?.[0]||hero;
    const brand=config.brand.name;
    const content=value=>safe(String(value??"").replace(/\{brand\}/g,()=>brand).replace(/\{contactEmail\}/g,()=>config.newsletter.contactEmail));
    const heroImage=imageUrl(config.media.heroLifestyle);
    const products=featured().map(item=>{
      const description=locale.productText[item.id]||{},src=imageUrl(config.media[item.image]);
      const price=item.price==null?"价格未设置":new Intl.NumberFormat(locale.format.locale,{style:"currency",currency:config.format.currency}).format(item.price);
      return '<article class="product-card">'+(src?'<div class="product-thumb"><img loading="lazy" src="'+safe(src)+'" alt="'+content(description.name||item.id)+'"></div>':"")+'<div class="product-info"><small>'+safe(item.id)+"</small><h3>"+content(description.name||item.id)+"</h3><p>"+content(description.summary||description.description)+"</p><strong>"+safe(price)+"</strong></div></article>";
    }).join("");
    modal('<section class="modal draft-preview" role="dialog" aria-modal="true" aria-labelledby="draft-preview-title"><header class="modal-header"><div><h2 id="draft-preview-title">'+safe(brand)+' · 草稿预览</h2><p>仅预览首页首图和推荐商品；完整交互请在发布后核对线上网站。</p></div><button class="modal-close" data-action="close-modal" aria-label="关闭草稿预览">×</button></header><div class="modal-body" lang="'+safe(language)+'"><p class="panel-description">品牌：'+safe(brand)+" · 默认语言："+safe(language==="es"?"Español":"English")+'</p><section class="overview-hero">'+(heroImage?'<img src="'+safe(heroImage)+'" alt="'+content(hero.heroCaption||brand)+'">':"")+"<div><small>"+content(slide.eyebrow)+"</small><h2>"+content([slide.title,slide.title2].filter(Boolean).join(" "))+"</h2><p>"+content(hero.description||slide.description)+'</p></div></section><section class="section-block"><h3>'+content(locale.copy.trending?.title||"首页推荐商品")+'</h3><div class="product-grid">'+(products||"<p>尚未选择推荐商品。</p>")+'</div></section></div><footer class="modal-footer"><a class="button button-secondary" href="https://atohome.cn/" target="_blank" rel="noopener noreferrer">打开线上网站</a><button class="button button-primary" data-action="close-modal">返回编辑</button></footer></section>');
  }
  function baselineStale() {
    return Boolean(state.baseline&&remoteBaseline.head&&state.baseline!==remoteBaseline.head);
  }
  function renderPublish() {
    const gh=tokenSettings(),connected=Boolean(!configError&&gh.owner&&gh.repo&&gh.branch&&serverConfig.cloudflare),ready=connected&&Boolean(state.baseline)&&remoteBaseline.status!=='checking';
    const entries=draftDifferences();
    const statusText=configError||(!connected?'部署连接未就绪':!state.baseline?'缺少生产基线':serverConfig.activeOperation?'有待核对的发布操作':'连接与基线已就绪');
    const changes=entries.map(entry=>'<article class="draft-change"><div class="form-section-header"><h3>'+safe(entry.label)+'</h3><button class="button button-secondary button-small" data-action="restore-difference" data-path="'+safe(JSON.stringify(entry.path))+'">还原此项</button></div><div class="diff-pair form-grid"><section><h4>原值</h4>'+differenceValue(entry.before,entry,'before')+'</section><section><h4>草稿值</h4>'+differenceValue(entry.after,entry,'after')+'</section></div></article>').join('');
    const staleBaseline=baselineStale();
    const baselineNote=!state.baseline?'缺失，已阻止提交':staleBaseline?'远端最新 '+remoteBaseline.head.slice(0,7)+'（本机基线已过期）':remoteBaseline.status==='current'?'与远端同步（'+remoteBaseline.head.slice(0,7)+'）':remoteBaseline.status==='checking'?'正在检查远端基线…':remoteBaseline.status==='unavailable'?'远端检查失败，请重试':state.baseline;
    const baselineAlert=staleBaseline?'<div class="baseline-alert" role="alert"><strong>远端主分支已有新提交（'+safe((state.baseline||'').slice(0,7))+' → '+safe(remoteBaseline.head.slice(0,7))+'）</strong><p>直接提交会因基线冲突被拒绝。请先下载 JSON 备份，再刷新页面加载最新线上版本后合并修改。</p><div class="heading-actions"><button type="button" class="button button-secondary button-small" data-action="backup">下载 JSON 备份</button><button type="button" class="button button-primary button-small" data-action="reload-latest">刷新拉取最新线上版本</button></div></div>':'';
    $('#view-publish').innerHTML=pageHead('CLOUDFLARE PAGES · SITE PUBLISHING','站点发布','核对草稿后提交，再跟踪对应的生产部署。')+
    '<section class="release-summary form-section"><div class="form-section-header"><div><h2>发布目标</h2><p>配置和本次引用的上传素材将合并为一次提交。</p></div><span class="status-pill '+(staleBaseline?'warn':ready?'':'neutral')+'">'+safe(staleBaseline?'远端基线已更新':statusText)+'</span></div>'+baselineAlert+'<div class="file-list"><div><span>目标仓库</span><code>'+safe(gh.owner&&gh.repo?gh.owner+'/'+gh.repo:'未连接')+'</code></div><div><span>目标分支</span><code>'+safe(gh.branch||'未连接')+'</code></div><div><span>Cloudflare Pages</span><code>'+safe(serverConfig.cloudflare?.project||'未连接')+'</code></div><div><span>草稿基线</span><code>'+safe(baselineNote)+'</code></div></div><div class="heading-actions"><button class="button button-primary" data-action="commit" '+(ready&&!serverConfig.activeOperation&&!staleBaseline?'':'disabled')+'>提交到 GitHub</button><button class="button button-secondary" data-action="draft-preview">预览草稿</button><button class="button button-secondary" data-action="check-baseline" '+(connected&&remoteBaseline.status!=='checking'?'':'disabled')+'>检查远端基线</button><button class="button button-secondary" data-action="open-connections">检查连接</button></div><p class="panel-description">'+(serverConfig.activeOperation?'请先在下方核对原操作或取消未提交操作。':'提交前仍需核对改动和确认仓库；GitHub 提交成功不代表网站部署完成。')+'</p></section>'+
    '<section class="form-section"><div class="form-section-header"><div><h2>草稿差异 <span class="status-pill neutral">'+entries.length+' 项</span></h2><p>与最近一次已确认发布的快照比较。数组整组还原；还原前校验商品、素材与双语内容的引用关系。</p></div></div>'+(comparisonNotice?'<p class="warning" role="note">'+safe(comparisonNotice)+'</p>':'')+(changes||'<p class="panel-description">没有内容差异。</p>')+'</section>'+
    '<section class="form-section"><div class="form-section-header"><div><h2>Cloudflare Pages 部署</h2><p>状态仅对应最近一次提交的 commit SHA。</p></div><button class="button button-secondary button-small" data-action="retry-deployment">重新查询</button></div><div id="deployment-status" class="deployment-status" aria-live="polite"><div class="deployment-status-copy"><span class="status-pill neutral" data-deployment-label>尚无提交记录</span><p data-deployment-message>提交配置后，部署进展会显示在这里。</p><small data-deployment-detail></small></div><a class="button button-secondary button-small" data-deployment-link hidden target="_blank" rel="noopener noreferrer">打开部署</a></div></section>'+
    '<details class="form-section"><summary>备份与导出</summary><p>JSON 备份包含本机草稿和上传素材；ZIP 发布包包含配置、素材及图片适配信息。Pages 单文件上限为 25 MiB。</p><p>最近保存：'+safe(state.saved?new Date(state.saved).toLocaleString('zh-CN'):'尚未保存')+'</p><div class="heading-actions"><button class="button button-secondary" data-action="backup">下载 JSON 备份</button><button class="button button-secondary" data-action="export">下载发布包</button></div></details>'+
    expertTools()+'<details class="form-section"><summary>维护操作 · 放弃草稿</summary><p>恢复当前页面加载时的配置，会放弃本机未发布的修改。请先下载备份。</p><button class="button button-secondary" data-action="reset">恢复初始配置</button></details>';
    const status=document.createElement('section');status.className='form-section';
    status.innerHTML='<h2>发布操作核对</h2><p id="publication-result" aria-live="polite">'+safe(serverConfig.activeOperation?'待核对操作 '+serverConfig.activeOperation:state.baseline?'草稿基线 '+state.baseline:'草稿缺少生产基线，发布已阻止。请备份后从最新生产版本恢复编辑。')+'</p><div class="heading-actions"><button class="button button-secondary" data-action="reconcile-publication">核对原操作</button><button class="button button-secondary" data-action="abort-publication">取消未提交操作</button></div>';
    $('#view-publish').append(status);
    renderDeploymentStatus();
  }

  function renderDeploymentStatus(snapshot=deploymentStatus.current()) {
    const root=$('#deployment-status');
    if(!root)return;
    const labels={idle:'尚无提交记录',checking:'正在查询',waiting:'等待部署',building:'构建中',success:'部署成功',failed:'部署失败',canceled:'部署已取消',skipped:'部署已跳过',unavailable:'状态不可用',unauthorized:'需要重新登录'};
    const messages={
      idle:'提交配置后，部署进展会显示在这里。',
      checking:'正在查询此提交对应的 Cloudflare Pages 部署。',
      waiting:'GitHub 已接收提交，Cloudflare 尚未发现匹配的生产部署。',
      building:'Cloudflare 正在处理此提交。',
      success:'此提交已成功部署到 Cloudflare Pages。',
      failed:'Cloudflare 未能完成此提交的生产部署。',
      canceled:'Cloudflare 已取消此提交的部署。',
      skipped:'Cloudflare 已跳过此提交的部署。',
      unavailable:snapshot.message||'部署状态服务暂时不可用；GitHub 提交结果不受影响。',
      unauthorized:'后台登录已失效，请重新登录。本机草稿仍然保留。',
    };
    const label=root.querySelector('[data-deployment-label]');
    label.textContent=labels[snapshot.status]||labels.unavailable;
    label.className='status-pill '+(snapshot.status==='success'?'':snapshot.status==='failed'?'deployment-pill--failed':['building','checking'].includes(snapshot.status)?'deployment-pill--active':'neutral');
    root.setAttribute('aria-busy',String(snapshot.status==='checking'));
    root.querySelector('[data-deployment-message]').textContent=messages[snapshot.status]||messages.unavailable;
    const details=[];
    if(snapshot.sha)details.push('提交 '+snapshot.sha);
    if(snapshot.stage)details.push('阶段 '+snapshot.stage);
    if(snapshot.checkedAt){const checked=new Date(snapshot.checkedAt);details.push('状态更新时间 '+(Number.isNaN(checked.getTime())?'未知':checked.toLocaleTimeString('zh-CN')))}
    if(snapshot.persistenceWarning)details.push('SHA 未能保存到浏览器，刷新后无法恢复查询');
    if(snapshot.submittedAt){const date=new Date(snapshot.submittedAt);details.push('提交时间 '+(Number.isNaN(date.getTime())?'未知':date.toLocaleString('zh-CN')))}
    if(snapshot.attempts)details.push('自动检查 '+snapshot.attempts+'/12');
    if(snapshot.pollingComplete)details.push('自动检查已暂停，可手动重试');
    root.querySelector('[data-deployment-detail]').textContent=details.join(' · ');
    const link=root.querySelector('[data-deployment-link]');
    link.textContent=snapshot.status==='unauthorized'?'重新登录':'打开部署';
    if(snapshot.status==='unauthorized'){link.href='/admin/';link.removeAttribute('target');link.hidden=false}
    else if(snapshot.status==='success'&&snapshot.url){link.href=snapshot.url;link.target='_blank';link.hidden=false}
    else{link.removeAttribute('href');link.hidden=true}
    const retry=root.closest('section').querySelector('[data-action="retry-deployment"]');
    if(retry)retry.disabled=!snapshot.sha||['checking','unauthorized'].includes(snapshot.status);
  }

  function sectionTabs(items,selected,action) {return '<div class="section-tabs">'+Object.entries(items).map(([id,label])=>'<button data-action="'+action+'" data-id="'+id+'" aria-pressed="'+(selected===id)+'">'+label+'</button>').join('')+'</div>'}
  function navigationModal() {
    modal('<section class="modal navigation-modal" role="dialog" aria-modal="true" aria-label="后台导航"><header class="modal-header"><h2>atohome</h2><button class="modal-close" data-action="close-modal" aria-label="关闭导航">×</button></header><nav>'+Object.entries(titles).filter(([view])=>view!=='geo'||state.canManageGeo).map(([view,label])=>action(view,label)).join('')+'</nav><footer class="modal-footer"><div class="admin-identity" aria-label="当前登录 GitHub 用户"><span class="admin-avatar" data-admin-avatar aria-hidden="true">?</span><span class="admin-identity-text"><strong data-admin-login></strong><small>GitHub ID · <span data-admin-id>—</span></small></span></div><button class="quiet-button" data-action="logout">退出后台</button></footer></section>');
    syncAdminIdentityNodes();
  }
  function render(name=state.view) {
    if (name === 'geo' && !geoAction()) name = 'dashboard';
    clearGuideTarget();
    const enteringPublish=name==='publish'&&state.view!=='publish';
    if(name!==state.view)checklistOpen=false;
    if(state.view==='settings'&&name!=='settings') $$('[data-connection][data-key="token"]').forEach(input=>input.value='');
    state.view=name;$$('.view').forEach(el=>el.classList.remove('is-visible'));$('#view-'+name)?.classList.add('is-visible');$$('.nav-item').forEach(el=>{const active=el.dataset.view===name;el.classList.toggle('is-active',active);if(active)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current')});$('#breadcrumb-current').textContent=titles[name]||name;
    ({dashboard:renderDashboard,products:renderProducts,home:renderHome,content:renderContent,geo:renderGeo,media:renderMedia,settings:renderSettings,publish:renderPublish}[name]||renderDashboard)();
    if(enteringPublish&&!configError&&serverConfig.github)checkRemoteBaseline({silent:true});
    $('#nav-product-count').textContent=state.config.products.length;
    const errors=model.validate({config:state.config,locales:state.locales});
    showErrors(errors);
    renderGuide(errors);
  }

  function modal(html) {
    if(!$('#modal-root').firstElementChild)modalTrigger=document.activeElement;
    $('#modal-root').innerHTML='<div class="modal-backdrop" data-modal-backdrop>'+html+'</div>';
    document.body.classList.add('modal-open');
    $('.admin-shell').inert=true;
    const dialog=$('.modal');
    if(!dialog.hasAttribute('aria-labelledby')&&!dialog.hasAttribute('aria-label')){
      const title=dialog.querySelector('h2');
      if(title){title.id='editor-modal-title';dialog.setAttribute('aria-labelledby',title.id)}
    }
    const description=dialog.querySelector('.modal-header p');
    if(description&&!dialog.hasAttribute('aria-describedby')){
      if(!description.id)description.id='editor-modal-description';
      dialog.setAttribute('aria-describedby',description.id);
    }
    const close=dialog.querySelector('.modal-close');
    if(close){if(!close.hasAttribute('aria-label'))close.setAttribute('aria-label','关闭');close.title=close.getAttribute('aria-label')}
    dialog.querySelectorAll('.field').forEach((field,index)=>{
      const label=field.querySelector('label'),control=field.querySelector('input,select,textarea');
      if(!label||!control)return;
      if(!control.id)control.id='modal-field-'+index;
      label.htmlFor=control.id;
    });
    (dialog.querySelector('[data-modal-initial-focus]')||dialog.querySelector('input:not([readonly]):not([type="hidden"]),select,textarea')||dialog.querySelector('button'))?.focus({preventScroll:true});
  }
  function closeModal() {
    if(modalRequest){finishModalRequest(null);return}
    $('#modal-root').innerHTML='';
    document.body.classList.remove('modal-open');
    $('.admin-shell').inert=false;
    if(modalTrigger?.isConnected)modalTrigger.focus();
    else $('.nav-item.is-active')?.focus();
    modalTrigger=null;
    pendingPublication=null;
    modalUploads={};
  }
  function requestModal({title,description,confirmLabel='确认',danger=false,notice=false,field,validate}) {
    const suspended=$('#modal-root').firstElementChild,active=document.activeElement;
    return new Promise(resolve=>{
      modalRequest={resolve,suspended,active,validate};
      const control=field?'<div class="field"><label for="request-value">'+safe(field.label)+'</label>'+(field.multiline?'<textarea id="request-value" name="value" data-modal-initial-focus>'+safe(field.value||'')+'</textarea>':'<input id="request-value" name="value" value="'+safe(field.value||'')+'" placeholder="'+safe(field.placeholder||'')+'" autocomplete="off" data-modal-initial-focus>')+'</div>':'';
      modal('<form class="modal modal-compact'+(danger?' modal-danger':'')+'" role="dialog" aria-modal="true" aria-labelledby="request-title" aria-describedby="request-description" data-modal-request novalidate><header class="modal-header"><div><h2 id="request-title">'+safe(title)+'</h2></div><button type="button" class="modal-close" data-action="close-modal" aria-label="关闭">×</button></header><div class="modal-body"><p class="modal-description" id="request-description">'+safe(description)+'</p>'+control+'</div><footer class="modal-footer">'+(notice?'':'<button type="button" class="button button-secondary" data-action="close-modal" '+(field?'':'data-modal-initial-focus')+'>取消</button>')+'<button type="submit" class="button '+(danger?'button-danger-solid':'button-primary')+'" '+(notice?'data-modal-initial-focus':'')+'>'+safe(confirmLabel)+'</button></footer></form>');
    });
  }
  function finishModalRequest(value) {
    const request=modalRequest;
    modalRequest=null;
    // Keep the actual editor nodes so cancelling a confirmation preserves unsaved fields and scroll.
    if(request.suspended){$('#modal-root').replaceChildren(request.suspended);request.active?.focus({preventScroll:true})}
    else closeModal();
    request.resolve(value);
  }
  function submitModalRequest(event) {
    if(!event.target.matches('[data-modal-request]')||!modalRequest)return;
    event.preventDefault();
    const control=event.target.elements.namedItem('value'),value=control?control.value:true;
    const error=modalRequest.validate?.(value);
    if(error){fieldError(control,error);control.focus();return}
    finishModalRequest(value);
  }
  function editorKeyboard(event) {
    const dialog=$('.modal');
    if(!dialog){
      if(event.key==='Escape' && checklistOpen){event.preventDefault();toggleChecklist()}
      return;
    }
    if(event.key==='Escape'){event.preventDefault();closeModal();return}
    if(event.key!=='Tab')return;
    const controls=[...dialog.querySelectorAll('button,input,select,textarea,a[href],[tabindex]')].filter(el=>!el.disabled&&el.tabIndex>=0&&el.getClientRects().length);
    const first=controls[0],last=controls[controls.length-1];
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus()}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus()}
  }
  function modalMediaMap() {return {...state.config.media, ...modalUploads};}
  function modalMediaLabel(key) {return Object.hasOwn(modalUploads,key)?'新上传 · '+key:mediaEditor.label(key);}
  function modalImageOptions(selected) {
    return Object.entries(modalMediaMap()).filter(([,value])=>!/\.(mp4|webm|mov)(?:[?#]|$)/i.test(value)).map(([key])=>'<option value="'+safe(key)+'" '+(selected===key?'selected':'')+'>'+safe(modalMediaLabel(key))+'</option>').join('');
  }
  function modalDetailImagesHtml(rows) {
    const media=modalMediaMap();
    return '<div class="detail-images-list" data-modal-details>'+(rows.length?rows.map((row,index)=>{
      const src=media[row.image]?imageUrl(media[row.image]):'';
      return '<div class="detail-image-row" data-detail-index="'+index+'"><img class="detail-image-thumb" src="'+safe(src)+'" alt=""><div class="detail-image-fields"><div class="detail-image-top"><select data-detail-field="image" data-index="'+index+'">'+modalImageOptions(row.image)+'</select><button type="button" class="table-order-btn" data-action="modal-move-detail" data-index="'+index+'" data-direction="-1" aria-label="上移详情图 '+(index+1)+'" '+(index===0?'disabled':'')+'>↑</button><button type="button" class="table-order-btn" data-action="modal-move-detail" data-index="'+index+'" data-direction="1" aria-label="下移详情图 '+(index+1)+'" '+(index>=rows.length-1?'disabled':'')+'>↓</button><button type="button" class="remove-row" data-action="modal-remove-detail" data-index="'+index+'" aria-label="删除详情图 '+(index+1)+'">×</button></div><div class="detail-image-alts"><div class="field"><label>EN 图片说明（Alt）</label><input data-detail-field="enAlt" data-index="'+index+'" value="'+safe(row.enAlt||'')+'" placeholder="English alt text"></div><div class="field"><label>ES 图片说明（Alt）</label><input data-detail-field="esAlt" data-index="'+index+'" value="'+safe(row.esAlt||'')+'" placeholder="Texto alternativo en español"></div></div></div></div>';
    }).join(''):'<p class="field-help">暂未配置详情图；可从现有素材添加或直接上传新详情图。</p>')+'</div><div class="detail-image-actions"><button type="button" class="inline-add" data-action="modal-add-detail">＋ 添加现有详情图</button><label class="button button-secondary button-small upload-button">↑ 上传新详情图<input type="file" accept="image/jpeg,image/png,image/webp" data-modal-upload="detail"></label><span class="upload-progress" data-modal-upload-status role="status" aria-live="polite"></span></div>';
  }
  function readModalDetails() {
    return [...$$('.modal .detail-image-row')].map(row=>({
      image:row.querySelector('[data-detail-field="image"]').value,
      enAlt:row.querySelector('[data-detail-field="enAlt"]').value.trim(),
      esAlt:row.querySelector('[data-detail-field="esAlt"]').value.trim(),
    }));
  }
  function redrawModalDetails(rows) {
    const wrap=$('.modal [data-detail-wrap]');
    if(wrap)wrap.innerHTML=modalDetailImagesHtml(rows);
  }
  function productModal(id='',cloneFrom='',presetId='') {
    modalUploads={};
    const sourceId=id||cloneFrom;
    const defaultImage=Object.keys(state.config.media).find(key=>/\.webp$|\.png$|\.jpe?g$|\.svg$/i.test(state.config.media[key]))||'';
    const item=sourceId?copy(product(sourceId)):{id:'new-product',category:state.config.categoryIds[0],image:defaultImage,price:null,regular:null,rating:null,reviews:null};
    if(cloneFrom)item.id=presetId||(cloneFrom+'-copy');
    const isNew=!id;
    const categoryOptions=state.config.categoryIds.map(key=>'<option value="'+safe(key)+'" '+(item.category===key?'selected':'')+'>'+safe(category(key))+'</option>').join('');
    const enSource=state.locales.en.productText?.[sourceId]||{},esSource=state.locales.es.productText?.[sourceId]||{};
    const detailRows=(item.detailImages||[]).map((key,i)=>({image:key,enAlt:enSource.detailImageAlts?.[i]||'',esAlt:esSource.detailImageAlts?.[i]||''}));
    const localeFields=lang=>{const t=state.locales[lang].productText?.[sourceId]||{name:'',badge:'',summary:'',description:'',features:[],specifications:[]};return '<div class="modal-section"><h3>'+lang.toUpperCase()+' · '+(lang==='en'?'English':'Español')+'</h3><div class="form-grid"><div class="field"><label>商品名</label><input data-modal-locale="'+lang+'" data-field="name" value="'+safe(t.name)+'"></div><div class="field"><label>徽章</label><input data-modal-locale="'+lang+'" data-field="badge" value="'+safe(t.badge)+'"></div><div class="field full"><label>摘要</label><input data-modal-locale="'+lang+'" data-field="summary" value="'+safe(t.summary)+'"></div><div class="field full"><label>详细描述</label><textarea data-modal-locale="'+lang+'" data-field="description">'+safe(t.description)+'</textarea></div><div class="field full"><label>功能列表 · 每行一条</label><textarea data-modal-locale="'+lang+'" data-field="features">'+safe((t.features||[]).join('\n'))+'</textarea></div><div class="field full"><label>产品规格</label>'+modalSpecifications(lang,t.specifications||[])+'</div></div></div>'};
    const mainSrc=state.config.media[item.image]?imageUrl(state.config.media[item.image]):'';
    modal('<section class="modal" role="dialog" aria-modal="true" aria-labelledby="product-modal-title"><header class="modal-header"><div><h2 id="product-modal-title">'+(cloneFrom?'复制商品 · 基于 '+safe(cloneFrom):isNew?'新增商品':'编辑商品 · '+safe(id))+'</h2><p>管理商品信息、详情图与英文、西班牙文内容。</p></div><button class="modal-close" data-action="close-modal" aria-label="关闭">×</button></header><div class="modal-body"><div class="form-grid"><div class="field"><label>稳定 ID</label><input data-modal-shared="id" value="'+safe(item.id)+'" '+(isNew?'':'readonly')+'></div><div class="field"><label>分类</label><select data-modal-shared="category">'+categoryOptions+'</select></div><div class="field full"><label>商品主图</label><div class="modal-main-image"><img class="modal-image-preview" data-modal-main-preview src="'+safe(mainSrc)+'" alt=""><select data-modal-shared="image">'+modalImageOptions(item.image)+'</select><label class="button button-secondary button-small upload-button">↑ 上传新主图<input type="file" accept="image/jpeg,image/png,image/webp" data-modal-upload="main"></label></div></div><div class="field"><label>售价</label><input type="number" step="0.01" data-modal-shared="price" value="'+safe(item.price??'')+'"></div><div class="field"><label>原价</label><input type="number" step="0.01" data-modal-shared="regular" value="'+safe(item.regular??'')+'"></div><div class="field"><label>评分</label><input type="number" step="0.1" data-modal-shared="rating" value="'+safe(item.rating??'')+'"></div><div class="field"><label>评价数</label><input type="number" data-modal-shared="reviews" value="'+safe(item.reviews??'')+'"></div></div><div class="modal-section"><h3>商品详情图（detailImages）</h3><div data-detail-wrap>'+modalDetailImagesHtml(detailRows)+'</div></div>'+localeFields('en')+localeFields('es')+'</div><footer class="modal-footer"><button class="button button-danger button-small modal-footer-start" data-action="delete-product" data-id="'+safe(id)+'" '+(isNew?'hidden':'')+'>删除商品</button><button class="button button-secondary button-small" data-action="close-modal">取消</button><button class="button button-primary button-small" data-action="save-product" data-id="'+safe(id)+'">保存商品</button></footer></section>');
  }
  async function handleModalImageUpload(input) {
    const file=input.files?.[0];
    if(!file)return;
    const targetKind=input.dataset.modalUpload,status=$('.modal [data-modal-upload-status]');
    input.disabled=true;
    if(status)status.textContent='正在优化并保存图片…';
    toast('正在优化并保存图片到本机草稿…');
    try {
      const record=await uploads.upload(file,'image');
      const key='upload_products_'+record.path.split('/').pop().split('.')[0].replaceAll('-','');
      modalUploads[key]=record.path;
      const mainSelect=$('.modal [data-modal-shared="image"]');
      if(mainSelect){
        const current=targetKind==='main'?key:mainSelect.value;
        mainSelect.innerHTML=modalImageOptions(current);
        mainSelect.value=current;
        const preview=$('.modal [data-modal-main-preview]');
        if(preview)preview.src=imageUrl(modalMediaMap()[current]);
      }
      const rows=readModalDetails();
      if(targetKind==='detail')rows.push({image:key,enAlt:'',esAlt:''});
      redrawModalDetails(rows);
      if(status)status.textContent='图片已上传，保存商品后生效。';
      toast(targetKind==='main'?'新主图已就绪，请点击「保存商品」。':'新详情图已添加到列表，请填写双语 Alt 后保存商品。');
    } catch(error) {
      if(status)status.textContent='上传失败：'+error.message;
      toast('上传失败：'+error.message,true);
    } finally {
      input.disabled=false;
      input.value='';
    }
  }
  function saveProduct(button) {
    const modalEl=$('.modal'),id=button.dataset.id,shared=id?copy(product(id)):{},candidate=copy({config:state.config,locales:state.locales});
    modalEl.querySelectorAll('[data-modal-shared]').forEach(input=>{const key=input.dataset.modalShared;shared[key]=['price','regular','rating','reviews'].includes(key)?(input.value===''?null:Number(input.value)):input.value.trim()});
    if(!window.ConfigEditorModel.stableId(shared.id)){const input=modalEl.querySelector('[data-modal-shared="id"]');fieldError(input,'ID 只能使用小写字母、数字和短横线。');return}
    const detailRows=readModalDetails();
    for(const key of [shared.image, ...detailRows.map(r=>r.image)])if(Object.hasOwn(modalUploads,key))candidate.config.media[key]=modalUploads[key];
    if(detailRows.length)shared.detailImages=detailRows.map(r=>r.image);
    else delete shared.detailImages;
    if(id)candidate.config.products[candidate.config.products.findIndex(item=>item.id===id)]=shared;
    else candidate.config.products.push(shared);
    const prodIndex=candidate.config.products.findIndex(item=>item.id===shared.id);
    modalEl.querySelectorAll('[data-modal-shared]').forEach(input=>input.dataset.modelPath='config.products.'+prodIndex+'.'+input.dataset.modalShared);
    modalEl.querySelectorAll('.detail-image-row').forEach((row,idx)=>{
      row.querySelector('[data-detail-field="image"]').dataset.modelPath='config.products.'+prodIndex+'.detailImages.'+idx;
      row.querySelector('[data-detail-field="enAlt"]').dataset.modelPath='locales.en.productText.'+shared.id+'.detailImageAlts.'+idx;
      row.querySelector('[data-detail-field="esAlt"]').dataset.modelPath='locales.es.productText.'+shared.id+'.detailImageAlts.'+idx;
    });
    ['en','es'].forEach(lang=>{const target=candidate.locales[lang].productText[shared.id]??={};modalEl.querySelectorAll('[data-modal-locale="'+lang+'"]').forEach(input=>{const key=input.dataset.field;target[key]=key==='features'?splitLines(input.value):input.value.trim();input.dataset.modelPath='locales.'+lang+'.productText.'+shared.id+'.'+key});target.specifications=readModalSpecs(lang);if(detailRows.length)target.detailImageAlts=detailRows.map(r=>lang==='en'?r.enAlt:r.esAlt);else delete target.detailImageAlts;modalEl.querySelectorAll('[data-modal-specs="'+lang+'"] [data-modal-spec-field]').forEach(input=>input.dataset.modelPath='locales.'+lang+'.productText.'+shared.id+'.specifications.'+input.dataset.index+'.'+input.dataset.modalSpecField)});
    if(!validateSnapshot(candidate,modalEl.querySelector('.modal-body')))return;
    state.config=candidate.config;state.locales=candidate.locales;
    modalUploads={};
    dirty();closeModal();render('products');toast('商品已保存到本地草稿。');
  }
  function moveProduct(el) {
    const id=el.dataset.id,dir=Number(el.dataset.direction),list=filteredProducts(),pos=list.findIndex(item=>item.id===id),peer=list[pos+dir];
    if(pos<0||!peer)return;
    const from=state.config.products.findIndex(item=>item.id===id),to=state.config.products.findIndex(item=>item.id===peer.id);
    if(from<0||to<0)return;
    [state.config.products[from],state.config.products[to]]=[state.config.products[to],state.config.products[from]];
    dirty({message:'已调整商品目录顺序'});
    render('products');
    toast('已调整商品顺序：'+(state.locales.en.productText[id]?.name||id));
  }
  function duplicateProduct(id) {
    if(!product(id))return;
    const existing=new Set(state.config.products.map(item=>item.id));
    let candidate=id+'-copy',n=2;
    while(existing.has(candidate)){candidate=id+'-copy-'+n;n++;}
    productModal('',id,candidate);
  }
  function loadBuiltInStory(slug) {
    const source=(Array.isArray(window.JOURNAL_ARTICLES)?window.JOURNAL_ARTICLES:[]).find(item=>item.slug===slug);
    if(!source)return toast('未找到该内置文章。',true);
    state.config.geo=state.config.geo||{};
    state.config.geo.stories=Array.isArray(state.config.geo.stories)?state.config.geo.stories:[];
    if(state.config.geo.stories.some(item=>item.slug===slug))return toast('该文章已在下方草稿列表中。');
    const cleanImg=String(source.image||'').replace(/^\/+/,'');
    const matchedKey=Object.entries(state.config.media).find(([,v])=>String(v).replace(/^\/+/,'')===cleanImg)?.[0];
    const toBody=blocks=>window.GeoWorkbench?.blocksToBody?window.GeoWorkbench.blocksToBody(blocks):'';
    state.config.geo.stories.push({
      slug:source.slug,status:source.status||'published',topic:source.topic||'craft',date:source.date||new Date().toISOString().slice(0,10),
      image:matchedKey||cleanImg,
      locales:{
        en:{title:source.locales?.en?.title||'',description:source.locales?.en?.description||'',imageAlt:source.locales?.en?.imageAlt||'',author:source.locales?.en?.author||'atohome',body:toBody(source.locales?.en?.blocks)},
        es:{title:source.locales?.es?.title||'',description:source.locales?.es?.description||'',imageAlt:source.locales?.es?.imageAlt||'',author:source.locales?.es?.author||'atohome',body:toBody(source.locales?.es?.blocks)},
      },
    });
    dirty({message:'已载入内置文章到草稿'});
    render('geo');
    toast('已将内置文章载入草稿，可直接编辑并在发布后覆盖。');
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
  async function deleteProduct(id) {
    if(!id||!product(id))return;
    if(state.config.featuredProducts.includes(id)&&!featured().some(item=>item.id!==id)){
      return toast('这是最后一件首页推荐商品，请先在「首页内容」更换推荐商品。',true);
    }
    if(!await requestModal({title:'删除商品？',description:'商品 '+id+' 将从草稿和首页推荐中移除，英文与西班牙文文案也会一并删除。',confirmLabel:'删除商品',danger:true}))return;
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
  async function addCategory() {
    const raw=await requestModal({title:'新增商品分类',description:'分类标识只支持小写字母、数字和短横线，创建后可分别编辑双语名称。',confirmLabel:'创建分类',field:{label:'分类标识',placeholder:'例如：humidifier'},validate:value=>!window.ConfigEditorModel.stableId(value.trim())?'请使用小写字母、数字和短横线。':state.config.categoryIds.includes(value.trim())?'该分类已存在，请使用其他标识。':''});
    if(raw===null)return;
    const id=raw.trim();state.config.categoryIds.push(id);state.locales.en.categories[id]=id;state.locales.es.categories[id]=id;if(state.locales.en.copy?.catalog?.categoryDescriptions)state.locales.en.copy.catalog.categoryDescriptions[id]='Explore OEM & ODM '+id+' models.';if(state.locales.es.copy?.catalog?.categoryDescriptions)state.locales.es.copy.catalog.categoryDescriptions[id]='Explora los modelos OEM y ODM de '+id+'.';dirty();render('products');toast('分类已添加到本地草稿。');
  }
  async function deleteCategory(id) {
    if(state.config.products.some(item=>item.category===id))return toast('该分类仍有商品，请先调整商品分类。',true);
    if(!await requestModal({title:'删除分类？',description:'分类 '+id+' 及其英文、西班牙文名称将从草稿中移除。',confirmLabel:'删除分类',danger:true}))return;
    state.config.categoryIds=state.config.categoryIds.filter(item=>item!==id);removePath(state.locales.en,'categories.'+id);removePath(state.locales.es,'categories.'+id);removePath(state.locales.en,'copy.catalog.categoryDescriptions.'+id);removePath(state.locales.es,'copy.catalog.categoryDescriptions.'+id);dirty();render('products');
  }
  function chooseFeatured() {
    const selected=[...new Set(state.config.featuredProducts)].filter(id=>product(id));
    const others=state.config.products.filter(item=>!selected.includes(item.id)).map(item=>item.id);
    modal('<section class="modal featured-choice-modal" role="dialog" aria-modal="true" aria-labelledby="featured-choice-title" aria-describedby="featured-choice-description"><header class="modal-header"><div><h2 id="featured-choice-title">选择首页推荐商品</h2><p id="featured-choice-description">勾选要展示的商品。现有推荐保留顺序，新选商品追加到末尾；保存后可在首页上移、下移。</p></div><button type="button" class="modal-close" data-action="close-modal" aria-label="关闭">×</button></header><div class="modal-body">'+
      (selected.length?'<section class="modal-section"><h3>当前推荐 · '+selected.length+' 件</h3>'+featuredChoiceCards(selected,true)+'</section>':'')+
      (others.length?'<section class="modal-section"><h3>其他商品 · '+others.length+' 件</h3>'+featuredChoiceCards(others,false)+'</section>':'')+
      '<p id="featured-choice-error" class="field-help" role="alert"></p></div><footer class="modal-footer"><button type="button" class="button button-secondary" data-action="close-modal">取消</button><button type="button" class="button button-primary" data-action="save-featured-choice">保存推荐</button></footer></section>');
    $('.featured-choice-modal [data-action="save-featured-choice"]').addEventListener('click',saveFeaturedChoice);
  }
  function featuredChoiceCards(ids,selected) {
    return '<div class="featured-choice-grid form-grid">'+ids.map((id,index)=>{
      const item=product(id);
      return '<label class="featured-choice asset-choice"><input type="checkbox" data-featured-choice value="'+safe(id)+'" '+(selected?'checked':'')+' aria-describedby="featured-choice-error"><img loading="lazy" src="'+safe(imageUrl(state.config.media[item.image]))+'" alt=""><span><strong>'+safe(featuredName(id))+'</strong><small>'+safe(category(item.category,'en'))+(selected?' · 推荐 '+(index+1):'')+'</small></span></label>';
    }).join('')+'</div>';
  }
  function saveFeaturedChoice(event) {
    event.stopPropagation();
    const ids=$$('.featured-choice-modal [data-featured-choice]:checked').map(input=>input.value);
    if(!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!product(id))) {
      $('#featured-choice-error').textContent='请至少选择一件已存在且不重复的商品。';
      $('.featured-choice-modal [data-featured-choice]')?.focus();
      return;
    }
    state.config.featuredProducts=ids;
    closeModal();saveFeatured();
  }

  async function connectionAction(kind,action) {
    if(publishing)return;
    if(action==='disconnect'&&!await requestModal({title:'断开连接？',description:'断开将影响全部管理员。服务端会删除此连接和凭据，已有草稿会保留。',confirmLabel:'断开连接',danger:true}))return;
    const credential=$('#connection-'+kind+'-token');
    if(action!=='disconnect'&&credential.required&&!credential.value.trim()){
      credential.focus();
      return toast(kind==='github'?'请输入 GitHub PAT。':'请输入 Cloudflare 只读 API Token。',true);
    }
    const value={};$$('[data-connection="'+kind+'"]').forEach(input=>value[input.dataset.key]=input.value.trim());
    credential.value='';
    try {
      const response=await publisher.request('config/'+kind+(action==='test'?'/test':''),action==='test'?'POST':action==='disconnect'?'DELETE':'PUT',{revision:serverConfig.revision,...(action==='disconnect'?{}:{value})});

      if(action!=='test'){serverConfig=response;configError='';if(state.view==='settings')renderSettings();}
      toast(action==='test'?'测试通过，未保存。要保存新凭据，请重新输入后点“验证并保存”。':action==='disconnect'?'连接已断开。':'连接已验证并保存。');
    } catch(error){toast('连接操作失败：'+error.message,true);}
  }
  async function reconcilePublication(abort=false) {
    try {
      const pending=publisher.pending(),id=pending?.id||serverConfig.activeOperation;
      if(!id)return toast('没有待核对操作。');
      if(abort){
        if(!await requestModal({title:'取消未提交操作？',description:'全站共享的上传进度将被取消，本机草稿保留。',confirmLabel:'确认取消',danger:true}))return;
        await publisher.abort(id);await refreshConnection();render('publish');return toast('未提交操作已取消。');}
      const result=await publisher.reconcile(id);
      if(result.state==='success'){
        deploymentStatus.start(result.sha);
        if(pending&&state.baseline===pending.baseline){
          const snapshot=copy({config:state.config,locales:state.locales});
          const entries=[...window.PublicationContent.files(snapshot),...await window.MediaUploads.publication(snapshot.config.media,uploads.records(),window.ATOHOME_IMAGE_DATA,Object.values(originConfig.media))];
          if(await publisher.matches(entries,pending.files)){state.baseline=result.sha;state.comparison=snapshot;comparisonNotice='';clean();remember();}
        }
      }
      await refreshConnection();render('publish');
      $('#publication-result').textContent='操作 '+id+'：'+result.state+(result.sha?' · '+result.sha:'');
    }catch(error){toast('核对失败：'+error.message,true);}
  }
  function commitReviewModal() {
    if(!pendingPublication)return;
    const {preview}=pendingPublication;
    const changes=preview.changes.map(change=>'<li>'+safe(change)+'</li>').join('');
    modal('<section class="modal commit-modal" role="dialog" aria-modal="true" aria-labelledby="commit-modal-title" aria-describedby="commit-modal-description"><header class="modal-header"><div><span class="commit-modal-kicker">GITHUB PUBLISH · STEP 1 OF 2</span><h2 id="commit-modal-title">核对提交内容</h2><p id="commit-modal-description">先检查本次改动摘要和自动生成的 commit message。</p></div><button class="modal-close" data-action="close-modal" aria-label="取消发布">×</button></header><div class="modal-body commit-modal-body"><section class="commit-review-card" aria-labelledby="commit-changes-title"><div class="commit-card-heading"><h3 id="commit-changes-title">本次改动</h3><span class="commit-count">'+preview.changes.length+' 项</span></div><ul class="commit-change-list">'+changes+'</ul></section><section class="commit-message-card" aria-labelledby="commit-message-title"><div class="commit-card-heading"><h3 id="commit-message-title">Git commit message</h3><span class="commit-generated">自动生成</span></div><code>'+safe(preview.message)+'</code></section></div><footer class="modal-footer"><button class="button button-secondary button-small" data-action="close-modal">取消</button><button class="button button-primary button-small" data-action="commit-next" data-modal-initial-focus>下一步：确认仓库</button></footer></section>');
  }
  function commitTargetModal() {
    if(!pendingPublication)return;
    const {settings}=pendingPublication;
    modal('<section class="modal commit-modal" role="dialog" aria-modal="true" aria-labelledby="commit-target-title" aria-describedby="commit-target-description"><header class="modal-header"><div><span class="commit-modal-kicker">GITHUB PUBLISH · STEP 2 OF 2</span><h2 id="commit-target-title">确认发布目标</h2><p id="commit-target-description">提交会更新所选分支，并触发 Cloudflare Pages 部署。</p></div><button class="modal-close" data-action="close-modal" aria-label="取消发布">×</button></header><div class="modal-body commit-modal-body"><section class="commit-target-card"><div class="commit-target-row"><span>目标仓库</span><code>'+safe(settings.owner)+'/'+safe(settings.repo)+'</code></div><div class="commit-target-row"><span>目标分支</span><code>'+safe(settings.branch)+'</code></div></section><div class="commit-deploy-note" role="note"><span class="commit-deploy-mark" aria-hidden="true">!</span><p>GitHub 提交成功不代表网站已部署完成；请以后台后续显示的 Cloudflare 部署状态为准。</p></div></div><footer class="modal-footer"><button class="button button-secondary button-small" data-action="commit-back">返回改动</button><button class="button button-secondary button-small" data-action="close-modal">取消</button><button class="button button-primary button-small" data-action="commit-confirm" data-modal-initial-focus>确认提交</button></footer></section>');
  }
  function commit() {
    if(publishing||mediaEditor.busy()||!validateSnapshot())return;
    const settings=tokenSettings();
    if(configError||!settings.owner||!serverConfig.cloudflare)return toast('请先在站点设置中连接 Cloudflare 与 GitHub。',true);
    if(!state.baseline)return toast('草稿缺少生产基线，请先备份，再从最新生产版本恢复编辑。',true);
    if(remoteBaseline.status==='checking')return toast('正在检查远端基线，请稍候。');
    if(baselineStale())return toast('草稿基线已过期，请先备份并同步最新版本。',true);
    const activeUploads=window.MediaUploads.referencedRecords(state.config.media,uploads.records());
    const preview=publishPreview({config:state.config,locales:state.locales},activeUploads.length);
    pendingPublication={settings,preview};
    commitReviewModal();
  }
  async function publishCommit() {
    if(publishing||mediaEditor.busy())return;
    const pending=pendingPublication;
    if(!pending)return;
    pendingPublication=null;
    closeModal();
    const {settings,preview}=pending;
    const snapshot=copy({config:state.config,locales:state.locales});
    const publishedComparison=copy(snapshot);
    const configEntries=window.PublicationContent.files(snapshot), media=snapshot.config.media, baseline=state.baseline;
    publishing=true;toast('正在准备素材并创建 GitHub 提交…');
    try{
      const entries=[...configEntries,...await window.MediaUploads.publication(media,uploads.records(),window.ATOHOME_IMAGE_DATA,Object.values(originConfig.media),snapshot.images={})];
      const result=await publisher.commit(settings,preview.message,entries,baseline,snapshot);
      state.baseline=result.sha;
      remoteBaseline={status:'current',head:result.sha,error:''};
      state.comparison=publishedComparison;
      comparisonNotice='';
      deploymentStatus.start(result.sha);
      const unchanged=draftDifferences().length===0;
      if(unchanged)clean();
      remember();render('publish');
      toast(unchanged?'GitHub 提交成功，正在查询 Cloudflare 部署。':'GitHub 提交成功；提交期间的新修改仍保留在草稿，正在查询 Cloudflare 部署。');
    }catch(error){
      await refreshConnection();
      if(state.view==='publish')renderPublish();
      toast('发布未确认。'+error.message.slice(0,160),true);
    }
    finally{publishing=false}
  }
  async function logout() {
    if(loggingOut)return;
    if(publishing||mediaEditor.busy())return toast('请等待当前发布或素材处理完成后退出。',true);
    if(!await requestModal({title:'退出后台？',description:'草稿和上传素材仍保留在此设备。',confirmLabel:'退出后台'}))return;
    if(!remember()&&!await requestModal({title:'草稿尚未保存',description:'继续退出可能丢失尚未保存的修改。建议取消并先下载备份。',confirmLabel:'仍然退出',danger:true}))return;
    const navigate=url=>{leaving=true;window.location.assign(url)};
    loggingOut=true;
    let logoutWarning='',logoutTarget;
    try{
      await window.AccessSession.logout({storage:{removeItem:key=>localStorage.removeItem(key)},stopPolling:()=>deploymentStatus.stop(),navigate:url=>{logoutTarget=url},warn:message=>{logoutWarning=message}});
      if(logoutWarning)await requestModal({title:'本机连接未清除',description:logoutWarning,confirmLabel:'知道了',notice:true});
      navigate(logoutTarget);
    }
    catch{toast('退出失败，未能确认后台会话已结束。请检查网络后重试。',true)}
    finally{loggingOut=false}
  }
  async function reset() {if(!await requestModal({title:'恢复初始配置？',description:'当前本机草稿会被放弃，并恢复为当前页面版本的初始配置。此操作无法撤销。',confirmLabel:'恢复初始配置',danger:true}))return;localStorage.removeItem(DRAFT);state.config=copy(originConfig);state.locales={en:copy(originLocales.en),es:copy(originLocales.es)};state.comparison=copy({config:originConfig,locales:originLocales});comparisonNotice='';state.baseline=window.PUBLICATION_BASELINE;clean();render(state.view);toast('已恢复初始配置。')}
  function expertTools() {
    return '<details class="expert-tools json-card"><summary>专家工具 · JSON 备份与导入</summary><p>导入会先校验完整内容，再下载当前草稿备份。失败时保留现有草稿。</p><div class="heading-actions"><button class="button button-secondary" data-action="backup">下载当前备份</button><button class="button button-secondary" data-action="recover-draft">下载浏览器原始草稿</button><button class="button button-secondary" data-action="import-backup">选择 JSON 备份</button></div><div class="field"><label for="expert-json">完整备份对象（config、locales.en、locales.es）</label><textarea class="code-editor" id="expert-json">'+safe(stringify(cleanObject({config:state.config,locales:state.locales,comparison:state.comparison,baseline:state.baseline})))+'</textarea></div><button class="button button-secondary" data-action="apply-backup">校验、备份并应用</button></details>';
  }
  async function applyBackup(text) {
    let candidate;
    try{candidate=JSON.parse(text)}catch{toast('JSON 格式错误，现有草稿未改动。',true);return}
    if(typeof model.migrate==='function')candidate=model.migrate(candidate).snapshot;
    if(!validateSnapshot(candidate))return;
    const hasComparison=Object.hasOwn(candidate,'comparison');
    let comparison=candidate.comparison;
    if(hasComparison){
      const restoredComparison=restoreDraftSnapshot(comparison);
      if(!restoredComparison)return toast('比较快照结构无效，现有草稿未改动。',true);
      comparison=restoredComparison.snapshot;
    }
    if(!await backup())return;
    try{
      const mapping=await uploads.restore(candidate.uploads||[]);
      for(const [key,path] of Object.entries(candidate.config.media))if(mapping.has(path))candidate.config.media[key]=mapping.get(path);
      await window.MediaUploads.publication(candidate.config.media,uploads.records(),window.ATOHOME_IMAGE_DATA,Object.values(originConfig.media));
      featuredTarget=null;state.config=candidate.config;state.locales=candidate.locales;if(hasComparison){state.comparison=copy({config:comparison.config,locales:comparison.locales});comparisonNotice='';}else comparisonNotice='此备份没有比较快照，已保留此设备当前比较快照；跨设备发布差异未知，不代表备份已发布。';state.baseline=typeof candidate.baseline==='string'?candidate.baseline:null;dirty({message:'已导入本地备份'});render(state.view);toast(hasComparison?'校验通过；已备份原草稿并导入。':comparisonNotice,true);
    }catch(error){toast('导入失败，当前草稿未改动：'+error.message,true)}
  }
  function importBackup(file) {
    const reader=new FileReader();reader.onload=()=>applyBackup(reader.result);reader.onerror=()=>toast('无法读取备份文件，现有草稿未改动。',true);reader.readAsText(file);
  }

  function input(event) {
    const el=event.target;
    if(el.id==='request-value'){if(el.hasAttribute('aria-invalid'))fieldError(el,'');return}
    if(el.id==='product-search'){const position=el.selectionStart;state.query=el.value;state.page=1;render('products');const search=$('#product-search');search.focus();search.setSelectionRange(position,position);return}
    if(el.dataset.localePath){setPath(state.locales[el.dataset.sourceLang],el.dataset.localePath,el.value);const counter=el.closest('.field')?.querySelector('.geo-char-count');if(counter)counter.textContent=el.value.length+' 字符';inlineSaved(el);return}
    if(el.dataset.geoStory!==undefined){const list=(state.config.geo.stories||=[]),story=list[Number(el.dataset.geoStory)];if(!story)return;if(el.dataset.lang){story.locales=story.locales||{en:{},es:{}};story.locales[el.dataset.lang]=story.locales[el.dataset.lang]||{};story.locales[el.dataset.lang][el.dataset.field]=el.value;}else story[el.dataset.field]=el.value;inlineSaved(el);return}
    if(el.dataset.specField){const list=el.closest('[data-spec-list]');state.locales[list.dataset.specLang].productText[list.dataset.specList].specifications[Number(el.dataset.index)][el.dataset.specField]=el.value;inlineSaved(el);return}
    if(el.dataset.category){state.locales[el.dataset.lang].categories[el.dataset.category]=el.value;inlineSaved(el);return}

    if(el.dataset.setting){const path=el.dataset.setting;if(path.startsWith('locale.')){const parts=path.split('.');setPath(state.locales[parts[1]],parts.slice(2).join('.'),el.value)}else {const value=path.startsWith('geo.')&&el.tagName==='SELECT'?el.value==='true':el.type==='number'?(el.value===''?null:Number(el.value)):el.value;setPath(state.config,path,value)}if(path==='newsletter.endpoint')state.config.inquiry.endpoint=el.value;inlineSaved(el);return}
    if(el.dataset.geoList){setPath(state.config,el.dataset.geoList,splitLines(el.value));inlineSaved(el);return}
    if(el.dataset.copyField){const target=state.locales[state.language].productText[el.dataset.id],key=el.dataset.copyField;target[key]=key==='features'?splitLines(el.value):el.value;inlineSaved(el)}
  }

  function click(event) {
    const el=event.target.closest('[data-action]');if(!el)return;
    const action=el.dataset.action;
    if(action==='locate-guide'){locateGuide(el.dataset.id);return}
    if(action==='draft-preview'){draftPreview();return}
    if(action==='restore-difference'){restoreDifference(el.dataset.path);return}
    if(action==='open-connections'){state.settingsSection='connections';render('settings');return}
    if(action==='menu'){navigationModal();return}
    if(mediaEditor.click?.(el))return;
    if(action==='content-section'){state.contentSection=el.dataset.id;render('content');document.querySelector('[data-action="content-section"][aria-pressed="true"]')?.focus({preventScroll:true});return}
    if(action==='geo-section'){state.geoSection=el.dataset.id;render('geo');return}
    if(action==='geo-content-tab'){state.geoContentTab=el.dataset.id;render('geo');return}
    if(action==='geo-thin-filter'){state.geoOnlyThin=el.dataset.id==='thin';render('geo');return}
    if(action==='geo-jump'){state.geoSection=el.dataset.section||'content';if(el.dataset.tab)state.geoContentTab=el.dataset.tab;state.geoOnlyThin=el.dataset.thin==='1';render('geo');return}
    if(action==='geo-add-story'){state.config.geo=state.config.geo||{};state.config.geo.stories=Array.isArray(state.config.geo.stories)?state.config.geo.stories:[];const n=state.config.geo.stories.length+1,today=new Date().toISOString().slice(0,10);state.config.geo.stories.push({slug:'oem-story-'+n,status:'draft',topic:'craft',date:today,image:'factoryPhoto01',locales:{en:{title:'',description:'',imageAlt:'',author:state.config.brand.name||'atohome',body:''},es:{title:'',description:'',imageAlt:'',author:state.config.brand.name||'atohome',body:''}}});dirty({message:'已新增文章草稿'});render('geo');return}
    if(action==='geo-load-story'){loadBuiltInStory(el.dataset.id);return}
    if(action==='geo-delete-story'){if(Array.isArray(state.config.geo?.stories)){state.config.geo.stories.splice(Number(el.dataset.id),1);dirty({message:'已删除自定义文章'});render('geo')}return}
    if(action==='check-baseline'){checkRemoteBaseline({silent:false});return}
    if(action==='reload-latest'){reloadLatestVersion();return}
    if(action==='move-product'){moveProduct(el);return}
    if(action==='duplicate-product'){duplicateProduct(el.dataset.id);return}
    if(action==='modal-add-detail'){const rows=readModalDetails(),first=Object.keys(modalMediaMap()).find(k=>!/\.(mp4|webm|mov)(?:[?#]|$)/i.test(modalMediaMap()[k]))||'';rows.push({image:first,enAlt:'',esAlt:''});redrawModalDetails(rows);return}
    if(action==='modal-remove-detail'){const rows=readModalDetails();rows.splice(Number(el.dataset.index),1);redrawModalDetails(rows);return}
    if(action==='modal-move-detail'){const rows=readModalDetails(),i=Number(el.dataset.index),to=i+Number(el.dataset.direction);if(rows[i]&&rows[to]){[rows[i],rows[to]]=[rows[to],rows[i]];redrawModalDetails(rows);}return}
    if(action==='settings-section'){state.settingsSection=el.dataset.id;render('settings');document.querySelector('[data-action="settings-section"][aria-pressed="true"]')?.focus({preventScroll:true});return}
    if(action==='view'&&$('.navigation-modal'))closeModal();
    if(action==='view')render(el.dataset.view);
    else if(action==='product')productModal(el.dataset.id||'');
    else if(action==='close-modal')closeModal();
    else if(action==='save-product')saveProduct(el);
    else if(action==='delete-product')deleteProduct(el.dataset.id);
    else if(action==='filter'){state.filter=el.dataset.id;state.page=1;render('products')}
    else if(action==='page'){state.page=Number(el.dataset.id);render('products')}
    else if(action==='add-category')addCategory();
    else if(action==='delete-category')deleteCategory(el.dataset.id);
    else if(action==='toggle-checklist')toggleChecklist();
    else if(action==='restart-checklist'){featuredTarget=null;render('home');focusFeatured($('#featured-checklist'))}
    else if(action==='locate-featured')locateControl(moveButton(state.config.featuredProducts.indexOf(featuredTarget),-1),featuredName(featuredTarget)+' 的上移按钮');
    else if(action==='move-featured')moveFeatured(el);
    else if(action==='choose-featured')chooseFeatured();
    else if(action==='toggle-lang'){state.language=state.language==='en'?'es':'en';render(state.view)}
    else if(action==='set-lang'){state.language=el.dataset.id;render('content')}
    else if(action==='slide')slideModal(Number(el.dataset.id));
    else if(action==='save-slide')saveSlide(Number(el.dataset.id));
    else if(action==='add-spec'||action==='remove-spec')changeSpecs(el);
    else if(action==='modal-add-spec'||action==='modal-remove-spec')changeSpecs(el,true);
    else if(action==='commit-next')commitTargetModal();
    else if(action==='commit-back')commitReviewModal();
    else if(action==='commit-confirm')publishCommit();
    else if(action==='import-backup')$('#import-file').click();
    else if(action==='apply-backup')applyBackup($('#expert-json').value);
    else if(action==='recover-draft'){try{const raw=localStorage.getItem(DRAFT);if(!raw)return toast('浏览器中没有原始草稿。');download('atohome-recovered-draft.json',raw,'application/json')}catch{toast('无法读取浏览器草稿。',true)}}
    else if(action==='gallery')mediaEditor.galleryModal(el.dataset.kind);
    else if(action==='edit-gallery')mediaEditor.galleryModal(el.dataset.kind,el.dataset.id);
    else if(action==='save-gallery')mediaEditor.saveGallery(el.dataset.kind,el.dataset.id);
    else if(action==='pick-asset')mediaEditor.pickAsset(el);
    else if(action==='backup')backup();
    else if(action==='export')exportAll();
    else if(action==='reset')reset();
    else if(action==='connection-test')connectionAction(el.dataset.kind,'test');
    else if(action==='connection-save')connectionAction(el.dataset.kind,'save');
    else if(action==='connection-disconnect')connectionAction(el.dataset.kind,'disconnect');
    else if(action==='connection-refresh')refreshConnection().then(()=>render('settings'));
    else if(action==='reconcile-publication')reconcilePublication();
    else if(action==='abort-publication')reconcilePublication(true);
    else if(action==='retry-deployment')deploymentStatus.retry();
    else if(action==='commit')commit();
    else if(action==='logout')logout();
  }
  async function init() {
    try{localStorage.removeItem(window.AccessSession.GITHUB_SETTINGS_KEY);}catch{toast('旧本机凭据清理失败，请清理此站点的浏览器数据。',true);}
    load();
    try{await uploads.init()}catch(error){toast(error.message,true)}
    deploymentStatus.subscribe(renderDeploymentStatus);
    $$('.nav-item').forEach(item=>item.addEventListener('click',()=>render(item.dataset.view)));
    document.addEventListener('click',click);
    document.addEventListener('input',input);
    document.addEventListener('change',event=>{
      if(event.target.id==='catalog-filter'){state.filter=event.target.value;state.page=1;render('products');$('#catalog-filter').focus({preventScroll:true});return}
      if(event.target.matches('[data-modal-upload]')){handleModalImageUpload(event.target);return}
      if(event.target.matches('.modal [data-modal-shared="image"]')){const img=$('.modal [data-modal-main-preview]');if(img)img.src=imageUrl(modalMediaMap()[event.target.value]||'');return}
      if(event.target.matches('.modal [data-detail-field="image"]')){const img=event.target.closest('.detail-image-row')?.querySelector('.detail-image-thumb');if(img)img.src=imageUrl(modalMediaMap()[event.target.value]||'');return}
      mediaEditor.change(event);
    });
    document.addEventListener('keydown',editorKeyboard);
    document.addEventListener('submit',submitModalRequest);
    $('#preview-storefront').addEventListener('click',draftPreview);
    $('#import-file').addEventListener('change',event=>{if(event.target.files?.[0])importBackup(event.target.files[0]);event.target.value=''});
    window.addEventListener('beforeunload',event=>{if(state.dirty&&!leaving){event.preventDefault();event.returnValue=''}});
    if(state.dirty)dirty();
    render('dashboard');
    await loadAdminIdentity();
    try { const permission = await publisher.request('geo'); state.canManageGeo = permission.enabled === true; state.geoGithubId = permission.githubId || ''; } catch { state.canManageGeo = false; state.geoGithubId = ''; }
    const geoMenu = document.querySelector('[data-geo-only]');
    if (geoMenu) geoMenu.hidden = !state.canManageGeo;
    await refreshConnection();
    if(['settings','publish'].includes(state.view))render();
    deploymentStatus.restore();
  }
  init();
})();
