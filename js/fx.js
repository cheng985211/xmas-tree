/**
 * 2D 特效层：飘雪、氛围粒子（爱心 / 星球 / 星尘 / 光斑 / 萤火 / 霓虹 / 冰晶）、烟花爆点。
 *
 * 为什么不放在 Three.js 里？
 *   - 雪和爱心是纯装饰，独立 Canvas 2D 比 3D 粒子便宜得多；
 *   - WebGL 挂了（老设备 / 驱动问题）它们还能照常工作，页面不至于全死；
 *   - 透明度和混合模式用 2D 更好控制，也更像贺卡。
 */

const GLOW_CACHE = new Map();

function glowSprite(color) {
  if (GLOW_CACHE.has(color)) return GLOW_CACHE.get(color);
  const size = 64;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, color);
  g.addColorStop(0.35, color);
  g.addColorStop(1, 'transparent');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  ctx.fill();
  GLOW_CACHE.set(color, c);
  return c;
}

function heartPath(ctx, x, y, s, rot) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(s / 16, s / 16);
  ctx.beginPath();
  ctx.moveTo(0, 5);
  ctx.bezierCurveTo(-9, -3, -8, -12, 0, -6);
  ctx.bezierCurveTo(8, -12, 9, -3, 0, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function starPath(ctx, x, y, s, points = 4) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? s : s * 0.26;
    const a = (i * Math.PI) / points - Math.PI / 2;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function snowflakePath(ctx, x, y, s) {
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3;
    ctx.moveTo(x - Math.cos(a) * s, y - Math.sin(a) * s);
    ctx.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s);
  }
  ctx.stroke();
}

export function createFx(canvas) {
  const ctx = canvas.getContext('2d', { alpha: true });
  let W = 0;
  let H = 0;
  let dpr = 1;

  let snow = [];
  let ambient = [];
  let bursts = [];
  let raf = 0;
  let running = false;
  let last = 0;
  let elapsed = 0;

  let theme = null;
  let effects = { snow: { enabled: false, intensity: 0 }, particles: { enabled: false, type: 'firework', color: '#fff', density: 0 } };
  let factor = 1;
  let reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    W = Math.max(1, rect.width);
    H = Math.max(1, rect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    build();
  }

  function snowCount() {
    if (!effects.snow?.enabled) return 0;
    return Math.round(170 * effects.snow.intensity * factor);
  }

  function build() {
    const n = snowCount();
    snow = Array.from({ length: n }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: 0.7 + Math.random() * 2.1,
      vy: 12 + Math.random() * 34,
      sway: 8 + Math.random() * 22,
      phase: Math.random() * Math.PI * 2,
      a: 0.22 + Math.random() * 0.55,
    }));

    const density = effects.particles?.enabled ? effects.particles.density : 0;
    const m = Math.round(density * 0.4 * factor);
    ambient = Array.from({ length: m }, () => spawnAmbient(true));
    bursts = [];
  }

  function spawnAmbient(anywhere = false) {
    const type = effects.particles?.type || 'star';
    const color = effects.particles?.color || '#ffffff';
    const fromSide = Math.random() < 0.5;
    // 桌面端左侧是文案区，粒子只在右半屏出生，避免糊在字上
    const minX = W > 900 ? W * 0.34 : 0;
    return {
      type,
      color,
      x: fromSide ? minX + Math.random() * (W - minX) : (Math.random() < 0.5 ? minX - 20 : W + 20),
      y: anywhere ? Math.random() * H : H + 20,
      vx: (Math.random() - 0.5) * 10,
      vy: -8 - Math.random() * 22,
      size: 2.2 + Math.random() * 4.6,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.6,
      life: 0,
      maxLife: 9 + Math.random() * 12,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.2 + Math.random() * 0.38,
    };
  }

  function drawSnow(dt) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const f of snow) {
      if (!reduced) {
        f.y += f.vy * dt;
        f.x += Math.sin(elapsed * 0.7 + f.phase) * f.sway * dt;
        if (f.y > H + 6) { f.y = -6; f.x = Math.random() * W; }
        if (f.x < -10) f.x = W + 10;
        if (f.x > W + 10) f.x = -10;
      }
      ctx.globalAlpha = f.a;
      ctx.fillStyle = effects.snow?.color || '#ffffff';
      if (f.r > 1.7) {
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = 0.9;
        snowflakePath(ctx, f.x, f.y, f.r);
      } else {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawAmbient(dt) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < ambient.length; i++) {
      const p = ambient[i];
      if (!reduced) {
        p.life += dt;
        p.x += p.vx * dt + Math.sin(elapsed * 0.5 + p.phase) * 6 * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        if (p.life > p.maxLife || p.y < -40 || p.x < -60 || p.x > W + 60) {
          ambient[i] = spawnAmbient();
          continue;
        }
      }

      const fade = Math.min(1, p.life * 1.6) * Math.min(1, (p.maxLife - p.life) / 2.5);
      ctx.globalAlpha = Math.max(0, p.alpha * fade);

      switch (p.type) {
        case 'heart':
          ctx.fillStyle = p.color;
          heartPath(ctx, p.x, p.y, p.size * 1.5, p.rot * 0.3);
          break;
        case 'planet': {
          const r = p.size * 0.6;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1;
          ctx.globalAlpha *= 0.7;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, r * 1.9, r * 0.5, p.rot * 0.4, 0, Math.PI * 2);
          ctx.stroke();
          break;
        }
        case 'firefly':
          ctx.drawImage(glowSprite(p.color), p.x - p.size * 1.6, p.y - p.size * 1.6, p.size * 3.2, p.size * 3.2);
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.7, p.size * 0.12), 0, Math.PI * 2);
          ctx.fill();
          break;
        case 'bokeh':
          ctx.globalAlpha *= 0.55;
          ctx.drawImage(glowSprite(p.color), p.x - p.size * 2.4, p.y - p.size * 2.4, p.size * 4.8, p.size * 4.8);
          break;
        case 'neon':
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x - p.size * 0.5, p.y - 0.8, p.size, 1.6);
          ctx.drawImage(glowSprite(p.color), p.x - p.size, p.y - p.size, p.size * 2, p.size * 2);
          break;
        case 'stardust':
          ctx.drawImage(glowSprite(p.color), p.x - p.size, p.y - p.size, p.size * 2, p.size * 2);
          break;
        case 'snowflake':
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1;
          snowflakePath(ctx, p.x, p.y, p.size * 0.7);
          break;
        default:
          ctx.fillStyle = p.color;
          starPath(ctx, p.x, p.y, p.size * 0.7, 4);
      }
    }
    ctx.restore();
  }

  function drawBursts(dt) {
    if (!bursts.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.life += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vx *= 0.985;
      b.vy = b.vy * 0.985 + 26 * dt;

      const k = 1 - b.life / b.maxLife;
      if (k <= 0) { bursts.splice(i, 1); continue; }

      ctx.globalAlpha = Math.max(0, k) * b.alpha;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.size * (0.4 + k * 0.8), 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha *= 0.35;
      ctx.drawImage(glowSprite(b.color), b.x - b.size * 3, b.y - b.size * 3, b.size * 6, b.size * 6);
    }
    ctx.restore();
  }

  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    elapsed += dt;

    ctx.clearRect(0, 0, W, H);
    drawSnow(dt);
    drawAmbient(dt);
    drawBursts(dt);
  }

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  /** 在屏幕坐标炸一朵烟花 */
  function burst(x, y, opts = {}) {
    if (reduced && !opts.force) return;
    const color = opts.color || effects.particles?.color || '#ffe0a0';
    const count = Math.min(180, Math.round((opts.count || 46) * factor));
    const power = opts.power || 160;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = power * (0.35 + Math.random() * 0.75);
      bursts.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 30,
        size: 1.2 + Math.random() * 2.2,
        color: Math.random() < 0.75 ? color : '#ffffff',
        life: 0,
        maxLife: 0.7 + Math.random() * 0.9,
        alpha: 0.65 + Math.random() * 0.35,
      });
    }
    // 顶多留 600 个，防止连点把帧率打穿
    if (bursts.length > 600) bursts.splice(0, bursts.length - 600);
  }

  function setTheme(next) {
    theme = next;
    if (theme?.snow) {
      // 主题给的是「默认值」，config 里显式写了就以 config 为准（在 setEffects 里覆盖）
    }
  }

  function setEffects(next) {
    effects = next;
    build();
  }

  function setQuality(f) {
    factor = f;
    build();
  }

  resize();
  window.addEventListener('resize', resize);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else start();
  });

  return {
    start, stop, resize, burst, setTheme, setEffects, setQuality,
    get canvas() { return canvas; },
  };
}
