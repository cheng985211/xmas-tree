/**
 * 10 套主题预设 —— 整个项目只有这一个渲染引擎，主题只是数据。
 *
 * 每个 preset 分三块：
 *   css    → 注入 :root 的 CSS 变量（背景、文字、按钮、字体气质）
 *   scene  → Three.js 的灯光 / 雾 / 辉光 / 相机曝光
 *   tree   → 树的形状、装饰物配比、顶星、粒子类型
 *
 * 新增一套风格 = 在数组里加一个对象，不需要碰任何渲染代码。
 */

const SANS = "'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif";
const SERIF_CN = "'Songti SC', 'Noto Serif SC', serif";
const DISPLAY_GOLD = "'Cinzel', 'Songti SC', serif";

/** 统一补齐缺省字段，写 preset 时可以只写和别的主题不一样的部分。 */
function preset(p) {
  return {
    ...p,
    scene: {
      ambient: 0.6,
      bloom: [0.55, 0.45, 0.62],
      key: [0xffcf88, 1200],
      rim: [0x5566ff, 700],
      inner: [0xffb038, 2.2],
      exposure: 2.1,
      fogDensity: 0.014,
      ...p.scene,
    },
    tree: {
      shape: 'cone',
      height: 24,
      radius: 8,
      count: 1400,
      dust: 1500,
      dustColor: 0xffeebb,
      star: { color: 0xffdd88, emissive: 0xffaa00, scale: 1, shape: 'star' },
      photoFrame: 0xd8b478,
      ...p.tree,
    },
  };
}

export const THEMES = [
  preset({
    id: 'gold',
    name: '鎏金奢华',
    sub: '黑金 · 香槟金 · 烟花',
    css: {
      bg1: '#05060a', bg2: '#120d06',
      glow: 'rgba(233, 185, 100, .22)', glow2: 'rgba(255, 190, 90, .10)',
      ink: '#f6ecdd', inkDim: 'rgba(246, 236, 221, .60)',
      accent: '#e8c07f', accent2: '#fff5e0', line: 'rgba(232, 192, 127, .26)',
      panel: 'rgba(14, 12, 9, .52)', panel2: 'rgba(22, 18, 12, .88)', modal: 'rgba(12, 10, 8, .94)',
      btnInk: '#17110a', frame: '#fdf8ee', frameInk: '#6b5b45',
      display: DISPLAY_GOLD, body: SERIF_CN, tracking: '.18em',
    },
    scene: {
      bg: 0x05060a, fogDensity: 0.013, exposure: 2.15, bloom: [0.58, 0.45, 0.6],
      ambient: 0.55, key: [0xffcf88, 1500], rim: [0x5566ff, 700], inner: [0xffb038, 2.6],
    },
    tree: {
      shape: 'cone', height: 24, radius: 7.6, count: 1400, dust: 1500,
      dustColor: 0xffeebb,
      star: { color: 0xffdd88, emissive: 0xffaa00, scale: 1, shape: 'star' },
      photoFrame: 0xd8b478,
      kinds: [
        { geo: 'box', color: 0x1a1207, weight: .16, metalness: .3, roughness: .85, scale: [.38, .8] },
        { geo: 'box', color: 0xd8a94a, weight: .32, metalness: 1, roughness: .18, emissive: 0x3a2400, scale: [.3, .62] },
        { geo: 'sphere', color: 0xe6bb63, weight: .24, metalness: 1, roughness: .1, emissive: 0x3a2400, scale: [.22, .42] },
        { geo: 'sphere', color: 0xffd27a, weight: .20, glow: true, scale: [.08, .16] },
        { geo: 'sphere', color: 0x8e1010, weight: .08, metalness: .3, roughness: .2, scale: [.18, .3] },
      ],
    },
    particles: { type: 'firework', color: '#ffd27a', density: 46 },
    snow: { enabled: true, color: '#fff3dc', intensity: .35 },
  }),

  preset({
    id: 'aurora',
    name: '冰蓝极光',
    sub: '冰蓝 · 银白 · 星尘',
    css: {
      bg1: '#020814', bg2: '#06182a',
      glow: 'rgba(120, 205, 255, .20)', glow2: 'rgba(80, 100, 255, .12)',
      ink: '#e8f6ff', inkDim: 'rgba(232, 246, 255, .58)',
      accent: '#8fd8ff', accent2: '#eafaff', line: 'rgba(143, 216, 255, .24)',
      panel: 'rgba(8, 20, 32, .5)', panel2: 'rgba(8, 22, 36, .88)', modal: 'rgba(5, 14, 24, .94)',
      btnInk: '#04121c', frame: '#f2fbff', frameInk: '#3c6379',
      display: DISPLAY_GOLD, body: SERIF_CN, tracking: '.2em',
    },
    scene: {
      bg: 0x030a14, fogDensity: 0.012, exposure: 1.95, bloom: [0.72, 0.5, 0.55],
      ambient: 0.62, key: [0x9fe4ff, 1100], rim: [0x5a5cff, 950], inner: [0x4fc8ff, 2.2],
    },
    tree: {
      shape: 'spiral', height: 22.5, radius: 8.2, count: 1320, dust: 1800,
      dustColor: 0xd6f4ff,
      star: { color: 0xe6faff, emissive: 0x6fd8ff, scale: .9, shape: 'snow' },
      photoFrame: 0x9fc4d8,
      kinds: [
        { geo: 'octa', color: 0xbfe9ff, weight: .34, metalness: .6, roughness: .12, emissive: 0x0a3a4a, scale: [.2, .48] },
        { geo: 'sphere', color: 0xe6f7ff, weight: .26, metalness: .9, roughness: .06, emissive: 0x123a4a, scale: [.16, .34] },
        { geo: 'sphere', color: 0xa9e6ff, weight: .22, glow: true, scale: [.08, .16] },
        { geo: 'box', color: 0x6f8ea6, weight: .18, metalness: .9, roughness: .35, scale: [.3, .6] },
      ],
    },
    particles: { type: 'stardust', color: '#bfe9ff', density: 62 },
    snow: { enabled: true, color: '#eaf9ff', intensity: .55 },
  }),

  preset({
    id: 'sweet',
    name: '粉色甜心',
    sub: '粉白 · 玫瑰金 · 爱心',
    css: {
      bg1: '#1b0712', bg2: '#34101f',
      glow: 'rgba(255, 150, 185, .22)', glow2: 'rgba(255, 200, 160, .10)',
      ink: '#ffeef3', inkDim: 'rgba(255, 238, 243, .62)',
      accent: '#ffb3c8', accent2: '#ffe6ee', line: 'rgba(255, 179, 200, .26)',
      panel: 'rgba(30, 10, 20, .5)', panel2: 'rgba(36, 14, 24, .88)', modal: 'rgba(24, 8, 16, .94)',
      btnInk: '#3a1320', frame: '#fff7f9', frameInk: '#a06776',
      display: "'Cormorant Garamond', 'Songti SC', serif", body: SERIF_CN, tracking: '.12em',
    },
    scene: {
      bg: 0x1a0810, fogDensity: 0.015, exposure: 2.0, bloom: [0.66, 0.52, 0.58],
      ambient: 0.72, key: [0xffc2d4, 1150], rim: [0xff9ec4, 800], inner: [0xffb0c8, 2.3],
    },
    tree: {
      shape: 'layered', height: 21.5, radius: 8.6, count: 1450, dust: 1300,
      dustColor: 0xffd9e4,
      star: { color: 0xffe3ec, emissive: 0xff7fa8, scale: .95, shape: 'star' },
      photoFrame: 0xf0c2cd,
      kinds: [
        { geo: 'sphere', color: 0x8e3a52, weight: .26, metalness: .25, roughness: .5, scale: [.24, .5] },
        { geo: 'sphere', color: 0xd98aa0, weight: .26, metalness: .7, roughness: .2, emissive: 0x30070f, scale: [.2, .4] },
        { geo: 'sphere', color: 0xffe9ee, weight: .24, glow: true, scale: [.1, .18] },
        { geo: 'box', color: 0xe8c39a, weight: .14, metalness: 1, roughness: .16, scale: [.24, .44] },
        { geo: 'octa', color: 0xffc8d6, weight: .10, metalness: .5, roughness: .1, scale: [.18, .32] },
      ],
    },
    particles: { type: 'heart', color: '#ffb3c8', density: 54 },
    snow: { enabled: true, color: '#ffeaf1', intensity: .28 },
  }),

  preset({
    id: 'nebula',
    name: '梦幻紫星河',
    sub: '深紫 · 星球 · 星云',
    css: {
      bg1: '#08030f', bg2: '#180a2c',
      glow: 'rgba(170, 130, 255, .22)', glow2: 'rgba(60, 200, 255, .10)',
      ink: '#efe6ff', inkDim: 'rgba(239, 230, 255, .58)',
      accent: '#c4a4ff', accent2: '#f0e6ff', line: 'rgba(196, 164, 255, .24)',
      panel: 'rgba(16, 9, 26, .5)', panel2: 'rgba(20, 12, 34, .88)', modal: 'rgba(11, 6, 20, .94)',
      btnInk: '#180a2c', frame: '#f6f0ff', frameInk: '#5f4a80',
      display: DISPLAY_GOLD, body: SERIF_CN, tracking: '.22em',
    },
    scene: {
      bg: 0x070310, fogDensity: 0.016, exposure: 2.05, bloom: [0.78, 0.55, 0.5],
      ambient: 0.5, key: [0xb08cff, 1250], rim: [0x39d2ff, 850], inner: [0x9a5cff, 2.4],
    },
    tree: {
      shape: 'crystal', height: 23, radius: 8, count: 1250, dust: 2000,
      dustColor: 0xe0d0ff,
      star: { color: 0xf2e8ff, emissive: 0x9a5cff, scale: 1.05, shape: 'orb' },
      photoFrame: 0x9d86c8,
      kinds: [
        { geo: 'box', color: 0x3a2360, weight: .34, metalness: .5, roughness: .35, scale: [.26, .62] },
        { geo: 'sphere', color: 0x9a7cff, weight: .26, metalness: .8, roughness: .12, emissive: 0x1a0840, scale: [.18, .4] },
        { geo: 'sphere', color: 0xd9c6ff, weight: .2, glow: true, scale: [.09, .17] },
        { geo: 'tetra', color: 0x4fd8ff, weight: .12, metalness: .4, roughness: .1, emissive: 0x06404a, scale: [.16, .3] },
        { geo: 'octa', color: 0xd0b8ff, weight: .08, metalness: .9, roughness: .08, scale: [.14, .26] },
      ],
    },
    particles: { type: 'planet', color: '#c4a4ff', density: 38 },
    snow: { enabled: true, color: '#e8dcff', intensity: .2 },
  }),

  preset({
    id: 'classic',
    name: '红绿经典',
    sub: '红绿金 · 雪夜 · 烟花',
    css: {
      bg1: '#04100a', bg2: '#0a1e10',
      glow: 'rgba(232, 200, 106, .18)', glow2: 'rgba(190, 30, 30, .12)',
      ink: '#f3f8e8', inkDim: 'rgba(243, 248, 232, .58)',
      accent: '#e8c86a', accent2: '#fff6d8', line: 'rgba(232, 200, 106, .24)',
      panel: 'rgba(6, 20, 12, .5)', panel2: 'rgba(8, 24, 14, .88)', modal: 'rgba(5, 16, 9, .94)',
      btnInk: '#10200f', frame: '#fffaf0', frameInk: '#4f5c3c',
      display: DISPLAY_GOLD, body: SERIF_CN, tracking: '.16em',
    },
    scene: {
      bg: 0x04100a, fogDensity: 0.014, exposure: 2.0, bloom: [0.52, 0.45, 0.62],
      ambient: 0.6, key: [0xffd98a, 1300], rim: [0x2f8f4f, 650], inner: [0xffe0a0, 2.4],
    },
    tree: {
      shape: 'cone', height: 23, radius: 8.6, count: 1600, dust: 1200,
      dustColor: 0xfff0c8,
      star: { color: 0xffe9a8, emissive: 0xffaa00, scale: 1, shape: 'star' },
      photoFrame: 0xe0c078,
      kinds: [
        { geo: 'box', color: 0x0f3d1c, weight: .34, metalness: .2, roughness: .8, scale: [.34, .7] },
        { geo: 'sphere', color: 0xc9a23e, weight: .22, metalness: 1, roughness: .14, emissive: 0x241800, scale: [.2, .4] },
        { geo: 'sphere', color: 0xb01212, weight: .16, metalness: .35, roughness: .18, emissive: 0x2a0000, scale: [.18, .34] },
        { geo: 'sphere', color: 0xffe0a0, weight: .18, glow: true, scale: [.09, .18] },
        { geo: 'tetra', color: 0xf2f6ea, weight: .10, metalness: .2, roughness: .4, scale: [.14, .26] },
      ],
    },
    particles: { type: 'firework', color: '#ffe9b0', density: 58 },
    snow: { enabled: true, color: '#ffffff', intensity: .6 },
  }),

  preset({
    id: 'cream',
    name: '奶油香槟',
    sub: '奶油白 · 浅金 · 光斑',
    css: {
      bg1: '#f8f2e7', bg2: '#efe3cf',
      glow: 'rgba(255, 255, 255, .85)', glow2: 'rgba(214, 176, 116, .22)',
      ink: '#3b2f22', inkDim: 'rgba(59, 47, 34, .58)',
      accent: '#a87c3e', accent2: '#d9b479', line: 'rgba(122, 94, 54, .24)',
      panel: 'rgba(255, 252, 246, .55)', panel2: 'rgba(255, 251, 243, .92)', modal: 'rgba(253, 248, 240, .97)',
      btnInk: '#fdf8ef', frame: '#ffffff', frameInk: '#8a7250',
      title1: '#8a5f24', title2: '#a87c3e', vignette: 'rgba(122, 90, 46, .16)',
      display: "'Cormorant Garamond', 'Cinzel', 'Songti SC', serif", body: SERIF_CN, tracking: '.1em',
    },
    scene: {
      bg: 0xf7f0e6, fogDensity: 0.011, exposure: 1.35, bloom: [0.32, 0.52, 0.86],
      ambient: 1.05, key: [0xfff2d0, 900], rim: [0xffd9a0, 600], inner: [0xffc880, 1.2],
    },
    tree: {
      shape: 'layered', height: 21.5, radius: 8.4, count: 1300, dust: 1100,
      dustColor: 0xf0dcb8,
      star: { color: 0xf7d79a, emissive: 0xb97c22, scale: .92, shape: 'star' },
      photoFrame: 0xd0ab74,
      kinds: [
        { geo: 'sphere', color: 0xcdb28c, weight: .28, metalness: .3, roughness: .55, scale: [.22, .5] },
        { geo: 'sphere', color: 0xa9762f, weight: .28, metalness: .95, roughness: .22, emissive: 0x2a1c08, scale: [.18, .36] },
        { geo: 'sphere', color: 0xf09a3c, weight: .20, glow: true, scale: [.09, .17] },
        { geo: 'box', color: 0xf3e4cb, weight: .13, metalness: .2, roughness: .5, scale: [.26, .5] },
        { geo: 'octa', color: 0xbb8b41, weight: .11, metalness: .9, roughness: .18, scale: [.14, .26] },
      ],
    },
    particles: { type: 'bokeh', color: '#d9b47a', density: 42 },
    snow: { enabled: true, color: '#ffffff', intensity: .22 },
  }),

  preset({
    id: 'blackgold',
    name: '黑金高级',
    sub: '纯黑 · 金属金 · 极简',
    css: {
      bg1: '#000000', bg2: '#050505',
      glow: 'rgba(198, 160, 96, .14)', glow2: 'rgba(198, 160, 96, .05)',
      ink: '#eae2d4', inkDim: 'rgba(234, 226, 212, .5)',
      accent: '#d8b479', accent2: '#f6e6c8', line: 'rgba(216, 180, 121, .2)',
      panel: 'rgba(10, 10, 10, .42)', panel2: 'rgba(12, 12, 12, .9)', modal: 'rgba(6, 6, 6, .96)',
      btnInk: '#0a0a0a', frame: '#faf7f1', frameInk: '#6b6154',
      display: DISPLAY_GOLD, body: SERIF_CN, tracking: '.3em',
    },
    scene: {
      bg: 0x000000, fogDensity: 0.012, exposure: 2.2, bloom: [0.6, 0.36, 0.7],
      ambient: 0.35, key: [0xffd9a0, 1500], rim: [0x223355, 450], inner: [0xffc070, 2.0],
    },
    tree: {
      shape: 'spire', height: 26, radius: 6.2, count: 820, dust: 900,
      dustColor: 0xf0d9b0,
      star: { color: 0xf6e6c8, emissive: 0xc9964a, scale: .82, shape: 'cross' },
      photoFrame: 0xc9a464,
      kinds: [
        { geo: 'sphere', color: 0xb08f5c, weight: .40, metalness: 1, roughness: .16, emissive: 0x1a1206, scale: [.14, .34] },
        { geo: 'sphere', color: 0xffe0a8, weight: .24, glow: true, scale: [.06, .12] },
        { geo: 'box', color: 0x2a241a, weight: .22, metalness: .9, roughness: .4, scale: [.18, .4] },
        { geo: 'octa', color: 0xf2d8a8, weight: .14, metalness: 1, roughness: .1, scale: [.1, .2] },
      ],
    },
    particles: { type: 'firework', color: '#f0d19a', density: 30 },
    snow: { enabled: false, color: '#ffffff', intensity: 0 },
  }),

  preset({
    id: 'forest',
    name: '森林绿自然',
    sub: '墨绿 · 松木 · 萤火虫',
    css: {
      bg1: '#04120c', bg2: '#0b1d12',
      glow: 'rgba(190, 220, 140, .18)', glow2: 'rgba(255, 190, 100, .10)',
      ink: '#eef7e4', inkDim: 'rgba(238, 247, 228, .58)',
      accent: '#cfe3a0', accent2: '#f2ffd9', line: 'rgba(207, 227, 160, .22)',
      panel: 'rgba(6, 20, 13, .5)', panel2: 'rgba(8, 24, 15, .88)', modal: 'rgba(5, 16, 10, .94)',
      btnInk: '#10200f', frame: '#f7f2e4', frameInk: '#4d5c3a',
      display: "'Cormorant Garamond', 'Songti SC', serif", body: SERIF_CN, tracking: '.14em',
    },
    scene: {
      bg: 0x04120c, fogDensity: 0.018, exposure: 1.92, bloom: [0.42, 0.5, 0.7],
      ambient: 0.55, key: [0xdff0b0, 950], rim: [0x2f7a4a, 700], inner: [0xffcf7a, 1.8],
    },
    tree: {
      shape: 'layered', height: 24, radius: 9.2, count: 1550, dust: 1100,
      dustColor: 0xe8ffb8,
      star: { color: 0xfff4cf, emissive: 0xffc04a, scale: .95, shape: 'star' },
      photoFrame: 0xb9a878,
      kinds: [
        { geo: 'box', color: 0x123a22, weight: .32, metalness: .1, roughness: .9, scale: [.34, .72] },
        { geo: 'cone', color: 0x1d5231, weight: .28, metalness: .08, roughness: .85, scale: [.3, .62] },
        { geo: 'sphere', color: 0xffcf7a, weight: .18, glow: true, scale: [.08, .16] },
        { geo: 'sphere', color: 0x5a3a22, weight: .12, metalness: .3, roughness: .7, scale: [.16, .3] },
        { geo: 'tetra', color: 0xd8e8b0, weight: .10, metalness: .2, roughness: .5, scale: [.12, .24] },
      ],
    },
    particles: { type: 'firefly', color: '#d7ff9a', density: 34 },
    snow: { enabled: true, color: '#eafff0', intensity: .2 },
  }),

  preset({
    id: 'silver',
    name: '银白极简',
    sub: '白 · 银 · 极简留白',
    css: {
      bg1: '#f4f6f8', bg2: '#e6ebf0',
      glow: 'rgba(255, 255, 255, .9)', glow2: 'rgba(150, 180, 205, .18)',
      ink: '#2b323a', inkDim: 'rgba(43, 50, 58, .55)',
      accent: '#7d8b99', accent2: '#aebac6', line: 'rgba(90, 106, 120, .22)',
      panel: 'rgba(255, 255, 255, .58)', panel2: 'rgba(255, 255, 255, .94)', modal: 'rgba(252, 253, 254, .97)',
      btnInk: '#ffffff', frame: '#ffffff', frameInk: '#7a8794',
      title1: '#3d4b58', title2: '#6b7d8c', vignette: 'rgba(70, 92, 110, .14)',
      display: "'Cormorant Garamond', 'Cinzel', 'Songti SC', serif", body: SANS, tracking: '.24em',
    },
    scene: {
      bg: 0xeef1f4, fogDensity: 0.01, exposure: 1.3, bloom: [0.3, 0.5, 0.88],
      ambient: 1.1, key: [0xffffff, 850], rim: [0xbfd8e8, 550], inner: [0xbfe6ff, 1.1],
    },
    tree: {
      shape: 'crystal', height: 22.5, radius: 6.6, count: 980, dust: 900,
      dustColor: 0xffffff,
      star: { color: 0xe8f2fb, emissive: 0x6f9cbd, scale: .8, shape: 'snow' },
      photoFrame: 0xc2ccd6,
      kinds: [
        { geo: 'sphere', color: 0xdbe4ec, weight: .32, metalness: .15, roughness: .3, scale: [.16, .38] },
        { geo: 'sphere', color: 0x8fa2b4, weight: .30, metalness: 1, roughness: .12, scale: [.14, .3] },
        { geo: 'sphere', color: 0x7cc4f0, weight: .20, glow: true, scale: [.07, .14] },
        { geo: 'octa', color: 0xb9d3e6, weight: .18, metalness: .6, roughness: .08, scale: [.1, .22] },
      ],
    },
    particles: { type: 'snowflake', color: '#ffffff', density: 40 },
    snow: { enabled: true, color: '#ffffff', intensity: .7 },
  }),

  preset({
    id: 'cyber',
    name: '赛博霓虹',
    sub: '深蓝黑 · 霓虹粉蓝 · 光轨',
    css: {
      bg1: '#03040f', bg2: '#0a0a22',
      glow: 'rgba(80, 230, 255, .16)', glow2: 'rgba(255, 70, 200, .14)',
      ink: '#eaf6ff', inkDim: 'rgba(234, 246, 255, .55)',
      accent: '#4ff0ff', accent2: '#ff7ad9', line: 'rgba(79, 240, 255, .26)',
      panel: 'rgba(6, 8, 24, .52)', panel2: 'rgba(8, 10, 30, .9)', modal: 'rgba(4, 6, 18, .95)',
      btnInk: '#03121a', frame: '#0e1830', frameInk: '#7de9ff',
      display: "'Cinzel', 'Songti SC', serif", body: SANS, tracking: '.2em',
    },
    scene: {
      bg: 0x03040c, fogDensity: 0.02, exposure: 2.1, bloom: [0.95, 0.6, 0.5],
      ambient: 0.4, key: [0x35e6ff, 1300], rim: [0xff3fa0, 1100], inner: [0xff3fa0, 2.4],
    },
    tree: {
      shape: 'spiral', height: 23, radius: 7.4, count: 1520, dust: 1600,
      dustColor: 0x7df0ff,
      star: { color: 0xff7ad9, emissive: 0xff2fa0, scale: 1, shape: 'cross' },
      photoFrame: 0x2a4a6a,
      kinds: [
        { geo: 'box', color: 0x12203a, weight: .30, metalness: .9, roughness: .25, scale: [.24, .55] },
        { geo: 'box', color: 0xff3fa0, weight: .18, glow: true, scale: [.08, .16] },
        { geo: 'box', color: 0x35e6ff, weight: .18, glow: true, scale: [.08, .16] },
        { geo: 'sphere', color: 0x6a7fa8, weight: .2, metalness: 1, roughness: .1, emissive: 0x0a1a3a, scale: [.14, .3] },
        { geo: 'tetra', color: 0x9df6ff, weight: .14, metalness: .8, roughness: .05, scale: [.1, .2] },
      ],
    },
    particles: { type: 'neon', color: '#4ff0ff', density: 52 },
    snow: { enabled: false, color: '#9df6ff', intensity: 0 },
  }),
];

export const THEME_MAP = Object.fromEntries(THEMES.map((t) => [t.id, t]));

export const DEFAULT_THEME_ID = 'gold';

export function getTheme(id) {
  return THEME_MAP[id] || THEME_MAP[DEFAULT_THEME_ID];
}

/** 把主题的 css 段写进 :root，顺便在 body 上标 data-theme 方便调试。 */
/**
 * 把主题写进 CSS 变量。
 * custom（可选）用来局部覆盖主题色：谁填了就用谁的，没填就跟随主题，
 * 这样「选一套预设 + 微调两三个颜色」不用新增 preset。
 */
export function applyTheme(theme, custom = {}, root = document.documentElement) {
  const c = theme.css;
  const pick = (key) => (custom && custom[key]) || '';

  const accent = pick('accent') || c.accent;
  const accent2 = pick('accent2') || c.accent2;
  const bg1 = pick('bg1') || c.bg1;
  const bg2 = pick('bg2') || c.bg2;
  const ink = pick('ink') || c.ink;

  const vars = {
    '--c-bg1': bg1,
    '--c-bg2': bg2,
    '--c-glow': c.glow,
    '--c-glow2': c.glow2 || 'transparent',
    '--c-ink': ink,
    '--c-ink-dim': c.inkDim,
    '--c-accent': accent,
    '--c-accent2': accent2,
    '--c-line': c.line,
    '--c-panel': c.panel,
    '--c-panel-2': c.panel2,
    '--c-modal': c.modal,
    '--c-btn-ink': c.btnInk,
    '--c-frame': c.frame,
    '--c-frame-ink': c.frameInk,
    '--font-display': c.display,
    '--font-body': c.body,
    '--tracking-title': c.tracking,
    // 浅色主题需要「暗标题 + 浅边缘」：金渐变在奶油底上会糊成一片
    // 玩家自定义了主色/高光色时，标题跟着一起走，否则会出现「按钮换色、标题还是旧金色」
    '--c-title1': pick('accent2') || c.title1 || c.accent2,
    '--c-title2': pick('accent') || c.title2 || c.accent,
    '--c-vignette': c.vignette || 'rgba(0, 0, 0, .42)',
  };
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  document.body.dataset.theme = theme.id;
  document.body.dataset.light = luminanceOf(bg1) > 0.62 ? 'true' : 'false';
}

function luminanceOf(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}
