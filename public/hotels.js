// Khách sạn 3D theo nhóm màu (mỗi nhóm một phong cách) + tầng nâng thêm (cấp 6-9) + bến xe nâng cấp.
// Mặt tiền hướng +z, đáy ở y = 0. Chiều ngang ~0.8, sâu ~0.4 (đặt ở mép trong của ô).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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

// Mặt tiền: lưới cửa sổ cho 1 tầng (lặp theo số tầng). Kèm texture phát sáng (chỉ các ô cửa đang bật đèn)
const glowOf = new Map();
function facade(key, bg, win, frame, opts = {}) {
  const k = 'fac-' + key;
  if (texCache.has(k)) return texCache.get(k);
  const w = 128, h = 64, mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const c = mk(), e = mk(), x = c.getContext('2d'), ex = e.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, w, h); ex.fillStyle = '#000'; ex.fillRect(0, 0, w, h);
  const n = opts.n || 4, gap = w / n;
  for (let i = 0; i < n; i++) {
    const wx = i * gap + gap * 0.18, ww = gap * 0.64, wy = h * 0.22, wh = h * 0.56;
    x.fillStyle = frame; x.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
    const lit = Math.random() < (opts.litRate || 0.35);
    for (const [ctx, col] of [[x, lit ? (opts.lit || '#ffe9a6') : win], [ex, lit ? (opts.lit || '#ffe9a6') : '#000']]) {
      ctx.fillStyle = col;
      if (opts.arch) { ctx.beginPath(); ctx.moveTo(wx, wy + wh); ctx.lineTo(wx, wy + ww / 2); ctx.arc(wx + ww / 2, wy + ww / 2, ww / 2, Math.PI, 0); ctx.lineTo(wx + ww, wy + wh); ctx.fill(); }
      else ctx.fillRect(wx, wy, ww, wh);
    }
    if (opts.shutter) { x.fillStyle = opts.shutter; x.fillRect(wx - 9, wy, 7, wh); x.fillRect(wx + ww + 2, wy, 7, wh); }
    if (opts.balcony) { x.fillStyle = opts.balcony; x.fillRect(wx - 4, wy + wh - 4, ww + 8, 8); }
  }
  if (opts.band) { x.fillStyle = opts.band; x.fillRect(0, h - 5, w, 5); }
  const t = (cv) => { const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; tx.userData.keep = true; return tx; };
  const base = t(c); texCache.set(k, base); glowOf.set(base.uuid, t(e));
  return base;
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
// Thân nhiều tầng có mặt tiền dán texture (2 mặt trước/sau), hông sơn trơn. glow > 0: cửa sổ bật đèn phát sáng
function tower(g, w, d, floors, side, front, x = 0, y = 0, z = 0, glow = 0) {
  const h = floors * FLOOR;
  const o = { map: cloneRepeat(front, floors), roughness: 0.5 };
  if (glow > 0) Object.assign(o, { emissive: '#ffffff', emissiveMap: cloneRepeat(glowOf.get(front.uuid), floors), emissiveIntensity: glow });
  const f = M('#ffffff', o);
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

// ---------- Vật liệu chung + hiệu ứng động (dùng chung nên 1 lần cập nhật/khung là đủ cho mọi toà) ----------
const GOLD = () => M('#ffcf40', { metalness: 0.35, roughness: 0.3, emissive: '#a87400', emissiveIntensity: 0.35 });
const STONE = () => M('#e8e1d2', { roughness: 0.8 });
const FX = {
  beacon: new THREE.MeshStandardMaterial({ color: '#ff1744', emissive: '#ff1744', emissiveIntensity: 1 }),
  led: new THREE.MeshStandardMaterial({ color: '#ffe082', emissive: '#ffd54f', emissiveIntensity: 1 }),
  neon: new THREE.MeshStandardMaterial({ color: '#00e5ff', emissive: '#00e5ff', emissiveIntensity: 1 }),
  water: new THREE.MeshStandardMaterial({ color: '#81d4fa', emissive: '#4fc3f7', emissiveIntensity: 0.3, roughness: 0.05, transparent: true, opacity: 0.85 }),
  beam: new THREE.MeshBasicMaterial({ color: '#fff7d1', transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }),
};
const spinners = new Set();     // đèn rọi xoay (tự bỏ khi toà nhà bị gỡ khỏi scene)
function inScene(o) { while (o.parent) o = o.parent; return !!o.isScene; }
export function animateHotels(time, dt) {
  FX.beacon.emissiveIntensity = (time % 1.4) < 0.18 ? 3 : 0.15;
  FX.led.emissiveIntensity = 0.7 + 0.5 * Math.sin(time * 3);
  FX.neon.emissiveIntensity = 0.8 + 0.4 * Math.sin(time * 2.2);
  FX.water.emissiveIntensity = 0.25 + 0.15 * Math.sin(time * 5);
  for (const s of spinners) { if (!inScene(s)) { spinners.delete(s); continue; } s.rotation.y += dt * 1.2; }
  TICKER.offset.x = (time * 0.12) % 1;
  for (const a of anims) { if (!inScene(a.o)) { anims.delete(a); continue; } a.fn(a.o, time + a.ph, dt); }
}
// Vật thể chuyển động riêng của từng toà (tự bỏ khi toà bị gỡ khỏi scene)
const anims = new Set();
function anim(o, fn, ph = Math.random() * 10) { o.userData.dyn = true; anims.add({ o, fn, ph }); return o; }
const TICKER = (() => {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 48;
  const x = c.getContext('2d'); x.fillStyle = '#050a1f'; x.fillRect(0, 0, 1024, 48);
  x.font = '900 32px system-ui, sans-serif'; x.textBaseline = 'middle'; x.fillStyle = '#7cf7ff';
  x.fillText('★ SKY TOWER ★ CỜ TỶ PHÚ SÀI GÒN ★ 5 SAO ★ VIEW TOÀN THÀNH PHỐ ★', 10, 26);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(0.45, 1); t.userData.keep = true; return t;
})();

// ---------- Chi tiết sang trọng dùng chung ----------
function plinth(g, w, d, tier) { box(g, w + 0.1, 0.03, d + 0.12, tier >= 5 ? M('#f5f0e6', { roughness: 0.35, metalness: 0.1 }) : STONE(), 0, 0, 0); }
function canopy(g, d, tier) {
  const z = d / 2 + 0.07;
  box(g, 0.26, 0.018, 0.14, tier >= 5 ? GOLD() : M('#37474f'), 0, 0.17, z);
  for (const x of [-0.11, 0.11]) cyl(g, 0.007, 0.007, 0.17, GOLD(), x, 0, z + 0.06, 6);
  if (tier >= 4) box(g, 0.1, 0.004, 0.2, M('#b71c1c'), 0, 0.03, d / 2 + 0.1);
}
function cornice(g, w, d, y) { box(g, w + 0.04, 0.03, d + 0.04, GOLD(), 0, y - 0.03, 0); }
function flags(g, w, d) {
  ['#da251d', '#1565c0', '#ffd54a'].forEach((c, k) => {
    const x = -w / 2 + 0.06 + k * 0.08, z = d / 2 + 0.2;
    cyl(g, 0.004, 0.004, 0.34, M('#eceff1', { metalness: 0.7 }), x, 0, z, 5);
    box(g, 0.06, 0.04, 0.003, M(c), x + 0.032, 0.28, z);
  });
}
function fountain(g, x, z) {
  cyl(g, 0.09, 0.09, 0.03, STONE(), x, 0, z, 18);
  cyl(g, 0.078, 0.078, 0.032, FX.water, x, 0.001, z, 18);
  cyl(g, 0.012, 0.03, 0.08, FX.water, x, 0.03, z, 8);
  sph(g, 0.022, FX.water, x, 0.115, z);
}
function beacon(g, y) { sph(g, 0.022, FX.beacon, 0, y, 0); }
// Dải đèn LED viền ngang mặt tiền mỗi tầng. spans(k) -> [[x, rộng], ...] của tầng k
function ledEdges(g, fl, d, spans) {
  for (let k = 1; k <= fl; k++) for (const [x, w] of spans(k - 1)) box(g, w + 0.01, 0.012, 0.012, FX.led, x, k * FLOOR - 0.014, d / 2 + 0.006);
}
function crown(g, y, r = 0.17) {
  const gold = GOLD();
  add(g, new THREE.TorusGeometry(r, 0.018, 8, 28), gold, 0, y + 0.02, 0).rotation.x = Math.PI / 2;
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r * 0.6;
    add(g, new THREE.ConeGeometry(0.03, 0.1, 4), gold, x, y + 0.08, z);
    sph(g, 0.014, k % 2 ? M('#e53935', { emissive: '#b71c1c', emissiveIntensity: 0.5, roughness: 0.2 }) : M('#29b6f6', { emissive: '#0277bd', emissiveIntensity: 0.5, roughness: 0.2 }), x, y + 0.14, z);
  }
  g.userData.crownTop = y + 0.16;
}
function spire(g, y, beamsOnly) {
  if (!beamsOnly) { cyl(g, 0.006, 0.03, 0.2, M('#eceff1', { metalness: 0.9, roughness: 0.15 }), 0, y, 0, 8); beacon(g, y + 0.21); }
  const s = new THREE.Group(); s.position.y = y + 0.02; g.add(s); s.userData.dyn = true; spinners.add(s);
  for (const a of [0, Math.PI]) {      // 2 chùm đèn rọi chéo lên trời
    const b = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.5, 12, 1, true), FX.beam);
    b.geometry.translate(0, -0.25, 0); b.rotation.set(0, a, 2.6); s.add(b);
  }
}

// ---------- 8 phong cách khách sạn, sang dần theo giá đất (tier 0 = Nâu rẻ nhất .. 7 = Xanh đậm đắt nhất) ----------
// Mỗi kiểu trả về { top: đỉnh mái, body: đỉnh thân, w, d }
const TIER = { brown: 0, lightblue: 1, pink: 2, orange: 3, red: 4, yellow: 5, green: 6, darkblue: 7 };
const BASE_FLOORS = [3, 3, 4, 4, 5, 5, 5, 6];
const BASE_STARS = [1, 2, 2, 3, 3, 4, 4, 5];
const NAMES = ['LODGE', 'BEACH', 'BOUTIQUE', 'RESORT', 'IMPERIAL', 'PALACE', 'ECO TOWER', 'SKY TOWER'];
const STYLES = {
  // Nâu: nhà nghỉ gỗ mái lá, đèn lồng
  brown(g, fl) {
    const wood = M('#8d5a2b', { roughness: 0.85 });
    tower(g, 0.62, 0.3, fl, wood, facade('brown', '#a86b38', '#4e342e', '#5d3a1a', { balcony: '#5d3a1a' }));
    const body = fl * FLOOR;
    add(g, new THREE.ConeGeometry(0.5, 0.28, 4), M('#c9a15a', { roughness: 1 }), 0, body + 0.14, 0, Math.PI / 4).scale.set(1, 1, 0.55);
    lantern(g, -0.28, 0.05, 0.19); lantern(g, 0.28, 0.05, 0.19);
    bush(g, -0.36, 0.16); bush(g, 0.36, 0.16, 0.05, '#689f38');
    return { top: body + 0.28, body, w: 0.62, d: 0.3 };
  },
  // Xanh nhạt: khách sạn biển, ban công cong, cây dừa
  lightblue(g, fl) {
    const white = M('#f5f9fc');
    tower(g, 0.6, 0.3, fl, white, facade('lb', '#f5f9fc', '#4fc3f7', '#e1f5fe', { balcony: '#ffffff', band: '#4fc3f7' }));
    for (let k = 1; k < fl; k++) add(g, new THREE.CylinderGeometry(0.2, 0.2, 0.025, 20, 1, false, -Math.PI / 2, Math.PI), white, 0, k * FLOOR, 0.15);
    const body = fl * FLOOR;
    box(g, 0.64, 0.04, 0.34, M('#4fc3f7'), 0, body);
    for (const x of [-0.18, 0, 0.18]) add(g, new THREE.ConeGeometry(0.07, 0.07, 8, 1, true), M('#ff7043', { side: THREE.DoubleSide }), x, body + 0.09, 0.05);   // dù hồ bơi mái
    palm(g, -0.38, 0.12, 0.9); palm(g, 0.38, 0.1, 0.75);
    return { top: body + 0.12, body, w: 0.6, d: 0.3 };
  },
  // Hồng: boutique cửa vòm, bồn hoa, bảng tim
  pink(g, fl) {
    const pink = M('#f8bbd0');
    tower(g, 0.62, 0.32, fl, pink, facade('pink', '#f8bbd0', '#ad1457', '#ffffff', { arch: true, balcony: '#ec407a' }));
    const body = fl * FLOOR;
    add(g, new THREE.CylinderGeometry(0.34, 0.34, 0.12, 24, 1, false, 0, Math.PI), M('#ec407a'), 0, body, 0, -Math.PI / 2).scale.set(1, 1, 0.5);
    for (let k = 0; k < 4; k++) bush(g, -0.27 + k * 0.18, 0.2, 0.035, ['#ff80ab', '#ffffff', '#f06292', '#fce4ec'][k]);
    sign(g, '♥ HOTEL', '#ad1457', '#ffffff', 0.34, 0.08, 0, body + 0.12, 0.08, true);
    return { top: body + 0.2, body, w: 0.62, d: 0.32 };
  },
  // Cam: resort bậc thang có vườn, hồ bơi trên mái
  orange(g, fl) {
    const terra = M('#e07a3f', { roughness: 0.8 });
    const fac = facade('orange', '#f0a35e', '#6d4c41', '#bf5f2a');
    let w = 0.74;
    for (let k = 0; k < fl; k++) {
      w = 0.74 - k * 0.32 / fl;
      tower(g, w, 0.32 - k * 0.02, 1, terra, fac, 0, k * FLOOR, -k * 0.01);
      for (const s of [-1, 1]) bush(g, s * (w / 2 - 0.03), 0.14 - k * 0.01, 0.028).position.y = (k + 1) * FLOOR + 0.02;
    }
    const body = fl * FLOOR;
    box(g, w * 0.7, 0.012, 0.16, FX.water, 0, body, 0);
    palm(g, -0.4, 0.14, 0.7);
    return { top: body + 0.02, body, w: 0.74, d: 0.32, spans: k => [[0, 0.74 - k * 0.32 / fl]] };
  },
  // Đỏ: hoàng cung Á Đông mái cong chồng tầng, viền vàng, đèn lồng
  red(g, fl) {
    const red = M('#c62828'), gold = GOLD();
    tower(g, 0.58, 0.3, fl, red, facade('red', '#c62828', '#ffd180', '#f2b705'), 0, 0, 0, 0.5);
    for (let k = 1; k <= fl; k++) {
      const r = add(g, new THREE.ConeGeometry(0.48, 0.08, 4, 1, true), M('#3e2723', { side: THREE.DoubleSide }), 0, k * FLOOR + 0.02, 0, Math.PI / 4);
      r.scale.set(1, 1, 0.6);
      box(g, 0.6, 0.012, 0.32, gold, 0, k * FLOOR - 0.006);
    }
    const body = fl * FLOOR;
    add(g, new THREE.ConeGeometry(0.34, 0.2, 4), M('#3e2723'), 0, body + 0.12, 0, Math.PI / 4).scale.set(1, 1, 0.6);
    cyl(g, 0.02, 0.02, 0.1, gold, 0, body + 0.2); sph(g, 0.035, gold, 0, body + 0.32, 0);
    for (let k = 1; k <= Math.min(fl, 3); k++) { lantern(g, -0.27, k * FLOOR - 0.06, 0.18); lantern(g, 0.27, k * FLOOR - 0.06, 0.18); }
    for (const x of [-0.36, 0.36]) { box(g, 0.08, 0.06, 0.08, STONE(), x, 0, 0.2); sph(g, 0.035, gold, x, 0.09, 0.2); }  // sư tử đá
    return { top: body + 0.35, body, w: 0.58, d: 0.3 };
  },
  // Vàng: cung điện Pháp cổ, 2 cánh thấp có vòm nhỏ, vòm chính mạ vàng, cột trắng, đài phun nước
  yellow(g, fl) {
    const yel = M('#f6d365'), white = M('#ffffff'), fac = facade('yellow', '#f6d365', '#5d8fb8', '#ffffff', { shutter: '#2e7d32', litRate: 0.5 });
    tower(g, 0.5, 0.32, fl, yel, fac, 0, 0, 0, 0.45);
    for (const x of [-0.33, 0.33]) {
      tower(g, 0.18, 0.28, Math.max(2, fl - 2), yel, fac, x, 0, 0, 0.45);
      const wt = Math.max(2, fl - 2) * FLOOR;
      box(g, 0.2, 0.025, 0.3, white, x, wt);
      add(g, new THREE.SphereGeometry(0.06, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), M('#4f7d5a', { metalness: 0.4, roughness: 0.4 }), x, wt + 0.025, 0);
    }
    for (const x of [-0.2, -0.07, 0.07, 0.2]) cyl(g, 0.02, 0.02, FLOOR * 2, white, x, 0, 0.19, 10);
    box(g, 0.48, 0.04, 0.1, white, 0, FLOOR * 2, 0.18);
    add(g, new THREE.ConeGeometry(0.2, 0.08, 3), white, 0, FLOOR * 2 + 0.08, 0.18).scale.set(1.3, 1, 0.3);
    const body = fl * FLOOR;
    box(g, 0.54, 0.04, 0.36, white, 0, body);
    cyl(g, 0.15, 0.15, 0.06, white, 0, body + 0.04, 0, 20);
    add(g, new THREE.SphereGeometry(0.15, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), GOLD(), 0, body + 0.1, 0);
    cyl(g, 0.008, 0.008, 0.1, GOLD(), 0, body + 0.24);
    return { top: body + 0.34, body, w: 0.7, d: 0.32, cw: 0.5, spans: k => k < Math.max(2, fl - 2) ? [[-0.33, 0.18], [0, 0.5], [0.33, 0.18]] : [[0, 0.5]] };
  },
  // Xanh lá: 2 tháp sinh thái nối cầu kính trên cao, vườn treo từng tầng
  green(g, fl) {
    const glass = M('#a5d6a7', { roughness: 0.15, metalness: 0.35 }), fac = facade('green', '#81c784', '#e8f5e9', '#2e7d32', { n: 3, lit: '#fff59d' });
    const hs = [fl, fl - 1];
    [-0.2, 0.2].forEach((x, i) => {
      tower(g, 0.3, 0.3, hs[i], glass, fac, x, 0, 0, 0.55);
      for (let k = 1; k <= hs[i]; k++) bush(g, x + (i ? 0.13 : -0.13), 0.14, 0.04, k % 2 ? '#2e7d32' : '#66bb6a').position.y = k * FLOOR - 0.03;
      const t = hs[i] * FLOOR;
      for (const dx of [-0.07, 0.07]) sph(g, 0.055, M('#388e3c', { roughness: 0.9 }), x + dx, t + 0.05, 0);
    });
    box(g, 0.14, 0.06, 0.14, M('#e0f7fa', { roughness: 0.05, metalness: 0.5, transparent: true, opacity: 0.7 }), 0, (fl - 2) * FLOOR, 0);   // cầu kính
    const body = fl * FLOOR;
    cyl(g, 0.005, 0.01, 0.16, M('#cfd8dc', { metalness: 0.8 }), -0.2, body + 0.08, 0, 6); sph(g, 0.022, FX.beacon, -0.2, body + 0.25, 0);
    return { top: body + 0.12, body, w: 0.7, d: 0.3, crownX: -0.2, noCornice: true, spans: k => k < fl - 1 ? [[-0.2, 0.3], [0.2, 0.3]] : [[-0.2, 0.3]] };
  },
  // Xanh đậm: siêu cao ốc biểu tượng — khối đế rộng, thân thu nhỏ dần, viền neon, vương miện kính, chóp + đèn đỉnh
  darkblue(g, fl) {
    const glass = M('#1a237e', { roughness: 0.1, metalness: 0.7 });
    const fac = facade('db', '#1a237e', '#3949ab', '#0d1452', { lit: '#82b1ff', n: 5, litRate: 0.55 });
    tower(g, 0.78, 0.34, 1, M('#cfd8dc', { metalness: 0.5, roughness: 0.3 }), facade('dbpod', '#eceff1', '#90caf9', '#b0bec5', { n: 6, lit: '#fff3c4', litRate: 0.7 }), 0, 0, 0, 0.6);
    const lower = fl - 2, upper = 2;
    tower(g, 0.5, 0.3, lower, glass, fac, 0, FLOOR, 0, 0.7);
    tower(g, 0.38, 0.24, upper, glass, fac, 0, (lower + 1) * FLOOR, 0, 0.7);
    const body = (fl + 1) * FLOOR;
    for (const x of [-0.25, 0.25]) box(g, 0.015, lower * FLOOR, 0.015, FX.neon, x, FLOOR, 0.15);
    for (const x of [-0.19, 0.19]) box(g, 0.012, upper * FLOOR, 0.012, FX.neon, x, (lower + 1) * FLOOR, 0.12);
    box(g, 0.52, 0.012, 0.32, FX.neon, 0, (lower + 1) * FLOOR);
    // vương miện kính 4 cánh
    for (let k = 0; k < 4; k++) {
      const p = add(g, new THREE.ConeGeometry(0.1, 0.22, 4), M('#90caf9', { roughness: 0.05, metalness: 0.6, emissive: '#1e88e5', emissiveIntensity: 0.4 }), (k % 2 ? 1 : -1) * 0.1, body + 0.11, (k < 2 ? 1 : -1) * 0.06, Math.PI / 4);
      p.scale.set(0.6, 1, 0.6);
    }
    cyl(g, 0.006, 0.025, 0.28, M('#eceff1', { metalness: 0.9, roughness: 0.15 }), 0, body, 0, 8);
    beacon(g, body + 0.29);
    return { top: body + 0.3, body, w: 0.78, d: 0.34, hasSpire: true, crownY: body, noCornice: true, signW: 0.34, signZ: 0.13, spans: k => [[0, k < 1 ? 0.78 : k <= lower ? 0.5 : 0.38]], ledFl: fl + 1 };
  },
};

// ---------- Hiệu ứng riêng từng nhóm (khách sạn có nhẹ, mỗi tầng nâng thêm mạnh dần) ----------
const glowM = (c, i = 1.2) => M(c, { emissive: c, emissiveIntensity: i, roughness: 0.4 });
let heartGeo;
function heart() {
  if (!heartGeo) {
    const h = new THREE.Shape(); h.moveTo(0, -0.5); h.bezierCurveTo(-0.9, 0.1, -0.5, 0.9, 0, 0.4); h.bezierCurveTo(0.5, 0.9, 0.9, 0.1, 0, -0.5);
    heartGeo = new THREE.ExtrudeGeometry(h, { depth: 0.25, bevelEnabled: false }); heartGeo.center();
  }
  return heartGeo;
}
const cyc = (t, p) => ((t / p) % 1 + 1) % 1;
const GROUP_FX = {
  // Nâu: khói bếp từ ống khói + đom đóm bay quanh
  brown(g, s, e) {
    box(g, 0.05, 0.16, 0.05, M('#6d4c41'), 0.17, s.body + 0.04, -0.03);
    const smoke = M('#eeeeee', { transparent: true, opacity: 0.6, roughness: 1 });
    for (let k = 0; k < 3 + e; k++) anim(sph(g, 0.03, smoke, 0.17, 0, -0.03), (o, t) => {
      const u = cyc(t + k * 0.7, 2.1); o.position.set(0.17 + u * 0.12, s.body + 0.22 + u * 0.4, -0.03 - u * 0.05);
      o.scale.setScalar((0.6 + 1.6 * u) * (u < 0.75 ? 1 : (1 - u) / 0.25));
    }, 0);
    const ff = glowM('#d4ff6a', 2);
    for (let k = 0; k < 4 + e * 2; k++) anim(sph(g, 0.022, ff, 0, 0, 0), (o, t) => {
      const a = t * 0.6 + k * 1.3; o.position.set(Math.cos(a) * 0.46, 0.12 + ((k * 0.17) % 1) * (s.top - 0.1) + Math.sin(t * 2 + k) * 0.05, Math.sin(a) * 0.3 + 0.05);
      o.scale.setScalar(0.6 + 0.4 * Math.sin(t * 6 + k));
    });
  },
  // Xanh nhạt: hồ bơi gợn sóng + cá heo nhảy
  lightblue(g, s, e) {
    const pz = s.d / 2 + 0.17;
    add(g, new THREE.CylinderGeometry(0.1, 0.1, 0.02, 20), FX.water, 0, 0.01, pz).scale.set(2, 1, 0.9);
    const ring = M('#e1f5fe', { transparent: true, opacity: 0.8 });
    const r = add(g, new THREE.TorusGeometry(0.05, 0.005, 4, 20), ring, 0, 0.022, pz); r.rotation.x = Math.PI / 2;
    anim(r, (o, t) => { const u = cyc(t, 1.1); o.scale.set(0.3 + u * 2.5, 0.3 + u * 1.2, 1); }, 0);
    const n = 1 + (e >= 2) + (e >= 4);
    for (let k = 0; k < n; k++) {
      const d = new THREE.Group(); d.position.z = pz; d.scale.setScalar(1.5); g.add(d);
      const body = M('#78909c', { roughness: 0.35, metalness: 0.2 });
      sph(d, 0.03, body, 0, 0, 0).scale.set(2.6, 0.9, 0.9);
      add(d, new THREE.ConeGeometry(0.014, 0.035, 4), body, 0, 0.028, 0);
      add(d, new THREE.ConeGeometry(0.02, 0.04, 4), body, -0.085, 0, 0).rotation.z = Math.PI / 2;
      anim(d, (o, t) => {
        const u = cyc(t + k * 0.9, 2.2), dir = k % 2 ? -1 : 1;
        o.visible = u < 0.6; const v = u / 0.6;
        o.position.x = dir * (-0.2 + v * 0.4); o.position.y = Math.sin(v * Math.PI) * (0.22 + 0.04 * e);
        o.rotation.y = dir > 0 ? 0 : Math.PI; o.rotation.z = Math.cos(v * Math.PI) * 0.9;
      }, 0);
    }
  },
  // Hồng: tim bay lên từ mái
  pink(g, s, e) {
    const m = glowM('#ff4f8b', 0.7);
    for (let k = 0; k < 3 + e; k++) anim(add(g, heart(), m, 0, 0, 0), (o, t) => {
      const u = cyc(t + k * 0.8, 2.6); o.position.set(Math.sin(t * 2 + k) * 0.12 + (k % 3 - 1) * 0.15, s.top + u * 0.5, 0.05);
      o.rotation.set(Math.PI, t * 2, 0); o.scale.setScalar(0.11 * (0.4 + u) * (u < 0.8 ? 1 : (1 - u) / 0.2));
    }, 0);
  },
  // Cam: chong chóng trên mái + bóng bay buộc dây
  orange(g, s, e) {
    const x0 = 0.16;
    cyl(g, 0.006, 0.006, 0.18, M('#5d4037'), x0, s.body, -0.06, 6);
    const hub = new THREE.Group(); hub.position.set(x0, s.body + 0.18, -0.04); g.add(hub);
    ['#ffeb3b', '#f44336', '#2196f3', '#4caf50'].forEach((c, k) => { const b = box(hub, 0.02, 0.09, 0.004, M(c), 0, 0, 0); b.geometry.translate(0, 0.0, 0); b.position.set(0, 0, 0); b.rotation.z = k * Math.PI / 2; b.geometry.translate(0, 0.045, 0); });
    anim(hub, (o, t, dt) => { o.rotation.z -= dt * 4; });
    const cols = ['#e53935', '#fdd835', '#1e88e5', '#8e24aa', '#43a047', '#fb8c00'];
    for (let k = 0; k < 2 + e; k++) {
      const b = new THREE.Group(); const bx = -0.3 + (k % 4) * 0.2, bz = s.d / 2 + 0.06 - Math.floor(k / 4) * 0.1; b.position.set(bx, 0, bz); g.add(b);
      sph(b, 0.04, M(cols[k % cols.length], { roughness: 0.25, emissive: cols[k % cols.length], emissiveIntensity: 0.15 }), 0, 0.42, 0).scale.set(1, 1.2, 1);
      cyl(b, 0.002, 0.002, 0.37, M('#ffffff'), 0, 0, 0, 4);
      anim(b, (o, t) => { o.rotation.z = Math.sin(t * 1.3) * 0.12; o.rotation.x = Math.cos(t * 1.1) * 0.08; });
    }
  },
  // Đỏ: đèn lồng đung đưa + rồng vàng lượn quanh toà (từ +1 tầng, dài dần)
  red(g, s, e) {
    for (const x of [-0.31, 0.31]) {
      const p = new THREE.Group(); p.position.set(x, s.body - 0.02, 0.2); g.add(p);
      cyl(p, 0.002, 0.002, 0.06, M('#3e2723'), 0, -0.06, 0, 4);
      sph(p, 0.035, M('#e53935', { emissive: '#ff5252', emissiveIntensity: 0.8 }), 0, -0.09, 0).scale.set(1, 1.25, 1);
      anim(p, (o, t) => { o.rotation.z = Math.sin(t * 2.2) * 0.35; });
    }
    if (e < 1) return;
    const n = 8 + e * 4, gold = GOLD(), body = [];
    for (let i = 0; i < n; i++) body.push(sph(g, 0.042 * (1 - i / n * 0.6), i % 3 ? gold : M('#e53935', { roughness: 0.3 }), 0, 0, 0));
    const head = new THREE.Group(); g.add(head);
    head.scale.setScalar(1.5); sph(head, 0.045, gold, 0, 0, 0).scale.set(1.3, 0.9, 1);
    for (const z of [-0.02, 0.02]) add(head, new THREE.ConeGeometry(0.008, 0.05, 5), gold, -0.02, 0.04, z).rotation.z = 0.6;
    sph(head, 0.009, glowM('#ff1744', 2), 0.04, 0.012, 0.025); sph(head, 0.009, glowM('#ff1744', 2), 0.04, 0.012, -0.025);
    const pos = (a, out) => out.set(Math.cos(a) * 0.44, 0.25 + (s.body - 0.25) * (0.5 + 0.45 * Math.sin(a * 0.5)), Math.sin(a) * 0.3);
    const v = new THREE.Vector3(), v2 = new THREE.Vector3();
    anim(head, (o, t) => {
      const a = t * 1.1;
      pos(a, o.position); pos(a + 0.05, v2); o.lookAt(v2); o.rotateY(-Math.PI / 2);
      body.forEach((b, i) => pos(a - (i + 1) * 0.13, b.position));
    });
  },
  // Vàng: pháo hoa trên nóc + chuông vàng đung đưa ở sảnh
  yellow(g, s, e) {
    const bell = new THREE.Group(); bell.position.set(0, FLOOR * 2 - 0.01, 0.22); g.add(bell);
    add(bell, new THREE.CylinderGeometry(0.012, 0.03, 0.04, 12), GOLD(), 0, -0.035, 0);
    anim(bell, (o, t) => { o.rotation.x = Math.sin(t * 3) * 0.4; });
    const cols = ['#ff5252', '#ffd740', '#69f0ae', '#40c4ff', '#e040fb'];
    for (let b = 0; b < 1 + Math.floor((e + 1) / 2); b++) {
      const f = new THREE.Group(); g.add(f); const m = glowM(cols[b % cols.length], 2.2); const parts = [];
      for (let i = 0; i < 12; i++) { const p = sph(f, 0.022, m, 0, 0, 0); const a = i / 12 * Math.PI * 2, el = (i % 3 - 1) * 0.6; p.userData.dir = new THREE.Vector3(Math.cos(a) * Math.cos(el), Math.sin(el) + 0.2, Math.sin(a) * Math.cos(el) * 0.6); parts.push(p); }
      anim(f, (o, t) => {
        const u = cyc(t + b * 1.1, 2.6), bx = (b % 2 ? 0.25 : -0.2) * (b ? 1 : 0.3);
        o.position.set(bx, s.top + 0.1, 0);
        if (u < 0.3) { parts.forEach((p, i) => { p.visible = i === 0; }); parts[0].position.set(0, u / 0.3 * 0.35, 0); parts[0].scale.setScalar(0.7); return; }
        const k = (u - 0.3) / 0.7;
        parts.forEach(p => { p.visible = k < 0.95; p.position.copy(p.userData.dir).multiplyScalar(k * 0.42).setY(0.35 + p.userData.dir.y * k * 0.42 - k * k * 0.1); p.scale.setScalar(1.2 * (1 - k)); });
      }, 0);
    }
  },
  // Xanh lá: tuabin gió trên mái + lá rơi
  green(g, s, e) {
    const n = 1 + (e >= 2) + (e >= 4), y0 = s.body - FLOOR;
    for (let k = 0; k < n; k++) {
      const x = [0.2, 0.3, 0.1][k], z = [-0.08, 0.06, 0.06][k];
      cyl(g, 0.006, 0.009, 0.2, M('#f5f5f5'), x, y0, z, 6);
      const hub = new THREE.Group(); hub.position.set(x, y0 + 0.2, z + 0.012); g.add(hub);
      sph(hub, 0.012, M('#f5f5f5'), 0, 0, 0);
      for (let i = 0; i < 3; i++) { const b = box(hub, 0.012, 0.085, 0.004, M('#ffffff'), 0, 0, 0); b.geometry.translate(0, 0.0425, 0); b.position.set(0, 0, 0); b.rotation.z = i * Math.PI * 2 / 3; }
      anim(hub, (o, t, dt) => { o.rotation.z -= dt * (2.5 + k); });
    }
    const leaf = M('#7cb342', { side: THREE.DoubleSide, roughness: 0.8 });
    for (let k = 0; k < 4 + e * 2; k++) {
      const l = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.035), leaf); g.add(l);
      anim(l, (o, t) => {
        const u = cyc(t + k * 0.9, 4); const a = k * 2.1;
        o.position.set(Math.cos(a) * 0.36 + Math.sin(t * 1.7) * 0.05, s.top * (1 - u), Math.sin(a) * 0.24 + 0.05);
        o.rotation.set(t * 3, t * 2, t);
      }, 0);
    }
  },
  // Xanh đậm: màn LED chạy chữ + trực thăng bay vòng (từ +1 tầng)
  darkblue(g, s, e) {
    add(g, new THREE.PlaneGeometry(0.46, 0.05), M('#ffffff', { map: TICKER, emissive: '#ffffff', emissiveMap: TICKER, emissiveIntensity: 1, roughness: 0.3 }), 0, FLOOR + 0.04, 0.152);
    if (e < 1) return;
    const h = new THREE.Group(); h.scale.setScalar(1.7); g.add(h);
    const hb = M('#eceff1', { metalness: 0.4, roughness: 0.3 });
    sph(h, 0.035, hb, 0, 0, 0).scale.set(1.4, 0.9, 0.9);
    sph(h, 0.02, M('#4fc3f7', { roughness: 0.05, metalness: 0.5 }), 0.03, 0.006, 0);
    box(h, 0.09, 0.012, 0.012, hb, -0.07, -0.006, 0);
    sph(h, 0.008, FX.beacon, -0.115, 0.01, 0);
    const rotor = new THREE.Group(); rotor.position.y = 0.035; h.add(rotor);
    box(rotor, 0.16, 0.003, 0.012, M('#37474f'), 0, 0, 0); box(rotor, 0.012, 0.003, 0.16, M('#37474f'), 0, 0, 0);
    anim(h, (o, t, dt) => {
      const a = t * 0.7; o.position.set(Math.cos(a) * 0.42, s.top + 0.12 + Math.sin(t * 1.3) * 0.05, Math.sin(a) * 0.3);   // bay trên nóc, không đụng toà bên cạnh
      o.rotation.y = -a - Math.PI; rotor.rotation.y += dt * 25;
    });
  },
};

// Khách sạn: level 5 = Khách sạn, 6..9 = thêm 1..4 tầng (mỗi tầng thêm 1 chi tiết sang)
// Nhóm màu mới (bàn 60–100 ô) mượn kiểu nhà của nhóm cùng tầm giá
const ALIAS = { grey: 'brown', purple: 'lightblue', bronze: 'lightblue', coral: 'pink', teal: 'orange', olive: 'orange', lime: 'red', sky: 'red', maroon: 'yellow', cream: 'yellow', indigo: 'green', gold: 'darkblue' };
export function makeHotel(group, level) {
  group = ALIAS[group] || group;
  const g = new THREE.Group();
  const tier = TIER[group] ?? 4;
  const extra = Math.max(0, level - 5);
  const fl = BASE_FLOORS[tier] + extra;
  const s = (STYLES[group] || STYLES.red)(g, fl);
  // chi tiết sang trọng theo hạng giá
  if (tier >= 2) plinth(g, s.w, s.d, tier);
  if (tier >= 3) canopy(g, s.d, tier);
  if (tier >= 4) { if (!s.noCornice) cornice(g, s.cw || s.w, s.d, s.body); flags(g, s.w, s.d); }
  if (tier >= 5) fountain(g, s.w / 2 + 0.06, s.d / 2 + 0.12);
  if (tier >= 6 && !s.hasSpire && group !== 'green') beacon(g, s.top + 0.03);
  // tầng nâng thêm từ vòng 100
  if (extra >= 1) ledEdges(g, s.ledFl || fl, s.d, s.spans || (() => [[0, s.w]]));
  if (extra >= 2) sign(g, '★ ' + NAMES[tier] + ' ★', '#1b1b1b', '#ffd54a', s.signW || Math.min(0.42, s.w * 0.7), 0.07, 0, s.body - 0.13, s.signZ || s.d / 2 + 0.02, true);
  let top = s.top;
  GROUP_FX[group]?.(g, s, extra);
  if (extra >= 3 && tier >= 4) {
    const cg = new THREE.Group(); cg.position.x = s.crownX || 0; g.add(cg);
    const cy = s.crownY ?? s.top;
    crown(cg, cy, tier === 7 ? 0.2 : 0.17); top = Math.max(s.top, cy + 0.16);
    if (extra >= 4) { if (s.hasSpire) spire(cg, s.top - 0.3, true); else { spire(cg, top); top += 0.23; } }
  }
  stars(g, Math.min(5, BASE_STARS[tier] + extra), top + 0.06, 0.05);
  box(g, 0.2, 0.12, 0.06, M('#fff8e1', { emissive: '#ffcc66', emissiveIntensity: 0.8 }), 0, 0, s.d / 2 + 0.01);
  g.userData.top = top;
  return g;
}

// ---------- Nhà cấp 1-4 theo nhóm màu (cùng phong cách với khách sạn của nhóm) ----------
// 1 Nhà cấp 4 · 2 Nhà phố · 3 Biệt thự · 4 Cao ốc. Mỗi nhà ~10-20 khối, vật liệu/texture dùng chung.
function roofOf(kind, g, w, d, y, x = 0, tall = false) {
  const R = HOUSE[kind.g];
  switch (kind.r) {
    case 'gable': {          // mái dốc 4 phía
      const h = tall ? 0.14 : 0.2;
      add(g, new THREE.ConeGeometry(w * 0.78, h, 4), R.roofM, x, y + h / 2, 0, Math.PI / 4).scale.set(1, 1, d / w * 1.15);
      return h;
    }
    case 'asian': {          // mái cong Á Đông + chóp vàng
      add(g, new THREE.ConeGeometry(w * 0.8, 0.07, 4, 1, true), M('#3e2723', { side: THREE.DoubleSide }), x, y + 0.035, 0, Math.PI / 4).scale.set(1, 1, 0.65);
      add(g, new THREE.ConeGeometry(w * 0.58, 0.14, 4), M('#3e2723'), x, y + 0.1, 0, Math.PI / 4).scale.set(1, 1, 0.65);
      sph(g, 0.022, GOLD(), x, y + 0.19, 0);
      return 0.2;
    }
    case 'mansard': {        // mái Pháp xanh đồng + viền trắng
      box(g, w + 0.03, 0.025, d + 0.03, M('#ffffff'), x, y, 0);
      add(g, new THREE.CylinderGeometry(w * 0.5, w * 0.72, 0.12, 4), M('#4f7d5a', { metalness: 0.3, roughness: 0.45 }), x, y + 0.085, 0, Math.PI / 4).scale.set(1, 1, d / w * 1.1);
      return 0.15;
    }
    case 'garden': {         // mái phẳng trồng cây
      box(g, w + 0.02, 0.025, d + 0.02, M('#33691e'), x, y, 0);
      for (const dx of [-w / 4, w / 4]) sph(g, 0.045, M('#43a047', { roughness: 0.9 }), x + dx, y + 0.06, 0);
      return 0.1;
    }
    case 'neon': {           // mái phẳng kính, viền neon
      box(g, w + 0.02, 0.03, d + 0.02, M('#263238', { metalness: 0.5, roughness: 0.3 }), x, y, 0);
      box(g, w + 0.03, 0.01, 0.012, FX.neon, x, y + 0.03, d / 2 + 0.01);
      return 0.04;
    }
    case 'pinkflat': {       // mái phẳng + mái hiên vòm hồng
      box(g, w + 0.03, 0.03, d + 0.03, M('#ec407a'), x, y, 0);
      return 0.03;
    }
    default: {               // 'flat' viền màu nhóm
      box(g, w + 0.04, 0.035, d + 0.04, R.roofM, x, y, 0);
      return 0.035;
    }
  }
}
const HOUSE = {
  brown:     { side: () => M('#8d5a2b', { roughness: 0.85 }), fac: () => facade('brown', '#a86b38', '#4e342e', '#5d3a1a', { balcony: '#5d3a1a' }), r: 'gable', get roofM() { return M('#c9a15a', { roughness: 1 }); },
               deco(g, lv, w, d) { lantern(g, w / 2 + 0.04, 0.05, d / 2); if (lv >= 2) bush(g, -w / 2 - 0.06, d / 2 - 0.04, 0.045, '#689f38'); } },
  lightblue: { side: () => M('#f5f9fc'), fac: () => facade('lb', '#f5f9fc', '#4fc3f7', '#e1f5fe', { balcony: '#ffffff', band: '#4fc3f7' }), r: 'flat', get roofM() { return M('#4fc3f7'); },
               deco(g, lv, w, d) { if (lv >= 2) palm(g, -w / 2 - 0.08, d / 2 - 0.05, 0.55 + lv * 0.07); } },
  pink:      { side: () => M('#f8bbd0'), fac: () => facade('pink', '#f8bbd0', '#ad1457', '#ffffff', { arch: true, balcony: '#ec407a' }), r: 'pinkflat',
               deco(g, lv, w, d) { for (let k = 0; k < Math.min(lv + 1, 4); k++) bush(g, -w / 2 + 0.05 + k * (w - 0.1) / 3, d / 2 + 0.05, 0.028, ['#ff80ab', '#ffffff', '#f06292', '#fce4ec'][k]); add(g, new THREE.CylinderGeometry(0.1, 0.1, w * 0.7, 12, 1, false, 0, Math.PI), M('#ec407a', { side: THREE.DoubleSide }), 0, FLOOR - 0.02, d / 2 + 0.005).rotation.set(0, 0, Math.PI / 2); } },
  orange:    { side: () => M('#e07a3f', { roughness: 0.8 }), fac: () => facade('orange', '#f0a35e', '#6d4c41', '#bf5f2a'), r: 'gable', get roofM() { return M('#bf360c', { roughness: 0.7 }); },
               deco(g, lv, w, d) { cyl(g, 0.03, 0.022, 0.05, M('#8d4a2a'), w / 2 + 0.05, 0, d / 2, 10); sph(g, 0.04, M('#43a047', { roughness: 0.9 }), w / 2 + 0.05, 0.08, d / 2); } },
  red:       { side: () => M('#c62828'), fac: () => facade('red', '#c62828', '#ffd180', '#f2b705'), r: 'asian', glow: 0.35,
               deco(g, lv, w, d) { lantern(g, -w / 2 + 0.04, FLOOR - 0.05, d / 2 + 0.03); lantern(g, w / 2 - 0.04, FLOOR - 0.05, d / 2 + 0.03); } },
  yellow:    { side: () => M('#f6d365'), fac: () => facade('yellow', '#f6d365', '#5d8fb8', '#ffffff', { shutter: '#2e7d32', litRate: 0.5 }), r: 'mansard', glow: 0.35,
               deco(g, lv, w, d) { if (lv >= 3) for (const x of [-0.08, 0.08]) cyl(g, 0.015, 0.015, FLOOR, M('#ffffff'), x, 0, d / 2 + 0.05, 8); if (lv >= 3) box(g, 0.24, 0.025, 0.08, M('#ffffff'), 0, FLOOR, d / 2 + 0.04); } },
  green:     { side: () => M('#a5d6a7', { roughness: 0.15, metalness: 0.35 }), fac: () => facade('green', '#81c784', '#e8f5e9', '#2e7d32', { n: 3, lit: '#fff59d' }), r: 'garden', glow: 0.45,
               deco(g, lv, w, d, top, x0) { for (const x of [x0 - w / 2, x0 + w / 2]) for (let k = 1; k <= Math.min(lv, 4); k++) sph(g, 0.032, M(k % 2 ? '#2e7d32' : '#66bb6a', { roughness: 0.9 }), x, k * FLOOR - 0.04, d / 2 - 0.02); } },
  darkblue:  { side: () => M('#1a237e', { roughness: 0.1, metalness: 0.7 }), fac: () => facade('db', '#1a237e', '#3949ab', '#0d1452', { lit: '#82b1ff', n: 5, litRate: 0.55 }), r: 'neon', glow: 0.6,
               deco(g, lv, w, d, top, x0) { for (const x of [x0 - w / 2, x0 + w / 2]) box(g, 0.012, top, 0.012, FX.neon, x, 0, d / 2 + 0.005); } },
};
const HOUSE_FLOORS = [0, 1, 2, 2, 4];
export function makeHouse(group, level) {
  group = ALIAS[group] || group;
  const S = HOUSE[group] || HOUSE.red, tier = TIER[group] ?? 4;
  const g = new THREE.Group();
  const kind = { g: group in HOUSE ? group : 'red', r: S.r };
  const side = S.side(), fac = S.fac(), glow = level >= 3 ? (S.glow || 0) : 0;
  const fl = HOUSE_FLOORS[level];
  let w = [0, 0.46, 0.36, 0.46, 0.42][level], d = 0.3;
  if (level === 4 && tier >= 6) w = 0.38;                     // nhóm đắt: cao ốc thon, cao hơn
  const floors = level === 4 ? fl + (tier >= 4 ? 1 : 0) : fl;
  tower(g, w, d, floors, side, fac, level === 3 ? -0.1 : 0, 0, 0, glow);
  const top = floors * FLOOR;
  let rh = roofOf(kind, g, w, d, top, level === 3 ? -0.1 : 0, level === 4);
  if (level === 3) {                                          // biệt thự: thêm cánh 1 tầng + hàng rào
    tower(g, 0.24, 0.26, 1, side, fac, 0.25, 0, 0.01, glow);
    roofOf(kind, g, 0.24, 0.26, FLOOR, 0.25);
    for (let k = 0; k < 7; k++) box(g, 0.012, 0.06, 0.012, M('#ffffff'), -0.36 + k * 0.12, 0, d / 2 + 0.12);
    box(g, 0.74, 0.01, 0.01, M('#ffffff'), 0, 0.045, d / 2 + 0.12);
  }
  if (level === 2) box(g, w + 0.04, 0.018, 0.08, side, 0, FLOOR, d / 2 + 0.03);   // ban công tầng 2
  if (level === 4) {                                          // cao ốc: sảnh kính + chi tiết theo hạng
    box(g, 0.2, 0.12, 0.03, M('#b3e5fc', { roughness: 0.05, metalness: 0.4, emissive: '#ffe0a0', emissiveIntensity: 0.3 }), 0, 0, d / 2 + 0.01);
    if (tier >= 4) box(g, w + 0.04, 0.025, d + 0.04, GOLD(), 0, top - 0.025, 0);
    if (tier >= 6) { cyl(g, 0.004, 0.012, 0.18, M('#cfd8dc', { metalness: 0.8 }), 0, top + rh, 0, 6); sph(g, 0.018, FX.beacon, 0, top + rh + 0.19, 0); rh += 0.2; }
  } else box(g, 0.08, 0.13, 0.02, M('#5d4037'), level === 3 ? -0.1 : 0, 0, d / 2 + 0.005);   // cửa chính
  if (tier >= 5 && level >= 3) plinth(g, level === 3 ? 0.72 : w, d, tier);
  S.deco(g, level, w, d, top, level === 3 ? -0.1 : 0);
  g.userData.top = top + rh;
  return g;
}

// ---------- Công ty Điện / Nước: 3 cấp (Nhà máy · Tổng công ty · Tập đoàn) ----------
function smokeStack(g, x, z, h, striped, n = 3) {
  const red = M('#e53935'), white = M('#fafafa'), seg = 4;
  for (let k = 0; k < seg; k++) cyl(g, 0.04 - k * 0.004, 0.045 - k * 0.004, h / seg, striped && k % 2 ? red : striped ? white : M('#8d6e63'), x, k * h / seg, z, 12);
  const smoke = M('#eceff1', { transparent: true, opacity: 0.65, roughness: 1 });
  for (let k = 0; k < n; k++) anim(sph(g, 0.035, smoke, x, h, z), (o, t) => {
    const u = cyc(t + k * 0.8, 2.4); o.position.set(x + u * 0.12, h + 0.04 + u * 0.35, z - u * 0.04);
    o.scale.setScalar((0.6 + 1.6 * u) * (u < 0.75 ? 1 : (1 - u) / 0.25));
  }, 0);
}
function pylon(g, x, z, h = 0.45) {
  const st = M('#90a4ae', { metalness: 0.6, roughness: 0.35 });
  add(g, new THREE.CylinderGeometry(0.012, 0.06, h, 4, 1, true), M('#90a4ae', { metalness: 0.6, roughness: 0.35, wireframe: true }), x, h / 2, z, Math.PI / 4);
  for (const y of [h * 0.7, h * 0.92]) box(g, 0.16, 0.008, 0.01, st, x, y, z);
  for (const dx of [-0.075, 0.075]) sph(g, 0.008, M('#eceff1'), x + dx, h * 0.92 - 0.01, z);
}
function boltSign(g, x, y, z, w = 0.2) { sign(g, '⚡ ĐIỆN LỰC', '#1a237e', '#ffd600', w, 0.06, x, y, z, true); }
function dropSign(g, x, y, z, w = 0.2) { sign(g, '💧 CẤP NƯỚC', '#0277bd', '#ffffff', w, 0.06, x, y, z, true); }
function tank(g, x, z, r, h, y = 0, c = '#cfd8dc') {
  cyl(g, r, r, h, M(c, { metalness: 0.4, roughness: 0.35 }), x, y, z, 20);
  add(g, new THREE.SphereGeometry(r, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), M(c, { metalness: 0.4, roughness: 0.35 }), x, y + h, z).scale.set(1, 0.35, 1);
}
function waterTower(g, x, z, h, glow) {
  for (const [dx, dz] of [[-0.05, -0.05], [0.05, -0.05], [-0.05, 0.05], [0.05, 0.05]]) cyl(g, 0.007, 0.007, h, M('#78909c', { metalness: 0.6 }), x + dx, 0, z + dz, 6);
  tank(g, x, z, 0.09, 0.1, h, '#4fc3f7');
  if (glow) { const r = add(g, new THREE.TorusGeometry(0.093, 0.008, 6, 24), FX.neon, x, h + 0.05, z); r.rotation.x = Math.PI / 2; }
}
function jets(g, x, z, n, hMax) {
  for (let k = 0; k < n; k++) {
    const a = k / n * Math.PI * 2, jx = x + Math.cos(a) * 0.04, jz = z + Math.sin(a) * 0.04;
    anim(sph(g, 0.016, FX.water, jx, 0, jz), (o, t) => { const u = cyc(t + k / n, 0.9); o.position.set(jx + Math.cos(a) * u * 0.05, 0.03 + Math.sin(u * Math.PI) * hMax, jz + Math.sin(a) * u * 0.05); }, 0);
  }
}
const UTIL = {
  power(g, lv) {
    const brick = M('#a1887f', { roughness: 0.85 }), fac = facade('plant', '#bcaaa4', '#455a64', '#6d4c41', { n: 5, lit: '#ffe082' });
    if (lv === 1) {
      tower(g, 0.42, 0.28, 1, brick, fac, -0.08, 0, -0.02, 0.3);
      box(g, 0.44, 0.03, 0.3, M('#5d4037'), -0.08, FLOOR, -0.02);
      smokeStack(g, 0.08, -0.08, 0.42, false, 2);
      box(g, 0.1, 0.09, 0.08, M('#607d8b', { metalness: 0.4 }), 0.25, 0, 0.1);
      pylon(g, 0.3, -0.08, 0.38);
      boltSign(g, -0.08, FLOOR + 0.05, 0.12);
    } else if (lv === 2) {
      tower(g, 0.5, 0.3, 2, brick, fac, -0.1, 0, -0.02, 0.4);
      box(g, 0.52, 0.03, 0.32, M('#5d4037'), -0.1, 2 * FLOOR, -0.02);
      smokeStack(g, -0.22, -0.08, 0.62, true); smokeStack(g, 0.02, -0.08, 0.62, true);
      for (const x of [0.22, 0.32]) { box(g, 0.07, 0.08, 0.07, M('#607d8b', { metalness: 0.4 }), x, 0, 0.12); cyl(g, 0.008, 0.008, 0.05, M('#eceff1'), x, 0.08, 0.12, 6); }
      pylon(g, 0.3, -0.08, 0.48);
      boltSign(g, -0.1, 2 * FLOOR + 0.06, 0.14, 0.26);
    } else {
      // tháp giải nhiệt hình hyperbol + hơi nước, nhà máy, 2 cột điện, tấm pin mặt trời
      const pts = []; for (let k = 0; k <= 10; k++) { const y = k / 10; pts.push(new THREE.Vector2(0.13 - 0.05 * Math.sin(y * Math.PI * 0.9), y * 0.5)); }
      add(g, new THREE.LatheGeometry(pts, 24), M('#cfd8dc', { roughness: 0.7, side: THREE.DoubleSide }), -0.22, 0, -0.04);
      const steam = M('#ffffff', { transparent: true, opacity: 0.7, roughness: 1 });
      for (let k = 0; k < 5; k++) anim(sph(g, 0.06, steam, -0.22, 0.5, -0.04), (o, t) => {
        const u = cyc(t + k * 0.5, 2.5); o.position.set(-0.22 + Math.sin(k) * 0.04 + u * 0.08, 0.52 + u * 0.4, -0.04);
        o.scale.setScalar((0.6 + 1.4 * u) * (u < 0.7 ? 1 : (1 - u) / 0.3));
      }, 0);
      tower(g, 0.34, 0.28, 2, brick, fac, 0.12, 0, -0.04, 0.5);
      box(g, 0.36, 0.03, 0.3, GOLD(), 0.12, 2 * FLOOR, -0.04);
      smokeStack(g, 0.24, -0.1, 0.7, true);
      for (let k = 0; k < 3; k++) { const p = box(g, 0.1, 0.006, 0.07, M('#1a237e', { metalness: 0.6, roughness: 0.15, emissive: '#283593', emissiveIntensity: 0.3 }), -0.02 + k * 0.11, 2 * FLOOR + 0.035, 0.02); p.rotation.x = -0.4; }
      pylon(g, 0.37, 0.1, 0.5); pylon(g, -0.38, 0.14, 0.42);
      boltSign(g, 0.12, 2 * FLOOR + 0.07, 0.13, 0.3);
      sph(g, 0.02, FX.beacon, 0.24, 0.72, -0.1);
      // tia điện chạy giữa 2 cột
      const arc = box(g, 0.75, 0.006, 0.006, FX.led, 0, 0.45, 0.12);
      anim(arc, (o, t) => { o.visible = cyc(t, 0.6) < 0.35; }, 0);
    }
  },
  water(g, lv) {
    const wall = M('#e1f5fe'), fac = facade('pump', '#e1f5fe', '#0288d1', '#b3e5fc', { n: 4, lit: '#b3e5fc' });
    const pipe = M('#90a4ae', { metalness: 0.7, roughness: 0.3 });
    if (lv === 1) {
      tower(g, 0.3, 0.24, 1, wall, fac, 0.15, 0, 0);
      box(g, 0.32, 0.03, 0.26, M('#0277bd'), 0.15, FLOOR, 0);
      waterTower(g, -0.2, -0.04, 0.34, false);
      dropSign(g, 0.15, FLOOR + 0.05, 0.12);
    } else if (lv === 2) {
      tower(g, 0.32, 0.26, 1, wall, fac, 0.2, 0, 0.02, 0.3);
      box(g, 0.34, 0.03, 0.28, M('#0277bd'), 0.2, FLOOR, 0.02);
      tank(g, -0.2, -0.05, 0.11, 0.22); tank(g, 0.0, -0.08, 0.09, 0.18);
      add(g, new THREE.CylinderGeometry(0.015, 0.015, 0.45, 8), pipe, 0, 0.08, 0.08).rotation.z = Math.PI / 2;
      fountain(g, -0.3, 0.16); jets(g, -0.3, 0.16, 4, 0.1);
      dropSign(g, 0.2, FLOOR + 0.05, 0.14);
    } else {
      // nhà máy xử lý nước: bể lắng, bồn lớn, tháp nước phát sáng, đài phun
      tank(g, -0.24, -0.06, 0.14, 0.26, 0, '#b0bec5');
      tower(g, 0.3, 0.26, 2, wall, fac, 0.16, 0, -0.04, 0.4);
      add(g, new THREE.SphereGeometry(0.1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), M('#4fc3f7', { roughness: 0.1, metalness: 0.4 }), 0.16, 2 * FLOOR, -0.04);
      for (const x of [-0.08, 0.1]) { cyl(g, 0.07, 0.07, 0.025, STONE(), x, 0, 0.17, 18); cyl(g, 0.062, 0.062, 0.027, FX.water, x, 0.001, 0.17, 18); }
      add(g, new THREE.CylinderGeometry(0.015, 0.015, 0.5, 8), pipe, -0.02, 0.06, 0.06).rotation.z = Math.PI / 2;
      waterTower(g, 0.38, -0.08, 0.5, true);
      fountain(g, -0.36, 0.18); jets(g, -0.36, 0.18, 6, 0.16);
      dropSign(g, 0.16, 2 * FLOOR - 0.08, 0.1, 0.26);
      // gợn sóng ở bể lắng
      const ring = M('#e1f5fe', { transparent: true, opacity: 0.8 });
      for (const x of [-0.08, 0.1]) { const r = add(g, new THREE.TorusGeometry(0.03, 0.004, 4, 18), ring, x, 0.03, 0.17); r.rotation.x = Math.PI / 2; anim(r, (o, t) => { const u = cyc(t, 1.4); o.scale.set(0.5 + u * 1.5, 0.5 + u * 1.5, 1); }); }
    }
  },
};
// Nhà máy Gas: bồn cầu chứa gas, ống dẫn, tháp đốt có ngọn lửa phập phồng
function sphereTank(g, x, z, r, c = '#eceff1') {
  for (const [dx, dz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) cyl(g, 0.006, 0.006, r * 0.9, M('#78909c', { metalness: 0.6 }), x + dx * r * 0.7, 0, z + dz * r * 0.7, 6);
  sph(g, r, M(c, { metalness: 0.35, roughness: 0.3 }), x, r * 0.9 + r * 0.55, z).scale.set(1, 0.95, 1);
  add(g, new THREE.TorusGeometry(r * 1.0, 0.006, 4, 24), M('#ff7043'), x, r * 1.45, z).rotation.x = Math.PI / 2;
}
const FLAME = [new THREE.MeshBasicMaterial({ color: '#ff5a00', transparent: true, opacity: 0.92 }), new THREE.MeshBasicMaterial({ color: '#ffe14d' })];
function flare(g, x, z, h, s = 1) {
  cyl(g, 0.012 * s, 0.022 * s, h, M('#b0bec5', { metalness: 0.6 }), x, 0, z, 8);
  box(g, 0.05 * s, 0.012, 0.05 * s, M('#e53935'), x, h * 0.5, z);
  const f = new THREE.Group(); f.position.set(x, h, z); g.add(f);
  add(f, new THREE.ConeGeometry(0.035 * s, 0.12 * s, 10), FLAME[0], 0, 0.06 * s, 0);
  add(f, new THREE.ConeGeometry(0.018 * s, 0.07 * s, 8), FLAME[1], 0, 0.035 * s, 0);
  anim(f, (o, t) => { const k = 1 + 0.25 * Math.sin(t * 13) + 0.15 * Math.sin(t * 29); o.scale.set(1 + 0.1 * Math.sin(t * 17), k, 1 + 0.1 * Math.cos(t * 19)); o.rotation.z = Math.sin(t * 7) * 0.12; });
}
function gasSign(g, x, y, z, w = 0.2) { sign(g, '🔥 GAS', '#e65100', '#ffffff', w, 0.06, x, y, z, true); }
UTIL.gas = function (g, lv) {
  const wall = M('#fff3e0'), fac = facade('gasoff', '#fff3e0', '#e65100', '#ffcc80', { n: 4, lit: '#ffe0b2' });
  const pipe = M('#ffb300', { metalness: 0.5, roughness: 0.35 });
  if (lv === 1) {
    sphereTank(g, -0.18, -0.04, 0.11);
    tower(g, 0.26, 0.22, 1, wall, fac, 0.2, 0, 0.02);
    box(g, 0.28, 0.03, 0.24, M('#e65100'), 0.2, FLOOR, 0.02);
    flare(g, 0.36, -0.1, 0.32);
    gasSign(g, 0.2, FLOOR + 0.05, 0.13);
  } else if (lv === 2) {
    sphereTank(g, -0.24, -0.06, 0.11); sphereTank(g, 0.0, -0.08, 0.1);
    tower(g, 0.26, 0.24, 1, wall, fac, 0.24, 0, 0.04, 0.3);
    box(g, 0.28, 0.03, 0.26, M('#e65100'), 0.24, FLOOR, 0.04);
    add(g, new THREE.CylinderGeometry(0.012, 0.012, 0.55, 8), pipe, -0.05, 0.06, 0.1).rotation.z = Math.PI / 2;
    flare(g, 0.38, -0.1, 0.45);
    gasSign(g, 0.24, FLOOR + 0.05, 0.17);
  } else {
    sphereTank(g, -0.27, -0.07, 0.12); sphereTank(g, -0.02, -0.09, 0.12); sphereTank(g, -0.15, 0.14, 0.08);
    tower(g, 0.28, 0.26, 2, wall, fac, 0.24, 0, 0.02, 0.45);
    box(g, 0.3, 0.03, 0.28, GOLD(), 0.24, 2 * FLOOR, 0.02);
    for (const y of [0.05, 0.1]) add(g, new THREE.CylinderGeometry(0.01, 0.01, 0.6, 8), pipe, -0.05, y, 0.05).rotation.z = Math.PI / 2;
    flare(g, 0.4, -0.12, 0.62, 1.5);
    sph(g, 0.018, FX.beacon, 0.4, 0.6, -0.08);
    gasSign(g, 0.24, 2 * FLOOR - 0.08, 0.15, 0.26);
  }
};
export function makeUtility(kind, level) {
  const g = new THREE.Group();
  (UTIL[kind] || UTIL.power)(g, Math.max(1, Math.min(3, level)));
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

// Gộp các mảnh tĩnh của một toà nhà theo vật liệu: vài chục mảnh → vài mảnh, giảm mạnh số lệnh vẽ (đỡ giật).
// Phần chuyển động (userData.dyn: khói, đèn xoay, đài phun...) giữ nguyên.
const KEEP = ['position', 'normal', 'uv'];
function flipWinding(geo) {   // ma trận lật (scale âm) làm mặt quay ngược: đảo thứ tự đỉnh mỗi tam giác
  for (const k of KEEP) {
    const a = geo.attributes[k].array, n = geo.attributes[k].itemSize;
    for (let t = 0; t < a.length; t += 3 * n) for (let j = 0; j < n; j++) { const x = a[t + n + j]; a[t + n + j] = a[t + 2 * n + j]; a[t + 2 * n + j] = x; }
  }
}
export function bakeBuilding(root) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), buckets = new Map(), drop = [];
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || !o.visible || !o.geometry.attributes.position) return;
    for (let q = o; q && q !== root; q = q.parent) if (q.userData.dyn) return;
    if (o.geometry.morphAttributes && Object.keys(o.geometry.morphAttributes).length) return;
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(geo.attributes)) if (!KEEP.includes(k)) geo.deleteAttribute(k);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    geo.clearGroups();
    const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    geo.applyMatrix4(m);
    if (m.determinant() < 0) flipWinding(geo);
    const key = o.material.uuid + (o.castShadow ? 's' : '') + (o.receiveShadow ? 'r' : '');
    if (!buckets.has(key)) buckets.set(key, { mat: o.material, cs: o.castShadow, rs: o.receiveShadow, geos: [] });
    buckets.get(key).geos.push(geo);
    drop.push(o);
  });
  root.traverse(o => { if (o.userData.dyn) o.traverse(c => { c.castShadow = false; }); });   // hạt chuyển động nhỏ (khói, nước...) không cần đổ bóng
  for (const o of drop) {
    [...o.children].forEach(c => o.parent.attach(c));   // con chuyển động gắn trên mảnh tĩnh: chuyển lên cha, giữ vị trí
    o.parent.remove(o);
  }
  for (const b of buckets.values()) {
    const geo = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos);
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, b.mat); mesh.castShadow = b.cs; mesh.receiveShadow = b.rs; mesh.userData.baked = true;
    root.add(mesh);
  }
  return root;
}
