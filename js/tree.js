/**
 * 3D 圣诞树：装饰物 + 金尘 + 顶星。
 *
 * 全部粒子走 InstancedMesh（同几何同材质只发一次 draw call），
 * 一棵树 3000 个粒子也只有 6~8 次 draw call，这是手机能跑起来的关键。
 *
 * 树的「体形」由 theme.tree.shape 决定，同一套代码渲染 10 种轮廓。
 */
import * as THREE from 'three';
import { clock, camera, mainGroup } from './scene.js';

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** 帧率无关的阻尼 */
function damp(k, dt) {
  return 1 - Math.exp(-k * dt);
}

function makeGeometry(type) {
  switch (type) {
    case 'box': return new THREE.BoxGeometry(0.55, 0.55, 0.55);
    case 'octa': return new THREE.OctahedronGeometry(0.42, 0);
    case 'tetra': return new THREE.TetrahedronGeometry(0.42, 0);
    case 'cone': return new THREE.ConeGeometry(0.42, 0.9, 7);
    default: return new THREE.SphereGeometry(0.42, 20, 16);
  }
}

function makeMaterial(spec) {
  if (spec.glow) {
    return new THREE.MeshBasicMaterial({ color: spec.color, toneMapped: false });
  }
  // 金属度压到 0.5 以内：纯金属在环境贴图下会被反射洗成灰白，
  // 对「一棵金色圣诞树」来说，保住固有色比物理正确更重要。
  const base = new THREE.Color(spec.color);
  const emissive = spec.emissive != null ? new THREE.Color(spec.emissive) : base.clone().multiplyScalar(0.22);
  return new THREE.MeshStandardMaterial({
    color: base,
    metalness: Math.min(0.5, spec.metalness ?? 0.4),
    roughness: Math.max(0.22, spec.roughness ?? 0.4),
    emissive,
    emissiveIntensity: spec.emissive != null ? 1.2 : 0.9,
    envMapIntensity: 0.7,
  });
}

/** 顶星后面的柔光贴图 */
function haloTexture(theme) {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, theme.css.accent2);
  g.addColorStop(0.12, theme.css.accent + 'cc');
  g.addColorStop(0.42, theme.css.accent + '2e');
  g.addColorStop(1, theme.css.accent + '00');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 地面那圈柔光贴图 */
function groundGlowTexture(theme) {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, theme.css.accent);
  g.addColorStop(0.28, theme.css.accent + 'aa');
  g.addColorStop(1, theme.css.accent + '00');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 按权重掷骰子分配名额 */
function rollKinds(kinds, total) {
  const counts = new Array(kinds.length).fill(0);
  const sum = kinds.reduce((s, k) => s + k.weight, 0) || 1;
  for (let i = 0; i < total; i++) {
    let r = Math.random() * sum;
    let k = 0;
    while (k < kinds.length - 1 && (r -= kinds[k].weight) >= 0) k++;
    counts[k]++;
  }
  return counts;
}

/** 不同 shape 下的树身截面 */
function surface(shape, t, angle, R, H) {
  let r;
  let y = t * H - H / 2;
  let a = angle;

  switch (shape) {
    case 'spiral':
      r = R * (0.46 + 0.52 * (1 - t));
      a = t * TAU * 5.2 + angle * 0.18;
      break;
    case 'layered': {
      // 三层「裙摆」：用连续余弦做出层层外张的轮廓，层与层之间不留断腰
      const tier = t * 3.2;
      const local = tier - Math.floor(tier);
      const skirt = (1 + 0.13 * Math.cos(local * TAU)) / 1.13;
      r = R * Math.pow(1 - t, 0.98) * skirt;
      break;
    }
    case 'crystal': {
      const wobble = 0.66 + 0.34 * Math.abs(Math.sin(t * Math.PI * 2.6));
      r = R * Math.pow(1 - t, 1.05) * wobble;
      break;
    }
    case 'spire':
      r = R * Math.pow(1 - t, 1.55) * 0.95;
      break;
    default:
      r = R * Math.pow(1 - t, 1.02);
  }

  return [Math.cos(a) * r, y, Math.sin(a) * r];
}

function createStar(theme) {
  const cfg = theme.tree.star;
  const shape = cfg.shape || 'star';
  let object;

  if (shape === 'orb') {
    const geometry = new THREE.SphereGeometry(0.9, 32, 24);
    const material = new THREE.MeshBasicMaterial({ color: cfg.color, toneMapped: false });
    object = new THREE.Mesh(geometry, material);
  } else if (shape === 'cross' || shape === 'snow') {
    // 用 Group 拼，比引入 BufferGeometryUtils 更轻，也方便单独调每根的手臂
    const group = new THREE.Group();
    const material = new THREE.MeshStandardMaterial({
      color: cfg.color,
      emissive: cfg.emissive,
      emissiveIntensity: shape === 'snow' ? 1.4 : 1.2,
      metalness: shape === 'snow' ? 0.6 : 1,
      roughness: 0.08,
    });
    const arms = shape === 'snow' ? 6 : 2;
    for (let i = 0; i < arms; i++) {
      const long = shape === 'snow' ? 2.6 : (i === 0 ? 3.0 : 1.9);
      const geo = new THREE.BoxGeometry(shape === 'snow' ? 0.14 : 0.26, long, 0.22);
      geo.translate(0, long * 0.32, 0);
      const bar = new THREE.Mesh(geo, material);
      bar.rotation.z = (i * Math.PI) / arms;
      group.add(bar);
    }
    if (shape === 'snow') {
      // 六角雪花加一圈小分叉，远看更像冰晶
      for (let i = 0; i < 6; i++) {
        const geo = new THREE.BoxGeometry(0.62, 0.1, 0.1);
        const tip = new THREE.Mesh(geo, material);
        tip.position.set(Math.cos((i * Math.PI) / 3) * 0.72, Math.sin((i * Math.PI) / 3) * 0.72, 0);
        tip.rotation.z = (i * Math.PI) / 3;
        group.add(tip);
      }
    }
    object = group;
  } else {
    const s = new THREE.Shape();
    const pts = 5;
    for (let i = 0; i < pts * 2; i++) {
      const ang = (i * Math.PI) / pts + Math.PI / 2;
      const rad = i % 2 === 0 ? 1.5 : 0.66;
      const x = Math.cos(ang) * rad;
      const yy = Math.sin(ang) * rad;
      if (i === 0) s.moveTo(x, yy);
      else s.lineTo(x, yy);
    }
    s.closePath();
    const geometry = new THREE.ExtrudeGeometry(s, {
      depth: 0.32, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2,
    });
    geometry.center();
    const material = new THREE.MeshStandardMaterial({
      color: cfg.color, emissive: cfg.emissive, emissiveIntensity: 0.85,
      metalness: 0.35, roughness: 0.3, envMapIntensity: 0.9,
    });
    object = new THREE.Mesh(geometry, material);
  }

  object.scale.setScalar((cfg.scale || 1) * 0.4);
  object.position.set(0, theme.tree.height / 2 + 1.5, 0);
  object.userData.isStar = true;
  return object;
}

/**
 * 构建一棵树。
 * @returns {{group: THREE.Group, star: THREE.Mesh, update: Function, setMode: Function, dispose: Function}}
 */
export function buildTree(theme, quality, mode = 'tree') {
  const group = new THREE.Group();
  const R = theme.tree.radius;
  const H = theme.tree.height;
  const factor = quality.factor;
  const total = Math.max(160, Math.round(theme.tree.count * factor));
  const dustTotal = Math.max(0, Math.round(theme.tree.dust * factor));

  const particles = [];
  const instancedMeshes = [];
  const disposables = [];

  const kinds = theme.tree.kinds;
  const assignments = rollKinds(kinds, total);

  kinds.forEach((spec, k) => {
    const count = assignments[k];
    if (!count) return;

    const geo = makeGeometry(spec.geo);
    const mat = makeMaterial(spec);
    disposables.push(geo, mat);

    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    group.add(mesh);
    instancedMeshes.push(mesh);

    for (let i = 0; i < count; i++) {
      const holder = new THREE.Object3D();
      const scale = spec.scale ? spec.scale[0] + Math.random() * (spec.scale[1] - spec.scale[0]) : 0.5;
      holder.scale.setScalar(scale);
      holder.rotation.set(Math.random() * TAU, Math.random() * TAU, Math.random() * TAU);

      const t = Math.pow(Math.random(), 0.92);
      const angle = Math.random() * TAU;
      const [x, y, z] = surface(theme.tree.shape, t, angle, R, H);
      const posTree = new THREE.Vector3(x, y, z);
      holder.position.copy(posTree);

      particles.push({
        holder,
        posTree,
        posScatter: scatterPoint(),
        baseScale: scale,
        spin: new THREE.Vector3(
          (Math.random() - 0.5) * 1.6,
          (Math.random() - 0.5) * 1.6,
          (Math.random() - 0.5) * 1.6
        ),
        instanced: { mesh, index: i },
        isDust: false,
        phase: Math.random() * TAU,
      });
    }
  });

  // 金尘：只在「炸开」时出现，聚成树时缩到 0
  if (dustTotal) {
    const geo = new THREE.TetrahedronGeometry(0.09, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: theme.tree.dustColor, transparent: true, opacity: 0.75, toneMapped: false,
    });
    disposables.push(geo, mat);
    const mesh = new THREE.InstancedMesh(geo, mat, dustTotal);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    group.add(mesh);
    instancedMeshes.push(mesh);

    for (let i = 0; i < dustTotal; i++) {
      const holder = new THREE.Object3D();
      const scale = 0.5 + Math.random();
      holder.scale.setScalar(0);
      particles.push({
        holder,
        posTree: new THREE.Vector3(0, 0, 0),
        posScatter: scatterPoint(13, 24),
        baseScale: scale,
        spin: new THREE.Vector3(
          (Math.random() - 0.5) * 2.2,
          (Math.random() - 0.5) * 2.2,
          (Math.random() - 0.5) * 2.2
        ),
        instanced: { mesh, index: i },
        isDust: true,
        phase: Math.random() * TAU,
      });
    }
  }

  const star = createStar(theme);
  group.add(star);

  // 星星后面垫一层柔光，纯几何 + 辉光会显得像贴纸
  const haloTex = haloTexture(theme);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: haloTex,
    color: new THREE.Color(theme.tree.star.color),
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  }));
  halo.position.copy(star.position);
  halo.scale.setScalar(6.4);
  disposables.push(halo.material, haloTex);
  group.add(halo);

  // 地面光晕：没有它，树像浮在空中；有它，整棵树立刻「落地」
  const groundGeo = new THREE.PlaneGeometry(R * 3.1, R * 3.1);
  const groundTex = groundGlowTexture(theme);
  const groundMat = new THREE.MeshBasicMaterial({
    map: groundTex,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(groundGeo, groundMat, groundTex);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -H / 2 - 0.4;
  group.add(ground);

  mainGroup.add(group);

  let currentMode = mode;
  let heat = 3.2;         // 过渡动画剩余时间；归零后进入静止，省掉每帧矩阵计算
  let disposed = false;

  function scatterPoint(minR = 8, spread = 13) {
    const r = minR + Math.random() * spread;
    const theta = Math.random() * TAU;
    const phi = Math.acos(2 * Math.random() - 1);
    return new THREE.Vector3(
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.sin(phi) * Math.sin(theta),
      r * Math.cos(phi)
    );
  }

  function writeMatrix(p) {
    p.holder.updateMatrix();
    p.instanced.mesh.setMatrixAt(p.instanced.index, p.holder.matrix);
  }

  // 首帧先把矩阵写满，否则会有一瞬间的空场景
  particles.forEach(writeMatrix);
  instancedMeshes.forEach((m) => { m.instanceMatrix.needsUpdate = true; });

  function setMode(next) {
    if (next === currentMode) return;
    currentMode = next;
    heat = Math.max(heat, 2.6);
  }

  function update(dt) {
    if (!dt || disposed) return;

    // 星星永远正对镜头，并且轻微呼吸
    star.lookAt(camera.position);
    star.scale.setScalar(theme.tree.star.scale * (1 + 0.05 * Math.sin(clock.elapsedTime * 1.4)));

    if (heat <= 0 && currentMode === 'tree') return;  // 静止：交给 group 自转
    heat -= dt;

    const t = clock.elapsedTime;
    const k = damp(currentMode === 'scatter' ? 2.4 : 2.8, dt);

    for (const p of particles) {
      if (p.isDust) {
        if (currentMode === 'tree') {
          p.holder.scale.setScalar(0);
        } else {
          p.holder.scale.setScalar(p.baseScale * (0.7 + 0.35 * Math.sin(t * 3 + p.phase)));
        }
      } else {
        p.holder.scale.setScalar(
          p.baseScale * (currentMode === 'scatter' ? 1.35 : 1)
        );
      }

      p.holder.position.lerp(currentMode === 'scatter' ? p.posScatter : p.posTree, k);

      if (currentMode === 'scatter') {
        p.holder.rotation.x += p.spin.x * dt;
        p.holder.rotation.y += p.spin.y * dt;
        p.holder.rotation.z += p.spin.z * dt;
      } else {
        p.holder.rotation.y += 0.12 * dt;
      }

      writeMatrix(p);
    }
    instancedMeshes.forEach((m) => { m.instanceMatrix.needsUpdate = true; });
  }

  function dispose() {
    disposed = true;
    group.removeFromParent();
    disposables.forEach((d) => d.dispose?.());
    instancedMeshes.forEach((m) => m.dispose());
  }

  return {
    group,
    star,
    particles,
    update,
    setMode,
    dispose,
    get mode() { return currentMode; },
    bounds: { R, H },
  };
}

/** 给礼物/星星准备的粒子爆点位置（世界坐标） */
export function starWorldPosition(star) {
  return star.getWorldPosition(new THREE.Vector3());
}

export { GOLDEN };
