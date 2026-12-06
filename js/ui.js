/**
 * 页面 UI 层：把配置写进 DOM、管弹层、管按钮状态、管键盘。
 * 所有 DOM 查询集中在这里，渲染模块（scene/tree/photos/fx）不碰页面结构。
 */
import { THEMES, applyTheme } from './themes.js';
import { displayDate } from './config.js';

const $ = (id) => document.getElementById(id);

function safeShow(dialog) {
  if (!dialog) return;
  if (typeof dialog.showModal === 'function') {
    if (!dialog.open) dialog.showModal();
  } else {
    dialog.setAttribute('open', '');
  }
}

function safeClose(dialog) {
  if (!dialog) return;
  if (typeof dialog.close === 'function') dialog.close();
  else dialog.removeAttribute('open');
}

export function createUI(opts) {
  const { config, theme, music, onTheme, onTreeTap, onStarTap, getStarScreen } = opts;
  let activeTheme = theme;

  const el = {
    loader: $('loader'),
    siteTitle: $('site-title'),
    hero: $('hero'),
    polaroid: $('polaroid'),
    heroImg: $('hero-img'),
    heroEmpty: $('hero-empty'),
    heroCap: $('hero-cap'),
    toLine: $('to-line'),
    names: $('names'),
    message: $('message'),
    signature: $('signature'),
    date: $('date-line'),
    countdown: $('countdown'),
    cdTitle: $('cd-title'),
    cdD: $('cd-d'), cdH: $('cd-h'), cdM: $('cd-m'), cdS: $('cd-s'),
    cdDone: $('cd-done'),
    giftBtn: $('gift-btn'),
    giftLabel: $('gift-label'),
    galleryBtn: $('gallery-btn'),
    musicBtn: $('music-btn'),
    musicText: document.querySelector('#music-btn .pill-text'),
    themeBtn: $('theme-btn'),
    themePanel: $('theme-panel'),
    tpGrid: $('tp-grid'),
    tpClose: $('tp-close'),
    shareBtn: $('share-btn'),
    galleryModal: $('gallery-modal'),
    galleryGrid: $('gallery-grid'),
    surpriseModal: $('surprise-modal'),
    surpriseTitle: $('surprise-title'),
    surpriseNote: $('surprise-note'),
    surpriseGrid: $('surprise-grid'),
    surpriseFoot: $('surprise-foot'),
    lightbox: $('lightbox'),
    lbImg: $('lb-img'),
    lbCap: $('lb-cap'),
    toast: $('toast'),
    hint: $('hint'),
    canvas: $('webgl'),
  };

  let current = null;
  let toastTimer = 0;

  /* ---------------- 主题面板 ---------------- */
  function buildThemePanel() {
    if (!el.tpGrid) return;
    el.tpGrid.innerHTML = '';
    THEMES.forEach((t) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tp-item';
      btn.dataset.id = t.id;
      btn.setAttribute('aria-pressed', String(t.id === activeTheme.id));
      btn.innerHTML =
        `<span class="tp-swatch" style="background:linear-gradient(135deg, ${t.css.accent}, ${t.css.bg2} 70%, ${t.css.accent2})"></span>` +
        `<span><span class="tp-name">${t.name}</span><span class="tp-sub">${t.sub}</span></span>`;
      btn.addEventListener('click', () => {
        onTheme?.(t.id);
        el.tpGrid.querySelectorAll('.tp-item').forEach((b) => {
          b.setAttribute('aria-pressed', String(b.dataset.id === t.id));
        });
      });
      el.tpGrid.appendChild(btn);
    });
  }

  function toggleThemePanel(force) {
    const open = force ?? el.themePanel.hidden;
    el.themePanel.hidden = !open;
    el.themeBtn.setAttribute('aria-expanded', String(open));
  }

  /* ---------------- 文案 ---------------- */
  function renderCopy(cfg) {
    document.title = cfg.meta.siteTitle || 'Merry Christmas';
    el.siteTitle.textContent = cfg.meta.siteTitle || 'Merry Christmas';

    const [a, b] = cfg.couple.names;
    el.names.innerHTML = b
      ? `${escapeHTML(a)}<span class="amp">&amp;</span>${escapeHTML(b)}`
      : escapeHTML(a || '');

    el.toLine.textContent = cfg.couple.to ? `致 ${cfg.couple.to}` : '';
    el.message.textContent = cfg.couple.message || '';
    el.signature.textContent = cfg.meta.showSignature ? (cfg.couple.signature || '') : '';
    el.signature.hidden = !cfg.meta.showSignature || !cfg.couple.signature;
    el.date.textContent = displayDate(cfg.couple.date);
    el.date.hidden = !cfg.couple.date;

    el.hint.textContent = '拖动旋转 · 点击圣诞树 · 滚轮缩放';
  }

  function escapeHTML(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /* ---------------- 主图 ---------------- */
  function renderHero(cfg) {
    const src = cfg.photos.hero;
    const img = el.heroImg;
    el.polaroid.classList.remove('is-empty');
    img.classList.remove('is-loaded');

    if (!src) {
      el.polaroid.classList.add('is-empty');
      img.removeAttribute('src');
    } else if (img.getAttribute('src') !== src) {
      img.src = src;
      img.onload = () => img.classList.add('is-loaded');
      img.onerror = () => {
        el.polaroid.classList.add('is-empty');
        console.info('[xmas] 主图缺失，已用占位');
      };
    } else {
      img.classList.add('is-loaded');
    }

    const names = cfg.couple.names.join(' & ');
    el.heroCap.textContent = names && cfg.couple.date ? `${names} · ${displayDate(cfg.couple.date)}` : names;
  }

  /* ---------------- 相册 / 惊喜 ---------------- */
  function renderGallery(cfg) {
    const list = cfg.photos.gallery;
    if (!list.length) {
      el.galleryGrid.className = 'gallery gallery-empty';
      el.galleryGrid.textContent = '还没有放照片，用编辑器上传几张就会出现在这里。';
      el.galleryBtn.hidden = true;
      return;
    }
    el.galleryBtn.hidden = false;
    el.galleryGrid.className = 'gallery';
    el.galleryGrid.innerHTML = '';
    list.forEach((src, i) => {
      const img = document.createElement('img');
      img.src = src;
      img.alt = `照片 ${i + 1}`;
      img.loading = 'lazy';
      img.addEventListener('click', () => openLightbox(src, `照片 ${i + 1}`));
      img.addEventListener('error', () => img.remove());
      el.galleryGrid.appendChild(img);
    });
  }

  function renderSurprise(cfg) {
    const enabled = cfg.surprise.enabled && cfg.photos.surprise.length > 0;
    el.giftBtn.hidden = !enabled;
    el.giftLabel.textContent = '打开惊喜';
    el.surpriseTitle.textContent = cfg.surprise.title || '给你的惊喜';
    el.surpriseNote.textContent = cfg.surprise.note || '';
    el.surpriseNote.hidden = !cfg.surprise.note;
    el.surpriseFoot.textContent = cfg.surprise.foot || '';

    el.surpriseGrid.innerHTML = '';
    cfg.photos.surprise.forEach((src, i) => {
      const img = document.createElement('img');
      img.src = src;
      img.alt = `惊喜照片 ${i + 1}`;
      img.loading = 'lazy';
      img.addEventListener('click', () => openLightbox(src, `惊喜 ${i + 1}`));
      img.addEventListener('error', () => img.remove());
      el.surpriseGrid.appendChild(img);
    });
  }

  function openLightbox(src, cap) {
    el.lbImg.src = src;
    el.lbCap.textContent = cap || '';
    safeShow(el.lightbox);
  }

  function openGallery() {
    if (!cfgNow?.photos.gallery.length) {
      toast('还没有照片');
      return;
    }
    safeShow(el.galleryModal);
  }

  function openSurprise() {
    if (!cfgNow?.surprise.enabled) {
      toast('还没有设置惊喜');
      return;
    }
    safeShow(el.surpriseModal);
    // 打开的一瞬间在屏幕中间炸一朵，仪式感
    opts.onSurpriseOpen?.();
  }

  /* ---------------- 音乐 ---------------- */
  function renderMusic(state) {
    if (!state.available) {
      el.musicBtn.hidden = true;
      return;
    }
    el.musicBtn.hidden = false;
    el.musicBtn.setAttribute('aria-pressed', String(state.playing));
    el.musicText.textContent = state.playing ? '暂停音乐' : (state.blocked ? '点击开启音乐' : '开启音乐');
    el.musicBtn.title = state.playing ? `正在播放：${state.title}` : `播放：${state.title}`;
  }

  /* ---------------- 交互 ---------------- */
  function toast(msg) {
    clearTimeout(toastTimer);
    el.toast.textContent = msg;
    el.toast.classList.add('is-on');
    toastTimer = setTimeout(() => el.toast.classList.remove('is-on'), 2200);
  }

  async function share() {
    const data = {
      title: document.title,
      text: `${config.couple.to || ''} ${config.couple.message || ''}`.trim() || 'Merry Christmas',
      url: location.href,
    };
    try {
      if (navigator.share) {
        await navigator.share(data);
        return;
      }
      await navigator.clipboard.writeText(location.href);
      toast('链接已复制，去发给她吧');
    } catch {
      toast('复制失败，手动复制地址栏即可');
    }
  }

  /* 区分「点击」和「拖动」：拖动时不能触发聚散，否则转个视角树就炸了 */
  let down = null;
  function onPointerDown(e) {
    down = { x: e.clientX, y: e.clientY, t: performance.now() };
  }
  function onPointerUp(e) {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const dur = performance.now() - down.t;
    down = null;
    if (moved > 10 || dur > 620) return;

    const rect = el.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const star = getStarScreen?.();
    if (star && Math.hypot(star.x - x, star.y - y) < Math.max(48, star.r * 1.6)) {
      onStarTap?.(e.clientX, e.clientY);
      return;
    }
    onTreeTap?.(e.clientX, e.clientY);
  }

  function bind() {
    el.musicBtn.addEventListener('click', () => music.toggle());
    el.galleryBtn.addEventListener('click', openGallery);
    el.giftBtn.addEventListener('click', openSurprise);
    el.shareBtn.addEventListener('click', share);

    el.themeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleThemePanel();
    });
    el.tpClose.addEventListener('click', () => toggleThemePanel(false));
    document.addEventListener('click', (e) => {
      if (el.themePanel.hidden) return;
      if (el.themePanel.contains(e.target) || el.themeBtn.contains(e.target)) return;
      toggleThemePanel(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') toggleThemePanel(false);
    });

    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => safeClose(btn.closest('dialog')));
    });
    [el.galleryModal, el.surpriseModal, el.lightbox].forEach((d) => {
      d?.addEventListener('click', (e) => {
        if (e.target === d) safeClose(d);
      });
    });

    el.canvas.addEventListener('pointerdown', onPointerDown);
    el.canvas.addEventListener('pointerup', onPointerUp);

    document.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      if (k === 't') opts.onToggleTree?.();
      if (k === 'g') openGallery();
      if (k === 's' && !e.metaKey && !e.ctrlKey) openSurprise();
      if (k === 'm') music.toggle();
      if (k === 'h') document.getElementById('app').classList.toggle('is-hidden');
    });

    music.onChange(renderMusic);
  }

  let cfgNow = null;

  function update(cfg, nextTheme) {
    cfgNow = cfg;
    current = cfg;
    renderCopy(cfg);
    renderHero(cfg);
    renderGallery(cfg);
    renderSurprise(cfg);
    if (nextTheme) {
      activeTheme = nextTheme;
      // 必须把自定义配色一起传进去：这里换主题会把 CSS 变量整组重写一遍，
      // 少传 custom 就等于把用户调的颜色悄悄抹掉（之前就是这个坑）
      applyTheme(nextTheme, cfg.custom);
    }
    if (!cfg.meta.allowThemeSwitch) el.themeBtn.hidden = true;
    el.musicBtn.hidden = !music.available;
  }

  function hideLoader() {
    el.loader?.classList.add('is-done');
    setTimeout(() => el.loader?.remove(), 900);
  }

  buildThemePanel();
  bind();
  update(config, theme);

  return {
    update,
    toast,
    openGallery,
    openSurprise,
    hideLoader,
    toggleThemePanel,
    renderMusic,
    get config() { return current; },
  };
}
