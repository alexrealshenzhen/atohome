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
  function node(key) {
    if (!nodes.has(key)) nodes.set(key, {
      hasAttribute(name) { return name in this; }, getAttribute(name) { return this[name]; },
      classList: {add(){}, remove(){}, toggle(){}}, querySelectorAll: () => [],
      querySelector: selector => node(key + ' ' + selector),
      setAttribute(name, value) { this[name] = String(value); },
      focus() { ui.focus = key; }, scrollIntoView() { ui.scrolled = key; }, addEventListener(){},
      append(child) { child.container = key; },
      prepend(child) { this.summary = child; }, remove(){}, innerHTML: '',
    });
    return nodes.get(key);
  }
  const document = {
    body: node('body'), querySelectorAll: () => [],
    querySelector: key => key === '.modal' && !node('#modal-root').innerHTML ? null : node(key),
    addEventListener(type, fn) { listeners[type] = fn; }, createElement: node,
  };
  const window = {
    addEventListener(){}, fetch: assert.fail, ConfigEditorModel: require('../admin/config-model.js'),
    ServerPublisher: {create: () => ({request: async () => ({})})}, AccessSession: {},
    MediaUploads: {create: () => ({init(){}, preview(){}})}, MediaEditor: {create: () => ({})},
    DeploymentStatus: {create: () => ({subscribe(){}, restore(){}})},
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
  const context = vm.createContext({window, document, localStorage, setTimeout(){}, clearTimeout(){}, URL});
  for (const file of ['site.config.js','locales/en.js','locales/es.js']) vm.runInContext(read(file), context);
  if (order) window.SITE_CONFIG.featuredProducts = order;
  vm.runInContext(read('admin/admin.js'), context);
  await new Promise(resolve => setImmediate(resolve));
  const click = (action, data) => listeners.click({target:{closest: () => ({dataset:{action, ...data}})}});
  return Object.assign(ui, {click, view: view => click('view', {view}),
    move: (id, direction) => click('move-featured', {id, direction}),
    escape: () => listeners.keydown({key:'Escape', preventDefault(){}}),
    async submit(value) {
      listeners.submit({target: {matches: () => true, elements: {namedItem: () => ({value})}}, preventDefault(){}});
      await new Promise(resolve => setImmediate(resolve));
    },
    home: node('#view-home'), feedback: node('#featured-feedback'), toast: node('#toast'), recovery: node('#draft-recovery'),
    toggle: node('#featured-toggle'), panel: node('#featured-checklist'), sidebar: node('#sidebar-save-time'),
  });
}

test('home checklist opens on demand, locates without editing and returns focus on Escape', async () => {
  const ui = await editor(['jh08','jh06','jh02']);
  assert.equal(ui.toggle.hidden, true);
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
  assert.equal(ui.toggle.hidden, true);
  ui.view('home');
  assert.equal(ui.panel.hidden, true);
  assert.deepEqual(ui.writes, []);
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
  await ui.submit('jh08, jh05');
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
  await ui.submit('jh06, jh08');
  assert.equal(ui.feedback.textContent, '保存失败，请下载备份');
  assert.equal(ui.focus, '[data-action="choose-featured"]');
  ui.fail = false;
  ui.click('choose-featured');
  await ui.submit('jh08, jh06');
  assert.equal(ui.feedback.textContent, '已自动保存在此浏览器');
  assert.doesNotMatch(ui.toast.className || '', /is-visible/);
});

test('a restored draft keeps its own notice while locating and saving the restored second item', async () => {
  const draft = ['jh05','jh02','jh06','jh08'];
  const ui = await editor(undefined, {draft});
  assert.match(ui.recovery.textContent, /已恢复本机保存的未发布修改/);
  assert.match(ui.recovery.className, /is-visible/);
  ui.view('home');
  ui.click('toggle-checklist');
  assert.match(ui.panel.innerHTML, /将 JH02 移至首位/);
  ui.click('locate-featured');
  assert.match(ui.focus, /data-id="1".*data-direction="-1"/);
  assert.deepEqual(ui.writes, [draft]);
  ui.move(1, -1);
  assert.deepEqual(ui.writes.at(-1), ['jh02','jh05','jh06','jh08']);
  assert.match(ui.feedback.textContent, /3\/3.*已自动保存在此浏览器/);
  assert.match(ui.recovery.className, /is-visible/);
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
