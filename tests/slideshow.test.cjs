const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('the lifestyle slide keeps its video control while removing the bottom carousel pause button', () => {
  const html = read('index.html');
  const images = [...html.matchAll(/<img\b[^>]*class="hero-image"[^>]*>/g)].map(match => match[0]);
  assert.equal(images.length, 5);
  assert.match(images[0], /\bsrc="assets\/hero-lifestyle\.webp"/);
  assert.match(images[0], /\bsrcset="assets\/responsive\/hero-lifestyle-/);
  for (const image of images.slice(1)) {
    assert.match(image, /\bdata-hero-image="[^"]+"/);
    assert.doesNotMatch(image, /\b(?:src|srcset|data-config-src)="/);
    assert.match(image, /\bwidth="\d+"/);
    assert.match(image, /\bheight="\d+"/);
  }
  assert.match(html, /<source[^>]+data-hero-mobile-image="holidayMobile"[^>]*>/);
  const video = html.match(/<video\b[^>]*id="hero-video"[^>]*>/)?.[0];
  assert.ok(video);
  assert.match(video, /\bpreload="none"/);
  assert.match(video, /\bmuted=""/);
  assert.match(video, /\bloop=""/);
  assert.match(video, /\baria-hidden="true"/);
  assert.doesNotMatch(video, /(?:^|\s)controls(?:\s|=|>)/);
  assert.match(html, /id="hero-video-toggle"/);
  assert.match(html, /id="hero-video-status"/);
  assert.doesNotMatch(html, /slide-pause/);
  assert.match(read('locales/en.js'), /"playVideoAction":\s*"SEE IT IN ACTION"/);
  assert.match(read('locales/en.js'), /"pauseVideoAction":\s*"PAUSE LIFESTYLE FILM"/);
  assert.match(html, /data-goto="4"/);
  assert.match(read('styles.css'), /flex-direction:column/);
});

function runSlideshow(prefersReducedMotion = false) {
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
      dispatch(type, event = {}) { return nodeListeners.get(type)?.(event); },
      getAttribute(name) { return attrs.get(name) ?? null; },
      hasAttribute(name) { return attrs.has(name); },
      setAttribute(name, value) { attrs.set(name, String(value)); },
      removeAttribute(name) { attrs.delete(name); },
      querySelector() { return element('SPAN'); },
    };
  }

  const keys = ['heroLifestyle', 'holidayHero', 'blackFriday', 'petHero', 'airHero'];
  const slides = keys.map((key, index) => {
    const lazy = index > 0;
    const image = element('IMG', lazy ? {heroImage: key} : {}, lazy ? {} : {src: configWindow.SITE_CONFIG.media[key]});
    image.hidden = false;
    const mobileSource = index === 1 ? element('SOURCE', {heroMobileImage: 'holidayMobile'}, {sizes: '100vw'}) : null;
    const slide = element('DIV');
    slide.querySelector = selector => (selector === '[data-hero-image]' && lazy) || (selector === '[data-hero-mobile-image]' && mobileSource) || (selector === '.hero-image' && index === 0) ? selector === '[data-hero-mobile-image]' ? mobileSource : image : null;
    slide.image = image;
    slide.mobileSource = mobileSource;
    return slide;
  });
  const dots = slides.map((_, index) => element('BUTTON', {goto: String(index)}));
  const videoLabel = element('SPAN');
  const videoIcon = element('SPAN');
  const videoToggle = element('BUTTON');
  videoToggle.querySelector = selector => selector === '.hero-video-label' ? videoLabel : selector === '.hero-video-icon' ? videoIcon : null;
  const videoStatus = element('SPAN');
  const videoListeners = new Map();
  const heroVideo = {
    paused: true,
    hidden: true,
    currentTime: 0,
    addEventListener(type, listener) { videoListeners.set(type, listener); },
    dispatch(type) { videoListeners.get(type)?.(); },
    async play() { this.paused = false; this.dispatch('play'); this.dispatch('playing'); },
    pause() { if (!this.paused) { this.paused = true; this.dispatch('pause'); } },
  };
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
      if (selector === '#hero-video') return heroVideo;
      if (selector === '#hero-video-toggle') return videoToggle;
      if (selector === '#hero-video-status') return videoStatus;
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
    matchMedia: () => ({matches: prefersReducedMotion, addEventListener() {}}),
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
  return {slides, dots, currentLabel, intervals, timeouts, heroVideo, videoToggle, videoLabel, videoIcon};
}

test('initial loading, manual changes and the automatic preload request only needed hero images', () => {
  const {slides, dots, currentLabel, intervals, timeouts} = runSlideshow();
  assert.equal(slides.length, 5);
  assert.equal(currentLabel.textContent, '01');
  assert.equal(slides[0].image.getAttribute('src'), 'assets/hero-lifestyle.webp');
  assert.equal(slides[1].image.getAttribute('src'), null);
  assert.equal(slides[1].mobileSource.getAttribute('srcset'), null);
  assert.deepEqual(slides.slice(2).map(slide => slide.image.getAttribute('src')), [null, null, null]);

  dots[1].dispatch('click');
  assert.equal(slides[1].image.getAttribute('src'), 'assets/holiday-hero.webp');
  assert.match(slides[1].mobileSource.getAttribute('srcset'), /assets\/responsive\/holiday-mobile-/);
  assert.equal(slides[1].mobileSource.getAttribute('data-hero-mobile-image'), null);
  dots[0].dispatch('click');

  dots[3].dispatch('pointerenter');
  assert.equal(slides[3].image.getAttribute('src'), 'assets/pet-hero.webp');
  dots[3].dispatch('click');
  const petImage = slides[3].image;
  assert.equal(petImage.getAttribute('src'), 'assets/pet-hero.webp');
  assert.equal(petImage.getAttribute('data-hero-image'), null);
  assert.match(petImage.getAttribute('srcset'), /assets\/responsive\/pet-hero-/);
  assert.equal(petImage.getAttribute('sizes'), '100vw');
  assert.equal(currentLabel.textContent, '04');
  assert.deepEqual(slides.slice(2).map(slide => slide.image.getAttribute('src')), [null, 'assets/pet-hero.webp', null]);

  const preload = [...timeouts.values()].find(timer => timer.delay === 6000);
  assert.ok(preload);
  timeouts.delete([...timeouts].find(([, timer]) => timer === preload)[0]);
  preload.callback();
  assert.equal(slides[4].image.getAttribute('src'), 'assets/air-hero.webp');
  assert.equal(slides[2].image.getAttribute('src'), null);

  const rotation = [...intervals.values()][0];
  assert.equal(rotation.delay, 8000);
  rotation.callback();
  assert.equal(currentLabel.textContent, '05');
  assert.match(slides[4].image.getAttribute('srcset'), /assets\/responsive\/air-hero-/);
  assert.ok([...timeouts.values()].some(timer => timer.delay === 6000));
});

test('the first-slide video auto-plays, can be paused, and stops when leaving the slide', () => {
  const {dots, intervals, heroVideo, videoToggle, videoIcon, slides} = runSlideshow();

  assert.equal(heroVideo.paused, false);
  assert.equal(heroVideo.hidden, false);
  assert.equal(slides[0].image.hidden, true);
  assert.equal(intervals.size, 1);
  assert.equal(videoIcon.textContent, 'Ⅱ');

  videoToggle.dispatch('click');
  assert.equal(heroVideo.paused, true);
  assert.equal(videoIcon.textContent, '▶');
  videoToggle.dispatch('click');
  assert.equal(heroVideo.paused, false);
  assert.equal(videoIcon.textContent, 'Ⅱ');

  dots[1].dispatch('click');
  assert.equal(heroVideo.paused, true);
  assert.equal(heroVideo.currentTime, 0);
  assert.equal(heroVideo.hidden, true);
  assert.equal(slides[0].image.hidden, false);
});

test('reduced-motion preference keeps the lifestyle poster static', () => {
  const {heroVideo, slides} = runSlideshow(true);

  assert.equal(heroVideo.paused, true);
  assert.equal(heroVideo.hidden, true);
  assert.equal(slides[0].image.hidden, false);
});
