const {test, before} = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const {database} = require('./helpers/d1-harness.cjs');
let createHandler, createStore, encrypt, decrypt;
const baseline = 'a'.repeat(40), tree = 'b'.repeat(40), candidate = 'c'.repeat(40);
const id = '12345678-1234-4123-8123-123456789012', id2 = '12345678-1234-4123-8123-123456789013';
const github = {owner:'acme', repo:'site', branch:'main'};
const token = 'test-pat-do-not-use-in-production';
const baseEnv = {CONFIG_ENCRYPTION_KEY: Buffer.alloc(32, 14).toString('base64url'), ADMIN_SESSION_SECRET:Buffer.alloc(32, 18).toString('base64url')};
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const content = require('../admin/publication-content.js');
const template = {...require('../scripts/build-site.cjs').loadConfiguration(), images:require('../image-data.js')};
const snapshot = structuredClone({config:template.config, locales:template.locales});
snapshot.config.media.newClip = 'assets/uploads/a.mp4';
const video = Buffer.alloc(70001, 255);
video.write('ftyp',4);
const entries = [...content.files(snapshot).map(([path, text])=>[path, Buffer.from(text)]),['assets/uploads/a.mp4',video]];
const cloudflare = {accountId:'1'.repeat(32),project:'site'};
const files = () => entries.map(([path,bytes]) => ({path,size:bytes.length,sha256:hash(bytes)}));
before(async () => {
  ({createHandler} = await import('../functions/api/admin/[[path]].js'));
  ({createStore, encrypt, decrypt} = await import('../functions/_config-store.js'));
});
async function fixture({connected = true} = {}) {
  const db = database(), env = {...baseEnv, ADMIN_DB:db.binding, ADMIN_ORIGIN:'https://atohome.cn', ASSETS:{fetch:async () => Response.json(template)}};
  const project = {name:'site', domains:['atohome.cn'], production_branch:'main', source:{type:'github',config:{owner:'acme',repo_name:'site'}}};
  const store = createStore(env);
  if (connected) db.sqlite.prepare('UPDATE site_config SET cloudflare=?').run(JSON.stringify({...cloudflare,secret:await encrypt(env,'cloudflare',token)}));
  if (connected) await store.save('github', {...github,secret:await encrypt(env,'github',token)},0);
  let head = baseline, failPatch = false, loseCommit = false;
  let onCommit = async () => {}, onPatch = async () => {};
  const calls = [];
  const fetchImpl = async (url,options={}) => {
    if (options.body instanceof ReadableStream) options.body = await new Response(options.body).text();
    calls.push({url,options});
    assert.equal(options.redirect, 'manual');
    if (url === 'https://api.cloudflare.com/client/v4/accounts/'+cloudflare.accountId+'/pages/projects/site') return Response.json({success:true,result:project});
    assert.ok(url.startsWith('https://api.github.com/repos/acme/site'));
    assert.equal(options.headers.Authorization, 'Bearer '+token);
    const route = new URL(url).pathname;
    const body = options.body ? JSON.parse(options.body) : null;
    if (route.endsWith('/git/ref/heads/main')) return Response.json({object:{sha:head}});
    if (route.endsWith('/git/commits/'+baseline)) return Response.json({tree:{sha:tree}});
    if (route.endsWith('/git/blobs')) return Response.json({sha:createHash('sha1').update(Buffer.from(body.content,'base64')).digest('hex')});
    if (route.endsWith('/git/trees')) return Response.json({sha:tree});
    if (route.endsWith('/git/commits')) {
      await onCommit();
      if (loseCommit) {loseCommit=false;throw new Error('lost-create-commit-response '+token);}
      return Response.json({sha:candidate});
    }
    if (route.endsWith('/git/refs/heads/main')) {
      assert.equal(body.force,false);
      if (project.protected) return Response.json({message:token},{status:422});
      head = body.sha;
      await onPatch();
      if (failPatch) {failPatch=false;throw new Error('lost-patch-response '+token);}
      return Response.json({object:{sha:head}});
    }
    if (route.includes('/compare/')) return Response.json({status:'ahead'});
    if (route==='/repos/acme/site') return Response.json({full_name:'acme/site',permissions:{push:true}});
    assert.fail('Unexpected GitHub endpoint '+route);
  };
  const handler=createHandler({fetchImpl});
  async function call(path, method='GET', body, {origin='https://atohome.cn',headers={}}={}) {
    const binary=body instanceof Uint8Array;
    const response = await handler({env,data:{adminId:'123'},request:new Request('https://atohome.cn/api/admin/'+path,{method,headers:{Origin:origin,...(body===undefined?{}:{'Content-Type':binary?'application/octet-stream':'application/json'}),...headers},...(body===undefined?{}:{body:binary?body:JSON.stringify(body)})})});
    const value=await response.json();
    assert.equal(response.headers.get('Cache-Control'),'private, no-store');
    assert.doesNotMatch(JSON.stringify(value),new RegExp(token));
    return {status:response.status,body:value};
  }
  const start=(extra={})=>call('publish','POST',{id,revision:1,baseline,message:'content: update',snapshot,files:files(),...extra});
  async function uploadAll() {for(let i=0;i<entries.length;i++) assert.equal((await call('publish/'+id+'/files/'+i,'PUT',entries[i][1])).status,200);}
  return {db,env,store,calls,project,call,start,uploadAll,setHead:value=>head=value,losePatch:()=>failPatch=true,loseCommit:()=>loseCommit=true,hookCommit:fn=>onCommit=fn,hookPatch:fn=>onPatch=fn};
}

test('AES-GCM uses random IVs, purpose authentication and an independent 32 byte key',async()=>{
  const a=await encrypt(baseEnv,'github',token),b=await encrypt(baseEnv,'github',token);
  assert.notEqual(a,b);assert.ok(!a.includes(token));assert.equal(await decrypt(baseEnv,'github',a),token);
  await assert.rejects(decrypt(baseEnv,'cloudflare',a));
  await assert.rejects(decrypt({...baseEnv,CONFIG_ENCRYPTION_KEY:Buffer.alloc(32,7).toString('base64url')},'github',a));
  await assert.rejects(decrypt(baseEnv,'github',a.slice(0,-3)+'abc'));
  for (const key of ['',baseEnv.ADMIN_SESSION_SECRET,Buffer.alloc(31).toString('base64url')]) await assert.rejects(encrypt({...baseEnv,CONFIG_ENCRYPTION_KEY:key},'github',token));
});

test('config tests do not save, values never echo, revisions and active operations guard mutations',async t=>{
  const f=await fixture({connected:false});t.after(f.db.close);
  assert.deepEqual((await f.call('config')).body,{revision:0,github:null,cloudflare:null,activeOperation:null});
  assert.equal((await f.call('config/github/test','POST',{revision:0,value:{...github,token}})).status,200);
  assert.equal((await f.store.config()).revision,0);
  assert.equal((await f.call('config/github','PUT',{revision:0,value:{...github,token}})).body.code,'cloudflare_required');
  const cf=await f.call('config/cloudflare','PUT',{revision:0,value:{...cloudflare,token}});
  assert.equal(cf.status,200);assert.equal(cf.body.revision,1);
  const saved=await f.call('config/github','PUT',{revision:1,value:{...github,token}});
  assert.equal(saved.status,200);assert.equal(saved.body.revision,2);
  assert.deepEqual(saved.body.github,{...github,updatedBy:'123',updatedAt:saved.body.github.updatedAt});
  assert.ok(Date.parse(saved.body.github.updatedAt));
  const row=await f.store.config();assert.ok(row.github.secret.startsWith('v1.'));assert.ok(!JSON.stringify(row).includes(token));
  assert.equal((await f.call('config/github','PUT',{revision:0,value:{...github,token}})).status,409);
  assert.equal((await f.call('config/github','PUT',{revision:2,value:{...github,repo:'different',token:''}})).status,400);
  assert.equal((await f.start({revision:2})).status,200);
  assert.equal((await f.call('config/github','DELETE',{revision:2})).status,409);
  await f.call('publish/'+id,'DELETE');
  assert.equal((await f.call('config/github','DELETE',{revision:2})).status,200);
  assert.equal((await f.store.config()).github,null);
});

test('missing and malformed credentials have distinct errors without provider calls or config changes',async t=>{
  const f=await fixture({connected:false}); t.after(f.db.close);
  for (const [kind, target] of Object.entries({cloudflare,github})) {
    for (const [value,code] of [['','token_required'], ['Bearer invalid token','token_invalid']]) {
      const result=await f.call('config/'+kind,'PUT',{revision:0,value:{...target,token:value}});
      assert.equal(result.status,400);
      assert.equal(result.body.code,code);
      assert.match(result.body.message,/凭据/);
      assert.doesNotMatch(result.body.message,/草稿|基线/);
      if (value) assert.ok(!JSON.stringify(result.body).includes(value));
    }
  }
  assert.equal(f.calls.length,0);
  assert.equal((await f.store.config()).revision,0);
});

test('GitHub read failures and rejected redirects are distinct from uncertain writes',async()=>{
  const {githubClient}=await import('../functions/_github-api.js');
  const failed=githubClient(github,token,async()=>{throw new TypeError('network '+token);});
  await assert.rejects(failed.head(),{code:'github_read_failed',status:503});
  await assert.rejects(failed.request('/git/commits','POST',{}),{code:'github_request_uncertain',status:503});
  const calls=[];
  const redirect=async (url,options)=>{calls.push(options.redirect);return Response.redirect('https://elsewhere.example/',307);};
  await assert.rejects(githubClient(github,token,redirect).head(),{code:'github_request_rejected'});
  const {candidateConfig}=await import('../functions/_connections.js');
  await assert.rejects(candidateConfig(baseEnv,{},'cloudflare',{...cloudflare,token},redirect,false),{code:'cloudflare_test_failed'});
  assert.deepEqual(calls,['manual','manual']);
});

test('cross-origin, missing Origin, unexpected target, query and malformed paths never write',async t=>{
  const f=await fixture();t.after(f.db.close);
  for(const origin of ['https://evil.example','null','']) assert.equal((await f.call('publish','POST',{}, {origin})).status,403);
  assert.equal((await f.call('publish','POST',{}, {headers:{'Sec-Fetch-Site':'same-site'}})).status,403);
  assert.equal((await f.start({owner:'attacker'})).status,400);
  assert.equal((await f.call('config?token=hidden')).status,400);
  assert.equal((await f.call('publish/not-a-uuid')).status,400);
  assert.equal(f.calls.length,0);
});

test('publish validates revision, original baseline, whitelist, limits, duplicate paths and hashes',async t=>{
  const f=await fixture();t.after(f.db.close);
  assert.equal((await f.start({revision:0})).status,409);
  f.setHead('d'.repeat(40));assert.equal((await f.start()).body.code,'draft_baseline_conflict');f.setHead(baseline);
  for(const path of ['../secret','functions/a.js','.github/workflows/a.yml','assets/uploads/a.svg','site.config.js/evil','assets/uploads/%2e%2e/x.webp']) {
    const list=files();list[3].path=path;assert.equal((await f.start({files:list})).status,400,path);
  }
  for(const invalid of [[],files().slice(1),[...files(),files()[0]],files().map(item=>({...item,size:41*1024*1024})),files().map(item=>({...item,sha256:'bad'}))]) assert.equal((await f.start({files:invalid})).status,400);
  assert.equal((await f.start()).status,200);
  assert.equal((await f.call('publish/'+id+'/files/0','PUT',Buffer.alloc(entries[0][1].length+1))).status,413);
  assert.equal((await f.call('publish/'+id+'/files/0','PUT',Buffer.from('abcdef'))).body.code,'file_hash_mismatch');
  assert.equal((await f.call('publish/'+id+'/commit','POST',{})).body.code,'uploads_incomplete');
  assert.equal(f.calls.filter(x=>x.options.method==='POST').length,0);
});

test('binary files are uploaded separately, resume is idempotent and one commit uses fixed parent and target',async t=>{
  const f=await fixture();t.after(f.db.close);
  assert.equal((await f.start()).status,200);await f.uploadAll();
  assert.equal((await f.call('publish/'+id+'/files/3','PUT',entries[3][1])).status,200);
  assert.equal(f.calls.filter(x=>x.url.endsWith('/git/blobs')).length,4);
  const blob=f.calls.filter(x=>x.url.endsWith('/git/blobs')).at(-1);
  assert.deepEqual(Buffer.from(JSON.parse(blob.options.body).content,'base64'),entries[3][1]);
  const result=await f.call('publish/'+id+'/commit','POST',{});assert.equal(result.body.sha,candidate);
  assert.equal((await f.start()).body.state,'success');
  assert.equal((await f.store.config()).active_operation,null);
  const commits=f.calls.filter(x=>x.url.endsWith('/git/commits'));
  assert.equal(commits.length,1);
  const body=JSON.parse(commits[0].options.body);assert.deepEqual(body.parents,[baseline]);assert.deepEqual(body.author,body.committer);assert.match(body.message,new RegExp(id));
  assert.equal((await f.call('publish/'+id+'/commit','POST',{})).status,409);
});

test('parallel starts, stale leases, upload and commit locks reject competing operations',async t=>{
  const f=await fixture();t.after(f.db.close);
  const results=await Promise.all([f.start(),f.start({id:id2})]);
  assert.deepEqual(results.map(x=>x.status).sort(),[200,409]);
  const active=(await f.store.config()).active_operation;
  await f.store.claim(active,'uploading',Date.now());
  assert.equal((await f.call('publish/'+active+'/files/0','PUT',entries[0][1])).status,409);
  assert.equal((await f.call('publish/'+active,'DELETE')).status,409);
  await assert.rejects(f.store.claim(active,'committing',Date.now()));
  f.db.sqlite.prepare('UPDATE publish_operations SET lease_until = 0 WHERE id = ?').run(active);
  assert.equal((await f.call('publish/'+active+'/files/0','PUT',entries[0][1])).status,200);
});

test('branch movement after uploading stops commit without overwriting remote edits',async t=>{
  const f=await fixture();t.after(f.db.close);await f.start();await f.uploadAll();f.setHead('d'.repeat(40));
  const result=await f.call('publish/'+id+'/commit','POST',{});
  assert.equal(result.status,409);assert.equal(result.body.code,'draft_baseline_conflict');
  assert.equal(f.calls.some(x=>x.options.method==='PATCH'),false);
  assert.equal((await f.store.operation(id)).state,'conflict');
  assert.equal((await f.store.config()).active_operation,null);
});

test('branch movement during commit creation is checked again before updating the ref',async t=>{
  const f=await fixture();t.after(f.db.close);await f.start();await f.uploadAll();
  f.hookCommit(async()=>f.setHead('d'.repeat(40)));
  assert.equal((await f.call('publish/'+id+'/commit','POST',{})).body.code,'draft_baseline_conflict');
  assert.equal(f.calls.some(x=>x.options.method==='PATCH'),false);
  assert.equal((await f.store.operation(id)).state,'conflict');
});

test('expired workers cannot overwrite newer progress or change an observed terminal result',async t=>{
  const f=await fixture();t.after(f.db.close);await f.start();
  const oldLease=await f.store.claim(id,'uploading',1000);
  const newLease=await f.store.claim(id,'uploading',122000);
  await f.store.progress(id,{'site.config.js':tree},null,'ready',newLease);
  await assert.rejects(f.store.progress(id,{},null,'ready',oldLease),{code:'operation_lease_lost'});
  assert.equal(await f.store.finish(id,'conflict',oldLease),false);
  assert.equal((await f.store.config()).active_operation,id);
  assert.equal(await f.store.finish(id,'success',newLease),true);
  await assert.rejects(f.store.progress(id,{},null,'uncertain',newLease),{code:'operation_lease_lost'});
  assert.equal(await f.store.finish(id,'conflict',newLease),false);
  assert.equal((await f.store.operation(id)).state,'success');
});

test('reconciliation during a delayed ref response cannot be reverted by its late failure',async t=>{
  const f=await fixture();t.after(f.db.close);await f.start();await f.uploadAll();
  let release,entered;
  const waiting=new Promise(resolve=>entered=resolve), gate=new Promise(resolve=>release=resolve);
  f.hookPatch(async()=>{entered();await gate;throw new Error('lost response');});
  const committing=f.call('publish/'+id+'/commit','POST',{});
  await waiting;
  assert.equal((await f.call('publish/'+id)).body.state,'success');
  release();
  assert.equal((await committing).body.state,'success');
  assert.equal((await f.store.operation(id)).state,'success');
  assert.equal((await f.store.config()).active_operation,null);
});

test('lost ref-update response persists candidate and reconciles success without a second commit',async t=>{
  const f=await fixture();t.after(f.db.close);await f.start();await f.uploadAll();f.losePatch();
  assert.equal((await f.call('publish/'+id+'/commit','POST',{})).status,503);
  assert.equal((await f.store.operation(id)).state,'uncertain');
  assert.equal((await f.call('config/github','DELETE',{revision:1})).status,409);
  const result=await f.call('publish/'+id);assert.equal(result.body.state,'success');assert.equal(result.body.sha,candidate);
  assert.equal(f.calls.filter(x=>x.url.endsWith('/git/commits')).length,1);
});

test('lost create-commit response retries identical metadata and operation ID',async t=>{
  const f=await fixture();t.after(f.db.close);await f.start();await f.uploadAll();f.loseCommit();
  assert.equal((await f.call('publish/'+id+'/commit','POST',{})).status,503);
  assert.equal((await f.call('publish/'+id,'DELETE')).status,409);
  assert.equal((await f.call('publish/'+id+'/commit','POST',{})).status,200);
  const commits=f.calls.filter(x=>x.url.endsWith('/git/commits'));
  assert.equal(commits.length,2);assert.equal(commits[0].options.body,commits[1].options.body);
});

test('D1 configuration CAS rejects simultaneous saves and keeps one source of truth',async t=>{
  const f=await fixture();t.after(f.db.close);
  const results=await Promise.allSettled([f.store.save('cloudflare',{project:'one'},1),f.store.save('cloudflare',{project:'two'},1)]);
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
  assert.equal((await f.store.config()).revision,2);
});

test('production status reads encrypted D1 configuration, never legacy environment credentials',async t=>{
  const f=await fixture();t.after(f.db.close);
  const {loadCloudflare}=await import('../functions/api/deployments/[sha].js');
  await f.store.save('cloudflare',null,1);
  assert.deepEqual(await loadCloudflare({...f.env,CLOUDFLARE_API_TOKEN:'legacy'}),{});
  await f.store.save('cloudflare',{accountId:'1'.repeat(32),project:'site',secret:await encrypt(f.env,'cloudflare',token)},2);
  assert.deepEqual(await loadCloudflare(f.env),{accountId:'1'.repeat(32),project:'site',token});
});

test('static output excludes migration, credentials and old direct GitHub publishing',()=>{
  const source=fs.readFileSync('admin/admin.js','utf8');
  assert.doesNotMatch(source,/localStorage\.(?:getItem|setItem)\(GITHUB|saveToken|gh\.token/);
  assert.equal(fs.existsSync('admin/github-publisher.js'),false);
  assert.doesNotMatch(fs.readFileSync('admin/server-publisher.js','utf8'),/api\.github\.com|Authorization|Bearer/);
});

test('Pages domain and source must match at save, start and commit, denied saves retain encrypted configuration', async t => {
  const f=await fixture(); t.after(f.db.close);
  const before=await f.store.config();
  f.project.domains=['elsewhere.example'];
  assert.equal((await f.call('config/cloudflare','PUT',{revision:1,value:{...cloudflare,token}})).body.code,'pages_project_mismatch');
  f.project.domains=['atohome.cn']; f.project.source.config.repo_name='wrong';
  assert.equal((await f.call('config/github','PUT',{revision:1,value:github})).body.code,'pages_target_mismatch');
  assert.deepEqual(await f.store.config(),before);
  assert.equal((await f.start()).body.code,'pages_target_mismatch');
  f.project.source.config.repo_name='site'; await f.start();await f.uploadAll();
  f.project.production_branch='preview';
  assert.equal((await f.call('publish/'+id+'/commit','POST',{})).body.code,'pages_target_mismatch');
  assert.equal(f.calls.some(x=>x.options.method==='PATCH'),false);
  assert.equal((await f.call('publish/'+id,'DELETE')).status,200);
});

test('server validates structured content, binds scripts to canonical bytes, and checks media types', async t => {
  const f=await fixture();t.after(f.db.close);
  const forged=files(); forged[0].sha256=hash('arbitrary js');
  assert.equal((await f.start({files:forged})).body.code,'content_hash_mismatch');
  const invalid=structuredClone(snapshot);invalid.config.defaultLanguage='bad';
  assert.equal((await f.start({snapshot:invalid})).body.code,'invalid_content');
  const wrong=files(); wrong[3].size=25*1024*1024+1;
  assert.equal((await f.start({files:wrong})).body.code,'invalid_file_size');
  const fake=Buffer.alloc(video.length);wrong[3].size=fake.length;wrong[3].sha256=hash(fake);
  assert.equal((await f.start({files:wrong})).status,200);
  assert.equal((await f.call('publish/'+id+'/files/3','PUT',fake)).body.code,'invalid_media_type');
  assert.equal(f.calls.some(x=>x.url.endsWith('/git/blobs')),false);
});

test('branch protection releases the slot without declaring success or exposing provider errors', async t=>{
  const f=await fixture();t.after(f.db.close);await f.start();await f.uploadAll();f.project.protected=true;
  assert.equal((await f.call('publish/'+id+'/commit','POST',{})).body.code,'github_write_denied');
  assert.equal((await f.call('publish/'+id)).body.state,'aborted');
  assert.equal((await f.store.config()).active_operation,null);
});

test('retry recognizes a published ancestor after lost response and a later push',async t=>{
  const f=await fixture();t.after(f.db.close);await f.start();await f.uploadAll();f.losePatch();
  assert.equal((await f.call('publish/'+id+'/commit','POST',{})).status,503);
  f.setHead('d'.repeat(40));
  assert.equal((await f.call('publish/'+id+'/commit','POST',{})).body.sha,candidate);
  assert.equal(f.calls.filter(x=>x.options.method==='PATCH').length,1);
});

test('editor image publication and server validation agree on every generated byte, including responsive variants',async t=>{
  const f=await fixture();t.after(f.db.close);
  const {publication}=require('../admin/media-uploads.js');
  const {create}=require('../admin/server-publisher.js');
  const path='assets/uploads/photo.webp',small='assets/responsive/uploads/photo-320w.webp';
  const bytes=Buffer.from('RIFF0000WEBPVP8 ');
  const record={path,files:[small,path].map(path=>({path,blob:new Blob([bytes])})),metadata:{[path]:{width:640,height:320,variants:[{src:small,width:320},{src:path,width:640}],sha256:hash(bytes)}}};
  const draft=structuredClone({config:template.config, locales:template.locales,images:{}});
  draft.config.media.newImage=path;
  const media=await publication(draft.config.media,[record],template.images,Object.values(template.config.media),draft.images);
  let stored;
  const storage={getItem:()=>stored,setItem:(_,value)=>stored=value,removeItem:()=>stored=null};
  const publisher=create({storage,randomUUID:()=>id,fetchImpl:async(url,options)=>{
    const payload=typeof options.body==='string'?JSON.parse(options.body):options.body;
    assert.doesNotMatch(stored,/snapshot|newImage/);
    const result=await f.call(url.slice('/api/admin/'.length),options.method,payload);
    return Response.json(result.body,{status:result.status});
  }});
  const result=await publisher.commit({revision:1},'test image',[...content.files(draft),...media],baseline,draft);
  assert.equal(result.sha,candidate); assert.equal(stored,null);
  assert.equal(f.calls.filter(x=>x.url.endsWith('/git/blobs')).length,6);
  assert.equal(f.calls.filter(x=>x.url.endsWith('/git/commits')).length,1);
});

test('unknown outcome without a candidate stays attached to its original operation',async t=>{
  const f=await fixture();t.after(f.db.close);await f.start();await f.uploadAll();f.loseCommit();
  await f.call('publish/'+id+'/commit','POST',{});
  assert.equal((await f.call('publish/'+id)).body.state,'uncertain');
  assert.equal((await f.start({id:id2})).status,409);
  assert.equal((await f.start({message:'different'})).body.code,'operation_id_reused');
});
