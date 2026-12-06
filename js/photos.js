/**
 * 挂在树上的照片：金框拍立得，沿树身螺旋分布。
 *
 * 照片数量按画质档位限制（高 8 / 中 6 / 低 4）：
 * 每张照片是独立 Mesh（有自己的贴图），不像装饰物那样能合批，
 * 手机上挂太多会明显掉帧。
 */
import * as THREE from 'three';

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const BASE = 1.9;

function placeholderTexture(index, theme) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, '#1b1b22');
  g.addColorStop(1, '#0c0c10');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(232, 192, 127, .5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(70, 150);
  ctx.bezierCurveTo(70, 96, 128, 96, 128, 128);
  ctx.bezierCurveTo(128, 96, 186, 96, 186, 150);
  ctx.bezierCurveTo(186, 196, 128, 210, 128, 210);
  ctx.bezierCurveTo(128, 210, 70, 196, 70, 150);
  ctx.stroke();

  ctx.fillStyle = 'rgba(232, 192, 127, .7)';
  ctx.font = '500 15px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('YOUR PHOTO', size / 2, 240);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPhotoRing(urls, theme, maxCount, opts = {}) {
  // 小屏上树相对更大，照片要跟着放大，否则手机上只剩几个白点
  const B = BASE * (opts.scale || 1);
  const baseScale = opts.baseScale || 0.92;
  const group = new THREE.Group();
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');

  const limit = Math.min(urls.length, maxCount);
  const list = urls.slice(0, limit);
  // 用主题的相纸色做「白边」，比金属框更像拍立得，也更能在深色树上跳出来
  const frameMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(theme.css.frame),
    metalness: 0.08,
    roughness: 0.72,
    envMapIntensity: 0.4,
  });
  const frameGeo = new THREE.BoxGeometry(1, 1, 0.055);
  const textures = [];

  let currentMode = 'tree';
  let heat = 3;
  let disposed = false;

  /**
   * 螺旋排布。只用「高度」算角度时，照片数刚好等于圈数的倍数会全叠在一条竖线上，
   * 叠一个黄金角保证任意张数都散得开。
   */
  const R = theme.tree.radius;
  const H = theme.tree.height * 0.86;

  list.forEach((url, i) => {
    const holder = new THREE.Group();
    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.scale.set(B, B, 1);
    holder.add(frame);

    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(B * 0.88, B * 0.88),
      new THREE.MeshBasicMaterial({ color: 0xffffff, map: placeholderTexture(i, theme) })
    );
    plane.position.z = 0.045;
    holder.add(plane);

    const step = H / Math.max(1, list.length);
    const y = -H / 2 + step * i + step / 2;
    const norm = (y + theme.tree.height / 2) / theme.tree.height;
    const radius = Math.max(R * (1 - norm), 1.2) + 2.6;
    const angle = norm * TAU * 2 + i * GOLDEN;

    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;

    const treePos = new THREE.Vector3(x, y, z);
    const scatterPos = new THREE.Vector3(
      x * 2.4 + (Math.random() - 0.5) * 12,
      y * 1.4 + (Math.random() - 0.5) * 10,
      z * 2.4 + (Math.random() - 0.5) * 12
    );

    holder.position.copy(treePos);
    holder.rotation.set(0, Math.atan2(x, z), (Math.random() - 0.5) * 0.12);
    holder.scale.setScalar(baseScale);

    group.add(holder);

    // 先给占位贴图，加载成功再换；失败就一直是占位图，不阻塞页面
    loader.load(
      url,
      (tex) => {
        if (disposed) { tex.dispose(); return; }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        const old = plane.material.map;
        plane.material.map = tex;
        plane.material.needsUpdate = true;
        old?.dispose();
        textures.push(tex);
      },
      undefined,
      () => console.info('[xmas] 照片加载失败（已用占位图）：', url)
    );
  });

  const items = group.children.map((holder, i) => ({
    holder,
    treePos: new THREE.Vector3().copy(holder.position),
    scatterPos: new THREE.Vector3(
      holder.position.x * 2.2 + (Math.random() - 0.5) * 14,
      holder.position.y * 1.3 + (Math.random() - 0.5) * 12,
      holder.position.z * 2.2 + (Math.random() - 0.5) * 14
    ),
    spin: new THREE.Vector3(
      (Math.random() - 0.5) * 0.9,
      (Math.random() - 0.5) * 0.9,
      (Math.random() - 0.5) * 0.9
    ),
  }));

  function setMode(next) {
    if (next === currentMode) return;
    currentMode = next;
    heat = Math.max(heat, 2.6);
  }

  function update(dt) {
    if (disposed) return;
    if (heat <= 0 && currentMode === 'tree') return;
    heat -= dt;

    const k = 1 - Math.exp(-(currentMode === 'scatter' ? 2.2 : 3) * dt);
    items.forEach((it) => {
      const target = currentMode === 'scatter' ? it.scatterPos : it.treePos;
      it.holder.position.lerp(target, k);
      if (currentMode === 'scatter') {
        it.holder.rotation.x += it.spin.x * dt;
        it.holder.rotation.y += it.spin.y * dt;
        it.holder.rotation.z += it.spin.z * dt;
      }
      const s = currentMode === 'scatter' ? baseScale * 1.9 : baseScale;
      it.holder.scale.setScalar(THREE.MathUtils.lerp(it.holder.scale.x, s, k));
    });
  }

  function dispose() {
    disposed = true;
    group.removeFromParent();
    frameGeo.dispose();
    frameMat.dispose();
    textures.forEach((t) => t.dispose());
    group.traverse((o) => {
      if (o.isMesh && o.geometry !== frameGeo) o.geometry.dispose();
      if (o.isMesh && o.material !== frameMat) {
        o.material.map?.dispose();
        o.material.dispose();
      }
    });
  }

  return { group, update, setMode, dispose, count: items.length };
}
