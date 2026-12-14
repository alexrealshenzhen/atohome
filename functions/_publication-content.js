import model from '../admin/config-model.js';
import content from '../admin/publication-content.js';
import {requireValue} from './_config-store.js';

const configPaths = ['site.config.js', 'locales/en.js', 'locales/es.js'];
const filePath = /^(?:site\.config\.js|locales\/(?:en|es)\.js|image-data\.js|assets\/uploads\/[a-z\d-]+\.(?:webp|mp4|webm)|assets\/responsive\/uploads\/[a-z\d-]+-\d+w\.webp)$/;
export const exactKeys = (body, keys) => requireValue(body && typeof body === 'object' && !Array.isArray(body) && Object.keys(body).every(key => keys.includes(key)));
export async function digest(bytes) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash, x => x.toString(16).padStart(2, '0')).join('');
}
export function manifest(value) {
  requireValue(Array.isArray(value) && value.length >= 3 && value.length <= 128, 'invalid_manifest');
  let total = 0;
  const seen = new Set();
  for (const item of value) {
    exactKeys(item, ['path', 'size', 'sha256']);
    requireValue(typeof item.path === 'string' && item.path.length <= 200 && filePath.test(item.path) && !seen.has(item.path), 'invalid_file_path');
    const limit = item.path.endsWith('.js') ? 2 * 1024 * 1024 : content.maxAssetBytes;
    requireValue(Number.isSafeInteger(item.size) && item.size > 0 && item.size <= limit, 'invalid_file_size');
    requireValue(typeof item.sha256 === 'string' && /^[a-f\d]{64}$/.test(item.sha256), 'invalid_file_hash');
    total += item.size;
    seen.add(item.path);
  }
  requireValue(total <= 200 * 1024 * 1024 && configPaths.every(path => seen.has(path)), 'invalid_manifest');
  return JSON.stringify(value);
}

export async function loadTemplate(env) {
  const response = await env.ASSETS.fetch(new URL('/admin/publication-template.json', env.ADMIN_ORIGIN).href);
  requireValue(response.ok, 'template_unavailable', 503);
  return response.json();
}

function imageMetadata(snapshot, template, entries) {
  const additions = snapshot.images || {};
  const allowed = new Set(Object.values(snapshot.config.media));
  const known = new Set(Object.values(template.config.media));
  for (const path of [...allowed]) {
    if (!path.startsWith('assets/uploads/')) continue;
    requireValue(known.has(path) || entries.has(path), 'missing_upload');
    if (/\.(mp4|webm)$/.test(path)) allowed.add(path.replace(/\.[^.]+$/, '-poster.webp'));
  }
  const required = new Set();
  const dimension = n => Number.isInteger(n) && n > 0 && n <= 2560;
  for (const [path, item] of Object.entries(additions)) {
    requireValue(allowed.has(path) && path.endsWith('.webp') && entries.has(path) && !Object.hasOwn(template.images, path), 'invalid_image_index');
    exactKeys(item, ['width','height','sha256','variants']);
    requireValue(dimension(item.width) && dimension(item.height) && item.sha256 === entries.get(path).sha256, 'invalid_image_index');
    requireValue(Array.isArray(item.variants) && item.variants.length <= 5 && item.variants.at(-1)?.src === path, 'invalid_image_index');
    let previous = 0;
    for (const variant of item.variants) {
      exactKeys(variant, ['src','width']);
      const {src, width} = variant;
      const expected = width === item.width ? path : path.replace('assets/', 'assets/responsive/').replace('.webp', `-${width}w.webp`);
      requireValue(dimension(width) && previous < width && width <= item.width && expected === src && entries.has(src), 'invalid_image_index');
      previous = width;
      required.add(src);
    }
  }
  for (const path of entries.keys()) {
    if (path.endsWith('.js')) continue;
    requireValue(path.endsWith('.webp') ? required.has(path) : allowed.has(path), 'unreferenced_upload');
  }
  requireValue(entries.has('image-data.js') === Boolean(required.size), 'invalid_image_index');
  return required.size ? {...template.images, ...additions} : null;
}

// Pin every executable byte to a server-rendered file before reserving the slot.
export async function validateContent(snapshot, files, template) {
  exactKeys(snapshot, ['config', 'locales', 'images']);
  requireValue(!model.create(template).validate(snapshot).length, 'invalid_content');
  const entries = new Map(files.map(item => [item.path, item]));
  const images = imageMetadata(snapshot, template, entries);
  const rendered = content.files(snapshot);
  if (images) rendered.push(['image-data.js', content.imageIndex(images)]);
  for (const [path, text] of rendered) {
    const bytes = new TextEncoder().encode(text);
    const item = entries.get(path);
    requireValue(bytes.length === item.size && await digest(bytes) === item.sha256, 'content_hash_mismatch');
  }
}

export function validateMedia(path, bytes) {
  if (path.endsWith('.js')) return;
  const matches = (offset, text) => [...text].every((char, i) => bytes[offset + i] === char.charCodeAt(0));
  const valid = path.endsWith('.webp') ? matches(0,'RIFF') && matches(8,'WEBP') && matches(12,'VP8') :
    path.endsWith('.mp4') ? matches(4,'ftyp') : matches(0,'\x1a\x45\xdf\xa3');
  requireValue(valid, 'invalid_media_type');
}
