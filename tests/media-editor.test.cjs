'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {create: createModel} = require('../admin/config-model.js');
const read = file => fs.readFileSync(path.join(__dirname,'..',file),'utf8');

function editor({records=[], upload, valid=true, snapshot, localStorageError}={}) {
  const view={innerHTML:''}, progress={textContent:'',isConnected:true};
  const fields={}, choices=[], calls={uploads:[],toasts:[],saves:0,storageErrors:[]};
  let modalOpen=false, modalBody='';
  const modal={};
  const localStorage={setItem(){if(localStorageError)throw new Error(localStorageError)}};
  const document={
    querySelector(selector) {
      if(selector==='#view-media')return view;
      if(selector==='.modal')return modalOpen?modal:null;
      if(selector==='.modal-body')return modal;
      if(selector==='.upload-progress')return modalOpen?progress:null;
      if(selector.includes('[data-media-filter='))return {focus(){calls.focus=selector}};
      const field=/\[data-gallery-field="([^"]+)"\]/.exec(selector);
      if(field)return fields[field[1]];
      const picker=/\[data-picker="([^"]+)"\]/.exec(selector);
      if(picker)return {querySelector:child=>child==='[data-gallery-field]'?fields[picker[1]]:{innerHTML:''},querySelectorAll:()=>choices};
      return null;
    },
    querySelectorAll(selector) {
      if(selector==='.modal [data-gallery-field]')return Object.values(fields);
      const lang=/data-gallery-lang="([^"]+)"/.exec(selector);
      if(lang)return ['title','alt'].map(key=>({value:lang[1]+' '+key,dataset:{galleryCopy:key}}));
      return [];
    },
  };
  const window={};
  const context=vm.createContext({window,document});
  for(const file of ['site.config.js','locales/en.js','locales/es.js','admin/media-editor.js'])vm.runInContext(read(file),context);
  const state=snapshot||structuredClone({config:window.SITE_CONFIG,locales:window.SITE_LOCALES});
  const model=createModel({config:window.SITE_CONFIG,locales:window.SITE_LOCALES});
  const safe=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const api=window.MediaEditor.create({state,safe,imageUrl:value=>value,
    uploads:{record:asset=>records.find(record=>record.path===asset||record.poster===asset),async upload(file,kind){calls.uploads.push({file,kind});const record=await upload(file,kind);records.push(record);return record}},
    dirty(){calls.saves++;try{localStorage.setItem('draft',JSON.stringify(state));return true}catch(error){calls.storageErrors.push(error.message);return false}},toast(message,error=false){calls.toasts.push({message,error})},
    modal(html){modalOpen=true;modalBody=html;for(const field of ['image','video','poster'])fields[field]={value:'',dataset:{galleryField:field}}},
    closeModal(){modalOpen=false},validateSnapshot(candidate){calls.candidate=candidate;calls.errors=model.validate(candidate);return valid&&calls.errors.length===0},
    render(view){assert.equal(view,'media');api.render()},
    pageHead(kicker,title,description,actions=''){return '<header><h1>'+title+'</h1><p>'+description+'</p>'+actions+'</header>'},
  });
  api.render();
  function select(group) {return api.click({dataset:{action:'media-filter',mediaFilter:group}})}
  function input(dataset,file={name:'photo.png'}) {return {dataset,files:[file],disabled:false,value:'selected',matches:()=>true}}
  return {api,state,model,calls,fields,view,progress,select,input,records,get modal(){return modalBody}};
}
const assetKeys = html => [...html.matchAll(/data-replace-media="([^"]+)"/g)].map(match=>match[1]);

test('defaults to homepage assets with a primary upload, four usage filters and no publish action', () => {
  const ui=editor();
  assert.deepEqual(assetKeys(ui.view.innerHTML),['airHero','allergySolution','blackFriday','heroLifestyle','holidayHero','holidayMobile','livingRoom','petHero','petSolution','sleepSolution']);
  for(const name of ['首页图片','商品图片','工厂画廊','品牌与分类'])assert.ok(ui.view.innerHTML.includes(name));
  assert.match(ui.view.innerHTML,/button-primary upload-button/);
  assert.match(ui.view.innerHTML,/data-library-upload="home"/);
  assert.doesNotMatch(ui.view.innerHTML,/data-view="publish"|发布修改|data-action="edit-gallery"/);
  assert.equal(ui.api.label('heroLifestyle'),'首页生活场景');
});

test('every real media key is reachable exactly once, including all product detail images and gallery posters', () => {
  const ui=editor(), all=[];
  for(const [group,count] of Object.entries({home:10,products:32,factory:21,brand:10})){
    assert.equal(ui.select(group),true);
    const keys=assetKeys(ui.view.innerHTML);
    assert.equal(keys.length,count,group);
    all.push(...keys);
    if(group==='products')for(const product of ui.state.config.products)for(const key of [product.image,...product.detailImages||[]])assert.ok(keys.includes(key));
    if(group==='factory')for(const clip of ui.state.config.factoryGallery.videos){assert.ok(keys.includes(clip.video));assert.ok(keys.includes(clip.poster))}
  }
  assert.deepEqual(all.sort(),Object.keys(ui.state.config.media).sort());
  assert.equal(new Set(all).size,all.length);
  assert.equal(ui.calls.saves,0,'filtering never mutates a draft');
});

test('filter clicks return handled status, preserve selection across renders and ignore unrelated actions', () => {
  const ui=editor();
  ui.select('brand');
  assert.match(ui.calls.focus,/data-media-filter="brand"/);
  assert.match(ui.view.innerHTML,/data-media-filter="brand" aria-pressed="true"/);
  const html=ui.view.innerHTML;
  for(const dataset of [{action:'filter',mediaFilter:'home'},{action:'media-filter',mediaFilter:'all'},{action:'media-filter',mediaFilter:'constructor'}])assert.equal(ui.api.click({dataset}),false);
  ui.api.render();
  assert.equal(ui.view.innerHTML,html);
});

test('classification follows current references for new keys and keeps legacy and unused uploads visible', () => {
  const ui=editor();
  Object.assign(ui.state.config.media,{upload_old:'assets/uploads/old.webp',upload_products_spare:'assets/uploads/spare.webp',upload_brand_unused:'assets/uploads/brand.webp',shared:'assets/shared.webp',upload_factory_photo:'assets/uploads/photo.webp',upload_factory_clip:'assets/uploads/clip.mp4',upload_factory_cover:'assets/uploads/cover.webp'});
  ui.state.config.products[0].detailImages=['upload_old','shared'];
  ui.state.config.factoryGallery.photos[0].image='upload_factory_photo';
  ui.state.config.factoryGallery.videos[0]={video:'upload_factory_clip',poster:'upload_factory_cover'};
  ui.select('products');
  for(const key of ['upload_old','shared','upload_products_spare'])assert.ok(assetKeys(ui.view.innerHTML).includes(key));
  ui.select('factory');
  for(const key of ['factoryPhoto01','factoryVideo01','factoryVideo01Poster','upload_factory_photo','upload_factory_clip','upload_factory_cover'])assert.ok(assetKeys(ui.view.innerHTML).includes(key));
  ui.select('brand');
  assert.ok(assetKeys(ui.view.innerHTML).includes('upload_brand_unused'));
  ui.state.config.media.upload_legacy='assets/uploads/legacy.webp';
  ui.select('home');
  assert.ok(assetKeys(ui.view.innerHTML).includes('upload_legacy'));
});

test('standalone uploads persist their selected group without pretending to update a page reference', async () => {
  for(const group of ['home','products','factory','brand']){
    const record={path:'assets/uploads/new-photo.webp',name:'New <photo>.png'};
    const ui=editor({upload:async()=>record});
    ui.select(group);
    const gallery=JSON.stringify(ui.state.config.factoryGallery), products=JSON.stringify(ui.state.config.products);
    await ui.api.change({target:ui.input({libraryUpload:group})});
    const key='upload_'+group+'_newphoto';
    assert.equal(ui.state.config.media[key],record.path);
    assert.ok(assetKeys(ui.view.innerHTML).includes(key));
    assert.match(ui.view.innerHTML,/New &lt;photo&gt;\.png/);
    assert.equal(JSON.stringify(ui.state.config.factoryGallery),gallery);
    assert.equal(JSON.stringify(ui.state.config.products),products);
    assert.equal(ui.calls.saves,1);
    assert.deepEqual(ui.model.validate(ui.state),[]);
    const restored=editor({snapshot:JSON.parse(JSON.stringify(ui.state))});
    restored.select(group);
    assert.ok(assetKeys(restored.view.innerHTML).includes(key));
  }
});

test('a standalone upload keeps the in-memory draft and reports local storage failure without a success toast', async () => {
  const record={path:'assets/uploads/new-photo.webp',name:'New photo.png'};
  const ui=editor({upload:async()=>record,localStorageError:'Quota exceeded'});
  await ui.api.change({target:ui.input({libraryUpload:'home'})});
  assert.equal(ui.state.config.media.upload_home_newphoto,record.path);
  assert.ok(assetKeys(ui.view.innerHTML).includes('upload_home_newphoto'));
  assert.deepEqual(ui.calls.storageErrors,['Quota exceeded']);
  assert.deepEqual(ui.calls.toasts.at(-1),{message:'素材已应用到内存草稿，但本机保存失败，请下载 JSON 备份。',error:true});
  assert.equal(ui.calls.toasts.some(toast=>toast.message==='素材已保存到本机草稿，发布后上线。'),false);
  const replacement=editor({upload:async()=>({path:'assets/uploads/replaced.webp'}),localStorageError:'Quota exceeded'});
  await replacement.api.change({target:replacement.input({replaceMedia:'holidayHero'})});
  assert.equal(replacement.state.config.media.holidayHero,'assets/uploads/replaced.webp');
  assert.deepEqual(replacement.calls.storageErrors,['Quota exceeded']);
  assert.equal(replacement.calls.toasts.at(-1).error,true);
});

test('an in-flight upload keeps the group captured at selection time and rejects concurrent uploads', async () => {
  let finish;
  const ui=editor({upload:()=>new Promise(resolve=>finish=resolve)});
  ui.select('products');
  const pending=ui.api.change({target:ui.input({libraryUpload:'products'})});
  assert.equal(ui.api.busy(),true);
  ui.select('brand');
  assert.match(ui.view.innerHTML,/aria-label="上传图片或视频" disabled/);
  await ui.api.change({target:ui.input({libraryUpload:'brand'})});
  assert.equal(ui.calls.uploads.length,1);
  finish({path:'assets/uploads/async.webp',name:'Async.png'});
  await pending;
  assert.equal(ui.api.busy(),false);
  assert.equal(ui.state.config.media.upload_products_async,'assets/uploads/async.webp');
  assert.ok(!assetKeys(ui.view.innerHTML).includes('upload_products_async'));
  ui.select('products');
  assert.ok(assetKeys(ui.view.innerHTML).includes('upload_products_async'));
});

test('real replacement retains a media key and product usage, and failure leaves the draft untouched', async () => {
  const ui=editor({upload:async()=>({path:'assets/uploads/replaced.webp'})});
  ui.select('products');
  const input=ui.input({replaceMedia:'jh02'});
  await ui.api.change({target:input});
  assert.equal(ui.calls.uploads[0].kind,'image');
  assert.equal(ui.state.config.media.jh02,'assets/uploads/replaced.webp');
  assert.equal(ui.state.config.products.find(item=>item.id==='jh02').image,'jh02');
  assert.equal(Object.keys(ui.state.config.media).length,73);
  assert.equal(input.disabled,false);
  assert.equal(input.value,'');
  const failed=editor({upload:async()=>{throw new Error('磁盘空间不足')}});
  const before=JSON.stringify(failed.state);
  await failed.api.change({target:failed.input({replaceMedia:'holidayHero'})});
  assert.equal(JSON.stringify(failed.state),before);
  assert.equal(failed.calls.saves,0);
  assert.deepEqual(failed.calls.toasts.at(-1),{message:'上传失败：磁盘空间不足',error:true});
  assert.equal(failed.api.busy(),false);
});

test('factory filter opens the real gallery editor with video, cover and bilingual controls', () => {
  const ui=editor();
  ui.select('factory');
  assert.equal([...ui.view.innerHTML.matchAll(/data-action="edit-gallery"/g)].length,15);
  assert.match(ui.view.innerHTML,/data-action="gallery" data-kind="videos" disabled/);
  ui.api.galleryModal('videos','0');
  for(const field of ['video','poster'])assert.ok(ui.modal.includes('data-gallery-upload="'+field+'"'));
  for(const lang of ['en','es'])assert.ok(ui.modal.includes('data-gallery-lang="'+lang+'"'));
  assert.match(ui.modal,/data-action="pick-asset"/);
  assert.match(ui.modal,/data-action="save-gallery" data-kind="videos" data-id="0"/);
});

test('video replacements preserve real video upload and update the gallery to its generated cover', async () => {
  const record={path:'assets/uploads/movie.mp4',poster:'assets/uploads/movie-poster.webp',name:'Tour.mp4'};
  const ui=editor({upload:async()=>record});
  ui.select('factory');
  await ui.api.change({target:ui.input({replaceMedia:'factoryVideo01'},{name:'Tour.mp4'})});
  assert.equal(ui.calls.uploads[0].kind,'video');
  assert.equal(ui.state.config.media.factoryVideo01,record.path);
  const clip=ui.state.config.factoryGallery.videos[0];
  assert.equal(ui.state.config.media[clip.poster],record.poster);
  assert.ok(assetKeys(ui.view.innerHTML).includes(clip.poster));
  assert.deepEqual(ui.model.validate(ui.state),[]);
  const fresh=editor({upload:async()=>record});
  fresh.select('products');
  await fresh.api.change({target:fresh.input({libraryUpload:'products'},{name:'Tour.mp4'})});
  assert.ok(assetKeys(fresh.view.innerHTML).includes('upload_products_movie_poster'));
  assert.equal(fresh.api.label('upload_products_movie_poster'),'Tour.mp4 · 封面');
});

test('gallery uploads apply video, automatic cover and bilingual copy only on a validated save', async () => {
  const record={path:'assets/uploads/tour.webm',poster:'assets/uploads/tour-poster.webp'};
  const ui=editor({upload:async()=>record});
  ui.select('factory');
  ui.api.galleryModal('videos','0');
  delete ui.fields.image;
  await ui.api.change({target:ui.input({galleryUpload:'video'},{name:'Tour.webm'})});
  assert.equal(ui.calls.saves,0);
  assert.equal(ui.state.config.media.upload_factory_tour,undefined);
  assert.equal(ui.fields.video.dataset.uploadPath,record.path);
  assert.equal(ui.fields.poster.dataset.uploadPath,record.poster);
  ui.api.saveGallery('videos','0');
  assert.equal(ui.calls.saves,1);
  assert.equal(ui.state.config.media.upload_factory_tour,record.path);
  assert.equal(ui.state.config.media.upload_factory_tour_poster,record.poster);
  for(const lang of ['en','es'])assert.deepEqual({...ui.state.locales[lang].copy.factoryGallery.videos[0]},{title:lang+' title',alt:lang+' alt'});
  assert.deepEqual(ui.model.validate(ui.state),[]);
  assert.ok(assetKeys(ui.view.innerHTML).includes('upload_factory_tour_poster'));
});

test('gallery save retains in-memory media and bilingual edits when local storage fails, with an error toast', () => {
  const ui=editor({localStorageError:'Quota exceeded'});
  ui.api.galleryModal('photos','0');
  ui.fields.image.value='holidayHero';
  ui.api.saveGallery('photos','0');
  assert.equal(ui.state.config.factoryGallery.photos[0].image,'holidayHero');
  for(const lang of ['en','es'])assert.deepEqual({...ui.state.locales[lang].copy.factoryGallery.photos[0]},{title:lang+' title',alt:lang+' alt'});
  assert.equal(ui.calls.saves,1);
  assert.deepEqual(ui.calls.storageErrors,['Quota exceeded']);
  assert.deepEqual(ui.calls.toasts.at(-1),{message:'画廊已应用到内存草稿，但本机保存失败，请下载 JSON 备份。',error:true});
  assert.equal(ui.calls.toasts.some(toast=>toast.message==='画廊已保存，发布后上线。'),false);
  assert.match(ui.view.innerHTML,/媒体与画廊/);
});

test('invalid gallery save keeps the original snapshot and choosing an existing asset clears a pending upload', () => {
  const ui=editor({valid:false}), before=JSON.stringify(ui.state);
  ui.api.galleryModal('photos','0');
  delete ui.fields.video;delete ui.fields.poster;
  ui.fields.image.dataset.uploadPath='assets/uploads/pending.webp';
  ui.api.pickAsset({dataset:{field:'image',key:'holidayHero'}});
  assert.equal(ui.fields.image.dataset.uploadPath,undefined);
  assert.equal(ui.fields.image.value,'holidayHero');
  ui.api.saveGallery('photos','0');
  assert.equal(JSON.stringify(ui.state),before);
  assert.equal(ui.calls.saves,0);
});
