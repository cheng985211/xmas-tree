/**
 * 背景音乐。浏览器一律禁止「无交互自动播放」，所以这里的策略是：
 *   - 配置里 autoplay=true 时，先尝试直接播；
 *   - 被拦下来就静默等待用户第一次点击/触摸，再接着播；
 *   - 按钮状态永远和真实的播放状态一致，不做假高亮。
 */
export function createMusic(cfg) {
  const audio = new Audio();
  audio.loop = true;
  audio.preload = 'none';
  audio.volume = 0;
  audio.playsInline = true;

  let src = cfg?.src || '';
  let title = cfg?.title || '背景音乐';
  let volume = typeof cfg?.volume === 'number' ? cfg.volume : 0.7;
  let playing = false;
  let armed = false;
  let fadeTimer = 0;
  const listeners = new Set();

  if (src) audio.src = src;

  function emit() {
    listeners.forEach((fn) => fn({ playing, title, available: !!src, blocked: armed && !playing }));
  }

  function fadeTo(target, ms = 700) {
    clearInterval(fadeTimer);
    const from = audio.volume;
    const start = performance.now();
    fadeTimer = setInterval(() => {
      const k = Math.min(1, (performance.now() - start) / ms);
      audio.volume = Math.max(0, Math.min(1, from + (target - from) * k));
      if (k >= 1) clearInterval(fadeTimer);
    }, 40);
  }

  async function play() {
    if (!src) return false;
    try {
      await audio.play();
      playing = true;
      fadeTo(volume);
      armed = false;
      emit();
      return true;
    } catch {
      playing = false;
      emit();
      return false;
    }
  }

  function pause() {
    audio.pause();
    playing = false;
    fadeTo(0, 260);
    emit();
  }

  function toggle() {
    return playing ? (pause(), Promise.resolve(false)) : play();
  }

  /** 第一次用户手势时补播（只在 autoplay 被拦下时生效） */
  function arm() {
    if (armed) return;
    armed = true;
    emit();
    const once = () => {
      window.removeEventListener('pointerdown', once, true);
      window.removeEventListener('keydown', once, true);
      if (!playing) play();
    };
    window.addEventListener('pointerdown', once, true);
    window.addEventListener('keydown', once, true);
  }

  if (src && cfg?.autoplay) {
    // 部分浏览器在「静音」状态下允许自动播放，先按正常音量试，失败再等手势
    audio.play().then(() => {
      playing = true;
      fadeTo(volume);
      emit();
    }).catch(() => arm());
  }

  audio.addEventListener('ended', () => { playing = false; emit(); });
  audio.addEventListener('pause', () => { playing = false; emit(); });
  audio.addEventListener('playing', () => { playing = true; emit(); });

  return {
    audio,
    toggle,
    play,
    pause,
    arm,
    emit,
    onChange(fn) { listeners.add(fn); fn({ playing, title, available: !!src, blocked: armed && !playing }); return () => listeners.delete(fn); },
    setSource(nextSrc, nextTitle) {
      src = nextSrc || '';
      title = nextTitle || title;
      playing = false;
      audio.pause();
      audio.src = src;
      audio.volume = 0;
      emit();
    },
    setVolume(v) { volume = v; if (playing) fadeTo(v); },
    get playing() { return playing; },
    get available() { return !!src; },
  };
}
