const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('only the active hero slide has an image source in the initial document', () => {
  const html = read('index.html');
  const images = [...html.matchAll(/<img\b[^>]*class="hero-image"[^>]*>/g)].map(match => match[0]);
  assert.equal(images.length, 4);
  assert.match(images[0], /\bsrc="assets\/holiday-hero\.webp"/);
  assert.match(images[0], /\bsrcset="assets\/responsive\/holiday-hero-/);
  for (const image of images.slice(1)) {
    assert.match(image, /\bdata-hero-image="[^"]+"/);
    assert.doesNotMatch(image, /\b(?:src|srcset|data-config-src)="/);
    assert.match(image, /\bwidth="\d+"/);
    assert.match(image, /\bheight="\d+"/);
  }
});

function runSlideshow() {
  const configWindow = {};
  vm.runInNewContext(read('site.config.js'), {window: configWindow});
  const assets = require('../image-assets.js');
  const listeners = new Map();
  const intervals = new Map();
  const timeouts = new Map();
  let nextTimerId = 0;

  function element(tagName, dataset = {}, attributes = {}) {
    const nodeListeners = new Map();
    const attrs = new Map(Object.entries(attributes));
    return {
      tagName,
      dataset,
      attributes: attrs,
      classList: {toggle() {}},
      addEventListener(type, listener) { nodeListeners.set(type, listener); },
      dispatch(type, event = {}) { nodeListeners.get(type)?.(event); },
      getAttribute(name) { return attrs.get(name) ?? null; },
      hasAttribute(name) { return attrs.has(name); },
      setAttribute(name, value) { attrs.set(name, String(value)); },
      removeAttribute(name) { attrs.delete(name); },
      querySelector() { return element('SPAN'); },
    };
  }

  const keys = ['holidayHero', 'blackFriday', 'petHero', 'airHero'];
  const slides = keys.map((key, index) => {
    const image = element('IMG', index ? {heroImage: key} : {}, index ? {} : {src: configWindow.SITE_CONFIG.media[key]});
    const slide = element('DIV');
    slide.querySelector = selector => selector === '[data-hero-image]' && index ? image : null;
    slide.image = image;
    return slide;
  });
  const dots = slides.map((_, index) => element('BUTTON', {goto: String(index)}));
  const pauseButton = element('BUTTON');
  const hero = element('SECTION');
  hero.contains = () => false;
  const currentLabel = element('SPAN');
  const documentListeners = new Map();
  const document = {
    hidden: false,
    activeElement: null,
    addEventListener(type, listener) { documentListeners.set(type, listener); },
    querySelectorAll(selector) { return selector === '.hero-slide' ? slides : dots; },
    querySelector(selector) {
      if (selector === '.hero') return hero;
      if (selector === '#slide-pause') return pauseButton;
      if (selector === '#current-slide') return currentLabel;
      return null;
    },
  };
  const window = {
    StoreI18n: {
      format(value) { return value; },
      read(key) { return key.startsWith('media.') ? configWindow.SITE_CONFIG.media[key.slice(6)] : key; },
    },
    AtohomeImages: assets,
    matchMedia: () => ({matches: false, addEventListener() {}}),
    addEventListener(type, listener) { listeners.set(type, listener); },
  };
  const context = vm.createContext({
    window,
    document,
    MutationObserver: class {observe() {}},
    setInterval(callback, delay) {const id = ++nextTimerId; intervals.set(id, {callback, delay}); return id;},
    clearInterval(id) {intervals.delete(id);},
    setTimeout(callback, delay) {const id = ++nextTimerId; timeouts.set(id, {callback, delay}); return id;},
    clearTimeout(id) {timeouts.delete(id);},
  });
  vm.runInContext(read('slideshow.js'), context);
  return {slides, dots, currentLabel, intervals, timeouts};
}

test('initial loading, manual changes and the automatic preload request only needed hero images', () => {
  const {slides, dots, currentLabel, intervals, timeouts} = runSlideshow();
  assert.equal(currentLabel.textContent, '01');
  assert.deepEqual(slides.slice(1).map(slide => slide.image.getAttribute('src')), [null, null, null]);

  dots[2].dispatch('pointerenter');
  assert.equal(slides[2].image.getAttribute('src'), 'assets/pet-hero.webp');
  dots[2].dispatch('click');
  const petImage = slides[2].image;
  assert.equal(petImage.getAttribute('src'), 'assets/pet-hero.webp');
  assert.equal(petImage.getAttribute('data-hero-image'), null);
  assert.match(petImage.getAttribute('srcset'), /assets\/responsive\/pet-hero-/);
  assert.equal(petImage.getAttribute('sizes'), '100vw');
  assert.equal(currentLabel.textContent, '03');
  assert.deepEqual(slides.slice(1).map(slide => slide.image.getAttribute('src')), [null, 'assets/pet-hero.webp', null]);

  const preload = [...timeouts.values()].find(timer => timer.delay === 6000);
  assert.ok(preload);
  timeouts.delete([...timeouts].find(([, timer]) => timer === preload)[0]);
  preload.callback();
  assert.equal(slides[3].image.getAttribute('src'), 'assets/air-hero.webp');
  assert.equal(slides[1].image.getAttribute('src'), null);

  const rotation = [...intervals.values()][0];
  assert.equal(rotation.delay, 8000);
  rotation.callback();
  assert.equal(currentLabel.textContent, '04');
  assert.match(slides[3].image.getAttribute('srcset'), /assets\/responsive\/air-hero-/);
  assert.ok([...timeouts.values()].some(timer => timer.delay === 6000));
});
