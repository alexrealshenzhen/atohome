'use strict';
const {test,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {build,loadConfiguration}=require('../scripts/build-site.cjs');
const root=path.resolve(__dirname,'..');
const output=path.join(root,'artifacts','partner-faq-unit-build');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const {config,locales}=loadConfiguration();
after(()=>fs.rmSync(output,{recursive:true,force:true}));

test('homepage exposes five native FAQs with complete bilingual content and one initial disclosure',()=>{
  const html=read('index.html');
  const section=html.match(/<section class="partner-faq\b[^]*?<\/section>/)?.[0];
  assert.ok(section);
  assert.equal((section.match(/<details\b/g)||[]).length,5);
  assert.equal((section.match(/<details open=""/g)||[]).length,1);
  assert.equal((section.match(/<summary>/g)||[]).length,5);
  assert.doesNotMatch(section,/<form\b|<h1\b|role="button"/);
  assert.doesNotMatch(section,/partner-faq-answer-note|copy\.faq\.helpful|\.hint/);
  assert.match(section,/href="#inquiry-message"[^>]*data-inquiry-focus/);
  for(const language of ['en','es']){
    const faq=locales[language].copy.faq;
    assert.equal(faq.questions.length,5);
    assert.equal(faq.helpful,undefined);
    for(const question of faq.questions){
      assert.ok(question.title.trim());
      assert.ok(question.answer.trim());
      assert.equal(question.hint,undefined);
    }
    for(let index=0;index<5;index++)for(const field of ['title','answer'])assert.ok(section.includes('copy:copy.faq.questions.'+index+'.'+field));
    assert.equal(locales[language].technology,undefined);
  }
  assert.equal(config.technology,undefined);
  assert.equal(config.media.techQuiet,undefined);
  assert.equal(config.media.techFilter,undefined);
});

test('retired technology behavior has no runtime consumers',()=>{
  for(const file of ['index.html','app.js','i18n.js','scripts/build-site.cjs','styles.css']){
    assert.doesNotMatch(read(file),/\bdata-tech\b|\.tech-item\b|#technology|\.technology\b|\.technology-copy\b|config\.technology|shared\.technology|local\.technology|technology\.images|technology\.alts|ui\.accordion/,file);
  }
  const html=read('index.html');
  assert.match(html,/href="#partner-faq"/);
  assert.match(html,/data-config-href="copy.journal.archiveHref"/);
  const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]));
  for(const [,id]of html.matchAll(/\bhref="#([^"]+)"/g))assert.ok(ids.has(id),'Unresolved anchor: '+id);
});

test('article navigation returns to the correct home FAQ and localized story archive',()=>{
  build({outDir:output});
  for(const language of ['en','es']){
    const prefix=language==='es'?'es/':'';
    const html=fs.readFileSync(path.join(output,prefix+'stories/index.html'),'utf8');
    assert.ok(html.includes('href="/?lang='+language+'#partner-faq"'));
    assert.ok(html.includes('href="/'+prefix+'stories/" data-config-href="copy.journal.archiveHref"'));
    assert.doesNotMatch(html,/id="partner-faq"|#technology/);
  }
});

test('FAQ contact entry focuses the existing message field without mutating or submitting it',()=>{
  let click;
  const calls=[];
  const editor={value:'Existing project notes',focus:options=>calls.push(options)};
  const form={elements:{email:{},message:editor},querySelector:()=>({}),querySelectorAll:()=>[]};
  const document={querySelector:selector=>selector==='[data-inquiry]'?form:{},querySelectorAll:()=>[{addEventListener:(event,fn)=>{assert.equal(event,'click');click=fn;}}]};
  const code=read('inquiry.js');
  const prelude=code.slice(0,code.indexOf('  let pending = false;'))+'\n})();';
  vm.runInNewContext(prelude,{document,requestAnimationFrame:callback=>callback()});
  click();
  assert.equal(editor.value,'Existing project notes');
  assert.equal(calls.length,1);
  assert.equal(calls[0].preventScroll,true);
});
