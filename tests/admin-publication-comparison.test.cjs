'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {test}=require('node:test');
const ConfigEditorModel=require('../admin/config-model.js');
const PublishPreview=require('../admin/publish-preview.js');
const PublicationContent=require('../admin/publication-content.js');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const draftKey='atohome-admin-draft-v2';
const clone=value=>structuredClone(value);
const plain=value=>JSON.parse(JSON.stringify(value));

function createAdmin({storage=new Map(),onCommit=async()=>({sha:'published-sha'}),onReconcile=async()=>({state:'success',sha:'reconciled-sha'}),matches=async()=>true,pending=null,blobs=[]}={}) {
  const nodes=new Map(),listeners={};
  function node(key) {
    if(!nodes.has(key))nodes.set(key,{
      innerHTML:'',textContent:'',className:'',hidden:false,dataset:{},
      classList:{add(){},remove(){},toggle(){}},
      get firstElementChild(){return this.innerHTML?node(key+':first'):null;},
      querySelector:selector=>node(key+' '+selector),querySelectorAll:()=>[],closest:selector=>node(key+' '+selector),
      hasAttribute:name=>Boolean(node(key).attributes?.[name]),getAttribute:name=>node(key).attributes?.[name]||null,
      setAttribute(name,value){(this.attributes??={})[name]=String(value);},removeAttribute(name){delete this.attributes?.[name];},
      append(){},prepend(){},replaceChildren(){this.innerHTML='';},remove(){},focus(){},click(){},addEventListener(){},
    });
    return nodes.get(key);
  }
  const document={body:node('body'),activeElement:node('active'),querySelector:node,querySelectorAll:()=>[],createElement:node,addEventListener(type,handler){listeners[type]=handler;}};
  const serverConfig={revision:7,github:{owner:'fixture',repo:'storefront',branch:'main'},cloudflare:{project:'fixture'},activeOperation:null};
  const publisher={request:async()=>serverConfig,pending:()=>typeof pending==='function'?pending():pending,commit:async(...args)=>onCommit(...args),reconcile:async(...args)=>onReconcile(...args),matches:async(...args)=>matches(...args),abort:async()=>{}};
  const localStorage={getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)};
  const browserWindow={
    ConfigEditorModel,PublishPreview,PublicationContent,fetch:()=>assert.fail('admin test must not access network'),SITE_CONFIG:null,SITE_LOCALES:null,PUBLICATION_BASELINE:null,ATOHOME_IMAGE_DATA:{},
    ServerPublisher:{create:()=>publisher},
    MediaUploads:{create:()=>({preview:()=>'',records:()=>[],backup:async()=>[],init:async()=>{}}),referencedRecords:()=>[],publication:async()=>[]},
    MediaEditor:{create:()=>({busy:()=>false,click:()=>false,change(){},render(){}})},
    DeploymentStatus:{create:()=>({current:()=>({status:'idle'}),subscribe(){},start(){},restore(){},stop(){}})},
    DownloadArchive:{zip:()=>new Uint8Array()},AccessSession:{GITHUB_SETTINGS_KEY:'legacy'},addEventListener(){},
  };
  const url={createObjectURL:blob=>{blobs.push(blob);return 'blob:fixture';},revokeObjectURL(){}};
  const context=vm.createContext({window:browserWindow,document,localStorage,URL:url,Blob,Intl,Date,structuredClone,setTimeout(){},clearTimeout(){}});
  for(const file of ['site.config.js','locales/en.js','locales/es.js'])vm.runInContext(read(file),context);
  let source=read('admin/admin.js');
  const initCall='  init();';
  assert.ok(source.includes(initCall),'test hook insertion point is present');
  const expose=['  window.__adminTest={','    state,remember,load,backup,commit,publishCommit,reconcilePublication,reset,draftDifferences,renderPublish,expertTools,finishModalRequest,render,saveProduct,deleteProduct,publisher,','    get pendingPublication(){return pendingPublication;},','    get comparisonNotice(){return comparisonNotice;},',"    setServer(value,error=''){serverConfig=value;configError=error;},",'  };'].join('\n');
  source=source.replace(initCall,expose);
  vm.runInContext(source,context);
  return {ui:browserWindow.__adminTest,storage,serverConfig,node,nodes,listeners,blobs};
}

const plainSnapshot=state=>({config:clone(state.config),locales:clone(state.locales)});

test('successful publish advances comparison and reload restores it',async()=>{
  const app=createAdmin();
  const {ui,storage}=app;
  ui.setServer(app.serverConfig);
  ui.state.baseline='page-base-sha';
  ui.state.config.brand.name='Published brand';
  ui.state.locales.en.copy.common.link='Published copy';
  const submitted=plainSnapshot(ui.state);
  ui.commit();
  assert.equal(ui.state.config.brand.name,'Published brand');
  assert.equal(ui.pendingPublication.preview.changes.length,2);
  await ui.publishCommit();
  assert.equal(ui.state.config.brand.name,'Published brand');
  assert.deepEqual(plain(ui.state.comparison),submitted);
  assert.equal(ui.state.baseline,'published-sha');
  assert.deepEqual(ui.draftDifferences(),[]);
  const saved=JSON.parse(storage.get(draftKey));
  assert.deepEqual(saved.comparison,submitted);
  assert.equal(saved.dirty,false);
  const reloaded=createAdmin({storage});
  reloaded.ui.load();
  assert.deepEqual(plain(reloaded.ui.state.comparison),submitted);
  assert.equal(reloaded.ui.state.baseline,'published-sha');
  assert.deepEqual(reloaded.ui.draftDifferences(),[]);
});

test('edits during commit remain different from the submitted snapshot and survive reload',async()=>{
  let app;
  app=createAdmin({onCommit:async()=>{app.ui.state.config.brand.name='Edited while publishing';app.ui.state.dirty=true;return {sha:'published-sha'};}});
  const {ui,storage}=app;
  ui.setServer(app.serverConfig);
  ui.state.baseline='page-base-sha';
  ui.state.config.brand.name='Submitted brand';
  ui.commit();
  const submitted=plainSnapshot(ui.state);
  await ui.publishCommit();
  assert.deepEqual(plain(ui.state.comparison),submitted);
  assert.equal(ui.state.config.brand.name,'Edited while publishing');
  assert.equal(ui.state.dirty,true);
  assert.deepEqual(ui.draftDifferences().map(entry=>entry.path),[['config','brand','name']]);
  const saved=JSON.parse(storage.get(draftKey));
  assert.deepEqual(saved.comparison,submitted);
  assert.equal(saved.config.brand.name,'Edited while publishing');
  assert.equal(saved.dirty,true);
  const reloaded=createAdmin({storage});
  reloaded.ui.load();
  assert.deepEqual(plain(reloaded.ui.state.comparison),submitted);
  assert.deepEqual(reloaded.ui.draftDifferences().map(entry=>entry.path),[['config','brand','name']]);
});

test('reconciliation updates comparison only for a matching pending publication',async()=>{
  const app=createAdmin({pending:{id:'pending-op',baseline:'page-base-sha',files:[]},matches:async()=>true});
  const {ui}=app;
  ui.state.baseline='page-base-sha';
  ui.state.config.brand.name='Reconciled published brand';
  ui.setServer({...app.serverConfig,activeOperation:'pending-op'});
  await ui.reconcilePublication();
  assert.equal(ui.state.baseline,'reconciled-sha');
  assert.equal(ui.state.comparison.config.brand.name,'Reconciled published brand');
  assert.deepEqual(ui.draftDifferences(),[]);

  const stale=createAdmin({pending:{id:'pending-op',baseline:'page-base-sha',files:[]},matches:async()=>false});
  stale.ui.state.baseline='page-base-sha';
  stale.ui.state.config.brand.name='Unmatched current brand';
  const previous=plainSnapshot(stale.ui.state.comparison);
  stale.ui.setServer({...stale.serverConfig,activeOperation:'pending-op'});
  await stale.ui.reconcilePublication();
  assert.deepEqual(plain(stale.ui.state.comparison),previous);
  assert.equal(stale.ui.state.baseline,'page-base-sha');
  assert.equal(stale.ui.state.config.brand.name,'Unmatched current brand');
});

test('reset returns comparison to the page-loaded origin snapshot',async()=>{
  const app=createAdmin();
  const {ui}=app;
  ui.state.comparison.config.brand.name='Published baseline';
  ui.state.config.brand.name='Unsaved draft';
  const resetting=ui.reset();
  ui.finishModalRequest(true);
  await resetting;
  assert.equal(ui.state.config.brand.name,'atohome');
  assert.equal(ui.state.comparison.config.brand.name,'atohome');
  assert.deepEqual(ui.draftDifferences(),[]);
  assert.equal(app.storage.has(draftKey),false);
});

test('legacy local draft uses static origin comparison without changing server SHA',()=>{
  const app=createAdmin();
  const {ui,storage}=app;
  ui.state.baseline='static-page-sha';
  const legacy={config:clone(ui.state.config),locales:clone(ui.state.locales),baseline:'legacy-draft-sha',dirty:true};
  legacy.config.brand.name='Legacy draft edit';
  storage.set(draftKey,JSON.stringify(legacy));
  ui.load();
  assert.equal(ui.state.baseline,'legacy-draft-sha');
  assert.equal(ui.state.comparison.config.brand.name,'atohome');
  assert.match(ui.comparisonNotice,/不代表草稿已发布/);
  ui.remember();
  const saved=JSON.parse(storage.get(draftKey));
  assert.deepEqual(saved.comparison,plain(ui.state.comparison));
  assert.equal(saved.baseline,'legacy-draft-sha');
});

test('a missing original baseline never inherits the page SHA, even with a comparison',()=>{
  for (const hasComparison of [true,false]) {
    const {ui,storage,serverConfig}=createAdmin();
    ui.setServer(serverConfig);
    ui.state.baseline='b'.repeat(40);
    const draft={...plainSnapshot(ui.state),dirty:true};
    if(hasComparison)draft.comparison=plainSnapshot(ui.state);
    draft.config.brand.name='Keep this edit';
    storage.set(draftKey,JSON.stringify(draft));
    ui.load();
    assert.equal(ui.state.config.brand.name,'Keep this edit');
    assert.equal(ui.state.baseline,null);
    ui.commit();
    assert.equal(ui.pendingPublication,null);
  }
});

test('reentering publication checks the remote again and prevents stale submissions',async()=>{
  const {ui,nodes,serverConfig}=createAdmin();
  ui.setServer(serverConfig);
  ui.state.baseline='a'.repeat(40);
  let calls=0;
  ui.publisher.request=async path=>{
    assert.equal(path,'baseline');
    return {head:(++calls===1?'a':'b').repeat(40)};
  };
  ui.render('publish');
  await new Promise(setImmediate);
  assert.match(nodes.get('#view-publish').innerHTML,/与远端同步/);
  ui.render('dashboard');
  ui.render('publish');
  await new Promise(setImmediate);
  assert.equal(calls,2);
  assert.match(nodes.get('#view-publish').innerHTML,/远端主分支已有新提交/);
  assert.match(nodes.get('#view-publish').innerHTML,/data-action="commit" disabled/);
  ui.commit();
  assert.equal(ui.pendingPublication,null);
});

test('the last featured product cannot be removed from the catalog or omitted from a backup',async()=>{
  const {ui,nodes}=createAdmin();
  const draft=plainSnapshot(ui.state);
  draft.config.featuredProducts=[];
  assert.ok(ConfigEditorModel.create(ui.state).validate(draft).some(e=>e.path==='config.featuredProducts'));
  ui.state.config.featuredProducts=['jh01'];
  await ui.deleteProduct('jh01');
  assert.deepEqual(plain(ui.state.config.featuredProducts),['jh01']);
  assert.ok(ui.state.config.products.some(p=>p.id==='jh01'));
  assert.match(nodes.get('#toast').textContent,/推荐/);
});

test('saving JH18 with no remaining detail rows removes images and both alt lists',()=>{
  const {ui,node}=createAdmin();
  const before=plainSnapshot(ui.state);
  for(const lang of ['en','es']) {
    const rows=before.locales[lang].productText.jh18.specifications;
    node(`.modal [data-modal-specs="${lang}"]`).querySelectorAll=()=>rows.map(row=>({
      querySelector:selector=>({value:selector.includes('label')?row.label:row.value}),
    }));
  }
  assert.ok(before.config.products.find(p=>p.id==='jh18').detailImages.length);
  ui.saveProduct({dataset:{id:'jh18'}});
  delete before.config.products.find(p=>p.id==='jh18').detailImages;
  for(const lang of ['en','es'])delete before.locales[lang].productText.jh18.detailImageAlts;
  assert.deepEqual(plainSnapshot(ui.state),before);
});

test('JSON backup and expert JSON retain the comparison snapshot',async()=>{
  const app=createAdmin();
  const {ui,blobs}=app;
  ui.state.comparison.config.brand.name='Saved comparison';
  assert.match(ui.expertTools(),/&quot;comparison&quot;/);
  await ui.backup();
  const backup=JSON.parse(await blobs.at(-1).text());
  assert.equal(backup.comparison.config.brand.name,'Saved comparison');
});

test('older-schema clean local cache syncs cleanly to newer deployed page without invalid-structure error',()=>{
  const app=createAdmin();
  const {ui,storage,nodes}=app;
  ui.state.baseline='new-live-sha';
  const oldSnapshot=plainSnapshot(ui.state);
  delete oldSnapshot.config.geo.structuredData.organizationDetails;
  delete oldSnapshot.config.geo.structuredData.faq;
  delete oldSnapshot.config.geo.llms;
  delete oldSnapshot.config.geo.stories;
  oldSnapshot.config.brand.name='Old cached brand';
  storage.set(draftKey,JSON.stringify({config:oldSnapshot.config,locales:oldSnapshot.locales,comparison:clone(oldSnapshot),baseline:'old-sha',dirty:false}));
  ui.load();
  assert.equal(ui.state.config.brand.name,'atohome');
  assert.equal(ui.state.baseline,'new-live-sha');
  assert.equal(ui.state.dirty,false);
  assert.equal(storage.has(draftKey),false);
  assert.doesNotMatch(nodes.get('#toast')?.textContent||'',/结构无效/);
});

test('older-schema unpublished draft migrates additive fields and preserves only real user diffs',()=>{
  const app=createAdmin();
  const {ui,storage,nodes}=app;
  const oldBase=plainSnapshot(ui.state);
  delete oldBase.config.geo;
  for(const lang of ['en','es'])delete oldBase.locales[lang].copy.catalog.categoryDescriptions;
  const oldDraft=clone(oldBase);
  oldDraft.config.brand.name='Unpublished Legacy Edit';
  storage.set(draftKey,JSON.stringify({config:oldDraft.config,locales:oldDraft.locales,comparison:oldBase,baseline:'legacy-base-sha',dirty:true}));
  ui.load();
  assert.equal(ui.state.dirty,true);
  assert.equal(ui.state.config.brand.name,'Unpublished Legacy Edit');
  assert.equal(ui.state.baseline,'legacy-base-sha');
  assert.ok(ui.state.config.geo?.llms?.enabled===true);
  assert.deepEqual(ui.draftDifferences().map(entry=>entry.path),[['config','brand','name']]);
  assert.doesNotMatch(nodes.get('#toast')?.textContent||'',/结构无效/);
  assert.match(nodes.get('#draft-recovery')?.textContent||'',/自动补齐新版配置字段/);
});
