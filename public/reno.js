// Tân trang nhà/khách sạn sau khi trả tiền thẻ sửa chữa (chỉ là hình ảnh, tối đa 3 bậc):
//  bậc 1: bệ đá viền vàng, dây đèn, chậu hoa · bậc 2: thêm thảm đỏ và ngôi sao vàng · bậc 3: vương miện, cột vàng, hàng rào hoa
import * as THREE from 'three';

const M = {};
const mat = (k, o) => M[k] || (M[k] = new THREE.MeshStandardMaterial({ roughness: 0.6, ...o }));
const gold = () => mat('gold', { color: '#ffc928', metalness: 0.3, roughness: 0.3, emissive: '#c98a00', emissiveIntensity: 0.4 });
const glow = c => mat('g' + c, { color: c, emissive: c, emissiveIntensity: 0.95 });

// obj: công trình (mặt tiền +z). Gọi trước khi gộp lưới.
export function addReno(obj, tier) {
  const bb = new THREE.Box3().setFromObject(obj), add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; obj.add(o); return o; };
  const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2 - 0.03, H = bb.max.y;
  const X = Math.min(0.47, (bb.max.x - bb.min.x) / 2 + 0.08), Z = Math.min(0.46, (bb.max.z - bb.min.z) / 2 + 0.05);
  // bệ
  add(new THREE.BoxGeometry(2 * X, 0.03, 2 * Z), gold(), cx, 0.015, cz);
  add(new THREE.BoxGeometry(2 * X - 0.05, 0.036, 2 * Z - 0.05), mat('stone', { color: '#fff6e0' }), cx, 0.019, cz);
  // 4 cột + dây đèn võng giữa các cột
  const ph = Math.min(0.62, Math.max(0.3, H * 0.6)), cs = [[-X, Z], [X, Z], [X, -Z], [-X, -Z]].map(([x, z]) => [cx + x * 0.96, cz + z * 0.96]);
  const cols = ['#ffd21f', '#ff5a8a', '#5ad1ff', '#7dff8a'], bulb = new THREE.OctahedronGeometry(0.024), pole = new THREE.CylinderGeometry(0.013, 0.017, ph, 6), knob = new THREE.SphereGeometry(0.03, 8, 6);
  cs.forEach(([x, z], k) => {
    add(pole, tier > 2 ? gold() : mat('white', { color: '#fff' }), x, ph / 2, z); add(knob, gold(), x, ph + 0.015, z);
    const [x1, z1] = cs[(k + 1) % 4], n = k % 2 ? 4 : 7;
    for (let j = 1; j < n; j++) { const f = j / n; add(bulb, glow(cols[(j + k) % 4]), x + (x1 - x) * f, ph - 0.36 * ph * 4 * f * (1 - f), z + (z1 - z) * f); }
  });
  // chậu hoa 2 bên cửa
  const pot = new THREE.CylinderGeometry(0.04, 0.03, 0.05, 8), leaf = new THREE.IcosahedronGeometry(0.052, 0), petal = new THREE.OctahedronGeometry(0.02);
  const shrub = (x, z, c) => { add(pot, mat('pot', { color: '#c4562f' }), x, 0.06, z); add(leaf, mat('leaf', { color: '#2e9e4a', flatShading: true }), x, 0.115, z); for (let k = 0; k < 4; k++) add(petal, mat('p' + c, { color: c }), x + Math.cos(k * 1.57) * 0.036, 0.145, z + Math.sin(k * 1.57) * 0.036); };
  shrub(cx - X * 0.55, cz + Z * 0.86, '#ff4f8b'); shrub(cx + X * 0.55, cz + Z * 0.86, '#ffd21f');
  if (tier >= 2) add(new THREE.BoxGeometry(0.13, 0.012, 0.2), mat('carpet', { color: '#d3202f' }), cx, 0.043, cz + Z - 0.06);
  if (tier === 2) {
    const s = new THREE.Shape(); for (let k = 0; k < 10; k++) { const a = Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 0.05 : 0.115; s[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    add(new THREE.CylinderGeometry(0.01, 0.01, 0.12, 5), gold(), cx, H + 0.04, cz); add(new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false }), glow('#ffd21f'), cx, H + 0.2, cz - 0.02);
  }
  if (tier >= 3) {
    add(new THREE.CylinderGeometry(0.15, 0.13, 0.07, 14, 1, true), Object.assign(gold(), { side: THREE.DoubleSide }), cx, H + 0.06, cz);
    for (let k = 0; k < 5; k++) { const a = k * 1.2566 + Math.PI / 2, x = cx + Math.cos(a) * 0.14, z = cz + Math.sin(a) * 0.14; add(new THREE.ConeGeometry(0.035, 0.13, 6), gold(), x, H + 0.15, z); add(bulb, glow(k % 2 ? '#ff5a8a' : '#5ad1ff'), x, H + 0.22, z); }
    for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) { const z = cz - Z * 0.7 + k * Z * 0.42; add(leaf, mat('leaf'), cx + sx * X * 0.95, 0.06, z); add(petal, mat('p' + (k % 2 ? '#ff4f8b' : '#ffd21f')), cx + sx * X * 0.95, 0.115, z); }
  }
  return { top: H + (tier > 1 ? 0.3 : 0.1), cx, cz };
}
