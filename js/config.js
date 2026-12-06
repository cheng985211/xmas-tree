/**
 * 配置模型：默认值 → 深合并 → 逐字段校验 → 解析资源路径。
 *
 * 设计原则：配置里任何一个字段写错、缺失、类型不对，都不能让页面白屏。
 * 全部回落到默认值，页面永远能开。
 */
import { THEMES, getTheme } from './themes.js';

export const PARTICLE_TYPES = [
  'firework', 'heart', 'planet', 'stardust', 'bokeh', 'firefly', 'neon', 'snowflake',
];

export const TRIGGERS = ['gift', 'tree', 'star'];

function thisYearsChristmas() {
  const now = new Date();
  const y = now.getMonth() === 11 && now.getDate() > 25 ? now.getFullYear() + 1 : now.getFullYear();
  // 用本地时区构造，再交给 Date 自己算偏移，避免手写 +08:00 在别的时区出错
  return new Date(y, 11, 25, 0, 0, 0);
}

export function defaultTargetISO() {
  return thisYearsChristmas().toISOString();
}

export const DEFAULT_CONFIG = {
  meta: { orderId: 'demo-001', siteTitle: 'Merry Christmas' },
  theme: 'gold',
  couple: {
    names: ['小明', '小红'],
    to: '亲爱的你',
    message: '圣诞快乐，愿每年的今天，我们都能一起看雪。',
    signature: '爱你的小明',
    date: '2026-12-25',
  },
  photos: {
    hero: 'assets/photos/hero.webp',
    gallery: [
      'assets/photos/01.webp',
      'assets/photos/02.webp',
      'assets/photos/03.webp',
    ],
    surprise: ['assets/photos/surprise-01.webp', 'assets/photos/surprise-02.webp'],
  },
  // 3D 场景的背景：留空 = 用主题自带的渐变/底色
  background: {
    image: '',      // assets/background/bg.webp
    blur: 0.18,     // 0~1，画面越虚，树越跳出来
    dim: 0.3,       // 0~0.9，压暗一层，保证文字可读
  },
  // 自定义配色：留空 = 跟随主题；填了就覆盖该主题对应的颜色
  custom: {
    accent: '',     // 主色（按钮、星星、强调）
    accent2: '',    // 高光色（标题渐变、数字）
    bg1: '',        // 背景上
    bg2: '',        // 背景下
    ink: '',        // 正文文字色
  },
  music: { src: 'assets/music/bgm.mp3', title: '我们的歌', autoplay: false },
  countdown: { target: '', title: '距离圣诞还有', enabled: true },
  effects: {
    snow: { enabled: true, intensity: 0.6 },
    particles: { enabled: true, type: 'firework', color: '#ffd27a', density: 46 },
  },
  surprise: { enabled: true, trigger: 'gift', title: '给你的惊喜', note: '', foot: '' },
};

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

function deepMerge(base, patch) {
  if (!isObj(patch)) return base;
  const out = Array.isArray(base) ? base.slice() : { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || v === null) continue;
    out[k] = isObj(v) && isObj(base?.[k]) ? deepMerge(base[k], v) : v;
  }
  return out;
}

function cleanStr(v, fallback, max = 400) {
  if (typeof v !== 'string') return fallback;
  const s = v.replace(/\r\n/g, '\n').trim();
  return s ? s.slice(0, max) : fallback;
}

function cleanBool(v, fallback) {
  if (typeof v === 'boolean') return v;
  if (v === 'true') return true;
  if (v === 'false') return false;
  return fallback;
}

function clampNum(v, min, max, fallback) {
  const n = typeof v === 'number' ? v : parseFloat(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function cleanList(v, max, maxLen = 400) {
  const arr = Array.isArray(v) ? v : (typeof v === 'string' && v.trim() ? [v] : []);
  return arr
    .filter((s) => typeof s === 'string')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, max)
    .map((s) => s.slice(0, maxLen));
}

function hexColor(v, fallback) {
  return typeof v === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v.trim()) ? v.trim() : fallback;
}

/**
 * 资源路径：既要能接普通相对路径，也要能接「单文件版」里那种几 MB 的 data URL。
 * 普通路径压到 600 字符足够；data: 单独放行，否则会被截断成一张坏图。
 */
const MAX_DATA_URL = 16 * 1024 * 1024;

function cleanPath(v, fallback = '') {
  if (typeof v !== 'string') return fallback;
  const s = v.trim();
  if (!s) return fallback;
  if (/^data:/i.test(s)) return s.slice(0, MAX_DATA_URL);
  return s.slice(0, 600);
}

function cleanPathList(v, max) {
  const arr = Array.isArray(v) ? v : (typeof v === 'string' && v.trim() ? [v] : []);
  return arr.filter((s) => typeof s === 'string' && s.trim()).slice(0, max).map((s) => cleanPath(s));
}

/** 允许为空的自定义颜色：空字符串 = 不覆盖，交给主题 */
function hexColorOr(v) {
  return typeof v === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v.trim()) ? v.trim() : '';
}

export function slugify(v, fallback = 'client-001') {
  const s = String(v || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return s || fallback;
}

/** 合并 + 校验，返回一份完整、可安全渲染的配置。 */
export function normalizeConfig(raw) {
  const merged = deepMerge(DEFAULT_CONFIG, raw && typeof raw === 'object' ? raw : {});
  const theme = getTheme(merged.theme);
  const cf = merged.couple || {};
  const ph = merged.photos || {};
  const mu = merged.music || {};
  const cd = merged.countdown || {};
  const ef = merged.effects || {};
  const sn = ef.snow || {};
  const pt = ef.particles || {};
  const sp = merged.surprise || {};
  const meta = merged.meta || {};
  const bg = merged.background || {};
  const cu = merged.custom || {};

  let names = cf.names;
  if (typeof names === 'string') names = names.split(/[&＆,，、/]|和/);
  names = cleanList(names, 2, 24).map((n) => n.replace(/\s+/g, ' '));
  if (names.length === 0) names = DEFAULT_CONFIG.couple.names.slice();

  // 倒计时：非法日期一律回落到「今年/明年的 12 月 25 日零点」
  let target = '';
  if (typeof cd.target === 'string' && cd.target.trim()) {
    const t = new Date(cd.target.trim());
    if (!Number.isNaN(t.getTime())) target = t.toISOString();
  }
  if (!target) target = defaultTargetISO();

  const types = PARTICLE_TYPES.includes(pt.type) ? pt.type : theme.particles.type;

  return {
    meta: {
      orderId: slugify(meta.orderId, DEFAULT_CONFIG.meta.orderId),
      siteTitle: cleanStr(meta.siteTitle, DEFAULT_CONFIG.meta.siteTitle, 60),
      description: cleanStr(meta.description, '', 140),
      allowThemeSwitch: cleanBool(meta.allowThemeSwitch, true),
      showSignature: cleanBool(meta.showSignature, true),
    },
    theme: theme.id,
    couple: {
      names,
      to: cleanStr(cf.to, DEFAULT_CONFIG.couple.to, 40),
      message: cleanStr(cf.message, DEFAULT_CONFIG.couple.message, 300),
      signature: cleanStr(cf.signature, DEFAULT_CONFIG.couple.signature, 60),
      date: cleanStr(cf.date, DEFAULT_CONFIG.couple.date, 40),
    },
    photos: {
      hero: cleanPath(ph.hero, DEFAULT_CONFIG.photos.hero),
      gallery: cleanPathList(ph.gallery, 12),
      surprise: cleanPathList(ph.surprise, 12),
    },
    music: {
      src: cleanPath(mu.src, ''),
      title: cleanStr(mu.title, '背景音乐', 40),
      autoplay: cleanBool(mu.autoplay, false),
      volume: clampNum(mu.volume, 0, 1, 0.7),
    },
    background: {
      image: cleanPath(bg.image, ''),
      blur: clampNum(bg.blur, 0, 1, 0.18),
      dim: clampNum(bg.dim, 0, 0.9, 0.3),
    },
    custom: {
      accent: hexColorOr(cu.accent),
      accent2: hexColorOr(cu.accent2),
      bg1: hexColorOr(cu.bg1),
      bg2: hexColorOr(cu.bg2),
      ink: hexColorOr(cu.ink),
    },
    countdown: {
      enabled: cleanBool(cd.enabled, true),
      target,
      title: cleanStr(cd.title, '距离圣诞还有', 30),
    },
    effects: {
      snow: {
        enabled: cleanBool(sn.enabled, true),
        intensity: clampNum(sn.intensity, 0, 1, 0.5),
      },
      particles: {
        enabled: cleanBool(pt.enabled, true),
        type: types,
        color: hexColor(pt.color, theme.particles.color),
        density: Math.round(clampNum(pt.density, 0, 120, 50)),
      },
    },
    surprise: {
      enabled: cleanBool(sp.enabled, true) && cleanPathList(ph.surprise, 12).length > 0,
      trigger: TRIGGERS.includes(sp.trigger) ? sp.trigger : 'gift',
      title: cleanStr(sp.title, '给你的惊喜', 40),
      note: cleanStr(sp.note, '', 300),
      foot: cleanStr(sp.foot, '', 80),
    },
  };
}

/**
 * 把配置里的相对路径变成可用 URL。
 * baseUrl 是 config.json 所在目录 —— 这样 orders/client-002/config.json
 * 里的 assets/xx.webp 会正确指向 orders/client-002/assets/xx.webp，
 * 而不是站点根目录。GitHub Pages 的子路径部署也因此天然成立。
 */
export function resolveAssets(config, baseUrl, previewAssets = null) {
  const abs = (p) => {
    if (!p) return '';
    if (previewAssets && previewAssets[p]) return previewAssets[p];
    if (/^(https?:|data:|blob:)/i.test(p)) return p;
    try {
      return new URL(p.replace(/^\.?\//, ''), baseUrl).href;
    } catch {
      return p;
    }
  };
  return {
    ...config,
    photos: {
      hero: abs(config.photos.hero),
      gallery: config.photos.gallery.map(abs),
      surprise: config.photos.surprise.map(abs),
    },
    music: { ...config.music, src: abs(config.music.src) },
    background: { ...config.background, image: abs(config.background.image) },
  };
}

/** 2026-12-25 → 2026.12.25，只为了排版好看 */
export function displayDate(v) {
  if (!v) return '';
  const m = String(v).match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
  if (!m) return v;
  return `${m[1]}.${String(m[2]).padStart(2, '0')}.${String(m[3]).padStart(2, '0')}`;
}

export { THEMES };
