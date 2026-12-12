'use strict';

((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MediaUploads = api;
})(typeof window === 'object' ? window : globalThis, () => {
  const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
  const videoTypes = new Set(['video/mp4', 'video/webm']);

  function validateFile(file, kind) {
    const video = videoTypes.has(file.type);
    if (!imageTypes.has(file.type) && !video) throw new Error('请选择 JPG、PNG、WebP 图片或 MP4、WebM 视频。');
    if (kind && (kind === 'video') !== video) throw new Error(kind === 'video' ? '请选择视频文件。' : '请选择图片文件。');
    const limit = (video ? 40 : 20) * 1024 * 1024;
    if (!file.size || file.size > limit) throw new Error(video ? '视频不能为空，且不能超过 40 MB。' : '图片不能为空，且不能超过 20 MB。');
    return video ? 'video' : 'image';
  }

  async function imageFiles(source, width, height, id) {
    const scale = Math.min(1, 2560 / Math.max(width, height));
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));
    const path = 'assets/uploads/' + id + '.webp';
    const files = [], variants = [];
    for (const target of [...[320, 640, 960, 1280].filter(size => size < width), width]) {
      const canvas = document.createElement('canvas');
      canvas.width = target;
      canvas.height = Math.max(1, Math.round(height * target / width));
      canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', .86));
      if (!blob || blob.type !== 'image/webp') throw new Error('浏览器无法处理此图片，请使用最新版 Chrome、Edge 或 Safari。');
      const destination = target === width ? path : 'assets/responsive/uploads/' + id + '-' + target + 'w.webp';
      files.push({path: destination, blob});
      variants.push({src: destination, width: target});
      canvas.width = canvas.height = 0;
    }
    const digest = await crypto.subtle.digest('SHA-256', await files.at(-1).blob.arrayBuffer());
    const sha256 = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
    return {path, width, height, files, metadata: {[path]: {width, height, variants, sha256}}};
  }

  async function prepare(file, kind) {
    const type = validateFile(file, kind), id = crypto.randomUUID();
    if (type === 'image') {
      const bitmap = await createImageBitmap(file, {imageOrientation: 'from-image'});
      try {
        if (bitmap.width * bitmap.height > 40000000) throw new Error('图片分辨率过高，请选择不超过 4000 万像素的图片。');
        return {...await imageFiles(bitmap, bitmap.width, bitmap.height, id), name: file.name, kind: type};
      } finally { bitmap.close(); }
    }
    const video = document.createElement('video'), url = URL.createObjectURL(file);
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('视频读取超时，请换用 MP4（H.264）或 WebM 文件。')), 20000);
        video.onloadeddata = () => {clearTimeout(timer); resolve();};
        video.onerror = () => {clearTimeout(timer); reject(new Error('无法读取视频，请换用 MP4（H.264）或 WebM 文件。'));};
        video.preload = 'auto';
        video.muted = true;
        video.src = url;
      });
      if (!video.videoWidth || !video.videoHeight) throw new Error('视频没有可用画面。');
      const poster = await imageFiles(video, video.videoWidth, video.videoHeight, id + '-poster');
      const path = 'assets/uploads/' + id + (file.type === 'video/mp4' ? '.mp4' : '.webm');
      return {path, poster: poster.path, width: video.videoWidth, height: video.videoHeight, name: file.name, kind: type,
        files: [{path, blob: file}, ...poster.files], metadata: poster.metadata};
    } finally {
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
    }
  }

  function openDatabase() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('atohome-media-v1', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('files', {keyPath: 'path'});
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(new Error('无法打开素材存储，请允许此网站使用浏览器存储。'));
    });
  }

  function create() {
    let db, records = [];
    const urls = new Map();
    async function init() {
      db = await openDatabase();
      records = await new Promise((resolve, reject) => {
        const request = db.transaction('files').objectStore('files').getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(new Error('无法恢复本机素材，请勿发布缺失的文件。'));
      });
    }
    async function upload(file, kind) {
      if (!db) throw new Error('素材存储不可用，请刷新后重试。');
      const record = await prepare(file, kind);
      await new Promise((resolve, reject) => {
        const transaction = db.transaction('files', 'readwrite');
        transaction.objectStore('files').put(record);
        transaction.oncomplete = resolve;
        transaction.onabort = transaction.onerror = () => reject(new Error('素材保存失败，浏览器空间可能不足。原素材未替换。'));
      });
      records.push(record);
      return record;
    }
    function record(path) {return records.find(item => item.path === path || item.poster === path);}
    function preview(path) {
      const file = record(path)?.files.find(item => item.path === path);
      if (!file) return null;
      if (!urls.has(path)) urls.set(path, URL.createObjectURL(file.blob));
      return urls.get(path);
    }
    async function backup(media) {
      const paths = new Set(Object.values(media)), result = [];
      for (const record of records.filter(item => paths.has(item.path) || paths.has(item.poster))) {
        const source = record.files.find(file => file.path === record.path).blob;
        const bytes = new Uint8Array(await source.arrayBuffer());
        let binary = '';
        for (let offset = 0; offset < bytes.length; offset += 32768) binary += String.fromCharCode(...bytes.subarray(offset, offset + 32768));
        result.push({path: record.path, poster: record.poster, name: record.name, type: source.type, content: btoa(binary)});
      }
      return result;
    }
    async function restore(items) {
      if (!Array.isArray(items) || items.length > 500) throw new Error('素材备份格式无效。');
      const mapping = new Map();
      for (const item of items) {
        if (!item || typeof item.content !== 'string' || item.content.length > 56 * 1024 * 1024 || !/^assets\/uploads\/[\w-]+\.(webp|mp4|webm)$/.test(item.path)) throw new Error('素材备份内容无效或过大。');
        const binary = atob(item.content), bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
        const record = await upload(new File([bytes], typeof item.name === 'string' ? item.name : '上传素材', {type: item.type}));
        mapping.set(item.path, record.path);
        if (item.poster && record.poster) mapping.set(item.poster, record.poster);
      }
      return mapping;
    }
    return {init, upload, record, preview, backup, restore, records: () => records};
  }

  function referencedRecords(media, records) {
    const paths = new Set(Object.values(media));
    return records.filter(record => paths.has(record.path) || paths.has(record.poster));
  }

  async function publication(media, records, originalMetadata, knownPaths = []) {
    const paths = new Set(Object.values(media)), known = new Set(knownPaths);
    for (const path of paths) {
      if (path.startsWith('assets/uploads/') && !known.has(path) && !records.some(record => record.files.some(file => file.path === path))) {
        throw new Error('有上传素材在此浏览器中缺失，请重新选择文件后再发布。');
      }
    }
    const active = referencedRecords(media, records);
    const entries = new Map(), metadata = {...originalMetadata};
    for (const record of active) {
      Object.assign(metadata, record.metadata);
      for (const file of record.files) entries.set(file.path, new Uint8Array(await file.blob.arrayBuffer()));
    }
    if (active.length) entries.set('image-data.js', "'use strict';\n((root, data) => {\n  if (typeof module === 'object' && module.exports) module.exports = data;\n  else root.ATOHOME_IMAGE_DATA = data;\n})(typeof window === 'undefined' ? globalThis : window, " + JSON.stringify(metadata, null, 2) + ');\n');
    return [...entries];
  }

  return {create, validateFile, referencedRecords, publication};
});
