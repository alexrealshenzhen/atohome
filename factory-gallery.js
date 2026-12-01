'use strict';

(() => {
  const i18n = window.StoreI18n;
  const images = window.AtohomeImages;
  const area = document.querySelector('#factory-gallery');
  const gallery = i18n.read('factoryGallery');
  const byId = id => document.getElementById('factory-' + id);
  const copy = (key, values) => i18n.format(i18n.read('copy.factoryGallery.' + key), values);
  const asset = key => i18n.read('media.' + key);
  const number = value => String(value).padStart(2, '0');
  const counter = (index, total) => number(index + 1) + ' / ' + number(total);
  const wrap = (index, total) => (index + total) % total;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const narrowScreen = matchMedia('(max-width: 960px)');

  function fail(message) {
    const notice = document.createElement('p');
    notice.setAttribute('role', 'alert');
    notice.textContent = 'Factory gallery configuration error: ' + message;
    area.replaceChildren(notice);
    throw new Error(notice.textContent);
  }

  if (!Array.isArray(gallery.photos) || gallery.photos.length !== 9) fail('9 photos are required.');
  if (!Array.isArray(gallery.videos) || gallery.videos.length < 3 || gallery.videos.length > 5) fail('3–5 videos are required.');
  for (const [kind, fields] of [['photos', ['image']], ['videos', ['video', 'poster']]]) {
    if (i18n.read('copy.factoryGallery.' + kind).length !== gallery[kind].length) fail(kind + ' captions must match their media.');
    gallery[kind].forEach(item => fields.forEach(field => {
      if (!item || typeof item[field] !== 'string') fail('Invalid ' + kind + ' media key.');
      asset(item[field]);
    }));
  }

  const photo = byId('photo-main');
  const rail = byId('photo-rail');
  const stage = byId('photo-stage');
  const dialog = byId('photo-dialog');
  const dialogImage = byId('dialog-image');
  const track = byId('video-track');
  const viewport = byId('video-viewport');
  const feedback = byId('video-feedback');
  let photoIndex = 0;
  let videoIndex = 0;
  let touchStart;
  let playbackFailed = false;

  function animate(element, direction) {
    if (reducedMotion.matches) return;
    element.getAnimations().forEach(animation => animation.cancel());
    element.animate([
      {opacity: 0.55, transform: 'translateX(' + direction * 16 + 'px)'},
      {opacity: 1, transform: 'translateX(0)'},
    ], {duration: 300, easing: 'ease-out'});
  }

  const thumbnails = gallery.photos.map((item, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'factory-photo-thumb';
    const image = document.createElement('img');
    image.alt = '';
    image.loading = 'lazy';
    images.apply(image, asset(item.image), '(max-width: 700px) 82px, (max-width: 960px) 108px, 132px');
    button.append(image, document.createElement('span'));
    button.addEventListener('click', () => selectPhoto(index));
    rail.append(button);
    return button;
  });

  function renderPhoto() {
    const title = copy('photos.' + photoIndex + '.title');
    const alt = copy('photos.' + photoIndex + '.alt');
    const src = asset(gallery.photos[photoIndex].image);
    images.apply(photo, src);
    photo.alt = alt;
    byId('photo-title').textContent = title;
    byId('photo-index').textContent = counter(photoIndex, gallery.photos.length);
    byId('photo-caption').textContent = copy('photoCount', {current: number(photoIndex + 1), total: number(gallery.photos.length)});
    thumbnails.forEach((button, index) => {
      const name = copy('photos.' + index + '.title');
      button.classList.toggle('is-active', index === photoIndex);
      button.setAttribute('aria-pressed', String(index === photoIndex));
      button.setAttribute('aria-label', copy('showPhoto', {index: index + 1, title: name}));
      button.querySelector('span').textContent = number(index + 1) + ' · ' + name;
    });
    const selected = thumbnails[photoIndex];
    const top = selected.offsetTop;
    if (top < rail.scrollTop) rail.scrollTop = top;
    else if (top + selected.offsetHeight > rail.scrollTop + rail.clientHeight) rail.scrollTop = top + selected.offsetHeight - rail.clientHeight;
    if (dialog.open) {
      images.apply(dialogImage, src);
      dialogImage.alt = alt;
      byId('dialog-title').textContent = title;
      byId('dialog-count').textContent = counter(photoIndex, gallery.photos.length);
    }
  }

  function selectPhoto(index, direction = 1) {
    photoIndex = wrap(index, gallery.photos.length);
    renderPhoto();
    animate(dialog.open ? dialogImage : photo, direction);
  }

  const videoCards = gallery.videos.map((item, index) => {
    const card = document.createElement('article');
    card.className = 'factory-video-card';
    const frame = document.createElement('div');
    frame.className = 'factory-video-frame';
    const video = document.createElement('video');
    video.controls = true;
    video.preload = 'none';
    video.playsInline = true;
    video.poster = asset(item.poster);
    video.src = asset(item.video);
    const play = document.createElement('button');
    play.type = 'button';
    play.className = 'factory-video-play';
    play.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4v16l12-8z" fill="currentColor"/></svg>';
    const title = document.createElement('div');
    title.className = 'factory-video-title';
    title.append(document.createElement('strong'), document.createElement('span'));

    function reportFailure(error) {
      playbackFailed = true;
      feedback.textContent = copy('videoError');
      play.hidden = false;
      if (error) console.error('Factory video playback failed:', error.name);
    }

    play.addEventListener('click', () => {
      playbackFailed = false;
      feedback.textContent = '';
      video.play().catch(reportFailure);
    });
    video.addEventListener('play', () => {
      videoCards.forEach(other => {if (other.video !== video) other.video.pause();});
      play.hidden = true;
    });
    video.addEventListener('pause', () => {play.hidden = false;});
    video.addEventListener('ended', () => {play.hidden = false;});
    video.addEventListener('error', () => reportFailure(video.error));
    frame.append(video, play);
    card.append(frame, title);
    track.append(card);
    return {card, video, play, title, index};
  });

  function renderVideoCopy() {
    videoCards.forEach(({video, play, title, index}) => {
      const name = copy('videos.' + index + '.title');
      video.setAttribute('aria-label', copy('videos.' + index + '.alt'));
      play.setAttribute('aria-label', copy('playVideo', {title: name}));
      title.querySelector('strong').textContent = name;
      title.querySelector('span').textContent = counter(index, gallery.videos.length);
    });
    byId('video-caption').textContent = copy('videoCount', {current: number(videoIndex + 1), total: number(gallery.videos.length)});
    if (playbackFailed) feedback.textContent = copy('videoError');
  }

  function arrangeVideos() {
    const visibleCount = narrowScreen.matches ? 1 : 3;
    videoCards.forEach(({card, video, index}) => {
      const order = wrap(index - videoIndex, videoCards.length);
      card.style.order = String(order);
      card.inert = order >= visibleCount;
      card.setAttribute('aria-hidden', String(order >= visibleCount));
      card.classList.toggle('is-active', order === 0);
      if (order >= visibleCount) video.pause();
    });
    viewport.scrollLeft = 0;
    renderVideoCopy();
  }

  function moveVideo(direction) {
    videoCards.forEach(({video}) => video.pause());
    videoIndex = wrap(videoIndex + direction, videoCards.length);
    arrangeVideos();
    animate(track, direction);
  }

  byId('photo-prev').addEventListener('click', () => selectPhoto(photoIndex - 1, -1));
  byId('photo-next').addEventListener('click', () => selectPhoto(photoIndex + 1));
  byId('video-prev').addEventListener('click', () => moveVideo(-1));
  byId('video-next').addEventListener('click', () => moveVideo(1));
  byId('photo-open').addEventListener('click', () => {dialog.showModal(); renderPhoto();});
  byId('dialog-prev').addEventListener('click', () => selectPhoto(photoIndex - 1, -1));
  byId('dialog-next').addEventListener('click', () => selectPhoto(photoIndex + 1));
  byId('dialog-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {if (event.target === dialog) dialog.close();});

  function onPhotoKey(event) {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const fromThumbnail = event.target.closest('.factory-photo-thumb');
    const direction = event.key === 'ArrowRight' ? 1 : -1;
    selectPhoto(photoIndex + direction, direction);
    if (fromThumbnail) thumbnails[photoIndex].focus();
  }
  stage.addEventListener('keydown', onPhotoKey);
  dialog.addEventListener('keydown', onPhotoKey);
  stage.addEventListener('touchstart', event => {
    const touch = event.changedTouches[0];
    touchStart = {x: touch.clientX, y: touch.clientY};
  }, {passive: true});
  stage.addEventListener('touchend', event => {
    if (!touchStart) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - touchStart.x;
    const dy = touch.clientY - touchStart.y;
    touchStart = undefined;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) selectPhoto(photoIndex + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
  }, {passive: true});
  narrowScreen.addEventListener('change', arrangeVideos);
  new IntersectionObserver(entries => {
    if (!entries[0].isIntersecting) videoCards.forEach(({video}) => video.pause());
  }).observe(viewport);
  window.addEventListener('site-language-change', () => {renderPhoto(); renderVideoCopy();});
  renderPhoto();
  arrangeVideos();
})();
