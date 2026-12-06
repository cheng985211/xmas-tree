# 圣诞树表白页 · 可定制模板

一个「开箱即用、可按单交付」的 3D 圣诞树表白网站：**1 套渲染引擎 + 10 套主题预设**，所有内容（文案、照片、音乐、倒计时、特效）都写在 `config.json` 里，配一个纯前端的可视化编辑器，**零后端、零密钥、零构建**，可以直接扔到 GitHub Pages 的子路径下跑。

改造自两个开源项目的能力取舍：3D 粒子树与辉光后处理来自 `Timo8848/gesture-Christmas_tree-3d_with_photo`（Three.js r160 + InstancedMesh + UnrealBloom），页面结构与资源组织参考 `wangxj26/starlit-christmas-tree`。原仓库的 4 套风格是 4 份互相复制的 HTML，本项目把它合并成「一份代码 + 数据驱动主题」，避免复制十份互相打架的页面。手势识别（MediaPipe）被移除：表白页不需要它，模型体积大、还要摄像头权限。

## 在线地址

- 成品页（发给对方看的）：<https://cheng985211.github.io/xmas-tree/>
- 编辑器（电脑 / 手机都能改）：<https://cheng985211.github.io/xmas-tree/editor.html>
- 仓库：<https://github.com/cheng985211/xmas-tree>

GitHub Pages 走 `main` 分支根目录，`.nojekyll` 已就位，仓库里改了文件 1 分钟左右自动生效。

## 预览

桌面（鎏金奢华）：

![桌面](docs/preview/01-desktop-gold.png)

浅色主题（奶油香槟）——同一套引擎，只换了 preset：

![奶油香槟](docs/preview/02-theme-cream.png)

手机竖屏（文案变成底部玻璃卡，树占满上半屏）：

<img src="docs/preview/03-mobile.png" width="320" alt="手机">

配置器（左改右看，实时预览）：

![配置器](docs/preview/04-editor.png)

手机上也能编辑（底部「编辑 / 预览 / 生成」三个 tab）：

<img src="docs/preview/06-editor-mobile.png" width="300" alt="手机配置器">
<img src="docs/preview/07-editor-mobile-preview.png" width="300" alt="手机预览">

生成的「单页 HTML」——一个文件、双击就开、可直接发人（照片音乐都打包在里面）：

![单页版](docs/preview/05-standalone.png)



---

## 1. 目录结构

```
.
├─ index.html                落地页（唯一页面，内容全部来自配置）
├─ editor.html               ★ 可视化配置器（电脑、手机都能用）
├─ config.json               这个客户的配置（换客户 = 换这个文件 + assets）
├─ serve.mjs                 零依赖本地服务器（npm start）
├─ build.mjs                 打「单页版」引擎包（npm run build）
├─ 示例-单页版.html           编辑器生成出来的样例：一个文件，双击就开
├─ css/
│  ├─ style.css              落地页样式 + 主题 CSS 变量 + 响应式
│  └─ editor.css             配置器样式
├─ js/
│  ├─ themes.js              10 套主题预设（唯一需要「加风格」的地方）
│  ├─ config.js              配置默认值 / 校验 / 资源路径解析
│  ├─ config-loader.js       决定用哪份 config（内嵌 / ?config= / ?order= / config.json）
│  ├─ scene.js               Three.js 舞台：灯光、辉光、相机、拖拽交互、画质分档
│  ├─ tree.js                树的几何生成 + 顶星 + 地面光晕 + 聚散动画
│  ├─ photos.js              挂在树上的拍立得照片
│  ├─ fx.js                  飘雪 / 氛围粒子 / 烟花（2D canvas 层）
│  ├─ countdown.js           倒计时
│  ├─ audio.js               背景音乐（含自动播放被拦后的兜底）
│  ├─ ui.js                  文案 / 相册 / 惊喜 / 主题面板 / 分享
│  ├─ main.js                启动、状态管理、渲染循环、编辑器预览协议
│  └─ editor/
│     ├─ editor.js           配置器逻辑（表单、压缩、草稿、导入导出）
│     ├─ bundle.js           组装「单页 HTML」（内联样式 / 引擎 / 图片 / 音乐）
│     └─ zip.js              自写的 ZIP 打包（store 模式 + CRC32）
├─ assets/
│  ├─ photos/*.webp          演示照片（换成客户照片）
│  └─ music/bgm.mp3          演示 BGM
├─ vendor/three/             Three.js r160 核心 + 用到的 addons（本地化，不依赖 CDN）
├─ vendor/xmas/xmas.bundle.js  单页版用的引擎包（npm run build 产物，随仓库提交）
├─ vendor/fonts/             标题字体
└─ docs/
   ├─ 接单SOP.md             从询价到售后的固定动作与话术
   └─ preview/*.png          README 里的截图
```

**总计约 1.4MB 代码 + 素材**（Three.js 本体 1.27MB 占大头，一次加载后走浏览器缓存）。

---

## 2. 本地跑起来

```bash
npm install      # 只为装 esbuild（打单页版用），跑站点本身不需要
npm run build    # 生成 vendor/xmas/xmas.bundle.js（仓库里已带一份，改了 js/ 才需要重跑）
npm start        # = node serve.mjs ，然后打开 http://localhost:8000
# 或者
python -m http.server 8000
```

- 落地页： `http://localhost:8000/`
- 配置器： `http://localhost:8000/editor.html`

> 必须用本地服务器打开。直接双击 `index.html` 会因 ES Module / fetch 的跨域策略失败（文件协议不允许），页面里已做了提示。**例外**：编辑器导出的「单页 HTML」不受这条限制，它本来就是给双击打开的。

---

## 3. 10 套主题

| id | 名称 | 气质 | 树形 |
|---|---|---|---|
| `gold` | 鎏金奢华 | 黑金 + 香槟金 + 烟花 | 圆锥 |
| `aurora` | 冰蓝极光 | 冰蓝 + 银白 + 星尘 | 螺旋 |
| `sweet` | 粉色甜心 | 粉 + 玫瑰金 + 爱心 | 圆锥 |
| `nebula` | 梦幻紫星河 | 深紫 + 星云 | 水晶 |
| `classic` | 红绿经典 | 圣诞红绿 + 暖金 | 分层 |
| `cream` | 奶油香槟 | 浅色奶油白（白天也能看） | 圆锥 |
| `blackgold` | 黑金高级 | 纯黑 + 金属金 + 极简 | 尖塔 |
| `forest` | 森林绿自然 | 墨绿 + 松木 + 萤火 | 分层 |
| `silver` | 银白极简 | 白 + 银 + 极简留白（浅色） | 尖塔 |
| `cyber` | 赛博霓虹 | 深蓝黑 + 霓虹粉蓝 + 光轨 | 水晶 |

主题只是一份数据（`js/themes.js` 里的一个对象），包含三块：

- `css` —— 写进 `:root` 的 CSS 变量（背景、文字、按钮、字体、相框色）
- `scene` —— 灯光颜色/强度、雾、曝光、辉光参数
- `tree` —— 树形（`cone` / `spiral` / `layered` / `crystal` / `spire`）、高度、半径、装饰物数量与配比、顶星、粒子类型

**新增第 11 套主题 = 往数组里加一个对象**，不碰任何渲染代码。

---

## 4. `config.json` 字段

只有这个文件跟客户有关。所有字段都可缺省，写错了会自动回落到默认值，不会白屏。

```jsonc
{
  "meta": {
    "orderId": "demo-001",        // 订单号（导出 ZIP 时用作文件夹名）
    "siteTitle": "Merry Christmas",// 浏览器标签标题
    "showSignature": true,         // 是否显示署名
    "allowThemeSwitch": true       // 是否允许访客在右上角自己换主题
  },
  "theme": "gold",                 // 见上表
  "couple": {
    "names": ["小明", "小红"],       // 大标题，1~2 个
    "to": "亲爱的你",                // 「致 ……」
    "message": "今年也想和你一起看雪……",
    "signature": "爱你的小明",
    "date": "2026-12-25"            // 纯展示，封面小字
  },
  "photos": {
    "hero": "assets/photos/hero.webp",       // 左侧拍立得封面
    "gallery": ["assets/photos/01.webp"],    // 挂树照片（最多 12，按画质显示 4~8 张）
    "surprise": ["assets/photos/surprise-01.webp"]  // 惊喜弹窗里的照片
  },
  "music": {
    "src": "assets/music/bgm.mp3",
    "title": "Christmas Bells",     // 音乐按钮上显示
    "autoplay": false,               // 建议 false：手机浏览器基本都会拦
    "volume": 0.7
  },
  "background": {
    "image": "assets/background/bg.webp", // 3D 场景背后的照片，留空 = 主题渐变底色
    "blur": 0.18,                   // 0~1，越大越虚，树越跳出来
    "dim": 0.3                      // 0~0.9，往主题底色方向压暗，保证文字可读
  },
  "custom": {
    "accent": "",                   // 主色（按钮/强调）。留空 = 跟随主题
    "accent2": "",                  // 高光色（标题渐变）
    "bg1": "",                      // 页面底色（同时决定场景底色与雾色）
    "bg2": "",                      // 底色渐变另一端
    "ink": ""                       // 正文文字色
  },
  "countdown": {
    "enabled": true,
    "target": "2026-12-25T00:00:00+08:00",  // 留空 = 自动算今年（过了 12/25 则明年）12/25 零点
    "title": "距离圣诞还有"
  },
  "effects": {
    "snow": { "enabled": true, "intensity": 0.6 },
    "particles": { "enabled": true, "type": "firework", "color": "#ffd27a", "density": 46 }
  },
  "surprise": {
    "enabled": true,
    "trigger": "gift",             // gift=点按钮 / tree=点树 / star=点星星
    "title": "给你的惊喜",
    "note": "其实还有一句话想说……",
    "foot": "Merry Christmas"
  }
}
```

`effects.particles.type` 可选：`firework` 烟花、`heart` 爱心、`stardust` 星尘、`bokeh` 光斑、`firefly` 萤火、`snowflake` 雪花、`planet` 星球、`neon` 霓虹。

**路径规则**：`photos` / `music` 里的相对路径按 `config.json` 所在目录解析，不是站点根目录。所以 `orders/client-002/config.json` 里的 `assets/xx.webp` 会指向 `orders/client-002/assets/xx.webp`——一个仓库放几十个客户也不会串素材，GitHub Pages 的子路径部署（`/仓库名/`）同样成立。

---

## 5. 可视化配置器（`editor.html`）

给接单的人用，客户不需要看到。左侧改、右侧 iframe 实时变。

- **改文案 / 主题**：输入即预览，10 套主题点一下换（渲染引擎不变，秒切）
- **自定义配色**：选完主题还能单独改 5 个颜色（底色 / 底色渐变 / 主色 / 高光 / 文字），留空就跟随主题；「全部跟随主题」一键回退
- **换背景图**：拖一张照片进去，自动居中裁成 16:9、压成 WebP，配两个滑杆（模糊、压暗）调到舒服为止；移除后回到主题底色
- **传照片**：拖进来就行，浏览器里先压成 WebP（封面长边 1600、挂树 1000），单张通常压到 40–90KB
- **传音乐**：本地试听，确认没问题再交付
- **草稿**：存本机 IndexedDB（不是服务器），关掉浏览器再回来还在；`⌘/Ctrl + S` 手动保存
- **导入 / 导出 JSON**：接手别人的单、或者只想改配置时用
- **导出配置包 ZIP**：见下节

### 导出的 ZIP 里是什么

解压得到 `demo-001/` 一个文件夹：

```
demo-001/
├─ index.html  config.json  .nojekyll
├─ assets/      客户照片（WebP）与音乐
├─ css/ js/ vendor/   渲染引擎 + 10 套主题
└─ 部署说明.txt  给客户/你自己看的上线步骤
```

也就是**一个可以直接上传的完整静态站**。想继续改内容，把文件夹放回项目根，用 `editor.html` 打开即可。

> ZIP 用自写的 `js/editor/zip.js`（store 模式 + CRC32）打包，不引第三方库。照片本来就被压过，再套 deflate 也省不了几个字节。

### 生成「单页 HTML」——一个文件发给对方

点顶部的 **生成单页 HTML**，会下载一个 `<订单号>.html`：

- **双击就能打开**，不需要服务器、不需要联网（照片已转成 base64 内嵌，音乐同理）
- 体积约 1.7–2.5MB（引擎 577KB + 图片 + 音乐）；发送用微信文件/邮件都行
- 对方用什么打开都行：手机浏览器、电脑浏览器、直接拖进 Safari
- 想看效果可以打开仓库里的 `示例-单页版.html`，那就是编辑器生成出来的样子

实现上绕开了两个坑：

1. **不能用 ES Module**：`file://` 下 `import` 会被 CORS 拦死。所以先用 `npm run build` 把 `js/main.js` + 本地 three.js 打成一个 IIFE（`vendor/xmas/xmas.bundle.js`），单页里内联成 classic script。
2. **配置不是 fetch 的**：把配置对象塞进 `window.__XMAS_EMBED__`，`config-loader.js` 看到它就直接用，不发任何请求。

> 改了 `js/`、主题或样式后，要让单页导出同步生效，得重跑一次 `npm run build`（约 0.3 秒）。只改配置和素材不用。

### 手机 / 平板上编辑

配置器本身是响应式的，窄屏自动切成「编辑 / 预览 / 生成」三个底部 tab：

- 表单全宽、输入框 16px（iOS 不会自动放大）、删除键常显（手机没有 hover）
- 预览默认按真机比例显示，切 tab 时会主动唤醒 canvas，避免尺寸算错
- 草稿存在**当前浏览器**的 IndexedDB 里，手机和电脑各存各的，不会互相覆盖

手机上要用，先把站点部署出去（见下节），然后用手机打开 `https://<你的站点>/editor.html`。编辑器是纯前端，部署后手机上能改、能预览、能直接生成单页 HTML 并发给自己。

---

## 6. 部署

### 方式一：GitHub Pages（手动，最省事）

1. 新建仓库，把整个项目推到 `main`
2. 仓库 **Settings → Pages → Build and deployment**
   - Source：`Deploy from a branch`
   - Branch：`main` / `/ (root)`
3. 等 1 分钟左右，访问 `https://<用户名>.github.io/<仓库名>/`
4. 自定义域名：Pages → Custom domain 填写，再在域名商加一条 `CNAME → <用户名>.github.io`

仓库里已带 `.nojekyll`，避免 Pages 的 Jekyll 处理把 `vendor/` 里带下划线的文件吃掉。

### 方式二：GitHub Actions（推代码自动部署）

仓库已提供 `.github/workflows/deploy-pages.yml`：推到 `main` 就自动发布，适合反复改配置的场景。首次启用时把仓库 Pages 的 Source 改成 `GitHub Actions`。

### 方式三：任意静态托管

Vercel / Netlify / 对象存储 / 自己的 Nginx 都行，把文件丢上去即可，没有任何服务端依赖。

### 一个仓库放多个客户（推荐）

```
/index.html  /js/  /css/  /vendor/  /assets/      ← 引擎（一份）
/orders/
  client-001/config.json + assets/
  client-002/config.json + assets/
```

- `https://站点/?order=client-001` → 客户 001
- `https://站点/?order=client-002` → 客户 002
- 不带参数 → 根目录 `config.json`（演示站）

新增客户只是多一个目录，**不用重新部署代码**。也可以用 `?config=<任意 url>` 直接指向别处的配置文件做临时预览。

---

## 7. 交付前验收清单

对照打勾，全过再发客户：

- [ ] `http://localhost:8000/` 无 console 报错、无 404
- [ ] 文案、名字、日期、署名全部是客户本人信息（没有残留「小明/小红」）
- [ ] 封面照片清晰、方向正确，挂树照片有 3 张以上且不重叠
- [ ] 惊喜弹窗能打开，里面的照片是客户给的
- [ ] 倒计时目标时间正确（跨年单注意年份）
- [ ] 手机竖屏（iPhone 390×844 / 安卓 360×800）下文案不遮挡树、按钮可点
- [ ] 音乐点「开启音乐」能响，音量不炸耳
- [ ] 点树有聚散、点星星/礼物能触发惊喜（按配置的 trigger）
- [ ] 分享按钮在手机浏览器里能调起系统分享，微信里退化为复制链接
- [ ] 弱网/关闭动画（`prefers-reduced-motion`）时页面仍然可读
- [ ] 部署后用**真实域名**再走一遍上面的检查（子路径最容易踩坑）
- [ ] ZIP 里没有混入别的客户的素材

---

## 8. 已知限制

- **单页 HTML 的边界**：照片多 + 音乐大时文件会到 2–3MB，微信里「发送文件」可以，「发到聊天里直接预览」可能被拒；这种情况改用链接更稳。加了背景图的单页会再多 0.2–0.5MB（背景也是内嵌的 data URL）。
- **自定义配色管到哪**：页面底色、文字、按钮、标题渐变、场景底色与雾色。树的金属材质、灯光冷暖仍由主题决定——想要完全不同的树，换主题比调色更快。
- **改了代码要重打包**：`npm run build` 之后单页导出才会用上新引擎；忘了跑就会导出旧版本的界面。
- **背景音乐必须由访客点一下才响**。浏览器自动播放策略无法绕过，`autoplay: true` 只是尽力而为。
- **3D 需要 WebGL**。极老设备或关闭硬件加速时会自动退到静态备用树（`#fallback`），文案与照片仍然完整可看。
- **微信内置浏览器**：部分机型不开放 `navigator.share`，会退化成「复制链接」；iOS 微信里音频需要用户手势，属正常现象。
- **照片数量与画质挂钩**：高画质挂 8 张，中 6 张，低 4 张。手机上挂十几张会明显掉帧。
- **`file://` 直接打开不可用**（ES Module + fetch 限制），必须静态服务器。
- 编辑器不支持 HEIC 原图（Safari 能解，Chrome 不行），交付前统一让客户发 JPG/PNG。

---

## 9. 素材版权

- 演示照片由 AI 生成，可替换，不涉及肖像权。
- 演示 BGM 为公有领域旋律（Jingle Bells）的合成八音盒版，可商用。
- 客户的照片与音乐版权归客户，交付包里只保留该客户自己的素材。
- Three.js 为 MIT 许可，`vendor/three/LICENSE` 已随包附带。

接单流程、报价与话术见 [`docs/接单SOP.md`](docs/接单SOP.md)。
