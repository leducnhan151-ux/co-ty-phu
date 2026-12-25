// Mỗi mùa bàn cờ dời sang một nơi: 0 Tết ở đường hoa, 1 mùa nắng ở bãi biển, 2 mùa mưa ở chợ nổi miền Tây,
// 3 Trung thu ở phố cổ, 4 Noel ở khu phố Sài Gòn (city3d.js). Chỉ là hình ảnh, nằm ngoài mép bàn cờ.
import * as THREE from 'three';
import { G, PLAZA, R0, R1, FRONT, UNIT, rng, Paint, Signs, signTexture, ringGeo, lane, sinkSides, makeCity } from './city3d.js';

const MID = (R0 + R1) / 2, TAU = Math.PI * 2;
UNIT.leaf = (() => { const g = new THREE.ConeGeometry(0.12, 1, 4, 3).toNonIndexed(), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const l = p.getY(i) + 0.5; p.setXYZ(i, l, 0.12 * Math.sin(l * 3) - 0.38 * l * l + p.getX(i) * 0.25, p.getZ(i)); } g.computeVertexNormals(); return g; })();   // lá dừa rủ
UNIT.torus = new THREE.TorusGeometry(1, 0.32, 6, 14).rotateX(Math.PI / 2).toNonIndexed();
UNIT.hull = (() => { const g = new THREE.BoxGeometry(1, 1, 1, 1, 1, 6).translate(0, 0.5, 0).toNonIndexed(), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i) * 2, y = p.getY(i); p.setX(i, p.getX(i) * (1 - 0.8 * z * z * z * z) * (0.62 + 0.38 * y)); p.setY(i, y + 0.45 * z * z * y); } g.computeVertexNormals(); return g; })();   // thân thuyền nhọn hai đầu

function stage(seed, { tint, lit, glow = 1 }) {   // glow > 1: cảnh sáng hơn ánh đèn chung
  const g = new THREE.Group(), r = rng(seed), pick = a => a[Math.floor(r() * a.length)]; g.position.y = G;
  const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, color: tint }), light = new THREE.MeshBasicMaterial({ vertexColors: true }), sign = new THREE.MeshBasicMaterial({ map: signTexture() });
  solid.color.multiplyScalar(glow);
  const sides = [], live = [];
  // bộ cọ: P khối thường, L khối phát sáng (ban ngày thì như khối thường), S bảng hiệu
  const kit = () => { const P = new Paint(), L = new Paint(), S = new Signs(); return { P, L, S, W: lit ? L : P, at(x, z = 0, ry = 0, s = 1, y = 0) { P.at(x, y, z, ry, s); L.base.copy(P.base); }, build() { return [P.mesh(solid), L.mesh(light), S.mesh(sign)].filter(Boolean); } }; };
  return { g, r, pick, kit, live, solid, light,
    ground(fn) { const k = kit(); fn(k.P); const m = k.P.mesh(solid); m.receiveShadow = true; g.add(m); return m; },
    side(name, fn) { const ry = { sau: 0, trai: Math.PI / 2, phai: -Math.PI / 2, truoc: Math.PI }[name], k = kit(), o = new THREE.Group(); o.rotation.y = ry; o.position.set(-Math.sin(ry) * FRONT, 0, -Math.cos(ry) * FRONT); fn(k); o.add(...k.build()); g.add(o); sides.push({ side: o, nx: -Math.sin(ry), nz: -Math.cos(ry), up: 1 }); },
    // vật chuyển động riêng: fn dựng hình, step(o, dt, t) di chuyển
    mover(fn, step) { const k = kit(), o = new THREE.Group(); fn(k); o.add(...k.build()); g.add(o); live.push({ o, step }); step(o, 0, 0); return o; },
    done() { const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; return { group: g, frame(dt, camera, t = 0) { if (!calm) for (const m of live) m.step(m.o, dt, t); sinkSides(sides, camera, dt); } }; } };
}
const on = (ln, s0, v, bob = null) => { let s = s0; return (o, dt, t) => { s += dt * v; ln.at(s, o); if (bob) bob(o, t + s0); }; };
const float = (y = 0.02, a = 0.03) => (o, t) => { o.position.y = y + Math.sin(t * 1.3) * a; o.rotation.z = Math.sin(t * 1.1) * 0.035; };
const hop = (o, t) => { o.position.y = 0.03 + Math.abs(Math.sin(t * 6)) * 0.035; };

// ---------- Người, cây, thuyền ----------
const CLOTH = ['#e53935', '#1e88e5', '#fdd835', '#8e24aa', '#43a047', '#ffffff', '#ff8a65'];
function person({ P }, x, z, c, { hat = 0, dress = false, y = 0, s = 1 } = {}) {
  const q = (kind, col, dx, dy, dz, ...a) => P.add(kind, col, x + dx * s, y + dy * s, z + dz * s, ...a.map(v => v * s));
  if (dress) q('cone', c, 0, 0.02, 0, 0.1, 0.34, 0.08); else for (const e of [-1, 1]) q('box', '#37474f', e * 0.035, 0, 0, 0.05, 0.17, 0.06);
  q('cyl', c, 0, 0.16, 0, 0.07, 0.19, 0.05); q('ball', '#f2c29b', 0, 0.42, 0, 0.065);
  if (hat === 1) q('cone', '#ecd9a0', 0, 0.44, 0, 0.14, 0.09, 0.14); else q('ball', hat || '#2b1c16', 0, 0.44, -0.015, 0.066);
}
function palm({ P }, r, x, z, s = 1, y = 0) {
  const a = r() * TAU, dx = Math.cos(a) * 0.05, dz = Math.sin(a) * 0.05;
  for (let k = 0; k < 6; k++) P.add('cyl', k % 2 ? '#8d6e63' : '#795548', x + dx * k * k * 0.25 * s, y + k * 0.28 * s, z + dz * k * k * 0.25 * s, 0.065 * s, 0.3 * s, 0.065 * s);
  const X = x + dx * 7.5 * s, Z = z + dz * 7.5 * s; for (let k = 0; k < 9; k++) P.add('leaf', k % 2 ? '#2e8b3a' : '#4caf50', X, y + 1.68 * s, Z, (0.85 + r() * 0.2) * s, s, s, 0, k * TAU / 9, 0);
  for (let k = 0; k < 3; k++) P.add('ball', '#9a8a2a', X + Math.cos(k * 2.1) * 0.1 * s, y + 1.6 * s, Z + Math.sin(k * 2.1) * 0.1 * s, 0.075 * s);
}
const pagoda = ({ P, L }, x, z, n, w, wall, tile) => { for (let j = 0; j < n; j++) { const s = w * (1 - j * 0.1), y = j * 0.72; P.add('box', wall, x, y, z, s * 0.72, 0.5, s * 0.72).add('pyr', tile, x, y + 0.46, z, s * 1.15, 0.3, s * 1.15); for (const e of [-1, 0, 1]) L.add('quad', '#ffd98a', x + e * s * 0.2, y + 0.24, z + s * 0.362, s * 0.12, 0.26, 1); } P.add('cone', '#d9a441', x, n * 0.72, z, 0.07, 0.5, 0.07); };

// ========== 0. Tết: đường hoa, chợ hoa, múa lân ==========
function flowerStreet(lite) {
  const st = stage(17, { tint: '#fff0e4', lit: true, glow: 1.15 }), { r, pick } = st, F = ['#ffd21f', '#ffeb3b', '#ff7fab', '#f4433a', '#ff9f1c', '#ffffff'];
  st.ground(P => {
    P.add(ringGeo(PLAZA, 1.6), '#b9503f', 0, 0.012, 0, 1); for (let i = -8; i < 8; i++) for (let j = -8; j < 8; j++) { const x = i + 0.5, z = j + 0.5, m = Math.max(Math.abs(x), Math.abs(z)); if (m > 5.8 && (i + j) % 2 === 0 && !(Math.abs(x) > 7 && Math.abs(z) > 7)) P.add('quad', '#a8432f', x, 0.02, z, 0.96, 0.96, 1, -Math.PI / 2); }
    P.add(ringGeo(R1, 3, R0, 1.7), '#efd9b4', 0, 0.018, 0, 1).add(ringGeo(13.5, 4, R1, 3), '#c9745a', 0, 0.014, 0, 1);
    const o = new THREE.Object3D(); for (const [h, rr, n] of [[MID, 2.35, 92]]) { const ln = lane(h, rr, 1); for (let k = 0; k < n; k++) { ln.at(k * ln.len / n, o); P.add('disc', k % 2 ? '#e2b65a' : '#d8604a', o.position.x, 0.024, o.position.z, 0.13, 0.13, 1, -Math.PI / 2); } }
    // hai luống hoa dọc lối đi, chừa cửa ra vào giữa mỗi cạnh
    for (const [h, rr] of [[R0 - 0.02, 1.7], [R1 + 0.16, 3.1]]) { const ln = lane(h, rr, 1), n = Math.floor(ln.len / 0.23); for (let k = 0; k < n; k++) { ln.at(k * ln.len / n, o); const { x, z } = o.position; if (Math.min(Math.abs(x), Math.abs(z)) < 0.9) continue; const c = F[Math.floor(k / 9) % F.length]; P.add('box', '#5b7f35', x, 0.02, z, 0.22, 0.07, 0.22, 0, o.rotation.y).add('rock', c, x, 0.14, z, 0.11 + (k % 3) * 0.015).add('rock', c, x + (r() - 0.5) * 0.12, 0.2, z + (r() - 0.5) * 0.12, 0.07); } }
  });
  const stall = (k, x) => {   // sạp chợ hoa
    k.at(x, -0.25); const c = pick(['#e53935', '#f9a825', '#d81b60', '#00897b']); for (const a of [-0.6, 0.6]) for (const b of [0, -0.7]) k.P.add('cyl', '#c8a165', a, 0, b, 0.025, b ? 1 : 0.86, 0.025);
    k.P.add('box', c, 0, 0.94, -0.35, 1.45, 0.03, 0.95, 0.16).add('box', '#fff3d6', 0, 0.86, 0.13, 1.45, 0.08, 0.02);
    for (let j = 0; j < 9; j++) { const X = (j % 3 - 1) * 0.42, Z = 0.12 - Math.floor(j / 3) * 0.3, Y = Math.floor(j / 3) * 0.13, f = pick(F); k.P.add('cyl', '#8d5a3b', X, Y, Z, 0.09, 0.14, 0.09).add('rock', '#4c8c3a', X, Y + 0.2, Z, 0.11); for (let q = 0; q < 3; q++) k.P.add('rock', f, X + (r() - 0.5) * 0.14, Y + 0.27 + r() * 0.05, Z + (r() - 0.5) * 0.14, 0.062); }
    person(k, 0.62, 0.32, pick(CLOTH), { hat: 1 }); k.L.add('ball', '#ffb03a', 0, 0.76, 0.1, 0.07);
  };
  const tree = (k, x, z, s, a, b) => { k.at(x, z, r() * 6, s); k.P.add('cyl', '#a63a1e', 0, 0, 0, 0.26, 0.26, 0.26).add('cyl', '#5d4037', 0, 0.2, 0, 0.05, 0.6, 0.05); for (let j = 0; j < 14; j++) k.P.add('rock', j % 3 ? a : b, (r() - 0.5) * 0.85, 0.75 + r() * 0.7, (r() - 0.5) * 0.85, 0.12 + r() * 0.08); };
  const melons = (k, x) => { k.at(x, 0.1); for (const [a, y, b] of [[-0.18, 0.12, 0], [0.1, 0.12, 0.1], [0.12, 0.12, -0.16], [0, 0.32, 0]]) k.P.add('ball', '#2e7d32', a, y, b, 0.15).add('box', '#f4433a', a, y + 0.02, b + 0.145, 0.1, 0.1, 0.02); };
  const lanterns = (k, z, y) => { for (let j = 0; j < 22; j++) { const x = -10 + j * 0.95; k.at(0, 0); k.L.add('ball', j % 4 ? '#ff3b30' : '#ffd21f', x, y - 0.12 * Math.sin((j % 4) / 4 * Math.PI), z, 0.11, 0.095, 0.11); k.P.add('cyl', '#d9a441', x, y - 0.2 - 0.12 * Math.sin((j % 4) / 4 * Math.PI), z, 0.03, 0.06, 0.03); } for (let j = 0; j < 6; j++) k.P.add('cyl', '#8e2a1e', -10 + j * 3.8, 0, z, 0.04, y + 0.15, 0.04); k.P.add('box', '#8e2a1e', 0, y + 0.1, z, 20, 0.02, 0.02); };
  st.side('sau', k => {
    // cổng tam quan mái cong
    k.at(-5.3, -0.4); const tile = '#8c3b2a'; for (const [a, h, w] of [[0, 1.5, 1.7], [-1.45, 1, 1.1], [1.45, 1, 1.1]]) { for (const e of [-1, 1]) k.P.add('box', '#c4161c', a + e * w * 0.42, 0, 0, 0.16, h, 0.4); k.P.add('box', '#d9a441', a, h, 0, w * 1.05, 0.14, 0.5).add('gable', tile, a, h + 0.14, 0, 0.95, 0.34, w * 1.25, 0, Math.PI / 2); for (const e of [-1, 1]) k.P.add('cone', '#e2b65a', a + e * w * 0.62, h + 0.16, 0, 0.05, 0.32, 0.05, 0, 0, -e * 0.7); }
    k.P.add('box', '#c4161c', 0, 1.98, 0, 1.1, 0.22, 0.34).add('gable', tile, 0, 2.2, 0, 0.75, 0.3, 1.5, 0, Math.PI / 2); k.S.add(k.P.base, 16, -0.4, 1.27, 0.23, 0.8, 0.34); k.S.add(k.P.base, 17, 0.4, 1.27, 0.23, 0.8, 0.34);
    k.at(0, 0); pagoda(k, -5.3, -4.4, 6, 2.4, '#e9b872', '#8c3b2a'); pagoda(k, 6, -5.2, 7, 2.2, '#e2a35e', '#a3402c'); pagoda(k, 11, -3.4, 3, 2.4, '#e9b872', '#8c3b2a'); pagoda(k, -11, -3.2, 3, 2.4, '#e2a35e', '#a3402c');
    k.P.add('box', '#d98e62', 0, 0, -2.4, 25, 0.75, 0.2).add('gable', '#8c3b2a', 0, 0.75, -2.4, 0.5, 0.2, 25, 0, Math.PI / 2);
    for (const x of [-9.4, -7.8, -2.6, 2.9, 4.6, 6.3, 8]) stall(k, x); for (const x of [-1.2, 1.4, 9.6]) melons(k, x); k.at(0, 0); k.S.add(k.P.base, 18, 4.6, 1.2, 0.1, 0.95, 0.34); lanterns(k, 0.42, 1.75);
  });
  st.side('trai', k => {   // rồng hoa uốn lượn
    k.at(0, -0.55); const n = 46; for (let j = 0; j < n; j++) { const f = j / (n - 1), x = -6.5 + f * 12, y = 0.45 + Math.sin(f * 15) * 0.3, R = 0.27 * Math.min(1, 0.25 + f * 4) * (f > 0.9 ? 0.9 : 1); k.P.add('rock', ['#ff9f1c', '#ffd21f', '#f4433a'][j % 3], x, y, Math.sin(f * 9) * 0.35, R).add('cone', '#c4161c', x, y + R * 0.8, Math.sin(f * 9) * 0.35, 0.06, 0.2, 0.09); if (j % 7 === 3) k.P.add('cyl', '#5b7f35', x, 0, Math.sin(f * 9) * 0.35, 0.05, y, 0.05); }
    k.at(5.9, -0.45, Math.PI / 2 - 0.5, 1.25); k.P.add('rock', '#ff9f1c', 0, 0.85, 0, 0.36, 0.3, 0.42).add('box', '#ffd21f', 0, 0.72, 0.4, 0.36, 0.14, 0.4).add('box', '#c4161c', 0, 0.6, 0.36, 0.3, 0.06, 0.34, 0.25); for (const e of [-1, 1]) { k.P.add('ball', '#ffffff', e * 0.17, 1.02, 0.26, 0.08).add('ball', '#111111', e * 0.18, 1.03, 0.33, 0.04).add('cone', '#8d6e63', e * 0.16, 1.1, -0.05, 0.05, 0.45, 0.05, -0.6, 0, -e * 0.3).add('cone', '#ff7043', e * 0.36, 0.85, -0.05, 0.1, 0.4, 0.05, 0, 0, -e * 1.4); }
    for (const x of [-9, -7.4]) stall(k, x); tree(k, 8, -0.4, 1.2, '#ff8fb1', '#ffc1d5'); tree(k, 9.4, -0.6, 1, '#ffd21f', '#fff176'); for (let x = -8; x < 9; x += 2.6) tree(k, x, -1.9 - r(), 1.5, x % 2 ? '#ffd21f' : '#ff8fb1', '#fff3c4'); lanterns(k, 0.42, 1.75);
  });
  st.side('phai', k => { for (let j = 0; j < 9; j++) (j % 3 === 2 ? melons : stall)(k, -8.4 + j * 2.1); for (let x = -9; x < 10; x += 2.4) tree(k, x, -2.1 - r(), 1.5, Math.round(x) % 2 ? '#ffd21f' : '#ff8fb1', '#fff3c4'); lanterns(k, 0.42, 1.75); });
  st.side('truoc', k => { for (let x = -9; x <= 9; x += 1.5) tree(k, x, -0.5 - r() * 0.6, 0.85, Math.round(x) % 2 ? '#ffd21f' : '#ff8fb1', '#fff3c4'); });
  // đoàn lân: đầu lân, thân vải, người đánh trống đi sau; và người đi chơi Tết
  const ln = lane(MID + 0.05, 2.4, 1), back = lane(MID - 0.38, 2, -1);
  const lion = (c, c2) => k => {
    k.P.add('rock', c, 0, 0.42, 0.12, 0.23, 0.2, 0.2).add('box', c2, 0, 0.3, 0.26, 0.3, 0.05, 0.16, 0.2).add('box', '#ffffff', 0, 0.36, 0.3, 0.32, 0.03, 0.06).add('cone', c2, 0, 0.56, 0.1, 0.05, 0.16, 0.05); for (const e of [-1, 1]) k.P.add('ball', '#ffffff', e * 0.1, 0.5, 0.25, 0.065).add('ball', '#111111', e * 0.1, 0.51, 0.3, 0.032).add('cone', c2, e * 0.22, 0.46, 0.05, 0.06, 0.16, 0.04, 0, 0, -e);
    for (let j = 0; j < 5; j++) k.P.add('ball', j % 2 ? c2 : c, 0, 0.36 + Math.sin(j) * 0.03, -0.08 - j * 0.13, 0.17, 0.12, 0.11); for (const z of [0.08, -0.5]) for (const e of [-1, 1]) k.P.add('box', c2, e * 0.08, 0, z, 0.07, 0.28, 0.09);
  };
  const dance = (o, t) => { o.position.y = 0.02 + Math.abs(Math.sin(t * 5)) * 0.12; o.rotation.y += Math.sin(t * 2.3) * 0.22; };
  [['#e53935', '#ffd21f'], ['#ffd21f', '#e53935'], ['#43a047', '#ffd21f']].slice(0, lite ? 2 : 3).forEach((c, j) => st.mover(lion(...c), on(ln, 60 + j * 1.5, 0.7, dance)));
  st.mover(k => { k.P.add('cyl', '#c4161c', 0, 0.2, 0, 0.2, 0.24, 0.2).add('cyl', '#fff3d6', 0, 0.44, 0, 0.19, 0.015, 0.19).add('box', '#5d4037', 0, 0.12, 0, 0.36, 0.05, 0.36); person(k, 0, -0.32, '#e53935', { hat: '#e53935' }); person(k, 0.3, -0.1, '#ffd21f', { hat: '#e53935' }); }, on(ln, 58.4, 0.7, hop));
  for (let j = 0; j < (lite ? 5 : 10); j++) { const c = [pick(['#ff80ab', '#ffffff', '#ffd54f', '#80cbc4']), pick(CLOTH)], ry = j % 3; st.mover(k => { person(k, -0.12, 0, c[0], { dress: true, hat: ry ? 0 : 1 }); person(k, 0.12, 0.03, c[1]); if (ry === 1) k.P.add('ball', '#f4433a', 0.24, 0.72, 0, 0.08); }, on(j % 2 ? back : ln, (j + 0.3) * 5.1, 0.32 + ry * 0.03, hop)); }
  return st.done();
}

// ========== 1. Mùa nắng: bãi biển ==========
function beach(lite) {
  const st = stage(29, { tint: '#ffffff', lit: false }), { r, pick, g } = st;
  st.ground(P => {
    P.add(ringGeo(9.9, 3.2), '#7fd8da', 0, 0.006, 0, 1).add(ringGeo(9.25, 2.6), '#d9c08a', 0, 0.012, 0, 1).add(ringGeo(8.85, 2.3), '#f3dfae', 0, 0.018, 0, 1);
    for (let j = 0; j < 46; j++) { const a = r() * TAU, d = 6.9 + r() * 1.5, x = Math.max(-8.5, Math.min(8.5, Math.cos(a) * d * 1.25)), z = Math.max(-8.5, Math.min(8.5, Math.sin(a) * d * 1.25)); if (Math.max(Math.abs(x), Math.abs(z)) > 6.6) P.add('disc', '#e8cf96', x, 0.023, z, 0.1 + r() * 0.16, 0.06 + r() * 0.08, 1, -Math.PI / 2); }
    // khăn tắm, ghế nằm, lâu đài cát, bóng, sao biển, ván lướt
    for (const [x, z, c, a] of [[-7.6, 0.4, '#ff7043', 0.3], [-7.9, 1.7, '#29b6f6', 0.1], [7.5, 2.6, '#ec407a', -0.2], [7.6, 4, '#ffee58', -0.35], [-7.5, -3.6, '#66bb6a', 0.4]]) { P.add('box', c, x, 0.02, z, 0.95, 0.03, 0.42, 0, a).add('box', '#ffffff', x, 0.024, z, 0.95, 0.03, 0.12, 0, a); }
    P.add('box', '#e2c27a', 7.5, 0.02, -2.6, 0.7, 0.16, 0.7); for (const a of [-1, 1]) for (const b of [-1, 1]) P.add('cyl', '#d9b569', 7.5 + a * 0.33, 0.02, -2.6 + b * 0.33, 0.11, 0.32, 0.11).add('cone', '#c99f50', 7.5 + a * 0.33, 0.34, -2.6 + b * 0.33, 0.13, 0.17, 0.13); P.add('cyl', '#d9b569', 7.5, 0.1, -2.6, 0.16, 0.42, 0.16).add('cone', '#e53935', 7.5, 0.52, -2.6, 0.18, 0.22, 0.18);
    for (const [x, z] of [[-6.9, 3.1], [7, 0.6], [-2.6, 7.4], [3.2, 7.6]]) for (let k = 0; k < 5; k++) P.add('cone', '#ff7043', x, 0.03, z, 0.06, 0.2, 0.04, Math.PI / 2, 0, k * TAU / 5);
    [['#29b6f6', -8.1, -1.5], ['#ffca28', -8, -1.1], ['#ef5350', -7.9, -0.7]].forEach(([c, x, z]) => P.add('ball', c, x, 0.62, z, 0.16, 0.62, 0.05, 0, 0.6)); P.add('ball', '#ffffff', -6.9, 0.2, 5, 0.19).add('torus', '#ef5350', -6.9, 0.2, 5, 0.15, 0.2, 0.15);
  });
  // bọt sóng liếm vào bờ: 2 vành trắng co giãn
  const foamM = () => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthWrite: false });
  [0, 0.5].forEach(ph => { const m = new THREE.Mesh(ringGeo(9.9, 3.2, 9.76, 3.1), foamM()); m.position.y = 0.03; g.add(m); st.live.push({ o: m, step(o, dt, t) { const f = (t * 0.14 + ph) % 1; o.scale.set(1.07 - f * 0.14, 1, 1.07 - f * 0.14); o.material.opacity = 0.75 * Math.sin(f * Math.PI); } }); });
  // vệt sóng lấp lánh ngoài khơi
  [0, 1].forEach(k => st.mover(b => { for (let j = 0; j < 90; j++) { const a = r() * TAU, d = 12 + r() * 20; b.L.add('quad', k ? '#a8e9ec' : '#5fcbd6', Math.cos(a) * d, 0.02, Math.sin(a) * d, 0.5 + r() * 0.9, 0.05 + r() * 0.04, 1, -Math.PI / 2); } }, (o, dt, t) => { o.position.x = Math.sin(t * 0.5 + k * 3) * 0.35; }));
  st.side('sau', k => {   // bờ bên kia: dãy nhà nghỉ, hải đăng trên đồi
    k.P.add(new THREE.CapsuleGeometry(1, 2.6, 4, 24).rotateZ(Math.PI / 2).toNonIndexed(), '#f3dfae', 0, -0.05, -4, 7.4, 0.14, 3.6).add('box', '#79b85a', 0, 0.02, -5.4, 26, 0.1, 3.4);
    const hut = (x, c) => { k.at(x, -1.7); k.P.add('box', c, 0, 0.12, -0.4, 1.1, 0.65, 0.9).add('box', '#fff8ea', 0, 0.06, 0.2, 1.2, 0.06, 0.5).add('pyr', '#c9a25a', 0, 0.75, -0.35, 1.5, 0.6, 1.35).add('box', '#6d4c33', 0, 0.12, 0.055, 0.26, 0.45, 0.02); for (const e of [-1, 1]) k.P.add('quad', '#7fd8ea', e * 0.34, 0.45, 0.056, 0.22, 0.22, 1).add('cyl', '#a1784a', e * 0.55, 0, 0.42, 0.03, 0.8, 0.03); };
    ['#ff8a80', '#80d8ff', '#fff59d', '#b9f6ca', '#ffcc80', '#e1bee7', '#ff8a80'].forEach((c, j) => hut(-9 + j * 3, c)); k.at(-3, -1.7); k.S.add(k.P.base, 25, 0, 0.98, 0.32, 0.95, 0.32); k.at(3, -1.7); k.S.add(k.P.base, 23, 0, 0.98, 0.32, 0.95, 0.32);
    for (const [x, w, h] of [[-5.6, 2.2, 3.2], [1.6, 2.6, 4], [6.2, 2, 2.7]]) { k.at(x, -5); k.P.add('box', '#fdfbf5', 0, 0, 0, w, h, 1.2); for (let y = 0.35; y < h - 0.1; y += 0.42) k.P.add('box', '#6fc3e0', 0, y, 0.01, w * 0.94, 0.2, 1.2).add('box', '#ffffff', 0, y - 0.05, 0.08, w, 0.05, 1.3); k.P.add('box', '#ff8a65', 0, h, 0, w * 0.6, 0.12, 0.8); }
    k.at(11.5, -5.5); k.P.add('rock', '#6fa650', 0, 0, 0, 3.4, 1.9, 2.4).add('rock', '#8f8a7c', -2.2, 0, 1.4, 1, 0.6, 0.8); for (let j = 0; j < 5; j++) k.P.add('cyl', j % 2 ? '#e53935' : '#ffffff', 0, 1.7 + j * 0.46, 0, 0.42 - j * 0.045, 0.47, 0.42 - j * 0.045); k.P.add('cyl', '#37474f', 0, 4, 0, 0.32, 0.06, 0.32).add('cyl', '#fff3a8', 0, 4.06, 0, 0.17, 0.3, 0.17).add('cone', '#e53935', 0, 4.36, 0, 0.27, 0.3, 0.27);
    k.at(0, 0); for (const [x, z, s] of [[-10.4, -1.1, 1.3], [-7.4, -0.7, 1.1], [-4.4, -0.9, 1.35], [-1.4, -0.6, 1.15], [1.5, -0.8, 1.3], [4.6, -0.6, 1.1], [7.5, -0.9, 1.35], [10, -0.8, 1.2]]) palm(k, r, x, z, s, 0.05); for (let j = 0; j < 9; j++) person(k, -8.5 + j * 2.1, -0.35 - r() * 0.3, pick(CLOTH), { y: 0.07, hat: j % 3 ? 0 : 1 });
  });
  const isle = (k, x, z, s) => { k.at(x, z, r() * 6, s); k.P.add('rock', '#f0dba6', 0, -0.1, 0, 1.9, 0.3, 1.5).add('rock', '#6fa650', 0.1, 0.1, -0.1, 1.2, 0.8, 0.9).add('rock', '#8f8a7c', 1.1, 0, 0.5, 0.5, 0.4, 0.4); k.at(x, z, 0, s); palm(k, r, 0.5, 0.2, 0.95, 0.5); palm(k, r, -0.8, 0.3, 0.8, 0.15); };
  st.side('trai', k => { isle(k, -4.5, -6, 1.5); isle(k, 5, -11, 2.4); }); st.side('phai', k => { isle(k, 5.5, -5.5, 1.4); isle(k, -3, -12, 2.2); });
  // thuyền: tàu cá, thuyền buồm, thúng chai, ca nô kéo phao chuối
  const flag = (k, x, y, z) => k.P.add('cyl', '#6d4c41', x, y, z, 0.012, 0.42, 0.012).add('box', '#e53935', x, y + 0.27, z - 0.1, 0.01, 0.13, 0.2);
  const fish = c => k => { k.P.add('hull', c, 0, -0.03, 0, 0.62, 0.26, 1.6).add('box', '#fdfbf5', 0, 0.2, -0.32, 0.34, 0.3, 0.42).add('box', '#e53935', 0, 0.5, -0.32, 0.42, 0.04, 0.52).add('box', '#ffd54f', 0, 0.17, 0, 0.5, 0.025, 1.2).add('box', '#263a47', 0, 0.34, -0.105, 0.26, 0.11, 0.01); flag(k, 0, 0.5, -0.4); person(k, 0, 0.3, '#1e88e5', { hat: 1, y: 0.2, s: 0.8 }); };
  const sail = (c, d) => k => { k.P.add('hull', '#ffffff', 0, -0.03, 0, 0.46, 0.2, 1.3).add('cyl', '#8d6e63', 0, 0.15, 0.05, 0.02, 1.6, 0.02); const tri = new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [0.62, 0], [0, 1.35]].map(p => new THREE.Vector2(...p))), { depth: 0.015, bevelEnabled: false }).rotateY(Math.PI / 2); k.P.add(tri, c, 0, 0.32, 0.03, 1); const t2 = new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [0.42, 0], [0, 1.05]].map(p => new THREE.Vector2(...p))), { depth: 0.015, bevelEnabled: false }).rotateY(-Math.PI / 2); k.P.add(t2, d, 0, 0.32, 0.08, 1); };
  const tub = k => { k.P.add('cyl', '#a9793f', 0, -0.02, 0, 0.3, 0.17, 0.3).add('cyl', '#7a5327', 0, 0.1, 0, 0.25, 0.055, 0.25).add('torus', '#c9995a', 0, 0.15, 0, 0.29, 0.1, 0.29); person(k, 0, 0, '#fdd835', { hat: 1, y: 0.08, s: 0.8 }); };
  const out = lane(11.6, 3.6, 1), inn = lane(10.7, 3.2, -1), S = out.len;
  [[fish('#1e88e5'), 0.4], [sail('#ffffff', '#ff7043'), 0.45], [fish('#2e9e5b'), 0.4], [sail('#ffee58', '#29b6f6'), 0.45], [fish('#e53935'), 0.4]].slice(0, lite ? 4 : 5).forEach(([f], j, a) => st.mover(f, on(out, (j + 0.35) * S / a.length, 0.4, float(0, 0.03))));
  st.mover(k => { k.P.add('hull', '#e53935', 0, 0, 0.9, 0.3, 0.16, 0.75).add('box', '#ffffff', 0, 0.14, 0.95, 0.14, 0.1, 0.3); person(k, 0, 0.82, '#ff8a65', { y: 0.1, s: 0.8 }); k.P.add('ball', '#fdd835', 0, 0.08, -0.55, 0.13, 0.12, 0.72).add('box', '#eceff1', 0, 0.1, 0.35, 0.012, 0.012, 0.5); for (let j = 0; j < 4; j++) person(k, 0, -0.95 + j * 0.27, CLOTH[j], { y: 0.06, s: 0.75, hat: '#ff7043' }); k.L.add('quad', '#e8fbfc', 0, 0.015, -1.5, 0.5, 0.9, 1, -Math.PI / 2); }, on(inn, 20, 1.3, float(0, 0.03)));
  for (let j = 0; j < 3; j++) st.mover(tub, on(inn, 34 + j * 15, 0.12, float(0, 0.03)));
  for (const [x, z, c] of [[-9.6, 3.4, '#ff4081'], [9.7, -0.6, '#ffca28'], [9.6, -4.6, '#29b6f6'], [-9.7, -2.6, '#69f0ae'], [-3.5, 9.7, '#ffca28'], [2.2, 9.8, '#ff4081']]) { const p = r() * 6; st.mover(k => { k.P.add('torus', c, 0, 0.05, 0, 0.16).add('ball', '#f2c29b', 0, 0.16, 0, 0.07).add('ball', '#2b1c16', 0, 0.185, -0.015, 0.068); }, (o, dt, t) => { o.position.set(x, Math.sin(t * 1.6 + p) * 0.03, z); o.rotation.y = t * 0.3 + p; }); }
  // diều và hải âu
  [['#ff5252', '#ffee58', -8, 3.6, -5.5], ['#7c4dff', '#69f0ae', 8.2, 4.2, -4.2], ['#29b6f6', '#ff8a65', -8.6, 3.3, 1.6]].forEach(([a, b, x, y, z], j) => st.mover(k => { k.P.add('box', a, 0, 0, 0, 0.5, 0.5, 0.02, 0, 0, Math.PI / 4).add('box', b, 0, 0.18, 0.012, 0.25, 0.25, 0.02, 0, 0, Math.PI / 4); for (let q = 0; q < 5; q++) k.P.add('box', q % 2 ? a : b, Math.sin(q) * 0.06, -0.3 - q * 0.17, 0, 0.09, 0.1, 0.015, 0, 0, 0.6); }, (o, dt, t) => { o.position.set(x + Math.sin(t * 0.7 + j) * 0.4, y + Math.sin(t * 1.1 + j * 2) * 0.25, z); o.rotation.set(-0.5, 0, Math.sin(t * 0.9 + j) * 0.25); }));
  if (!lite) for (let j = 0; j < 3; j++) st.mover(k => { k.P.add('ball', '#ffffff', 0, 0, 0, 0.05, 0.045, 0.14); for (const e of [-1, 1]) k.P.add('box', '#eceff1', e * 0.16, 0.02, 0, 0.3, 0.012, 0.09, 0, 0, e * 0.3); }, (o, dt, t) => { const a = t * 0.22 + j * 2.1, R = 9 + j; o.position.set(Math.cos(a) * R, 3.4 + j * 0.5 + Math.sin(t + j) * 0.2, Math.sin(a) * R); o.rotation.y = -a; });
  return st.done();
}

// ========== 2. Mùa mưa: miền Tây mùa nước nổi ==========
function delta(lite) {
  const st = stage(43, { tint: '#f6fbf4', lit: true, glow: 1.3 }), { r, pick, g } = st;
  st.ground(P => {
    P.add(ringGeo(9.05, 2.4), '#7a5f3e', 0, 0.01, 0, 1).add(ringGeo(8.85, 2.2), '#5f8f45', 0, 0.018, 0, 1);
    for (let j = 0; j < 90; j++) { const e = 6.5 + r() * 2.1, u = -8.3 + r() * 16.6, q = Math.floor(r() * 4), [x, z] = [[u, e], [u, -e], [e, u], [-e, u]][q]; P.add('cone', r() < 0.5 ? '#77a955' : '#4d7d38', x, 0.02, z, 0.06, 0.12 + r() * 0.1, 0.06); }
    for (let j = 0; j < 64; j++) { const f = -7.05 + (j % 16) * 0.94, [x, z, v] = [[f, 6.75, 1], [f, -6.75, 1], [6.75, f, 0], [-6.75, f, 0]][Math.floor(j / 16)]; P.add('box', j % 2 ? '#a9835a' : '#9a7650', x, 0.012, z, v ? 0.9 : 0.62, 0.03, v ? 0.62 : 0.9); }   // lối ván gỗ quanh bàn
    // cây rơm, lu nước, giỏ tôm cá
    for (const [x, z] of [[-7.8, 1.5], [7.8, -1.6]]) P.add('cone', '#d8b65a', x, 0, z, 0.75, 1.35, 0.75).add('cyl', '#e6c871', x, 0, z, 0.66, 0.45, 0.66).add('cyl', '#7a5f3e', x, 1.2, z, 0.03, 0.4, 0.03);
    for (const [x, z] of [[7.6, 3], [7.95, 3.45], [-7.7, -2.2], [-8, -1.7], [-7.5, 4.6]]) P.add('ball', '#8a4b2c', x, 0.24, z, 0.26, 0.28, 0.26).add('cyl', '#6f3a20', x, 0.44, z, 0.17, 0.07, 0.17).add('disc', '#8fb7c4', x, 0.515, z, 0.14, 0.14, 1, -Math.PI / 2);
  });
  [0, 1].forEach(k => st.mover(b => { for (let j = 0; j < 130; j++) { const a = r() * TAU, d = 9.8 + r() * 11; b.L.add('quad', k ? '#8db5ab' : '#a9cbbf', Math.cos(a) * d * 1.1, 0.012, Math.sin(a) * d * 1.1, 0.4 + r() * 0.7, 0.035, 1, -Math.PI / 2); } }, (o, dt, t) => { o.position.x = Math.sin(t * 0.4 + k * 3) * 0.3; }));
  // vòng sóng mưa rơi trên mặt nước
  for (let j = 0; j < (lite ? 6 : 14); j++) { const m = new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#e6f4ee', transparent: true, depthWrite: false })); g.add(m); let last = 9, p = r(); st.live.push({ o: m, step(o, dt, t) { const f = (t * 0.8 + p) % 1; if (f < last) { const u = -10 + Math.random() * 20, e = 9.4 + Math.random() * 1.5, q = Math.floor(Math.random() * 4); [o.position.x, o.position.z] = [[u, e], [u, -e], [e, u], [-e, u]][q]; } last = f; o.position.y = 0.025; o.scale.setScalar(0.05 + f * 0.4); o.material.opacity = 0.7 * (1 - f); } }); }
  const lotus = (k, x, z) => { k.at(x, z, r() * 6); for (let j = 0; j < 6; j++) k.P.add('disc', j % 2 ? '#4c9a50' : '#3b8443', (r() - 0.5) * 1.2, 0.03 + j * 0.002, (r() - 0.5) * 0.8, 0.13 + r() * 0.09, 0.13 + r() * 0.09, 1, -Math.PI / 2); for (let j = 0; j < 3; j++) { const X = (r() - 0.5) * 0.9, Z = (r() - 0.5) * 0.6; k.P.add('cyl', '#5b8f45', X, 0, Z, 0.012, 0.18, 0.012); for (let q = 0; q < 6; q++) k.P.add('rock', q % 2 ? '#ff8fbf' : '#ffc3dc', X + Math.cos(q * 1.05) * 0.05, 0.22, Z + Math.sin(q * 1.05) * 0.05, 0.03, 0.075, 0.03); k.P.add('ball', '#ffe066', X, 0.21, Z, 0.03); } };
  const nipa = (k, x, z, s = 1) => { k.at(x, z, r() * 6, s); for (let j = 0; j < 9; j++) k.P.add('leaf', j % 2 ? '#3f7f3a' : '#5a9a48', 0, 0.02, 0, 0.75, 1.4, 1, 0, j * TAU / 9, 0.85 + r() * 0.35); };
  const stilt = (k, x) => {   // nhà sàn mái lá trên mé sông
    k.at(x, -0.5); const c = pick(['#b98a56', '#7fa7a0', '#c9a15f', '#a7bcc4', '#c98a6a']), rf = pick(['#a5813f', '#8c6d38', '#9aa6ab', '#b0573f']); for (const a of [-0.75, 0, 0.75]) for (const b of [0.55, -0.4, -1.2]) k.P.add('cyl', '#5d4630', a, 0, b, 0.04, 0.5, 0.04);
    k.P.add('box', '#8a6a45', 0, 0.46, -0.32, 1.8, 0.06, 1.95).add('box', c, 0, 0.52, -0.6, 1.55, 0.7, 1.2).add('gable', rf, 0, 1.18, -0.42, 1.95, 0.55, 1.95); k.W.add('quad', '#ffcf7a', -0.36, 0.86, 0.006, 0.36, 0.5, 1); k.W.add('quad', '#ffd98a', 0.4, 0.92, 0.006, 0.34, 0.28, 1); for (const a of [-0.85, 0.85]) k.P.add('cyl', '#5d4630', a, 0.5, 0.5, 0.03, 0.75, 0.03); k.P.add('box', '#6d5236', 0.42, 0.72, 0.55, 0.9, 0.03, 0.03);
    k.P.add('box', '#6d5236', -0.55, 0.2, 0.75, 0.4, 0.03, 0.2).add('box', '#6d5236', -0.55, 0.34, 0.62, 0.4, 0.03, 0.2); person(k, 0.3, 0.3, pick(CLOTH), { y: 0.52, hat: r() < 0.5 ? 1 : 0 }); for (let j = 0; j < 3; j++) k.P.add('box', pick(CLOTH), 0.15 + j * 0.24, 0.98, 0.5, 0.17, 0.2, 0.01);
  };
  const field = (k, z0) => { k.at(0, 0); k.P.add('box', '#6f5a3a', 0, 0, z0 - 6, 30, 0.1, 9.4); for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) { const x = -13.2 + i * 3.3, z = z0 - 2.9 - j * 3; k.P.add('box', ['#7fb84a', '#94c65a', '#6aa544', '#8a9f82'][(i * 3 + j * 5) % 4], x, 0.05, z, 3.05, 0.08, 2.75); if ((i * 3 + j * 5) % 4 < 3) for (let q = 0; q < 10; q++) k.P.add('box', '#5b9a3c', x, 0.13, z - 1.2 + q * 0.27, 2.8, 0.07, 0.05); } };
  for (const nm of ['trai', 'phai']) st.side(nm, k => { field(k, -0.9); for (let j = 0; j < 7; j++) if (j === 3) nipa(k, -8.4 + j * 2.8, -0.2, 1.2); else stilt(k, -8.4 + j * 2.8); for (let x = -7; x < 9; x += 2.8) nipa(k, x, -0.4, 0.9); k.at(0, 0); for (let x = -9; x < 10; x += 3.1) palm(k, r, x, -2.3 - r(), 1.25 + r() * 0.3); for (const x of [-6, 1.3, 7]) lotus(k, x, 0.75); });
  st.side('sau', k => {
    field(k, -0.4); k.at(0, 0); for (const x of [-11, -8.7, -3, 3, 6.6, 9.4, 12]) palm(k, r, x, -1.5 - r() * 0.6, 1.3 + r() * 0.3); for (let x = -9.6; x < 10; x += 2.4) nipa(k, x, -0.35, 1); for (const x of [-7.6, -3.4, 3.6, 7.8]) lotus(k, x, 0.8);
    stilt(k, -10.2); stilt(k, 10.6);
    // cầu khỉ bắc từ bờ sang
    k.at(-5.5, 0); for (let j = 0; j < 7; j++) { const z = 2.1 - j * 0.45, y = 0.35 + Math.sin(j / 6 * Math.PI) * 0.4; for (const e of [-1, 1]) k.P.add('cyl', '#8a6a45', e * 0.12, 0, z, 0.025, y + 0.05, 0.025, 0, 0, e * 0.18); if (j < 6) { const y2 = 0.35 + Math.sin((j + 1) / 6 * Math.PI) * 0.4, a = Math.atan2(y2 - y, 0.45); k.P.add('box', '#b08a52', 0, (y + y2) / 2, z - 0.225, 0.09, 0.05, 0.5, a).add('box', '#b08a52', 0.2, (y + y2) / 2 + 0.36, z - 0.225, 0.03, 0.03, 0.5, a); } } person(k, 0, 0.9, '#8e24aa', { y: 0.76, hat: 1 });
    // trâu cày, chú chăn trâu
    const buffalo = (x, z, ry) => { k.at(x, z, ry); k.P.add('ball', '#4a4a52', 0, 0.42, 0, 0.24, 0.23, 0.42).add('ball', '#4a4a52', 0, 0.5, 0.48, 0.13, 0.13, 0.19); for (const a of [-1, 1]) { k.P.add('cone', '#d8d2c0', a * 0.17, 0.55, 0.44, 0.04, 0.3, 0.04, 0, 0, -a * 1.2); for (const b of [-0.24, 0.24]) k.P.add('cyl', '#3d3d45', a * 0.13, 0.08, b, 0.05, 0.28, 0.05); } person(k, 0, -0.05, '#1e88e5', { y: 0.6, hat: 1, s: 0.75 }); }; buffalo(-2, -3, 1.2); buffalo(4.8, -3.4, -0.9);
    k.at(-5, -7.5); k.P.add('box', '#c98a6a', 0, 0.1, 0, 2.2, 0.9, 1.4).add('gable', '#a5813f', 0, 1, 0, 2, 0.75, 2.6, 0, Math.PI / 2); k.at(5.5, -8); k.P.add('box', '#7fa7a0', 0, 0.1, 0, 2.2, 0.9, 1.4).add('gable', '#8c6d38', 0, 1, 0, 2, 0.75, 2.6, 0, Math.PI / 2);
  });
  st.side('truoc', k => { for (let x = -8; x < 10; x += 2.7) { lotus(k, x, 0.2); nipa(k, x + 1.3, -0.9, 0.8); } });
  // ghe chợ nổi: mỗi ghe chở một thứ trái cây, treo mẫu lên cây bẹo
  const FRUIT = [['#ff8f00', 'ball', 0.09], ['#2e7d32', 'ball', 0.1], ['#fdd835', 'rock', 0.075], ['#c62828', 'rock', 0.065], ['#9c5a9e', 'ball', 0.06], ['#8bc34a', 'cone', 0.09]];
  const boat = j => k => { const [c, kind, s] = FRUIT[j % 6], hull = ['#8d5a34', '#1f7a8c', '#a33a2c', '#6d4a2f'][j % 4]; k.P.add('hull', hull, 0, -0.04, 0, 0.62, 0.26, 1.9).add('box', '#5d4630', 0, 0.16, 0, 0.5, 0.03, 1.35);
    for (let q = 0; q < 15; q++) k.P.add(kind, c, (q % 3 - 1) * 0.13 + (r() - 0.5) * 0.04, 0.25 + (q % 5 === 2 ? 0.11 : 0) - (kind === 'cone' ? 0.06 : 0), 0.12 + Math.floor(q / 3) * 0.11, s, kind === 'cone' ? s * 1.8 : s, s);
    if (j % 2) k.P.add(new THREE.CylinderGeometry(0.3, 0.3, 0.62, 12, 1, false, 0, Math.PI).toNonIndexed(), '#b08a4a', 0, 0.2, -0.3, 1, 1, 1, Math.PI / 2, -Math.PI / 2 + Math.PI / 2, 0); else k.P.add('cyl', '#eceff1', 0, 0.2, -0.25, 0.015, 0.7, 0.015).add('cone', pick(['#e53935', '#1e88e5', '#fb8c00']), 0, 0.8, -0.25, 0.42, 0.18, 0.42);
    k.P.add('cyl', '#c8a165', 0, 0.2, 0.74, 0.018, 1.15, 0.018).add('box', '#c8a165', 0, 1.28, 0.74, 0.3, 0.015, 0.015); for (const e of [-0.12, 0, 0.12]) k.P.add(kind, c, e, 1.17, 0.74, s * 0.75); person(k, 0, -0.72, pick(CLOTH), { y: 0.16, hat: 1, s: 0.9 }); k.P.add('cyl', '#8a6a45', 0.24, 0.1, -0.8, 0.014, 0.7, 0.014, -0.5); };
  const a = lane(10.15, 3.1, 1), b = lane(9.55, 2.7, -1), na = lite ? 4 : 7, nb = lite ? 3 : 5;
  for (let j = 0; j < na; j++) st.mover(boat(j), on(a, (j + 0.2) * a.len / na, 0.42, float(0, 0.025)));
  for (let j = 0; j < nb; j++) st.mover(k => { k.P.add('hull', '#7a5533', 0, -0.04, 0, 0.34, 0.17, 1.2); person(k, 0, -0.3, pick(['#8e24aa', '#6d4c41', '#1e88e5']), { y: 0.06, hat: 1, s: 0.9 }); k.P.add('rock', FRUIT[(j + 2) % 6][0], 0, 0.16, 0.2, 0.12, 0.09, 0.2).add('cyl', '#8a6a45', 0.14, 0.02, -0.25, 0.012, 0.7, 0.012, 0.5, 0, 0.3); }, on(b, (j + 0.5) * b.len / nb, 0.6, float(0, 0.025)));
  return st.done();
}

// ========== 3. Trung thu: phố cổ, rước đèn, sông hoa đăng ==========
function oldTown(lite) {
  const st = stage(61, { tint: '#fbeefc', lit: true, glow: 1.4 }), { r, pick } = st, LAN = ['#ff5a36', '#ffc21a', '#ff4fa3', '#43d17a', '#4dc3ff', '#ffe9a8'];
  st.ground(P => {
    P.add(ringGeo(13.5, 4, 0), '#4d4378', 0, 0.006, 0, 1).add(ringGeo(R1 + 0.1, 3.05, R0, 1.7), '#7c6f9c', 0, 0.014, 0, 1).add(ringGeo(R0, 1.7, PLAZA - 0.06, 1.6), '#b8aacb', 0, 0.02, 0, 1).add(ringGeo(PLAZA - 0.05, 1.6), '#5a4f8c', 0, 0.012, 0, 1);
    const ln = [lane(R0 + 0.35, 1.9, 1), lane(MID, 2.3, 1), lane(R1 - 0.3, 2.8, 1)], o = new THREE.Object3D(); ln.forEach((l, i) => { const n = Math.floor(l.len / 0.52); for (let k = 0; k < n; k++) { l.at((k + i * 0.5) * l.len / n, o); P.add('quad', ['#8b7dab', '#73668f', '#83769f'][(k * 7 + i) % 3], o.position.x, 0.02, o.position.z, 0.38, 0.48, 1, -Math.PI / 2, 0, o.rotation.y); } });   // đường lát đá
    for (let i = -8; i < 8; i++) for (let j = -8; j < 8; j++) { const x = i + 0.5, z = j + 0.5; if (Math.max(Math.abs(x), Math.abs(z)) > 5.8 && (i + j) % 2 === 0 && !(Math.abs(x) > 7 && Math.abs(z) > 7)) P.add('quad', '#4f4580', x, 0.018, z, 0.96, 0.96, 1, -Math.PI / 2); }
  });
  let sg = 0;
  const house = (k, x, w, two) => {   // nhà cổ: tường vàng, cửa gỗ, mái ngói âm dương, lồng đèn dưới hiên
    k.at(x, 0); const c = pick(['#f0b53c', '#e8a63a', '#f3c25a', '#dba24e']), wood = '#5b3420', tile = pick(['#7a4a3c', '#6d4238', '#85513f']), H = two ? 1.45 : 0.82;
    k.P.add('box', c, 0, 0, -1.1, w, H, 1.9); for (const e of [-1, 0, 1]) k.L.add('quad', '#ffc46a', e * w * 0.28, 0.3, -0.145, w * 0.2, 0.56, 1); for (const e of [-1.5, -0.5, 0.5, 1.5]) k.P.add('box', wood, e * w * 0.28, 0, -0.12, 0.05, 0.68, 0.06); for (const e of [-1, 1]) k.P.add('cyl', wood, e * w * 0.45, 0, 0.16, 0.035, 0.66, 0.035);
    k.P.add('box', tile, 0, 0.7, 0.03, w * 1.02, 0.05, 0.55, 0.32); for (let j = 0; j < 7; j++) k.P.add('box', '#a06a55', (j - 3) * w * 0.15, 0.735, 0.03, 0.035, 0.03, 0.54, 0.32);
    if (two) { for (const e of [-1, 1]) { k.L.add('quad', '#ffd98a', e * w * 0.24, 1.12, -0.145, w * 0.24, 0.34, 1); for (const q of [-1, 1]) k.P.add('box', '#3f7a6b', e * w * 0.24 + q * w * 0.155, 0.95, -0.13, w * 0.06, 0.34, 0.03); } k.P.add('box', wood, 0, 0.88, -0.04, w * 0.9, 0.025, 0.2).add('box', wood, 0, 1, 0.04, w * 0.9, 0.02, 0.02); }
    k.P.add('gable', tile, 0, H, -1.05, 2.25, 0.55, w * 1.06, 0, Math.PI / 2).add('box', '#a06a55', 0, H + 0.52, -1.05, w * 1.08, 0.07, 0.1); for (let j = 0; j < 8; j++) k.P.add('box', '#94604c', (j - 3.5) * w * 0.135, H + 0.27, -0.48, 0.04, 0.03, 1.22, 0.455);
    for (let j = 0; j < 3; j++) { const X = (j - 1) * w * 0.32, l = LAN[(sg + j) % 6]; k.L.add('ball', l, X, 0.52, 0.24, 0.085, 0.1, 0.085); k.P.add('cyl', '#d9a441', X, 0.38, 0.24, 0.02, 0.05, 0.02); } k.S.add(k.P.base, [19, 20, 21, 22][sg++ % 4], 0, 0.79, 0.27, 0.72, 0.24);
  };
  const row = (k, a, b) => { while (a < b - 0.9) { let w = 1.45 + r() * 0.6; if (b - a - w < 1.1) w = b - a; house(k, a + w / 2, w - 0.05, r() < 0.65); a += w; } };
  const strings = k => { k.at(0, 0); for (let q = 0; q < 7; q++) { const x = -9 + q * 3; k.P.add('cyl', '#4a3226', x, 0, 0.62, 0.03, 1.75, 0.03); if (q < 6) for (let j = 1; j < 7; j++) { const f = j / 7; k.L.add('ball', LAN[(j + q) % 6], x + 3 * f, 1.62 - 0.9 * f * (1 - f), 0.62, 0.1, j % 2 ? 0.12 : 0.085, 0.1); } } };
  const extra = k => { for (let x = -8.5; x < 9; x += 2.7) { k.at(x, 0.42); if (r() < 0.55) { k.P.add('box', '#5b3420', 0, 0.16, 0, 0.5, 0.03, 0.26); for (let j = 0; j < 3; j++) k.P.add('cyl', '#d08a3a', -0.15 + j * 0.15, 0.19, 0, 0.055, 0.045, 0.055); k.L.add('ball', '#ffe0a0', 0, 0.26, 0, 0.03); person(k, -0.38, 0, pick(CLOTH), { s: 0.8 }); person(k, 0.38, 0.03, pick(CLOTH), { s: 0.8 }); } else { k.P.add('cyl', '#8a4b2c', 0, 0, 0, 0.12, 0.2, 0.12); for (let j = 0; j < 5; j++) k.P.add('rock', '#4f8f57', (r() - 0.5) * 0.22, 0.32 + r() * 0.2, (r() - 0.5) * 0.22, 0.11); } } };
  st.side('trai', k => { row(k, -9.7, 9.7); strings(k); extra(k); }); st.side('phai', k => { row(k, -9.7, 9.7); strings(k); extra(k); });
  st.side('sau', k => { row(k, -13.4, -3); row(k, 3, 13.4); row(k, -3, 3); strings(k); extra(k); k.at(0, 0); pagoda(k, -5.2, -4.6, 7, 2.3, '#e8a63a', '#6d4238'); pagoda(k, 7.5, -4.2, 4, 2.6, '#f0b53c', '#7a4a3c'); for (const [x, z, w] of [[-10.5, -4, 2.4], [-1.4, -4.4, 2.8], [2.6, -4, 2.2], [12, -4.2, 2.4]]) k.P.add('box', '#c98f3c', x, 0, z, w, 1.6, 1.6).add('gable', '#6d4238', x, 1.6, z, 2, 0.6, w * 1.08, 0, Math.PI / 2); });
  st.side('truoc', k => {   // sông và chùa cầu
    k.P.add('box', '#23306e', 0, 0.005, -5.2, 34, 0.02, 9.6).add('box', '#b8aacb', 0, 0, -0.35, 34, 0.09, 0.14); for (let j = 0; j < 40; j++) k.P.add('quad', '#4b5cab', (r() - 0.5) * 30, 0.03, -0.9 - r() * 8, 0.6 + r(), 0.04, 1, -Math.PI / 2);
    k.at(0, -2.4); for (let j = 0; j < 9; j++) { const z = 1.9 - j * 0.48, y = 0.12 + Math.sin(j / 8 * Math.PI) * 0.32; k.P.add('box', '#a8432f', 0, y, z, 1.1, 0.09, 0.5); if (j > 1 && j < 7) { for (const e of [-1, 1]) k.P.add('cyl', '#5b3420', e * 0.48, y, z, 0.03, 0.62, 0.03); k.P.add('gable', '#6d4238', 0, 0.98, z, 1.5, 0.38, 0.5); k.L.add('ball', LAN[j % 6], 0.55, 0.86, z, 0.07); k.L.add('ball', LAN[(j + 3) % 6], -0.55, 0.86, z, 0.07); } }
  });
  // hoa đăng trôi trên sông
  for (let q = 0; q < 2; q++) st.mover(k => { for (let j = 0; j < 14; j++) { const x = (r() - 0.5) * 26, z = 11.8 + r() * 5, c = LAN[Math.floor(r() * 6)]; for (let p = 0; p < 5; p++) k.P.add('ball', '#ff9ec4', x + Math.cos(p * 1.26) * 0.09, 0.05, z + Math.sin(p * 1.26) * 0.09, 0.05, 0.03, 0.05); k.L.add('ball', c, x, 0.11, z, 0.06, 0.075, 0.06); } }, (o, dt, t) => { o.position.set(Math.sin(t * 0.12 + q * 3) * 1.6, Math.sin(t * 1.2 + q) * 0.015, 0); });
  st.mover(k => { k.P.add('hull', '#5b3420', 0, 0, 0, 0.55, 0.22, 1.7); person(k, 0, -0.5, '#fdd835', { hat: 1, y: 0.12 }); person(k, 0, 0.2, '#ff80ab', { y: 0.1, dress: true }); k.L.add('ball', '#ff5a36', 0, 0.62, 0.72, 0.1); k.P.add('cyl', '#5b3420', 0, 0.2, 0.72, 0.015, 0.45, 0.015); }, (o, dt, t) => { o.position.set(Math.sin(t * 0.07) * 9, 0.02 + Math.sin(t * 1.3) * 0.015, 13); o.rotation.y = Math.cos(t * 0.07) > 0 ? Math.PI / 2 : -Math.PI / 2; });
  // đoàn rước đèn: ông Địa, lân, trẻ em cầm đèn ông sao, cá chép, lồng đèn tròn
  const ln = lane(MID + 0.1, 2.45, 1), star = (() => { const s = new THREE.Shape(); for (let q = 0; q < 10; q++) { const a = Math.PI / 2 + q * Math.PI / 5, R = q % 2 ? 0.42 : 1; s[q ? 'lineTo' : 'moveTo'](Math.cos(a) * R, Math.sin(a) * R); } return new THREE.ExtrudeGeometry(s, { depth: 0.25, bevelEnabled: false }).translate(0, 0, -0.12); })();
  const kid = j => k => { const c = LAN[j % 6]; for (const e of [-1, 1]) { person(k, e * 0.17, 0, CLOTH[(j + (e > 0 ? 3 : 0)) % 7], { s: 0.78 }); k.P.add('cyl', '#c8a165', e * 0.17 + 0.07, 0.2, 0.08, 0.01, 0.42, 0.01, 0.25); const X = e * 0.17 + 0.07, y = 0.72, Z = 0.2, kd = (j + (e > 0 ? 1 : 0)) % 3; if (kd === 0) { k.L.add(star, c, X, y, Z, 0.16, 0.16, 0.16, -0.7); k.L.add(new THREE.TorusGeometry(0.17, 0.012, 5, 18).toNonIndexed(), '#ffe066', X, y, Z, 1, 1, 1, -0.7); } else if (kd === 1) { k.L.add('ball', c, X, y, Z, 0.09, 0.08, 0.16); k.L.add('cone', '#ffe066', X, y, Z - 0.2, 0.08, 0.12, 0.03, Math.PI / 2); } else k.L.add('ball', c, X, y, Z, 0.11, 0.09, 0.11); } };
  const nk = lite ? 7 : 12, s0 = 70; for (let j = 0; j < nk; j++) st.mover(kid(j), on(ln, s0 - j * 0.85, 0.5, hop));
  st.mover(k => { k.P.add('rock', '#e53935', 0, 0.42, 0.12, 0.23, 0.2, 0.2).add('box', '#ffd21f', 0, 0.3, 0.26, 0.3, 0.05, 0.16, 0.2).add('cone', '#ffd21f', 0, 0.56, 0.1, 0.05, 0.16, 0.05); for (const e of [-1, 1]) { k.L.add('ball', '#ffffff', e * 0.1, 0.5, 0.25, 0.065); k.P.add('ball', '#111111', e * 0.1, 0.51, 0.3, 0.032); } for (let j = 0; j < 5; j++) k.P.add('ball', j % 2 ? '#ffd21f' : '#e53935', 0, 0.36, -0.08 - j * 0.13, 0.17, 0.12, 0.11); for (const z of [0.08, -0.5]) for (const e of [-1, 1]) k.P.add('box', '#ffd21f', e * 0.08, 0, z, 0.07, 0.28, 0.09); }, on(ln, s0 + 1.3, 0.5, (o, t) => { o.position.y = 0.02 + Math.abs(Math.sin(t * 5)) * 0.1; o.rotation.y += Math.sin(t * 2.3) * 0.2; }));
  st.mover(k => { person(k, 0, 0, '#e53935'); k.P.add('ball', '#e53935', 0, 0.25, 0.04, 0.13).add('ball', '#ffb3a0', 0, 0.46, 0, 0.13).add('ball', '#111111', 0.045, 0.49, 0.11, 0.018).add('ball', '#111111', -0.045, 0.49, 0.11, 0.018).add('box', '#c4161c', 0, 0.41, 0.115, 0.08, 0.02, 0.02).add('disc', '#ffe0a0', 0.2, 0.3, 0.08, 0.11); }, on(ln, s0 + 2.3, 0.5, hop));
  const rev = lane(MID - 0.42, 2, -1); for (let j = 0; j < (lite ? 3 : 6); j++) st.mover(k => { person(k, -0.11, 0, pick(['#ffffff', '#ffd6ec', '#ffe9a8']), { dress: true, hat: 1 }); person(k, 0.12, 0.02, pick(CLOTH)); }, on(rev, (j + 0.2) * rev.len / 6, 0.28, hop));
  return st.done();
}

export function makePlace(k, { lite = false } = {}) { return k === 4 ? makeCity({ lite }) : [flowerStreet, beach, delta, oldTown][k](lite); }
