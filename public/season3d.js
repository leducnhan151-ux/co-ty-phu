// 5 mùa trên bàn: 0 Tết, 1 mùa nắng (phượng đỏ), 2 mùa mưa, 3 Trung thu, 4 Giáng sinh.
// Mỗi mùa có màu nền, ánh sáng, đồ trang trí đứng quanh bàn và thứ rơi trong không khí. Chỉ là hình ảnh.
import * as THREE from 'three';
import { HALF } from './board3d.js';
import { bakeBuilding } from './hotels.js';
import { makeCity } from './city3d.js';

const G = -0.3;                        // mặt bàn gỗ (đồ trang trí đứng trên đó, ngoài mép bàn cờ)
const mats = new Map();
const mat = (color, o = {}) => { const k = color + JSON.stringify(o); if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o })); return mats.get(k); };
const glow = (color, k = 0.9) => mat(color, { emissive: color, emissiveIntensity: k });
const mesh = (geo, m, x = 0, y = 0, z = 0, shadow = true) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = shadow; return o; };
const ball = (r, m, x, y, z, d = 1) => mesh(new THREE.IcosahedronGeometry(r, d), m, x, y, z);
const cyl = (r0, r1, h, m, x = 0, y = 0, z = 0, n = 8) => mesh(new THREE.CylinderGeometry(r0, r1, h, n), m, x, y + h / 2, z);
const cone = (r, h, m, x = 0, y = 0, z = 0, n = 10) => mesh(new THREE.ConeGeometry(r, h, n), m, x, y + h / 2, z);
const box = (w, h, d, m, x = 0, y = 0, z = 0) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y + h / 2, z);
const group = (...a) => { const g = new THREE.Group(); g.add(...a); return g; };
const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---------- Cây ----------
// Mai vàng / đào hồng: thân uốn, tán là nhiều cụm hoa, trồng trong chậu
function blossom(c1, c2, seed) {
  const r = rnd(seed), g = group(cyl(0.34, 0.24, 0.34, mat('#a63a1e')), cyl(0.37, 0.37, 0.07, mat('#d9a441'), 0, 0.31));
  const wood = mat('#5d4037');
  for (let k = 0; k < 6; k++) {
    const a = k * 1.05 + r() * 0.4, len = 0.75 + r() * 0.45, b = cyl(0.025, 0.055, len, wood, 0, 0, 0, 6), h = group(b);
    h.position.y = 0.45 + k * 0.1; h.rotation.set(Math.cos(a) * 0.65, 0, Math.sin(a) * 0.65); g.add(h);
    for (let j = 0; j < 5; j++) { const s = 0.1 + r() * 0.1; h.add(ball(s, mat(j % 3 ? c1 : c2, { flatShading: true }), (r() - 0.5) * 0.36, len * (0.55 + j * 0.12), (r() - 0.5) * 0.36, 0)); }
  }
  g.add(cyl(0.05, 0.08, 0.75, wood, 0, 0.35));
  return g;
}
// Phượng: tán dù rộng, đỏ rực phủ trên lá xanh
function flamboyant(seed) {
  const r = rnd(seed), g = group(cyl(0.08, 0.14, 1.15, mat('#6d4c41')));
  for (let k = 0; k < 9; k++) {
    const a = k * 0.7, d = k ? 0.3 + r() * 0.45 : 0, x = Math.cos(a) * d, z = Math.sin(a) * d, s = 0.36 + r() * 0.12;
    const leaf = ball(s, mat('#558b2f', { flatShading: true }), x, 1.2 - d * 0.15, z); leaf.scale.y = 0.5;
    const top = ball(s * 0.95, mat(k % 2 ? '#e53935' : '#ff5a36', { flatShading: true }), x, 1.34 - d * 0.15, z); top.scale.y = 0.5;
    g.add(leaf, top);
  }
  return g;
}
// Dừa
function palm(seed) {
  const r = rnd(seed), g = new THREE.Group(), tilt = (r() - 0.5) * 0.3; let x = 0;
  for (let k = 0; k < 7; k++) { g.add(cyl(0.06 - k * 0.003, 0.072 - k * 0.003, 0.27, mat(k % 2 ? '#8d6e63' : '#795548'), x, k * 0.25)); x += tilt * 0.12 * k * 0.4; }
  for (let k = 0; k < 8; k++) {
    const leaf = mesh(new THREE.ConeGeometry(0.13, 0.95, 4), mat(k % 2 ? '#2e7d32' : '#43a047', { flatShading: true })), h = group(leaf);
    leaf.scale.z = 0.25; leaf.position.y = 0.42; h.position.set(x, 1.76, 0); h.rotation.order = 'YXZ'; h.rotation.set(1.75, k * Math.PI / 4, 0); g.add(h);
  }
  for (let k = 0; k < 3; k++) g.add(ball(0.08, mat('#827717'), x + Math.cos(k * 2.1) * 0.1, 1.68, Math.sin(k * 2.1) * 0.1));
  return g;
}
function bamboo(seed) {
  const r = rnd(seed), g = new THREE.Group();
  for (let k = 0; k < 6; k++) {
    const h = 1.5 + r() * 0.8, c = group(cyl(0.035, 0.045, h, mat(k % 2 ? '#7cb342' : '#9ccc65'), 0, 0, 0, 7));
    for (let j = 1; j < 6; j++) c.add(cyl(0.05, 0.05, 0.025, mat('#558b2f'), 0, h * j / 6, 0, 7));
    for (let j = 0; j < 6; j++) { const l = mesh(new THREE.ConeGeometry(0.05, 0.42, 3), mat('#558b2f')); l.scale.z = 0.2; l.position.set(Math.cos(j * 2) * 0.16, h * (0.62 + j * 0.07), Math.sin(j * 2) * 0.16); l.rotation.set(Math.sin(j * 2) * 1.3, 0, -Math.cos(j * 2) * 1.3); c.add(l); }
    c.position.set((r() - 0.5) * 0.7, 0, (r() - 0.5) * 0.5); c.rotation.set((r() - 0.5) * 0.25, 0, (r() - 0.5) * 0.25); g.add(c);
  }
  return g;
}
// Thông Noel: tầng lá phủ tuyết, quả châu, ngôi sao
function pine(deco = false, seed = 7) {
  const r = rnd(seed), g = group(cyl(0.09, 0.11, 0.3, mat('#5d4037')));
  for (let k = 0; k < 4; k++) {
    const R = 0.72 - k * 0.15, y = 0.25 + k * 0.38;
    g.add(cone(R, 0.62, mat(k % 2 ? '#2e7d32' : '#1b5e20', { flatShading: true }), 0, y), cone(R * 0.5, 0.31, mat('#f5fbff'), 0, y + 0.325));
    if (deco) for (let j = 0; j < 7 - k; j++) { const a = j * 6.283 / (7 - k) + r(); g.add(ball(0.055, glow(['#ff3d3d', '#ffd21f', '#3da5ff', '#ff7ad1'][(j + k) % 4], 0.5), Math.cos(a) * R * 0.94, y + 0.05, Math.sin(a) * R * 0.94)); }
  }
  if (deco) { const s = mesh(star(0.2, 0.09, 0.06), glow('#ffd21f'), 0, 2.13, 0); g.add(s); }
  return g;
}

// ---------- Đồ vật ----------
function star(R, r, d) {
  const s = new THREE.Shape(); for (let k = 0; k < 10; k++) { const a = Math.PI / 2 + k * Math.PI / 5, q = k % 2 ? r : R; s[k ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return g;
}
// Đèn ông sao trên cán tre
function starLantern(color) {
  const s = mesh(star(0.42, 0.18, 0.12), glow(color, 0.75), 0, 1.25, 0), ring = mesh(new THREE.TorusGeometry(0.43, 0.018, 6, 28), glow('#ffd21f'), 0, 1.25, 0);
  return group(cyl(0.022, 0.022, 0.9, mat('#c8a165')), s, ring);
}
const lantern = (color, r = 0.2) => { const b = mesh(new THREE.SphereGeometry(r, 12, 8), glow(color, 0.55)); b.scale.y = 0.82; return group(b, cyl(r * 0.5, r * 0.5, 0.05, mat('#d9a441'), 0, r * 0.74), cyl(r * 0.5, r * 0.5, 0.05, mat('#d9a441'), 0, -r * 0.98), cyl(0.02, 0.03, 0.16, mat('#d9a441'), 0, -r - 0.16)); };
const umbrella = (color, c2) => { const g = group(cyl(0.02, 0.02, 0.95, mat('#eceff1')), cone(0.62, 0.3, mat(color, { flatShading: true }), 0, 0.85, 0, 8), cone(0.24, 0.13, mat(c2), 0, 1.035, 0, 8)); return g; };
// Quà: hộp + nơ; bánh chưng: hộp lá xanh + lạt
const gift = (c, rib, s = 0.42) => group(box(s, s * 0.8, s, mat(c)), box(s * 1.02, s * 0.82, s * 0.2, mat(rib)), box(s * 0.2, s * 0.82, s * 1.02, mat(rib)), ball(s * 0.16, mat(rib), 0, s * 0.88, 0));
function snowman() {
  const w = mat('#fafdff'), k = mat('#212121');
  return group(ball(0.38, w, 0, 0.34, 0, 2), ball(0.27, w, 0, 0.84, 0, 2), ball(0.2, w, 0, 1.22, 0, 2), ball(0.028, k, -0.07, 1.28, 0.18), ball(0.028, k, 0.07, 1.28, 0.18), ball(0.03, k, 0, 0.92, 0.265), ball(0.03, k, 0, 0.78, 0.265),
    (() => { const n = mesh(new THREE.ConeGeometry(0.035, 0.2, 6), mat('#ff7043'), 0, 1.21, 0.27); n.rotation.x = Math.PI / 2; return n; })(),
    mesh(new THREE.TorusGeometry(0.19, 0.05, 6, 16).rotateX(Math.PI / 2), mat('#d32f2f'), 0, 1.05, 0), cone(0.24, 0.13, mat('#e8d29a'), 0, 1.36, 0, 16));   // đội nón lá
}
// Nhà thờ Đức Bà thu nhỏ: gạch đỏ, 2 tháp chuông nhọn
function church() {
  const brick = mat('#b5533c'), trim = mat('#f3e3cf'), roof = mat('#8c3b2a'), spire = mat('#78909c'), lit = glow('#ffd36b', 0.8), g = group(box(1.5, 1, 1.5, brick, 0, 0, -0.35), box(1.56, 0.07, 1.56, trim, 0, 1, -0.35));
  const r = cone(1.05, 0.55, roof, 0, 1.06, -0.35, 4); r.rotation.y = Math.PI / 4; g.add(r);
  g.add(box(0.36, 0.6, 0.04, lit, 0, 0, 0.42), mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 20).rotateX(Math.PI / 2), lit, 0, 0.82, 0.42));
  for (const s of [-1, 1]) g.add(box(0.5, 1.6, 0.5, brick, s * 0.6, 0, 0.3), box(0.56, 0.07, 0.56, trim, s * 0.6, 1.08, 0.3), box(0.56, 0.07, 0.56, trim, s * 0.6, 1.6, 0.3), box(0.17, 0.32, 0.04, lit, s * 0.6, 1.2, 0.56), cone(0.33, 0.75, spire, s * 0.6, 1.67, 0.3, 4), box(0.03, 0.22, 0.03, trim, s * 0.6, 2.4, 0.3), box(0.12, 0.03, 0.03, trim, s * 0.6, 2.52, 0.3));
  return g;
}
// Xe nước mía có dù
function juiceCart() {
  const g = group(box(0.95, 0.42, 0.5, mat('#26a69a'), 0, 0.2), box(1.02, 0.05, 0.56, mat('#eceff1'), 0, 0.62), box(0.3, 0.3, 0.3, mat('#b0bec5', { metalness: 0.5 }), -0.22, 0.67));
  for (const s of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 14).rotateX(Math.PI / 2), mat('#263238'), s * 0.28, 0.17, 0.28));
  for (let k = 0; k < 5; k++) { const c = cyl(0.025, 0.025, 0.7, mat('#9ccc65'), 0.2 + k * 0.05, 0.62, -0.1); c.rotation.z = -0.25; g.add(c); }
  const u = umbrella('#ffca28', '#ef5350'); u.scale.setScalar(1.35); u.position.set(0, 0.45, 0); g.add(u);
  return g;
}

// ---------- Dây đèn quanh 3 cạnh (trái, sau, phải) ----------
function strands(parts, make, n = 9, H = 1.75) {
  const e = HALF + 0.55, pts = [[-e, e], [-e, 0], [-e, -e], [-e / 2.1, -e], [e / 2.1, -e], [e, -e], [e, 0], [e, e]], pole = mat('#4e342e'), line = [];
  pts.forEach(([x, z]) => parts.push([cyl(0.035, 0.05, H - G, pole), x, z]));
  const bulbs = [new THREE.Group(), new THREE.Group()];
  for (let k = 0; k + 1 < pts.length; k++) {
    if (k === 3) continue;            // chừa mặt tiền ngân hàng
    const [ax, az] = pts[k], [bx, bz] = pts[k + 1], P = f => [ax + (bx - ax) * f, H - 0.42 * 4 * f * (1 - f), az + (bz - az) * f], m = k === 2 || k === 4 ? Math.ceil(n * 0.6) : n;
    for (let j = 0; j < 14; j++) line.push(...P(j / 14), ...P((j + 1) / 14));
    for (let j = 1; j < m; j++) { const o = make(j + k), p = P(j / m); o.position.set(p[0], p[1] - (o.userData.drop || 0.05), p[2]); bulbs[(j + k) % 2].add(o); }
  }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(line, 3));
  return { wire: new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#3e2723' })), bulbs };
}

// ---------- Thứ rơi: cánh hoa, lá, tuyết (1 lưới điểm) ----------
function falling(kind, colors, n, size, v) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.beginPath();
  if (kind === 'petal') { x.moveTo(32, 6); x.bezierCurveTo(60, 14, 54, 50, 32, 58); x.bezierCurveTo(10, 50, 4, 14, 32, 6); } else x.arc(32, 32, 26, 0, 7);
  x.fill();
  const R = HALF + 2.5, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), q = new THREE.Color();
  for (let k = 0; k < n; k++) { pos.set([(Math.random() * 2 - 1) * R, Math.random() * 7, (Math.random() * 2 - 1) * R], k * 3); q.set(colors[k % colors.length]).toArray(col, k * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const p = new THREE.Points(g, new THREE.PointsMaterial({ map: tex, size, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false, alphaTest: 0.2 }));
  p.frustumCulled = false;
  return { obj: p, frame(dt, t) {
    for (let k = 0; k < n; k++) {
      const i = k * 3; pos[i + 1] -= v * (0.7 + (k % 7) * 0.1) * dt; pos[i] += Math.sin(t * 0.9 + k) * 0.35 * dt; pos[i + 2] += Math.cos(t * 0.7 + k * 1.7) * 0.2 * dt;
      if (v < 0 ? pos[i + 1] > 6 : pos[i + 1] < (Math.max(Math.abs(pos[i]), Math.abs(pos[i + 2])) < HALF ? 0.7 : G)) { pos[i + 1] = v < 0 ? 0.6 : 7; pos[i] = (Math.random() * 2 - 1) * R; pos[i + 2] = (Math.random() * 2 - 1) * R; }
    }
    g.attributes.position.needsUpdate = true;
  } };
}
function rain(n) {
  const R = HALF + 4, pos = new Float32Array(n * 6);
  for (let k = 0; k < n; k++) { const x = (Math.random() * 2 - 1) * R, y = Math.random() * 9, z = (Math.random() * 2 - 1) * R; pos.set([x, y, z, x - 0.04, y - 0.32, z], k * 6); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const o = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.4 })); o.frustumCulled = false;
  return { obj: o, frame(dt) { for (let k = 0; k < pos.length; k += 6) { pos[k + 1] -= 8 * dt; pos[k + 4] -= 8 * dt; if (pos[k + 4] < G) { pos[k + 1] += 9; pos[k + 4] += 9; } } g.attributes.position.needsUpdate = true; } };
}

// ---------- 5 mùa ----------
const LOOK = [
  { sky: '#5a1622', ground: '#8f2f2b', hemi: ['#fff4e6', '#6b2a22'], sun: '#ffe9c0' },
  { sky: '#8fd0ee', ground: '#8cbf5a', hemi: ['#ffffff', '#5a7a3a'], sun: '#fff3cf' },
  { sky: '#40545f', ground: '#3d6b57', hemi: ['#eef6ff', '#33504a'], sun: '#e6efff' },
  { sky: '#1c1645', ground: '#33306b', hemi: ['#f0ecff', '#3a3270'], sun: '#ffe7b8' },
  { sky: '#13264a', ground: '#dfe9f5', hemi: ['#f2f7ff', '#8fa3c4'], sun: '#fff0d8' },
];
export function makeSeason(k, { lite = false } = {}) {
  const parts = [], fx = [], live = new THREE.Group(), g = new THREE.Group(), E = HALF, still = new THREE.Group();
  const put = (o, x, z, s = 1, ry = 0) => { o.scale.setScalar(s); o.rotation.y = ry; parts.push([o, x, z]); };
  const wrap = (o, drop) => { const w = group(o); w.userData.drop = drop; return w; };
  const few = n => (lite ? Math.round(n * 0.6) : n);
  let st = null, sway = [];
  if (k === 0) {
    [[-E - 1.5, -E - 0.6], [E + 1.5, -E - 0.6], [-4.3, -E - 1.6], [4.3, -E - 1.6]].forEach(([x, z], j) => put(blossom(j % 2 ? '#ff8fb1' : '#ffd21f', j % 2 ? '#ffc1d5' : '#fff176', 11 + j), x, z, 1.35, j));
    [[-E - 1.6, 1.8], [E + 1.6, 2.6]].forEach(([x, z], j) => put(blossom('#ffd21f', '#ffee58', 31 + j), x, z, 1.05, j));
    [[0, 0, 0], [0.5, 0, 0.08], [0.24, 0.32, 0.03]].forEach(([x, y, z]) => { const b = gift('#33691e', '#e6d9a8', 0.42); b.children.pop(); b.position.set(-E - 1.6 + x, y, -1.6 + z); still.add(b); });
    for (let j = 0; j < 3; j++) still.add(ball(0.32, mat('#2e7d32'), E + 1.5 + (j % 2) * 0.55, 0.27, -2 + j * 0.45, 2));     // dưa hấu
    st = strands(parts, () => wrap(lantern('#f4291f', 0.19), 0.3), 7);
    fx.push(falling('petal', ['#ffd21f', '#fff176', '#ff9ebc'], few(70), 0.17, 0.55));
  } else if (k === 1) {
    [[-E - 1.7, -E - 0.9], [E + 1.7, -E - 0.9], [-4.4, -E - 1.9], [4.4, -E - 1.9], [-E - 1.8, 2.6], [E + 1.8, 3.4]].forEach(([x, z], j) => put(flamboyant(5 + j * 3), x, z, 1.5 - (j > 3 ? 0.3 : 0), j));
    put(juiceCart(), E + 1.5, -0.6, 1, -0.5); put(palm(3), -E - 1.6, -1.8, 1.15);
    [['#ef5350', '#fff'], ['#29b6f6', '#fff']].forEach(([a, b], j) => put(umbrella(a, b), -E - 1.3 - j * 0.7, 0.4 + j * 0.6, 1.2));
    fx.push(falling('petal', ['#e53935', '#ff7043', '#c62828'], few(45), 0.17, 0.5));
  } else if (k === 2) {
    [[-E - 1.7, -E - 0.8], [E + 1.7, -E - 0.8], [-4.3, -E - 1.8], [4.3, -E - 1.8], [-E - 1.9, 3], [E + 1.8, 0.4]].forEach(([x, z], j) => put(palm(4 + j * 5), x, z, 1.35, j * 1.2));
    [['#ff5252', -E - 1.2, -0.4], ['#ffd740', -E - 1.7, 0.7], ['#40c4ff', E + 1.3, 3.2], ['#ff80ab', E + 1.6, -2.4], ['#69f0ae', E + 1.75, 4.6]].forEach(([c, x, z], j) => put(umbrella(c, '#ffffff'), x, z, 1.15 + (j % 2) * 0.2));
    const wet = mat('#7fb0c9', { roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.75 });
    [[-7.6, 1.9, 0.9], [7.7, 1.9, 0.75], [-7.3, -3.2, 0.6], [7.2, -4.2, 0.7], [-2.2, 7.4, 0.8], [3, 7.6, 1]].forEach(([x, z, r]) => { const p = mesh(new THREE.CircleGeometry(r, 22).rotateX(-Math.PI / 2), wet, x, 0.03, z, false); p.scale.z = 0.62; still.add(p); });
    fx.push(rain(few(420)));
  } else if (k === 3) {
    const moon = mesh(new THREE.SphereGeometry(2.6, 28, 20), new THREE.MeshBasicMaterial({ color: '#ffe9a3', fog: false }), -13, 14, -34, false); moon.userData.dyn = true; live.add(moon);
    [[-E - 1.6, -E - 0.8], [E + 1.6, -E - 0.8], [-4.4, -E - 1.8], [4.4, -E - 1.8]].forEach(([x, z], j) => put(bamboo(3 + j * 7), x, z, 1.2, j));
    [['#ff3d3d', -E - 1.3, 0.5], ['#ffb300', -E - 1.5, 2.6], ['#ff4fa3', E + 1.3, -1.2], ['#ff3d3d', E + 1.5, 1.2], ['#ffb300', E + 1.3, 3.4], ['#43d17a', -E - 1.5, -2]].forEach(([c, x, z], j) => put(starLantern(c), x, z, 1.25, (x < 0 ? 0.35 : -0.35)));
    st = strands(parts, j => wrap(lantern(['#ff5a36', '#ffc21a', '#ff4fa3'][j % 3], 0.17), 0.28), 7);
    fx.push(falling('dot', ['#ffe082', '#fff8e1'], few(50), 0.07, -0.18));                                               // đom đóm bay lên
  } else {
    put(pine(true), E + 1.7, -E - 0.9, 1.45); put(church(), -E - 1.7, -E - 0.7, 1.15, 0.5);
    [[-4.4, -E - 1.9], [4.3, -E - 1.9], [-E - 1.8, -2.6], [E + 1.8, 3.8]].forEach(([x, z], j) => put(pine(false, 9 + j), x, z, 1 + (j % 2) * 0.2));
    put(snowman(), -E - 1.4, 0.6, 1.05, 0.5); put(snowman(), E + 1.4, 1.4, 0.9, -0.5);
    [['#e53935', '#ffd21f', 0, 0], ['#1e88e5', '#fff', 0.55, 0.25], ['#43a047', '#ff5252', 0.15, 0.62]].forEach(([c, r, x, z]) => put(gift(c, r), E + 1.2 + x, -E + 1.2 + z, 1, x));
    st = strands(parts, j => wrap(ball(0.07, glow(['#ff4d4d', '#ffd21f', '#4dc3ff', '#6dff8a'][j % 4], 1)), 0.06), 15);
    fx.push(falling('dot', ['#ffffff', '#eaf4ff'], few(150), 0.085, 0.6));
  }
  for (const [o, x, z] of parts) { o.position.x = x; o.position.z = z; still.add(o); }
  still.position.y = G; g.add(bakeBuilding(still));
  if (st) { g.add(st.wire); st.bulbs.forEach(b => { g.add(bakeBuilding(b)); sway.push(b); }); }
  const town = makeCity(k, { lite }); g.add(town.group);
  g.add(live); fx.forEach(f => g.add(f.obj));
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (calm) fx.forEach(f => { f.obj.visible = false; });
  return { ...LOOK[k], group: g, frame(dt, t, camera) {
    town.frame(dt, camera);
    if (calm) return;
    fx.forEach(f => f.frame(dt, t));
    sway.forEach((b, j) => { b.position.y = Math.sin(t * 1.4 + j * 3) * 0.02; b.position.x = Math.sin(t * 0.9 + j * 2) * 0.02; });
  } };
}
