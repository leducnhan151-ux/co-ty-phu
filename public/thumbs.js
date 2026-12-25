// Ảnh thu nhỏ 3D (công trình trên thẻ mua/xây, con giáp ở phòng chờ): dựng một lần bằng đúng mô hình trên bàn, rồi nhớ lại.
import * as THREE from 'three';
import { makeBuilding } from './board3d.js';
import { makeFigure } from './figures.js';

const cache = new Map();
let R = null;
function rig() {
  if (R) return R;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#b8a98a', 2.1));
  const sun = new THREE.DirectionalLight('#fff4dc', 2.4); sun.position.set(2.5, 4, 3.5); scene.add(sun);
  return (R = { renderer, scene, cam: new THREE.PerspectiveCamera(26, 1, 0.1, 40) });
}
// Chụp 1 nhóm vật thể vừa khung hình
function shoot(key, build, { w = 176, h = 150, dir = [0.55, 0.5, 1], pad = 1.01 } = {}) {
  if (cache.has(key)) return cache.get(key);
  let url = '';
  try {
    const { renderer, scene, cam } = rig(), obj = build();
    renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    scene.add(obj);
    const b = new THREE.Box3().setFromObject(obj), c = b.getCenter(new THREE.Vector3());
    const v = new THREE.Vector3(...dir).normalize(), t = Math.tan(cam.fov * Math.PI / 360);
    // khoảng cách nhỏ nhất để cả 8 góc hộp bao nằm trong khung
    cam.position.copy(c).add(v); cam.lookAt(c); cam.updateMatrixWorld();
    const inv = cam.quaternion.clone().invert(); let d = 0;
    for (let k = 0; k < 8; k++) {
      const p = new THREE.Vector3(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z).sub(c).applyQuaternion(inv);
      d = Math.max(d, p.z + Math.abs(p.y) / t, p.z + Math.abs(p.x) / (t * cam.aspect));
    }
    cam.position.copy(c).addScaledVector(v, d * pad); cam.updateMatrixWorld();
    renderer.render(scene, cam);
    url = renderer.domElement.toDataURL('image/png');
    scene.remove(obj);
  } catch (e) { console.warn('Không dựng được ảnh 3D', e); }
  cache.set(key, url);
  return url;
}
const mat = (color, o) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
function slab(w, h, d, m, y = 0, z = 0) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(0, y + h / 2, z); return o; }

// Công trình cấp lv trên miếng đất có vạch màu nhóm (cấp 0: đất trống cắm cờ)
export function buildingThumb(t, lv, color) {
  const kind = t.type === 'property' ? t.group : t.type === 'airport' ? 'bus' : t.kind;
  return shoot(`b|${kind}|${lv}`, () => {
    const g = new THREE.Group();
    g.add(slab(1.12, 0.07, 0.86, mat('#8bc34a'), -0.07), slab(1.12, 0.075, 0.14, mat(color), -0.07, 0.36));
    if (lv || t.type !== 'property') {
      const b = makeBuilding(lv, color, t.type === 'property' ? t.group : null, t.type === 'airport', t.type === 'utility' ? t.kind : null);
      b.position.z = -0.08; g.add(b);
    } else {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.55, 8), mat('#eceff1')); pole.position.set(-0.08, 0.27, -0.08);
      const flag = slab(0.3, 0.18, 0.02, mat('#d62828'), 0.36, -0.08); flag.position.x = 0.08;
      g.add(pole, flag);
    }
    return g;
  });
}
// Tượng con giáp
export function figureThumb(z) {
  return shoot('z|' + z, () => makeFigure(z), { w: 176, h: 176, dir: [0.35, 0.28, 1] });
}
// Tượng lớn cho màn kết thúc và màn Trọn bộ
export function figureHero(z) {
  return shoot('zh|' + z, () => makeFigure(z), { w: 420, h: 420, dir: [0.35, 0.28, 1] });
}
