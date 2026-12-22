// Tượng 12 con giáp 3D kiểu đồ chơi đầu to, mỗi con mang một món đồ riêng, dùng làm quân cờ. Mặt quay về +z, đứng trên mặt đế (y = 0).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const P = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4, ...o });
const GLINT = new THREE.MeshBasicMaterial({ color: '#ffffff' });
const cache = {};
const M = (c, o) => { const k = c + JSON.stringify(o || {}); return cache[k] || (cache[k] = P(c, o)); };
function tex(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
let TX = null;
function textures() {
  if (TX) return TX;
  const stripes = (bg, ln, n = 9) => tex(256, 128, (x, w, h) => {
    x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = ln;
    for (let k = 0; k < n; k++) { const cx = k * w / n + 10; x.beginPath(); x.moveTo(cx, 0); x.quadraticCurveTo(cx + 14, h * 0.3, cx - 4, h * 0.5); x.quadraticCurveTo(cx + 10, h * 0.7, cx + 2, h); x.lineTo(cx + 9, h); x.quadraticCurveTo(cx + 18, h * 0.7, cx + 7, h * 0.5); x.quadraticCurveTo(cx + 22, h * 0.3, cx + 9, 0); x.fill(); }
  });
  const scales = (a, b, c) => tex(128, 128, (x, w, h) => {
    x.fillStyle = a; x.fillRect(0, 0, w, h);
    for (let r = 0; r < 9; r++) for (let k = 0; k < 9; k++) { x.fillStyle = (r + k) % 3 ? b : c; x.beginPath(); x.arc(k * 16 + (r % 2) * 8, r * 16, 9, 0, Math.PI); x.fill(); }
  });
  const diamond = tex(128, 128, (x, w, h) => {
    x.fillStyle = '#7a8f2f'; x.fillRect(0, 0, w, h); x.fillStyle = '#3b4a12';
    for (let k = 0; k < 4; k++) { const y = k * 32 + 16; x.beginPath(); x.moveTo(64, y - 14); x.lineTo(86, y); x.lineTo(64, y + 14); x.lineTo(42, y); x.fill(); }
    x.fillStyle = '#c9b36a'; for (let k = 0; k < 4; k++) { const y = k * 32 + 16; x.beginPath(); x.arc(64, y, 5, 0, 7); x.fill(); }
  });
  const tabby = stripes('#9e9a94', '#5d5853', 8);
  TX = { tiger: stripes('#f08a24', '#1d1208'), tabby, dragon: scales('#1f8a4c', '#2fb865', '#e7c13b'), snake: diamond };
  return TX;
}
const add = (g, geo, mat, pos, rot, s) => {
  const m = new THREE.Mesh(geo, mat);
  if (Array.isArray(pos)) m.position.set(...pos);
  if (Array.isArray(rot)) m.rotation.set(...rot);
  if (s) Array.isArray(s) ? m.scale.set(...s) : m.scale.setScalar(s);
  g.add(m); return m;
};
const sph = r => new THREE.SphereGeometry(r, 20, 14);
const cyl = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n);
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 14);
const cone = (r, h, n = 14) => new THREE.ConeGeometry(r, h, n);
// Ống liền thon dần dọc đường cong, 2 đầu bo tròn. rad(t) = bán kính tại t (0..1)
function tube(g, pts, rad, mat, seg = 32) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), R = typeof rad === 'function' ? rad : () => rad, n = 12;
  const geo = new THREE.TubeGeometry(c, seg, 1, n, false), a = geo.attributes.position, v = new THREE.Vector3();
  for (let k = 0; k <= seg; k++) {
    const o = c.getPointAt(k / seg), r = R(k / seg);
    for (let m = 0; m <= n; m++) { const q = k * (n + 1) + m; v.fromBufferAttribute(a, q).sub(o).multiplyScalar(r).add(o); a.setXYZ(q, v.x, v.y, v.z); }
  }
  add(g, geo, mat);
  [0, 1].forEach(t => add(g, sph(R(t) * 0.998), mat, c.getPointAt(t).toArray()));
  return c;
}

// ---------- Khung chung kiểu "đầu to": cả 12 con cùng cỡ, cùng dáng đứng, mắt to, má hồng ----------
const HY = 0.385, HR = [0.172, 0.15, 0.155];          // tâm đầu và 3 bán kính đầu
const onHead = (x, y, k = 1) => HR[2] * Math.sqrt(Math.max(0, 1 - (x / HR[0]) ** 2 - (y / HR[1]) ** 2)) * k;   // z trên mặt đầu
function chibi(g, o) {
  const { fur, belly = fur, foot = fur, hand = fur, arms = [0, 0] } = o;
  add(g, sph(0.12), fur, [0, 0.15, -0.005], 0, [1, 1.12, 0.92]);
  if (belly !== fur) add(g, sph(0.09), belly, [0, 0.145, 0.045], 0, [0.95, 1.12, 0.78]);
  [-1, 1].forEach((s, k) => {
    add(g, sph(0.052), foot, [s * 0.062, 0.034, 0.05], 0, [0.95, 0.66, 1.3]);
    // tay: 0 = buông, 1 = đưa ra trước ôm đồ
    if (arms[k]) { add(g, cap(0.029, 0.06), fur, [s * 0.098, 0.19, 0.075], [1.15, 0, -s * 0.55]); add(g, sph(0.032), hand, [s * 0.066, 0.17, 0.125]); }
    else { add(g, cap(0.029, 0.07), fur, [s * 0.122, 0.175, 0.02], [0.2, 0, s * 0.5]); add(g, sph(0.031), hand, [s * 0.146, 0.13, 0.028]); }
  });
  const h = new THREE.Group(); h.position.set(0, HY, 0.012); g.add(h);
  add(h, sph(1), fur, 0, 0, HR);
  return h;
}
const INK = '#17120f';
// mắt to đen bóng 2 điểm sáng + má hồng
function face(h, { x = 0.076, y = 0.004, r = 0.029, blush = '#ff8f8f', eyes = true } = {}) {
  [-1, 1].forEach(s => {
    if (eyes) {
      const e = new THREE.Group(); e.position.set(s * x, y, onHead(x, y, 0.97)); e.rotation.y = s * 0.42; h.add(e);
      add(e, sph(r), M(INK, { roughness: 0.12, clearcoat: 1 }), 0, 0, [0.92, 1.18, 0.5]);
      add(e, sph(r * 0.36), GLINT, [r * 0.28, r * 0.5, r * 0.42]);
      add(e, sph(r * 0.17), GLINT, [-r * 0.32, -r * 0.45, r * 0.46]);
    }
    const bx = 0.118, by = -0.045, b = add(h, sph(0.024), M(blush, { roughness: 0.9, clearcoat: 0 }), [s * bx, by, onHead(bx, by, 0.985)], 0, [1.15, 0.72, 0.3]);
    b.rotation.y = s * 0.85;
  });
}
const nose = (h, mat, y = -0.028, r = 0.016, z = 0) => add(h, sph(r), mat, [0, y, onHead(0, y) + z], 0, [1.3, 0.85, 0.8]);
// miệng cười chữ w
function smile(h, y = -0.058, z = 0) {
  [-1, 1].forEach(s => add(h, new THREE.TorusGeometry(0.014, 0.0035, 6, 12, Math.PI), M(INK), [s * 0.014, y, onHead(0.014, y) + z + 0.002], [0.25, 0, Math.PI]));
}
// mõm phồng (trâu, heo, chó, khỉ, ngựa, rồng...)
const muzzle = (h, mat, w, hh, d, y = -0.05, z = 0.128) => add(h, sph(1), mat, [0, y, z], 0, [w, hh, d]);
const nostrils = (h, x, y, z, r = 0.009) => [-1, 1].forEach(s => add(h, sph(r), M('#2a1b18'), [s * x, y, z], 0, [0.8, 1.1, 0.5]));
// vằn ôm sát khối tròn: cung tròn tại mặt cắt x (−1..1), từ góc a dài l (0 = phía sau, π/2 = đỉnh)
function stripe(h, c, R, x, a, l, mat, w = 0.055) {
  const q = new THREE.Group(); q.position.set(...c); q.scale.set(...R); h.add(q);
  const r = Math.sqrt(1 - x * x); add(q, new THREE.TorusGeometry(r, w, 6, 16, l), mat, [x, 0, 0], [0, Math.PI / 2, a]);
  [a, a + l].forEach(t => add(q, sph(w), mat, [x, Math.sin(t) * r, -Math.cos(t) * r]));
}
const BR = [0.12, 0.1344, 0.1104], BC = [0, 0.15, -0.005];
const GOLD = () => M('#ffc928', { metalness: 0.35, roughness: 0.3, emissive: '#8a5b00', emissiveIntensity: 0.45 });
const pair = f => [-1, 1].forEach(f);
let checker = null;   // khăn rằn
const khanRan = () => checker || (checker = P('#ffffff', { roughness: 0.85, clearcoat: 0, map: tex(128, 32, (x, w, h) => {
  x.fillStyle = '#f7f4ea'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(25,25,30,.62)';
  for (let k = 0; k < 16; k += 2) x.fillRect(k * 8, 0, 8, h); for (let k = 0; k < 4; k += 2) x.fillRect(0, k * 8, w, 8);
}) }));
const scarf = (g, mat) => {
  add(g, new THREE.TorusGeometry(0.092, 0.025, 10, 28), mat, [0, 0.247, 0.006], [Math.PI / 2, 0, 0], [1.05, 0.95, 1]);
  add(g, new THREE.BoxGeometry(0.05, 0.095, 0.014), mat, [0.052, 0.195, 0.106], [-0.12, 0.35, 0.2]);
};

const BUILD = [
  // 0 Tý - Chuột: ôm đồng xu
  (g) => {
    const fur = M('#a4a7b3'), pink = M('#f7a8ba'), belly = M('#f0ece4');
    const h = chibi(g, { fur, belly, foot: pink, hand: pink, arms: [1, 1] });
    face(h); nose(h, pink, -0.03, 0.02, 0.006); smile(h);
    pair(s => {
      add(h, sph(0.085), fur, [s * 0.14, 0.125, -0.02], [0, s * 0.35, 0], [1, 1, 0.32]);
      add(h, sph(0.062), pink, [s * 0.143, 0.123, -0.002], [0, s * 0.35, 0], [1, 1, 0.28]);
      [0.012, -0.014].forEach(d => add(h, cyl(0.0022, 0.0022, 0.09, 4), M('#ffffff'), [s * 0.15, -0.04 + d, 0.1], [0, s * 0.5, Math.PI / 2 + s * d * 10]));
    });
    add(g, cyl(0.062, 0.062, 0.018, 26), GOLD(), [0, 0.172, 0.142], [Math.PI / 2, 0, 0]);
    add(g, new THREE.TorusGeometry(0.047, 0.005, 6, 24), M('#c98a00'), [0, 0.172, 0.152]);
    add(g, new THREE.BoxGeometry(0.024, 0.024, 0.006), M('#c98a00'), [0, 0.172, 0.152], [0, 0, Math.PI / 4]);
    tube(g, [[0, 0.07, -0.1], [0.08, 0.04, -0.19], [0.18, 0.09, -0.17], [0.2, 0.19, -0.12]], t => 0.015 - 0.009 * t, pink);
  },
  // 1 Sửu - Trâu: đội nón lá
  (g) => {
    const skin = M('#5d6470'), light = M('#a9b0ba'), hoof = M('#2d3036'), horn = M('#f0e3c4', { roughness: 0.35 });
    const h = chibi(g, { fur: skin, belly: M('#79818d'), foot: hoof, hand: hoof });
    face(h, { y: 0.022 }); muzzle(h, light, 0.088, 0.052, 0.055); nostrils(h, 0.032, -0.038, 0.176, 0.011);
    pair(s => {
      tube(h, [[s * 0.12, 0.075, 0], [s * 0.215, 0.085, 0.005], [s * 0.262, 0.15, 0.012], [s * 0.225, 0.215, 0.012]], t => 0.033 - 0.024 * t, horn, 22);
      add(h, sph(0.042), skin, [s * 0.185, 0.015, -0.02], [0, 0, s * -0.35], [1.35, 0.62, 0.5]);
    });
    const hat = new THREE.Group(); hat.position.set(0, 0.122, -0.02); hat.rotation.x = -0.16; h.add(hat); g.userData.hat = hat;
    add(hat, cone(0.178, 0.125, 28), M('#ecd9a0', { roughness: 0.8, clearcoat: 0 }), [0, 0.06, 0]);
    [0.3, 0.62, 0.9].forEach(k => add(hat, new THREE.TorusGeometry(0.178 * k, 0.003, 6, 30), M('#c4a45e'), [0, 0.126 - 0.125 * k, 0], [Math.PI / 2, 0, 0]));
    tube(g, [[0, 0.14, -0.105], [0.03, 0.12, -0.165], [0.05, 0.07, -0.18]], 0.011, skin, 12); add(g, sph(0.022), hoof, [0.052, 0.058, -0.182], 0, [1, 1.4, 1]);
  },
  // 2 Dần - Hổ: đeo kính râm
  (g) => {
    const fur = M('#f79a2c'), white = M('#fff6e8'), dark = M('#2a1608'), pink = M('#f2849a');
    const h = chibi(g, { fur, belly: white, foot: white, hand: white });
    face(h, { eyes: false }); pair(s => add(h, sph(0.045), white, [s * 0.03, -0.055, 0.128], 0, [1, 0.78, 0.7])); nose(h, pink, -0.03, 0.018, 0.012); smile(h, -0.066, 0.014);
    pair(s => {
      add(h, sph(0.052), fur, [s * 0.118, 0.122, -0.01], 0, [1, 1, 0.55]); add(h, sph(0.032), white, [s * 0.12, 0.122, 0.016], 0, [1, 1, 0.4]);
      const L = add(h, sph(0.05), M('#15151a', { roughness: 0.08, clearcoat: 1 }), [s * 0.066, 0.018, onHead(0.066, 0.018) + 0.012], 0, [1.05, 0.78, 0.28]); L.rotation.y = s * 0.32;
      add(h, sph(0.012), GLINT, [s * 0.066 - 0.018, 0.034, onHead(0.066, 0.018) + 0.025], 0, [1.3, 0.6, 0.3]);
      [[0.5, 0.15, 0.75], [0.76, 0.3, 0.9], [0.93, 0.2, 1.2]].forEach(([x, a, l]) => stripe(h, [0, 0, 0], HR, s * x, a, l, dark));
      [[0.45, -0.5, 0.8], [0.8, -0.3, 0.9]].forEach(([x, a, l]) => stripe(g, BC, BR, s * x, a, l, dark, 0.065));
    });
    add(h, cap(0.006, 0.03), dark, [0, 0.022, 0.166], [0, 0, Math.PI / 2]);
    [[0, 0.118, 0.05], [-0.03, 0.108, 0.034], [0.03, 0.108, 0.034]].forEach(([x, y, l]) => add(h, cap(0.0085, l * 0.6), dark, [x, y, onHead(x, y) + 0.001], [-0.95, 0, 0], [1, 1, 0.6]));
    const c = tube(g, [[0, 0.09, -0.1], [0.06, 0.08, -0.19], [0.13, 0.17, -0.2], [0.13, 0.28, -0.17]], 0.023, fur);
    [0.35, 0.6].forEach(t => { const p = c.getPointAt(t); add(g, sph(0.025), dark, p.toArray(), 0, [1, 0.5, 1]); }); add(g, sph(0.028), dark, [0.13, 0.285, -0.17]);
  },
  // 3 Mão - Mèo: cầm ly cà phê sữa đá
  (g) => {
    const fur = M('#b3aca4'), white = M('#fbf8f2'), pink = M('#f59db3'), dark = M('#6d655e');
    const h = chibi(g, { fur, belly: white, foot: white, hand: white, arms: [1, 1] });
    face(h); pair(s => add(h, sph(0.036), white, [s * 0.024, -0.054, 0.13], 0, [1, 0.78, 0.7])); nose(h, pink, -0.034, 0.012, 0.01); smile(h, -0.06, 0.012);
    pair(s => {
      add(h, cone(0.062, 0.105, 18), fur, [s * 0.108, 0.148, -0.005], [0, 0, s * -0.42], [1, 1, 0.55]); add(h, cone(0.038, 0.07, 18), pink, [s * 0.108, 0.142, 0.014], [0, 0, s * -0.42], [1, 1, 0.4]);
      [0.012, -0.012].forEach(d => add(h, cyl(0.0022, 0.0022, 0.085, 4), M('#ffffff'), [s * 0.155, -0.045 + d, 0.095], [0, s * 0.5, Math.PI / 2 + s * d * 12]));
    });
    [-0.028, 0, 0.028].forEach(x => add(h, cap(0.008, 0.032), dark, [x, 0.112, onHead(x, 0.112) + 0.001], [-0.9, 0, 0], [1, 1, 0.6]));
    pair(s => { stripe(h, [0, 0, 0], HR, s * 0.55, 0.2, 0.7, dark); stripe(h, [0, 0, 0], HR, s * 0.86, 0.3, 0.9, dark); stripe(g, BC, BR, s * 0.6, -0.4, 0.8, dark); });
    // ly cà phê: đáy sữa, thân nâu, nắp, ống hút
    add(g, cyl(0.036, 0.032, 0.03, 18), M('#fff3d6'), [0, 0.128, 0.142]); add(g, cyl(0.043, 0.036, 0.07, 18), M('#7a4522', { roughness: 0.2 }), [0, 0.178, 0.142]);
    add(g, cyl(0.047, 0.047, 0.012, 18), white, [0, 0.219, 0.142]); add(g, cyl(0.006, 0.006, 0.08, 8), M('#e53935'), [0.012, 0.252, 0.148], [0.25, 0, -0.2]);
    tube(g, [[0, 0.06, -0.1], [0.12, 0.04, -0.15], [0.2, 0.12, -0.1], [0.185, 0.21, -0.06]], t => 0.025 - 0.006 * t, fur); add(g, sph(0.022), dark, [0.185, 0.215, -0.06]);
  },
  // 4 Thìn - Rồng: ôm ngọc, sừng vàng, bờm lửa
  (g) => {
    const T = textures(); const sc = P('#ffffff', { map: T.dragon, roughness: 0.4, clearcoat: 0.7 }), green = M('#35b567'), gold = M('#f7c531', { metalness: 0.45, roughness: 0.3 }), red = M('#ee4035'), cream = M('#fbeab0');
    const h = chibi(g, { fur: green, belly: cream, foot: green, hand: green, arms: [1, 1] });
    [0.1, 0.14, 0.18].forEach(y => add(g, new THREE.TorusGeometry(0.052, 0.0035, 6, 16, Math.PI), M('#e0bf62'), [0, y, 0.095], [Math.PI / 2 - 0.1, 0, Math.PI], [1, 0.5, 1]));
    face(h, { y: 0.024 }); muzzle(h, M('#5fd08a'), 0.08, 0.046, 0.058, -0.046, 0.128); nostrils(h, 0.026, -0.022, 0.177, 0.009);
    pair(s => {
      tube(h, [[s * 0.06, 0.125, -0.01], [s * 0.095, 0.2, -0.03], [s * 0.085, 0.265, -0.065]], t => 0.021 - 0.013 * t, gold, 16); tube(h, [[s * 0.088, 0.19, -0.028], [s * 0.13, 0.225, -0.03]], t => 0.012 - 0.006 * t, gold, 6);
      tube(h, [[s * 0.062, -0.045, 0.165], [s * 0.14, -0.05, 0.175], [s * 0.2, -0.005, 0.14], [s * 0.225, 0.045, 0.12]], t => 0.007 - 0.004 * t, gold, 18);
      [[0.16, 0.035, 0.9], [0.17, -0.015, 1.35], [0.15, -0.065, 1.8]].forEach(([x, y, a]) => add(h, cone(0.03, 0.085, 10), red, [s * (x + 0.02), y, -0.035], [0, 0, -s * a], [1, 1, 0.5]));
    });
    [[0.145, 0.02], [0.12, -0.075], [0.05, -0.135]].forEach(([y, z], k) => add(h, cone(0.028, 0.07, 10), red, [0, y, z], [-0.35 - k * 0.6, 0, 0], [0.55, 1, 1]));
    const c = tube(g, [[0, 0.09, -0.09], [0.07, 0.05, -0.19], [0.18, 0.08, -0.17], [0.21, 0.19, -0.11], [0.17, 0.27, -0.09]], t => 0.047 - 0.034 * t, sc, 36);
    [0.25, 0.42, 0.58, 0.74].forEach(t => { const p = c.getPointAt(t), n = new THREE.Vector3(p.x, 0, p.z).normalize(); add(g, cone(0.015, 0.04, 8), red, [p.x + n.x * 0.035, p.y + 0.025, p.z + n.z * 0.035], [n.z * 0.9, 0, -n.x * 0.9]); });
    add(g, sph(0.034), red, [0.165, 0.29, -0.088], [0, 0, 0.4], [0.6, 1.4, 0.6]);
    add(g, sph(0.05), M('#fff0b8', { emissive: '#ffae00', emissiveIntensity: 0.6, roughness: 0.1 }), [0, 0.18, 0.142]);
  },
  // 5 Tỵ - Rắn: thân liền cuộn tròn, quàng khăn đỏ, thè lưỡi
  (g) => {
    const T = textures(); const map = T.snake.clone(); map.repeat.set(10, 1); map.needsUpdate = true;
    const sk = P('#ffffff', { map, roughness: 0.35, clearcoat: 0.8 }), green = M('#9cb53f'), belly = M('#f3e9ae');
    const pts = []; for (let k = 0; k <= 26; k++) { const a = k / 26 * Math.PI * 4.1 + 0.6, r = 0.145 - Math.max(0, k - 12) * 0.0045; pts.push([Math.cos(a) * r, 0.042 + k * 0.0052, Math.sin(a) * r]); }
    const l = pts[26]; pts.push([l[0] * 0.55, 0.235, l[2] * 0.4 - 0.01], [0, 0.29, -0.01], [0, 0.36, 0]);
    tube(g, pts, t => (t < 0.25 ? 0.014 + t * 0.132 : 0.047), sk, 130);
    add(g, sph(0.1), green, [0, 0.07, 0], 0, [1, 0.6, 1]);
    const h = new THREE.Group(); h.position.set(0, HY, 0.012); g.add(h); add(h, sph(1), green, 0, 0, HR);
    face(h, { y: 0.012 }); muzzle(h, belly, 0.07, 0.036, 0.04, -0.062, 0.115); nostrils(h, 0.016, -0.026, onHead(0.016, -0.026), 0.006); 
    stripe(h, [0, 0, 0], HR, 0, 0.1, 1.5, M('#6f8428'), 0.07);
    add(g, new THREE.TorusGeometry(0.057, 0.024, 10, 24), M('#e23b34', { roughness: 0.85, clearcoat: 0 }), [0, 0.243, -0.004], [Math.PI / 2, 0, 0]); add(g, new THREE.BoxGeometry(0.044, 0.09, 0.014), M('#e23b34', { roughness: 0.85, clearcoat: 0 }), [0.04, 0.195, 0.068], [-0.1, 0.3, 0.2]);
    const tg = new THREE.Group(); tg.position.set(0, -0.07, 0.148); h.add(tg);
    add(tg, cyl(0.005, 0.005, 0.05, 6), M('#e53935'), [0, 0, 0.022], [Math.PI / 2, 0, 0]);
    pair(s => add(tg, cyl(0.004, 0.004, 0.026, 6), M('#e53935'), [s * 0.008, 0, 0.055], [Math.PI / 2, 0, -s * 0.6]));
  },
  // 6 Ngọ - Ngựa: đeo thùng giao hàng
  (g) => {
    const coat = M('#a9683a'), mane = M('#4a2a17'), hoof = M('#33241c'), cream = M('#f6e6d0');
    const h = chibi(g, { fur: coat, belly: M('#c98a58'), foot: hoof, hand: hoof });
    face(h, { y: 0.03 }); muzzle(h, cream, 0.084, 0.062, 0.066, -0.05, 0.128); nostrils(h, 0.03, -0.034, 0.187, 0.01); add(h, new THREE.TorusGeometry(0.02, 0.0035, 6, 14, Math.PI), M(INK), [0, -0.068, 0.186], [0.3, 0, Math.PI]);
    add(h, sph(0.028), cream, [0, 0.055, onHead(0, 0.055) - 0.004], [-0.35, 0, 0], [0.75, 1.5, 0.35]);
    pair(s => { add(h, cone(0.038, 0.1, 16), coat, [s * 0.082, 0.17, -0.015], [0, 0, s * -0.22], [1, 1, 0.6]); add(h, cone(0.022, 0.066, 16), cream, [s * 0.082, 0.165, 0.002], [0, 0, s * -0.22], [1, 1, 0.5]); });
    [[0.15, 0.06, 0.05], [0.165, 0.01, 0.056], [0.14, -0.06, 0.056], [0.085, -0.115, 0.052], [0.02, -0.14, 0.046], [-0.05, -0.135, 0.04]].forEach(([y, z, r]) => add(h, sph(r), mane, [0, y, z], 0, [0.75, 1, 1]));
    add(h, sph(0.036), mane, [0.022, 0.125, 0.092], [0.5, 0, 0.5], [0.8, 1.25, 0.6]);
    // thùng giao hàng sau lưng
    const bag = M('#12a150', { roughness: 0.6 }); add(g, new THREE.BoxGeometry(0.17, 0.16, 0.12), bag, [0, 0.165, -0.165]); add(g, new THREE.BoxGeometry(0.176, 0.022, 0.126), M('#0b7a3b'), [0, 0.25, -0.165]); add(g, new THREE.BoxGeometry(0.1, 0.045, 0.004), M('#ffffff'), [0, 0.17, -0.227]);
    pair(s => add(g, new THREE.TorusGeometry(0.07, 0.009, 8, 20), M('#0b7a3b'), [s * 0.074, 0.19, 0.02], [0, Math.PI / 2 - s * 0.25, 0], [1, 0.95, 1]));
    tube(g, [[0.03, 0.07, -0.1], [0.12, 0.08, -0.2], [0.17, 0.04, -0.22]], t => 0.02 + 0.022 * Math.sin(t * 3), mane, 18);
  },
  // 7 Mùi - Dê: ôm ổ bánh mì
  (g) => {
    const wool = M('#fffaf0', { roughness: 0.95, clearcoat: 0 }), skin = M('#efdcc0'), horn = M('#a78a5b', { roughness: 0.45 }), hoof = M('#5a4a3c');
    const h = chibi(g, { fur: skin, foot: hoof, hand: hoof, arms: [1, 1] });
    for (let k = 0; k < 16; k++) { const a = k * 2.4, y = 0.075 + (k / 16) * 0.15, r = 0.1 * Math.sin((y - 0.01) / 0.28 * Math.PI) ** 0.5; const z = Math.sin(a) * r - 0.01; add(g, sph(0.045), wool, [Math.cos(a) * r * 1.02, y, z]); }
    face(h, { y: 0.012 }); muzzle(h, M('#fbeedb'), 0.062, 0.042, 0.042, -0.05, 0.128); nose(h, M('#d98a86'), -0.034, 0.012, 0.016); smile(h, -0.056, 0.022);
    add(h, sph(0.026), wool, [0, -0.112, 0.128], [-0.3, 0, 0], [0.9, 1.5, 0.8]);
    [[0, 0.135, 0.05], [-0.05, 0.128, 0.03], [0.05, 0.128, 0.03], [0, 0.15, 0], [-0.045, 0.142, -0.03], [0.045, 0.142, -0.03]].forEach(p => add(h, sph(0.042), wool, p));
    pair(s => {
      tube(h, [[s * 0.075, 0.115, -0.01], [s * 0.12, 0.195, -0.04], [s * 0.185, 0.2, -0.085], [s * 0.205, 0.14, -0.09]], t => 0.027 - 0.018 * t, horn, 22);
      add(h, sph(0.045), skin, [s * 0.19, 0.02, -0.01], [0, 0, -s * 0.5], [1.35, 0.55, 0.45]);
    });
    // bánh mì: vỏ vàng nâu, rau và chả ló ra
    const b = new THREE.Group(); b.position.set(0, 0.178, 0.146); b.rotation.z = 0.35; g.add(b);
    add(b, cap(0.036, 0.13), M('#d9933d', { roughness: 0.7 }), [0, 0, 0], [0, 0, Math.PI / 2], [0.85, 1, 1]);
    [-0.045, 0, 0.045].forEach(x => add(b, cap(0.007, 0.03), M('#f6d79a'), [x, 0.022, 0.024], [0.6, 0, 0.7], [1, 1, 0.5])); add(b, cap(0.012, 0.11), M('#5cb340'), [0, -0.004, 0.032], [0, 0, Math.PI / 2], [0.8, 1, 0.6]); add(b, cap(0.008, 0.09), M('#e8696b'), [0, -0.014, 0.034], [0, 0, Math.PI / 2], [0.8, 1, 0.6]);
    add(g, sph(0.04), wool, [0, 0.12, -0.125]);
  },
  // 8 Thân - Khỉ: ôm trái chuối
  (g) => {
    const fur = M('#8a5430'), skin = M('#f8d3ab');
    const h = chibi(g, { fur, belly: skin, foot: skin, hand: skin, arms: [1, 1] });
    pair(s => add(h, sph(0.075), skin, [s * 0.052, 0.012, 0.088], 0, [1, 1, 0.92])); muzzle(h, skin, 0.1, 0.066, 0.07, -0.052, 0.094);
    face(h, { x: 0.062, y: 0.012 }); h.children.filter(o => o.isGroup).forEach(e => { e.position.z += 0.022; }); nostrils(h, 0.011, -0.03, 0.163, 0.006); add(h, new THREE.TorusGeometry(0.028, 0.004, 6, 16, Math.PI), M(INK), [0, -0.055, 0.162], [0.25, 0, Math.PI]);
    pair(s => { add(h, sph(0.056), fur, [s * 0.18, 0, -0.01], 0, [0.75, 1, 0.55]); add(h, sph(0.036), skin, [s * 0.186, 0, 0.012], 0, [0.75, 1, 0.45]); });
    tube(h, [[0, 0.14, 0], [0.01, 0.185, 0.01], [0.035, 0.2, 0.03]], t => 0.016 - 0.01 * t, fur, 10); tube(h, [[-0.015, 0.138, 0], [-0.03, 0.175, 0.01], [-0.05, 0.18, 0.025]], t => 0.013 - 0.008 * t, fur, 10);
    tube(g, [[-0.075, 0.215, 0.145], [-0.035, 0.165, 0.158], [0.03, 0.155, 0.158], [0.085, 0.2, 0.145]], t => 0.012 + 0.02 * Math.sin(Math.PI * Math.min(1, Math.max(0, t))), M('#ffd93b'), 22); add(g, sph(0.012), M('#6d4c2a'), [0.09, 0.206, 0.144]); add(g, sph(0.011), M('#6d4c2a'), [-0.079, 0.219, 0.144]);
    tube(g, [[0, 0.07, -0.1], [0.08, 0.05, -0.19], [0.18, 0.13, -0.19], [0.17, 0.24, -0.16], [0.1, 0.25, -0.17], [0.115, 0.19, -0.18]], t => 0.018 - 0.004 * t, fur, 36);
  },
  // 9 Dậu - Gà: quấn khăn rằn
  (g) => {
    const feather = M('#f5a33a'), cream = M('#fff1d2'), red = M('#ea2f2a'), beak = M('#ffc22e'), wing = M('#cf6a21');
    const h = chibi(g, { fur: feather, belly: cream, foot: beak, hand: wing });
    pair(s => add(g, sph(0.075), wing, [s * 0.122, 0.16, -0.005], [0.2, 0, s * 0.3], [0.42, 1.05, 0.85]));
    face(h, { y: 0.012 }); add(h, cone(0.036, 0.075, 16), beak, [0, -0.035, onHead(0, -0.035) + 0.026], [Math.PI / 2 + 0.12, 0, 0], [1.1, 1, 0.75]);
    pair(s => add(h, sph(0.022), red, [s * 0.017, -0.088, 0.128], 0, [0.8, 1.35, 0.7]));
    [[0.142, 0.075, 0.034], [0.172, 0.03, 0.043], [0.166, -0.025, 0.038], [0.138, -0.07, 0.03]].forEach(([y, z, r]) => add(h, sph(r), red, [0, y, z], 0, [0.6, 1.15, 1]));
    ['#14694f', '#1d4f8a', '#2b2f3a', '#1d4f8a', '#14694f'].forEach((c, k) => { const x = (k - 2) * 0.034; tube(g, [[x * 0.4, 0.12, -0.08], [x * 1.1, 0.2, -0.17], [x * 1.7, 0.29 - Math.abs(k - 2) * 0.012, -0.2], [x * 2, 0.31 - Math.abs(k - 2) * 0.022, -0.27]], t => 0.014 + 0.024 * Math.sin(Math.PI * Math.min(0.9, t * 0.9)), M(c), 20); });
    scarf(g, khanRan());
  },
  // 10 Tuất - Chó: vòng cổ lục lạc
  (g) => {
    const fur = M('#e39a45'), cream = M('#fff2df'), dark = M(INK), red = M('#d62828');
    const h = chibi(g, { fur, belly: cream, foot: cream, hand: cream });
    pair(s => { add(h, sph(0.06), cream, [s * 0.078, -0.052, 0.086], 0, [1, 0.85, 0.75]); add(h, sph(0.014), cream, [s * 0.062, 0.062, onHead(0.062, 0.062) - 0.002], 0, [1.3, 0.8, 0.5]); });
    muzzle(h, cream, 0.066, 0.05, 0.055, -0.048, 0.126); face(h, { y: 0.012 }); nose(h, dark, -0.026, 0.018, 0.032); smile(h, -0.056, 0.032); add(h, sph(0.015), M('#f4728c'), [0, -0.078, 0.166], [0.3, 0, 0], [0.9, 1.2, 0.5]);
    pair(s => { add(h, cone(0.058, 0.1, 18), fur, [s * 0.108, 0.142, -0.005], [0, 0, s * -0.38], [1, 1, 0.6]); add(h, cone(0.035, 0.065, 18), cream, [s * 0.108, 0.137, 0.015], [0, 0, s * -0.38], [1, 1, 0.45]); });
    add(g, new THREE.TorusGeometry(0.09, 0.016, 10, 28), red, [0, 0.25, 0.006], [Math.PI / 2, 0, 0]); add(g, sph(0.025), GOLD(), [0, 0.225, 0.112]); add(g, sph(0.007), dark, [0, 0.217, 0.135]);
    tube(g, [[0, 0.11, -0.1], [0.02, 0.19, -0.17], [0.06, 0.25, -0.14], [0.05, 0.21, -0.1]], t => 0.034 - 0.008 * t, fur, 24); add(g, sph(0.027), cream, [0.05, 0.208, -0.1]);
  },
  // 11 Hợi - Heo: cầm bao lì xì
  (g) => {
    const skin = M('#ffb3c4'), pink = M('#ff8ba6'), hoof = M('#d4627f');
    const h = chibi(g, { fur: skin, belly: M('#ffd0da'), foot: hoof, hand: hoof, arms: [1, 1] });
    face(h, { y: 0.02, blush: '#ff6f91' }); add(h, cyl(0.05, 0.054, 0.05, 24), pink, [0, -0.038, 0.158], [Math.PI / 2, 0, 0], [1.2, 1, 0.9]); pair(s => add(h, sph(0.011), M('#a63a5a'), [s * 0.022, -0.038, 0.183], 0, [0.8, 1.35, 0.4])); add(h, new THREE.TorusGeometry(0.022, 0.0035, 6, 14, Math.PI), M('#8a2f49'), [0, -0.09, 0.128], [0.5, 0, Math.PI]);
    pair(s => { add(h, cone(0.056, 0.09, 18), skin, [s * 0.112, 0.138, 0.012], [0.45, 0, s * -0.5], [1, 1, 0.5]); add(h, cone(0.034, 0.055, 18), pink, [s * 0.113, 0.134, 0.032], [0.45, 0, s * -0.5], [1, 1, 0.4]); });
    add(g, new THREE.BoxGeometry(0.09, 0.12, 0.012), M('#d81f26'), [0, 0.168, 0.148], [-0.1, 0, 0]); add(g, new THREE.BoxGeometry(0.092, 0.03, 0.014), M('#a81218'), [0, 0.213, 0.1435], [-0.1, 0, 0]); add(g, cyl(0.021, 0.021, 0.006, 20), GOLD(), [0, 0.165, 0.157], [Math.PI / 2 - 0.1, 0, 0]);
    const pts = []; for (let k = 0; k <= 18; k++) { const a = k / 18 * Math.PI * 3.4; pts.push([Math.cos(a) * 0.022, 0.13 + Math.sin(a) * 0.022, -0.105 - k * 0.0042]); }
    tube(g, pts, 0.0085, pink, 40);
  },
];

// Gộp các khối cùng vật liệu thành 1 lưới (mỗi tượng còn khoảng 5–10 lệnh vẽ); giữ riêng nhánh skip
function merge(root, skip) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), by = new Map();
  for (const c of [...root.children]) {
    if (c === skip) continue;
    c.traverse(o => { if (!o.isMesh) return; const geo = o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)); (by.get(o.material) || by.set(o.material, []).get(o.material)).push(geo); });
    root.remove(c);
  }
  for (const [m, list] of by) root.add(new THREE.Mesh(mergeGeometries(list), m));
}

// Tạo tượng con giáp (cao khoảng 0.5–0.6). userData.top = độ cao đỉnh đầu
export function makeFigure(z) {
  const g = new THREE.Group();
  (BUILD[z] || BUILD[0])(g);
  const hat = g.userData.hat;
  if (hat) { g.updateMatrixWorld(true); g.attach(hat); merge(hat); }
  merge(g, hat);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.updateMatrixWorld(true);
  g.userData.top = new THREE.Box3().setFromObject(g).max.y;
  g.userData.head = new THREE.Vector3(0, HY + HR[1] - 0.012, 0);   // đỉnh đầu (để đội mũ, phụ kiện)
  return g;
}
