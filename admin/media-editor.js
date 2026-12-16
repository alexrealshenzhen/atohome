'use strict';

window.MediaEditor = {create({state, uploads, safe, imageUrl, dirty, toast, modal, closeModal, validateSnapshot, render, pageHead}) {
  const video = value => /\.(mp4|webm|mov)(?:[?#]|$)/i.test(value);
  const imageAccept = 'image/jpeg,image/png,image/webp';
  const groups = {home:'首页图片',products:'商品图片',factory:'工厂画廊',brand:'品牌与分类'};
  let filter = 'home';
  let busy = false;

  function mediaGroup(key) {
    const {factoryGallery,products}=state.config;
    if(factoryGallery.photos.some(item=>item.image===key)||factoryGallery.videos.some(item=>item.video===key||item.poster===key))return 'factory';
    if(products.some(item=>item.image===key||item.detailImages?.includes(key)))return 'products';
    if(/^(?:logo$|atohomeLogo|favicon|appleTouchIcon|category)/.test(key))return 'brand';
    if(/^factory(?:Photo|Video)/.test(key))return 'factory';
    // Keep unused uploads in their chosen group through draft reloads and backup imports.
    return /^upload_(home|products|factory|brand)_/.exec(key)?.[1]||'home';
  }
  function label(key) {
    const config = state.config;
    const gallery = config.factoryGallery;
    const photo = gallery.photos.findIndex(item => item.image === key);
    if (photo >= 0) return '工厂图片 ' + (photo + 1);
    const clip = gallery.videos.findIndex(item => item.video === key || item.poster === key);
    if (clip >= 0) return '工厂视频 ' + (clip + 1) + (gallery.videos[clip].poster === key ? ' · 封面' : '');
    const product = config.products.find(item => item.image === key || item.detailImages?.includes(key));
    if (product) return (state.locales.en.productText[product.id]?.name || '商品') + (product.image === key ? ' · 主图' : ' · 详情图');
    const names = {logo:'品牌标志',atohomeLogo:'品牌标志',atohomeLogoLight:'品牌标志 · 浅色',favicon:'浏览器图标',faviconPng:'浏览器图标 · PNG',appleTouchIcon:'手机桌面图标',holidayHero:'首页主视觉',holidayMobile:'首页主视觉 · 手机',heroLifestyle:'首页生活场景',blackFriday:'首页促销图片',petHero:'宠物场景主图',airHero:'净化器场景主图',allergySolution:'过敏防护场景',livingRoom:'客厅场景',petSolution:'宠物家庭场景',sleepSolution:'睡眠场景',categoryAir:'净化器分类封面',categoryPetAir:'宠物净化器分类封面',categoryCarAir:'车载净化器分类封面',categoryHairDryer:'吹风机分类封面',categoryFilter:'滤芯分类封面'};
    const record=uploads.record(config.media[key]);
    return names[key] || (record?.name?record.name+(record.poster===config.media[key]?' · 封面':''):'站点素材 ' + (Object.keys(config.media).indexOf(key) + 1));
  }
  function preview(key) {
    const path = state.config.media[key];
    return video(path) ? '<video preload="none" muted src="'+safe(imageUrl(path))+'"></video><span class="media-video-tag">视频</span>' : '<img loading="lazy" src="'+safe(imageUrl(path))+'" alt="">';
  }
  function uploadControl(kind, attributes, text, primary=false) {
    return '<label class="button '+(primary?'button-primary':'button-secondary')+' upload-button">'+text+'<input type="file" accept="'+(kind==='video'?'video/mp4,video/webm':kind==='image'?imageAccept:imageAccept+',video/mp4,video/webm')+'" '+attributes+' aria-label="'+text+'" '+(busy?'disabled':'')+'></label>';
  }
  function renderMedia() {
    const entries=Object.entries(state.config.media), gallery=state.config.factoryGallery;
    const grouped=Object.fromEntries(Object.keys(groups).map(group=>[group,entries.filter(([key])=>mediaGroup(key)===group)]));
    document.querySelector('#view-media').innerHTML=pageHead('IMAGE AND VIDEO LIBRARY','媒体与画廊','按使用位置查找素材，直接上传或替换图片与视频。')+
      '<nav class="filter-tabs media-tabs" aria-label="按使用位置筛选素材">'+Object.entries(groups).map(([id,name])=>'<button type="button" class="button filter-tab '+(filter===id?'is-active':'')+'" data-action="media-filter" data-media-filter="'+id+'" aria-pressed="'+(filter===id)+'">'+name+' <span>'+grouped[id].length+'</span></button>').join('')+'</nav>'+
      '<div class="media-upload-notice"><div><strong>上传至'+groups[filter]+'</strong><p>新素材保存在当前分组，需在对应编辑页选择；替换会同步更新原引用。图片自动优化，视频自动提取封面。</p></div>'+uploadControl('', 'data-library-upload="'+filter+'"', '上传图片或视频',true)+'</div>'+
      (filter==='factory'?'<section class="form-section"><div class="form-section-header"><div><h2>工厂画廊</h2><p>点击图片或视频编辑，支持替换文件、视频封面和双语说明。</p></div><button type="button" class="button button-secondary" data-action="gallery" data-kind="videos" '+(gallery.videos.length>=6||busy?'disabled':'')+'>添加视频</button></div><div class="gallery-visual-grid">'+gallery.photos.map((item,i)=>galleryCard(item,i,'photos')).join('')+gallery.videos.map((item,i)=>galleryCard(item,i,'videos')).join('')+'</div></section>':'')+
      '<section class="form-section"><div class="form-section-header"><div><h2>'+groups[filter]+' · '+grouped[filter].length+' 项</h2><p>站点素材共 '+entries.length+' 项。替换后自动保存本机草稿，发布后上线。</p></div></div>'+
      (grouped[filter].length?'<div class="asset-library">'+grouped[filter].map(([key,path])=>'<article class="asset-card"><div class="asset-preview">'+preview(key)+'</div><div class="asset-card-body"><strong>'+safe(label(key))+'</strong><span class="field-help">'+(uploads.record(path)?'已存本机 · 随发布上传':video(path)?'视频素材':'图片素材')+'</span>'+uploadControl(video(path)?'video':'image','data-replace-media="'+safe(key)+'"','替换'+(video(path)?'视频':'图片'))+'</div></article>').join('')+'</div>':'<p class="field-help">当前分组暂无素材，可上传图片或视频。</p>')+'</section>';
  }
  function click(button) {
    if(button.dataset.action!=='media-filter'||!Object.hasOwn(groups,button.dataset.mediaFilter))return false;
    filter=button.dataset.mediaFilter;
    render('media');
    document.querySelector('#view-media [data-media-filter="'+filter+'"]')?.focus();
    return true;
  }
  function galleryCard(item,index,kind) {
    const text=state.locales.en.copy.factoryGallery[kind][index];
    return '<button class="gallery-visual-card" data-action="edit-gallery" data-kind="'+kind+'" data-id="'+index+'"><img loading="lazy" src="'+safe(imageUrl(state.config.media[item.poster||item.image]))+'" alt=""><span><small>'+(kind==='photos'?'图片':'视频')+' '+String(index+1).padStart(2,'0')+'</small><strong>'+safe(text?.title||'未命名')+'</strong><span class="gallery-edit-label">编辑与替换 →</span></span></button>';
  }
  function picker(field, selected) {
    const kind=field==='video'?'video':'image', id='gallery-'+field;
    const options=Object.keys(state.config.media).filter(key=>video(state.config.media[key])===(kind==='video'));
    return '<section class="asset-picker" data-picker="'+field+'"><h3>'+(field==='video'?'视频':field==='poster'?'视频封面':'画廊图片')+'</h3><input type="hidden" data-gallery-field="'+field+'" value="'+safe(selected||'')+'"><div class="selected-asset" id="'+id+'">'+(selected?preview(selected):'<p>尚未选择文件</p>')+'</div>'+uploadControl(kind,'data-gallery-upload="'+field+'"','上传'+(kind==='video'?'视频':'图片'))+'<details class="existing-assets"><summary>从现有素材选择</summary><div class="asset-choice-grid">'+options.map(key=>'<button type="button" class="asset-choice" data-action="pick-asset" data-field="'+field+'" data-key="'+safe(key)+'" aria-pressed="'+(selected===key)+'">'+preview(key)+'<span>'+safe(label(key))+'</span></button>').join('')+'</div></details></section>';
  }
  function galleryModal(kind,index='') {
    const item=index===''?{}:state.config.factoryGallery[kind][Number(index)];
    const fields=kind==='photos'?['image']:['video','poster'];
    const texts=['en','es'].map(lang=>{
      const text=index===''?{title:'',alt:''}:state.locales[lang].copy.factoryGallery[kind][Number(index)];
      return '<div class="modal-section"><h3>'+(lang==='en'?'English':'Español')+'</h3><div class="form-grid">'+['title','alt'].map(key=>'<div class="field"><label>'+(key==='title'?'标题':'媒体说明')+'</label><input data-gallery-lang="'+lang+'" data-gallery-copy="'+key+'" value="'+safe(text[key])+'"></div>').join('')+'</div></div>';
    }).join('');
    modal('<section class="modal" role="dialog" aria-modal="true" aria-label="编辑画廊"><header class="modal-header"><div><h2>'+(index===''?'添加工厂视频':'编辑工厂'+(kind==='photos'?'图片':'视频')+' '+(Number(index)+1))+'</h2><p>直接上传或选择素材，无需填写文件名和尺寸。</p></div><button class="modal-close" data-action="close-modal" aria-label="关闭">×</button></header><div class="modal-body"><div class="gallery-picker-layout">'+fields.map(field=>picker(field,item[field])).join('')+'</div>'+texts+'</div><footer class="modal-footer"><span class="upload-progress" role="status" aria-live="polite"></span><button class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" data-action="save-gallery" data-kind="'+kind+'" data-id="'+index+'">保存画廊</button></footer></section>');
  }
  function choose(field,key,path) {
    const picker=document.querySelector('[data-picker="'+field+'"]');
    picker.querySelector('[data-gallery-field]').value=key;
    picker.querySelector('.selected-asset').innerHTML=video(path)?'<video controls preload="metadata" src="'+safe(imageUrl(path))+'"></video>':'<img src="'+safe(imageUrl(path))+'" alt="已选择的素材">';
    picker.querySelectorAll('.asset-choice').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.key===key)));
  }
  function pickAsset(button) {
    delete document.querySelector('[data-gallery-field="'+button.dataset.field+'"]').dataset.uploadPath;
    choose(button.dataset.field,button.dataset.key,state.config.media[button.dataset.key]);
  }
  function saveGallery(kind,index) {
    if(busy)return;
    const candidate=JSON.parse(JSON.stringify({config:state.config,locales:state.locales})),list=candidate.config.factoryGallery[kind],i=index===''?list.length:Number(index),item={};
    document.querySelectorAll('.modal [data-gallery-field]').forEach(input=>{
      item[input.dataset.galleryField]=input.value;
      if(input.dataset.uploadPath)candidate.config.media[input.value]=input.dataset.uploadPath;
      input.dataset.modelPath='config.factoryGallery.'+kind+'.'+i+'.'+input.dataset.galleryField;
    });
    list[i]=item;
    for(const lang of ['en','es']){
      const text={};
      document.querySelectorAll('.modal [data-gallery-lang="'+lang+'"]').forEach(input=>{text[input.dataset.galleryCopy]=input.value.trim();input.dataset.modelPath='locales.'+lang+'.copy.factoryGallery.'+kind+'.'+i+'.'+input.dataset.galleryCopy});
      candidate.locales[lang].copy.factoryGallery[kind][i]=text;
    }
    if(!validateSnapshot(candidate,document.querySelector('.modal-body')))return;
    state.config=candidate.config;state.locales=candidate.locales;const saved=dirty();closeModal();render('media');
    toast(saved?'画廊已保存，发布后上线。':'画廊已应用到内存草稿，但本机保存失败，请下载 JSON 备份。',!saved);
  }
  async function change(event) {
    const input=event.target;
    if(!input.matches('[data-library-upload],[data-replace-media],[data-gallery-upload]')||!input.files?.length)return;
    if(busy){input.value='';return toast('请等待当前文件处理完成。',true)}
    const field=input.dataset.galleryUpload, key=input.dataset.replaceMedia, currentModal=document.querySelector('.modal');
    const group=field?'factory':key?mediaGroup(key):input.dataset.libraryUpload;
    const kind=field?(field==='video'?'video':'image'):key?(video(state.config.media[key])?'video':'image'):undefined;
    busy=true;
    const progress=document.querySelector('.upload-progress');
    if(progress)progress.textContent='正在处理并保存文件…';
    document.querySelectorAll('.modal button,.modal input[type="file"]').forEach(el=>el.disabled=true);
    input.disabled=true;toast('正在处理素材并保存到本机…');
    try {
      const record=await uploads.upload(input.files[0],kind);
      const generated='upload_'+group+'_'+record.path.split('/').pop().split('.')[0].replaceAll('-','');
      let saved=true;
      if(field){
        if(document.querySelector('.modal')!==currentModal)return;
        const target=document.querySelector('[data-gallery-field="'+field+'"]');
        target.dataset.uploadPath=record.path;choose(field,generated,record.path);
        if(field==='video'){
          const cover=document.querySelector('[data-gallery-field="poster"]');
          cover.dataset.uploadPath=record.poster;choose('poster',generated+'_poster',record.poster);
        }
      }else{
        state.config.media[key||generated]=record.path;
        if(record.poster){
          state.config.media[generated+'_poster']=record.poster;
          state.config.factoryGallery.videos.filter(item=>item.video===key).forEach(item=>item.poster=generated+'_poster');
        }
        saved=dirty();render('media');
      }
      toast(field?'素材已准备好，点击保存画廊应用。':saved?'素材已保存到本机草稿，发布后上线。':'素材已应用到内存草稿，但本机保存失败，请下载 JSON 备份。',!saved&&!field);
    }catch(error){toast('上传失败：'+error.message,true);if(progress)progress.textContent=error.message}
    finally{
      busy=false;input.disabled=false;input.value='';
      document.querySelectorAll('.modal button,.modal input[type="file"],#view-media input[type="file"]').forEach(el=>el.disabled=false);
      const addVideo=document.querySelector('#view-media [data-action="gallery"]');
      if(addVideo)addVideo.disabled=state.config.factoryGallery.videos.length>=6;
      if(progress?.isConnected&&progress.textContent==='正在处理并保存文件…')progress.textContent='文件已准备好';
    }
  }
  return {render:renderMedia, click, galleryModal, saveGallery, pickAsset, change, label, busy:()=>busy};
}};
