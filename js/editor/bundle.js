/**
 * 「生成单页 HTML」——把所有东西塞进一个文件，双击就能打开、发微信也不怕对方没网。
 *
 * 思路：
 *   1. 取 index.html 的骨架，把 <link rel=stylesheet> 换成内联 <style>；
 *   2. 取 vendor/xmas/xmas.bundle.js（esbuild 打好的 IIFE），内联成 classic script
 *      —— 不能用 ES Module，file:// 下会被 CORS 拦掉；
 *   3. 配置里的照片/音乐在浏览器里转成 base64 data URL，跟着 HTML 一起走；
 *   4. 去掉 file:// 守卫，因为单文件版本来就是双击打开的。
 *
 * 产物体积 ≈ 580KB（引擎）+ 图片 + 音乐（base64 会胖 33%），一般 2MB 上下。
 */

const SCRIPT_ESCAPE = /<\/script/gi;

function escapeForScript(text) {
  return String(text).replace(SCRIPT_ESCAPE, '<\\/script');
}

function escapeJsonForScript(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error || new Error('读取文件失败'));
    reader.readAsDataURL(blob);
  });
}

async function fetchText(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${path} → HTTP ${res.status}`);
  return res.text();
}

async function fetchBlob(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${path} → HTTP ${res.status}`);
  return res.blob();
}

/**
 * @param {object} opts
 * @param {object} opts.config         当前配置（原始形态）
 * @param {Map<string, Blob>} opts.assets  编辑器里压好的照片/音乐
 * @param {(msg: string) => void} [opts.onProgress]
 * @returns {Promise<{ html: string, bytes: number, missing: string[] }>}
 */
export async function buildStandaloneHtml({ config, assets, onProgress = () => {} }) {
  onProgress('读取模板…');

  const [indexHtml, cssRaw, bundleRaw, fontBlob] = await Promise.all([
    fetchText('index.html'),
    fetchText('css/style.css'),
    fetchText('vendor/xmas/xmas.bundle.js'),
    fetchBlob('vendor/fonts/cinzel.woff2').catch(() => null),
  ]);

  // 字体内联：否则单文件版会去请求一个不存在的 ../vendor/...
  let css = cssRaw;
  if (fontBlob) {
    const fontUrl = await blobToDataURL(fontBlob);
    css = css.replace(/url\((['"]?)[^)'"]*cinzel\.woff2\1\)/gi, `url(${fontUrl})`);
  }

  // 素材转 data URL
  const missing = [];
  const out = JSON.parse(JSON.stringify(config));

  async function toDataUrl(path) {
    if (!path) return '';
    if (/^data:/i.test(path)) return path;
    if (/^https?:/i.test(path)) {
      missing.push(path);   // 外链不动它：运行时还能显示，只是不随文件走
      return path;
    }
    const blob = assets.get(path);
    try {
      const b = blob || (await fetchBlob(path));
      return await blobToDataURL(b);
    } catch {
      missing.push(path);
      return '';
    }
  }

  const jobs = [];
  if (out.photos) {
    jobs.push(toDataUrl(out.photos.hero).then((v) => { out.photos.hero = v; }));
    jobs.push(
      Promise.all((out.photos.gallery || []).map(toDataUrl)).then((list) => {
        out.photos.gallery = list.filter(Boolean);
      })
    );
    jobs.push(
      Promise.all((out.photos.surprise || []).map(toDataUrl)).then((list) => {
        out.photos.surprise = list.filter(Boolean);
      })
    );
  }
  if (out.music?.src) {
    jobs.push(toDataUrl(out.music.src).then((v) => { out.music.src = v; }));
  }
  if (out.background?.image) {
    jobs.push(toDataUrl(out.background.image).then((v) => { out.background.image = v; }));
  }

  onProgress('打包素材…');
  await Promise.all(jobs);

  let html = indexHtml;

  // ⚠️ 所有 replace 的替换串都传「函数」而不是字符串：
  // 压缩后的 JS 里遍地是 `$&`、`$1`，字符串形式会被 String.replace 当成捕获组展开，
  // 结果是引擎代码里被插进半截 HTML（踩过一次，页面直接 Unexpected token '<'）。

  // 1) 样式内联
  html = html.replace(
    /<link\s+rel="stylesheet"\s+href="css\/style\.css"\s*>/i,
    () => `<style>${css}</style>`
  );

  // 2) 字体 preload 与 importmap 在单文件里没意义，删掉
  html = html.replace(/<link\s+rel="preload"[^>]*cinzel\.woff2[^>]*>\s*/i, '');
  html = html.replace(/<script\s+type="importmap">[\s\S]*?<\/script>\s*/i, '');

  // 3) 去掉 file:// 守卫（单文件版就是双击打开的）
  html = html.replace(/<script>\s*\/\* file:\/\/ 守卫[\s\S]*?<\/script>\s*/i, '');

  // 4) 入口脚本 → 内嵌配置 + IIFE 引擎
  const embed =
    `<script>window.__XMAS_EMBED__=${escapeJsonForScript(out)};</script>\n` +
    `<script>${escapeForScript(bundleRaw)}</script>`;

  if (/<script\s+type="module"\s+src="js\/main\.js"><\/script>/i.test(html)) {
    html = html.replace(/<script\s+type="module"\s+src="js\/main\.js"><\/script>/i, () => embed);
  } else {
    // 兜底：塞到 </body> 前面
    html = html.replace(/<\/body>/i, () => `${embed}\n</body>`);
  }

  // 5) 标题按配置改掉，发给别人时标签页也好看
  const title = out.meta?.siteTitle || 'Merry Christmas';
  html = html.replace(/<title>[^<]*<\/title>/i, () => `<title>${title}</title>`);
  html = html.replace(
    /(<meta\s+property="og:title"\s+content=")[^"]*(")/i,
    (_m, a, b) => `${a}${title}${b}`
  );

  onProgress('完成');
  return { html, bytes: new Blob([html]).size, missing };
}

/** 触发下载 */
export function downloadHtml(html, filename) {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
