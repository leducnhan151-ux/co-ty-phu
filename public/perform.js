// Màn diễn của người đòi nợ: 4 nhân vật × 4 mức (Lố, Rất lố, Siêu lố, Cực kỳ lố).
// Mỗi màn dài 5 giây, diễn liền 2 lần. Chỉ để vui.
import * as THREE from 'three';
import { makeCollector, emojiTexture, textSprite, mat, HALF } from './board3d.js';

const CYCLE = 5, REPS = 2;
const emojiCache = new Map();
const emojiTex = e => { if (!emojiCache.has(e)) emojiCache.set(e, emojiTexture(e)); return emojiCache.get(e); };
const ease = x => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

// ---------- Tiện ích ----------
function add(B, P, obj) { B.scene.add(obj); P.objs.push(obj); return obj; }
function once(P, id, fn) { if (!P.fired.has(id)) { P.fired.add(id); fn(); } }
function sfx(B, name) { B.onSfx(name); }
function emojiSprite(e, size = 0.4) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTex(e), transparent: true, depthWrite: false }));
  s.scale.set(size, size, size);
  return s;
}
// Chữ to bật lên rồi bay mất
function pop(B, text, color, pos, size = 0.75) {
  const sp = textSprite(text, color);
  sp.scale.multiplyScalar(size);
  B.addFloater(sp, { from: pos.clone(), dur: 1.3, rise: 0.9 });
}
function floatEmoji(B, e, pos, size = 0.4, rise = 1.2, dur = 1.5) {
  const sp = emojiSprite(e, size); sp.renderOrder = 11;
  B.addFloater(sp, { from: pos.clone(), dur, rise });
}
// Hạt có vận tốc và trọng lực (nước mắt, giấy nợ, pháo giấy, mảnh áo)
function particle(B, obj, pos, vel, { g = 6, life = 1, spin = 0 } = {}) {
  obj.position.copy(pos);
  B.scene.add(obj);
  B.perfParts.push({ obj, v: vel.clone(), g, life, max: life, spin });
}
export function updatePerfParts(B, dt) {
  B.perfParts = B.perfParts.filter(p => {
    p.life -= dt;
    p.v.y -= p.g * dt;
    p.obj.position.addScaledVector(p.v, dt);
    if (p.spin) { if (p.obj.isSprite) p.obj.material.rotation += p.spin * dt; else p.obj.rotation.z += p.spin * dt; }
    if (p.obj.position.y < 0.02) { p.obj.position.y = 0.02; p.v.set(0, 0, 0); p.g = 0; }
    if (p.obj.isSprite) p.obj.material.opacity = Math.min(1, p.life / (p.max * 0.3));
    if (p.life <= 0) { B.scene.remove(p.obj); return false; }
    return true;
  });
}
const dropGeo = new THREE.SphereGeometry(0.03, 8, 6);
const dropMat = new THREE.MeshBasicMaterial({ color: '#4fc3f7', transparent: true });

function pose(u, { aL = 0, aR = 0, zL = 0.15, zR = -0.15, lL = 0, lR = 0 } = {}) {
  u.armL.rotation.x = aL; u.armR.rotation.x = aR; u.armL.rotation.z = zL; u.armR.rotation.z = zR;
  u.legL.rotation.x = lL; u.legR.rotation.x = lR;
}
function face(g, target, k = 1) {
  const d = target.clone().sub(g.position);
  if (d.x * d.x + d.z * d.z < 1e-4) return;
  const yaw = Math.atan2(d.x, d.z);
  let dy = yaw - g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  g.rotation.y += dy * k;
}
// Đi bộ tới chỗ, xong thì đứng quay mặt về con nợ. Trả về true nếu đã tới
function walkTo(g, target, pawn, dt, time, speed = 1.6) {
  const d = target.clone().setY(0).sub(g.position.clone().setY(0));
  const len = d.length();
  if (len > 0.03) {
    g.position.addScaledVector(d.normalize(), Math.min(len, speed * dt));
    face(g, target.clone().setY(g.position.y), Math.min(1, dt * 12));
    const sw = Math.sin(time * 14) * 0.8;
    pose(g.userData, { aL: -sw * 0.8, aR: sw * 0.8, lL: sw, lR: -sw });
    g.position.y = Math.abs(Math.sin(time * 14)) * 0.05;
    return false;
  }
  face(g, pawn, Math.min(1, dt * 8));
  return true;
}
// Người phụ (đàn em, mẹ, hàng xóm, họ hàng)
function person(B, P, key, from, scale = 1.25, hideProps = false) {
  const g = makeCollector(key);
  g.scale.setScalar(g.userData.size * scale / 1.3);
  if (hideProps) g.userData.props.forEach(o => { o.visible = false; });
  g.position.copy(from);
  return add(B, P, g);
}
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function bannerMesh(text, w = 1.6, h = 0.34, bg = '#c62828', fg = '#fff59d') {
  const tex = canvasTex(640, 136, (x, W, H) => {
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    x.strokeStyle = '#fff'; x.lineWidth = 6; x.strokeRect(6, 6, W - 12, H - 12);
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    let size = 64; x.font = `900 ${size}px system-ui,Arial,sans-serif`;
    while (x.measureText(text).width > W - 40 && size > 20) { size -= 4; x.font = `900 ${size}px system-ui,Arial,sans-serif`; }
    x.fillText(text, W / 2, H / 2 + 3);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
}
function wheel(r = 0.12) {
  const w = new THREE.Mesh(new THREE.TorusGeometry(r, 0.025, 8, 20), mat('#212121'));
  return w;
}

// ---------- Vòng đời màn diễn ----------
export function startPerf(B, k, key, level) {
  if (k.perf) endPerf(B, k);
  k.perf = { key, level, t: 0, start: performance.now(), objs: [], fired: new Set(), st: {} };
}

export function endPerf(B, k) {
  const P = k.perf; if (!P) return;
  P.objs.forEach(o => { if (o.parent) o.parent.remove(o); });
  const g = k.group, u = g.userData;
  g.rotation.x = 0; g.rotation.z = 0; g.position.y = 0;
  u.head.rotation.set(0, 0, 0); u.head.scale.set(1, 1, 1);
  u.body.scale.set(1, 1, 1);
  if (P.st.shirt) u.body.material.color.copy(P.st.shirt);
  u.props.forEach(o => { o.visible = true; });
  pose(u);
  k.perf = null;
}

export function runPerf(B, k, tk, pawn, dt, time) {
  const P = k.perf;
  P.t = (performance.now() - P.start) / 1000;   // theo giờ thật: máy chậm vẫn diễn đúng ~10 giây
  if (P.t >= CYCLE * REPS) { endPerf(B, k); return; }
  const c = P.t % CYCLE, rep = Math.floor(P.t / CYCLE);
  const g = k.group, u = g.userData;
  const D = new THREE.Vector3(-pawn.x, 0, -pawn.z).normalize();     // từ con nợ hướng vào giữa bàn
  const S = new THREE.Vector3(D.z, 0, -D.x);                          // ngang
  const ctx = { B, k, tk, P, c, rep, g, u, pawn, D, S, dt, time, t: time + k.phase };
  g.rotation.x = 0; g.rotation.z = 0; g.position.y = 0; u.head.rotation.set(0, 0, 0); u.head.scale.set(1, 1, 1);
  const fn = PERFS[P.key] && PERFS[P.key][P.level];
  if (fn) fn(ctx);
}
const head = (g) => g.position.clone().add(new THREE.Vector3(0, 1.15 * g.scale.y / 1.3, 0));
const near = (cx, spot, speed = 5) => { cx.g.position.lerp(spot.clone().setY(cx.g.position.y), 1 - Math.exp(-cx.dt * speed)); };

// ---------- 16 màn diễn ----------
const PERFS = {
  // Anh Ba Đầu Trọc
  ba: [
    // Lố: khoanh tay trừng mắt, bẻ khớp tay rắc rắc, kính đen lóe sáng
    cx => {
      const { B, P, c, rep, g, u, pawn, D, t } = cx;
      near(cx, pawn.clone().addScaledVector(D, 0.6)); face(g, pawn, 0.3);
      const crack = [0.6, 1.9, 3.2].find(x => c > x && c < x + 0.5);
      if (crack != null) pose(u, { aL: -1.5, aR: -1.5, zL: -0.45 + Math.sin(t * 40) * 0.15, zR: 0.45 - Math.sin(t * 40) * 0.15 });
      else pose(u, { aL: -1.3, aR: -1.3, zL: -0.7, zR: 0.7 });
      [0.6, 1.9, 3.2].forEach((x, i) => { if (c > x) once(P, `${rep}c${i}`, () => { pop(B, 'RẮC!', '#ffffff', head(g)); sfx(B, 'crack'); }); });
      if (c > 4) once(P, `${rep}s`, () => floatEmoji(B, '✨', head(g).add(new THREE.Vector3(0, -0.15, 0)), 0.5, 0.3, 0.8));
      u.head.rotation.x = c > 4 ? -0.2 : 0;
    },
    // Rất lố: gồng cơ, xé áo ba lỗ, khoe hình xăm chữ NỢ
    cx => {
      const { B, P, c, rep, g, u, pawn, D, t } = cx;
      near(cx, pawn.clone().addScaledVector(D, 0.65)); face(g, pawn, 0.3);
      if (!P.st.tattoo) {
        P.st.shirt = u.body.material.color.clone();
        const tex = canvasTex(128, 128, (x) => { x.fillStyle = '#1a237e'; x.font = '900 70px system-ui,Arial'; x.textAlign = 'center'; x.fillText('NỢ', 64, 88); x.strokeStyle = '#1a237e'; x.lineWidth = 5; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.stroke(); });
        const tat = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
        tat.position.set(0, 0.48, 0.152); tat.visible = false; g.add(tat); P.objs.push(tat); P.st.tattoo = tat;
      }
      const flex = c < 1.3 ? c / 1.3 : 1;
      u.body.scale.set(1 + flex * 0.35 + Math.sin(t * 30) * 0.03 * (c < 1.3), 1, 1 + flex * 0.2);
      if (c > 1.3) once(P, `${rep}rip`, () => {
        u.body.material.color.set('#f1c27d'); P.st.tattoo.visible = true;
        pop(B, 'XOẠC!', '#ff7043', head(g)); sfx(B, 'splat');
        for (let i = 0; i < 10; i++) particle(B, new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.01), mat('#212121')),
          g.position.clone().add(new THREE.Vector3(0, 0.6, 0)), new THREE.Vector3((Math.random() - 0.5) * 3, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 3), { g: 5, life: 1.4, spin: 8 });
      });
      if (c < 1.3) pose(u, { aL: -0.2, aR: -0.2, zL: 0.9, zR: -0.9 });
      else pose(u, { aL: -0.3, aR: -0.3, zL: 2.3 + Math.sin(t * 6) * 0.25, zR: -2.3 - Math.sin(t * 6) * 0.25 });   // khoe cơ hai tay
      if (c > 2 && c < 4.6) once(P, `${rep}m${Math.floor(c * 2)}`, () => floatEmoji(B, '💪', head(g), 0.4));
    },
    // Siêu lố: gọi 2 đàn em trọc đầu tới vây quanh, cả ba đấm tay vào lòng bàn tay
    cx => {
      const { B, P, c, rep, g, u, pawn, D, S, dt, t, time } = cx;
      if (!P.st.men) P.st.men = [-1, 1].map(sd => person(B, P, 'ba', pawn.clone().addScaledVector(S, sd * 3.5).addScaledVector(D, 1.5), 1.15));
      near(cx, pawn.clone().addScaledVector(D, 0.65)); face(g, pawn, 0.3);
      const slots = [-1, 1].map(sd => pawn.clone().addScaledVector(S, sd * 0.62).addScaledVector(D, 0.2));
      const all = [g, ...P.st.men];
      const ready = P.st.men.map((m, i) => walkTo(m, slots[i], pawn, dt, time));
      if (c < 0.3 && rep === 0) once(P, 'call', () => { pop(B, 'TỤI BÂY ĐÂU!', '#ffeb3b', head(g)); sfx(B, 'alo'); });
      all.forEach((m, i) => {
        if (i > 0 && !ready[i - 1]) return;
        const beat = Math.sin(t * 9 + i);
        pose(m.userData, { aL: -1.5, aR: -1.5 - beat * 0.5, zL: -0.35, zR: 0.35 });
        m.userData.head.rotation.z = beat * 0.08;
      });
      if (ready.every(Boolean)) {
        const b = Math.floor(c / 0.7);
        once(P, `${rep}b${b}`, () => { if (b % 2 === 0) { pop(B, 'BỐP!', '#ff5252', pawn.clone().setY(1.1).addScaledVector(D, 0.3), 0.6); sfx(B, 'bop'); } });
      }
    },
    // Cực kỳ lố: cưỡi xe máy độ chạy vòng quanh bàn, bấm còi, xả khói, kéo băng rôn
    cx => {
      const { B, P, c, rep, g, u, t } = cx;
      if (!P.st.bike) {
        const m = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.55), mat('#e53935', { metalness: 0.4, roughness: 0.3 })); body.position.y = 0.2; m.add(body);
        const w1 = wheel(), w2 = wheel(); w1.rotation.y = w2.rotation.y = Math.PI / 2; w1.position.set(0, 0.12, 0.3); w2.position.set(0, 0.12, -0.3); m.add(w1, w2);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.03, 0.03), mat('#bdbdbd', { metalness: 0.8 })); bar.position.set(0, 0.42, 0.22); m.add(bar);
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.25, 8), mat('#9e9e9e', { metalness: 0.9 })); pipe.rotation.x = Math.PI / 2; pipe.position.set(0.1, 0.12, -0.35); m.add(pipe);
        m.traverse(o => { if (o.isMesh) o.castShadow = true; });
        P.st.bike = add(B, P, m); P.st.wheels = [w1, w2];
        P.st.banner = add(B, P, bannerMesh('TRẢ NỢ ĐI!!!'));
        P.st.home = g.position.clone();
      }
      const e = HALF + 0.55;
      const lap = ((c / CYCLE) + 0.125) % 1 * 4, side = Math.floor(lap), f = lap - side;
      const pts = [[e, e], [-e, e], [-e, -e], [e, -e]];
      const [x0, z0] = pts[side], [x1, z1] = pts[(side + 1) % 4];
      const pos = new THREE.Vector3(x0 + (x1 - x0) * f, 0, z0 + (z1 - z0) * f);
      const yaw = Math.atan2(x1 - x0, z1 - z0);
      const m = P.st.bike;
      m.position.copy(pos); m.position.y = Math.abs(Math.sin(t * 20)) * 0.03; m.rotation.y = yaw; m.rotation.z = Math.sin(t * 3) * 0.05;
      P.st.wheels.forEach(w => { w.rotation.x += cx.dt * 25; });
      g.position.copy(pos).setY(0.18 + m.position.y); g.rotation.y = yaw;
      pose(u, { aL: -1.4, aR: -1.4 + Math.sin(t * 8) * (c % 2.5 < 0.6 ? 0.8 : 0), zL: 0.35, zR: -0.35, lL: -1.4, lR: -1.4 });
      const dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      P.st.banner.position.copy(pos).addScaledVector(dir, -1.25).setY(0.42 + Math.sin(t * 10) * 0.04);
      P.st.banner.rotation.set(0, yaw - Math.PI / 2, Math.sin(t * 7) * 0.06);
      const puff = Math.floor(P.t / 0.12);
      once(P, `p${puff}`, () => floatEmoji(B, '💨', pos.clone().addScaledVector(dir, -0.45).setY(0.2), 0.3, 0.5, 0.9));
      [0.2, 2.6].forEach((x, i) => { if (c > x) once(P, `${rep}h${i}`, () => { sfx(B, 'horn'); pop(B, 'BIN BIN!', '#ffeb3b', pos.clone().setY(1.2), 0.6); }); });
    },
  ],

  // Cô Tư Bán Cá
  tu: [
    // Lố: bắc loa la làng
    cx => {
      const { B, P, c, rep, g, u, pawn, D, t } = cx;
      near(cx, pawn.clone().addScaledVector(D, 0.65)); face(g, pawn, 0.3);
      pose(u, { aL: -0.3, aR: -1.55 + Math.sin(t * 12) * 0.08, zL: 0.6, zR: 0.35 });
      u.body.rotation.x = 0; g.rotation.x = Math.sin(t * 6) * 0.06;
      [0.3, 1.8, 3.3].forEach((x, i) => { if (c > x) once(P, `${rep}a${i}`, () => { pop(B, 'ALÔ ALÔ!', '#ffeb3b', head(g).addScaledVector(D, -0.3)); sfx(B, 'alo'); floatEmoji(B, '📢', head(g), 0.4, 0.8); }); });
    },
    // Rất lố: ném cá dính lên đầu con nợ
    cx => {
      const { B, P, c, rep, g, u, tk, pawn, D, dt, t } = cx;
      near(cx, pawn.clone().addScaledVector(D, 1.0)); face(g, pawn, 0.3);
      if (c < 0.9) pose(u, { aL: -0.4, aR: 1.2 * ease(c / 0.9), zL: 0.3 });
      else if (c < 1.3) pose(u, { aL: -0.4, aR: -2.4, zL: 0.3 });
      else pose(u, { aL: -0.3, aR: -0.3, zL: 0.7, zR: -0.7 });   // chống nạnh cười
      if (c > 0.9) once(P, `${rep}throw`, () => {
        const fish = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), mat('#90a4ae', { metalness: 0.5, roughness: 0.3 }));
        fish.scale.set(0.6, 0.6, 2.2);
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.1, 4), mat('#78909c')); tail.position.z = -0.17; tail.rotation.x = -Math.PI / 2; fish.add(tail);
        add(B, P, fish);
        (P.st.fish = P.st.fish || []).push({ fish, t: 0, from: g.position.clone().setY(1.0), stuck: false, off: rep });
        sfx(B, 'alo');
      });
      (P.st.fish || []).forEach(f => {
        if (!f.stuck) {
          f.t += dt / 0.6;
          const to = tk.group.position.clone().setY(0.8);
          f.fish.position.lerpVectors(f.from, to, Math.min(1, f.t)); f.fish.position.y += Math.sin(Math.min(1, f.t) * Math.PI) * 0.8;
          f.fish.rotation.x += dt * 14;
          if (f.t >= 1) {
            f.stuck = true; f.fish.rotation.set(0, f.off ? 1.2 : -0.4, f.off ? 0.5 : -0.3);
            pop(B, 'BẸP!', '#81d4fa', to.clone().setY(1.3)); sfx(B, 'splat');
            for (let i = 0; i < 8; i++) particle(B, new THREE.Mesh(dropGeo, dropMat), to, new THREE.Vector3((Math.random() - 0.5) * 2, 1.5 + Math.random(), (Math.random() - 0.5) * 2), { life: 0.8 });
          }
        } else f.fish.position.copy(tk.group.position).add(new THREE.Vector3(f.off ? 0.08 : -0.05, 0.78 + f.off * 0.1, 0));
      });
      if (c > 2 && c < 4) once(P, `${rep}lol`, () => floatEmoji(B, '🤣', head(g), 0.45));
    },
    // Siêu lố: bày sạp cá trước mặt con nợ, rao nợ tươi, mùi bốc lên
    cx => {
      const { B, P, c, rep, g, u, pawn, D, S, t } = cx;
      if (!P.st.stall) {
        const s = new THREE.Group();
        const top = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.38), mat('#8d6e63')); top.position.y = 0.32; s.add(top);
        for (const [x, z] of [[0.27, 0.15], [-0.27, 0.15], [0.27, -0.15], [-0.27, -0.15]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.32, 0.04), mat('#5d4037')); l.position.set(x, 0.16, z); s.add(l); }
        const tarp = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.012, 0.36), mat('#29b6f6')); tarp.position.y = 0.35; s.add(tarp);
        ['#90a4ae', '#ffab91', '#b0bec5', '#ef9a9a'].forEach((col, i) => { const f = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), mat(col, { metalness: 0.3 })); f.scale.set(2.2, 0.6, 0.7); f.position.set(-0.2 + i * 0.13, 0.39, (i % 2 ? 0.07 : -0.07)); f.rotation.y = i * 0.6; s.add(f); });
        const sign = bannerMesh('NỢ TƯƠI', 0.5, 0.16, '#2e7d32', '#fff'); sign.position.set(0, 0.62, 0); s.add(sign);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6), mat('#5d4037')); pole.position.set(0, 0.48, 0); s.add(pole);
        s.traverse(o => { if (o.isMesh) o.castShadow = true; });
        s.position.copy(pawn).addScaledVector(D, 0.62); s.lookAt(pawn.clone());
        P.st.stall = add(B, P, s);
        P.st.spot = pawn.clone().addScaledVector(D, 1.0);
      }
      near(cx, P.st.spot); face(g, pawn, 0.3);
      pose(u, { aL: -0.6 + Math.sin(t * 5) * 0.3, aR: -2.3 + Math.sin(t * 8) * 0.4, zL: 0.4, zR: -0.2 });
      g.position.y = Math.abs(Math.sin(t * 5)) * 0.05;
      [0.4, 2.2, 3.9].forEach((x, i) => { if (c > x) once(P, `${rep}r${i}`, () => { pop(B, i === 1 ? 'AI MUA NỢ HÔNG!' : 'NỢ TƯƠI ĐÂY!', '#c6ff00', head(g)); sfx(B, 'alo'); }); });
      once(P, `s${Math.floor(P.t / 0.25)}`, () => {
        const sp = emojiSprite('💨', 0.35); sp.material.color.set('#9ccc65');
        B.addFloater(sp, { from: P.st.stall.position.clone().setY(0.45).addScaledVector(S, (Math.random() - 0.5) * 0.5), dur: 1.6, rise: 0.9 });
      });
      if (c > 2.5) once(P, `${rep}sick`, () => floatEmoji(B, '🤢', pawn.clone().setY(1.0), 0.5));
    },
    // Cực kỳ lố: livestream bóc phốt bằng điện thoại khổng lồ, tim bay khắp nơi
    cx => {
      const { B, P, c, rep, g, u, pawn, D, S, t } = cx;
      if (!P.st.phone) {
        const ph = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.58, 0.04), mat('#212121', { metalness: 0.5, roughness: 0.3 })); ph.add(body);
        const tex = canvasTex(160, 290, (x, W, H) => {
          const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#ff8a65'); gr.addColorStop(1, '#8e24aa'); x.fillStyle = gr; x.fillRect(0, 0, W, H);
          x.fillStyle = '#e53935'; x.fillRect(8, 10, 72, 30); x.fillStyle = '#fff'; x.font = '900 22px system-ui,Arial'; x.fillText('● LIVE', 12, 33);
          x.font = '900 26px system-ui,Arial'; x.textAlign = 'center'; x.fillText('BÓC', W / 2, 130); x.fillText('PHỐT', W / 2, 162); x.font = '50px system-ui'; x.fillText('😱', W / 2, 230);
        });
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.52), new THREE.MeshBasicMaterial({ map: tex })); scr.position.z = 0.022; ph.add(scr);
        const scr2 = scr.clone(); scr2.rotation.y = Math.PI; scr2.position.z = -0.022; ph.add(scr2);
        ph.position.set(0, -0.62, 0.05); ph.rotation.x = Math.PI / 2;
        const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.35, 6), mat('#bdbdbd', { metalness: 0.8 })); stick.position.set(0, -0.32, 0);
        u.armR.add(stick, ph); P.objs.push(stick, ph); P.st.phone = ph;
        if (u.horn) u.horn.visible = false;
        sfx(B, 'ring');
      }
      near(cx, pawn.clone().addScaledVector(D, 0.75).addScaledVector(S, Math.sin(t * 1.5) * 0.3));
      face(g, pawn, 0.2);
      pose(u, { aL: -0.4 + Math.sin(t * 6) * 0.6, aR: -2.6 + Math.sin(t * 2) * 0.1, zL: 0.6, zR: 0.1, lL: Math.max(0, Math.sin(t * 6)) * -0.5, lR: Math.max(0, -Math.sin(t * 6)) * -0.5 });
      g.position.y = Math.abs(Math.sin(t * 6)) * 0.08;
      once(P, `h${Math.floor(P.t / 0.18)}`, () => floatEmoji(B, ['❤️', '😂', '👍', '❤️', '😮', '🔥'][Math.floor(Math.random() * 6)],
        pawn.clone().addScaledVector(S, (Math.random() - 0.5) * 1.6).addScaledVector(D, Math.random() * 0.8).setY(0.6 + Math.random() * 0.5), 0.32, 1.4, 1.8));
      if (c > 0.3) once(P, `${rep}live`, () => pop(B, '🔴 LIVE', '#ff5252', head(g)));
    },
  ],

  // Bà Sáu Cho Vay
  sau: [
    // Lố: lắc đầu chép miệng, bấm đốt ngón tay tính lãi
    cx => {
      const { B, P, c, rep, g, u, pawn, D, t } = cx;
      near(cx, pawn.clone().addScaledVector(D, 0.6)); face(g, pawn, 0.3);
      u.head.rotation.y = Math.sin(t * 7) * 0.45;
      pose(u, { aL: -0.5, aR: -1.9 + Math.sin(t * 14) * 0.12, zL: 0.5, zR: 0.1 });
      const nums = ['+10%', '+20%', 'LÃI MẸ', 'LÃI CON', '+50%', 'LÃI CHÁU', 'x2'];
      const b = Math.floor(c / 0.7);
      if (b < 7) once(P, `${rep}n${b}`, () => { pop(B, nums[b], ['#ffeb3b', '#ff7043', '#ef5350'][b % 3], head(g).addScaledVector(cx.S, (b % 2 - 0.5) * 0.5), 0.55); sfx(B, 'bid'); });
    },
    // Rất lố: rút dép tổ ong gõ đầu con nợ
    cx => {
      const { B, P, c, rep, g, u, tk, pawn, D, t } = cx;
      if (!P.st.dep) {
        const d = new THREE.Group();
        const sole = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, 0.2), mat('#fdd835')); d.add(sole);
        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 12, Math.PI), mat('#1e88e5')); strap.position.set(0, 0.012, 0.03); strap.rotation.y = Math.PI / 2; d.add(strap);
        d.position.set(0, -0.3, 0.1); d.rotation.x = Math.PI / 2;
        u.armR.add(d); P.objs.push(d); P.st.dep = d;
        if (u.bill) u.bill.visible = false;
      }
      near(cx, pawn.clone().addScaledVector(D, 0.42)); face(g, pawn, 0.4);
      const per = 0.9, ph = (c % per) / per;
      const aR = ph < 0.6 ? -1.0 - 1.9 * ease(ph / 0.6) : -2.9 + 2.1 * ease((ph - 0.6) / 0.4 * 2);
      pose(u, { aL: -0.4, aR, zL: 0.5, zR: -0.1 });
      const hit = Math.floor(c / per);
      if (ph > 0.75 && hit < 5) once(P, `${rep}k${hit}`, () => {
        tk.bonkUntil = performance.now() + 260;
        pop(B, 'BỘP!', '#ffca28', tk.group.position.clone().setY(1.0), 0.65); sfx(B, 'bop');
        if (hit % 2) floatEmoji(B, '💫', tk.group.position.clone().setY(0.8), 0.4, 0.4, 1);
      });
      u.head.rotation.z = Math.sin(t * 4) * 0.1;
    },
    // Siêu lố: đạp xe chở bàn tính khổng lồ chạy vòng quanh con nợ
    cx => {
      const { B, P, c, rep, g, u, pawn, dt, t } = cx;
      if (!P.st.bike) {
        const m = new THREE.Group();
        const w1 = wheel(0.13), w2 = wheel(0.13); w1.rotation.y = w2.rotation.y = Math.PI / 2; w1.position.set(0, 0.13, 0.26); w2.position.set(0, 0.13, -0.26); m.add(w1, w2);
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.5), mat('#43a047')); frame.position.y = 0.26; m.add(frame);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.03), mat('#43a047')); post.position.set(0, 0.2, 0.24); m.add(post);
        // bàn tính trên yên sau
        const ab = new THREE.Group(); ab.position.set(0, 0.5, -0.28);
        const fr = mat('#6d4c41');
        for (const y of [-0.16, 0.16]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.04), fr); b.position.y = y; ab.add(b); }
        for (const x of [-0.25, 0.25]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 0.04), fr); b.position.x = x; ab.add(b); }
        const beads = [];
        for (let r = 0; r < 4; r++) {
          const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.48, 4), mat('#bdbdbd')); rod.rotation.z = Math.PI / 2; rod.position.y = -0.11 + r * 0.075; ab.add(rod);
          for (let k = 0; k < 4; k++) { const bd = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), mat(['#e53935', '#fdd835', '#43a047', '#1e88e5'][r])); bd.scale.x = 1.4; bd.position.y = rod.position.y; bd.userData = { r, k }; ab.add(bd); beads.push(bd); }
        }
        m.add(ab);
        m.traverse(o => { if (o.isMesh) o.castShadow = true; });
        P.st.bike = add(B, P, m); P.st.wheels = [w1, w2]; P.st.beads = beads;
      }
      const a = t * 2.4, r = 0.95;
      const pos = pawn.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
      const dir = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
      const yaw = Math.atan2(dir.x, dir.z);
      const m = P.st.bike; m.position.copy(pos); m.rotation.y = yaw; m.rotation.z = -0.12;
      P.st.wheels.forEach(w => { w.rotation.x += dt * 20; });
      P.st.beads.forEach(bd => { bd.position.x = -0.18 + bd.userData.k * 0.06 + (Math.sin(t * 9 + bd.userData.r * 1.7 + bd.userData.k) > 0.3 ? 0.13 : 0); });
      g.position.copy(pos).setY(0.12); g.rotation.y = yaw; g.rotation.z = -0.12;
      const ped = Math.sin(t * 16);
      pose(u, { aL: -1.3, aR: -1.3, zL: 0.3, zR: -0.3, lL: -1.2 + ped * 0.5, lR: -1.2 - ped * 0.5 });
      const b = Math.floor(c / 0.6);
      once(P, `${rep}n${b}`, () => pop(B, ['+1%', '+2%', '+5%', 'LẠCH CẠCH', '+10%', '+20%', 'x2', '+99%', '!!!'][b % 9], ['#ffeb3b', '#ff7043', '#ef5350'][b % 3], pos.clone().setY(1.2), 0.5));
      [0.5, 2.7].forEach((x, i) => { if (c > x) once(P, `${rep}bell${i}`, () => sfx(B, 'ring')); });
    },
    // Cực kỳ lố: ngồi bệt ăn vạ, 3 bà hàng xóm kéo tới chỉ trỏ, mưa giấy nợ
    cx => {
      const { B, P, c, rep, g, u, pawn, D, S, dt, t, time } = cx;
      if (!P.st.nb) P.st.nb = [0, 1, 2].map(i => person(B, P, 'sau', pawn.clone().addScaledVector(D, 3.5).addScaledVector(S, (i - 1) * 2.5), 1.05, true));
      near(cx, pawn.clone().addScaledVector(D, 0.55)); face(g, pawn, 0.3);
      g.position.y = -0.27;
      pose(u, { aL: -2.4 + Math.sin(t * 13) * 0.7, aR: -2.4 + Math.sin(t * 13 + 2) * 0.7, zL: 0.5, zR: -0.5, lL: -1.5 + Math.sin(t * 10) * 0.3, lR: -1.5 - Math.sin(t * 10) * 0.3 });
      u.head.rotation.z = Math.sin(t * 6) * 0.25;
      const slots = [-1, 0, 1].map(i => pawn.clone().addScaledVector(D, i === 0 ? 1.05 : 0.6).addScaledVector(S, i * 0.75));
      P.st.nb.forEach((m, i) => {
        if (walkTo(m, slots[i], pawn, dt, time, 1.8)) {
          pose(m.userData, { aL: -0.3, aR: -1.6 + Math.sin(t * 10 + i) * 0.15, zL: 0.5, zR: 0.05 });   // chỉ trỏ
          m.userData.head.rotation.y = Math.sin(t * 5 + i) * 0.4;
        }
      });
      if (c > 0.2) once(P, `${rep}cry`, () => { pop(B, 'TRỜI ƠI BÀ CON ƠI!', '#ffeb3b', head(g).setY(0.9)); sfx(B, 'cry'); });
      if (c > 2.4) once(P, `${rep}nb`, () => pop(B, 'CHẬC CHẬC!', '#ffffff', pawn.clone().setY(1.4).addScaledVector(D, 0.8), 0.6));
      once(P, `e${Math.floor(P.t / 0.5)}`, () => floatEmoji(B, '😭', head(g).setY(0.75), 0.32, 0.6, 1));
      once(P, `p${Math.floor(P.t / 0.1)}`, () => {
        const sp = emojiSprite('🧾', 0.22);
        particle(B, sp, pawn.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.4, 2.6, (Math.random() - 0.5) * 2.4)), new THREE.Vector3((Math.random() - 0.5) * 0.4, -0.6, (Math.random() - 0.5) * 0.4), { g: 0.6, life: 3.2, spin: 2 });
      });
    },
  ],

  // Bé Bi
  bi: [
    // Lố: dậm chân, phồng má
    cx => {
      const { B, P, c, rep, g, u, pawn, D, t } = cx;
      near(cx, pawn.clone().addScaledVector(D, 0.5)); face(g, pawn, 0.3);
      const st = Math.sin(t * 12);
      pose(u, { aL: 0, aR: 0, zL: 0.45, zR: -0.45, lL: Math.max(0, st) * -0.9, lR: Math.max(0, -st) * -0.9 });
      g.position.y = Math.abs(st) * 0.04;
      u.head.scale.set(1 + Math.abs(Math.sin(t * 5)) * 0.3, 1, 1);
      const b = Math.floor(c / 1.1);
      once(P, `${rep}h${b}`, () => { pop(B, 'HỨ!', '#ff8a80', head(g), 0.6); sfx(B, 'bop'); floatEmoji(B, '😤', head(g), 0.35, 0.6, 1); });
    },
    // Rất lố: lăn đùng ra khóc, nước mắt phun như vòi nước
    cx => {
      const { B, P, c, rep, g, u, pawn, D, S, t } = cx;
      near(cx, pawn.clone().addScaledVector(D, 0.6));
      face(g, pawn.clone().addScaledVector(S, 1), 0.3);
      const roll = Math.sin(t * 4) * 0.35;
      g.rotation.z = Math.PI / 2 + roll; g.position.y = 0.17;
      pose(u, { aL: Math.sin(t * 15) * 1.2, aR: -Math.sin(t * 15) * 1.2, zL: 0.4, zR: -0.4, lL: Math.sin(t * 14) * 1.1, lR: -Math.sin(t * 14) * 1.1 });
      [0.2, 2.6].forEach((x, i) => { if (c > x) once(P, `${rep}w${i}`, () => { pop(B, 'OA OA OA!', '#81d4fa', g.position.clone().setY(1.0)); sfx(B, 'cry'); }); });
      once(P, `d${Math.floor(P.t / 0.05)}`, () => {
        const hp = u.head.getWorldPosition(new THREE.Vector3());
        for (const sd of [-1, 1]) particle(B, new THREE.Mesh(dropGeo, dropMat), hp.clone().setY(hp.y + 0.1),
          new THREE.Vector3(0, 2.2 + Math.random() * 0.6, 0).addScaledVector(S, 0).add(new THREE.Vector3(sd * 0.0, 0, 0)).add(new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).multiplyScalar(0.5)).addScaledVector(D, sd * 1.4), { life: 0.9 });
      });
    },
    // Siêu lố: gọi mẹ tới, mẹ to gấp đôi chống nạnh cầm chổi lông gà
    cx => {
      const { B, P, c, rep, g, u, pawn, D, S, dt, t, time } = cx;
      if (!P.st.mom) {
        const mom = person(B, P, 'tu', pawn.clone().addScaledVector(D, 4).addScaledVector(S, 1), 2.1, true);
        const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.45, 6), mat('#6d4c41')); stick.position.set(0, -0.45, 0);
        const fb = new THREE.Group(); fb.position.set(0, -0.72, 0);
        ['#e53935', '#fdd835', '#43a047', '#1e88e5', '#8e24aa', '#ff7043'].forEach((col, i) => { const f = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.16, 6), mat(col)); f.rotation.z = Math.PI + (i - 2.5) * 0.25; f.position.x = (i - 2.5) * 0.02; fb.add(f); });
        mom.userData.armR.add(stick, fb);
        P.st.mom = mom;
      }
      const mom = P.st.mom, mu = mom.userData;
      near(cx, pawn.clone().addScaledVector(D, 0.55).addScaledVector(S, -0.3));
      face(g, pawn, 0.3);
      pose(u, { aL: 0, aR: -1.6 + Math.sin(t * 10) * 0.2, zL: 0.4, zR: 0.1 });
      g.position.y = Math.max(0, Math.sin(t * 8)) * 0.12;
      if (c > 0.1 && rep === 0) once(P, 'call', () => { pop(B, 'MẸ ƠIIII!', '#ff8a80', head(g)); sfx(B, 'cry'); });
      if (walkTo(mom, pawn.clone().addScaledVector(D, 0.95).addScaledVector(S, 0.45), pawn, dt, time, 1.4)) {
        const swat = rep === 1 && c > 1;
        pose(mu, { aL: -0.25, aR: swat ? -2.2 + Math.sin(t * 14) * 0.9 : -2.6 + Math.sin(t * 5) * 0.2, zL: 0.9, zR: swat ? 0.1 : -0.3 });
        mom.position.y = Math.max(0, Math.sin(t * 4)) * 0.03;
        once(P, `${rep}yell`, () => { pop(B, rep ? 'VÚT VÚT!' : 'TRẢ TIỀN CHO CON TUI!', '#ff5252', mom.position.clone().setY(1.8)); sfx(B, rep ? 'bop' : 'alo'); });
      }
    },
    // Cực kỳ lố: cả họ kéo tới, giăng băng rôn, pháo giấy, trống
    cx => {
      const { B, P, c, rep, g, u, pawn, D, S, dt, t, time } = cx;
      if (!P.st.fam) {
        const keys = [['ba', 1.25, true], ['tu', 1.2, true], ['sau', 1.1, true], ['sau', 1.05, true]];
        P.st.fam = keys.map(([k, sc, hide], i) => person(B, P, k, pawn.clone().addScaledVector(D, 4.5).addScaledVector(S, (i - 1.5) * 1.6), sc, hide));
        P.st.banner = add(B, P, bannerMesh('TRẢ TIỀN KẸO CHO BÉ BI', 1.3, 0.26, '#d81b60', '#fff'));
      }
      const slots = [-1.5, -0.5, 0.5, 1.5].map(i => pawn.clone().addScaledVector(D, 1.1).addScaledVector(S, i * 0.42));
      const ready = P.st.fam.map((m, i) => walkTo(m, slots[i], pawn, dt, time, 1.8));
      P.st.fam.forEach((m, i) => {
        if (!ready[i]) return;
        const hop = Math.max(0, Math.sin(t * 7 + i * 0.8));
        m.position.y = hop * 0.12;
        pose(m.userData, i === 1 || i === 2 ? { aL: -2.7, aR: -2.7, zL: 0.2, zR: -0.2 } : { aL: -2.5 + hop * 0.5, aR: -2.5 + hop * 0.5, zL: 0.4, zR: -0.4 });
      });
      const bn = P.st.banner;
      bn.position.copy(pawn).addScaledVector(D, 1.1).setY(0.95 + Math.sin(t * 7) * 0.03);
      bn.lookAt(pawn.clone().setY(0.95)); bn.visible = ready[1] && ready[2];
      near(cx, pawn.clone().addScaledVector(D, 0.55)); face(g, pawn, 0.3);
      const hop = Math.max(0, Math.sin(t * 9));
      g.position.y = hop * 0.25;
      pose(u, { aL: -2.7 + hop * 0.4, aR: -2.7 + hop * 0.4, zL: 0.3, zR: -0.3, lL: hop * -0.5, lR: hop * -0.5 });
      const b = Math.floor(c / 1.2);
      if (ready.every(Boolean) || P.t > 2.5) once(P, `${rep}d${b}`, () => { sfx(B, 'drum'); pop(B, ['TÙNG TÙNG!', 'TRẢ TIỀN KẸO!', 'CẢ HỌ ĐÂY!', 'TÙNG CHÁT!'][b % 4], '#ffeb3b', pawn.clone().setY(1.6).addScaledVector(D, 0.6), 0.6); });
      once(P, `cf${Math.floor(P.t / 0.08)}`, () => {
        const sp = emojiSprite(['🎊', '🎉', '✨', '🍭'][Math.floor(Math.random() * 4)], 0.22);
        particle(B, sp, pawn.clone().addScaledVector(D, 0.8).setY(1.6), new THREE.Vector3((Math.random() - 0.5) * 3, 1.5 + Math.random() * 1.5, (Math.random() - 0.5) * 3), { g: 3, life: 2, spin: 4 });
      });
    },
  ],
};
