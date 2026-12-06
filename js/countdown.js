/**
 * 圣诞倒计时：目标时间从配置来，默认当年 12 月 25 日 00:00。
 * 到点后不再显示数字，改成一句祝福 —— 比一排 00:00:00 体面。
 */
export function initCountdown(cfg, els) {
  const { root, titleEl, days, hours, mins, secs, doneEl } = els;
  if (!cfg || !cfg.enabled || !root) return { stop() {} };

  const target = new Date(cfg.target);
  if (Number.isNaN(target.getTime())) return { stop() {} };

  root.hidden = false;
  if (titleEl) titleEl.textContent = cfg.title || '距离圣诞还有';

  let timer = 0;
  let stopped = false;

  const pad = (n) => String(n).padStart(2, '0');

  function tick() {
    const diff = target.getTime() - Date.now();

    if (diff <= 0) {
      root.classList.add('is-done');
      if (doneEl) doneEl.hidden = false;
      clearInterval(timer);
      return;
    }

    root.classList.remove('is-done');
    if (doneEl) doneEl.hidden = true;

    const total = Math.floor(diff / 1000);
    const d = Math.floor(total / 86400);
    const h = Math.floor((total % 86400) / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;

    if (days) days.textContent = d > 99 ? String(d) : pad(d);
    if (hours) hours.textContent = pad(h);
    if (mins) mins.textContent = pad(m);
    if (secs) secs.textContent = pad(s);
  }

  tick();
  timer = setInterval(tick, 1000);

  // 后台标签页里 setInterval 会被节流，切回来时立刻校正一次
  const onVisible = () => { if (!document.hidden && !stopped) tick(); };
  document.addEventListener('visibilitychange', onVisible);

  return {
    stop() {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    },
  };
}
