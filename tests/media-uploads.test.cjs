'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const {createHash} = require('node:crypto');
const {validateFile, referencedRecords, publication} = require('../admin/media-uploads.js');
const {zip} = require('../admin/download-archive.js');
const {create} = require('../admin/github-publisher.js');

test('upload limits reject empty, oversized, unsupported and wrong-kind files before processing', () => {
  for (const file of [{type:'image/svg+xml',size:12},{type:'text/html',size:12},{type:'image/png',size:0},{type:'image/jpeg',size:21*1024*1024},{type:'video/mp4',size:41*1024*1024}]) assert.throws(()=>validateFile(file));
  assert.throws(()=>validateFile({type:'video/webm',size:12},'image'));
  assert.throws(()=>validateFile({type:'image/webp',size:12},'video'));
  assert.equal(validateFile({type:'image/png',size:100}),'image');
  assert.equal(validateFile({type:'video/mp4',size:40*1024*1024}),'video');
});

test('referenced upload records include active media and posters but omit unused drafts', () => {
  const records=[
    {path:'assets/uploads/photo.webp'},
    {path:'assets/uploads/movie.mp4',poster:'assets/uploads/poster.webp'},
    {path:'assets/uploads/unused.webp'},
  ];
  assert.deepEqual(referencedRecords({hero:'assets/uploads/photo.webp',poster:'assets/uploads/poster.webp'},records),records.slice(0,2));
});

test('publication preserves binary bytes and merges generated image metadata without uploading unused drafts', async () => {
  const bytes = new Uint8Array([0,255,128,1,13,10]), path='assets/uploads/photo.webp';
  const metadata = {width:640,height:320,variants:[{src:path,width:640}],sha256:createHash('sha256').update(bytes).digest('hex')};
  const record={path,files:[{path,blob:new Blob([bytes])}],metadata:{[path]:metadata}};
  const entries=await publication({hero:path,shared:path},[record,{path:'assets/uploads/unused.webp',files:[],metadata:{}}],{'assets/old.webp':{width:1}});
  assert.equal(entries.length,2);
  assert.deepEqual(entries[0],[path,bytes]);
  const context={module:{exports:{}}};
  vm.runInNewContext(entries[1][1],context);
  assert.equal(context.module.exports[path].sha256,metadata.sha256);
  assert.equal(context.module.exports['assets/old.webp'].width,1);
});

test('publication includes video and generated poster together and fails visibly on a missing local upload', async () => {
  const path='assets/uploads/movie.mp4',poster='assets/uploads/movie-poster.webp';
  const record={path,poster,files:[{path,blob:new Blob(['video'])},{path:poster,blob:new Blob(['poster'])}],metadata:{[poster]:{width:320,height:240,variants:[]}}};
  const entries=await publication({video:path,poster},[record],{});
  assert.deepEqual(entries.map(([name])=>name),[path,poster,'image-data.js']);
  await assert.rejects(publication({video:path},[],{}),/缺失/);
  assert.deepEqual(await publication({video:path},[],{},[path]),[],'already deployed files need no local draft');
});

test('GitHub atomically commits text and binary files without UTF-8 corrupting media', async () => {
  const binary=Uint8Array.from({length:70000},(_,i)=>i%256),calls=[];
  const responses=[{object:{sha:'parent'}},{tree:{sha:'base'}},{sha:'config'},{sha:'media'},{sha:'tree'},{sha:'commit'},{object:{sha:'commit'}}];
  const publisher=create({fetchImpl:async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>responses[calls.length-1]}}});
  await publisher.commit({owner:'test',repo:'test',branch:'main',token:'fake'},'test',[['site.config.js','中文'],['assets/uploads/photo.webp',binary]]);
  assert.deepEqual(Buffer.from(JSON.parse(calls[3].options.body).content,'base64'),Buffer.from(binary));
  assert.equal(Buffer.from(JSON.parse(calls[2].options.body).content,'base64').toString(),'中文');
  assert.equal(calls.at(-1).options.method,'PATCH');
  assert.deepEqual(JSON.parse(calls[4].options.body).tree.map(item=>item.path),['site.config.js','assets/uploads/photo.webp']);
});

test('download archive retains paths, UTF-8 and binary bytes with valid CRC and directory offsets', async () => {
  const entries=[['locales/en.js','中文'],['assets/uploads/photo.webp',new Uint8Array([0,255,128])]];
  const archive=new Uint8Array(await zip(entries).arrayBuffer()),view=new DataView(archive.buffer);
  let offset=0;
  for(const [path,value] of entries){
    assert.equal(view.getUint32(offset,true),0x04034b50);
    const size=view.getUint32(offset+18,true),length=view.getUint16(offset+26,true);
    assert.equal(new TextDecoder().decode(archive.slice(offset+30,offset+30+length)),path);
    assert.deepEqual(archive.slice(offset+30+length,offset+30+length+size),typeof value==='string'?new TextEncoder().encode(value):value);
    offset+=30+length+size;
  }
  assert.equal(view.getUint32(offset,true),0x02014b50);
  assert.equal(view.getUint32(archive.length-6,true),offset);
  assert.throws(()=>zip([['../escape','bad']]));
});
