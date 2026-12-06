/**
 * 入口：读配置 → 建场景 → 建 UI → 跑循环。
 *
 * 关键顺序是「先让画面动起来，再做其它」：3D 初始化失败也绝不能白屏，
 * 文案、照片、音乐、倒计时必须照常可用。
 */
import * as THREE from 'three';
import { getTheme, applyTheme } from './themes.js';
import { loadConfig, fromRaw, setPreviewAssets } from './config-loader.js';
import {
  initScene, draw, updateCamera, resize, detectQuality,
  applySceneTheme, applyBackground, clock, camera, scene, renderer, composer,
} from './scene.js';
import { buildTree } from './tree.js';
import { createPhotoRing } from './photos.js';
import { createFx } from './fx.js';
import { createMusic } from './audio.js';
import { initCountdown } from './countdown.js';
import { createUI } from './ui.js';

const params = new URLSearchParams(location.search);
const PREVIEW = params.get('preview') === '1';
const quality = detectQuality(params.get('quality'));

const state = {
  config: null,
  resolved: null,
  theme: null,
  sceneReady: false,
  lastGallery: '',
  lastMusic: '',
};

let tree = null;
let photoRing = null;
let fx = null;
let music = null;
let ui = null;
let countdown = null;
let mode = 'tree';
let running = false;
let loaderTimer = 0;

const stageEl = document.getElementById('stage');
const canvasEl = document.getElementById('webgl');
const fxCanvas = document.getElementById('fx');

const MAX_PHOTOS = { high: 8, medium: 6, low: 4 };

/* ------------------------------------------------------------------ */
/* 场景                                                                */
/* ------------------------------------------------------------------ */

function initSceneSafe(theme) {
  if (state.sceneReady) return;
  try {
    initScene(theme, quality);
    state.sceneReady = true;
  } catch (err) {
    console.warn('[xmas] WebGL 初始化失败，切换到轻量模式', err);
    document.body.classList.add('no-webgl');
    document.getElementById('fallback')?.removeAttribute('hidden');
  }
}

function worldNeedsRebuild(force) {
  return force || (state.lastGallery !== state.resolved.photos.gallery.join('|'));
}

function buildWorld({ force = false } = {}) {
  if (!state.sceneReady) return;
  const theme = state.theme;

  if (force) {
    tree?.dispose();
    tree = null;
    photoRing?.dispose();
    photoRing = null;
  }

  if (!tree) {
    tree = buildTree(theme, quality, mode);
  }

  if (worldNeedsRebuild(force) || !photoRing) {
    photoRing?.dispose();
    photoRing = createPhotoRing(
      state.resolved.photos.gallery,
      theme,
      MAX_PHOTOS[quality.name] || 6,
      { scale: innerWidth < 720 ? 1.25 : 1, baseScale: innerWidth < 720 ? 1.05 : 1 }
    );
    tree.group.add(photoRing.group);
    photoRing.setMode(mode);
    state.lastGallery = state.resolved.photos.gallery.join('|');
  }

  applySceneTheme(theme, state.config.custom);
  // 背景图放在主题之后应用：它会覆盖 scene.background 和雾色
  applyBackground(state.resolved.background);
  resize();
}

function syncFx() {
  if (!fx) return;
  fx.setQuality(quality.factor);
  fx.setTheme(state.theme);
  fx.setEffects({
    snow: { ...state.config.effects.snow, color: state.theme.snow.color },
    particles: state.config.effects.particles,
  });
}

function syncMusic(first) {
  if (!music) return;
  const { src, title, volume } = state.resolved.music;
  if (first || src !== state.lastMusic) {
    music.setSource(src, title);
    state.lastMusic = src;
  }
  music.setVolume(volume);
}

function syncCountdown() {
  countdown?.stop();
  countdown = initCountdown(state.config.countdown, {
    root: document.getElementById('countdown'),
    titleEl: document.getElementById('cd-title'),
    days: document.getElementById('cd-d'),
    hours: document.getElementById('cd-h'),
    mins: document.getElementById('cd-m'),
    secs: document.getElementById('cd-s'),
    doneEl: document.getElementById('cd-done'),
  });
}

function updateHead() {
  const { meta, couple } = state.config;
  document.title = meta.siteTitle || 'Merry Christmas';
  const desc = meta.description || `${couple.to ? `致 ${couple.to}，` : ''}${couple.message || ''}`.slice(0, 120);
  let tag = document.querySelector('meta[name="description"]');
  if (!tag) {
    tag = document.createElement('meta');
    tag.name = 'description';
    document.head.appendChild(tag);
  }
  tag.content = desc;
  document.querySelector('meta[property="og:title"]')?.setAttribute('content', document.title);
  document.querySelector('meta[property="og:description"]')?.setAttribute('content', desc);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', state.theme.css.bg1);
}

/* ------------------------------------------------------------------ */
/* 应用配置                                                            */
/* ------------------------------------------------------------------ */

function applyData(data, { first = false } = {}) {
  const prevTheme = state.theme?.id;
  state.config = data.config;
  state.resolved = data.resolved;
  state.theme = getTheme(data.config.theme);
  applyTheme(state.theme, state.config.custom);
  // 换主题时也要重新压一次背景：主题会重置 CSS 变量和灯光
  applyBackground(state.resolved.background);

  if (!music) music = createMusic(state.resolved.music);
  if (!fx) {
    fx = createFx(fxCanvas);
    fx.start();
  }

  initSceneSafe(state.theme);
  const themeChanged = prevTheme !== state.theme.id;

  buildWorld({ force: first || themeChanged });
  syncFx();
  syncMusic(first);

  if (!ui) {
    ui = createUI({
      config: state.resolved,
      theme: state.theme,
      music,
      onTheme: switchTheme,
      onTreeTap: handleTreeTap,
      onStarTap: handleStarTap,
      onToggleTree: toggleMode,
      getStarScreen,
      onSurpriseOpen: () => burstAt(window.innerWidth / 2, window.innerHeight * 0.34, 70, 200),
    });
  } else {
    ui.update(state.resolved, state.theme);
  }

  syncCountdown();
  updateHead();

  if (first) {
    if (!running && state.sceneReady) startLoop();
    clearTimeout(loaderTimer);
    loaderTimer = setTimeout(() => ui?.hideLoader(), 500);
    if (!PREVIEW && state.config.music.autoplay) music.play().catch(() => {});
  }
}

/* ------------------------------------------------------------------ */
/* 交互                                                                */
/* ------------------------------------------------------------------ */

function setMode(next) {
  mode = next;
  tree?.setMode(next);
  photoRing?.setMode(next);
}

function toggleMode() {
  if (!tree) return;
  setMode(mode === 'tree' ? 'scatter' : 'tree');
}

function burstAt(clientX, clientY, count = 40, power = 170) {
  fx?.burst(clientX, clientY, { count, power });
}

function handleTreeTap(x, y) {
  const cfg = state.config;
  if (cfg.surprise.enabled && cfg.surprise.trigger === 'tree') {
    ui?.openSurprise();
    burstAt(x, y, 70, 220);
    return;
  }
  toggleMode();
  burstAt(x, y, mode === 'scatter' ? 44 : 22, mode === 'scatter' ? 200 : 120);
}

function handleStarTap(x, y) {
  const cfg = state.config;
  if (cfg.surprise.enabled && cfg.surprise.trigger === 'star') {
    ui?.openSurprise();
  }
  const star = getStarScreen();
  burstAt(star ? star.x : x, star ? star.y : y, 80, 230);
}

const _v = new THREE.Vector3();
function getStarScreen() {
  if (!tree || !state.sceneReady) return null;
  tree.star.getWorldPosition(_v);
  _v.project(camera);
  const rect = canvasEl.getBoundingClientRect();
  return {
    x: (_v.x * 0.5 + 0.5) * rect.width,
    y: (-_v.y * 0.5 + 0.5) * rect.height,
    r: rect.width < 600 ? 34 : 44,
  };
}

function switchTheme(id) {
  const next = getTheme(id);
  if (!next || next.id === state.theme.id) return;
  state.theme = next;
  state.config.theme = next.id;
  buildWorld({ force: true });
  // 风格切换时粒子也跟随主题，否则换了粉色主题还在放金色烟花
  fx?.setEffects({
    snow: { ...state.config.effects.snow, color: next.snow.color },
    particles: next.particles,
  });
  ui?.update(state.resolved, next);
  updateHead();
}

/* ------------------------------------------------------------------ */
/* 渲染循环                                                            */
/* ------------------------------------------------------------------ */

function startLoop() {
  running = true;
  const loop = () => {
    if (!running) return;
    requestAnimationFrame(loop);
    const dt = Math.min(clock.getDelta(), 0.05);
    updateCamera(dt);
    tree?.update(dt);
    photoRing?.update(dt);
    draw();
  };
  requestAnimationFrame(loop);
}

/* ------------------------------------------------------------------ */
/* 编辑器预览                                                          */
/* ------------------------------------------------------------------ */

function postToParent(msg) {
  if (window.parent && window.parent !== window) window.parent.postMessage(msg, '*');
}

if (PREVIEW) {
  window.addEventListener('message', (e) => {
    const d = e.data;
    if (!d || d.type !== 'xmas:config' || !d.config) return;

    const map = {};
    for (const [key, blob] of Object.entries(d.assets || {})) {
      if (blob instanceof Blob) map[key] = URL.createObjectURL(blob);
    }
    setPreviewAssets(map);

    try {
      const data = fromRaw(d.config, d.base || new URL('.', location.href).href);
      applyData(data, { first: !state.config });
      postToParent({ type: 'xmas:applied', theme: state.config.theme });
    } catch (err) {
      console.error('[xmas] 预览配置应用失败', err);
      postToParent({ type: 'xmas:error', message: String(err?.message || err) });
    }
  });
} else {
  // 生产环境：加载期间先渲染一版，配置到了再替换，避免长时间白屏。
  // 单文件版（window.__XMAS_EMBED__）直接拿内嵌配置当首帧，
  // 否则会先按默认路径去请求 assets/xx.webp，在 file:// 下刷一串 CORS 报错。
  const seed = (typeof window !== 'undefined' && window.__XMAS_EMBED__) || {};
  const fallback = fromRaw(seed, new URL('.', location.href).href);
  applyData(fallback, { first: true });

  loadConfig().then((data) => {
    applyData(data);
    postToParent({ type: 'xmas:loaded' });
  }).catch((err) => {
    console.warn('[xmas] 配置读取失败，保留默认内容', err);
    ui?.toast('配置读取失败，已使用默认内容');
  });
}

window.addEventListener('error', (e) => {
  if (!e.message) return;   // 图片 404 之类的资源错误交给各自的兜底，不往编辑器里灌
  postToParent({ type: 'xmas:error', message: e.message });
});

// 供自测 / 编辑器调试使用，不参与业务逻辑
window.__xmas = {
  debug: { get scene() { return scene; }, get camera() { return camera; }, get renderer() { return renderer; }, get composer() { return composer; }, get tree() { return tree; } },
  get config() { return state.config; },
  get theme() { return state.theme?.id; },
  get mode() { return mode; },
  toggleMode,
  switchTheme,
};
