// Tượng 12 con giáp 3D kiểu đồ chơi nhựa chi tiết, dùng làm quân cờ. Mặt quay về +z, đứng trên mặt đế (y = 0).
import * as THREE from 'three';

const P = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4, ...o });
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
function tube(pts, r, mat, tubular = 40) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
  return new THREE.Mesh(new THREE.TubeGeometry(c, tubular, r, 10, false), mat);
}
// ống thon dần: chuỗi cầu nhỏ dần dọc đường cong
function taper(g, pts, r0, r1, mat, n = 14) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
  for (let k = 0; k <= n; k++) { const t = k / n, p = c.getPoint(t); add(g, sph(r0 + (r1 - r0) * t), mat, [p.x, p.y, p.z]); }
  return c;
}
// mắt bóng đen có điểm sáng
function eyes(g, x, y, z, r = 0.022, ry = 0.35, white = false) {
  [-1, 1].forEach(s => {
    const e = new THREE.Group(); e.position.set(s * x, y, z); e.rotation.y = s * ry; g.add(e);
    if (white) add(e, sph(r * 1.35), M('#ffffff'), [0, 0, -0.004], 0, [1, 1, 0.6]);
    add(e, sph(r), M('#111111', { roughness: 0.15, clearcoat: 1 }), [0, 0, 0], 0, [1, 1.05, 0.8]);
    add(e, sph(r * 0.32), new THREE.MeshBasicMaterial({ color: '#ffffff' }), [r * 0.35, r * 0.4, r * 0.75]);
  });
}
const nostrils = (g, x, y, z, r = 0.009) => [-1, 1].forEach(s => add(g, sph(r), M('#1a1a1a'), [s * x, y, z], 0, [1, 0.7, 0.5]));

// Bộ khung thú 4 chân đứng: thân nằm ngang, 4 chân, cổ, đầu ở (0, hy, hz)
function quad(g, o) {
  const { body, len, r, legH, legR, hoof, bw = r * 0.6 } = o;
  const y = legH + r * 0.7;
  add(g, cap(r, len), body, [0, y, 0], [Math.PI / 2, 0, 0], o.bodyScale || [1, 0.95, 1]);
  [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([sx, sz]) => {
    const lx = sx * bw, lz = sz * len * 0.42;
    add(g, cap(legR, legH * 0.75), o.legMat || body, [lx, legH * 0.55, lz]);
    add(g, cyl(legR * 1.05, legR * 1.2, legH * 0.18), hoof, [lx, legH * 0.09, lz + legR * 0.2]);
  });
  return y;
}

const BUILD = [
  // 0 Tý - Chuột: ngồi, ôm đồng xu
  (g) => {
    const fur = M('#9a9aa2'), pink = M('#f4a6b8'), belly = M('#e7e3dc');
    add(g, sph(0.15), fur, [0, 0.17, 0], 0, [1, 1.1, 1.05]);
    add(g, sph(0.11), belly, [0, 0.16, 0.06], 0, [1, 1.1, 0.75]);
    const h = new THREE.Group(); h.position.set(0, 0.39, 0.03); g.add(h);
    add(h, sph(0.11), fur, 0, 0, [1, 0.95, 1]);
    add(h, cone(0.07, 0.15), fur, [0, -0.02, 0.12], [Math.PI / 2, 0, 0]);
    add(h, sph(0.022), pink, [0, -0.02, 0.2]);
    eyes(h, 0.05, 0.03, 0.09, 0.02);
    [-1, 1].forEach(s => {
      add(h, cyl(0.075, 0.075, 0.015, 20), fur, [s * 0.09, 0.1, -0.01], [Math.PI / 2, 0, s * 0.5]);
      add(h, cyl(0.055, 0.055, 0.016, 20), pink, [s * 0.09, 0.1, 0.0], [Math.PI / 2, 0, s * 0.5]);
      [0.012, -0.012].forEach(dy => add(h, cyl(0.002, 0.002, 0.14, 4), M('#eeeeee'), [s * 0.09, -0.03 + dy, 0.16], [0, 0, Math.PI / 2 + s * dy * 8]));
      add(g, cap(0.025, 0.06), pink, [s * 0.07, 0.03, 0.08], [Math.PI / 2, 0, 0]);
      add(g, cap(0.022, 0.06), fur, [s * 0.07, 0.25, 0.12], [0.8, 0, -s * 0.5]);
    });
    add(g, cyl(0.06, 0.06, 0.015, 22), M('#ffcf33', { metalness: 0.3, roughness: 0.3, emissive: '#7a5200', emissiveIntensity: 0.5 }), [0, 0.22, 0.17], [Math.PI / 2 - 0.3, 0, 0]);
    g.add(tube([[0, 0.05, -0.13], [0.12, 0.03, -0.2], [0.2, 0.1, -0.1], [0.22, 0.2, 0]], 0.012, pink));
    return 0.52;
  },
  // 1 Sửu - Trâu: sừng cong lớn
  (g) => {
    const skin = M('#4a4d55'), dark = M('#2a2c31'), horn = M('#e8dcc0', { roughness: 0.35 });
    const y = quad(g, { body: skin, len: 0.2, r: 0.12, legH: 0.13, legR: 0.035, hoof: dark, bw: 0.07 });
    const h = new THREE.Group(); h.position.set(0, y + 0.03, 0.2); g.add(h);
    add(h, sph(0.09), skin, 0, 0, [1, 0.95, 1.1]);
    add(h, sph(0.07), M('#6e717a'), [0, -0.04, 0.08], 0, [1.1, 0.8, 0.9]);
    nostrils(h, 0.03, -0.035, 0.145);
    eyes(h, 0.065, 0.02, 0.06, 0.018);
    [-1, 1].forEach(s => {
      h.add(tube([[s * 0.06, 0.06, 0], [s * 0.17, 0.08, -0.02], [s * 0.22, 0.13, -0.08], [s * 0.18, 0.17, -0.14]], 0.022, horn, 24));
      add(h, cone(0.03, 0.07), skin, [s * 0.11, 0.01, -0.01], [0, 0, s * 1.6], [1, 1, 0.5]);
    });
    g.add(tube([[0, y + 0.05, -0.2], [0, y - 0.05, -0.26], [0.02, y - 0.15, -0.27]], 0.012, skin, 12));
    add(g, sph(0.02), dark, [0.02, y - 0.17, -0.27], 0, [1, 1.6, 1]);
    return y + 0.22;
  },
  // 2 Dần - Hổ: vằn đen, mõm trắng
  (g) => {
    const T = textures(); const fur = P('#ffffff', { map: T.tiger, roughness: 0.6 }), white = M('#f7f1e6'), dark = M('#1d1208');
    const y = quad(g, { body: fur, len: 0.2, r: 0.11, legH: 0.12, legR: 0.038, hoof: white, bw: 0.065 });
    const h = new THREE.Group(); h.position.set(0, y + 0.07, 0.19); g.add(h);
    add(h, sph(0.1), fur, 0, 0, [1.1, 1, 1]);
    add(h, sph(0.055), white, [-0.03, -0.035, 0.07], 0, [1, 0.8, 0.9]); add(h, sph(0.055), white, [0.03, -0.035, 0.07], 0, [1, 0.8, 0.9]);
    add(h, sph(0.022), M('#e07a8b'), [0, -0.01, 0.12], 0, [1.2, 0.8, 0.8]);
    eyes(h, 0.045, 0.03, 0.085, 0.017, 0.25, false);
    [-1, 1].forEach(s => { add(h, sph(0.035), fur, [s * 0.075, 0.08, -0.01], 0, [1, 1, 0.5]); add(h, sph(0.02), dark, [s * 0.075, 0.08, 0.005], 0, [1, 1, 0.3]); });
    g.add(tube([[0, y, -0.2], [0, y + 0.08, -0.3], [0.05, y + 0.2, -0.3], [0.07, y + 0.25, -0.24]], 0.02, fur, 16));
    add(g, sph(0.024), dark, [0.07, y + 0.26, -0.23]);
    return y + 0.2;
  },
  // 3 Mão - Mèo: ngồi, đuôi quấn chân
  (g) => {
    const T = textures(); const fur = P('#ffffff', { map: T.tabby, roughness: 0.65 }), white = M('#f5f2ec'), pink = M('#f19bb0');
    add(g, sph(0.13), fur, [0, 0.15, -0.02], 0, [1, 1.25, 1.05]);
    add(g, sph(0.09), white, [0, 0.15, 0.06], 0, [1, 1.3, 0.7]);
    [-1, 1].forEach(s => { add(g, cap(0.03, 0.1), fur, [s * 0.05, 0.08, 0.1]); add(g, sph(0.033), white, [s * 0.05, 0.025, 0.12], 0, [1, 0.6, 1.2]); });
    const h = new THREE.Group(); h.position.set(0, 0.38, 0.02); g.add(h);
    add(h, sph(0.1), fur, 0, 0, [1.1, 0.95, 1]);
    add(h, sph(0.045), white, [-0.025, -0.04, 0.075], 0, [1, 0.8, 0.9]); add(h, sph(0.045), white, [0.025, -0.04, 0.075], 0, [1, 0.8, 0.9]);
    add(h, sph(0.015), pink, [0, -0.015, 0.1], 0, [1.3, 0.8, 0.8]);
    eyes(h, 0.045, 0.02, 0.083, 0.02, 0.3, false);
    [-1, 1].forEach(s => {
      add(h, cone(0.045, 0.09, 4), fur, [s * 0.06, 0.1, -0.01], [0, Math.PI / 4, s * -0.25]);
      add(h, cone(0.026, 0.055, 4), pink, [s * 0.06, 0.095, 0.012], [0, Math.PI / 4, s * -0.25]);
      [0.01, -0.01].forEach(dy => add(h, cyl(0.0018, 0.0018, 0.13, 4), M('#ffffff'), [s * 0.08, -0.03 + dy, 0.09], [0, 0, Math.PI / 2 + s * dy * 10]));
    });
    g.add(tube([[0.05, 0.03, -0.13], [0.16, 0.03, -0.05], [0.14, 0.03, 0.08], [0.05, 0.04, 0.15]], 0.025, fur, 24));
    return 0.5;
  },
  // 4 Thìn - Rồng: thân uốn lượn vảy xanh, sừng, râu, bờm lửa
  (g) => {
    const T = textures(); const sc = P('#ffffff', { map: T.dragon, roughness: 0.35, clearcoat: 0.8 }), gold = M('#f2c232', { metalness: 0.6, roughness: 0.3 }), red = M('#e53935');
    const pts = [[0.02, 0.04, -0.18], [0.18, 0.06, -0.06], [0.12, 0.08, 0.14], [-0.12, 0.12, 0.1], [-0.14, 0.2, -0.1], [0.02, 0.3, -0.12], [0.06, 0.4, 0.0], [0.02, 0.45, 0.07]];
    const c = taper(g, pts, 0.035, 0.065, sc, 26);
    for (let k = 1; k < 12; k++) { const t = k / 12, p = c.getPoint(t); add(g, cone(0.018, 0.05, 6), red, [p.x, p.y + 0.055, p.z]); }
    [0.25, 0.65].forEach(t => { const p = c.getPoint(t); [-1, 1].forEach(s => { add(g, cap(0.014, 0.05), sc, [p.x + s * 0.05, p.y - 0.04, p.z], [0, 0, s * 0.6]); add(g, cone(0.012, 0.03, 5), gold, [p.x + s * 0.07, p.y - 0.08, p.z + 0.01], [Math.PI, 0, 0]); }); });
    const h = new THREE.Group(); h.position.set(0.02, 0.48, 0.1); g.add(h);
    add(h, sph(0.08), sc, 0, 0, [0.95, 0.85, 1.1]);
    add(h, sph(0.06), sc, [0, -0.02, 0.08], 0, [1, 0.7, 1.2]);
    add(h, sph(0.045), M('#f5e6a8'), [0, -0.045, 0.08], 0, [1, 0.5, 1.1]);
    nostrils(h, 0.025, 0.0, 0.15, 0.008);
    eyes(h, 0.05, 0.035, 0.055, 0.017, 0.4, true);
    [-1, 1].forEach(s => {
      h.add(tube([[s * 0.04, 0.06, -0.02], [s * 0.07, 0.13, -0.06], [s * 0.06, 0.18, -0.12]], 0.01, gold, 12));
      h.add(tube([[s * 0.03, -0.01, 0.14], [s * 0.1, -0.03, 0.15], [s * 0.16, -0.08, 0.1], [s * 0.18, -0.14, 0.04]], 0.005, gold, 16));
      add(h, cone(0.03, 0.09, 6), red, [s * 0.06, 0.02, -0.07], [-0.9, 0, s * 0.6]);
    });
    add(g, sph(0.035), M('#fff3c4', { emissive: '#ffb300', emissiveIntensity: 0.6, metalness: 0.2 }), [0.12, 0.05, 0.2]);
    g.scale.setScalar(0.85);
    return 0.62 * 0.85;
  },
  // 5 Tỵ - Rắn: cuộn tròn, ngóc đầu, thè lưỡi
  (g) => {
    const T = textures(); const sk = P('#ffffff', { map: T.snake, roughness: 0.3, clearcoat: 0.9 }), belly = M('#e5d68f');
    const pts = []; for (let k = 0; k <= 24; k++) { const a = k / 24 * Math.PI * 4.2, r = 0.17 - k * 0.004; pts.push([Math.cos(a) * r, 0.04 + k * 0.009, Math.sin(a) * r]); }
    pts.push([0.0, 0.32, 0.04], [0.0, 0.4, 0.08]);
    taper(g, pts.reverse(), 0.045, 0.02, sk, 44);
    const h = new THREE.Group(); h.position.set(0, 0.42, 0.1); g.add(h);
    add(h, sph(0.055), sk, 0, 0, [1.1, 0.7, 1.4]);
    add(h, sph(0.04), belly, [0, -0.02, 0.03], 0, [1, 0.5, 1.4]);
    eyes(h, 0.04, 0.015, 0.035, 0.014, 0.6, false);
    const tg = new THREE.Group(); tg.position.set(0, -0.015, 0.08); h.add(tg);
    add(tg, cyl(0.004, 0.004, 0.06, 4), M('#e53935'), [0, 0, 0.03], [Math.PI / 2, 0, 0]);
    [-1, 1].forEach(s => add(tg, cyl(0.003, 0.003, 0.025, 4), M('#e53935'), [s * 0.007, 0, 0.066], [Math.PI / 2, 0, s * 0.5]));
    g.userData.tongue = tg;
    return 0.48;
  },
  // 6 Ngọ - Ngựa: chân cao, bờm, đuôi dài
  (g) => {
    const coat = M('#8b5a2b'), mane = M('#2b1a0e'), hoof = M('#2b2b2b'), blaze = M('#f3ece1');
    const y = quad(g, { body: coat, len: 0.19, r: 0.095, legH: 0.2, legR: 0.026, hoof, bw: 0.055 });
    add(g, cap(0.05, 0.13), coat, [0, y + 0.1, 0.16], [0.55, 0, 0]);
    const h = new THREE.Group(); h.position.set(0, y + 0.2, 0.22); h.rotation.x = 0.5; g.add(h);
    add(h, cap(0.05, 0.12), coat, [0, 0, 0.05], [Math.PI / 2, 0, 0]);
    add(h, sph(0.045), M('#6b4220'), [0, -0.01, 0.13], 0, [1, 0.9, 0.8]);
    add(h, cap(0.012, 0.12), blaze, [0, 0.04, 0.06], [Math.PI / 2 - 0.15, 0, 0], [1, 1, 0.5]);
    nostrils(h, 0.02, 0, 0.17, 0.008);
    eyes(h, 0.045, 0.03, 0.02, 0.016, 0.7, false);
    [-1, 1].forEach(s => add(h, cone(0.02, 0.06, 6), coat, [s * 0.03, 0.065, -0.02], [-0.3, 0, s * 0.2]));
    for (let k = 0; k < 7; k++) add(g, cap(0.018, 0.03), mane, [0, y + 0.06 + k * 0.032, 0.09 + k * 0.022], [0.55, 0, 0], [1.2, 1, 0.7]);
    add(g, cap(0.03, 0.18), mane, [0, y - 0.05, -0.24], [-0.4, 0, 0], [1, 1, 0.6]);
    return y + 0.28;
  },
  // 7 Mùi - Dê: lông trắng, râu, sừng xoắn
  (g) => {
    const wool = M('#f1ece2', { roughness: 0.8 }), face = M('#e4d8c4'), horn = M('#8a7a5c', { roughness: 0.4 }), hoof = M('#3b3b3b');
    const y = quad(g, { body: wool, len: 0.17, r: 0.1, legH: 0.14, legR: 0.026, hoof, bw: 0.06, legMat: face });
    for (let k = 0; k < 8; k++) add(g, sph(0.05), wool, [Math.cos(k) * 0.07, y + 0.05 + (k % 2) * 0.02, -0.12 + k * 0.035]);
    const h = new THREE.Group(); h.position.set(0, y + 0.1, 0.19); g.add(h);
    add(h, sph(0.065), face, 0, 0, [0.9, 1, 1.1]);
    add(h, sph(0.045), face, [0, -0.04, 0.06], 0, [0.9, 0.9, 1.1]);
    nostrils(h, 0.016, -0.04, 0.105, 0.007);
    eyes(h, 0.05, 0.015, 0.04, 0.015, 0.6, false);
    add(h, cone(0.022, 0.08, 8), wool, [0, -0.11, 0.06], [Math.PI, 0, 0]);
    [-1, 1].forEach(s => {
      add(h, cap(0.018, 0.06), face, [s * 0.075, 0.0, 0.0], [0, 0, s * 1.4], [1, 1, 0.5]);
      h.add(tube([[s * 0.03, 0.05, 0], [s * 0.06, 0.12, -0.05], [s * 0.1, 0.1, -0.11], [s * 0.1, 0.03, -0.09]], 0.014, horn, 18));
    });
    add(g, sph(0.035), wool, [0, y + 0.06, -0.2]);
    return y + 0.25;
  },
  // 8 Thân - Khỉ: ngồi, mặt hình tim, đuôi cong
  (g) => {
    const fur = M('#7b4a26'), face = M('#f0c9a0');
    add(g, sph(0.12), fur, [0, 0.16, -0.02], 0, [1, 1.25, 0.95]);
    add(g, sph(0.085), face, [0, 0.15, 0.05], 0, [1, 1.2, 0.6]);
    [-1, 1].forEach(s => {
      add(g, cap(0.032, 0.1), fur, [s * 0.09, 0.05, 0.08], [1.3, 0, 0]);
      add(g, sph(0.03), face, [s * 0.09, 0.03, 0.15], 0, [1, 0.6, 1.2]);
      add(g, cap(0.025, 0.14), fur, [s * 0.12, 0.2, 0.06], [0.6, 0, -s * 0.3]);
    });
    add(g, sph(0.055), M('#ffd54f'), [0, 0.19, 0.12], 0, [0.5, 1.3, 0.5]);       // trái chuối
    add(g, cyl(0.005, 0.008, 0.03), M('#6d4c41'), [0, 0.27, 0.12]);
    const h = new THREE.Group(); h.position.set(0, 0.39, 0.02); g.add(h);
    add(h, sph(0.095), fur, 0, 0, [1.05, 1, 1]);
    add(h, sph(0.05), face, [-0.03, 0.005, 0.06], 0, [1, 1.1, 0.7]); add(h, sph(0.05), face, [0.03, 0.005, 0.06], 0, [1, 1.1, 0.7]);
    add(h, sph(0.05), face, [0, -0.04, 0.07], 0, [1.1, 0.8, 0.8]);
    nostrils(h, 0.012, -0.03, 0.115, 0.006);
    add(h, new THREE.TorusGeometry(0.022, 0.004, 6, 14, Math.PI), M('#5d3a1a'), [0, -0.055, 0.112], [0, 0, Math.PI]);
    eyes(h, 0.03, 0.02, 0.1, 0.016, 0.2, false);
    [-1, 1].forEach(s => { add(h, sph(0.035), fur, [s * 0.1, 0.0, -0.01], 0, [0.6, 1, 1]); add(h, sph(0.024), face, [s * 0.105, 0.0, 0.0], 0, [0.5, 1, 1]); });
    g.add(tube([[0, 0.06, -0.13], [0, 0.1, -0.24], [0.06, 0.25, -0.24], [0.04, 0.32, -0.16], [-0.02, 0.3, -0.15]], 0.016, fur, 24));
    return 0.5;
  },
  // 9 Dậu - Gà trống: mào đỏ, đuôi cong nhiều màu
  (g) => {
    const feather = M('#d9692a'), dark = M('#2f3b2c'), red = M('#e1231f'), yellow = M('#f0b323'), cream = M('#f3e2c0');
    [-1, 1].forEach(s => { add(g, cyl(0.012, 0.012, 0.12), yellow, [s * 0.045, 0.06, 0.0]); [-0.5, 0, 0.5].forEach(a => add(g, cyl(0.006, 0.006, 0.05), yellow, [s * 0.045 + Math.sin(a) * 0.02, 0.005, Math.cos(a) * 0.022], [Math.PI / 2 - 0.1, a, 0])); });
    add(g, sph(0.12), feather, [0, 0.2, -0.01], 0, [0.9, 0.95, 1.2]);
    add(g, sph(0.08), cream, [0, 0.18, 0.06], 0, [0.9, 1, 0.8]);
    [-1, 1].forEach(s => add(g, sph(0.08), M('#a8461d'), [s * 0.085, 0.21, -0.02], 0, [0.35, 0.75, 1.1]));
    const cols = [dark, M('#1f6b4f'), dark, M('#24456b'), dark];
    cols.forEach((m, k) => g.add(tube([[(k - 2) * 0.02, 0.24, -0.1], [(k - 2) * 0.03, 0.4, -0.17], [(k - 2) * 0.035, 0.44, -0.28], [(k - 2) * 0.03, 0.34, -0.32]], 0.016, m, 20)));
    add(g, cap(0.05, 0.08), feather, [0, 0.32, 0.07], [-0.3, 0, 0]);
    const h = new THREE.Group(); h.position.set(0, 0.42, 0.09); g.add(h);
    add(h, sph(0.06), feather, 0, 0, [0.9, 1, 1]);
    add(h, cone(0.022, 0.06, 10), yellow, [0, -0.01, 0.075], [Math.PI / 2, 0, 0]);
    for (let k = 0; k < 5; k++) add(h, sph(0.024), red, [0, 0.06 + Math.sin(k / 4 * Math.PI) * 0.02, -0.04 + k * 0.022]);
    add(h, sph(0.018), red, [0, -0.05, 0.05], 0, [0.8, 1.6, 0.8]);
    eyes(h, 0.045, 0.015, 0.03, 0.012, 0.9, false);
    return 0.54;
  },
  // 10 Tuất - Chó: kiểu Shiba, đuôi cuộn
  (g) => {
    const fur = M('#d98b3a'), cream = M('#f6ead6'), dark = M('#1a1a1a');
    add(g, sph(0.12), fur, [0, 0.15, -0.04], 0, [1, 1.2, 1.15]);
    add(g, sph(0.085), cream, [0, 0.18, 0.05], 0, [1, 1.2, 0.7]);
    [-1, 1].forEach(s => {
      add(g, cap(0.032, 0.13), fur, [s * 0.05, 0.09, 0.08]);
      add(g, sph(0.035), cream, [s * 0.05, 0.025, 0.1], 0, [1, 0.6, 1.3]);
      add(g, sph(0.06), fur, [s * 0.08, 0.06, -0.09], 0, [0.8, 0.8, 1.2]);
    });
    const h = new THREE.Group(); h.position.set(0, 0.38, 0.05); g.add(h);
    add(h, sph(0.095), fur, 0, 0, [1.05, 0.95, 1]);
    add(h, sph(0.055), cream, [0, -0.035, 0.07], 0, [1, 0.8, 1.1]);
    add(h, sph(0.02), dark, [0, -0.015, 0.13], 0, [1.3, 0.9, 0.9]);
    add(h, new THREE.TorusGeometry(0.018, 0.004, 6, 14, Math.PI), dark, [0, -0.05, 0.115], [0, 0, Math.PI]);
    add(h, sph(0.015), M('#f07d93'), [0.005, -0.07, 0.11], 0, [1, 1.3, 0.6]);
    eyes(h, 0.04, 0.02, 0.08, 0.016, 0.3, false);
    [-1, 1].forEach(s => { add(h, cone(0.035, 0.08, 4), fur, [s * 0.05, 0.1, -0.01], [0, Math.PI / 4, s * -0.3]); add(h, cone(0.02, 0.05, 4), cream, [s * 0.05, 0.095, 0.01], [0, Math.PI / 4, s * -0.3]); });
    add(g, new THREE.TorusGeometry(0.045, 0.022, 10, 20, Math.PI * 1.6), fur, [0, 0.24, -0.17], [0.3, Math.PI / 2, 0]);
    add(g, new THREE.TorusGeometry(0.082, 0.012, 8, 24), M('#c62828'), [0, 0.31, 0.04], [Math.PI / 2 - 0.2, 0, 0]);
    add(g, cyl(0.02, 0.02, 0.008, 14), M('#f7c325', { metalness: 0.3, roughness: 0.3, emissive: '#7a5200', emissiveIntensity: 0.5 }), [0, 0.27, 0.12], [Math.PI / 2 - 0.2, 0, 0]);
    return 0.52;
  },
  // 11 Hợi - Lợn: hồng, mõm tròn, đuôi xoắn
  (g) => {
    const skin = M('#f3a5b5'), dark = M('#c46a7c');
    const y = quad(g, { body: skin, len: 0.14, r: 0.14, legH: 0.08, legR: 0.03, hoof: dark, bw: 0.075, bodyScale: [1, 0.95, 1] });
    const h = new THREE.Group(); h.position.set(0, y + 0.04, 0.2); g.add(h);
    add(h, sph(0.1), skin, 0, 0, [1.05, 1, 0.95]);
    add(h, cyl(0.045, 0.05, 0.05, 20), skin, [0, -0.02, 0.1], [Math.PI / 2, 0, 0]);
    add(h, cyl(0.042, 0.042, 0.005, 20), M('#f7c0cb'), [0, -0.02, 0.126], [Math.PI / 2, 0, 0]);
    nostrils(h, 0.015, -0.02, 0.13, 0.009);
    eyes(h, 0.045, 0.035, 0.08, 0.015, 0.3, false);
    [-1, 1].forEach(s => add(h, cone(0.045, 0.08, 10), skin, [s * 0.07, 0.08, 0.0], [0.6, 0, s * -0.6], [1, 1, 0.45]));
    const tl = []; for (let k = 0; k <= 16; k++) { const a = k / 16 * Math.PI * 3; tl.push([Math.cos(a) * 0.02, y + 0.06 + k * 0.004, -0.2 + Math.sin(a) * 0.02 - k * 0.002]); }
    g.add(tube(tl, 0.007, skin, 30));
    return y + 0.2;
  },
];

// Tạo tượng con giáp (cao khoảng 0.5–0.6). userData.top = độ cao đỉnh đầu
export function makeFigure(z) {
  const g = new THREE.Group();
  const top = (BUILD[z] || BUILD[0])(g);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.userData.top = top;
  // tìm vị trí đỉnh đầu (để đội mũ, phụ kiện)
  g.updateMatrixWorld(true);
  const v = new THREE.Vector3(), hb = new THREE.Box3();
  let maxY = -1;
  const pts = [];
  g.traverse(o => { if (!o.isMesh) return; const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i += 3) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); pts.push(v.clone()); if (v.y > maxY) maxY = v.y; } });
  pts.forEach(p => { if (p.y > maxY - 0.12) hb.expandByPoint(p); });
  const c = hb.getCenter(new THREE.Vector3());
  g.userData.head = new THREE.Vector3(c.x, maxY, c.z);
  return g;
}
