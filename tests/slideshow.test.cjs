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
  assert.doesNotMatch(video, /(?:^|\s)loop(?:\s|=|>)/);
  assert.match(video, /\baria-hidden="true"/);
  assert.doesNotMatch(video, /(?:^|\s)controls(?:\s|=|>)/);
  assert.match(html, /id="hero-video-toggle"/);
  assert.match(html, /id="hero-video-status"/);
  assert.doesNotMatch(html, /slide-pause/);
  assert.match(read('locales/en.js'), /"playVideoAction":\s*"SEE IT IN ACTION"/);
  assert.match(read('locales/en.js'), /"pauseVideoAction":\s*"PAUSE"/);
  assert.match(html, /data-goto="4"/);
  assert.match(read('styles.css'), /flex-direction:column/);
});

function runSlideshow(prefersReducedMotion = false, playback = {}) {
  const configWindow = {};
  vm.runInNewContext(read('site.config.js'), {window: configWindow});
  const assets = require('../image-assets.js');
  const listeners = new Map();
  const intervals = new Map();
  const timeouts = new Map();
  const errors = [];
  let nextTimerId = 0;
  let now = 0;
  let notifyMutation;
  let completePlayback;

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
    ended: false,
    position: 0,
    get currentTime() { return this.position; },
    set currentTime(value) { this.position = value; this.ended = false; },
    addEventListener(type, listener) { videoListeners.set(type, listener); },
    dispatch(type) { videoListeners.get(type)?.(); },
    async play() {
      if (playback.error) throw playback.error;
      this.ended = false;
      this.paused = false;
      this.dispatch('play');
      if (playback.deferred) await new Promise(resolve => { completePlayback = resolve; });
      this.dispatch('playing');
    },
    pause() { if (!this.paused) { this.paused = true; this.dispatch('pause'); } },
    finish() { this.paused = true; this.ended = true; this.dispatch('pause'); this.dispatch('ended'); },
  };
  const hero = element('SECTION');
  hero.contains = node => node === videoToggle || dots.includes(node);
  const currentLabel = element('SPAN');
  const documentListeners = new Map();
  const document = {
    hidden: false,
    dialogOpen: false,
    activeElement: null,
    addEventListener(type, listener) { documentListeners.set(type, listener); },
    dispatch(type) { documentListeners.get(type)?.(); },
    querySelectorAll(selector) { return selector === '.hero-slide' ? slides : dots; },
    querySelector(selector) {
      if (selector === '.hero') return hero;
      if (selector === '#hero-video') return heroVideo;
      if (selector === '#hero-video-toggle') return videoToggle;
      if (selector === '#hero-video-status') return videoStatus;
      if (selector === '#current-slide') return currentLabel;
      if (selector === 'dialog[open]') return this.dialogOpen ? {} : null;
      return null;
    },
  };
  const motionListeners = new Map();
  const reducedMotion = {
    matches: prefersReducedMotion,
    addEventListener(type, listener) { motionListeners.set(type, listener); },
    change(matches) { this.matches = matches; motionListeners.get('change')?.({matches}); },
  };
  const window = {
    StoreI18n: {
      format(value) { return value; },
      read(key) { return key.startsWith('media.') ? configWindow.SITE_CONFIG.media[key.slice(6)] : key; },
    },
    AtohomeImages: assets,
    matchMedia: () => reducedMotion,
    addEventListener(type, listener) { listeners.set(type, listener); },
    dispatch(type) { listeners.get(type)?.(); },
  };
  const context = vm.createContext({
    window,
    document,
    console: {error(...args) { errors.push(args); }},
    MutationObserver: class {constructor(callback) {notifyMutation = callback;} observe() {}},
    setInterval(callback, delay) {const id = ++nextTimerId; intervals.set(id, {callback, delay, due: now + delay}); return id;},
    clearInterval(id) {intervals.delete(id);},
    setTimeout(callback, delay) {const id = ++nextTimerId; timeouts.set(id, {callback, delay, due: now + delay}); return id;},
    clearTimeout(id) {timeouts.delete(id);},
  });
  vm.runInContext(read('slideshow.js'), context);
  function advanceTime(milliseconds) {
    const target = now + milliseconds;
    while (true) {
      const next = [...intervals, ...timeouts].filter(([, timer]) => timer.due <= target).sort((a, b) => a[1].due - b[1].due)[0];
      if (!next) break;
      const [id, timer] = next;
      now = timer.due;
      if (intervals.has(id)) timer.due += timer.delay;
      else timeouts.delete(id);
      timer.callback();
    }
    now = target;
  }
  return {slides, dots, currentLabel, intervals, timeouts, heroVideo, videoToggle, videoLabel, videoIcon,
    videoStatus, document, hero, window, reducedMotion, errors, advanceTime,
    notifyMutation: () => notifyMutation(), completePlayback: () => completePlayback()};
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
  assert.equal(intervals.size, 0);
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

test('video playback, buffering and user pause never advance the carousel on the image timer', async () => {
  const state = runSlideshow();
  const {heroVideo, advanceTime, currentLabel, document, videoToggle} = state;
  advanceTime(16000);
  assert.equal(currentLabel.textContent, '01');
  heroVideo.dispatch('waiting');
  document.dispatch('visibilitychange');
  state.notifyMutation();
  advanceTime(24000);
  assert.equal(currentLabel.textContent, '01');
  heroVideo.currentTime = 12;
  await videoToggle.dispatch('click');
  advanceTime(16000);
  assert.equal(heroVideo.paused, true);
  assert.equal(heroVideo.currentTime, 12);
  assert.equal(currentLabel.textContent, '01');
  await videoToggle.dispatch('click');
  heroVideo.finish();
  assert.equal(currentLabel.textContent, '02');
  advanceTime(7999);
  assert.equal(currentLabel.textContent, '02');
  advanceTime(1);
  assert.equal(currentLabel.textContent, '03');
});

test('a pending video play request holds the first slide while the poster remains visible', async () => {
  const state = runSlideshow(false, {deferred: true});
  state.advanceTime(16000);
  assert.equal(state.currentLabel.textContent, '01');
  assert.equal(state.slides[0].image.hidden, false);
  state.completePlayback();
  await Promise.resolve();
  assert.equal(state.slides[0].image.hidden, true);
  state.heroVideo.finish();
  assert.equal(state.currentLabel.textContent, '02');
});

test('video completion waits for visibility, dialogs and carousel focus to permit advancement', () => {
  for (const blocker of ['visibility', 'dialog', 'focus']) {
    const state = runSlideshow();
    const {document, hero, heroVideo, videoToggle, advanceTime, currentLabel} = state;
    if (blocker === 'visibility') { document.hidden = true; document.dispatch('visibilitychange'); }
    if (blocker === 'dialog') { document.dialogOpen = true; state.notifyMutation(); }
    if (blocker === 'focus') { document.activeElement = videoToggle; hero.dispatch('focusin'); }
    heroVideo.finish();
    advanceTime(16000);
    state.window.dispatch('site-language-change');
    assert.equal(currentLabel.textContent, '01', blocker);
    assert.equal(heroVideo.ended, true, blocker);
    if (blocker === 'visibility') { document.hidden = false; document.dispatch('visibilitychange'); }
    if (blocker === 'dialog') { document.dialogOpen = false; state.notifyMutation(); }
    if (blocker === 'focus') { document.activeElement = null; hero.dispatch('focusout'); advanceTime(0); }
    assert.equal(currentLabel.textContent, '02', blocker);
    advanceTime(8000);
    assert.equal(currentLabel.textContent, '03', blocker);
  }
});

test('manual navigation resets the video and returning to the first slide plays it from the start', () => {
  const {dots, heroVideo, currentLabel, advanceTime, hero} = runSlideshow();
  heroVideo.currentTime = 18;
  dots[2].dispatch('click');
  assert.equal(currentLabel.textContent, '03');
  assert.equal(heroVideo.paused, true);
  assert.equal(heroVideo.currentTime, 0);
  heroVideo.dispatch('ended');
  assert.equal(currentLabel.textContent, '03');
  dots[0].dispatch('click');
  assert.equal(heroVideo.paused, false);
  assert.equal(heroVideo.currentTime, 0);
  advanceTime(16000);
  assert.equal(currentLabel.textContent, '01');
  hero.dispatch('touchstart', {changedTouches: [{clientX: 200, clientY: 10}]});
  hero.dispatch('touchend', {changedTouches: [{clientX: 40, clientY: 10}]});
  assert.equal(currentLabel.textContent, '02');
  assert.equal(heroVideo.paused, true);
});

test('playback errors show an explicit status and rotate the poster after eight seconds', async () => {
  const state = runSlideshow(false, {error: new Error('Autoplay rejected')});
  await Promise.resolve();
  assert.equal(state.heroVideo.hidden, true);
  assert.equal(state.slides[0].image.hidden, false);
  assert.equal(state.videoStatus.textContent, 'copy.hero.controls.videoPlaybackError');
  assert.equal(state.errors.length, 1);
  state.advanceTime(7999);
  assert.equal(state.currentLabel.textContent, '01');
  state.advanceTime(1);
  assert.equal(state.currentLabel.textContent, '02');
});

test('retrying a failed video clears the poster timer and waits for the video to end', async () => {
  const {heroVideo, advanceTime, currentLabel, videoToggle, videoStatus} = runSlideshow();
  heroVideo.pause();
  heroVideo.error = new Error('Media decoding failed');
  heroVideo.dispatch('error');
  advanceTime(7000);
  await videoToggle.dispatch('click');
  advanceTime(16000);
  assert.equal(currentLabel.textContent, '01');
  assert.equal(videoStatus.textContent, '');
  heroVideo.finish();
  assert.equal(currentLabel.textContent, '02');
});

test('a play rejection arriving after manual navigation does not reset the next slide timer', async () => {
  const state = runSlideshow(false, {error: new Error('Late play rejection')});
  state.dots[1].dispatch('click');
  state.advanceTime(7000);
  await Promise.resolve();
  state.advanceTime(1000);
  assert.equal(state.currentLabel.textContent, '03');
});

test('reduced motion can be enabled during playback and disabling it resumes video scheduling', () => {
  const state = runSlideshow();
  state.reducedMotion.change(true);
  assert.equal(state.heroVideo.hidden, true);
  assert.equal(state.heroVideo.paused, true);
  state.advanceTime(16000);
  assert.equal(state.currentLabel.textContent, '01');
  state.reducedMotion.change(false);
  assert.equal(state.heroVideo.hidden, false);
  state.advanceTime(16000);
  assert.equal(state.currentLabel.textContent, '01');
  state.heroVideo.finish();
  assert.equal(state.currentLabel.textContent, '02');
});
