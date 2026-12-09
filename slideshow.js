'use strict';

(() => {
  const text = (key, values) => window.StoreI18n.format(window.StoreI18n.read(key), values);
  const slides = [...document.querySelectorAll('.hero-slide')];
  const dots = [...document.querySelectorAll('[data-goto]')];
  const heroVideo = document.querySelector('#hero-video');
  const heroImage = slides[0].querySelector('.hero-image');
  const videoToggle = document.querySelector('#hero-video-toggle');
  const videoLabel = videoToggle.querySelector('.hero-video-label');
  const videoIcon = videoToggle.querySelector('.hero-video-icon');
  const videoStatus = document.querySelector('#hero-video-status');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let currentSlide = 0;
  let userPaused = reducedMotion.matches;
  let videoPlaybackError = false;
  let slideTimer;
  let preloadTimer;

  function loadSlideImage(index) {
    const slide = slides[(index + slides.length) % slides.length];
    const image = slide.querySelector('[data-hero-image]');
    if (!image || image.getAttribute('src')) return;
    const source = window.StoreI18n.read('media.' + image.dataset.heroImage);
    window.AtohomeImages.apply(image, source, image.getAttribute('sizes') || '100vw');
    const mobileSource = slide.querySelector('[data-hero-mobile-image]');
    if (mobileSource) {
      const mobileImage = window.StoreI18n.read('media.' + mobileSource.dataset.heroMobileImage);
      window.AtohomeImages.apply(mobileSource, mobileImage, mobileSource.getAttribute('sizes') || '100vw');
      mobileSource.removeAttribute('data-hero-mobile-image');
    }
    image.removeAttribute('data-hero-image');
  }

  function clearSlideTimers() {
    clearInterval(slideTimer);
    clearTimeout(preloadTimer);
    slideTimer = undefined;
    preloadTimer = undefined;
  }

  function showSlide(index) {
    const nextSlide = (index + slides.length) % slides.length;
    if (nextSlide !== currentSlide) resetHeroVideo();
    currentSlide = nextSlide;
    loadSlideImage(currentSlide);
    slides.forEach((slide, i) => {
      slide.classList.toggle('is-active', i === currentSlide);
      slide.setAttribute('aria-hidden', String(i !== currentSlide));
      slide.setAttribute('aria-label', text('ui.slideshow.position', { index: i + 1, total: slides.length }));
      slide.inert = i !== currentSlide;
    });
    dots.forEach((dot, i) => {
      dot.classList.toggle('is-active', i === currentSlide);
      dot.setAttribute('aria-pressed', String(i === currentSlide));
    });
    document.querySelector('#current-slide').textContent = String(currentSlide + 1).padStart(2, '0');
    if (currentSlide === 0) startHeroVideo();
  }

  function scheduleSlide() {
    clearSlideTimers();
    if (userPaused || document.hidden || document.querySelector('dialog[open]') || document.querySelector('.hero').contains(document.activeElement)) return;
    // Preloading is independent of how long the current video takes to finish.
    preloadTimer = setTimeout(() => loadSlideImage(currentSlide + 1), 6000);
    if (currentSlide === 0 && !heroVideo.hidden) {
      // Loading, buffering and a user pause must not consume an image timeout.
      if (!heroVideo.ended) return;
      showSlide(currentSlide + 1);
    }
    slideTimer = setInterval(() => {
      showSlide(currentSlide + 1);
      scheduleSlide();
    }, 8000);
  }

  function updateVideoButton(playing) {
    const key = playing ? 'pauseVideo' : 'playVideo';
    videoToggle.setAttribute('aria-label', text(`copy.hero.controls.${key}AriaLabel`));
    videoLabel.textContent = text(`copy.hero.controls.${key}Action`);
    videoIcon.textContent = playing ? 'Ⅱ' : '▶';
    videoStatus.textContent = videoPlaybackError ? text('copy.hero.controls.videoPlaybackError') : '';
  }

  function resetHeroVideo() {
    if (!heroVideo.paused) heroVideo.pause();
    heroVideo.currentTime = 0;
    heroVideo.hidden = true;
    heroImage.hidden = false;
    videoPlaybackError = false;
    updateVideoButton(false);
  }

  function restoreHeroImage(error) {
    // A pending play() may reject after the user has already left the video.
    if (currentSlide !== 0 || heroVideo.hidden) return;
    heroVideo.hidden = true;
    heroImage.hidden = false;
    videoPlaybackError = Boolean(error);
    updateVideoButton(false);
    if (error) console.error('Lifestyle video playback failed:', error.name);
    scheduleSlide();
  }

  function startHeroVideo() {
    if (reducedMotion.matches || !heroVideo.paused || heroVideo.ended) return;
    heroVideo.hidden = false;
    scheduleSlide();
    try { heroVideo.play()?.catch(restoreHeroImage); }
    catch (error) { restoreHeroImage(error); }
  }

  dots.forEach(dot => {
    const loadImage = () => loadSlideImage(Number(dot.dataset.goto));
    dot.addEventListener('pointerenter', loadImage);
    dot.addEventListener('focus', loadImage);
    dot.addEventListener('click', () => {
      showSlide(Number(dot.dataset.goto));
      scheduleSlide();
    });
  });
  videoToggle.addEventListener('click', async () => {
    if (!heroVideo.paused) {
      heroVideo.pause();
      return;
    }
    heroImage.hidden = true;
    heroVideo.hidden = false;
    videoPlaybackError = false;
    updateVideoButton(false);
    scheduleSlide();
    try { await heroVideo.play(); }
    catch (error) { restoreHeroImage(error); }
  });
  heroVideo.addEventListener('play', () => {
    videoPlaybackError = false;
    updateVideoButton(true);
  });
  heroVideo.addEventListener('playing', () => {if (currentSlide === 0) heroImage.hidden = true;});
  heroVideo.addEventListener('pause', () => updateVideoButton(false));
  heroVideo.addEventListener('ended', () => {
    updateVideoButton(false);
    scheduleSlide();
  });
  heroVideo.addEventListener('error', () => restoreHeroImage(heroVideo.error || new Error('Media error')));
  reducedMotion.addEventListener('change', event => {
    userPaused = event.matches;
    if (event.matches) resetHeroVideo();
    else if (currentSlide === 0) startHeroVideo();
    scheduleSlide();
  });
  document.addEventListener('visibilitychange', scheduleSlide);
  document.querySelector('.hero').addEventListener('focusin', clearSlideTimers);
  document.querySelector('.hero').addEventListener('focusout', () => setTimeout(scheduleSlide, 0));
  new MutationObserver(scheduleSlide).observe(document.body, { attributes: true, subtree: true, attributeFilter: ['open'] });
  updateVideoButton(!heroVideo.paused);

  let touchStartX = 0;
  let touchStartY = 0;
  document.querySelector('.hero').addEventListener('touchstart', event => {
    touchStartX = event.changedTouches[0].clientX;
    touchStartY = event.changedTouches[0].clientY;
  }, { passive: true });
  document.querySelector('.hero').addEventListener('touchend', event => {
    const dx = event.changedTouches[0].clientX - touchStartX;
    const dy = event.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      showSlide(currentSlide + (dx < 0 ? 1 : -1));
      scheduleSlide();
    }
  }, { passive: true });

  showSlide(0);
  scheduleSlide();
  window.addEventListener('site-language-change', () => {showSlide(currentSlide); updateVideoButton(!heroVideo.paused);});
})();
