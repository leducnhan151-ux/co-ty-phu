// Mùa Noel. Các mùa khác ở places3d.js (dùng chung bộ dựng khối, bảng hiệu, làn đường trong tệp này).
// Khu phố Sài Gòn quanh bàn cờ: quảng trường lát gạch, đường vòng có xe chạy, vỉa hè cà phê cóc, dãy nhà ống,
// chợ có tháp đồng hồ, nhà hát, cao ốc phía xa. Chỉ là hình ảnh, nằm ngoài mép bàn, đổi sắc theo mùa.
// Mọi khối màu của một phía được gộp thành 1 lưới (màu theo đỉnh) nên cả bối cảnh chỉ tốn khoảng chục lượt vẽ.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const G = -0.3, PLAZA = 8.6, R0 = 8.7, R1 = 10.1, WALK = 10.75, FRONT = 10.85;   // mặt đất; mép quảng trường, lòng đường, vỉa hè, mặt tiền nhà
const UNIT = {
  box: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0).toNonIndexed(),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 9).translate(0, 0.5, 0).toNonIndexed(),
  cone: new THREE.ConeGeometry(1, 1, 9).translate(0, 0.5, 0).toNonIndexed(),
  pyr: new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0).toNonIndexed(),   // mái chóp vuông cạnh 1
  gable: (() => { const s = new THREE.Shape([[-0.5, 0], [0.5, 0], [0, 1]].map(p => new THREE.Vector2(...p))); return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5); })(),
  ball: new THREE.IcosahedronGeometry(1, 1), rock: new THREE.IcosahedronGeometry(1, 0),
  quad: new THREE.PlaneGeometry(1, 1).toNonIndexed(), disc: new THREE.CircleGeometry(1, 20).toNonIndexed(),
};
const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const tmp = new THREE.Matrix4(), nrm = new THREE.Matrix3(), q = new THREE.Quaternion(), eul = new THREE.Euler(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), col = new THREE.Color();

// Bảng gom khối: add(hình, màu, vị trí, cỡ, xoay). `base` là chỗ đứng của món đang dựng
// Ghi thẳng vào 1 mảng lớn dần (không tạo hình tạm) để đổi mùa không bị khựng.
class Paint {
  constructor() { this.n = 0; this.cap = 0; this.grow(6000); this.base = new THREE.Matrix4(); }
  grow(need) { if (need <= this.cap) return; this.cap = Math.max(need, this.cap * 2); for (const k of ['pos', 'nor', 'clr']) { const a = new Float32Array(this.cap * 3); if (this[k]) a.set(this[k].subarray(0, this.n * 3)); this[k] = a; } }
  at(x, y, z, ry = 0, s = 1) { this.base.compose(v1.set(x, y, z), q.setFromEuler(eul.set(0, ry, 0)), v2.set(s, s, s)); return this; }
  add(kind, color, x, y, z, sx, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
    const g = typeof kind === 'string' ? UNIT[kind] : kind, p = g.attributes.position.array, m = g.attributes.normal.array, cnt = g.attributes.position.count;
    tmp.compose(v1.set(x, y, z), q.setFromEuler(eul.set(rx, ry, rz)), v2.set(sx, sy, sz)).premultiply(this.base); nrm.getNormalMatrix(tmp); col.set(color);
    const e = tmp.elements, f = nrm.elements, { r, g: gr, b } = col; this.grow(this.n + cnt);
    for (let i = 0, o = this.n * 3; i < cnt * 3; i += 3, o += 3) {
      const X = p[i], Y = p[i + 1], Z = p[i + 2], A = m[i], B = m[i + 1], C = m[i + 2];
      this.pos[o] = e[0] * X + e[4] * Y + e[8] * Z + e[12]; this.pos[o + 1] = e[1] * X + e[5] * Y + e[9] * Z + e[13]; this.pos[o + 2] = e[2] * X + e[6] * Y + e[10] * Z + e[14];
      const a = f[0] * A + f[3] * B + f[6] * C, c = f[1] * A + f[4] * B + f[7] * C, d = f[2] * A + f[5] * B + f[8] * C, l = 1 / (Math.sqrt(a * a + c * c + d * d) || 1);
      this.nor[o] = a * l; this.nor[o + 1] = c * l; this.nor[o + 2] = d * l; this.clr[o] = r; this.clr[o + 1] = gr; this.clr[o + 2] = b;
    }
    this.n += cnt; return this;
  }
  mesh(m) {
    if (!this.n) return null;
    const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', this.pos], ['normal', this.nor], ['color', this.clr]]) g.setAttribute(k, new THREE.BufferAttribute(a.slice(0, this.n * 3), 3));
    this.n = 0; return new THREE.Mesh(g, m);
  }
}

// ---------- Bảng hiệu (1 ảnh chung) ----------
const SIGNS = [['PHỞ BÒ', '#c62828', '#fff'], ['CÀ PHÊ', '#4e342e', '#ffd54f'], ['CƠM TẤM', '#f9a825', '#7f0000'], ['BÁNH MÌ', '#ef6c00', '#fff'], ['HỦ TIẾU', '#00695c', '#fff'], ['TIỆM VÀNG', '#8e0000', '#ffe066'],
  ['SỬA XE', '#1565c0', '#fff'], ['TRÀ SỮA', '#ad1457', '#fff'], ['TẠP HÓA', '#2e7d32', '#fff'], ['NHÀ SÁCH', '#283593', '#fff'], ['BÚN CHẢ', '#6a1b9a', '#fff'], ['CHÈ BA MÀU', '#00838f', '#fff'], ['CHỢ BẾN THÀNH', '#f4d58a', '#8e1b1b'], ['NHÀ HÁT', '#f7ead0', '#5d4037'], ['HỚT TÓC', '#37474f', '#fff'], ['BÁNH XÈO', '#d84315', '#fff176'],
  ['CHÚC MỪNG', '#c4161c', '#ffe066'], ['NĂM MỚI', '#c4161c', '#ffe066'], ['CHỢ HOA XUÂN', '#ad1457', '#fff59d'], ['ĐÈN LỒNG', '#8e1b1b', '#ffe066'], ['BÁNH NƯỚNG', '#6d3b1e', '#ffe0a3'], ['TRÀ QUÁN', '#33502e', '#fff3c4'], ['TƠ LỤA', '#6a1b5a', '#ffd6ec'], ['HẢI SẢN', '#01579b', '#fff'],
  ['CHỢ NỔI', '#00695c', '#ffe066'], ['BIỂN XANH', '#0288d1', '#fff'], ['NƯỚC DỪA', '#2e7d32', '#fff']];
let signTex = null;
function signTexture() {
  if (signTex) return signTex;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const x = c.getContext('2d');
  SIGNS.forEach(([t, bg, fg], i) => {
    const X = i % 4 * 256, Y = Math.floor(i / 4) * 128; x.fillStyle = bg; x.fillRect(X, Y, 256, 128); x.strokeStyle = fg; x.lineWidth = 6; x.strokeRect(X + 8, Y + 8, 240, 112);
    let s = 64; do x.font = `900 ${s}px system-ui, sans-serif`; while (x.measureText(t).width > 216 && (s -= 2));
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, X + 128, Y + 68);
  });
  signTex = new THREE.CanvasTexture(c); signTex.colorSpace = THREE.SRGBColorSpace; signTex.anisotropy = 4; signTex.userData.keep = true; return signTex;
}
class Signs {
  constructor() { this.list = []; }
  add(base, i, x, y, z, w, h) {
    const g = UNIT.quad.clone(), uv = g.attributes.uv, cx = i % 4 / 4, cy = 1 - (Math.floor(i / 4) + 1) / 8;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, cx + uv.getX(k) / 4, cy + uv.getY(k) / 8);
    g.applyMatrix4(tmp.makeScale(w, h, 1).setPosition(x, y, z).premultiply(base)); this.list.push(g);
  }
  mesh(m) { return this.list.length ? new THREE.Mesh(mergeGeometries(this.list), m) : null; }
}

// ---------- Sắc thái ----------
// tint: độ sáng khu phố; lit: tỉ lệ cửa sổ sáng đèn; tree: màu tán cây; string: đèn treo dọc phố
const MOOD = { tint: '#b4c0e0', lit: 0.8, pave: ['#d5deec', '#c6d1e3'], walk: '#eef3fa', road: '#4b5670', tree: ['#2e6b45', '#e9f2fb', '#37784f'], string: ['#ff4d4d', '#ffd21f', '#4dc3ff', '#6dff8a'], wet: 0.7, snow: true };
const WALLS = ['#f6d98f', '#f2b8a0', '#a9d6c9', '#f3efe2', '#b7cfe8', '#e9a7a1', '#cfe0a6', '#f7c873', '#d9c3e6'], AWN = ['#e53935', '#1e88e5', '#43a047', '#fb8c00', '#8e24aa'];

// ---------- Nhà cửa (mặt tiền hướng +z) ----------
function city(kit, k, mood, r) {
  const { P, L, S } = kit, pick = a => a[Math.floor(r() * a.length)], glass = mood.lit ? '#34405c' : '#7fb4cf', snow = '#f7fbff';
  const win = (x, y, z, w, h) => { const on = r() < mood.lit; (on ? L : P).add('quad', on ? pick(['#ffd98a', '#ffe9b8', '#ffc861']) : glass, x, y, z, w, h, 1); };
  const place = (x, z = 0, ry = 0, s = 1) => { P.at(x, 0, z, ry, s); L.base.copy(P.base); };
  const cap = (x, y, z, w, d) => mood.snow && P.add('box', snow, x, y, z, w, 0.06, d);
  const api = {
    place,
    // Nhà ống: hẹp, cao, tầng trệt bán hàng, ban công cây xanh, bồn nước trên mái
    tube(x, w, floors, sign) {
      place(x); const wall = pick(WALLS), fh = 0.52, H = 0.62 + (floors - 1) * fh, d = 1.7, trim = '#fff8ea';
      P.add('box', wall, 0, 0, -d / 2, w, H, d);
      (mood.lit ? L : P).add('quad', mood.lit ? '#ffcf7a' : '#5d4a3a', 0, 0.21, 0.006, w * 0.82, 0.42, 1);                                       // tiệm mở cửa
      P.add('box', pick(['#8d6e63', '#c62828', '#00897b']), -w * 0.18, 0, 0.03, w * 0.34, 0.17, 0.1);
      P.add('box', pick(AWN), 0, 0.44, 0.17, w * 0.96, 0.025, 0.36, 0.28);
      S.add(P.base, sign, 0, 0.62, 0.035, w * 0.92, 0.23);
      for (let f = 1; f < floors; f++) {
        const y = 0.62 + (f - 1) * fh; for (const s of [-1, 1]) win(s * w * 0.23, y + 0.3, 0.008, w * 0.28, 0.27);
        if (f > 1 || floors < 3) { P.add('box', trim, 0, y + 0.02, 0.1, w * 0.92, 0.035, 0.2); P.add('box', '#5b6b73', 0, y + 0.15, 0.2, w * 0.92, 0.02, 0.02); for (let j = 0; j < 3; j++) P.add('rock', pick(mood.tree), (j - 1) * w * 0.3, y + 0.1, 0.17, 0.065); }
        else P.add('box', '#eceff1', w * 0.38, y + 0.1, 0.05, 0.14, 0.1, 0.1);                                                                  // máy lạnh
      }
      P.add('box', trim, 0, H, -d / 2, w * 1.03, 0.05, d * 1.02);
      const t = r();
      if (t < 0.4) { P.add('cyl', '#b0bec5', 0, H + 0.12, -0.75, 0.15, 0.26, 0.15); for (const s of [-1, 1]) P.add('box', '#607d8b', s * 0.1, H, -0.75, 0.03, 0.14, 0.2); }
      else if (t < 0.7) P.add('gable', pick(['#b5523b', '#c0563b', '#78909c']), 0, H + 0.04, -d / 2, w * 1.05, 0.32, d);
      else { P.add('box', wall, 0, H + 0.05, -0.12, w * 0.6, 0.18, 0.06); for (let j = 0; j < 4; j++) P.add('rock', pick(mood.tree), (j - 1.5) * w * 0.22, H + 0.1, -0.5 - r() * 0.6, 0.1); }
      cap(0, H + 0.05, -d / 2, w, d * 0.98);
    },
    // Chợ: nhà lồng mái ngói, giữa có tháp đồng hồ 4 mặt
    market(x) {
      place(x); const y = '#f3d27a', t = '#fff3d6', tile = mood.snow ? snow : '#b5452f';
      P.add('box', y, 0, 0, -1.3, 5, 0.75, 2.4).add('gable', tile, 0, 0.75, -1.3, 2.5, 0.62, 5.1, 0, Math.PI / 2);
      for (const s of [-1, 1]) for (let j = 0; j < 4; j++) { (mood.lit ? L : P).add('quad', mood.lit ? '#ffd98a' : '#6d4c33', s * (0.88 + j * 0.46), 0.25, -0.09, 0.32, 0.5, 1); P.add('box', AWN[(j + (s > 0)) % 4], s * (0.88 + j * 0.46), 0.52, 0.02, 0.42, 0.02, 0.28, 0.3); }
      P.add('box', y, 0, 0, -0.35, 1.25, 1.25, 1.1).add('box', t, 0, 1.25, -0.35, 1.36, 0.07, 1.2).add('box', y, 0, 1.32, -0.35, 0.9, 0.75, 0.85).add('box', t, 0, 2.07, -0.35, 1.02, 0.07, 0.97).add('pyr', tile, 0, 2.14, -0.35, 1.05, 0.5, 1).add('cyl', '#d9a441', 0, 2.6, -0.35, 0.02, 0.25, 0.02);
      (mood.lit ? L : P).add('disc', '#fffbe8', 0, 1.7, 0.085, 0.27); P.add('box', '#3e2723', 0, 1.7, 0.095, 0.03, 0.2, 0.012).add('box', '#3e2723', 0.065, 1.69, 0.095, 0.14, 0.028, 0.012);
      for (const s of [-1, 0, 1]) (mood.lit ? L : P).add('quad', mood.lit ? '#ffcf7a' : '#5d4037', s * 0.38, 0.3, 0.206, 0.28, 0.6, 1);
      S.add(P.base, 12, 0, 0.93, 0.21, 1.2, 0.3);
    },
    // Nhà hát kiểu Pháp: vòm cong lớn giữa hai cánh, hàng cột, bậc thềm
    opera(x) {
      place(x); const w = '#f7e8cf', t = '#fffaf0', rf = mood.snow ? snow : '#a8b9c0';
      P.add('box', w, 0, 0, -1.4, 3.6, 1.25, 2.4).add('box', t, 0, 1.25, -1.4, 3.72, 0.07, 2.5).add('gable', rf, 0, 1.32, -1.5, 3.4, 0.5, 2.2);
      P.add('box', t, 0, 0, 0.1, 2.3, 0.09, 0.7).add('box', t, 0, 0.09, 0.05, 2.05, 0.08, 0.5);
      P.add(new THREE.CylinderGeometry(0.82, 0.82, 0.5, 24, 1, false, 0, Math.PI).toNonIndexed(), w, 0, 1.0, -0.12, 1, 1, 1, Math.PI / 2, -Math.PI / 2 + Math.PI / 2, 0);
      P.add(new THREE.RingGeometry(0.66, 0.86, 24, 1, 0, Math.PI).toNonIndexed(), '#e2b65a', 0, 1.0, 0.14, 1);
      L.add(new THREE.CircleGeometry(0.62, 20, 0, Math.PI).toNonIndexed(), mood.lit ? '#ffe1a0' : '#c98f6b', 0, 1.0, 0.145, 1);
      for (const s of [-1, 1]) { for (const e of [0.42, 0.75]) P.add('cyl', t, s * e, 0.17, 0.14, 0.05, 0.8, 0.05); for (const e of [1.15, 1.52]) { win(s * e, 0.85, -0.19, 0.22, 0.4); (mood.lit ? L : P).add('quad', mood.lit ? '#ffcf7a' : '#6d4c33', s * e, 0.3, -0.19, 0.22, 0.45, 1); } }
      (mood.lit ? L : P).add('quad', mood.lit ? '#ffd98a' : '#5d4037', 0, 0.5, 0.135, 0.6, 0.68, 1); S.add(P.base, 13, 0, 0.93, 0.21, 1.3, 0.2);
    },
    // Cao ốc: thân nhiều bậc, dải cửa sổ; kiểu 'sen' có sân đáp trực thăng nhô ra
    tower(x, z, w, h, kind) {
      place(x, z); const body = pick(['#6f93ad', '#8aa9b8', '#a7b7bf', '#7e8fb0']), band = (y, W, D) => { const on = r() < mood.lit; (on ? L : P).add('box', on ? pick(['#ffe3a1', '#cfe3ff', '#ffd27a']) : mood.lit ? glass : '#cfe8f5', 0, y, -w / 2, W * 1.012, 0.07, D * 1.012); };
      if (kind === 'sen') {
        for (let j = 0; j < 9; j++) { const a = j / 9, s = w * (0.72 + 0.42 * Math.sin(a * 2.6)) * (1 - a * 0.45); P.add('cyl', j % 2 ? '#5d9ab8' : '#4c86a5', 0, h * a, -w / 2, s * 0.62, h / 9, s * 0.5); if (r() < mood.lit) L.add('cyl', '#ffe3a1', 0, h * (a + 0.05), -w / 2, s * 0.63, 0.07, s * 0.51); }
        P.add('cyl', '#eceff1', w * 0.62, h * 0.7, -w / 2, w * 0.34, 0.09, w * 0.34).add('cone', '#b0d4e3', 0, h, -w / 2, w * 0.2, h * 0.16, w * 0.16);
      } else if (kind === 'bac') {   // bó ống cao thấp như bó tre
        for (const [dx, dz, f] of [[0, 0, 1], [-0.3, 0.05, 0.86], [0.3, 0.05, 0.78], [-0.3, -0.3, 0.68], [0.3, -0.3, 0.9], [0, 0.3, 0.6], [0, -0.32, 0.72]]) { P.add('box', f > 0.8 ? '#9db7c6' : '#86a4b6', dx * w, 0, -w / 2 + dz * w, w * 0.32, h * f, w * 0.32); for (let y = 0.6; y < h * f - 0.2; y += 0.55) if (r() < mood.lit * 0.8) L.add('box', '#ffe3a1', dx * w, y, -w / 2 + dz * w, w * 0.326, 0.08, w * 0.326); }
        P.add('cyl', '#eceff1', 0, h, -w / 2, 0.03, h * 0.12, 0.03);
      } else { P.add('box', body, 0, 0, -w / 2, w, h, w * 0.8); for (let y = 0.5; y < h - 0.2; y += 0.42) band(y, w, w * 0.8); P.add('box', '#cfd8dc', 0, h, -w / 2, w * 0.5, 0.16, w * 0.4); cap(0, h, -w / 2, w, w * 0.8); }
    },
    tree(x, z, s = 1) { place(x, z, r() * 6, s); P.add('cyl', '#6d4c41', 0, 0, 0, 0.05, 0.6, 0.05); for (let j = 0; j < 5; j++) P.add('rock', mood.tree[j % 3 === 1 && r() < 0.5 ? 1 : j % 2 ? 2 : 0], (r() - 0.5) * 0.4, 0.68 + r() * 0.28, (r() - 0.5) * 0.4, 0.24 + r() * 0.08); if (mood.snow) P.add('rock', snow, 0, 1.05, 0, 0.24, 0.12, 0.24); },
    person(x, z, ry, sit, c = pick(['#e53935', '#1e88e5', '#fdd835', '#8e24aa', '#43a047', '#ffffff'])) {
      place(x, z, ry); const y = sit ? 0.1 : 0; if (!sit) for (const s of [-1, 1]) P.add('box', '#37474f', s * 0.035, 0, 0, 0.05, 0.16, 0.06); else P.add('box', '#37474f', 0, 0.12, 0.07, 0.12, 0.05, 0.14);
      P.add('cyl', c, 0, y + (sit ? 0.02 : 0.14), 0, 0.075, 0.2, 0.055).add('ball', '#f2c29b', 0, y + (sit ? 0.29 : 0.41), 0, 0.065); if (r() < 0.55) P.add('cone', '#ecd9a0', 0, y + (sit ? 0.31 : 0.43), 0, 0.13, 0.08, 0.13); else P.add('ball', '#3e2723', 0, y + (sit ? 0.31 : 0.43), -0.015, 0.066);
    },
    // Quán cóc: bàn ghế nhựa thấp, dù, khách ngồi
    cafe(x, z) {
      place(x, z); const c = pick(['#e53935', '#1e88e5']); P.add('cyl', '#eceff1', 0, 0, 0, 0.015, 0.75, 0.015).add('cone', pick(AWN), 0, 0.68, 0, 0.42, 0.2, 0.42); if (mood.snow) P.add('cone', snow, 0, 0.76, 0, 0.26, 0.13, 0.26);
      P.add('box', c, 0, 0.15, 0, 0.2, 0.025, 0.2); for (const [a, b] of [[0.24, 0], [-0.24, 0.02], [0, 0.24]]) P.add('cyl', c, a, 0, b, 0.055, 0.1, 0.055); P.add('cyl', '#5d3a1a', 0.05, 0.175, 0.03, 0.02, 0.05, 0.02).add('cyl', '#5d3a1a', -0.05, 0.175, -0.02, 0.02, 0.05, 0.02);
      api.person(x + 0.24, z, -Math.PI / 2, true); if (r() < 0.7) api.person(x - 0.24, z + 0.02, Math.PI / 2, true);
    },
    // Xe bánh mì
    cart(x, z) { place(x, z); P.add('box', '#ffb300', 0, 0.14, 0, 0.62, 0.3, 0.32).add('box', '#e3f2fd', 0, 0.44, 0, 0.58, 0.18, 0.28).add('box', '#d32f2f', 0, 0.68, 0.02, 0.74, 0.035, 0.44); for (const s of [-1, 1]) P.add('cyl', '#263238', s * 0.2, 0.1, 0.17, 0.1, 0.03, 0.1, Math.PI / 2).add('box', '#90a4ae', s * 0.28, 0.44, 0.12, 0.02, 0.25, 0.02); for (let j = 0; j < 4; j++) P.add('ball', '#d98e3a', -0.18 + j * 0.12, 0.49, 0.03, 0.05, 0.035, 0.1); S.add(P.base, 3, 0, 0.29, 0.166, 0.56, 0.2); api.person(x, z - 0.32, 0, false); },
    bikes(x, z, n) { for (let j = 0; j < n; j++) { place(x + j * 0.2, z, 0.25); moto(P, pick(AWN), null); } },
    // Trụ đèn đường
    lamp(x, z) { place(x, z); P.add('cyl', '#37474f', 0, 0, 0, 0.025, 1.25, 0.025).add('box', '#37474f', 0, 1.22, 0.15, 0.03, 0.03, 0.34); L.add('ball', mood.lit ? '#ffe9a8' : '#fffbe6', 0, 1.18, 0.3, 0.07, 0.045, 0.07); },
  };
  return api;
}

// ---------- Xe (đầu hướng +z) ----------
function moto(P, c, rider) {
  for (const s of [-1, 1]) P.add('cyl', '#1c1c1c', 0.015, 0.075, s * 0.14, 0.075, 0.03, 0.075, 0, 0, Math.PI / 2);
  P.add('box', c, 0, 0.09, 0.02, 0.07, 0.07, 0.24).add('box', '#212121', 0, 0.16, -0.06, 0.075, 0.03, 0.2).add('box', c, 0, 0.1, 0.13, 0.08, 0.16, 0.04, -0.25).add('box', '#455a64', 0, 0.26, 0.12, 0.2, 0.018, 0.018);
  if (rider) P.add('box', '#37474f', 0, 0.17, 0, 0.13, 0.05, 0.14).add('cyl', rider, 0, 0.19, -0.04, 0.07, 0.19, 0.055, 0.12).add('ball', '#f2c29b', 0, 0.43, -0.01, 0.055).add('ball', c, 0, 0.45, -0.015, 0.068, 0.058, 0.068).add('box', rider, 0.085, 0.27, 0.04, 0.03, 0.03, 0.16).add('box', rider, -0.085, 0.27, 0.04, 0.03, 0.03, 0.16);
}
const wheels = (P, x, zs, r) => { for (const z of zs) for (const s of [-1, 1]) P.add('cyl', '#1c1c1c', s * x + 0.03, r, z, r, 0.06, r, 0, 0, Math.PI / 2); };
const RIDES = {
  moto: { shade: [0.22, 0.44], build(P, L, c, r) { const f = r(); moto(P, c, ['#ffffff', '#fdd835', '#90caf9', '#f48fb1'][Math.floor(f * 4)]); if (f < 0.3) P.add('box', '#2e7d32', 0, 0.2, -0.17, 0.2, 0.18, 0.16); L.add('ball', '#fff6cf', 0, 0.2, 0.17, 0.022); } },
  noel: { shade: [0.26, 0.5], build(P, L) { moto(P, '#1b8a4a', '#d32f2f'); P.add('ball', '#ffffff', 0, 0.39, 0.035, 0.05, 0.055, 0.035).add('cone', '#d32f2f', 0, 0.47, -0.02, 0.07, 0.17, 0.07, -0.35).add('ball', '#ffffff', 0, 0.63, -0.075, 0.028).add('ball', '#a9743c', 0, 0.33, -0.2, 0.15, 0.17, 0.13).add('box', '#fdd835', 0, 0.46, -0.2, 0.07, 0.05, 0.07); L.add('ball', '#fff6cf', 0, 0.2, 0.17, 0.022); } },
  taxi: { shade: [0.5, 0.95], build(P, L, c) { P.add('box', c, 0, 0.09, 0, 0.42, 0.15, 0.86).add('box', '#263a47', 0, 0.24, -0.04, 0.37, 0.13, 0.46).add('box', c, 0, 0.36, -0.04, 0.35, 0.025, 0.42); L.add('box', '#fff3c4', 0, 0.385, -0.04, 0.13, 0.045, 0.06); wheels(P, 0.2, [-0.26, 0.27], 0.08); for (const s of [-1, 1]) { L.add('box', '#fff6cf', s * 0.14, 0.15, 0.432, 0.07, 0.04, 0.01); L.add('box', '#ff4d4d', s * 0.15, 0.15, -0.432, 0.06, 0.035, 0.01); } } },
  bus: { shade: [0.62, 1.85], build(P, L) { P.add('box', '#2e9e5b', 0, 0.1, 0, 0.5, 0.26, 1.7).add('box', '#22343d', 0, 0.36, 0, 0.485, 0.2, 1.66).add('box', '#f4f7f2', 0, 0.56, 0, 0.5, 0.07, 1.7).add('box', '#ffd54f', 0, 0.3, 0, 0.51, 0.035, 1.71).add('box', '#cfd8dc', 0, 0.63, -0.3, 0.3, 0.05, 0.4); wheels(P, 0.23, [-0.55, 0.55], 0.1); L.add('box', '#ffb300', 0, 0.5, 0.852, 0.34, 0.06, 0.01); for (const s of [-1, 1]) { L.add('box', '#fff6cf', s * 0.17, 0.2, 0.856, 0.08, 0.05, 0.01); L.add('box', '#ff4d4d', s * 0.18, 0.2, -0.856, 0.06, 0.05, 0.01); } } },
  cyclo: { shade: [0.34, 0.75], build(P, L, c) { for (const s of [-1, 1]) P.add('cyl', '#1c1c1c', s * 0.15 + 0.01, 0.1, 0.16, 0.1, 0.02, 0.1, 0, 0, Math.PI / 2); P.add('cyl', '#1c1c1c', 0.01, 0.1, -0.27, 0.1, 0.02, 0.1, 0, 0, Math.PI / 2).add('box', c, 0, 0.13, 0.17, 0.26, 0.05, 0.24).add('box', c, 0, 0.17, 0.04, 0.26, 0.22, 0.04).add('box', '#263238', 0, 0.42, 0.13, 0.3, 0.02, 0.26, -0.15).add('box', '#90a4ae', 0, 0.16, -0.12, 0.02, 0.02, 0.32).add('cyl', '#eeeeee', 0, 0.26, -0.22, 0.065, 0.2, 0.055).add('ball', '#f2c29b', 0, 0.52, -0.21, 0.058).add('cone', '#ecd9a0', 0, 0.54, -0.21, 0.13, 0.08, 0.13).add('cyl', '#f06292', 0, 0.18, 0.14, 0.065, 0.17, 0.055).add('ball', '#f2c29b', 0, 0.38, 0.15, 0.05); } },
};

const rrect = (T, h, r) => { const s = new T(); s.moveTo(-h + r, -h); s.lineTo(h - r, -h); s.absarc(h - r, -h + r, r, -Math.PI / 2, 0); s.lineTo(h, h - r); s.absarc(h - r, h - r, r, 0, Math.PI / 2); s.lineTo(-h + r, h); s.absarc(-h + r, h - r, r, Math.PI / 2, Math.PI); s.lineTo(-h, -h + r); s.absarc(-h + r, -h + r, r, Math.PI, Math.PI * 1.5); return s; };
const ringGeo = (h1, r1, h0, r0) => { const s = rrect(THREE.Shape, h1, r1); if (h0) s.holes.push(rrect(THREE.Path, h0, r0)); return new THREE.ShapeGeometry(s, 8).rotateX(-Math.PI / 2).toNonIndexed(); };
// Vị trí trên làn đường hình vuông bo góc: s = quãng đường, dir 1 = ngược chiều kim đồng hồ nhìn từ trên xuống
function lane(h, r, dir) {
  const a = 2 * (h - r), b = Math.PI * r / 2, len = 4 * (a + b);
  return { len, at(s, o) {
    s = ((dir * s) % len + len) % len; const k = Math.floor(s / (a + b)); let t = s - k * (a + b), x, z, ang;   // cạnh 0: phía trước, chạy sang phải
    if (t < a) { x = -h + r + t; z = h; ang = Math.PI / 2; } else { const f = (t - a) / r; x = h - r + Math.sin(f) * r; z = h - r + Math.cos(f) * r; ang = Math.PI / 2 + f; }
    const c = Math.cos(k * Math.PI / 2), n = Math.sin(k * Math.PI / 2);
    o.position.x = x * c + z * n; o.position.z = -x * n + z * c; o.rotation.y = ang + k * Math.PI / 2 + (dir < 0 ? Math.PI : 0);
  } };
}

// Phía nào chắn giữa máy quay và bàn cờ thì thụt xuống (s: { side, nx, nz, up })
function sinkSides(sides, camera, dt) {
  if (camera) for (const s of sides) {
    const c = camera.position.x * s.nx + camera.position.z * s.nz, y = camera.position.y - G;
    const block = c > 9.5 && (y * 6.4 / (c - 6) < 2.9 || (c > 14 && y * 10 / (c - 6) < 9)), to = block ? 0 : 1;
    if (s.up !== to) { s.up = to > s.up ? Math.min(1, s.up + dt * 3) : Math.max(0, s.up - dt * 3); s.side.scale.y = Math.max(0.001, s.up); s.side.visible = s.up > 0.01; }
  }
}
export { G, PLAZA, R0, R1, WALK, FRONT, UNIT, rng, Paint, Signs, signTexture, rrect, ringGeo, lane, sinkSides };

export function makeCity({ lite = false } = {}) {
  const k = 4, mood = MOOD, g = new THREE.Group(), r = rng(71 + k); g.position.y = G;
  const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, color: mood.tint }), light = new THREE.MeshBasicMaterial({ vertexColors: true }), sign = new THREE.MeshBasicMaterial({ map: signTexture(), color: mood.lit ? '#ffffff' : '#ececec' });
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Mặt đất: gạch quảng trường, lòng đường, vỉa hè, vạch kẻ
  const D = new Paint(), road = new Paint();
  D.add(ringGeo(PLAZA, 1.6), mood.pave[0], 0, 0.012, 0, 1);
  for (let i = -8; i < 8; i++) for (let j = -8; j < 8; j++) { const x = i + 0.5, z = j + 0.5; if ((i + j) % 2 === 0 && Math.max(Math.abs(x), Math.abs(z)) > 5.8 && !(Math.abs(x) > 7 && Math.abs(z) > 7)) D.add('quad', mood.pave[1], x, 0.02, z, 0.96, 0.96, 1, -Math.PI / 2); }
  D.add(ringGeo(R0, 1.7, PLAZA - 0.02, 1.6), '#e8e2d4', 0, 0.03, 0, 1).add(ringGeo(WALK + 0.35, 3.2, R1, 3), mood.walk, 0, 0.03, 0, 1).add(ringGeo(R1 + 0.09, 3.05, R1, 3), '#e8e2d4', 0, 0.036, 0, 1);
  road.add(ringGeo(R1 + 0.02, 3, R0 - 0.02, 1.7), mood.road, 0, 0.016, 0, 1);
  const mid = lane((R0 + R1) / 2, 2.35, 1), o = new THREE.Object3D();
  for (let s = 0; s < mid.len; s += 0.8) { mid.at(s, o); road.add('quad', '#f2e6b8', o.position.x, 0.024, o.position.z, 0.05, 0.4, 1, -Math.PI / 2, 0, o.rotation.y); }
  for (const [x, z, v] of [[-4.6, (R0 + R1) / 2, 1], [4.6, -(R0 + R1) / 2, 1], [(R0 + R1) / 2, 4.6, 0], [-(R0 + R1) / 2, -4.6, 0]]) for (let j = -3; j <= 3; j++) road.add('quad', '#f5f5f0', x + (v ? j * 0.17 : 0), 0.028, z + (v ? 0 : j * 0.17), v ? 0.09 : 1.24, v ? 1.24 : 0.09, 1, -Math.PI / 2);
  const floor = D.mesh(solid); floor.receiveShadow = true; g.add(floor);
  const asphalt = road.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: mood.wet, metalness: mood.wet < 0.5 ? 0.35 : 0 })); asphalt.receiveShadow = true; g.add(asphalt);

  // 4 phía phố. Phía trước chỉ có hàng quán thấp để không che bàn
  const sides = [], wires = new THREE.LineBasicMaterial({ color: '#20262a' });
  for (const [name, ry] of [['sau', 0], ['trai', Math.PI / 2], ['phai', -Math.PI / 2], ['truoc', Math.PI]]) {
    const P = new Paint(), L = new Paint(), S = new Signs(), t = city({ P, L, S }, k, mood, r), side = new THREE.Group(); side.rotation.y = ry; side.position.set(-Math.sin(ry) * FRONT, 0, -Math.cos(ry) * FRONT);
    let sg = Math.floor(r() * 12); const row = (a, b) => { while (a < b - 0.7) { let w = 0.95 + r() * 0.4; if (b - a - w < 0.7) w = b - a; t.tube(a + w / 2, w - 0.03, 2 + Math.floor(r() * 3), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 14, 15][sg++ % 14]); a += w; } };
    const WZ = 0.42;   // giữa vỉa hè
    if (name === 'sau') {
      row(-13.5, -8); t.market(-5.3); row(-2.6, 2.6); t.opera(5); row(7, 13.5);
      t.tower(9.5, -5.5, 1.9, 9.5, 'sen'); t.tower(-10, -6, 1.7, 11, 'bac'); [[-6, -4, 1.5, 4.6], [-2.6, -5.5, 1.7, 6.4], [1.2, -4.2, 1.5, 5], [5.2, -6.5, 1.8, 7], [13.5, -4.5, 1.6, 5.4], [-14, -4, 1.7, 5.2]].forEach(a => t.tower(...a));
    } else if (name !== 'truoc') { row(-9.6, 9.6); [[-7, -4, 1.5, 4.4], [-2.4, -4.6, 1.7, 5.8], [3, -4.1, 1.5, 4.8], [7.6, -5, 1.6, 6.6]].forEach(a => t.tower(...a)); }
    else for (let x = -9; x <= 9; x += 2.25) { t.tree(x, -0.5 - r() * 0.6, 1.1 + r() * 0.3); if (Math.abs(x) > 1) t.cafe(x + 1, -0.25); }
    for (let x = -8.4; x <= 8.4; x += 2.4) {
      const f = r();
      if (name !== 'truoc') { if (f < 0.38) t.cafe(x + 0.9, WZ - 0.05); else if (f < 0.52) t.cart(x + 0.9, WZ - 0.08); else if (f < 0.75) t.bikes(x + 0.7, WZ, 4); else t.person(x + 1, WZ, r() * 6, false); }
      if (Math.round((x + 8.4) / 2.4) % 2) t.tree(x, WZ + 0.12, 0.85); else t.lamp(x, WZ + 0.2);
    }
    // Trụ điện, dây chằng chịt, đèn treo theo mùa
    const px = [-9, -4.5, 0, 4.5, 9], line = [], H = name === 'truoc' ? 1.5 : 2;
    px.forEach(x => { t.place(x + 0.35, WZ - 0.22); P.add('cyl', '#8d8478', 0, 0, 0, 0.04, H + 0.1, 0.04).add('box', '#6d6459', 0, H - 0.08, 0, 0.44, 0.04, 0.04); if (name !== 'truoc') P.add('cyl', '#78909c', 0.1, H - 0.42, 0, 0.06, 0.2, 0.06); });
    t.place(0, 0);
    for (let j = 0; j + 1 < px.length; j++) for (let w = 0; w < 5; w++) {
      const sag = 0.12 + w * 0.05, y = H - 0.02 - w * 0.05, z = WZ - 0.3 + w * 0.04, at = f => [px[j] + 0.35 + 4.5 * f, y - sag * 4 * f * (1 - f), z];
      for (let s = 0; s < 8; s++) line.push(...at(s / 8), ...at((s + 1) / 8));
      if (w === 4 && mood.string) { const n = mood.snow ? 14 : 8; for (let s = 1; s < n; s++) { const p = at(s / n), c = mood.string[s % mood.string.length]; if (mood.snow) L.add('rock', c, p[0], p[1] - 0.04, z, 0.045); else { L.add('ball', c, p[0], p[1] - 0.14, z, 0.1, 0.085, 0.1); P.add('cyl', '#d9a441', p[0], p[1] - 0.29, z, 0.03, 0.07, 0.03); } } }
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(line, 3));
    side.add(...[P.mesh(solid), L.mesh(light), S.mesh(sign), new THREE.LineSegments(lg, wires)].filter(Boolean)); g.add(side);
    sides.push({ side, nx: -Math.sin(ry), nz: -Math.cos(ry), up: 1 });
  }

  // Xe: chạy bên phải, mỗi làn một tốc độ nên không đâm nhau
  const lanes = [{ ...lane((R0 + R1) / 2 + 0.36, 2.7, 1), v: 0.95, cars: ['bus', 'noel', 'moto', 'taxi', 'moto', 'cyclo', 'moto', 'taxi'] }, { ...lane((R0 + R1) / 2 - 0.36, 2, -1), v: 1.25, cars: ['taxi', 'moto', 'moto', 'moto', 'bus', 'moto', 'taxi', 'moto'] }], rides = [];
  const beam = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.07, 0.035, 0, -0.2, 0.035, 0.75, 0.07, 0.035, 0, 0.07, 0.035, 0, -0.2, 0.035, 0.75, 0.2, 0.035, 0.75], 3));
  tri.setAttribute('color', new THREE.Float32BufferAttribute([1, 0.75, 0.3, 0, 0, 0, 1, 0.75, 0.3, 1, 0.75, 0.3, 0, 0, 0, 0, 0, 0], 3));   // sáng ở đầu xe, tắt dần về trước
  for (const ln of lanes) { const cars = ln.cars.filter((_, j) => !lite || j % 2 === 0 || j === 1); cars.forEach((kind, j) => {
    const P = new Paint(), L = new Paint(), type = RIDES[kind], c = kind === 'taxi' ? ['#ffffff', '#ffca28'][j % 2] : AWN[Math.floor(r() * AWN.length)], car = new THREE.Group();
    type.build(P, L, c, r); P.add('quad', '#1d2226', 0, 0.034, 0, type.shade[0], type.shade[1], 1, -Math.PI / 2);
    car.add(...[P.mesh(solid), L.mesh(light)].filter(Boolean));
    if (mood.lit) { const b = new THREE.Mesh(tri, beam); b.position.z = type.shade[1] / 2; car.add(b); }
    g.add(car); rides.push({ car, ln, s: (j + (r() - 0.5) * 0.3) * ln.len / cars.length }); ln.at(rides.at(-1).s, car);
  }); }

  return { group: g, frame(dt, camera) {
    if (!calm) for (const c of rides) { c.s += dt * c.ln.v; c.ln.at(c.s, c.car); }
    sinkSides(sides, camera, dt);
  } };
}
