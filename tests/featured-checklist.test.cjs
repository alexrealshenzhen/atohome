'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

// Drive the editor through its normal delegated events, using in-memory draft storage.
async function editor(order, {draft, names={}, fail=false}={}) {
  const listeners = {}, nodes = new Map(), writes = [];
  const ui = {writes, fail};
  let selectedChoices=[];
  function node(key) {
    if (!nodes.has(key)) nodes.set(key, {
      hasAttribute(name) { return name in this; }, getAttribute(name) { return this[name]; },
      matches() {return true;},
      classList: {add(name){ui.highlight={key,name};}, remove(name){ui.removedHighlight={key,name};}, toggle(){}}, querySelectorAll: () => [],
      querySelector: selector => node(key + ' ' + selector),
      setAttribute(name, value) { this[name] = String(value); },
      removeAttribute(name) {delete this[name];}, closest:selector=>selector==='.upload-button'?null:node(key+' '+selector),
      focus() { ui.focus = key; }, scrollIntoView(options) { ui.scrolled = key;ui.scrollOptions=options; },
      addEventListener(type, fn) { (this.listeners??={})[type]=fn; },
      append(child) { child.container = key; },
      prepend(child) { this.summary = child; }, remove(){}, innerHTML: '',
    });
    return nodes.get(key);
  }
  const document = {
    body: node('body'),
    querySelectorAll: selector => selector==='.featured-choice-modal [data-featured-choice]:checked' ? selectedChoices.map(value=>({value})) : [],
    querySelector: key => key === '.modal' && !node('#modal-root').innerHTML ? null : node(key),
    addEventListener(type, fn) { listeners[type] = fn; }, createElement: node,
  };
  const window = {
    addEventListener(){}, fetch: assert.fail, ConfigEditorModel: require('../admin/config-model.js'),
    PublishPreview:require('../admin/publish-preview.js'),
    ServerPublisher: {create: () => ({request: async () => ({})})}, AccessSession: {},
    MediaUploads: {create: () => ({init(){}, preview(){}})}, MediaEditor: {create: () => ({render(){}})},
    DeploymentStatus: {create: () => ({subscribe(){}, restore(){},current:()=>({status:'idle'})})},
  };
  const localStorage = {
    getItem(key) {
      if (key !== 'atohome-admin-draft-v2' || !draft) return null;
      if (typeof draft === 'string') return draft;
      const config = {...window.SITE_CONFIG, featuredProducts: draft};
      const locales = structuredClone(window.SITE_LOCALES);
      for (const [id, name] of Object.entries(names)) locales.en.productText[id].name = name;
      return JSON.stringify({config, locales, dirty: true});
    },
    removeItem(){},
    setItem(key, data) {
      if (ui.fail) throw new Error('Quota exceeded');
      writes.push(JSON.parse(data).config.featuredProducts);
    },
  };
  const context = vm.createContext({window, document, localStorage, setTimeout(){}, clearTimeout(){}, URL,structuredClone});
  for (const file of ['site.config.js','locales/en.js','locales/es.js']) vm.runInContext(read(file), context);
  if (order) window.SITE_CONFIG.featuredProducts = order;
  vm.runInContext(read('admin/admin.js'), context);
  await new Promise(resolve => setImmediate(resolve));
  const click = (action, data) => {
    if(action==='save-featured-choice'){
      const save=node('.featured-choice-modal [data-action="save-featured-choice"]');
      assert.equal(typeof save.listeners?.click,'function','the real save button binds its handler');
      save.listeners.click({stopPropagation(){}});
      return;
    }
    listeners.click({target:{closest: () => ({dataset:{action, ...data}})}});
  };
  return Object.assign(ui, {click, view: view => click('view', {view}),
    move: (id, direction) => click('move-featured', {id, direction}),
    escape: () => listeners.keydown({key:'Escape', preventDefault(){}}),
    choose(ids, {tampered=false}={}) {
      const order=[...node('#modal-root').innerHTML.matchAll(/data-featured-choice value="([^"]+)"/g)].map(match=>match[1]);
      if(!tampered)assert.ok(ids.every(id=>order.includes(id)),'select only visible product choices');
      selectedChoices=tampered?ids:order.filter(id=>ids.includes(id));
      click('save-featured-choice');
    },
    home: node('#view-home'), feedback: node('#featured-feedback'), toast: node('#toast'), recovery: node('#draft-recovery'),
    toggle: node('#featured-toggle'), panel: node('#featured-checklist'), sidebar: node('#sidebar-save-time'),
    pageGuide: node('#page-guide'), count: node('#featured-count'),
    modal: node('#modal-root'), choiceError: node('#featured-choice-error'),
  });
}

test('home checklist opens on demand, locates without editing and returns focus on Escape', async () => {
  const ui = await editor(['jh08','jh06','jh02']);
  assert.equal(ui.toggle.hidden, false);
  ui.view('home');
  assert.equal(ui.toggle.hidden, false);
  assert.equal(ui.panel.hidden, true);
  ui.click('toggle-checklist');
  assert.equal(ui.panel.hidden, false);
  assert.match(ui.panel.innerHTML, /将 JH06 移至首位/);
  ui.click('locate-featured');
  assert.match(ui.focus, /data-id="1".*data-direction="-1"/);
  ui.escape();
  assert.equal(ui.panel.hidden, true);
  assert.equal(ui.focus, '#featured-toggle');
  ui.click('toggle-checklist');
  ui.view('dashboard');
  assert.equal(ui.toggle.hidden, false);
  ui.view('home');
  assert.equal(ui.panel.hidden, true);
  assert.deepEqual(ui.writes, []);
});

test('all seven pages share an optional guide without editing the draft or leaking home progress', async () => {
  const ui=await editor();
  const labels={dashboard:'从首页开始',products:'找到并编辑商品',content:'先选语言，再选内容',media:'按使用位置管理素材',settings:'按用途检查设置',publish:'核对后再发布'};
  for(const [view,label] of Object.entries(labels)) {
    ui.view(view);
    assert.equal(ui.toggle.hidden,false,view+' guide entry');
    assert.equal(ui.toggle.getAttribute('aria-controls'),'page-guide');
    assert.equal(ui.toggle.getAttribute('aria-expanded'),'false');
    assert.equal(ui.pageGuide.hidden,true);
    ui.click('toggle-checklist');
    assert.equal(ui.pageGuide.hidden,false);
    assert.match(ui.pageGuide.innerHTML,new RegExp(label));
    assert.equal(ui.count.hidden,true);
    assert.equal(ui.focus,'#page-guide');
    ui.escape();
    assert.equal(ui.pageGuide.hidden,true);
    assert.equal(ui.focus,'#featured-toggle');
    ui.click('toggle-checklist');
    // Repainting the same page (filters and language tabs) keeps its guide open.
    ui.view(view);
    assert.equal(ui.pageGuide.hidden,false);
  }
  ui.view('home');
  assert.equal(ui.pageGuide.hidden,true);
  assert.equal(ui.count.hidden,false);
  assert.equal(ui.toggle.getAttribute('aria-controls'),'featured-checklist');
  ui.click('toggle-checklist');
  assert.equal(ui.panel.hidden,false);
  ui.view('products');
  assert.equal(ui.pageGuide.hidden,true);
  assert.equal(ui.toggle.getAttribute('aria-expanded'),'false');
  assert.equal(ui.count.textContent,'');
  assert.deepEqual(ui.writes,[]);
});

test('page guide locates real controls without clicking or saving them',async()=>{
  const ui=await editor();
  const targets={dashboard:'start',products:'search',content:'language',media:'upload',settings:'fields',publish:'review'};
  for(const [view,id] of Object.entries(targets)) {
    ui.view(view);
    ui.click('toggle-checklist');
    ui.click('locate-guide',{id});
    assert.ok(ui.focus.startsWith('#view-'+view+' '),view+' scoped target');
    assert.equal(ui.scrolled,ui.focus);
  }
  assert.deepEqual(ui.writes,[]);
});

test('locating shows pointer-visible feedback, centers the target and clears stale marks',async()=>{
  const ui=await editor();
  ui.view('products');ui.click('toggle-checklist');ui.click('locate-guide',{id:'edit'});
  const target=ui.focus;
  assert.equal(ui.scrollOptions.block,'center');
  assert.deepEqual(ui.highlight,{key:target,name:'is-guide-target'});
  assert.match(ui.toast.textContent,/已定位：编辑商品/);
  ui.click('locate-guide',{id:'search'});
  assert.deepEqual(ui.removedHighlight,{key:target,name:'is-guide-target'});
  const search=ui.focus;
  ui.view('home');
  assert.deepEqual(ui.removedHighlight,{key:search,name:'is-guide-target'});
  ui.click('toggle-checklist');ui.click('locate-featured');
  assert.equal(ui.scrollOptions.block,'center');
  assert.match(ui.highlight.key,/move-featured/);
  assert.match(ui.toast.textContent,/已定位：.*上移/);
  assert.deepEqual(ui.writes,[]);
});

test('tracks the same product through moves, collapse, a failed save, retry and undo', async () => {
  const ui = await editor(['jh08','jh05','jh02']);
  ui.view('home');
  ui.click('toggle-checklist');
  ui.move(1, 1);
  assert.match(ui.panel.innerHTML, /位置 3.*上移.*2 次/);
  ui.click('toggle-checklist');
  ui.move(2, -1);
  ui.fail = true;
  ui.move(1, -1);
  ui.click('toggle-checklist');
  assert.match(ui.panel.innerHTML, /已完成 2 \/ 3/);
  assert.match(ui.panel.innerHTML, /保存失败，请下载备份/);
  assert.doesNotMatch(ui.panel.innerHTML, /locate-featured|已自动保存/);
  assert.equal(ui.sidebar.textContent, '保存失败，请下载备份');
  ui.fail = false;
  ui.move(0, 1);
  ui.move(1, -1);
  assert.deepEqual(ui.writes.at(-1), ['jh05','jh08','jh02']);
  assert.match(ui.panel.innerHTML, /已完成 3 \/ 3/);
  assert.match(ui.panel.innerHTML, /已自动保存在此浏览器/);
  ui.view('dashboard');
  ui.view('home');
  ui.click('toggle-checklist');
  assert.match(ui.panel.innerHTML, /JH05 已在位置 1/);
  ui.move(0, 1);
  assert.match(ui.panel.innerHTML, /已完成 1 \/ 3/);
  assert.equal(ui.writes.length, 5);
});

test('short or invalid lists never suggest a missing control or complete the task', async () => {
  for (const order of [[], ['jh05'], ['jh05','missing'], ['jh05','jh05']]) {
    const ui = await editor(order);
    ui.view('home');
    ui.click('toggle-checklist');
    assert.match(ui.panel.innerHTML, /更换首页推荐商品/);
    assert.doesNotMatch(ui.panel.innerHTML, /locate-featured|已完成 3|← 上移/);
    assert.deepEqual(ui.writes, []);
  }
});

test('a dialog gets Escape first and removing the target requires an explicit restart', async () => {
  const ui = await editor(['jh08','jh06','jh05']);
  ui.view('home');
  ui.click('toggle-checklist');
  ui.click('choose-featured');
  ui.escape();
  assert.equal(ui.panel.hidden, false);
  assert.deepEqual(ui.writes, []);
  ui.click('choose-featured');
  ui.choose(['jh08','jh05']);
  assert.match(ui.panel.innerHTML, /原商品已移出推荐列表/);
  assert.doesNotMatch(ui.panel.innerHTML, /locate-featured/);
  ui.click('restart-checklist');
  assert.match(ui.panel.innerHTML, /将 JH05 移至首位/);
  assert.deepEqual(ui.writes, [['jh08','jh05']]);
});

test('the moved card is scrolled into view and reports only the latest save during immediate retry', async () => {
  const ui = await editor(['jh02','jh05','jh06']);
  ui.view('home');
  ui.click('toggle-checklist');
  ui.move(1, 1);
  ui.click('locate-featured');
  ui.move(2, -1);
  ui.fail = true;
  ui.move(1, -1);
  assert.doesNotMatch(ui.toast.className || '', /is-visible/);
  assert.match(ui.feedback.textContent, /2\/3.*保存失败，请下载备份/);
  assert.equal(ui.feedback.container, '[data-featured-index="0"]');
  assert.equal(ui.scrolled, ui.feedback.container);
  ui.fail = false;
  ui.move(0, 1);
  assert.match(ui.feedback.textContent, /已自动保存在此浏览器/);
  ui.move(1, -1);
  ui.click('toggle-checklist');
  ui.click('toggle-checklist');
  assert.match(ui.feedback.textContent, /3\/3.*已自动保存在此浏览器/);
  assert.doesNotMatch(ui.feedback.textContent, /失败/);
  assert.doesNotMatch(ui.toast.className || '', /is-visible/);
});

test('replacing recommendations reports its save result beside the control, even with the checklist closed', async () => {
  const ui = await editor(['jh02','jh05']);
  ui.view('home');
  ui.fail = true;
  ui.click('choose-featured');
  ui.choose(['jh06','jh08']);
  assert.equal(ui.feedback.textContent, '保存失败，请下载备份');
  assert.equal(ui.focus, '[data-action="choose-featured"]');
  ui.fail = false;
  ui.click('choose-featured');
  ui.choose(['jh08','jh06']);
  assert.equal(ui.feedback.textContent, '已自动保存在此浏览器');
  assert.doesNotMatch(ui.toast.className || '', /is-visible/);
});

test('recommendation choices show current selections first with actual products and preserve their order', async () => {
  const ui=await editor(['jh08','jh02','jh05']);
  ui.view('home');
  ui.click('choose-featured');
  const choices=[...ui.modal.innerHTML.matchAll(/data-featured-choice value="([^"]+)" ([^>]+)>/g)];
  assert.deepEqual(choices.slice(0,3).map(match=>match[1]),['jh08','jh02','jh05']);
  assert.ok(choices.slice(0,3).every(match=>match[2].includes('checked')));
  assert.ok(choices.slice(3).every(match=>!match[2].includes('checked')));
  assert.equal(choices.length,21);
  assert.match(ui.modal.innerHTML,/JH08 Air Purifier/);
  assert.ok(ui.modal.innerHTML.includes('assets/jh08.webp'));
  assert.doesNotMatch(ui.modal.innerHTML,/request-value|英文逗号/);
  assert.deepEqual(ui.writes,[]);
  ui.choose(['jh06','jh05','jh08']);
  assert.deepEqual(ui.writes.at(-1),['jh08','jh05','jh06']);
  ui.click('choose-featured');
  ui.choose(['jh08','jh05','jh06']);
  assert.deepEqual(ui.writes.at(-1),['jh08','jh05','jh06']);
});

test('recommendation save rejects empty, duplicate and missing choices before changing the draft', async () => {
  const ui=await editor(['jh08','jh02']);
  ui.view('home');
  ui.click('choose-featured');
  for(const ids of [[],['jh08','jh08'],['jh08','missing']]){
    ui.choose(ids,{tampered:true});
    assert.match(ui.choiceError.textContent,/至少选择一件已存在且不重复/);
    assert.equal(ui.focus,'.featured-choice-modal [data-featured-choice]');
    assert.match(ui.modal.innerHTML,/保存推荐/);
    assert.deepEqual(ui.writes,[]);
  }
  ui.choose(['jh02']);
  assert.deepEqual(ui.writes,[['jh02']]);
  assert.equal(ui.modal.innerHTML,'');
});

test('cancelling the recommendation choices leaves the list and stable checklist target untouched', async () => {
  const ui=await editor(['jh08','jh06','jh02']);
  ui.view('home');
  ui.click('toggle-checklist');
  ui.click('choose-featured');
  ui.escape();
  assert.deepEqual(ui.writes,[]);
  assert.match(ui.panel.innerHTML,/将 JH06 移至首位/);
  assert.equal(ui.panel.hidden,false);
  assert.equal(ui.modal.innerHTML,'');
});

test('locating acknowledges the restored target and saving keeps the restored draft', async () => {
  const draft = ['jh05','jh02','jh06','jh08'];
  const ui = await editor(undefined, {draft});
  assert.match(ui.recovery.textContent, /没有比较快照/);
  assert.match(ui.recovery.className, /is-visible/);
  ui.view('home');
  ui.click('toggle-checklist');
  assert.match(ui.panel.innerHTML, /将 JH02 移至首位/);
  ui.click('locate-featured');
  assert.match(ui.focus, /data-id="1".*data-direction="-1"/);
  assert.match(ui.toast.textContent,/已定位：JH02/);
  assert.deepEqual(ui.writes, [draft]);
  ui.move(1, -1);
  assert.deepEqual(ui.writes.at(-1), ['jh02','jh05','jh06','jh08']);
  assert.match(ui.feedback.textContent, /3\/3.*已自动保存在此浏览器/);
  assert.match(ui.recovery.textContent,/没有比较快照/);
  assert.doesNotMatch(ui.toast.className || '', /is-visible/);
});

test('draft read and write errors take precedence over the recovery notice', async () => {
  for (const [options, error] of [
    [{draft: '{'}, /本机草稿无法读取/],
    [{draft: '{}'}, /本机草稿结构无效/],
    [{draft: ['jh05','jh02'], fail: true}, /本地存储不可用/],
  ]) {
    const ui = await editor(undefined, options);
    assert.match(ui.toast.className, /toast-error/);
    assert.match(ui.toast.textContent, error);
    assert.doesNotMatch(ui.recovery.className || '', /is-visible/);
    assert.deepEqual(ui.writes, []);
  }
});

for (const name of [{text: 'Broken'}, ['Broken']]) {
  test(`restoring an ${Array.isArray(name) ? 'array' : 'object'} name preserves validation and failed sort feedback`, async () => {
    const draft = ['jh08','jh06','jh02'];
    const ui = await editor(undefined, {draft, names: {jh06: name}});
    ui.view('home');
    assert.equal(ui.panel.hidden, true);
    assert.match(ui.home.summary.innerHTML, /locales\.en\.productText\.jh06\.name：.*商品名不能为空/);
    assert.match(ui.home.innerHTML, /<strong>jh06<\/strong>/);
    ui.click('toggle-checklist');
    assert.match(ui.panel.innerHTML, /将 jh06 移至首位/);
    ui.click('locate-featured');
    assert.match(ui.focus, /data-id="1".*data-direction="-1"/);
    ui.fail = true;
    ui.move(1, -1);
    assert.match(ui.feedback.textContent, /2\/3.*保存失败，请下载备份/);
    assert.equal(ui.feedback.container, '[data-featured-index="0"]');
    assert.deepEqual(ui.writes, [draft]);
  });
}

test('move buttons identify the product and its current position after reordering', async () => {
  const draft = ['jh08','jh06','jh02'];
  const ui = await editor(undefined, {draft, names: {jh06: 'Air "Mini" & More'}});
  ui.view('home');
  const labels = () => [...ui.home.innerHTML.matchAll(/aria-label="((?:上移|下移) [^"]+)"/g)].map(match => match[1]);
  const mini = 'Air &quot;Mini&quot; &amp; More';
  assert.deepEqual(labels(), [
    '下移 JH08 Air Purifier，当前位置 1',
    `上移 ${mini}，当前位置 2`, `下移 ${mini}，当前位置 2`,
    '上移 JH02 Air Purifier，当前位置 3',
  ]);
  ui.move(1, -1);
  assert.deepEqual(labels(), [
    `下移 ${mini}，当前位置 1`,
    '上移 JH08 Air Purifier，当前位置 2', '下移 JH08 Air Purifier，当前位置 2',
    '上移 JH02 Air Purifier，当前位置 3',
  ]);
});
