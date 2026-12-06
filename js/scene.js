/**
 * Three.js 舞台：渲染器、相机、灯光、辉光、拖拽旋转。
 *
 * 相机不交给 OrbitControls，而是自己做「绕 Y 轴旋转 + 推拉」——
 * 表白页需要的是可控的精致感，不是自由飞行：视角永远正对树，用户拖不出天际线。
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export let renderer = null;
export let scene = null;
export let camera = null;
export let composer = null;
export let bloomPass = null;
export let mainGroup = null;

export const clock = new THREE.Clock();

/** #f8f2e7 → 0~1 的感知亮度，用来判断这套主题是浅底还是深底 */
function luminance(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const state = {
  zoom: 1,
  baseDistance: 46,
  targetRotY: 0,
  rotY: 0,
  rotX: 0,
  targetRotX: 0,
  dragging: false,
  lastX: 0,
  lastY: 0,
  idle: 0,
  reduced: false,
};

/** 画质档位：决定粒子倍数、DPR 和是否开辉光。低端机优先保证不卡。 */
export const QUALITY = {
  high: { name: 'high', factor: 1, dpr: 2, bloom: true },
  medium: { name: 'medium', factor: 0.72, dpr: 1.5, bloom: true },
  low: { name: 'low', factor: 0.46, dpr: 1, bloom: false },
};

export function detectQuality(forced) {
  if (forced && QUALITY[forced]) return QUALITY[forced];
  if (typeof window === 'undefined') return QUALITY.medium;
  const cores = navigator.hardwareConcurrency || 4;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  const small = Math.min(window.innerWidth, window.innerHeight) < 460;
  if (coarse && (small || cores <= 4)) return QUALITY.low;
  if (coarse || cores <= 4) return QUALITY.medium;
  return QUALITY.high;
}

export const tier = { current: QUALITY.high };
state.reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

function stageSize() {
  const el = document.getElementById('stage');
  return { w: Math.max(el.clientWidth, 1), h: Math.max(el.clientHeight, 1) };
}

export function initScene(theme, quality) {
  tier.current = quality;

  const canvas = document.getElementById('webgl');
  const { w, h } = stageSize();

  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.dpr));
  renderer.setSize(w, h, false);
  renderer.toneMapping = THREE.ReinhardToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 400);

  mainGroup = new THREE.Group();
  scene.add(mainGroup);

  // 金属材质需要环境贴图，否则金色会像塑料
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
  } catch (err) {
    console.info('[xmas] 环境贴图不可用，使用纯灯光照明', err);
  }

  scene.userData.lights = buildLights();
  setupComposer(quality);
  applySceneTheme(theme);
  bindPointer();
  resize();

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    document.body.classList.add('webgl-error');
    document.getElementById('fallback')?.removeAttribute('hidden');
  });

  return renderer;
}

function buildLights() {
  const ambient = new THREE.AmbientLight(0xffffff, 0.6);
  const key = new THREE.SpotLight(0xffcf88, 1200, 0, 0.6, 0.55, 1.2);
  key.position.set(26, 38, 42);
  const rim = new THREE.SpotLight(0x5566ff, 700, 0, 0.9, 0.7, 1.1);
  rim.position.set(-30, 18, -34);
  const fill = new THREE.DirectionalLight(0xffffff, 0.55);
  fill.position.set(0, 0, 60);
  const inner = new THREE.PointLight(0xffb038, 2.2, 26, 2);
  inner.position.set(0, 2, 0);

  scene.add(ambient, key, rim, fill);
  mainGroup.add(inner);
  return { ambient, key, rim, fill, inner };
}

function setupComposer(quality) {
  if (!quality.bloom) {
    composer = null;
    return;
  }
  const { w, h } = stageSize();
  bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.55, 0.45, 0.62);
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloomPass);
  // OutputPass 负责把线性缓冲做色调映射 + sRGB 转换；没有它，整个画面会暗一大截
  composer.addPass(new OutputPass());
  composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.dpr));
  composer.setSize(w, h);
}

export function applySceneTheme(theme, custom = {}) {
  if (!scene) return;
  const s = theme.scene;
  const lights = scene.userData.lights;

  // 自定义底色优先：否则改了「背景色」还是原来的黑
  const baseHex = custom.bg1 || theme.css.bg1;

  // 浅色主题（奶油 / 银白）如果沿用 Reinhard，0.95 的背景会被压成 0.5 的脏灰，
  // 整页看起来像蒙了层灰。浅底改用线性映射，背景色才能如实还原。
  const bgLum = luminance(baseHex);
  const isLight = bgLum > 0.62;
  renderer.toneMapping = isLight ? THREE.LinearToneMapping : THREE.ReinhardToneMapping;
  renderer.toneMappingExposure = isLight ? Math.min(1.05, s.exposure) : s.exposure;

  scene.background = new THREE.Color(baseHex);
  scene.fog = new THREE.FogExp2(baseHex, s.fogDensity);
  lights.ambient.intensity = s.ambient;
  lights.key.color.setHex(s.key[0]);
  lights.key.intensity = s.key[1];
  lights.rim.color.setHex(s.rim[0]);
  lights.rim.intensity = s.rim[1];
  lights.inner.color.setHex(s.inner[0]);
  lights.inner.intensity = s.inner[1];

  if (bloomPass) {
    // 全局收敛系数：预设里写的是「感觉」，这里统一压一档，避免高光糊成一片白
    bloomPass.strength = s.bloom[0] * 0.5;
    bloomPass.radius = s.bloom[1] * 1.05;
    bloomPass.threshold = Math.min(0.94, s.bloom[2] + 0.16);
  }
}

/* ------------------------------------------------------------------ */
/* 背景图                                                              */
/* ------------------------------------------------------------------ */

/**
 * 自定义背景：把图片画进 canvas 当贴图。
 *
 * 为什么不用 scene.backgroundBlurriness：它只对 equirect/cube 贴图生效，
 * 普通照片会被忽略。这里直接在 2D canvas 上做高斯模糊，再交给 Three 当背景，
 * 顺带把「模糊程度」变成一个可以实时拖的参数。
 *
 * 压暗没有走 WebGL，而是交给 CSS 的 #bg-dim 层：
 * 文字本来就叠在上面，用 CSS 压暗既省一次全屏混合，也能保证文字对比度稳定。
 */
const bg = {
  src: '',
  img: null,
  blur: -1,
  texture: null,
  token: 0,
};

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('背景图加载失败'));
    img.src = src;
  });
}

function makeBackgroundTexture(img, blur) {
  const maxW = 1728;                       // 再大对背景没意义，只会拖慢显存
  const scale = Math.min(1, maxW / (img.naturalWidth || img.width || maxW));
  const w = Math.max(2, Math.round((img.naturalWidth || img.width) * scale));
  const h = Math.max(2, Math.round((img.naturalHeight || img.height) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // 先多画一圈（1.08 倍），再模糊，边缘才不会出现半透明的软边
  const pad = Math.round(Math.max(w, h) * 0.04);
  ctx.filter = blur > 0.002 ? `blur(${(blur * 26).toFixed(2)}px)` : 'none';
  ctx.drawImage(img, -pad, -pad, w + pad * 2, h + pad * 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

/** 图片平均色：用来把雾色调成「这张图的底色」，远处碎屑才融得进去 */
function averageColor(img) {
  const n = 8;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, n, n);
  const data = ctx.getImageData(0, 0, n, n).data;
  let r = 0;
  let g = 0;
  let b = 0;
  for (let i = 0; i < data.length; i += 4) {
    r += data[i];
    g += data[i + 1];
    b += data[i + 2];
  }
  const count = data.length / 4;
  return new THREE.Color(r / count / 255, g / count / 255, b / count / 255);
}

/**
 * @param {{image?: string, blur?: number, dim?: number}} cfg  已解析成 URL 的背景配置
 */
export async function applyBackground(cfg = {}) {
  if (!scene) return;

  // 没有背景图时不压暗：那层遮罩在画布之上，留着会把树一起洗灰
  const dim = cfg.image ? Math.min(0.9, Math.max(0, Number(cfg.dim) || 0)) : 0;
  document.documentElement.style.setProperty('--bg-dim', dim.toFixed(3));
  document.body.dataset.hasBg = cfg.image ? 'true' : 'false';

  if (!cfg.image) {
    bg.token++;
    bg.texture?.dispose();
    bg.texture = null;
    bg.img = null;
    bg.src = '';
    return;   // 底色已经在 applySceneTheme 里设过
  }

  const token = ++bg.token;
  const blur = Math.min(1, Math.max(0, Number(cfg.blur) || 0));

  try {
    if (bg.src !== cfg.image || !bg.img) {
      bg.img = await loadImage(cfg.image);
      bg.src = cfg.image;
      bg.blur = -1;        // 新图必须重画
    }
    if (token !== bg.token) return;

    // 模糊值变化小于 0.02 不重画，拖滑块时才不会一卡一卡。
    // 但换主题会先把 scene.background 重置成纯色，所以这里必须再挂一次贴图。
    const reuse = bg.texture && Math.abs(bg.blur - blur) < 0.02;
    if (reuse) {
      scene.background = bg.texture;
      if (scene.fog && bg.fogColor) scene.fog.color.copy(bg.fogColor);
      return;
    }

    const tex = makeBackgroundTexture(bg.img, blur);
    if (token !== bg.token) {
      tex.dispose();
      return;
    }
    bg.texture?.dispose();
    bg.texture = tex;
    scene.background = tex;

    const fog = averageColor(bg.img).multiplyScalar(Math.max(0.08, 0.75 - dim * 0.55));
    bg.fogColor = fog;
    scene.fog?.color.copy(fog);
    bg.blur = blur;
  } catch (err) {
    console.warn('[xmas] 背景图没加载成功，继续用主题底色：', err.message);
  }
}

/** 相机距离：保证整棵树在任何屏幕比例下都完整入画。 */
function fitDistance() {
  const { w, h } = stageSize();
  const aspect = w / h;
  const halfH = Math.tan(((camera.fov * Math.PI) / 180) / 2);
  const portrait = aspect < 0.95;
  const lift = portrait ? 4.2 : 0;

  const needV = (14 + 2.6 + lift) / (halfH * 0.9);
  const needH = (11.5 + 3) / (halfH * aspect * 0.9);
  return Math.min(110, Math.max(36, Math.max(needV, needH)));
}

export function resize() {
  if (!renderer) return;
  const { w, h } = stageSize();
  camera.aspect = w / h;
  state.baseDistance = fitDistance();

  // 手机上底部有一块文案卡片：镜头略向下看，等于把树整体抬到画面上半部
  const portrait = w / h < 0.95;
  const lift = portrait ? 4.2 : 0;
  mainGroup.userData.lift = lift;

  // 桌面端把树推到画面右侧，左边留给文案，而不是切一块画布出来（切画布会有硬接缝）
  const halfWidth = state.baseDistance * Math.tan(((camera.fov * Math.PI) / 180) / 2) * (w / h);
  mainGroup.position.x = portrait ? 0 : Math.min(12, halfWidth * 0.3);

  camera.position.set(0, 0, state.baseDistance * state.zoom);
  camera.lookAt(0, -lift, 0);
  camera.updateProjectionMatrix();

  renderer.setSize(w, h, false);
  composer?.setSize(w, h);
}

function bindPointer() {
  const canvas = renderer.domElement;

  canvas.addEventListener('pointerdown', (e) => {
    state.dragging = true;
    state.lastX = e.clientX;
    state.lastY = e.clientY;
    state.idle = 0;
    canvas.setPointerCapture?.(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!state.dragging) return;
    const dx = e.clientX - state.lastX;
    const dy = e.clientY - state.lastY;
    state.lastX = e.clientX;
    state.lastY = e.clientY;
    state.targetRotY += dx * 0.006;
    state.targetRotX = Math.max(-0.32, Math.min(0.34, state.targetRotX + dy * 0.0022));
    state.idle = 0;
  });

  const end = () => { state.dragging = false; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', end);

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const next = state.zoom * (1 + Math.sign(e.deltaY) * 0.08);
    state.zoom = Math.min(1.5, Math.max(0.62, next));
    state.idle = 0;
  }, { passive: false });
}

/** 每帧：拖拽惯性 + 空闲自转 + 相机推拉。 */
export function updateCamera(dt) {
  if (!camera) return;

  state.rotY += (state.targetRotY - state.rotY) * Math.min(1, dt * 6);
  state.rotX += (state.targetRotX - state.rotX) * Math.min(1, dt * 6);

  if (!state.dragging) state.idle += dt;
  if (!state.reduced && !state.dragging && state.idle > 1.6) {
    state.targetRotY += dt * 0.12;
  }

  mainGroup.rotation.y = state.rotY;
  mainGroup.rotation.x = state.rotX;

  const wantZ = state.baseDistance * state.zoom;
  camera.position.z += (wantZ - camera.position.z) * Math.min(1, dt * 6);
  camera.lookAt(0, -(mainGroup.userData.lift || 0), 0);
}

export function draw() {
  if (!renderer) return;
  if (composer) composer.render();
  else renderer.render(scene, camera);
}

export function renderFrame(dt) {
  updateCamera(dt);
  draw();
}

export function disposeScene() {
  if (!renderer) return;
  composer?.dispose?.();
  scene.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        Object.values(m).forEach((v) => { if (v && v.isTexture) v.dispose(); });
        m.dispose();
      });
    }
  });
  renderer.dispose();
}
