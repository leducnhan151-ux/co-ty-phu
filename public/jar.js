// Hũ chung: gấu trúc trắng đen ngồi trên núi vàng bạc châu báu.
// Càng nhiều tiền núi càng cao, gấu càng béo; no căng thì ngủ khò, phì bong bóng mũi.
// Nổ hũ: núi rung, BÙM! nổ tung bắn châu báu, gấu văng lên rồi rơi bịch, mếu máo, ngơ ngác.
import * as THREE from 'three';
import { mat, textSprite, emojiTexture } from './board3d.js';

const FONT = 'system-ui,"Segoe UI",Roboto,Arial,sans-serif';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = x => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
const lerp = (a, b, k) => a + (b - a) * k;
const LEAN = -0.22;   // ngửa nhẹ ra sau để mặt nhìn lên camera
const NFILL = 170;     // số món châu báu trên núi khi đầy
const MR = 0.85;      // bán kính chân núi

function canvasTex(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const flat = (geo, color, opts = {}) => new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, ...opts }));
const ball = (r, m, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), m); o.scale.set(sx, sy, sz); return o; };

export class LivingJar {
  constructor(B) {
    this.B = B;
    const G = this.group = new THREE.Group();
    G.position.set(0, 0, -0.1);
    G.scale.setScalar(1.1);
    const gold = this.gold = mat('#f7c325', { metalness: 0.85, roughness: 0.22, emissive: '#6b4500', emissiveIntensity: 0.35 });


    // J: quay về phía người xem. Bly: co giãn (thở, béo, xẹp)
    const J = this.J = new THREE.Group(); J.position.y = 0; J.rotation.order = 'YXZ'; G.add(J);
    const Bly = this.Bly = new THREE.Group(); J.add(Bly);
    const fur = this.fur = new THREE.MeshStandardMaterial({ color: '#f7f5f0', roughness: 0.7, emissive: '#2a2a2a', emissiveIntensity: 0.15 });
    this.furRich = new THREE.Color('#fbfaf6'); this.furPoor = new THREE.Color('#bdb7ad');
    const dark = mat('#1d1d20', { roughness: 0.75 });
    const cream = fur;
    const black = new THREE.MeshBasicMaterial({ color: '#111114' });

    // --- NÚI VÀNG BẠC CHÂU BÁU: chất từ xu, cọc xu, thỏi vàng, cọc đôla, ngọc, ngọc trai ---
    const silver = this.silver = mat('#eef3f8', { metalness: 0.45, roughness: 0.25, emissive: '#8a96a6', emissiveIntensity: 0.45 });
    const Mt = this.mound = new THREE.Group(); G.add(Mt);
    // lõi vàng lấp khe
    // lõi tối lấp khe + rừng cọc xu vàng/bạc xếp chồng cao thấp theo dáng núi
    this.heapG = new THREE.Mesh(new THREE.SphereGeometry(MR * 0.9, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat('#4a2e00', { roughness: 0.9 })); Mt.add(this.heapG);
    const edgeTex = (c1, c2) => { const t = canvasTex(32, 64, (x) => { for (let k = 0; k < 8; k++) { x.fillStyle = k % 2 ? c1 : c2; x.fillRect(0, k * 8, 32, 8); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 3); return t; };
    const sideG = new THREE.MeshStandardMaterial({ map: edgeTex('#f7c325', '#a06e00'), metalness: 0.5, roughness: 0.45, emissive: '#5a3800', emissiveIntensity: 0.35 });
    const sideS = new THREE.MeshStandardMaterial({ map: edgeTex('#eef2f6', '#8d97a3'), metalness: 0.45, roughness: 0.45, emissive: '#5a6270', emissiveIntensity: 0.3 });
    const topS = mat('#e3e9ef', { metalness: 0.5, roughness: 0.35, emissive: '#6a7280', emissiveIntensity: 0.3 });
    const towerG = new THREE.CylinderGeometry(0.085, 0.085, 1, 18); towerG.translate(0, 0.5, 0);
    this.towers = [];

    const gemM = ['#ff2d55', '#2ee87a', '#38a3ff', '#c06bff', '#00e5ff'].map(c => new THREE.MeshStandardMaterial({ color: c, metalness: 0.2, roughness: 0.08, emissive: c, emissiveIntensity: 0.5 }));
    const coinTex = canvasTex(128, 128, (x) => {
      x.fillStyle = '#f7c325'; x.beginPath(); x.arc(64, 64, 63, 0, 7); x.fill(); x.strokeStyle = '#b8860b'; x.lineWidth = 7; x.beginPath(); x.arc(64, 64, 50, 0, 7); x.stroke();
      x.fillStyle = '#8a5a00'; x.font = `900 64px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('₫', 64, 68);
    });
    const coinFace = new THREE.MeshStandardMaterial({ map: coinTex, metalness: 0.6, roughness: 0.3, emissive: '#4a3000', emissiveIntensity: 0.35 });
    for (let x = -MR; x <= MR; x += 0.15) for (let z = -MR; z <= MR; z += 0.15) {
      const ox = x + (Math.round(z / 0.15) % 2 ? 0.075 : 0), r = Math.hypot(ox, z);
      if (r > MR * 0.97) continue;
      const sv = Math.random() < 0.3, t = new THREE.Mesh(towerG, sv ? [sideS, topS, topS] : [sideG, coinFace, coinFace]);
      t.position.set(ox + (Math.random() - 0.5) * 0.03, 0, z + (Math.random() - 0.5) * 0.03);
      t.rotation.set((Math.random() - 0.5) * 0.12, Math.random() * 6, (Math.random() - 0.5) * 0.12);
      t.userData = { r, j: 0.75 + Math.random() * 0.4 }; t.castShadow = true; Mt.add(t); this.towers.push(t);
    }
    const billTex = canvasTex(256, 128, (x) => {
      x.fillStyle = '#cfe8c4'; x.fillRect(0, 0, 256, 128); x.strokeStyle = '#2e7d32'; x.lineWidth = 8; x.strokeRect(6, 6, 244, 116);
      x.fillStyle = '#2e7d32'; x.beginPath(); x.ellipse(128, 64, 34, 40, 0, 0, 7); x.fill();
      x.fillStyle = '#e8f5e9'; x.font = `900 52px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('$', 128, 68);
      x.fillStyle = '#1b5e20'; x.font = `900 30px ${FONT}`; x.fillText('100', 40, 34); x.fillText('100', 216, 98);
    });
    const billTop = new THREE.MeshStandardMaterial({ map: billTex, roughness: 0.7, emissive: '#1b3a1b', emissiveIntensity: 0.2 });
    const billSide = mat('#e9f5e1', { roughness: 0.9 });
    const strap = mat('#f5d06a', { roughness: 0.5 });
    const coinG = new THREE.CylinderGeometry(0.085, 0.085, 0.022, 20);
    const stackG = new THREE.CylinderGeometry(0.08, 0.08, 0.12, 20);
    const ingotG = new THREE.CylinderGeometry(0.07, 0.11, 0.09, 6); ingotG.scale(1.7, 1, 1);
    const barG = new THREE.BoxGeometry(0.22, 0.06, 0.1);
    const billG = new THREE.BoxGeometry(0.26, 0.06, 0.13);
    const gemG = new THREE.OctahedronGeometry(0.075);
    const pearlG = new THREE.SphereGeometry(0.055, 14, 10);
    const pearlM = mat('#fff8f0', { metalness: 0.3, roughness: 0.15, emissive: '#3a3020', emissiveIntensity: 0.3 });
    const make = (type, k) => {
      if (type === 'coin') return new THREE.Mesh(coinG, [gold, coinFace, coinFace]);
      if (type === 'coinS') return new THREE.Mesh(coinG, silver);
      if (type === 'stack') { const g = new THREE.Group(); const m = new THREE.Mesh(stackG, [gold, coinFace, coinFace]); m.position.y = 0.06; g.add(m);
        for (let q = 0; q < 4; q++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.081, 0.005, 4, 20), mat('#b8860b')); r.rotation.x = Math.PI / 2; r.position.y = 0.012 + q * 0.03; g.add(r); } return g; }
      if (type === 'bill') { const g = new THREE.Group(); const m = new THREE.Mesh(billG, [billSide, billSide, billTop, billTop, billSide, billSide]); m.position.y = 0.03; g.add(m);
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.065, 0.135), strap); b.position.y = 0.03; g.add(b); return g; }
      if (type === 'ingot') return new THREE.Mesh(ingotG, gold);
      if (type === 'bar') return new THREE.Mesh(barG, k % 2 ? gold : silver);
      if (type === 'gem') return new THREE.Mesh(gemG, gemM[k % gemM.length]);
      return new THREE.Mesh(pearlG, pearlM);
    };
    const TYPES = ['coin', 'bill', 'gem', 'stack', 'coinS', 'ingot', 'coin', 'bar', 'bill', 'pearl', 'coin', 'gem'];
    this.fill = []; this.fillShown = 0; this.fillTarget = 0; this.holdFill = 0;
    for (let k = 0; k < NFILL; k++) {
      const q = 1 - k / NFILL;                      // từ mép ngoài vào giữa
      const r = MR * (0.04 + 0.92 * Math.pow(q, 0.75)), a = k * 2.39996;
      const type = TYPES[k % TYPES.length];
      const m = make(type, k);
      m.traverse(o => { if (o.isMesh) o.castShadow = true; });
      m.scale.setScalar(1.45);
      m.userData = { a, r, ph: Math.random() * 6, gem: type === 'gem', spin: Math.random() * 6, lift: (k % 3) * 0.035 };
      m.visible = false; Mt.add(m); this.fill.push(m);
    }
    this.mh = 0.08; this.mhT = 0.08;     // chiều cao đỉnh núi

    // thân tròn vo trắng, vai đen
    const body = this.body = ball(0.5, fur, 1.12, 1, 1.02); body.position.y = 0.45; Bly.add(body);
    const shoulder = ball(0.5, dark, 1.14, 0.32, 1.04); shoulder.position.y = 0.66; Bly.add(shoulder);
    this.feet = [-1, 1].map(s => {
      const f = ball(0.15, dark, 1.05, 0.75, 1.35); f.position.set(s * 0.3, 0.09, 0.3); Bly.add(f);
      const pad = flat(new THREE.CircleGeometry(0.06, 16), '#f48fb1'); pad.position.set(s * 0.3, 0.1, 0.51); Bly.add(pad);
      return f;
    });
    const tailB = ball(0.09, fur); tailB.position.set(0, 0.15, -0.5); Bly.add(tailB);

    // tay đen
    this.arms = [-1, 1].map(s => {
      const pv = new THREE.Group(); pv.position.set(s * 0.46, 0.64, 0.18); Bly.add(pv);
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.2, 6, 12), dark); arm.position.y = -0.15; pv.add(arm);
      return { s, pv };
    });

    // --- ĐẦU ---
    const H = this.head = new THREE.Group(); H.position.set(0, 1.05, 0.04); Bly.add(H);
    const skull = ball(0.42, fur, 1.18, 0.95, 1); H.add(skull);
    const muzzle = ball(0.15, fur, 1.35, 0.8, 0.75); muzzle.position.set(0, -0.11, 0.33); H.add(muzzle);
    this.nose = ball(0.05, black, 1.5, 0.9, 0.9); this.nose.position.set(0, -0.05, 0.44); H.add(this.nose);
    // quầng mắt đen rủ xuống
    this.patches = [-1, 1].map(s => { const p = ball(0.1, dark, 0.95, 1.35, 0.4); p.position.set(s * 0.165, 0.02, 0.35); p.rotation.set(0, s * 0.3, s * 0.55); H.add(p); return p; });
    this.brows = [-1, 1].map(s => { const b = ball(0.03, dark, 1.6, 0.6, 0.5); b.position.set(s * 0.17, 0.17, 0.37); H.add(b); return b; });
    // tai đen tròn
    this.ears = [-1, 1].map(s => {
      const pv = new THREE.Group(); pv.position.set(s * 0.32, 0.27, -0.02); H.add(pv);
      const o = ball(0.13, dark, 1, 1, 0.6); o.position.y = 0.06; pv.add(o);
      pv.rotation.z = -s * 0.35;
      return { s, pv };
    });
    const crown = this.crown = new THREE.Group();
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.09, 20, 1, true), gold.clone()); band.material.side = THREE.DoubleSide; crown.add(band);
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * Math.PI * 2;
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 8), gold); sp.position.set(Math.cos(a) * 0.17, 0.1, Math.sin(a) * 0.17); crown.add(sp);
      const gem = ball(0.025, mat(['#e53935', '#43a047', '#1e88e5'][k % 3], { emissive: '#222' })); gem.position.set(Math.cos(a) * 0.175, 0.17, Math.sin(a) * 0.175); crown.add(gem);
    }
    crown.position.set(0.04, 0.42, -0.02); crown.rotation.z = -0.2; crown.visible = false; H.add(crown);

    // mắt
    const dollarTex = canvasTex(128, 128, (x) => {
      x.fillStyle = '#1b8f3a'; x.beginPath(); x.arc(64, 64, 62, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#ffe082'; x.font = `900 100px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('$', 64, 70);
    });
    const spiralTex = canvasTex(128, 128, (x) => {
      x.fillStyle = '#fff'; x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fill();
      x.strokeStyle = '#141414'; x.lineWidth = 9; x.beginPath();
      for (let a = 0; a < Math.PI * 6; a += 0.1) { const r = 4 + a * 3; x.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); }
      x.stroke();
    });
    this.eyes = [-1, 1].map(s => {
      const e = new THREE.Group(); e.position.set(s * 0.16, 0.035, 0.39); e.rotation.y = s * 0.28; H.add(e);
      const bl = ball(0.068, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25 }), 1, 1.1, 0.55); e.add(bl);
      const pupil = new THREE.Group(); pupil.position.z = 0.03; e.add(pupil);
      const pd = ball(0.046, new THREE.MeshPhysicalMaterial({ color: '#120c0a', roughness: 0.1, clearcoat: 1 }), 1, 1.1, 0.5); pupil.add(pd);
      const hl = ball(0.017, new THREE.MeshBasicMaterial({ color: '#fff' })); hl.position.set(0.018 * s, 0.022, 0.03); pupil.add(hl);
      const hl2 = ball(0.009, new THREE.MeshBasicMaterial({ color: '#fff' })); hl2.position.set(-0.015 * s, -0.02, 0.03); pupil.add(hl2);
      const shut = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.013, 6, 16, Math.PI), new THREE.MeshBasicMaterial({ color: '#ffffff' })); shut.position.z = 0.05; shut.visible = false; e.add(shut);
      const dollar = new THREE.Mesh(new THREE.CircleGeometry(0.08, 24), new THREE.MeshBasicMaterial({ map: dollarTex, transparent: true })); dollar.position.z = 0.055; dollar.visible = false; e.add(dollar);
      const spiral = new THREE.Mesh(new THREE.CircleGeometry(0.085, 24), new THREE.MeshBasicMaterial({ map: spiralTex, transparent: true })); spiral.position.z = 0.055; spiral.visible = false; e.add(spiral);
      return { s, e, bl, pupil, shut, dollar, spiral };
    });
    // miệng
    const M = this.mouth = new THREE.Group(); M.position.set(0, -0.15, 0.44); M.rotation.x = -0.2; H.add(M);
    this.hole = flat(new THREE.CircleGeometry(0.07, 24), '#3b0808'); M.add(this.hole);
    this.tongue = flat(new THREE.CircleGeometry(0.045, 20), '#ff6f91'); this.tongue.position.set(0, -0.03, 0.004); M.add(this.tongue);
    this.smile = new THREE.Group(); M.add(this.smile);
    [-1, 1].forEach(s => { const a = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.01, 6, 14, Math.PI), black); a.position.set(s * 0.035, 0, 0.01); a.rotation.z = Math.PI; this.smile.add(a); });
    this.frown = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.011, 6, 16, Math.PI), black); this.frown.position.set(0, -0.03, 0.01); M.add(this.frown);
    this.lickTongue = flat(new THREE.CircleGeometry(0.035, 16), '#ff6f91'); this.lickTongue.scale.set(0.8, 1, 1); this.lickTongue.position.z = 0.02; this.lickTongue.visible = false; M.add(this.lickTongue);
    this.cheeks = [-1, 1].map(s => {
      const c = flat(new THREE.CircleGeometry(0.06, 20), '#ff7fa0', { transparent: true, opacity: 0.55 });
      c.position.set(s * 0.29, -0.1, 0.35); c.rotation.y = s * 0.6; H.add(c); return c;
    });
    // bong bóng mũi khi ngủ
    this.bubble = ball(0.06, new THREE.MeshPhysicalMaterial({ color: '#bfe9ff', transparent: true, opacity: 0.5, roughness: 0, clearcoat: 1, depthWrite: false }));
    this.bubble.position.set(0.05, -0.05, 0.5); this.bubble.visible = false; H.add(this.bubble);

    G.traverse(o => { if (o.isMesh && !o.material.transparent) o.castShadow = true; });

    // --- hiệu ứng theo độ giàu ---
    const rayTex = canvasTex(512, 512, (x) => {
      const gr = x.createRadialGradient(256, 256, 40, 256, 256, 256);
      gr.addColorStop(0, 'rgba(255,193,7,1)'); gr.addColorStop(0.55, 'rgba(255,143,0,.6)'); gr.addColorStop(1, 'rgba(230,81,0,0)');
      x.fillStyle = gr; x.translate(256, 256);
      for (let k = 0; k < 16; k++) { x.rotate(Math.PI / 8); x.beginPath(); x.moveTo(0, 0); x.lineTo(-52, 256); x.lineTo(52, 256); x.closePath(); x.fill(); }
      x.beginPath(); x.arc(0, 0, 120, 0, Math.PI * 2); x.fill();
    });
    this.rays = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: rayTex, transparent: true, depthWrite: false, opacity: 0 }));
    this.rays.rotation.x = -Math.PI / 2; this.rays.position.y = 0.015; this.rays.renderOrder = 1; G.add(this.rays);
    const haloTex = canvasTex(256, 256, (x) => {
      const gr = x.createRadialGradient(128, 128, 0, 128, 128, 128);
      gr.addColorStop(0, 'rgba(255,214,64,.9)'); gr.addColorStop(0.45, 'rgba(255,160,0,.4)'); gr.addColorStop(1, 'rgba(255,120,0,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
    });
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false, opacity: 0 }));
    B.scene.add(this.halo);
    this.light = new THREE.PointLight('#ffc14d', 0, 5, 1.6); this.light.position.set(0, 1.9, 0.9); G.add(this.light);
    this.orbit = [];
    const oGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.025, 20);
    for (let k = 0; k < 8; k++) {
      const c = new THREE.Mesh(oGeo, gold); c.visible = false;
      c.userData = { a: k / 8 * Math.PI * 2, h: 0.8 + (k % 3) * 0.3, r: 1.05 + (k % 2) * 0.15, sp: 0.8 + (k % 4) * 0.12 };
      G.add(c); this.orbit.push(c);
    }
    const spTex = canvasTex(64, 64, (x) => {
      x.fillStyle = '#fff6c8'; x.translate(32, 32); x.beginPath();
      for (let k = 0; k < 8; k++) { const r = k % 2 ? 7 : 30, a = k * Math.PI / 4; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      x.closePath(); x.fill();
    });
    this.sparks = [];
    for (let k = 0; k < 18; k++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: spTex, transparent: true, depthWrite: false, color: '#ffd54a' }));
      s.visible = false; s.userData.life = -Math.random() * 2; G.add(s); this.sparks.push(s);
    }
    // bảng số tiền
    this.labelCv = document.createElement('canvas'); this.labelCv.width = 512; this.labelCv.height = 176;
    this.labelTex = new THREE.CanvasTexture(this.labelCv); this.labelTex.colorSpace = THREE.SRGBColorSpace;
    this.label = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.labelTex, depthTest: false, transparent: true }));
    this.label.scale.set(1.75, 0.6, 1); this.label.renderOrder = 9; G.add(this.label);

    B.scene.add(G);
    this.tier = 0; this.fat = 0; this.fatT = 0; this.shake = 0; this.pot = null;
    this.eat = null; this.pop = null; this.hic = null;
    this.hicIn = 8; this.hungryIn = 6; this.blinkIn = 2; this.blink = 0; this.droolIn = 1.5; this.snoreIn = 2; this.chirpIn = 5;
    this.drops = [];
    this.yaw = 0;
    this.setAmount(0);
  }

  setAmount(pot) {
    const prev = this.pot; this.pot = pot;
    const tier = this.tier = pot <= 0 ? 0 : pot < 200 ? 1 : pot < 500 ? 2 : 3;
    this.fatT = pot <= 0 ? -0.06 : Math.min(0.3, pot / 2800);
    this.fillTarget = pot <= 0 ? 0 : Math.max(2, Math.round(NFILL * Math.min(1, pot / 900)));
    this.mhT = 0.08 + 0.55 * Math.min(1, pot / 900);
    if (prev != null && pot < prev) this.holdFill = 7;    // giữ núi nguyên tới lúc nổ tung
    this.crown.visible = tier === 3;
    const c = this.labelCv, x = c.getContext('2d');
    x.clearRect(0, 0, c.width, c.height);
    x.fillStyle = '#7a0d0d'; x.beginPath(); x.roundRect(76, 4, 360, 50, 25); x.fill();
    x.strokeStyle = '#f7c325'; x.lineWidth = 4; x.stroke();
    x.font = `900 30px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ffe082';
    x.fillText(['😢 GẤU ĐÓI', '🐼 HŨ CHUNG', '🐼 HŨ CHUNG 😋', '😴 NGỦ TRÊN NÚI VÀNG'][tier], 256, 31);
    const bg = x.createLinearGradient(0, 56, 0, 170); bg.addColorStop(0, '#d32f2f'); bg.addColorStop(1, '#8a0f0f');
    x.fillStyle = bg; x.beginPath(); x.roundRect(30, 58, 452, 112, 56); x.fill();
    x.strokeStyle = '#f7c325'; x.lineWidth = 8; x.stroke();
    const tg = x.createLinearGradient(0, 80, 0, 150); tg.addColorStop(0, '#fff8d0'); tg.addColorStop(0.5, '#ffd54a'); tg.addColorStop(1, '#f39c12');
    x.font = `900 70px ${FONT}`; x.fillStyle = tg; x.strokeStyle = '#5a0000'; x.lineWidth = 6;
    const txt = `${pot.toLocaleString('vi-VN')}tr`;
    x.strokeText(txt, 256, 117); x.fillText(txt, 256, 117);
    this.labelTex.needsUpdate = true;
  }

  // Có tiền bỏ vào: há miệng đớp xu, nhai, xoa bụng
  feed() {
    if (this.pop) return;
    this.eat = { t: 0, said: false };
    this.shake = Math.max(this.shake, 0.25);
    for (let k = 0; k < 3; k++) this.spawnDrop('coin', k * 0.08);
  }

  // Nổ hũ: bụng phình, cửa bật tung phun vàng, xẹp lép mếu máo, ngơ ngác rồi phồng lại
  burst() { this.eat = null; this.hic = null; this.pop = { t: 0, said: {} }; this.shake = 1.4; }

  mouthWorld() { return this.mouth.localToWorld(new THREE.Vector3(0, 0, 0.03)); }
  spewWorld() { return this.mound.localToWorld(new THREE.Vector3(0, this.mh * 0.8, 0.45)); }

  say(text, color = '#ffe082', size = 0.8) {
    const sp = textSprite(text, color); sp.scale.multiplyScalar(size);
    const p = this.group.localToWorld(new THREE.Vector3((this.sayK = -(this.sayK || 1)) * 0.8, 1.75, 0.4));
    this.B.addFloater(sp, { from: p, dur: 1.4, rise: 0.8 });
  }
  emo(e, side = 1) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture(e), transparent: true, depthTest: false }));
    sp.scale.set(0.55, 0.55, 0.55); sp.renderOrder = 11;
    this.B.addFloater(sp, { from: this.group.localToWorld(new THREE.Vector3(0.55 * side, 1.95, 0.3)), dur: 1.6, rise: 0.9 });
  }
  sfx(n) { this.B.onSfx && this.B.onSfx(n); }

  spawnDrop(kind, delay = 0, side = 1) {
    const water = kind === 'drool' || kind === 'tear';
    const geo = water ? new THREE.SphereGeometry(kind === 'tear' ? 0.04 : 0.035, 8, 6) : new THREE.CylinderGeometry(0.075, 0.075, 0.022, 14);
    const m = new THREE.Mesh(geo, water ? new THREE.MeshStandardMaterial({ color: kind === 'tear' ? '#7fd3ff' : '#cfefff', transparent: true, opacity: 0.9, roughness: 0.1 }) : this.gold);
    m.visible = false; this.B.scene.add(m);
    this.drops.push({ kind, m, t: -delay, sx: (Math.random() - 0.5) * 0.5, side });
  }

  updateDrops(dt) {
    const mouth = this.mouthWorld();
    this.drops = this.drops.filter(d => {
      d.t += dt; if (d.t < 0) return true;
      const m = d.m; m.visible = true;
      let done = false;
      if (d.kind === 'coin') {            // từ trên trời rơi vào miệng
        const k = d.t / 0.4;
        const from = mouth.clone().add(new THREE.Vector3(d.sx, 1.6, 0.6));
        m.position.copy(from.lerp(mouth, ease(k)));
        m.rotation.x += dt * 12; done = k >= 1;
      } else if (d.kind === 'hic') {      // nấc ra 1 đồng xu vọt lên rồi rơi lại vào miệng
        const k = d.t / 1.0;
        m.position.copy(mouth).add(new THREE.Vector3(d.side * Math.sin(k * Math.PI) * 0.35, Math.sin(k * Math.PI) * 1.1, 0.15));
        m.rotation.z += dt * 14; done = k >= 1;
      } else if (d.kind === 'tear') {     // nước mắt văng ra hai bên
        const k = d.t / 0.8;
        const p = this.eyes[d.side > 0 ? 1 : 0].e.localToWorld(new THREE.Vector3(0, -0.05, 0.05));
        m.position.copy(p).add(new THREE.Vector3(d.side * k * 0.45, 0.25 * Math.sin(k * Math.PI) - k * k * 0.7, k * 0.1));
        m.material.opacity = 0.9 * (1 - k * 0.5); done = k >= 1;
      } else {                             // nước miếng chảy xuống
        const k = d.t / 0.9;
        const p = this.mouth.localToWorld(new THREE.Vector3(0.05, -0.04, 0.03));
        m.position.copy(p).add(new THREE.Vector3(0, -k * k * 0.55, 0));
        m.scale.set(1, 1 + k * 1.5, 1); m.material.opacity = 0.85 * (1 - k * 0.6); done = k >= 1;
      }
      if (done) { this.B.scene.remove(m); return false; }
      return true;
    });
  }

  update(dt, time, lookAt) {
    const { J, Bly, tier } = this;
    const cam = this.B.camera.position;
    const gw = this.group.getWorldPosition(new THREE.Vector3());
    const want = Math.atan2(cam.x - gw.x, cam.z - gw.z) + Math.sin(time * 0.7) * 0.15;
    let dy = want - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.yaw += dy * Math.min(1, dt * 3);
    J.rotation.y = this.yaw;
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      const a = Math.min(1, this.shake) * 0.12;
      J.rotation.z = Math.sin(time * 40) * a; J.rotation.x = LEAN + Math.cos(time * 33) * a;
    } else { J.rotation.z = 0; J.rotation.x = LEAN; }
    this.fat += (this.fatT - this.fat) * Math.min(1, dt * 2);

    // mặc định theo độ giàu
    const sleepy = tier === 3 && !this.eat && !this.pop;
    let open = 0, sx = 1, sy = 1, jumpY = 0, cheek = 1, eyeY = 1, eyeS = 1, dollar = false, dizzy = false, shut = sleepy;
    let brow = tier === 0 ? -1 : 0.3, sad = tier === 0, earDrop = tier === 0 ? 1 : 0, tongueOut = 0, rub = tier >= 2 ? 0.5 : 0;
    let quake = 0, wobble = 0, headTilt = sleepy ? Math.sin(time * 0.9) * 0.12 + 0.1 : 0, lookSide = 0;
    const breath = Math.sin(time * (sleepy ? 1.3 : tier === 0 ? 1.6 : 2.4)) * (sleepy ? 0.045 : 0.025);

    // ăn
    if (this.eat) {
      const e = this.eat, t = (e.t += dt);
      if (t < 0.4) { open = ease(t / 0.35) * 1.2; eyeY = 1.2; eyeS = 1.15; brow = 0.9; earDrop = -0.4; }
      else if (t < 1.2) {
        open = 0.15 + Math.abs(Math.sin((t - 0.4) * 15)) * 0.6; cheek = 1.5; rub = 1; sy = 1 + Math.abs(Math.sin((t - 0.4) * 8)) * 0.05;
        if (!e.said) { e.said = true; this.say('MĂM MĂM!', '#ffe082'); this.sfx('nom'); }
      } else if (t < 1.9) { open = 0.35; tongueOut = Math.sin((t - 1.2) / 0.7 * Math.PI); dollar = true; rub = 1; brow = 0.8; }
      else this.eat = null;
    }
    // nấc cụt khi bụng khá đầy
    if (!this.eat && !this.pop && tier === 2) {
      this.hicIn -= dt;
      if (this.hicIn <= 0) { this.hicIn = 7 + Math.random() * 6; this.hic = { t: 0 }; this.say('HỨC!', '#ffffff', 0.7); this.sfx('hic'); this.spawnDrop('hic'); }
    }
    if (this.hic) {
      const t = (this.hic.t += dt);
      if (t < 0.45) { const k = Math.sin(t / 0.45 * Math.PI); jumpY = k * 0.18; open = Math.max(open, k * 0.8); eyeS = 1 + k * 0.25; }
      else this.hic = null;
    }
    // đói
    if (!this.pop && tier === 0) {
      this.hungryIn -= dt;
      if (this.hungryIn <= 0) { this.hungryIn = 10 + Math.random() * 6; this.say('Bụng rỗng tuếch...', '#ffffff', 0.62); this.emo('🥺'); this.sfx('growl'); this.shake = 0.4; }
    }
    // kêu ríu rít khi vui
    if (!this.pop && !this.eat && (tier === 1 || tier === 2)) {
      this.chirpIn -= dt;
      if (this.chirpIn <= 0) { this.chirpIn = 6 + Math.random() * 5; this.chirp = 0.6; this.say('Ư ư~ thêm xu đi!', '#ffe0b2', 0.55); this.sfx('squeak'); }
    }
    if (this.chirp > 0) { this.chirp -= dt; earDrop = -0.5 * Math.abs(Math.sin(this.chirp * 20)); jumpY = Math.abs(Math.sin(this.chirp * 10)) * 0.06; }
    // no căng: ngủ khò, phì bong bóng mũi, chảy dãi
    let bub = 0;
    if (sleepy) {
      bub = 0.4 + 1.3 * (0.5 + 0.5 * Math.sin(time * 1.3));
      this.snoreIn -= dt;
      if (this.snoreIn <= 0) { this.snoreIn = 5 + Math.random() * 3; this.say('Khò... khò...', '#e1f5fe', 0.6); this.emo('💤', -1); this.sfx('snore'); }
      this.droolIn -= dt;
      if (this.droolIn <= 0) { this.droolIn = 1.6 + Math.random(); this.spawnDrop('drool'); }
      open = 0.2; rub = 0.7; brow = 0.2;
    }
    // nổ hũ
    if (this.pop) {
      const p = this.pop, t = (p.t += dt), sd = p.said;
      if (t < 1.4) {          // núi rung bần bật, gấu hoảng hốt bám chặt
        const k = t / 1.4;
        quake = k; eyeS = 1.35; eyeY = 1.2; brow = 1; cheek = 1.6; earDrop = -0.6; open = 0.5 * k;
        jumpY = Math.abs(Math.sin(t * 30)) * 0.04 * k;
        if (!sd.a) { sd.a = 1; this.say('Ơ ơ... núi rung!', '#ffcc80', 0.72); this.sfx('growl'); }
      } else if (t < 2.8) {   // BÙM! núi nổ tung, gấu văng lên rồi rơi bịch
        const k = (t - 1.4) / 1.0;
        if (k < 1) { jumpY = Math.sin(k * Math.PI) * 1.3; sx = 0.9; sy = 1.15; }
        else { const q = (t - 2.4) / 0.4; sy = 1 - Math.sin(q * Math.PI) * 0.3; sx = 1 + Math.sin(q * Math.PI) * 0.2; if (!sd.l) { sd.l = 1; this.sfx('bop'); this.shake = 0.5; } }
        open = 1.3; eyeS = 1.5; dizzy = true; brow = 1; earDrop = -0.8;
        if (!sd.b) { sd.b = 1; this.say('BÙMMM!!!', '#ffeb3b', 1.2); this.sfx('bang'); this.holdFill = 0; }
      } else if (t < 5.0) {   // xẹp lép, mếu máo khóc
        const k = ease((t - 2.8) / 0.4);
        sx = lerp(1, 0.86, k); sy = lerp(1, 0.88, k); sad = true; brow = -1; earDrop = 1;
        wobble = Math.sin(t * 22) * 0.12; eyeY = 0.85;
        if (!sd.c) { sd.c = 1; this.say('Huhu... hết sạch rồi!', '#bbdefb', 0.68); this.emo('😭'); this.sfx('sob'); }
        p.tearIn = (p.tearIn ?? 0) - dt;
        if (p.tearIn <= 0) { p.tearIn = 0.18; this.spawnDrop('tear', 0, -1); this.spawnDrop('tear', 0.05, 1); }
      } else if (t < 6.4) {   // ngơ ngác, cửa từ từ đóng
        const k = (t - 5.0) / 1.4;
        sx = 0.86; sy = 0.88; eyeS = 1.3; brow = 0.6; earDrop = 0.2;
        lookSide = Math.sin(k * Math.PI * 3) * 0.5; headTilt = 0.25;
        if (!sd.d) { sd.d = 1; this.emo('❓'); this.say('Ủa... núi vàng đâu?', '#ffffff', 0.6); }
      } else if (t < 7.1) {
        const k = ease((t - 6.4) / 0.6);
        sx = lerp(0.86, 1, k) + Math.sin(k * Math.PI) * 0.1; sy = lerp(0.88, 1, k); jumpY = Math.sin(k * Math.PI) * 0.15;
        if (!sd.e) { sd.e = 1; this.sfx('bop'); }
      } else this.pop = null;
    }

    // núi châu báu
    if (this.holdFill > 0) this.holdFill -= dt;
    else {
      this.mh += (this.mhT - this.mh) * Math.min(1, dt * (this.mhT < this.mh ? 8 : 2));
      if (this.fillShown !== this.fillTarget) {
        this.fillAcc = (this.fillAcc || 0) + dt * (this.fillShown > this.fillTarget ? 60 : 18);
        while (this.fillAcc >= 1 && this.fillShown !== this.fillTarget) { this.fillAcc -= 1; this.fillShown += Math.sign(this.fillTarget - this.fillShown); }
      }
    }
    const mh = this.mh;
    this.heapG.scale.y = mh / MR * 0.85;
    this.towers.forEach(t => { const q = t.userData.r / MR; t.scale.y = Math.max(0.02, mh * Math.sqrt(Math.max(0, 1 - q * q)) * t.userData.j + 0.025); });
    this.mound.position.set(Math.sin(time * 47) * 0.03 * quake, 0, Math.cos(time * 41) * 0.03 * quake);
    const up = new THREE.Vector3(0, 1, 0), nrm = new THREE.Vector3(), qs = new THREE.Quaternion(), qn = new THREE.Quaternion();
    this.fill.forEach((m, i) => {
      m.visible = i < this.fillShown;
      if (!m.visible) return;
      const u = m.userData, x = Math.cos(u.a) * u.r, z = Math.sin(u.a) * u.r, q = u.r / MR;
      const y = mh * Math.sqrt(Math.max(0, 1 - q * q));
      m.position.set(x, y + (quake ? Math.abs(Math.sin(time * 40 + i)) * 0.05 * quake : 0), z);
      nrm.set(x / (MR * MR), y / Math.max(0.01, mh * mh), z / (MR * MR)).normalize();
      qn.setFromUnitVectors(up, nrm); qs.setFromAxisAngle(up, u.spin + (u.gem ? time * 1.5 : 0));
      m.quaternion.copy(qn).multiply(qs);
      m.position.addScaledVector(nrm, u.lift);
      if (u.gem) m.position.y += 0.05 + Math.sin(time * 2 + u.ph) * 0.015;
    });

    this.fur.color.lerpColors(this.furPoor, this.furRich, tier === 0 ? 0 : 1);
    // chớp mắt
    this.blinkIn -= dt;
    if (this.blinkIn <= 0) { this.blinkIn = 2 + Math.random() * 3; this.blink = 0.14; }
    if (this.blink > 0) { this.blink -= dt; if (!dizzy && !shut) eyeY = 0.1; }

    const xz = (1 + this.fat) * sx * (1 + breath);
    Bly.scale.set(xz, sy * (1 - this.fat * 0.15) * (1 - breath * 0.6), xz);
    J.position.y = mh - 0.08 + jumpY;
    this.head.rotation.z = headTilt;
    this.head.rotation.y = lookSide;

    // mắt nhìn theo người đang tới lượt
    let lx = 0, ly = 0;
    if (lookAt) {
      const loc = this.head.worldToLocal(lookAt.clone());
      lx = clamp(loc.x / 3, -1, 1); ly = clamp(-0.4 + (loc.y + 0.3) / 4, -1, 0.4);
    }
    this.eyes.forEach(E => {
      E.e.scale.set(eyeS, eyeY * eyeS, eyeS);
      E.pupil.position.set(lx * 0.02, ly * 0.02, 0.05);
      E.bl.visible = !shut; E.pupil.visible = !shut && !dizzy && !dollar;
      E.shut.visible = shut;
      E.dollar.visible = dollar && !dizzy && !shut; E.dollar.rotation.z = dollar ? Math.sin(time * 6) * 0.2 : 0;
      E.spiral.visible = dizzy; E.spiral.rotation.z = -time * 8 * E.s;
    });
    this.brows.forEach((b, i) => {
      const s = i ? 1 : -1;
      b.position.y = 0.17 + brow * 0.025 + (eyeS - 1) * 0.08;
      b.rotation.z = s * (sad ? 0.5 : -brow * 0.2);
    });
    this.ears.forEach(E => { E.pv.rotation.z = -E.s * (0.35 + earDrop * 0.75); E.pv.rotation.x = earDrop * 0.4; });
    // miệng
    const o = clamp(open, 0, 1.4);
    this.hole.visible = this.tongue.visible = o > 0.12;
    this.hole.scale.set(1 + o * 0.2, o * (sleepy ? 0.6 : 1), 1);
    this.tongue.scale.set(1, clamp(o, 0, 1) * 0.8, 1); this.tongue.position.y = -0.03 * o;
    this.smile.visible = o <= 0.12 && !sad;
    this.frown.visible = o <= 0.12 && sad;
    this.frown.rotation.z = wobble; this.frown.position.y = -0.02 + Math.abs(wobble) * 0.05;
    this.lickTongue.visible = tongueOut > 0.05;
    this.lickTongue.position.set(Math.sin(time * 9) * 0.04 * tongueOut, -0.03 - (o > 0.12 ? o * 0.05 : 0.02), 0.02);
    this.lickTongue.scale.set(0.8, 0.6 + tongueOut * 0.8, 1);
    this.cheeks.forEach(c => { c.scale.setScalar(cheek); c.material.opacity = clamp(0.45 + (cheek - 1) * 0.5, 0, 0.9); });
    this.bubble.visible = bub > 0;
    if (bub > 0) this.bubble.scale.setScalar(bub);
    // tay: xoa bụng khi no, giơ lên khi phình, dụi mắt khi khóc
    this.arms.forEach(A => {
      if (this.pop && this.pop.t < 2.8) { A.pv.rotation.set(-0.4, 0, A.s * (1.3 + Math.sin(time * 20) * 0.2)); return; }
      if (this.pop && this.pop.t < 5) { A.pv.rotation.set(-1.6 + Math.sin(time * 22) * 0.15, 0, -A.s * 0.5); return; }
      const r = rub, w = Math.sin(time * (sleepy ? 1.3 : 5) + A.s) * 0.18 * r;
      A.pv.rotation.set(lerp(0, -0.75, r) + w, 0, lerp(A.s * 0.35, -A.s * 0.55, r));
    });

    // hiệu ứng giàu
    const pulse = 0.5 + 0.5 * Math.sin(time * (tier === 3 ? 5 : 2.5));
    const glow = [0, 0.35, 0.6, 0.9][tier] + pulse * [0, 0.08, 0.12, 0.25][tier];
    this.rays.material.opacity = Math.min(1, glow * 1.1);
    this.rays.rotation.z = time * (0.15 + tier * 0.12);
    this.rays.scale.setScalar(0.8 + tier * 0.18 + pulse * 0.05 * tier);
    this.halo.material.opacity = glow * 0.75;
    this.halo.scale.setScalar(2.2 + tier * 0.45 + pulse * 0.3);
    const ctr = this.group.localToWorld(new THREE.Vector3(0, 1.0, 0));
    const away = ctr.clone().sub(cam).setY(0).normalize();
    this.halo.position.copy(ctr).addScaledVector(away, 0.9).setY(ctr.y + 0.2);
    this.light.intensity = [0.6, 1.4, 2.2, 3.2][tier] * (0.8 + pulse * 0.3);
    const nOrbit = tier === 3 ? 8 : tier === 2 ? 4 : 0;
    this.orbit.forEach((c, i) => {
      c.visible = i < nOrbit; if (!c.visible) return;
      const u = c.userData, a = u.a + time * u.sp;
      c.position.set(Math.cos(a) * u.r, u.h + Math.sin(time * 2 + i) * 0.12, Math.sin(a) * u.r);
      c.rotation.set(Math.PI / 2, 0, -a + time * 3);
    });
    const nSpark = [0, 5, 10, 18][tier];
    this.sparks.forEach((s, i) => {
      const u = s.userData;
      if (i >= nSpark) { s.visible = false; return; }
      u.life += dt;
      if (u.life < 0) { s.visible = false; return; }
      if (u.life > 1.6 || !u.v) {
        const a = Math.random() * Math.PI * 2, r = 0.75 + Math.random() * 0.5;
        u.v = new THREE.Vector3(Math.cos(a) * r, 0.3 + Math.random() * 1.0, Math.sin(a) * r); u.life = 0; u.sz = 0.1 + Math.random() * 0.12;
      }
      const k = u.life / 1.6; s.visible = true;
      s.position.set(u.v.x, u.v.y + k * 1.1, u.v.z);
      s.scale.setScalar(u.sz * Math.sin(k * Math.PI) * 1.6);
      s.material.opacity = Math.sin(k * Math.PI); s.material.rotation = time * 3 + i;
    });
    this.label.position.y = 2.15 + this.mh + Math.sin(time * 2) * 0.05 + this.fat * 0.3;
    this.updateDrops(dt);
  }
}
