// Khu trại giam ở ô Tù: buồng giam song sắt, tháp canh đèn pha, hàng rào kẽm gai, quản giáo đi tuần,
// tù nhân áo sọc kéo quả tạ (lắc song sắt, thở dài, ăn cơm tù, đục tường), bảng điểm danh,
// cảnh ra tù theo từng cách (đào hầm / nộp phạt / giấy ân xá / mãn hạn) và người thăm tù đưa cơm.
import * as THREE from 'three';
import { mat, tileGeom, Q } from './board3d.js';
import { canvasTex, boxM, bubble, emo } from './bank3d.js';

const FONT = 'system-ui,"Segoe UI",Roboto,Arial,sans-serif';
const EMOJI = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = x => { x = clamp(x, 0, 1); return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; };
const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const pick = a => a[Math.floor(Math.random() * a.length)];
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function makeGuard() {
  const g = new THREE.Group();
  const uni = mat('#5b7f3a', { roughness: 0.6 }), skin = mat('#f1c27d'), red = mat('#c62828');
  const legs = [-0.045, 0.045].map(x => { const p = new THREE.Group(); p.position.set(x, 0.2, 0); const l = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.03, 0.2, 8), mat('#2e3b23')); l.position.y = -0.1; p.add(l); g.add(p); return p; });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.24, 12), uni); body.position.y = 0.32; g.add(body);
  g.add(boxM(0.19, 0.03, 0.19, mat('#3e2723'), 0, 0.22, 0));                         // thắt lưng
  [-0.04, 0.04].forEach(x => { const c = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.03), red); c.position.set(x, 0.42, 0.082); g.add(c); });   // cầu vai đỏ
  const head = new THREE.Group(); head.position.y = 0.53; g.add(head);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), skin));
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.07, 16), uni); cap.position.y = 0.07; head.add(cap);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.087, 0.087, 0.025, 16), red); band.position.y = 0.045; head.add(band);
  const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.012, 16, 1, false, -Math.PI / 2, Math.PI), mat('#111')); visor.position.set(0, 0.04, 0.06); head.add(visor);
  const badge = new THREE.Mesh(new THREE.CircleGeometry(0.018, 12), mat('#ffd54f', { emissive: '#6b4500' })); badge.position.set(0, 0.075, 0.1); head.add(badge);
  [-0.03, 0.03].forEach(x => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), mat('#111')); e.position.set(x, 0.01, 0.078); head.add(e); });
  const mus = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.01), mat('#3e2723')); mus.position.set(0, -0.025, 0.083); head.add(mus);
  const arms = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 0.105, 0.42, 0); const a = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.2, 8), uni); a.position.y = -0.1; p.add(a); const h = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), skin); h.position.y = -0.21; p.add(h); g.add(p); return p; });
  const baton = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.2, 8), mat('#111')); baton.position.set(0, -0.26, 0.05); baton.rotation.x = 1.2; arms[1].add(baton);
  g.userData = { legs, arms, head };
  g.scale.setScalar(1.25);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export class JailFx {
  constructor(B) {
    this.B = B;
    const g = this.g = tileGeom(Q);
    const C = g.x1 - g.x0;
    this.b = 0.62 * C; this.h = this.b / 2; this.w = C - this.b;
    this.cx = g.x1 - this.h; this.cz = g.z0 + this.h;
    this.doorOut = V(this.cx + 0.15, 0, this.cz + this.h + 0.3);   // ngoài cửa buồng giam
    this.doorIn = V(this.cx + 0.15, 0, this.cz + this.h - 0.25);
    this.prisoners = new Map();     // id -> { acc, next, act }
    this.jobs = []; this.seen = null; this.prev = {}; this.digs = 0;
    this.doorK = 0; this.doorT = 0; this.boardSig = '';
    this.build();
  }

  // ---------- vị trí đứng: trong buồng giam (tù nhân) hoặc vòng chữ L bên ngoài (thăm tù) ----------
  slot(k, m, jailed) {
    const { cx, cz, h, w, g } = this;
    if (jailed) {
      const o = m === 1 ? [[0, 0.05]] : [[-0.22, -0.12], [0.22, -0.12], [-0.22, 0.24], [0.22, 0.24], [0, 0.06]];
      const [x, z] = o[k % o.length];
      return V(cx + x, 0, cz + z);
    }
    const lx = g.x0 + w / 2, lz = g.z1 - w / 2;
    const o = [[lx, lz], [lx, lz - 0.55], [lx + 0.55, lz], [lx, lz - 1.05], [lx + 1.05, lz]];
    const [x, z] = o[k % o.length];
    return V(x, 0, z);
  }

  build() {
    const { B, g, b, h, cx, cz } = this;
    const C = this.cell = new THREE.Group(); C.position.set(cx, 0, cz); B.scene.add(C);
    const iron = mat('#37474f', { metalness: 0.7, roughness: 0.35 });
    const brickTex = canvasTex(256, 128, (x, W, H) => {
      x.fillStyle = '#6d6058'; x.fillRect(0, 0, W, H);
      for (let r = 0; r < 8; r++) for (let c = -1; c < 6; c++) {
        const bx = c * 48 + (r % 2 ? 24 : 0), by = r * 16;
        x.fillStyle = ['#9c8a7c', '#a8968a', '#8f7e72', '#b0a094'][(r * 7 + c * 3 + 8) % 4]; x.fillRect(bx + 2, by + 2, 44, 12);
      }
      x.fillStyle = 'rgba(60,90,40,.45)'; x.beginPath(); x.ellipse(40, 110, 30, 14, 0, 0, 7); x.fill();       // rêu
      x.strokeStyle = 'rgba(30,20,15,.6)'; x.lineWidth = 2; x.beginPath(); x.moveTo(180, 10); x.lineTo(196, 40); x.lineTo(188, 62); x.stroke();   // vết nứt
    });
    brickTex.wrapS = brickTex.wrapT = THREE.RepeatWrapping;
    const brick = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.9 });
    const floorTex = canvasTex(128, 128, (x) => { x.fillStyle = '#9e9e9e'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#7d7d7d'; x.lineWidth = 3; for (let k = 0; k <= 4; k++) { x.beginPath(); x.moveTo(k * 32, 0); x.lineTo(k * 32, 128); x.moveTo(0, k * 32); x.lineTo(128, k * 32); x.stroke(); } x.fillStyle = 'rgba(80,60,40,.25)'; x.beginPath(); x.ellipse(80, 50, 22, 14, 0.4, 0, 7); x.fill(); });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(b, 0.02, b), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.95 })); floor.position.y = 0.01; floor.receiveShadow = true; C.add(floor);
    // tường gạch sau + trái (hai mặt song sắt quay về phía camera)
    const WH = 0.78;
    const back = boxM(b + 0.08, WH, 0.07, brick, 0, 0, -h - 0.035); C.add(back);
    const leftW = boxM(0.07, WH, b + 0.08, brick, -h - 0.035, 0, 0); C.add(leftW);
    C.add(boxM(b + 0.12, 0.05, 0.1, mat('#4e4e4e'), 0, WH, -h - 0.035), boxM(0.1, 0.05, b + 0.12, mat('#4e4e4e'), -h - 0.035, WH, 0));
    // lỗ đục tường (to dần mỗi lần đục)
    this.hole = new THREE.Mesh(new THREE.CircleGeometry(0.09, 9), new THREE.MeshBasicMaterial({ color: '#140d08' }));
    this.hole.position.set(-h + 0.002, 0.13, 0.12); this.hole.rotation.y = Math.PI / 2; this.hole.scale.setScalar(0.01); C.add(this.hole);
    // bảng điểm danh (phấn trên bảng đen) ở mặt trong tường sau
    this.boardCv = document.createElement('canvas'); this.boardCv.width = 512; this.boardCv.height = 300;
    this.boardTex = new THREE.CanvasTexture(this.boardCv); this.boardTex.colorSpace = THREE.SRGBColorSpace;
    const bd = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.35), new THREE.MeshBasicMaterial({ map: this.boardTex }));
    bd.position.set(-0.12, 0.46, -h + 0.003); C.add(bd);
    C.add(boxM(0.64, 0.02, 0.03, mat('#795548'), -0.12, 0.27, -h + 0.012));
    // song sắt: mặt trước (cửa + cửa sổ thăm nuôi) + mặt phải
    const barG = new THREE.CylinderGeometry(0.017, 0.017, WH - 0.04, 6); barG.translate(0, (WH - 0.04) / 2 + 0.02, 0);
    const front = this.front = new THREE.Group(); C.add(front);
    for (let x = -h + 0.05; x < -0.05; x += 0.1) { const m = new THREE.Mesh(barG, iron); m.position.set(x, 0, h); if (Math.abs(x + 0.3) < 0.12) m.scale.y = 0.45; front.add(m); }
    for (let x = 0.4; x < h; x += 0.1) { const m = new THREE.Mesh(barG, iron); m.position.set(x, 0, h); front.add(m); }
    const left = this.left = new THREE.Group(); C.add(left);
    for (let z = -h + 0.05; z < h; z += 0.1) { const m = new THREE.Mesh(barG, iron); m.position.set(h, 0, z); left.add(m); }
    [0.03, WH - 0.02].forEach(y => { C.add(boxM(b, 0.035, 0.04, iron, 0, y - 0.017, h)); C.add(boxM(0.04, 0.035, b, iron, h, y - 0.017, 0)); });
    const win = boxM(0.28, 0.025, 0.06, iron, -0.3, 0.36, h); C.add(win);   // bệ cửa sổ thăm nuôi
    // cửa buồng giam có bản lề, khóa đồng
    const D = this.door = new THREE.Group(); D.position.set(-0.05, 0, h); C.add(D);
    for (let x = 0.05; x < 0.41; x += 0.1) { const m = new THREE.Mesh(barG, iron); m.position.x = x; D.add(m); }
    [0.05, 0.38, WH - 0.04].forEach(y => D.add(boxM(0.44, 0.03, 0.035, iron, 0.22, y - 0.015, 0)));
    D.add(boxM(0.07, 0.09, 0.05, mat('#c8a24a', { metalness: 0.8, roughness: 0.3 }), 0.4, 0.34, 0.02));
    // bảng hiệu TRẠI GIAM trên tường sau
    const signT = canvasTex(512, 112, (x, W, H) => {
      x.fillStyle = '#263238'; x.fillRect(0, 0, W, H); x.strokeStyle = '#ffca28'; x.lineWidth = 8; x.strokeRect(6, 6, W - 12, H - 12);
      for (let k = 0; k < W; k += 48) { x.fillStyle = '#ffca28'; x.beginPath(); x.moveTo(k, H - 14); x.lineTo(k + 24, H - 14); x.lineTo(k + 12, H - 2); x.fill(); }
      x.font = `900 54px ${FONT}`; x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🚔 TRẠI GIAM', W / 2, H / 2 - 4);
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.21), new THREE.MeshBasicMaterial({ map: signT }));
    sign.position.set(0, WH + 0.2, -h - 0.03); C.add(sign);
    [-0.4, 0.4].forEach(x => C.add(boxM(0.03, 0.22, 0.03, iron, x, WH, -h - 0.05)));
    // đèn treo đung đưa
    const beam = boxM(0.05, 0.04, b, mat('#4e4e4e'), 0.12, WH - 0.04, 0); C.add(beam);
    const lamp = this.lamp = new THREE.Group(); lamp.position.set(0.12, WH - 0.04, 0.05); C.add(lamp);
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.18, 4), mat('#111')); wire.position.y = -0.09; lamp.add(wire);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshStandardMaterial({ color: '#fff8e1', emissive: '#ffd54f', emissiveIntensity: 1.4 })); bulb.position.y = -0.2; lamp.add(bulb);
    this.bulbM = bulb.material;
    C.traverse(o => { if (o.isMesh && o !== floor && !o.material.map?.isCanvasTexture) o.castShadow = true; });

    // --- tháp canh ngoài mép bàn, đèn pha quét + đèn xoay ---
    const T = new THREE.Group(); T.position.set(g.x0 - 0.55, 0, g.z0 + 0.1); B.scene.add(T);
    const wood = mat('#6d4c41', { roughness: 0.8 });
    [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]].forEach(([x, z]) => { const l = boxM(0.05, 1.45, 0.05, wood, x, 0, z); l.rotation.z = -x * 0.15; l.rotation.x = z * 0.15; T.add(l); });
    [0.45, 0.95].forEach(y => { T.add(boxM(0.4, 0.03, 0.03, wood, 0, y, 0.17), boxM(0.4, 0.03, 0.03, wood, 0, y, -0.17), boxM(0.03, 0.03, 0.4, wood, 0.17, y, 0), boxM(0.03, 0.03, 0.4, wood, -0.17, y, 0)); });
    T.add(boxM(0.56, 0.05, 0.56, wood, 0, 1.43, 0));
    T.add(boxM(0.5, 0.18, 0.5, mat('#8d6e63'), 0, 1.48, 0));
    [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]].forEach(([x, z]) => T.add(boxM(0.04, 0.3, 0.04, wood, x, 1.66, z)));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.3, 4), mat('#b71c1c')); roof.position.y = 2.1; roof.rotation.y = Math.PI / 4; roof.castShadow = true; T.add(roof);
    this.beacon = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), new THREE.MeshStandardMaterial({ color: '#ff1744', emissive: '#ff1744', emissiveIntensity: 0.3 })); this.beacon.position.y = 2.3; T.add(this.beacon);
    const lampH = this.searchHead = new THREE.Group(); lampH.position.set(0.18, 1.7, 0.18); T.add(lampH);
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.14, 12), mat('#263238', { metalness: 0.6 })); can.rotation.x = Math.PI / 2; lampH.add(can);
    const cone = new THREE.ConeGeometry(0.5, 2.6, 24, 1, true); cone.translate(0, -1.3, 0); cone.rotateX(-Math.PI / 2);
    this.search = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: '#fff6c0', transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    lampH.add(this.search);
    this.spot = new THREE.Mesh(new THREE.CircleGeometry(0.42, 28), new THREE.MeshBasicMaterial({ color: '#fff4b0', transparent: true, opacity: 0.35, depthWrite: false }));
    this.spot.rotation.x = -Math.PI / 2; this.spot.position.y = 0.03; this.spot.renderOrder = 2; B.scene.add(this.spot);
    this.tower = T;

    // --- hàng rào kẽm gai ngoài mép bàn ---
    const F = new THREE.Group(); B.scene.add(F);
    const post = mat('#5d4037'), wireM = mat('#9e9e9e', { metalness: 0.7, roughness: 0.3 });
    const fx = g.x0 - 0.14, fz = g.z1 + 0.14;
    const line = (ax, az, bx, bz) => {
      const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 0.4);
      for (let k = 0; k <= n; k++) F.add(boxM(0.035, 0.38, 0.035, post, ax + (bx - ax) * k / n, 0, az + (bz - az) * k / n));
      [0.14, 0.28].forEach(y => { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, L, 4), wireM); w.position.set((ax + bx) / 2, y, (az + bz) / 2); w.rotation.set(Math.PI / 2, 0, 0); w.rotation.order = 'YXZ'; w.rotation.y = Math.atan2(bx - ax, bz - az); F.add(w); });
      const coils = Math.round(L / 0.07);
      for (let k = 0; k < coils; k++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.005, 4, 10), wireM); t.position.set(ax + (bx - ax) * k / coils, 0.42, az + (bz - az) * k / coils); t.rotation.y = Math.atan2(bx - ax, bz - az); t.rotation.x = k * 0.5; F.add(t); }
    };
    line(fx, g.z0 + 0.35, fx, fz); line(fx, fz, g.x1, fz);

    // --- quản giáo ---
    const gd = this.guard = makeGuard(); B.scene.add(gd);
    const lx = g.x0 + this.w / 2, lz = g.z1 - this.w / 2;
    this.patrol = [V(lx, 0, g.z0 + 0.2), V(lx, 0, lz), V(g.x1 - 0.2, 0, lz)];
    gd.position.copy(this.patrol[1]);
    this.gs = { leg: 0, dir: 1, k: 0, wait: 1, talkIn: 6, busy: 0 };
    this.drawBoard([]);
  }

  // ---------- bảng điểm danh ----------
  drawBoard(list) {
    const sig = JSON.stringify(list.map(p => [p.id, p.jailTurns, p.name]));
    if (sig === this.boardSig) return; this.boardSig = sig;
    const x = this.boardCv.getContext('2d'), W = 512, H = 300;
    x.fillStyle = '#23402f'; x.fillRect(0, 0, W, H); x.strokeStyle = '#8d6e63'; x.lineWidth = 14; x.strokeRect(0, 0, W, H);
    x.fillStyle = 'rgba(255,255,255,.9)'; x.font = `900 40px ${FONT}`; x.textAlign = 'center'; x.fillText('ĐIỂM DANH', W / 2, 50);
    x.textAlign = 'left';
    if (!list.length) { x.font = `700 32px ${FONT}`; x.fillStyle = 'rgba(255,255,255,.75)'; x.fillText('Trống trơn... 🦗', 120, 160); }
    list.slice(0, 4).forEach((p, i) => {
      const y = 100 + i * 52;
      x.font = `34px ${EMOJI}`; x.fillText(p.emoji, 22, y + 12);
      x.font = `800 30px ${FONT}`; x.fillStyle = 'rgba(255,255,255,.9)'; x.fillText(p.name.slice(0, 8), 70, y + 10);
      x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 5; x.lineCap = 'round';
      for (let k = 0; k < 3; k++) {
        const tx = 270 + k * 34;
        if (k < p.jailTurns) { x.beginPath(); x.moveTo(tx, y - 14); x.lineTo(tx + 4, y + 16); x.stroke(); }
        else { x.setLineDash([4, 6]); x.beginPath(); x.moveTo(tx, y - 14); x.lineTo(tx + 4, y + 16); x.stroke(); x.setLineDash([]); }
      }
      x.font = `700 26px ${FONT}`; x.fillText(`${p.jailTurns}/3`, 390, y + 10);
    });
    this.boardTex.needsUpdate = true;
  }

  // ---------- phụ kiện tù nhân: mũ sọc + quả tạ xích chân ----------
  makeAcc() {
    const g = new THREE.Group();
    const stripe = canvasTex(64, 64, (x) => { for (let k = 0; k < 8; k++) { x.fillStyle = k % 2 ? '#111' : '#f5f5f5'; x.fillRect(0, k * 8, 64, 8); } });
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.13, 18), new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.7 }));
    cap.castShadow = true; g.userData.cap = cap;   // mũ gắn lên đầu tượng (xem frame)
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.08), new THREE.MeshBasicMaterial({ map: canvasTex(128, 48, (x) => { x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 48); x.fillStyle = '#111'; x.font = `900 34px ${FONT}`; x.textAlign = 'center'; x.fillText(String(Math.floor(100 + Math.random() * 900)), 64, 37); }) }));
    tag.position.set(0, 0.16, 0.24); tag.rotation.x = -0.3; g.add(tag);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), mat('#212121', { metalness: 0.6, roughness: 0.35 })); ball.position.set(0.27, 0.075, 0.12); g.add(ball);
    for (let k = 0; k < 4; k++) { const l = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 4, 10), mat('#757575', { metalness: 0.8 })); l.position.set(0.15 + k * 0.03, 0.03, 0.07 + k * 0.012); l.rotation.y = k * 1.4; g.add(l); }
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    this.B.scene.add(g);
    return g;
  }

  // ---------- nhận trạng thái ván ----------
  onGame(game) {
    const B = this.B, zod = B.board.zodiac;
    const jailed = game.players.filter(p => p.inJail && !p.bankrupt);
    for (const [id, pr] of this.prisoners) if (!jailed.some(p => p.id === id)) { B.scene.remove(pr.acc); { const cap = pr.acc.userData.cap, hat = cap.parent && cap.parent.userData.hat; cap.removeFromParent(); if (hat) hat.visible = true; } this.prisoners.delete(id); }
    jailed.forEach(p => { if (!this.prisoners.has(p.id)) this.prisoners.set(p.id, { acc: this.makeAcc(), next: 3 + Math.random() * 4, act: null }); });
    if (!jailed.length) this.digs = 0;
    this.drawBoard(jailed.map(p => ({ id: p.id, name: p.name, jailTurns: p.jailTurns, emoji: (zod[p.zodiac] || zod[0]).emoji })));
    // tin ra tù
    const news = game.news || [];
    const maxSeq = news.length ? news[news.length - 1].seq : 0;
    if (this.seen === null) this.seen = maxSeq;
    for (const n of news) if (n.seq > this.seen && n.kind === 'jailOut') this.release(n.player, n.how);
    this.seen = Math.max(this.seen, maxSeq);
    // thăm tù: tới ô Tù mà không bị giam
    const first = !Object.keys(this.prev).length;
    game.players.forEach(p => {
      const pv = this.prev[p.id];
      if (!first && pv && !p.bankrupt && !p.inJail && !pv.inJail && p.pos === Q && pv.pos !== Q) this.visit(p.id);
      this.prev[p.id] = { pos: p.pos, inJail: p.inJail };
    });
  }

  say(text, pos, color = '#1a1a1a', bg = '#ffffff', dur = 1.8) {
    this.B.addFloater(bubble(text, color, bg), { from: pos.clone().add(V(0, 1.0, 0)), dur, rise: 0.3 });
  }
  pop(e, pos, s = 0.45) { this.B.addFloater(emo(e, s), { from: pos.clone().add(V(0, 0.95, 0)), dur: 1.5, rise: 0.7 }); }
  sfx(n) { this.B.onSfx && this.B.onSfx(n); }
  tk(id) { return this.B.tokens.get(id); }
  guardSay(text) { this.say(text, this.guard.position, '#1b3a0c', '#e8f5e9'); }

  // giữ quân cờ đứng yên (không đi theo hàng đợi) trong lúc diễn
  holdTk(tk, sec) { tk.hold = performance.now() + sec * 1000; }

  addJob(job) { job.start = performance.now() / 1000 + (job.delay || 0); this.jobs.push(job); }

  // ---------- ra tù ----------
  release(id, how) {
    const tk = this.tk(id); if (!tk) return;
    const dur = { double: 4.6, fine: 4.2, card: 4.4, served: 4.4 }[how] || 3;
    this.holdTk(tk, dur + 1.5);
    let from, extras = [];
    const job = { dur, tk };
    job.setup = () => { from = tk.group.position.clone(); this.gs.busy = dur; };
    job.cleanup = () => { extras.forEach(o => this.B.scene.remove(o)); tk.group.position.y = 0; tk.group.visible = true; tk.hold = 0; this.doorT = 0; this.gs.busy = 0; };
    const walkOut = (t, a, b) => {      // tới cửa rồi bước ra ngoài
      if (t < a) return;
      const k = seg(t, a, b);
      const p = k < 0.5 ? from.clone().lerp(this.doorIn, ease(k * 2)) : this.doorIn.clone().lerp(this.doorOut, ease(k * 2 - 1));
      tk.group.position.set(p.x, Math.abs(Math.sin(k * Math.PI * 4)) * 0.06, p.z);
    };
    const guardTo = (t, a, b, to) => { if (t >= a && t <= b + 0.05) this.walkGuard(this.gs.from || (this.gs.from = this.guard.position.clone()), to, seg(t, a, b)); };
    if (how === 'double') {
      const exit = V(this.g.x0 - 0.45, 0, this.cz + 0.25);
      const holeIn = new THREE.Mesh(new THREE.CircleGeometry(0.22, 18), new THREE.MeshBasicMaterial({ color: '#1a0f08' }));
      const holeOut = holeIn.clone(), mound = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#6d4c41', { roughness: 1 }));
      const dirt = [];
      job.run = (t) => {
        if (t < 0.7) { tk.group.position.x = from.x + Math.sin(t * 50) * 0.03; if (!job.a) { job.a = 1; this.say('Đôi rồi! Đào thôi! ⛏️', from, '#4e342e', '#fff3e0'); this.sfx('dig'); } }
        else if (t < 1.7) {
          if (!job.b) { job.b = 1; holeIn.rotation.x = -Math.PI / 2; holeIn.position.copy(from).setY(0.025); this.B.scene.add(holeIn); extras.push(holeIn); this.sfx('dig'); }
          tk.group.position.set(from.x, -ease(seg(t, 0.7, 1.6)) * 1.0, from.z); tk.group.rotation.y = t * 12;
          if (Math.random() < 0.5) dirt.push(this.dirt(from, extras));
        } else if (t < 2.4) { tk.group.visible = false; }
        else if (t < 3.3) {
          if (!job.c) {
            job.c = 1; tk.group.visible = true; tk.group.rotation.y = 0;
            holeOut.rotation.x = -Math.PI / 2; holeOut.position.copy(exit).setY(0.02); mound.position.copy(exit).add(V(0.3, 0, -0.1)); mound.scale.y = 0.5;
            this.B.scene.add(holeOut, mound); extras.push(holeOut, mound); this.sfx('dig');
          }
          const k = seg(t, 2.4, 2.9);
          tk.group.position.set(exit.x, -1 + ease(k) * 1 + Math.sin(seg(t, 2.9, 3.3) * Math.PI) * 0.4, exit.z);
          if (Math.random() < 0.4) dirt.push(this.dirt(exit, extras));
          if (t > 2.9 && !job.d) { job.d = 1; this.say('TỰ DO!!! 🎉', exit, '#1b5e20', '#e8f5e9'); this.sfx('win'); }
        } else { tk.group.position.copy(exit); if (!job.e) { job.e = 1; this.guardSay('Ơ kìa! Vượt ngục!! 😱'); this.sfx('whistle'); this.beaconT = 3; } }
        guardTo(t, 3.3, 4.4, V(this.cx - 0.1, 0, this.cz + this.h + 0.35));
        this.updDirt(dirt);
        return t >= dur;
      };
    } else if (how === 'fine') {
      const coins = [];
      job.run = (t) => {
        guardTo(t, 0, 1.0, this.doorOut.clone().add(V(0.35, 0, 0.1)));
        if (t > 0.3 && !job.a) {
          job.a = 1; this.say('Nộp phạt đây! 💸', from, '#1b5e20', '#f1f8e9'); this.sfx('coin');
          for (let k = 0; k < 5; k++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.015, 14), mat('#f7c325', { metalness: 0.8, roughness: 0.25, emissive: '#6b4500' })); this.B.scene.add(c); extras.push(c); coins.push({ c, d: k * 0.1 }); }
        }
        coins.forEach(o => { const k = seg(t, 0.5 + o.d, 1.3 + o.d); const to = this.guard.position.clone().add(V(0, 0.5, 0)); o.c.visible = k > 0 && k < 1; o.c.position.copy(from.clone().add(V(0, 0.6, 0)).lerp(to, k)).add(V(0, Math.sin(k * Math.PI) * 0.6, 0)); o.c.rotation.x += 0.3; });
        if (t > 1.5 && !job.b) { job.b = 1; this.guardSay('Đủ tiền rồi, mời ra! 👮'); this.openDoor(); }
        walkOut(t, 2.0, 3.6);
        if (t > 3.6 && !job.c) { job.c = 1; this.say('Có tiền là có tự do 😎', this.doorOut, '#1b5e20', '#f1f8e9'); }
        return t >= dur;
      };
    } else if (how === 'card') {
      const paper = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(256, 200, (x) => {
        x.fillStyle = '#fff8e1'; x.fillRect(0, 0, 256, 200); x.strokeStyle = '#8d6e63'; x.lineWidth = 6; x.strokeRect(6, 6, 244, 188);
        x.fillStyle = '#4e342e'; x.font = `900 40px ${FONT}`; x.textAlign = 'center'; x.fillText('GIẤY ÂN XÁ', 128, 58);
        x.font = `600 20px ${FONT}`; x.fillText('Cho phép ra tù ngay', 128, 96); x.fillText('không cần nộp phạt', 128, 122);
        x.strokeStyle = '#c62828'; x.lineWidth = 6; x.beginPath(); x.arc(190, 156, 28, 0, 7); x.stroke(); x.fillStyle = '#c62828'; x.font = `900 22px ${FONT}`; x.fillText('DUYỆT', 190, 164);
      }), depthTest: false, transparent: true }));
      paper.scale.set(0.7, 0.55, 1); paper.renderOrder = 12;
      job.run = (t) => {
        if (!job.a) { job.a = 1; this.B.scene.add(paper); extras.push(paper); this.sfx('show'); }
        const k = seg(t, 0, 1.3);
        paper.position.copy(from).add(V(Math.sin(t * 5) * 0.3 * (1 - k), 3 - k * 1.9, 0)); paper.material.rotation = Math.sin(t * 6) * 0.4 * (1 - k);
        if (t > 1.3 && !job.b) { job.b = 1; this.say('Có giấy ân xá nha! 📜', from, '#4e342e', '#fff8e1'); }
        guardTo(t, 0.5, 1.5, this.doorOut.clone().add(V(0.35, 0, 0.1)));
        if (t > 1.7 && !job.c) { job.c = 1; paper.visible = false; this.guardSay('Giấy hợp lệ. Thả!'); this.openDoor(); }
        walkOut(t, 2.1, 3.6);
        if (t > 3.6 && !job.d) { job.d = 1; this.say('Cảm ơn quan lớn! 🙇', this.doorOut); }
        return t >= dur;
      };
    } else {
      job.run = (t) => {
        guardTo(t, 0, 1.0, this.doorOut.clone().add(V(0.35, 0, 0.1)));
        if (t > 0.9 && !job.a) { job.a = 1; this.guardSay('Mãn hạn rồi, về đi!'); this.openDoor(true); }
        walkOut(t, 1.6, 3.6);
        if (t > 1.8 && !job.b) { job.b = 1; this.say('3 lượt dài như 3 năm... 🥲', from, '#37474f', '#eceff1'); }
        if (t > 3.6 && !job.c) { job.c = 1; this.guardSay('Đừng quay lại nha! 👋'); }
        return t >= dur;
      };
    }
    this.gs.from = null;
    this.addJob(job);
  }

  dirt(at, extras) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.03 + Math.random() * 0.03, 6, 5), mat('#5d4037', { roughness: 1 }));
    d.position.copy(at).setY(0.05); this.B.scene.add(d); extras.push(d);
    d.userData = { v: V((Math.random() - 0.5) * 2, 1.5 + Math.random() * 1.5, (Math.random() - 0.5) * 2), life: 0 };
    return d;
  }
  updDirt(list) {
    list.forEach(d => { const u = d.userData; if (u.life > 1) return; u.life += 0.016; d.position.addScaledVector(u.v, 0.016); u.v.y -= 9.8 * 0.016; if (d.position.y < 0.02) { d.position.y = 0.02; u.v.set(0, 0, 0); } });
  }

  openDoor(creak) { this.doorT = 1; this.sfx(creak ? 'creak' : 'clang'); }

  // ---------- bị bắt: xe tới cửa, quân cờ bị đẩy vào buồng, cửa đóng sầm ----------
  admit(tk, to) {
    this.holdTk(tk, 2.6);
    this.doorT = 1;
    const job = { dur: 2.0, tk };
    job.setup = () => { tk.group.position.copy(this.doorOut); this.gs.busy = 2; this.gs.from = null; };
    job.run = (t) => {
      const k = seg(t, 0.2, 1.1);
      const p = k < 0.5 ? this.doorOut.clone().lerp(this.doorIn, ease(k * 2)) : this.doorIn.clone().lerp(to, ease(k * 2 - 1));
      tk.group.position.set(p.x, Math.abs(Math.sin(k * Math.PI * 3)) * 0.05, p.z);
      if (t > 0.1 && !job.a) { job.a = 1; this.guardSay('Vào trong ngồi đi! 👮'); }
      if (t > 1.2 && !job.b) { job.b = 1; this.doorT = 0; this.slam = 0.5; this.sfx('clang'); this.say(pick(['Oan quá trời ơi!! 😭', 'Tôi vô tội mà!', 'Cho gọi luật sư!']), to, '#b71c1c', '#ffebee'); }
      return t >= job.dur;
    };
    job.cleanup = () => { tk.group.position.copy(to); tk.hold = 0; this.gs.busy = 0; };
    this.addJob(job);
  }

  // ---------- thăm tù: tới cửa sổ đưa cơm ----------
  visit(id) {
    const job = { dur: 3.6, wait: true };
    const win = V(this.cx - 0.3, 0, this.cz + this.h + 0.28);
    let tk, base, bowl;
    job.ready = () => { tk = this.tk(id); return tk && !tk.anim && !tk.queue.length && !(tk.hold > performance.now()); };
    job.setup = () => {
      base = tk.group.position.clone(); this.holdTk(tk, job.dur + 0.5);
      bowl = new THREE.Group();
      const bw = new THREE.Mesh(new THREE.SphereGeometry(0.08, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat('#eceff1')); bowl.add(bw);
      const rice = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#ffffff', { roughness: 0.9 })); rice.scale.y = 0.6; bowl.add(rice);
      [-0.015, 0.015].forEach(x => { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.2, 4), mat('#8d6e63')); c.position.set(x, 0.06, 0); c.rotation.z = 0.5; bowl.add(c); });
      bowl.visible = false; this.B.scene.add(bowl);
    };
    job.run = (t) => {
      const k1 = seg(t, 0, 0.6), k2 = seg(t, 2.9, 3.5);
      const p = t < 2.9 ? base.clone().lerp(win, ease(k1)) : win.clone().lerp(base, ease(k2));
      tk.group.position.set(p.x, Math.sin((t < 2.9 ? k1 : k2) * Math.PI) * 0.25, p.z);
      const anyIn = this.prisoners.size > 0;
      if (t > 0.6 && !job.a) { job.a = 1; this.say(anyIn ? pick(['Thăm nuôi nè! 🍜', 'Mang cơm cho nè!', 'Ráng lên nha bạn!']) : 'Ghé thăm chút thôi 👋', win); }
      if (anyIn) {
        const k = seg(t, 0.9, 1.7);
        bowl.visible = k > 0 && k < 1;
        bowl.position.copy(win.clone().add(V(0, 0.5, 0)).lerp(V(this.cx - 0.05, 0.3, this.cz + 0.05), k)).add(V(0, Math.sin(k * Math.PI) * 0.35, 0));
        if (t > 1.9 && !job.b) { job.b = 1; const [pid] = this.prisoners.keys(); const ptk = this.tk(pid); this.say(pick(['Cảm ơn bạn hiền! 😭', 'Có cơm rồi! 🤤', 'Nhớ đóng tiền phạt giùm!']), ptk ? ptk.group.position : V(this.cx, 0, this.cz), '#1a1a1a', '#fffde7'); this.sfx('nom'); }
      } else if (t > 1.6 && !job.b) { job.b = 1; this.guardSay('Tù trống, thăm ai vậy? 🤨'); }
      return t >= job.dur;
    };
    job.cleanup = () => { if (bowl) this.B.scene.remove(bowl); if (tk) { tk.group.position.copy(base); tk.hold = 0; } };
    this.addJob(job);
  }

  walkGuard(from, to, k) {
    const gd = this.guard;
    gd.position.copy(from.clone().lerp(to, ease(k)));
    const d = to.clone().sub(from); if (d.lengthSq() > 1e-4 && k < 1) gd.rotation.y = Math.atan2(d.x, d.z);
    const sw = k > 0 && k < 1 ? Math.sin(performance.now() / 70) * 0.5 : 0;
    gd.userData.legs[0].rotation.x = sw; gd.userData.legs[1].rotation.x = -sw;
  }

  // ---------- mỗi khung hình ----------
  frame(dt, time) {
    const { B } = this;
    const now = performance.now() / 1000;
    // cửa
    this.doorK += (this.doorT - this.doorK) * Math.min(1, dt * (this.doorT ? 5 : 12));
    this.door.rotation.y = -1.7 * this.doorK;
    if (this.slam > 0) { this.slam -= dt; this.front.position.x = Math.sin(time * 60) * 0.01 * this.slam; } else this.front.position.x = 0;
    // đèn treo, đèn pha, đèn xoay
    this.lamp.rotation.z = Math.sin(time * 1.3) * 0.25; this.bulbM.emissiveIntensity = 1.2 + (Math.random() < 0.03 ? -1 : 0);
    const tgt = V(this.cx - 0.3 + Math.sin(time * 0.55) * 0.75, 0, this.cz + 0.3 + Math.cos(time * 0.4) * 0.55);
    if (this.prisoners.size && Math.sin(time * 0.3) > 0.4) { const [pid] = this.prisoners.keys(); const t = this.tk(pid); if (t) tgt.lerp(t.group.position, 0.8); }
    this.spot.position.set(tgt.x, 0.03, tgt.z);
    this.searchHead.lookAt(tgt);
    if (this.beaconT > 0) this.beaconT -= dt;
    const alarm = this.beaconT > 0 || (B.arrests && B.arrests.length);
    this.beacon.material.emissiveIntensity = alarm ? (Math.sin(time * 18) > 0 ? 3 : 0.2) : 0.3 + 0.2 * Math.sin(time * 2);
    // việc đang diễn
    this.jobs = this.jobs.filter(j => {
      const t = now - j.start;
      if (t < 0) return true;
      if (!j.init) { if (j.ready && !j.ready()) { j.start = now; return true; } j.init = true; j.setup && j.setup(); j.start = now; return true; }
      if (j.run(t, dt, time)) { j.cleanup && j.cleanup(); return false; }
      return true;
    });
    // quản giáo đi tuần
    const gs = this.gs;
    if (gs.busy > 0) { gs.busy -= dt; gs.wait = 0.8; gs.leg = Math.min(gs.leg, this.patrol.length - 2); gs.k = 0; gs.pfrom = null; }
    else if (gs.wait > 0) {
      gs.wait -= dt; gs.pfrom = null;
      this.guard.userData.legs.forEach(l => { l.rotation.x = 0; });
      this.guard.userData.arms[1].rotation.x = Math.sin(time * 3) * 0.3;
    } else {
      const b2 = gs.dir > 0 ? this.patrol[gs.leg + 1] : this.patrol[gs.leg];
      if (!gs.pfrom) gs.pfrom = this.guard.position.clone();
      const L = gs.pfrom.distanceTo(b2) || 0.01;
      gs.k = Math.min(1, gs.k + dt * 0.45 / L);
      this.walkGuard(gs.pfrom, b2, gs.k);
      if (gs.k >= 1) {
        gs.k = 0; gs.pfrom = null; gs.wait = 1 + Math.random() * 2;
        gs.leg += gs.dir; if (gs.leg >= this.patrol.length - 1 || gs.leg < 0) { gs.dir = -gs.dir; gs.leg = clamp(gs.leg, 0, this.patrol.length - 2); }
      }
    }
    gs.talkIn -= dt;
    if (gs.talkIn <= 0 && gs.busy <= 0) {
      gs.talkIn = 9 + Math.random() * 7;
      this.guardSay(this.prisoners.size ? pick(['Ngoan thì được ra sớm!', 'Điểm danh nè!', 'Cấm đục tường nha! 🥄']) : pick(['Tù trống trơn, buồn ghê 🥱', 'Hôm nay yên bình quá']));
    }
    // tù nhân: phụ kiện + trò vui
    for (const [id, pr] of this.prisoners) {
      const tk = this.tk(id);
      if (!tk) { pr.acc.visible = false; continue; }
      pr.acc.visible = tk.group.visible && !tk.arrested && tk.group.position.y > -0.3;
      pr.acc.position.copy(tk.group.position);
      pr.acc.scale.x = tk.group.position.x > this.cx ? -1 : 1;   // quả tạ luôn nằm phía trong buồng
      const cap = pr.acc.userData.cap, fig = tk.group.userData.fig;
      if (fig && cap.parent !== fig) { fig.add(cap); cap.position.copy(fig.userData.head); cap.position.y += 0.035; cap.scale.setScalar(0.75); }
      cap.visible = pr.acc.visible;
      if (fig && fig.userData.hat) fig.userData.hat.visible = !cap.visible;   // đội nón tù thì cất nón lá
      const free = !tk.anim && !tk.queue.length && !(tk.hold > performance.now()) && !tk.arrested;
      if (pr.act) {
        if (!free) { pr.act = null; tk.group.scale.set(1, 1, 1); continue; }
        if (this.act(pr, tk, dt, time)) { tk.group.position.copy(pr.act.base); tk.group.scale.set(1, 1, 1); if (pr.act.prop) B.scene.remove(pr.act.prop); pr.act = null; pr.next = 4 + Math.random() * 5; }
      } else if (free) {
        pr.next -= dt;
        if (pr.next <= 0 && ![...this.prisoners.values()].some(o => o.act)) pr.act = { kind: pick(['shake', 'shake', 'sigh', 'eat', 'dig', 'dig']), t: 0, base: tk.group.position.clone() };
      }
    }
    this.hole.scale.setScalar(Math.min(1.6, this.digs * 0.35) || 0.01);
  }

  act(pr, tk, dt, time) {
    const a = pr.act, t = (a.t += dt), p = tk.group.position, base = a.base;
    if (a.kind === 'shake') {          // ra lắc song sắt la làng
      const front = V(base.x, 0, this.cz + this.h - 0.2);
      const k = seg(t, 0, 0.3) * (1 - seg(t, 2.0, 2.3));
      p.copy(base.clone().lerp(front, ease(k)));
      if (t > 0.3 && t < 2.0) { p.x += Math.sin(time * 45) * 0.025; this.front.position.x = Math.sin(time * 45) * 0.012; }
      if (!a.a && t > 0.3) { a.a = 1; this.say(pick(['Oan quá!!', 'Thả tôi ra!!', 'Tôi vô tội mà! 😭', 'Cho tôi gọi về nhà!']), front, '#b71c1c', '#ffebee'); this.sfx('knock'); }
      if (!a.b && t > 1.2) { a.b = 1; this.guardSay('Trật tự!! 😠'); this.sfx('whistle'); }
      return t > 2.4;
    }
    if (a.kind === 'sigh') {           // ngồi thụp thở dài
      tk.group.scale.set(1 + 0.08 * Math.sin(seg(t, 0, 2) * Math.PI), 1 - 0.18 * Math.sin(seg(t, 0, 2) * Math.PI), 1);
      if (!a.a) { a.a = 1; this.say(pick(['Haizz... nhớ nhà quá', 'Biết vậy đừng vượt đèn đỏ...', 'Buồn ơi là buồn 🥲']), base, '#37474f', '#eceff1'); this.pop('😮‍💨', base.clone().add(V(0.3, 0.2, 0))); }
      return t > 2.2;
    }
    if (a.kind === 'eat') {            // ăn cơm tù
      if (!a.prop) {
        const g = new THREE.Group();
        const bw = new THREE.Mesh(new THREE.SphereGeometry(0.08, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat('#90a4ae')); bw.position.y = 0.08; g.add(bw);
        const r = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#fafafa', { roughness: 0.9 })); r.scale.y = 0.5; r.position.y = 0.08; g.add(r);
        const veg = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), mat('#43a047')); veg.position.set(0.02, 0.11, 0); g.add(veg);
        g.position.copy(base).add(V(0.05, 0, 0.26)); this.B.scene.add(g); a.prop = g;
        this.say(pick(['Cơm tù toàn rau muống 🥬', 'Ngon hơn cơm nhà 😋', 'Thêm chén nữa được hông?']), base, '#1a1a1a', '#fffde7'); this.sfx('nom');
      }
      p.y = Math.abs(Math.sin(t * 10)) * 0.04;
      return t > 2.4;
    }
    // đục tường bằng muỗng
    const wall = V(this.cx - this.h + 0.22, 0, this.cz + 0.12);
    const k = seg(t, 0, 0.35) * (1 - seg(t, 2.2, 2.5));
    p.copy(base.clone().lerp(wall, ease(k)));
    if (t > 0.35 && t < 2.2) { p.x += Math.sin(time * 35) * 0.02; if (Math.random() < 0.2) this.pop('💨', wall.clone().add(V(-0.15, -0.6, 0)), 0.22); }
    if (!a.a && t > 0.35) { a.a = 1; this.say(pick(['Cạch cạch... sắp thủng rồi 🥄', 'Suỵt! Đang đào hầm...', 'Thêm 1000 năm nữa thôi!']), wall, '#4e342e', '#fff3e0'); this.sfx('dig'); this.digs++; }
    if (!a.b && t > 1.6 && this.digs > 1) { a.b = 1; this.guardSay('Đào cái gì đó?! 🤨'); }
    return t > 2.6;
  }
}
