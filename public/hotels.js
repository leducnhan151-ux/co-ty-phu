// Khách sạn 3D theo nhóm màu (mỗi nhóm một phong cách) + tầng nâng thêm (cấp 6-9) + bến xe nâng cấp.
// Mặt tiền hướng +z, đáy ở y = 0. Chiều ngang ~0.8, sâu ~0.4 (đặt ở mép trong của ô).
import * as THREE from 'three';

const FLOOR = 0.2;                      // chiều cao 1 tầng
const texCache = new Map(), matCache = new Map();

function canvasTex(key, w, h, draw, repeatY = 1) {
  const k = key + '|' + repeatY;
  if (texCache.has(k)) return texCache.get(k);
  let base = texCache.get(key);
  if (!base) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    base = new THREE.CanvasTexture(c); base.colorSpace = THREE.SRGBColorSpace; base.anisotropy = 4;
    base.userData.keep = true; texCache.set(key, base);
  }
  if (repeatY === 1) return base;
  const t = base.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, repeatY); t.needsUpdate = true;
  t.userData.keep = true; texCache.set(k, t); return t;
}
// Vật liệu dùng chung (cache theo khoá) để nhiều toà nhà không tạo vật liệu mới
function M(color, o = {}) {
  const k = color + JSON.stringify(o, (key, v) => (v && v.isTexture ? v.uuid : v));
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o }));
  return matCache.get(k);
}
function add(g, geo, m, x = 0, y = 0, z = 0, ry = 0) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = true; o.receiveShadow = true; g.add(o); return o;
}
const box = (g, w, h, d, m, x = 0, y = 0, z = 0) => add(g, new THREE.BoxGeometry(w, h, d), m, x, y + h / 2, z);
const cyl = (g, r0, r1, h, m, x = 0, y = 0, z = 0, seg = 14) => add(g, new THREE.CylinderGeometry(r0, r1, h, seg), m, x, y + h / 2, z);
const sph = (g, r, m, x, y, z) => add(g, new THREE.SphereGeometry(r, 12, 9), m, x, y, z);

// Mặt tiền: lưới cửa sổ cho 1 tầng (lặp theo số tầng)
function facade(key, bg, win, frame, opts = {}) {
  return canvasTex('fac-' + key, 128, 64, (x, w, h) => {
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    const n = opts.n || 4, gap = w / n;
    for (let k = 0; k < n; k++) {
      const wx = k * gap + gap * 0.18, ww = gap * 0.64, wy = h * 0.22, wh = h * 0.56;
      x.fillStyle = frame; x.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
      x.fillStyle = Math.random() < 0.35 ? (opts.lit || '#ffe9a6') : win;
      if (opts.arch) { x.beginPath(); x.moveTo(wx, wy + wh); x.lineTo(wx, wy + ww / 2); x.arc(wx + ww / 2, wy + ww / 2, ww / 2, Math.PI, 0); x.lineTo(wx + ww, wy + wh); x.fill(); }
      else x.fillRect(wx, wy, ww, wh);
      if (opts.shutter) { x.fillStyle = opts.shutter; x.fillRect(wx - 9, wy, 7, wh); x.fillRect(wx + ww + 2, wy, 7, wh); }
      if (opts.balcony) { x.fillStyle = opts.balcony; x.fillRect(wx - 4, wy + wh - 4, ww + 8, 8); }
    }
    if (opts.band) { x.fillStyle = opts.band; x.fillRect(0, h - 5, w, 5); }
  });
}
// Bảng hiệu chữ
function signTex(text, bg, fg, w = 256, h = 64) {
  return canvasTex('sign-' + text + bg + fg, w, h, (x) => {
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    x.font = `900 ${h * 0.6}px system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = fg; x.fillText(text, w / 2, h / 2 + 2);
  });
}
function sign(g, text, bg, fg, w, h, x, y, z, glow) {
  const t = signTex(text, bg, fg);
  const m = M('#ffffff', glow ? { map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.6, roughness: 0.4 } : { map: t, roughness: 0.4 });
  return add(g, new THREE.BoxGeometry(w, h, 0.02), [M(bg), M(bg), M(bg), M(bg), m, M(bg)], x, y, z);
}
// Thân nhiều tầng có mặt tiền dán texture (2 mặt trước/sau), hông sơn trơn
function tower(g, w, d, floors, side, front, x = 0, y = 0, z = 0) {
  const h = floors * FLOOR;
  const f = M('#ffffff', { map: cloneRepeat(front, floors), roughness: 0.5 });
  return add(g, new THREE.BoxGeometry(w, h, d), [side, side, side, side, f, f], x, y + h / 2, z);
}
const repCache = new Map();
function cloneRepeat(t, n) {
  const k = t.uuid + n;
  if (!repCache.has(k)) { const c = t.clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(1, n); c.needsUpdate = true; c.userData.keep = true; repCache.set(k, c); }
  return repCache.get(k);
}
function stars(g, n, y, z) {
  const m = M('#ffd54a', { emissive: '#b8860b', emissiveIntensity: 0.6, metalness: 0.5, roughness: 0.3 });
  for (let k = 0; k < n; k++) add(g, new THREE.OctahedronGeometry(0.03, 0), m, (k - (n - 1) / 2) * 0.07, y, z);
}
function palm(g, x, z, s = 1) {
  const t = new THREE.Group(); t.position.set(x, 0, z); t.scale.setScalar(s); g.add(t);
  for (let k = 0; k < 5; k++) cyl(t, 0.022, 0.026, 0.1, M('#8d6e63'), Math.sin(k) * 0.01, k * 0.09);
  for (let k = 0; k < 6; k++) { const l = add(t, new THREE.ConeGeometry(0.035, 0.26, 4), M('#2e7d32'), 0, 0.48, 0, k); l.rotation.z = 1.25; l.position.x = Math.cos(k * 1.05) * 0.1; l.position.z = Math.sin(k * 1.05) * 0.1; l.rotation.y = -k * 1.05; }
}
function bush(g, x, z, r = 0.06, c = '#43a047') { return sph(g, r, M(c, { roughness: 0.9 }), x, r * 0.8, z); }
function lantern(g, x, y, z) { cyl(g, 0.025, 0.025, 0.05, M('#e53935', { emissive: '#ff5252', emissiveIntensity: 0.6 }), x, y, z, 8); }

// ---------- 8 phong cách khách sạn ----------
// extra = số tầng nâng thêm (0..4) -> thân cao thêm extra tầng, thêm sao trên bảng hiệu
const STYLES = {
  // Nâu: resort gỗ mái lá
  brown(g, fl) {
    const wood = M('#8d5a2b', { roughness: 0.85 });
    tower(g, 0.66, 0.32, fl, wood, facade('brown', '#a86b38', '#4e342e', '#5d3a1a', { balcony: '#5d3a1a' }));
    const top = fl * FLOOR;
    add(g, new THREE.ConeGeometry(0.52, 0.3, 4), M('#c9a15a', { roughness: 1 }), 0, top + 0.15, 0, Math.PI / 4).scale.set(1, 1, 0.55);
    lantern(g, -0.3, 0.05, 0.2); lantern(g, 0.3, 0.05, 0.2);
    bush(g, -0.36, 0.16); bush(g, 0.36, 0.16, 0.05, '#689f38');
    return top + 0.3;
  },
  // Xanh nhạt: khách sạn biển, ban công cong, cây dừa
  lightblue(g, fl) {
    const white = M('#f5f9fc');
    tower(g, 0.6, 0.3, fl, white, facade('lb', '#f5f9fc', '#4fc3f7', '#e1f5fe', { balcony: '#ffffff', band: '#4fc3f7' }));
    for (let k = 1; k < fl; k++) add(g, new THREE.CylinderGeometry(0.2, 0.2, 0.025, 20, 1, false, -Math.PI / 2, Math.PI), white, 0, k * FLOOR, 0.15);
    const top = fl * FLOOR;
    box(g, 0.64, 0.04, 0.34, M('#4fc3f7'), 0, top);
    palm(g, -0.38, 0.12, 0.9); palm(g, 0.38, 0.1, 0.75);
    return top + 0.05;
  },
  // Hồng: boutique cửa vòm, bồn hoa, bảng tim
  pink(g, fl) {
    const pink = M('#f8bbd0');
    tower(g, 0.62, 0.32, fl, pink, facade('pink', '#f8bbd0', '#ad1457', '#ffffff', { arch: true, balcony: '#ec407a' }));
    const top = fl * FLOOR;
    add(g, new THREE.CylinderGeometry(0.34, 0.34, 0.12, 24, 1, false, 0, Math.PI), M('#ec407a'), 0, top, 0, -Math.PI / 2).scale.set(1, 1, 0.5);
    for (let k = 0; k < 4; k++) bush(g, -0.27 + k * 0.18, 0.18, 0.035, ['#ff80ab', '#ffffff', '#f06292', '#fce4ec'][k]);
    sign(g, '♥ HOTEL', '#ad1457', '#ffffff', 0.34, 0.08, 0, top + 0.12, 0.08, true);
    return top + 0.2;
  },
  // Cam: resort bậc thang có cây
  orange(g, fl) {
    const terra = M('#e07a3f', { roughness: 0.8 });
    const fac = facade('orange', '#f0a35e', '#6d4c41', '#bf5f2a');
    for (let k = 0; k < fl; k++) {
      const w = 0.7 - k * 0.07 * (5 / fl);
      tower(g, w, 0.32 - k * 0.02, 1, terra, fac, 0, k * FLOOR, -k * 0.01);
      bush(g, w / 2 - 0.03, 0.12 - k * 0.01 + 0.02, 0.03).position.y = (k + 1) * FLOOR + 0.02;
    }
    const top = fl * FLOOR;
    add(g, new THREE.ConeGeometry(0.06, 0.12, 4), M('#bf360c'), 0, top + 0.06, 0);
    return top + 0.12;
  },
  // Đỏ: khách sạn Á Đông mái cong chồng tầng, viền vàng
  red(g, fl) {
    const red = M('#c62828'), gold = M('#f2b705', { metalness: 0.6, roughness: 0.3 });
    tower(g, 0.56, 0.3, fl, red, facade('red', '#c62828', '#ffd180', '#f2b705'));
    for (let k = 1; k <= fl; k++) {
      const r = add(g, new THREE.ConeGeometry(0.46, 0.08, 4, 1, true), M('#3e2723', { side: THREE.DoubleSide }), 0, k * FLOOR + 0.02, 0, Math.PI / 4);
      r.scale.set(1, 1, 0.6);
    }
    const top = fl * FLOOR;
    add(g, new THREE.ConeGeometry(0.34, 0.2, 4), M('#3e2723'), 0, top + 0.12, 0, Math.PI / 4).scale.set(1, 1, 0.6);
    cyl(g, 0.02, 0.02, 0.12, gold, 0, top + 0.2);
    lantern(g, -0.25, FLOOR - 0.06, 0.18); lantern(g, 0.25, FLOOR - 0.06, 0.18);
    return top + 0.32;
  },
  // Vàng: khách sạn Pháp cổ, cột trắng, cửa chớp xanh, mái vòm
  yellow(g, fl) {
    const yel = M('#f6d365'), white = M('#ffffff');
    tower(g, 0.7, 0.32, fl, yel, facade('yellow', '#f6d365', '#5d8fb8', '#ffffff', { shutter: '#2e7d32' }));
    for (const x of [-0.27, -0.09, 0.09, 0.27]) cyl(g, 0.022, 0.022, FLOOR * 1.4, white, x, 0, 0.19, 10);
    box(g, 0.66, 0.04, 0.1, white, 0, FLOOR * 1.4, 0.18);
    const top = fl * FLOOR;
    box(g, 0.74, 0.04, 0.36, white, 0, top);
    add(g, new THREE.SphereGeometry(0.13, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), M('#4f7d5a', { metalness: 0.4, roughness: 0.4 }), 0, top + 0.04, 0);
    cyl(g, 0.008, 0.008, 0.1, white, 0, top + 0.17);
    return top + 0.27;
  },
  // Xanh lá: eco tower, vườn treo
  green(g, fl) {
    const glass = M('#a5d6a7', { roughness: 0.2, metalness: 0.2 });
    tower(g, 0.52, 0.3, fl, glass, facade('green', '#81c784', '#e8f5e9', '#2e7d32', { n: 3 }));
    for (let k = 1; k <= fl; k++) for (const x of [-0.24, 0.24]) bush(g, x, 0.13, 0.045, k % 2 ? '#2e7d32' : '#66bb6a').position.y = k * FLOOR - 0.03;
    const top = fl * FLOOR;
    for (const [x, z] of [[-0.15, 0], [0.12, 0.05], [0, -0.08]]) { cyl(g, 0.012, 0.012, 0.08, M('#6d4c41'), x, top, z, 6); sph(g, 0.06, M('#388e3c', { roughness: 0.9 }), x, top + 0.12, z); }
    return top + 0.18;
  },
  // Xanh đậm: cao ốc kính 5 sao, viền neon, chóp + sân đỗ trực thăng
  darkblue(g, fl) {
    const glass = M('#1a237e', { roughness: 0.15, metalness: 0.6 });
    tower(g, 0.5, 0.3, fl + 1, glass, facade('db', '#1a237e', '#3949ab', '#0d1452', { lit: '#82b1ff', n: 5 }));
    const neon = M('#00e5ff', { emissive: '#00e5ff', emissiveIntensity: 1 });
    const top = (fl + 1) * FLOOR;
    for (const x of [-0.25, 0.25]) box(g, 0.015, top, 0.015, neon, x, 0, 0.15);
    cyl(g, 0.17, 0.17, 0.02, M('#37474f'), 0, top, 0, 20);
    add(g, new THREE.TorusGeometry(0.1, 0.008, 6, 20), M('#ffeb3b', { emissive: '#ffeb3b', emissiveIntensity: 0.6 }), 0, top + 0.025, 0).rotation.x = Math.PI / 2;
    cyl(g, 0.004, 0.012, 0.25, M('#cfd8dc', { metalness: 0.8 }), 0.13, top, -0.08, 6);
    return top + 0.03;
  },
};

// Khách sạn: level 5 = Khách sạn, 6..9 = thêm 1..4 tầng
export function makeHotel(group, level) {
  const g = new THREE.Group();
  const extra = Math.max(0, level - 5);
  const fl = 5 + extra;
  const style = STYLES[group] || STYLES.red;
  const top = style(g, fl);
  // bảng hiệu sao (thêm sao theo số tầng nâng) + đèn sảnh
  stars(g, Math.min(5, 3 + Math.ceil(extra / 2)), top + 0.06, 0.05);
  box(g, 0.2, 0.12, 0.06, M('#fff8e1', { emissive: '#ffcc66', emissiveIntensity: 0.8 }), 0, 0, 0.16);
  g.userData.top = top;
  return g;
}

// ---------- Bến xe ----------
function makeBus(color, len = 0.3) {
  const b = new THREE.Group();
  const win = canvasTex('buswin' + color, 128, 32, (x, w, h) => { x.fillStyle = color; x.fillRect(0, 0, w, h); x.fillStyle = '#263238'; for (let k = 0; k < 6; k++) x.fillRect(6 + k * 20, 4, 15, 14); x.fillStyle = '#fff'; x.fillRect(0, 24, w, 3); });
  const body = M('#ffffff', { map: win, roughness: 0.4 });
  const plain = M(color, { roughness: 0.4 });
  add(b, new THREE.BoxGeometry(len, 0.11, 0.11), [plain, plain, plain, plain, body, body], 0, 0.085, 0);
  for (const x of [-len * 0.32, len * 0.32]) for (const z of [-0.055, 0.055]) add(b, new THREE.CylinderGeometry(0.025, 0.025, 0.02, 10), M('#212121'), x, 0.03, z).rotation.x = Math.PI / 2;
  return b;
}
export function makeBusStation(level) {
  const g = new THREE.Group();
  const roofM = M('#eceff1'), steel = M('#90a4ae', { metalness: 0.6, roughness: 0.3 });
  if (level === 1) {            // Bến xe liên tỉnh: mái che + ghế + 1 xe
    for (const x of [-0.3, 0.3]) cyl(g, 0.015, 0.015, 0.26, steel, x, 0, -0.05, 6);
    box(g, 0.75, 0.03, 0.26, M('#1e88e5'), 0, 0.26, -0.02);
    box(g, 0.4, 0.04, 0.06, M('#8d6e63'), 0, 0.08, -0.1);
    sign(g, 'BẾN XE', '#1e88e5', '#ffffff', 0.3, 0.07, 0, 0.33, 0.1);
    const bus = makeBus('#43a047'); bus.position.set(0, 0, 0.17); g.add(bus);
  } else if (level === 2) {     // Bến xe khách VIP: nhà chờ kính + thảm đỏ + 2 xe
    box(g, 0.7, 0.3, 0.22, M('#b3e5fc', { roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.75 }), 0, 0, -0.08);
    box(g, 0.78, 0.04, 0.3, M('#37474f'), 0, 0.3, -0.06);
    box(g, 0.12, 0.004, 0.2, M('#c62828'), 0, 0, 0.12);
    sign(g, 'VIP ★', '#212121', '#ffd54a', 0.3, 0.08, 0, 0.38, 0.06, true);
    for (const x of [-0.22, 0.22]) { const bus = makeBus(x < 0 ? '#212121' : '#6a1b9a', 0.28); bus.position.set(x, 0, 0.2); g.add(bus); }
  } else {                      // Trung tâm vận tải: mái vòm lớn, tháp đồng hồ, 3 xe
    box(g, 0.8, 0.22, 0.26, M('#fafafa'), 0, 0, -0.06);
    const arch = add(g, new THREE.CylinderGeometry(0.16, 0.16, 0.8, 20, 1, false, -Math.PI / 2, Math.PI), M('#4fc3f7', { roughness: 0.15, metalness: 0.4 }), 0, 0.22, -0.06);
    arch.rotation.z = Math.PI / 2;
    cyl(g, 0.05, 0.05, 0.6, roofM, 0.36, 0, -0.1, 10);
    add(g, new THREE.CylinderGeometry(0.035, 0.035, 0.01, 16), M('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.5 }), 0.36, 0.52, -0.045).rotation.x = Math.PI / 2;
    add(g, new THREE.ConeGeometry(0.06, 0.1, 10), M('#1565c0'), 0.36, 0.65, -0.1);
    sign(g, 'TRUNG TÂM VẬN TẢI', '#1565c0', '#ffffff', 0.5, 0.07, -0.08, 0.4, 0.06, true);
    ['#e53935', '#fbc02d', '#43a047'].forEach((c, k) => { const bus = makeBus(c, 0.24); bus.position.set(-0.27 + k * 0.27, 0, 0.21); g.add(bus); });
  }
  return g;
}
