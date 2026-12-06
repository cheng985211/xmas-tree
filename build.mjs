/**
 * 构建「单文件版」所需的一次性打包：把 js/main.js 和本地 vendor 的 three.js
 * 打成一个 IIFE（vendor/xmas/xmas.bundle.js），给编辑器生成单页 HTML 用。
 *
 * 为什么需要这一步：单页 HTML 要能双击打开（file://），而 ES Module 在 file://
 * 下会被 CORS 拦掉。classic script 不受这个限制，所以先打成一个自执行脚本。
 *
 * 用法：npm run build      （改了 js/ 或主题之后要重新跑一次）
 */
import { build } from 'esbuild';
import { rm, stat } from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const OUT = 'vendor/xmas/xmas.bundle.js';

/** three 与 three/addons 指向 vendor，保证离线可用 */
const threeResolver = {
  name: 'three-vendor',
  setup(b) {
    b.onResolve({ filter: /^three$/ }, () => ({
      path: path.join(ROOT, 'vendor/three/core/three.module.js'),
    }));
    b.onResolve({ filter: /^three\/addons\// }, (args) => ({
      path: path.join(ROOT, 'vendor/three/addons', args.path.slice('three/addons/'.length)),
    }));
  },
};

await rm(OUT, { force: true });

const result = await build({
  entryPoints: ['js/main.js'],
  bundle: true,
  format: 'iife',
  target: ['es2020'],
  minify: true,
  legalComments: 'none',
  metafile: false,
  outfile: OUT,
  plugins: [threeResolver],
  define: { 'process.env.NODE_ENV': '"production"' },
});

const info = await stat(OUT);
console.log(`✅ ${OUT}  ${(info.size / 1024).toFixed(0)} KB`);
if (result.warnings?.length) {
  for (const w of result.warnings) console.warn('⚠️ ', w.text);
}
