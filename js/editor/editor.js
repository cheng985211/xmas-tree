/**
 * 可视化配置器 —— 纯前端，无后端、无密钥。
 *
 * 它做四件事：
 *   1. 把 config.json 的每个字段变成表单，左边改、右边 iframe 实时变；
 *   2. 照片进浏览器就先压成 WebP，再以 blob URL 注入预览（不上传、不落盘）；
 *   3. 草稿存 IndexedDB，关掉页面再回来还在；
 *   4. 一键导出「客户配置包」ZIP：整站源码 + 这份配置 + 图片音乐，解压即部署。
 *
 * 预览协议（和 js/main.js 约定）：
 *   parent → iframe  { type: 'xmas:config', config, assets: {path: Blob}, base }
 *   iframe → parent  { type: 'xmas:applied', theme } / { type: 'xmas:error', message }
 */
import { DEFAULT_CONFIG, normalizeConfig } from '../config.js';
import { THEMES } from '../themes.js';
import { downloadZip } from './zip.js';
import { buildStandaloneHtml, downloadHtml } from './bundle.js';

/* ------------------------------------------------------------------ */
/* 基础工具                                                            */
/* ------------------------------------------------------------------ */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

function clone(o) {
  return JSON.parse(JSON.stringify(o));
}

function getPath(obj, path) {
  return path.split('.').reduce((acc, key) => (acc == null ? acc : acc[key]), obj);
}

function setPath(obj, path, value) {
  const parts = path.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const key = parts[i];
    if (cur[key] == null || typeof cur[key] !== 'object') {
      cur[key] = /^\d+$/.test(parts[i + 1]) ? [] : {};
    }
    cur = cur[key];
  }
  cur[parts[parts.length - 1]] = value;
}

const pad = (n) => String(n).padStart(2, '0');

function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function heartbeat(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

let toastTimer = 0;
function toast(msg, bad = false) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.toggle('bad', bad);
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), 2600);
}

function setStatus(kind, text) {
  const el = $('#status');
  el.className = `ed-status ${kind}`;
  $('span', el).textContent = text;
}

/* ---------------- IndexedDB：草稿 ---------------- */

const DB_NAME = 'xmas-editor';
const STORE = 'kv';

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(key, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

async function idbGet(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbDel(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

/* ------------------------------------------------------------------ */
/* 状态                                                                */
/* ------------------------------------------------------------------ */

const state = {
  config: clone(DEFAULT_CONFIG),   // 保持「原始配置」形态，不做 normalize，导出的 JSON 才干净
  assets: new Map(),               // config 里的相对路径 → 压缩后的 Blob
  frameLoaded: false,
  draftTimer: 0,
};

state.config.countdown.target = '';   // 空 = 让主站自动算今年 12/25

const SITE_JS = [
  'themes.js', 'config.js', 'config-loader.js', 'scene.js', 'tree.js',
  'photos.js', 'fx.js', 'countdown.js', 'audio.js', 'ui.js', 'main.js',
];

const SITE_VENDOR = [
  'vendor/three/LICENSE',
  'vendor/three/core/three.module.js',
  'vendor/three/addons/postprocessing/EffectComposer.js',
  'vendor/three/addons/postprocessing/MaskPass.js',
  'vendor/three/addons/postprocessing/OutputPass.js',
  'vendor/three/addons/postprocessing/Pass.js',
  'vendor/three/addons/postprocessing/RenderPass.js',
  'vendor/three/addons/postprocessing/ShaderPass.js',
  'vendor/three/addons/postprocessing/UnrealBloomPass.js',
  'vendor/three/addons/shaders/CopyShader.js',
  'vendor/three/addons/shaders/LuminosityHighPassShader.js',
  'vendor/three/addons/shaders/OutputShader.js',
  'vendor/three/addons/environments/RoomEnvironment.js',
  'vendor/fonts/cinzel.woff2',
];

/* ------------------------------------------------------------------ */
/* 表单 ↔ config                                                       */
/* ------------------------------------------------------------------ */

function syncForm() {
  $$('[data-path]').forEach((el) => {
    const path = el.dataset.path;
    const raw = getPath(state.config, path);

    if (el.dataset.type === 'bool') {
      el.checked = raw !== false && raw !== 'false' && Boolean(raw);
      return;
    }
    if (el.dataset.type === 'datetime') {
      el.value = toLocalInput(raw);
      return;
    }
    if (el.dataset.type === 'color') {
      if (path.startsWith('custom.')) {
        const key = path.split('.')[1];
        el.value = /^#[0-9a-f]{6}$/i.test(raw || '') ? raw : themeColorFor(key);
        el.closest('.color-item')?.classList.toggle('follow', !raw);
        return;
      }
      el.value = /^#[0-9a-f]{6}$/i.test(raw || '') ? raw : '#ffd27a';
      return;
    }
    el.value = raw == null ? '' : raw;
  });

  $('#snow-val').textContent = Number(getPath(state.config, 'effects.snow.intensity') ?? 0.6).toFixed(2);
  $('#density-val').textContent = String(getPath(state.config, 'effects.particles.density') ?? 46);
  renderThemes();
  renderBg();
}

function readField(el) {
  const type = el.dataset.type;
  if (type === 'bool') return el.checked;
  if (type === 'num') return Number(el.value);
  if (type === 'datetime') return el.value ? new Date(el.value).toISOString() : '';
  if (type === 'color') return el.value;
  return el.value;
}

function bindFields() {
  const onChange = (e) => {
    const el = e.target.closest('[data-path]');
    if (!el) return;
    setPath(state.config, el.dataset.path, readField(el));

    if (el.id === 'snow-range') $('#snow-val').textContent = Number(el.value).toFixed(2);
    if (el.id === 'density-range') $('#density-val').textContent = String(el.value);
    if (el.id === 'bg-blur-range') $('#bg-blur-out').textContent = Number(el.value).toFixed(2);
    if (el.id === 'bg-dim-range') $('#bg-dim-out').textContent = Number(el.value).toFixed(2);
    if (el.dataset.type === 'color') el.closest('.color-item')?.classList.remove('follow');

    schedulePreview();
    queueDraftSave();
  };

  $$('[data-path]').forEach((el) => {
    el.addEventListener('input', onChange);
    el.addEventListener('change', onChange);
  });
}

function renderThemes() {
  const box = $('#themes');
  if (box.childElementCount === THEMES.length) {
    $$('.theme-card', box).forEach((card) => {
      card.classList.toggle('on', card.dataset.theme === state.config.theme);
    });
    return;
  }

  box.innerHTML = '';
  THEMES.forEach((t) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'theme-card';
    btn.dataset.theme = t.id;
    btn.innerHTML = `
      <span class="theme-dot" style="--a:${t.css.accent};--b:${t.css.bg2}"></span>
      <span style="min-width:0">
        <span class="theme-name" style="display:block">${t.name}</span>
        <span class="theme-sub" style="display:block">${t.sub || ''}</span>
      </span>`;
    btn.addEventListener('click', () => {
      state.config.theme = t.id;
      renderThemes();
      syncColors();
      schedulePreview(true);
      queueDraftSave();
    });
    box.appendChild(btn);
  });
  renderThemes();
}

/* ------------------------------------------------------------------ */
/* 预览                                                                */
/* ------------------------------------------------------------------ */

const iframe = $('#pv');
let previewTimer = 0;

function schedulePreview(immediate = false) {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(postPreview, immediate ? 0 : 160);
}

function postPreview() {
  const win = iframe.contentWindow;
  if (!win) return;

  const assets = {};
  for (const [key, blob] of state.assets.entries()) assets[key] = blob;

  win.postMessage({
    type: 'xmas:config',
    config: state.config,
    assets,
    base: new URL('.', location.href).href,
  }, '*');

  setStatus('busy', '渲染中…');
}

iframe.addEventListener('load', () => {
  state.frameLoaded = true;
  // 模块脚本可能比 load 事件稍晚一点跑完，补两次确保一定收到配置
  setTimeout(postPreview, 120);
  setTimeout(postPreview, 900);
});

/** iframe 从 display:none 切回来时 canvas 尺寸会算错，手动叫醒一次 */
function refreshPreviewViewport() {
  setTimeout(() => {
    try {
      iframe.contentWindow?.dispatchEvent(new Event('resize'));
    } catch {
      /* 同源才拿得到 contentWindow，跨域时忽略 */
    }
    postPreview();
  }, 60);
}

window.addEventListener('message', (e) => {
  if (e.source !== iframe.contentWindow) return;
  const d = e.data || {};

  if (d.type === 'xmas:applied') {
    setStatus('ok', '已同步');
  } else if (d.type === 'xmas:error') {
    setStatus('err', '预览出错');
    console.warn('[editor] 预览报错：', d.message);
  }
});

/* ------------------------------------------------------------------ */
/* 图片：压缩 + 命名 + 缩略图                                          */
/* ------------------------------------------------------------------ */

const urlPool = new Set();

function blobUrl(blob) {
  const url = URL.createObjectURL(blob);
  urlPool.add(url);
  return url;
}

function releaseUrls() {
  urlPool.forEach((u) => URL.revokeObjectURL(u));
  urlPool.clear();
}

function assetUrl(path) {
  const blob = state.assets.get(path);
  if (blob) return blobUrl(blob);
  if (!path) return '';
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  return path;
}

async function loadBitmap(file) {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      /* 某些浏览器不支持带参数，退回 <img> */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'sync';
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error('这张图浏览器解不开（可能是 HEIC）'));
      img.src = url;
    });
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
}

/** 长边缩到 maxSide，转 WebP（不支持时退 JPEG）——客户原图动辄 5MB，必须压。 */
async function compressImage(file, maxSide = 1200, quality = 0.86) {
  const bmp = await loadBitmap(file);
  const w0 = bmp.width || bmp.naturalWidth;
  const h0 = bmp.height || bmp.naturalHeight;
  if (!w0 || !h0) throw new Error('图片尺寸读不出来');

  const scale = Math.min(1, maxSide / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * scale));
  const h = Math.max(1, Math.round(h0 * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();

  let blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', quality));
  if (!blob || blob.type !== 'image/webp') {
    blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', quality));
  }
  if (!blob) throw new Error('压缩失败');
  return blob;
}

function nextPhotoName() {
  const re = /^assets\/photos\/(\d+)\.webp$/i;
  let max = 0;
  const all = [
    ...(state.config.photos.gallery || []),
    ...Array.from(state.assets.keys()),
  ];
  all.forEach((p) => {
    const m = String(p).match(re);
    if (m) max = Math.max(max, Number(m[1]));
  });
  return `assets/photos/${pad(max + 1)}.webp`;
}

function nextSurpriseName() {
  const re = /^assets\/photos\/surprise-(\d+)\.webp$/i;
  let max = 0;
  [...(state.config.photos.surprise || []), ...state.assets.keys()].forEach((p) => {
    const m = String(p).match(re);
    if (m) max = Math.max(max, Number(m[1]));
  });
  return `assets/photos/surprise-${pad(max + 1)}.webp`;
}

async function addPhotos(files, kind) {
  const list = [...files].filter((f) => f.type.startsWith('image/'));
  if (!list.length) {
    toast('没识别到图片文件', true);
    return;
  }

  const limit = kind === 'hero' ? 1 : 12;
  const maxSide = kind === 'gallery' ? 1000 : (kind === 'hero' ? 1600 : 1200);
  let done = 0;

  for (const file of list) {
    try {
      const blob = await compressImage(file, maxSide, kind === 'gallery' ? 0.84 : 0.88);

      if (kind === 'hero') {
        state.config.photos.hero = 'assets/photos/hero.webp';
        state.assets.set('assets/photos/hero.webp', blob);
      } else if (kind === 'gallery') {
        if (state.config.photos.gallery.length >= limit) break;
        const name = nextPhotoName();
        state.assets.set(name, blob);
        state.config.photos.gallery.push(name);
      } else {
        if (state.config.photos.surprise.length >= limit) break;
        const name = nextSurpriseName();
        state.assets.set(name, blob);
        state.config.photos.surprise.push(name);
      }
      done++;
    } catch (err) {
      console.warn('[editor] 图片处理失败', file.name, err);
      toast(`${file.name} 处理失败：${err.message}`, true);
    }
  }

  if (done) {
    if (kind !== 'hero') toast(`已加入 ${done} 张（自动压成 WebP）`);
    renderPhotos();
    schedulePreview(true);
    saveDraft(true);
  }
}

function removePhoto(kind, index) {
  if (kind === 'hero') {
    const old = state.config.photos.hero;
    state.assets.delete(old);
    state.config.photos.hero = '';
  } else {
    const arr = state.config.photos[kind];
    const [path] = arr.splice(index, 1);
    if (path && !isPathUsed(path)) state.assets.delete(path);
  }
  renderPhotos();
  schedulePreview(true);
  saveDraft(true);
}

function isPathUsed(path) {
  const p = state.config.photos;
  return p.hero === path || p.gallery.includes(path) || p.surprise.includes(path);
}

function renderThumbs(box, kind, paths) {
  box.innerHTML = '';
  if (!paths.length) {
    box.innerHTML = '<p class="empty-note">还没有图片，会显示占位图。</p>';
    return;
  }
  paths.forEach((path, i) => {
    const cell = document.createElement('div');
    cell.className = `thumb${kind === 'hero' ? ' hero' : ''}`;

    const img = document.createElement('img');
    img.alt = '';
    img.loading = 'lazy';
    img.src = assetUrl(path);
    cell.appendChild(img);

    if (kind === 'gallery') {
      const use = document.createElement('button');
      use.className = 'use';
      use.type = 'button';
      use.textContent = '设为封面';
      use.title = '把这张设为左侧拍立得封面';
      use.addEventListener('click', () => {
        const oldHero = state.config.photos.hero;
        const blob = state.assets.get(path);
        state.config.photos.hero = 'assets/photos/hero.webp';
        if (blob) state.assets.set('assets/photos/hero.webp', blob);
        else if (!/^https?:/i.test(path)) state.assets.delete('assets/photos/hero.webp');
        if (oldHero && !isPathUsed(oldHero)) state.assets.delete(oldHero);
        renderPhotos();
        schedulePreview(true);
        saveDraft(true);
      });
      cell.appendChild(use);
    }

    const x = document.createElement('button');
    x.className = 'x';
    x.type = 'button';
    x.textContent = '×';
    x.title = '删除';
    x.addEventListener('click', () => removePhoto(kind, i));
    cell.appendChild(x);

    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = path.split('/').pop();
    cell.appendChild(tag);

    box.appendChild(cell);
  });
}

function renderPhotos() {
  releaseUrls();
  const p = state.config.photos;
  renderThumbs($('#thumb-hero'), 'hero', p.hero ? [p.hero] : []);
  renderThumbs($('#thumb-gallery'), 'gallery', p.gallery || []);
  renderThumbs($('#thumb-surprise'), 'surprise', p.surprise || []);
}

/* ---------------- 拖拽 / 点击上传 ---------------- */

function wireDrop(zoneSel, inputSel, kind) {
  const zone = $(zoneSel);
  const input = $(inputSel);

  zone.addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    if (input.files?.length) addPhotos(input.files, kind);
    input.value = '';
  });

  ['dragenter', 'dragover'].forEach((ev) =>
    zone.addEventListener(ev, (e) => {
      e.preventDefault();
      zone.classList.add('over');
    })
  );
  ['dragleave', 'drop'].forEach((ev) =>
    zone.addEventListener(ev, (e) => {
      e.preventDefault();
      zone.classList.remove('over');
    })
  );
  zone.addEventListener('drop', (e) => {
    const files = e.dataTransfer?.files;
    if (files?.length) addPhotos(files, kind);
  });
}

/** 背景图单独走一套（裁 16:9 + 只取一张），所以不复用 wireDrop */
function wireDropBg() {
  const zone = $('#drop-bg');
  const input = $('#file-bg');

  zone.addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    if (input.files?.length) addBackground(input.files);
    input.value = '';
  });

  ['dragenter', 'dragover'].forEach((ev) =>
    zone.addEventListener(ev, (e) => {
      e.preventDefault();
      zone.classList.add('over');
    })
  );
  ['dragleave', 'drop'].forEach((ev) =>
    zone.addEventListener(ev, (e) => {
      e.preventDefault();
      zone.classList.remove('over');
    })
  );
  zone.addEventListener('drop', (e) => {
    const files = e.dataTransfer?.files;
    if (files?.length) addBackground(files);
  });
}

/* ------------------------------------------------------------------ */
/* 音乐                                                                */
/* ------------------------------------------------------------------ */

let audioEl = null;

function audioUrl() {
  const src = state.config.music.src;
  if (!src) return '';
  const blob = state.assets.get(src);
  if (blob) return blobUrl(blob);
  return src;
}

async function addMusic(file) {
  if (!file || !file.type.startsWith('audio/')) {
    toast('请选择音频文件', true);
    return;
  }
  const ext = (file.name.split('.').pop() || 'mp3').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp3';
  const name = `assets/music/bgm.${ext}`;

  state.assets.set(name, file);
  state.config.music.src = name;
  if (!state.config.music.title || state.config.music.title === '我们的歌') {
    state.config.music.title = file.name.replace(/\.[^.]+$/, '').slice(0, 30);
  }

  syncForm();
  toast(`已加入音乐 ${(file.size / 1024 / 1024).toFixed(2)}MB`);
  schedulePreview(true);
  saveDraft(true);
}

function listen() {
  const src = audioUrl();
  if (!src) {
    toast('还没有音乐，先选一个文件', true);
    return;
  }
  if (!audioEl) audioEl = $('#audio-preview');
  if (audioEl.src === src && !audioEl.paused) {
    audioEl.pause();
    $('#btn-listen').textContent = '试听';
    return;
  }
  audioEl.src = src;
  audioEl.play().then(() => {
    $('#btn-listen').textContent = '暂停';
  }).catch(() => toast('这个格式浏览器放不了，换 mp3 试试', true));
  audioEl.onended = () => { $('#btn-listen').textContent = '试听'; };
}

/* ------------------------------------------------------------------ */
/* 背景图                                                              */
/* ------------------------------------------------------------------ */

const BG_PATH = 'assets/background/bg.webp';

/**
 * 背景图裁成 16:9 再压。
 *
 * 为什么要裁：背景是整屏铺的，用户随手传的竖图（手机照片）铺上去要么被拉扁、
 * 要么只露出中间一条。直接按 16:9 居中裁一刀，屏上看到的就是他挑的那个构图。
 */
async function cropTo169(file, maxW = 1920, quality = 0.84) {
  const bmp = await loadBitmap(file);
  const w0 = bmp.width || bmp.naturalWidth;
  const h0 = bmp.height || bmp.naturalHeight;
  if (!w0 || !h0) throw new Error('图片尺寸读不出来');

  const target = 16 / 9;
  let sw = w0;
  let sh = Math.round(w0 / target);
  if (sh > h0) {
    sh = h0;
    sw = Math.round(h0 * target);
  }
  const sx = Math.round((w0 - sw) / 2);
  const sy = Math.round((h0 - sh) / 2);

  const scale = Math.min(1, maxW / sw);
  const w = Math.round(sw * scale);
  const h = Math.round(sh * scale);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, w, h);
  bmp.close?.();

  let blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', quality));
  if (!blob || blob.type !== 'image/webp') {
    blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', quality));
  }
  if (!blob) throw new Error('压缩失败');
  return blob;
}

async function addBackground(files) {
  const file = [...files].find((f) => f.type.startsWith('image/'));
  if (!file) {
    toast('请选择一张图片', true);
    return;
  }
  try {
    toast('正在处理背景图…');
    const blob = await cropTo169(file);
    state.assets.set(BG_PATH, blob);
    state.config.background.image = BG_PATH;
    renderBg();
    toast(`背景图已换上（${Math.round(blob.size / 1024)}KB）`);
    schedulePreview(true);
    saveDraft(true);
  } catch (err) {
    console.warn('[editor] 背景图处理失败', err);
    toast(`背景图处理失败：${err.message}`, true);
  }
}

function renderBg() {
  const cfg = state.config.background || (state.config.background = clone(DEFAULT_CONFIG.background));
  const path = cfg.image;
  const box = $('#thumb-bg');
  box.innerHTML = '';

  if (!path) {
    box.innerHTML = '<p class="empty-note">用主题自带的渐变底色。</p>';
  } else {
    const cell = document.createElement('div');
    cell.className = 'thumb wide';
    const img = document.createElement('img');
    img.alt = '';
    img.src = assetUrl(path);
    cell.appendChild(img);

    const x = document.createElement('button');
    x.className = 'x';
    x.type = 'button';
    x.textContent = '×';
    x.title = '移除背景图';
    x.addEventListener('click', clearBackground);
    cell.appendChild(x);

    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = path.split('/').pop();
    cell.appendChild(tag);
    box.appendChild(cell);
  }

  $('#bg-blur-out').textContent = Number(cfg.blur || 0).toFixed(2);
  $('#bg-dim-out').textContent = Number(cfg.dim || 0).toFixed(2);
}

function clearBackground() {
  const old = state.config.background?.image;
  if (old) state.assets.delete(old);
  state.config.background.image = '';
  renderBg();
  schedulePreview(true);
  saveDraft(true);
  toast('已移除背景图，回到主题底色');
}

/* ------------------------------------------------------------------ */
/* 自定义配色                                                          */
/* ------------------------------------------------------------------ */

/** 空值 = 跟随主题，所以色块要显示「当前主题的真实颜色」，而不是一个假默认值 */
function themeColorFor(key) {
  const theme = THEMES.find((t) => t.id === state.config.theme) || THEMES[0];
  return theme.css[key] || '#ffd27a';
}

/** 只刷新配色块：换主题时用，避免整个表单重排 */
function syncColors() {
  $$('#custom-colors [data-path]').forEach((el) => {
    const key = el.dataset.path.split('.')[1];
    const raw = getPath(state.config, el.dataset.path);
    el.value = /^#[0-9a-f]{6}$/i.test(raw || '') ? raw : themeColorFor(key);
    el.closest('.color-item')?.classList.toggle('follow', !raw);
  });
}

function resetCustomColors() {
  state.config.custom = { accent: '', accent2: '', bg1: '', bg2: '', ink: '' };
  syncForm();
  schedulePreview(true);
  queueDraftSave();
  toast('配色已全部跟随主题');
}

/* ------------------------------------------------------------------ */
/* 草稿                                                                */
/* ------------------------------------------------------------------ */

function queueDraftSave() {
  clearTimeout(state.draftTimer);
  state.draftTimer = setTimeout(() => saveDraft(false), 1500);
}

async function saveDraft(manual) {
  try {
    await idbPut('config', state.config);
    if (state.assets.size) {
      const entries = [...state.assets.entries()].map(([k, blob]) => ({ path: k, blob }));
      await idbPut('assets', entries);
    }
    if (manual) toast('草稿已保存到本机');
    setStatus('ok', '草稿已存');
  } catch (err) {
    console.warn('[editor] 草稿保存失败', err);
    if (manual) toast('保存失败（浏览器可能禁用了本地存储）', true);
  }
}

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

function deepMerge(base, patch) {
  if (!isObj(patch)) return base;
  const out = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || v === null) continue;
    out[k] = isObj(v) && isObj(base?.[k]) ? deepMerge(base[k], v) : v;
  }
  return out;
}

/** 第一次打开、又没有草稿时，用站点自己的 config.json 打底，所见即所得 */
async function loadSiteConfig() {
  try {
    const res = await fetch('./config.json', { cache: 'no-cache' });
    if (!res.ok) return;
    const raw = await res.json();
    state.config = deepMerge(clone(DEFAULT_CONFIG), raw);
    if (!raw.countdown?.target) state.config.countdown.target = '';
  } catch (err) {
    console.info('[editor] 没读到站点 config.json，用内置默认值', err?.message);
  }
}

async function loadDraft() {  try {
    const config = await idbGet('config');
    const assets = await idbGet('assets');
    if (!config && !assets) return false;

    if (config) state.config = config;
    if (Array.isArray(assets)) {
      state.assets.clear();
      assets.forEach(({ path, blob }) => {
        if (path && blob instanceof Blob) state.assets.set(path, blob);
      });
    }
    return true;
  } catch (err) {
    console.warn('[editor] 草稿读取失败', err);
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* 导入 / 导出                                                         */
/* ------------------------------------------------------------------ */

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function exportConfig() {
  const data = JSON.stringify(cleanConfigForExport(), null, 2);
  downloadBlob(new Blob([data], { type: 'application/json' }), 'config.json');
  toast('config.json 已导出（图片路径不变，需一起打包）');
}

/** 导出前把空字段清掉，客户看到的 JSON 更干净 */
function cleanConfigForExport() {
  const c = clone(state.config);
  if (!c.music.src) delete c.music;
  if (!c.photos.hero) delete c.photos.hero;
  if (!c.countdown.enabled) c.countdown.target = '';
  Object.keys(c).forEach((k) => {
    if (c[k] && typeof c[k] === 'object' && !Object.keys(c[k]).length) delete c[k];
  });
  return c;
}

function importConfig(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const raw = JSON.parse(String(reader.result));
      const normalized = normalizeConfig(raw);   // 只用它校验，保留原始结构
      state.config = { ...normalized };
      // 原始配置里如果有编辑器没覆盖的字段（自定义粒子色等），补回来
      Object.assign(state.config, raw);
      state.config = normalizeConfig(state.config);
      if (raw.meta?.orderId) state.config.meta.orderId = raw.meta.orderId;

      syncForm();
      renderPhotos();
      schedulePreview(true);
      saveDraft(true);
      toast('配置已导入，照片需要重新上传（或保留原路径）');
    } catch (err) {
      toast(`导入失败：${err.message}`, true);
    }
  };
  reader.readAsText(file);
}

/* ---------------- 打包 ZIP ---------------- */

async function fetchAsBytes(path) {
  const res = await fetch(path, { cache: 'force-cache' });
  if (!res.ok) throw new Error(`${path} → HTTP ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

function deployReadme(slug) {
  return `圣诞树表白页 · 客户配置包
订单号：${slug}
生成时间：${new Date().toLocaleString('zh-CN')}

────────────────────────────────────────
一、这份包里有什么
────────────────────────────────────────
index.html           落地页
config.json          这个客户的全部文案/照片/音乐配置
assets/              照片（WebP）与背景音乐
css/ js/ vendor/     渲染引擎与 10 套主题（改主题不用改代码）
.nojekyll            让 GitHub Pages 不要用 Jekyll 处理文件

────────────────────────────────────────
二、最快上线（GitHub Pages，免费）
────────────────────────────────────────
1. 新建一个仓库（Private 不行，Pages 需要 Public，或用 Pro 账号）
2. 把本文件夹里的所有文件上传到仓库根目录
3. 仓库 Settings → Pages → Build and deployment
   Source 选 Deploy from a branch，Branch 选 main / (root) → Save
4. 等 1 分钟，访问 https://<用户名>.github.io/<仓库名>/

换成自己的域名：Settings → Pages → Custom domain 填域名，
再到域名商那里加一条 CNAME 指向 <用户名>.github.io。

────────────────────────────────────────
三、一个仓库放多个客户（推荐接单用）
────────────────────────────────────────
主站只放一份代码，每个客户一个目录：

  /index.html
  /js/  /css/  /vendor/  /assets/     ← 引擎自带示例
  /orders/
    client-001/config.json + assets/
    client-002/config.json + assets/

访问 https://<站点>/?order=client-001 即可切换客户，
图片按 config.json 所在目录解析，互不干扰。
新增客户 = 复制一个 orders/xxx 目录，不用重新部署代码。

────────────────────────────────────────
四、本地预览
────────────────────────────────────────
本机装了 Node：在文件夹里执行  node serve.mjs  然后打开 http://localhost:8000
没有 Node：python -m http.server 8000 也行（Python 3）。
注意必须用本地服务器打开，直接双击 index.html 会被浏览器的模块/跨域策略拦住。

────────────────────────────────────────
五、改内容
────────────────────────────────────────
① 直接用 editor.html 可视化改（推荐，不用碰 JSON）
② 或手改 config.json，刷新即可；字段写错会自动回落到默认值，不会白屏。

────────────────────────────────────────
六、已知限制
────────────────────────────────────────
· 背景音乐必须由访客点一下才响（浏览器自动播放策略，无法绕过）
· 3D 需要 WebGL；极老的浏览器会自动退到静态备用树
· 照片建议长边 1000–1600px、单张 < 300KB，否则手机上首次加载会慢
· 微信内置浏览器里，部分机型分享接口不可用，会退化为「复制链接」
`;
}

async function exportZip() {
  const slug = (state.config.meta.orderId || 'client-001').replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]/g, '-');
  const btn = $('#btn-zip');
  btn.disabled = true;

  const files = [];
  const missing = [];

  try {
    const tasks = [
      ['index.html'],
      ['css/style.css'],
      ...SITE_JS.map((f) => [`js/${f}`]),
      ...SITE_VENDOR.map((f) => [f]),
    ];

    let done = 0;
    for (const [path] of tasks) {
      try {
        const bytes = await fetchAsBytes(path);
        files.push({ name: `${slug}/${path}`, data: bytes });
      } catch (err) {
        missing.push(path);
      }
      done++;
      if (done % 5 === 0) toast(`打包中 ${done}/${tasks.length}…`);
    }

    // 配置
    const cfgBytes = new TextEncoder().encode(JSON.stringify(cleanConfigForExport(), null, 2));
    files.push({ name: `${slug}/config.json`, data: cfgBytes });
    files.push({ name: `${slug}/.nojekyll`, data: new Uint8Array(0) });
    files.push({ name: `${slug}/部署说明.txt`, data: new TextEncoder().encode(deployReadme(slug)) });

    // 图片与音乐：先取本地压缩过的 Blob，没有就回站点原文件
    const assetPaths = new Set();
    const p = state.config.photos;
    if (p.hero) assetPaths.add(p.hero);
    (p.gallery || []).forEach((x) => assetPaths.add(x));
    (p.surprise || []).forEach((x) => assetPaths.add(x));
    if (state.config.music.src) assetPaths.add(state.config.music.src);
    if (state.config.background?.image) assetPaths.add(state.config.background.image);

    for (const path of assetPaths) {
      const blob = state.assets.get(path);
      try {
        let bytes;
        if (blob) {
          bytes = new Uint8Array(await blob.arrayBuffer());
        } else if (/^https?:/i.test(path)) {
          missing.push(path);   // 外链图片不打包，配置里保留绝对地址
          continue;
        } else {
          bytes = await fetchAsBytes(path);
        }
        files.push({ name: `${slug}/${path}`, data: bytes });
      } catch {
        missing.push(path);
      }
    }

    downloadZip(files, `xmas-${slug}.zip`);

    const photoCount = [...assetPaths].filter((x) => /\.(webp|jpe?g|png)$/i.test(x)).length;
    toast(`已导出：${files.length} 个文件，${photoCount} 张图片`);
    if (missing.length) {
      console.warn('[editor] 以下文件没打进包里：', missing);
      setTimeout(() => toast(`有 ${missing.length} 个外链/缺失文件未打包，详见控制台`, true), 1800);
    }
  } catch (err) {
    console.error(err);
    toast(`打包失败：${err.message}`, true);
  } finally {
    btn.disabled = false;
  }
}

/* ---------------- 生成单页 HTML ---------------- */

async function exportStandalone() {
  const btn = $('#btn-html');
  const old = btn.textContent;
  btn.disabled = true;

  try {
    setStatus('busy', '打包单页…');
    const { html, bytes, missing } = await buildStandaloneHtml({
      config: cleanConfigForExport(),
      assets: state.assets,
      onProgress: (msg) => {
        btn.textContent = msg;
        if (msg !== '完成') setStatus('busy', msg);
      },
    });

    const slug = (state.config.meta.orderId || 'xmas').replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]/g, '-');
    downloadHtml(html, `${slug}.html`);
    setStatus('ok', '已生成');

    const mb = (bytes / 1024 / 1024).toFixed(2);
    toast(`已生成单页 HTML（${mb}MB），双击就能打开，可直接发微信`);
    if (missing.length) {
      console.warn('[editor] 这些素材没进单文件：', missing);
      setTimeout(() => toast(`${missing.length} 个外链素材没打进去，其余都正常`, true), 2000);
    }
  } catch (err) {
    console.error(err);
    setStatus('err', '生成失败');
    toast(`生成失败：${err.message}`, true);
  } finally {
    btn.disabled = false;
    btn.textContent = old;
  }
}

/* ------------------------------------------------------------------ */
/* 其它交互                                                            */
/* ------------------------------------------------------------------ */

function bindChrome() {
  $('#btn-draft').addEventListener('click', () => saveDraft(true));
  $('#btn-import').addEventListener('click', () => $('#file-import').click());
  $('#btn-export').addEventListener('click', exportConfig);
  $('#btn-zip').addEventListener('click', exportZip);
  $('#btn-html').addEventListener('click', exportStandalone);
  $('#btn-listen').addEventListener('click', listen);
  $('#btn-follow-theme').addEventListener('click', resetCustomColors);
  $('#btn-bg-clear').addEventListener('click', clearBackground);
  $('#drop-music').addEventListener('click', () => $('#file-music').click());
  $('#file-music').addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    if (f) addMusic(f);
    e.target.value = '';
  });

  $('#file-import').addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    if (f) importConfig(f);
    e.target.value = '';
  });

  $('#btn-reset').addEventListener('click', () => {
    state.config = clone(DEFAULT_CONFIG);
    state.config.countdown.target = '';
    state.assets.clear();
    syncForm();
    renderPhotos();
    schedulePreview(true);
    saveDraft(true);
    toast('已恢复默认值');
  });

  $('#btn-clear-draft').addEventListener('click', async () => {
    await idbDel('config').catch(() => {});
    await idbDel('assets').catch(() => {});
    toast('草稿已清空（当前编辑内容还在，刷新后回到空白）');
  });

  $$('#seg-device button').forEach((b) => {
    b.addEventListener('click', () => {
      $$('#seg-device button').forEach((x) => x.classList.toggle('on', x === b));
      $('#pvWrap').classList.toggle('is-mobile', b.dataset.dev === 'mobile');
      refreshPreviewViewport();
    });
  });

  // 手机上的底部 tab：编辑 / 预览 / 生成
  $$('#edTabs button').forEach((b) => {
    b.addEventListener('click', () => {
      const tab = b.dataset.tab;
      if (tab === 'save') {
        exportStandalone();
        return;
      }
      $$('#edTabs button').forEach((x) => x.classList.toggle('on', x === b && tab !== 'save'));
      document.body.dataset.view = tab;
      if (tab === 'preview') refreshPreviewViewport();
    });
  });

  // 快捷键：⌘/Ctrl+S 存草稿，避免手滑关掉
  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveDraft(true);
    }
  });

  window.addEventListener('beforeunload', () => {
    saveDraft(false);
  });
}

/* ------------------------------------------------------------------ */
/* 启动                                                                */
/* ------------------------------------------------------------------ */

async function boot() {
  document.body.dataset.view = 'form';   // 窄屏默认停在编辑页
  bindFields();
  bindChrome();
  wireDrop('#drop-hero', '#file-hero', 'hero');
  wireDrop('#drop-gallery', '#file-gallery', 'gallery');
  wireDrop('#drop-surprise', '#file-surprise', 'surprise');
  wireDropBg();

  const restored = await loadDraft();
  if (!restored) await loadSiteConfig();
  // 老草稿里没有新加的字段（背景图、自定义配色），补齐再用，不然表单读不到
  state.config.background = { ...clone(DEFAULT_CONFIG.background), ...(state.config.background || {}) };
  state.config.custom = { ...clone(DEFAULT_CONFIG.custom), ...(state.config.custom || {}) };
  syncForm();
  renderPhotos();
  if (restored) toast('已恢复上次的草稿');

  // iframe 的 load 事件可能已经错过了（本地极快），兜底再推一次
  setTimeout(postPreview, 600);
  setTimeout(postPreview, 1800);
}

boot();
