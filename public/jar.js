// Hũ chung "sống": có mắt, miệng, tay. Bỏ tiền vào thì đớp, nhai, liếm mép.
// Càng nhiều tiền càng béo, mắt thành $. Nổ hũ thì ói tiền rồi xẹp lép.
import * as THREE from 'three';
import { mat, textSprite, emojiTexture } from './board3d.js';

const FONT = 'system-ui,"Segoe UI",Roboto,Arial,sans-serif';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = x => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
const lerp = (a, b, k) => a + (b - a) * k;
const LEAN = -0.22;   // ngửa nhẹ ra sau để mặt nhìn lên camera

function canvasTex(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const flat = (geo, color, opts = {}) => new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, ...opts }));

export class LivingJar {
  constructor(B) {
    this.B = B;
    const G = this.group = new THREE.Group();
    G.position.set(0, 0, -0.1);
    G.scale.setScalar(1.1);
    const gold = this.gold = mat('#f7c325', { metalness: 0.85, roughness: 0.22, emissive: '#6b4500', emissiveIntensity: 0.35 });
    const red = this.red = new THREE.MeshPhysicalMaterial({ color: '#d0181f', roughness: 0.25, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.1, emissive: '#3a0000', emissiveIntensity: 0.2 });

    // bệ: đế sơn mài đỏ + núi tiền vàng, thỏi vàng
    const ped = new THREE.Group();
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.95, 0.14, 8), mat('#7a0d0d', { roughness: 0.35 })); p1.position.y = 0.07;
    const p1r = new THREE.Mesh(new THREE.CylinderGeometry(0.87, 0.87, 0.03, 8), gold); p1r.position.y = 0.15;
    ped.add(p1, p1r); ped.rotation.y = Math.PI / 8;
    const heap = new THREE.Mesh(new THREE.SphereGeometry(0.78, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), gold); heap.scale.y = 0.22; heap.position.y = 0.15; ped.add(heap);
    const cg = new THREE.CylinderGeometry(0.09, 0.09, 0.025, 14);
    for (let k = 0; k < 22; k++) {
      const a = k * 2.4, r = 0.45 + (k % 3) * 0.12;
      const c = new THREE.Mesh(cg, gold); c.position.set(Math.cos(a) * r, 0.2 + (0.78 - r) * 0.18, Math.sin(a) * r); c.rotation.set((k % 5) * 0.3, 0, (k % 3) * 0.25); ped.add(c);
    }
    const ig = new THREE.CylinderGeometry(0.07, 0.11, 0.08, 6); ig.scale(1.7, 1, 1);
    for (let k = 0; k < 4; k++) { const m = new THREE.Mesh(ig, gold); const a = k * 1.57 + 0.6; m.position.set(Math.cos(a) * 0.62, 0.22, Math.sin(a) * 0.62); m.rotation.y = -a; ped.add(m); }
    G.add(ped);

    // thân cóc: J quay mặt về phía người xem, Bly co giãn (thở, béo, xẹp)
    const J = this.J = new THREE.Group(); J.position.y = 0.26; J.rotation.order = 'YXZ'; G.add(J);
    const Bly = this.Bly = new THREE.Group(); J.add(Bly);
    const skin = this.skin = new THREE.MeshPhysicalMaterial({ color: '#f5c02a', metalness: 0.35, roughness: 0.32, clearcoat: 0.8, emissive: '#6b4500', emissiveIntensity: 0.45 });
    this.skinRich = new THREE.Color('#f2b81c'); this.skinPoor = new THREE.Color('#9c8a5c');
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 32, 20), skin); body.scale.set(1.22, 0.78, 1.12); body.position.y = 0.42; Bly.add(body);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 16), mat('#ffe08a', { metalness: 0.4, roughness: 0.35, emissive: '#5a4500', emissiveIntensity: 0.2 }));
    belly.scale.set(1.15, 0.72, 0.7); belly.position.set(0, 0.34, 0.3); Bly.add(belly);
    // mụn đỏ xanh trên lưng (như ngọc)
    for (let k = 0; k < 9; k++) {
      const a = -Math.PI * 0.85 + k * 0.2 * Math.PI, r = 0.42;
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), mat(k % 2 ? '#e53935' : '#2e7d32', { metalness: 0.3, roughness: 0.3, emissive: '#200' }));
      d.position.set(Math.sin(a) * r * 1.1, 0.7 - Math.abs(Math.cos(a)) * 0.05, Math.cos(a) * r - 0.1); Bly.add(d);
    }
    // 3 chân: 2 chân trước (xoa được) + 1 chân sau thành đuôi
    const foot = (s) => { const f = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), skin); f.scale.set(1.4, 0.45, 1.3); return f; };
    const back = foot(); back.position.set(0, 0.05, -0.62); back.scale.set(1.6, 0.5, 1.8); Bly.add(back);
    // gáy: núm vàng / vương miện
    this.knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), mat('#e53935', { emissive: '#400' })); this.knob.position.set(0, 0.86, -0.05); Bly.add(this.knob);
    const crown = this.crown = new THREE.Group();
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.1, 20, 1, true), gold.clone()); band.material.side = THREE.DoubleSide; crown.add(band);
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * Math.PI * 2;
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 8), gold); sp.position.set(Math.cos(a) * 0.2, 0.12, Math.sin(a) * 0.2); crown.add(sp);
      const gem = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), mat(['#e53935', '#43a047', '#1e88e5'][k % 3], { emissive: '#222' })); gem.position.set(Math.cos(a) * 0.205, 0.2, Math.sin(a) * 0.205); crown.add(gem);
    }
    crown.position.set(0, 0.86, -0.08); crown.rotation.z = 0.18; crown.visible = false; Bly.add(crown);

    // --- MẶT ---
    const F = this.face = new THREE.Group(); Bly.add(F);
    const white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 });
    const black = new THREE.MeshBasicMaterial({ color: '#141414' });
    const dollarTex = canvasTex(128, 128, (x) => {
      x.fillStyle = '#1b8f3a'; x.beginPath(); x.arc(64, 64, 62, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#ffe082'; x.font = `900 100px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('$', 64, 70);
    });
    const spiralTex = canvasTex(128, 128, (x) => {
      x.strokeStyle = '#141414'; x.lineWidth = 9; x.beginPath();
      for (let a = 0; a < Math.PI * 6; a += 0.1) { const r = 4 + a * 3; x.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); }
      x.stroke();
    });
    // mắt lồi trên đỉnh đầu
    this.eyes = [-1, 1].map(s => {
      const sock = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 14), skin); sock.position.set(s * 0.27, 0.74, 0.22); F.add(sock);
      const e = new THREE.Group(); e.position.set(s * 0.27, 0.8, 0.3); e.rotation.set(-0.35, s * 0.3, 0); F.add(e);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.15, 24, 16), white); ball.scale.z = 0.75; e.add(ball);
      const pupil = new THREE.Group(); pupil.position.z = 0.1; e.add(pupil);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), black); dot.scale.set(1, 1.25, 0.5); pupil.add(dot);
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff' })); hl.position.set(0.025, 0.035, 0.03); pupil.add(hl);
      const dollar = new THREE.Mesh(new THREE.CircleGeometry(0.09, 24), new THREE.MeshBasicMaterial({ map: dollarTex, transparent: true })); dollar.position.z = 0.115; dollar.visible = false; e.add(dollar);
      const spiral = new THREE.Mesh(new THREE.CircleGeometry(0.11, 24), new THREE.MeshBasicMaterial({ map: spiralTex, transparent: true })); spiral.position.z = 0.115; spiral.visible = false; e.add(spiral);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.03), mat('#6d4c00')); brow.position.set(0, 0.19, 0.04); e.add(brow);
      return { s, e, ball, pupil, dollar, spiral, brow };
    });
    // miệng rộng ngang mặt
    const M = this.mouth = new THREE.Group(); M.position.set(0, 0.47, 0.6); M.rotation.x = -0.25; M.scale.set(2.1, 1.1, 1); F.add(M);
    this.hole = flat(new THREE.CircleGeometry(0.17, 32), '#3b0808'); M.add(this.hole);
    this.tongue = flat(new THREE.CircleGeometry(0.1, 24), '#ff6f91'); this.tongue.position.set(0, -0.07, 0.006); M.add(this.tongue);
    this.teeth = new THREE.Group(); M.add(this.teeth);   // cóc không có răng
    this.smile = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.016, 8, 24, Math.PI), black); this.smile.position.z = 0.01; M.add(this.smile);
    this.lickTongue = flat(new THREE.CircleGeometry(0.07, 20), '#ff6f91'); this.lickTongue.scale.set(0.6, 0.7, 1); this.lickTongue.position.z = 0.03; this.lickTongue.visible = false; M.add(this.lickTongue);
    // đồng xu ngậm ở miệng (lỗ vuông)
    const cointex = canvasTex(128, 128, (x) => {
      x.fillStyle = '#f7c325'; x.beginPath(); x.arc(64, 64, 63, 0, 7); x.fill(); x.strokeStyle = '#b8860b'; x.lineWidth = 6; x.beginPath(); x.arc(64, 64, 52, 0, 7); x.stroke();
      x.fillStyle = '#7a4f00'; x.fillRect(48, 48, 32, 32); x.fillStyle = '#8a5a00'; x.font = `900 22px ${FONT}`; x.textAlign = 'center'; x.fillText('LỘC', 64, 40); x.fillText('TÀI', 64, 104);
    });
    const cm = new THREE.MeshStandardMaterial({ map: cointex, metalness: 0.6, roughness: 0.3, emissive: '#3a2600', emissiveIntensity: 0.3 });
    const mouthCoin = this.mouthCoin = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 28), [gold, cm, cm]);
    mouthCoin.rotation.x = Math.PI / 2 - 0.25; mouthCoin.position.set(0, 0.36, 0.7); F.add(mouthCoin);
    // túi họng phồng xẹp
    this.sac = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 12), mat('#fff0b3', { roughness: 0.3, emissive: '#4a3a00', emissiveIntensity: 0.15 }));
    this.sac.position.set(0, 0.3, 0.55); this.sac.scale.set(1.3, 0.7, 0.8); F.add(this.sac);
    // má hồng
    this.cheeks = [-1, 1].map(s => {
      const c = flat(new THREE.CircleGeometry(0.08, 24), '#ff7fa0', { transparent: true, opacity: 0.55 });
      c.position.set(s * 0.5, 0.52, 0.48); c.rotation.y = s * 0.75; F.add(c); return c;
    });
    // 2 chân trước (ngắn, bàn chân màng)
    this.arms = [-1, 1].map(s => {
      const pv = new THREE.Group(); pv.position.set(s * 0.45, 0.4, 0.38); Bly.add(pv);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.3, 10), skin); arm.position.y = -0.15; pv.add(arm);
      const hand = foot(); hand.position.y = -0.3; pv.add(hand);
      return { s, pv };
    });
    G.traverse(o => { if (o.isMesh) o.castShadow = true; });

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
    this.light = new THREE.PointLight('#ffc14d', 0, 5, 1.6); this.light.position.set(0, 1.9, 0.6); G.add(this.light);
    this.orbit = [];
    const oGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.025, 20);
    for (let k = 0; k < 8; k++) {
      const c = new THREE.Mesh(oGeo, gold); c.visible = false;
      c.userData = { a: k / 8 * Math.PI * 2, h: 0.8 + (k % 3) * 0.3, r: 1.0 + (k % 2) * 0.15, sp: 0.8 + (k % 4) * 0.12 };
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
    // trạng thái
    this.tier = 0; this.fat = 0; this.fatT = 0; this.shake = 0;
    this.eat = null; this.pop = null; this.hic = null;
    this.hicIn = 8; this.hungryIn = 6; this.blinkIn = 2; this.blink = 0; this.droolIn = 1.5;
    this.drops = [];          // đồng xu rơi vào miệng, giọt nước miếng, xu nấc ra
    this.yaw = 0;
    this.setAmount(0);
  }

  setAmount(pot) {
    const tier = this.tier = pot <= 0 ? 0 : pot < 200 ? 1 : pot < 500 ? 2 : 3;
    this.fatT = pot <= 0 ? -0.08 : Math.min(0.34, pot / 2600);
    this.crown.visible = tier === 3; this.knob.visible = tier !== 3;
    const c = this.labelCv, x = c.getContext('2d');
    x.clearRect(0, 0, c.width, c.height);
    x.fillStyle = '#7a0d0d'; x.beginPath(); x.roundRect(86, 4, 340, 50, 25); x.fill();
    x.strokeStyle = '#f7c325'; x.lineWidth = 4; x.stroke();
    x.font = `900 30px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ffe082';
    x.fillText(['😢 CÓC ĐÓI', '🐸 HŨ CHUNG', '🐸 HŨ CHUNG 😋', '🔥 CÓC THẦN TÀI 🔥'][tier], 256, 31);
    const bg = x.createLinearGradient(0, 56, 0, 170); bg.addColorStop(0, '#d32f2f'); bg.addColorStop(1, '#8a0f0f');
    x.fillStyle = bg; x.beginPath(); x.roundRect(30, 58, 452, 112, 56); x.fill();
    x.strokeStyle = '#f7c325'; x.lineWidth = 8; x.stroke();
    const tg = x.createLinearGradient(0, 80, 0, 150); tg.addColorStop(0, '#fff8d0'); tg.addColorStop(0.5, '#ffd54a'); tg.addColorStop(1, '#f39c12');
    x.font = `900 70px ${FONT}`; x.fillStyle = tg; x.strokeStyle = '#5a0000'; x.lineWidth = 6;
    const txt = `${pot.toLocaleString('vi-VN')}tr`;
    x.strokeText(txt, 256, 117); x.fillText(txt, 256, 117);
    this.labelTex.needsUpdate = true;
  }

  // Có tiền bỏ vào: há miệng đớp xu, nhai, liếm mép
  feed() {
    if (this.pop) return;
    this.eat = { t: 0, said: false };
    this.shake = Math.max(this.shake, 0.25);
    for (let k = 0; k < 3; k++) this.spawnDrop('coin', k * 0.08);
  }

  // Nổ hũ: phồng má, ói tiền, xẹp lép, chóng mặt rồi phồng lại
  burst() { this.eat = null; this.hic = null; this.pop = { t: 0, said: {} }; this.shake = 1.4; }

  mouthWorld() { return this.mouth.localToWorld(new THREE.Vector3(0, 0, 0.05)); }

  say(text, color = '#ffe082', size = 0.8) {
    const sp = textSprite(text, color); sp.scale.multiplyScalar(size);
    const p = this.group.localToWorld(new THREE.Vector3((this.sayK = -(this.sayK || 1)) * 0.75, 1.55, 0.4));
    this.B.addFloater(sp, { from: p, dur: 1.4, rise: 0.8 });
  }
  emo(e) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture(e), transparent: true, depthTest: false }));
    sp.scale.set(0.55, 0.55, 0.55); sp.renderOrder = 11;
    this.B.addFloater(sp, { from: this.group.localToWorld(new THREE.Vector3(0.5, 1.7, 0.3)), dur: 1.6, rise: 0.9 });
  }
  sfx(n) { this.B.onSfx && this.B.onSfx(n); }

  spawnDrop(kind, delay = 0) {
    const geo = kind === 'drool' ? new THREE.SphereGeometry(0.035, 8, 6) : new THREE.CylinderGeometry(0.075, 0.075, 0.022, 14);
    const m = new THREE.Mesh(geo, kind === 'drool' ? new THREE.MeshStandardMaterial({ color: '#cfefff', transparent: true, opacity: 0.85, roughness: 0.1 }) : this.gold);
    m.visible = false; this.B.scene.add(m);
    this.drops.push({ kind, m, t: -delay, sx: (Math.random() - 0.5) * 0.5, side: Math.random() < 0.5 ? -1 : 1 });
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
      } else {                             // nước miếng chảy xuống
        const k = d.t / 0.9;
        const p = this.mouth.localToWorld(new THREE.Vector3(0.11, -0.06, 0.04));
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
    // quay mặt về phía người xem, hơi lắc lư
    const gw = this.group.getWorldPosition(new THREE.Vector3());
    const want = Math.atan2(cam.x - gw.x, cam.z - gw.z) + Math.sin(time * 0.7) * 0.18;
    let dy = want - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.yaw += dy * Math.min(1, dt * 3);
    J.rotation.y = this.yaw;
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      const a = Math.min(1, this.shake) * 0.12;
      J.rotation.z = Math.sin(time * 40) * a; J.rotation.x = LEAN + Math.cos(time * 33) * a;
    } else { J.rotation.z = 0; J.rotation.x = LEAN; }
    this.fat += (this.fatT - this.fat) * Math.min(1, dt * 2);

    // mặc định
    let open = 0, sx = 1, sy = 1, jumpY = 0, cheek = 1, eyeY = 1, dollar = tier === 3, dizzy = false, brow = tier === 0 ? -1 : tier === 3 ? 0.6 : 0.3;
    let tongueOut = 0, rub = 0, smileDown = tier === 0;
    const breath = Math.sin(time * (tier === 0 ? 1.6 : 2.4)) * 0.025;

    // ăn
    if (this.eat) {
      const e = this.eat, t = (e.t += dt);
      if (t < 0.4) { open = ease(t / 0.35) * 1.1; eyeY = 1.25; brow = 0.9; }
      else if (t < 1.2) {
        open = 0.12 + Math.abs(Math.sin((t - 0.4) * 15)) * 0.45; cheek = 1.5; rub = 1; sx = 1.05;
        if (!e.said) { e.said = true; this.say('MĂM MĂM!', '#ffe082'); this.sfx('nom'); }
      } else if (t < 1.9) { open = 0.3; tongueOut = Math.sin((t - 1.2) / 0.7 * Math.PI); dollar = true; rub = 1; brow = 0.8; }
      else this.eat = null;
    }
    // nấc cụt khi hũ khá đầy
    if (!this.eat && !this.pop && tier >= 2) {
      this.hicIn -= dt;
      if (this.hicIn <= 0) { this.hicIn = 7 + Math.random() * 6; this.hic = { t: 0 }; this.say('HỨC!', '#ffffff', 0.7); this.sfx('hic'); this.spawnDrop('hic'); }
    }
    if (this.hic) {
      const t = (this.hic.t += dt);
      if (t < 0.45) { const k = Math.sin(t / 0.45 * Math.PI); jumpY = k * 0.18; open = Math.max(open, k * 0.8); eyeY = 1 + k * 0.4; sy = 1 + k * 0.06; }
      else this.hic = null;
    }
    // đói khi hũ trống
    if (!this.pop && tier === 0) {
      this.hungryIn -= dt;
      if (this.hungryIn <= 0) { this.hungryIn = 10 + Math.random() * 6; this.say('Đói quá...', '#ffffff', 0.65); this.emo('🥺'); this.sfx('growl'); }
    }
    // chảy nước miếng khi giàu
    if (tier === 3 && !this.pop) {
      this.droolIn -= dt;
      if (this.droolIn <= 0) { this.droolIn = 1.4 + Math.random(); this.spawnDrop('drool'); }
    }
    // nổ hũ
    if (this.pop) {
      const p = this.pop, t = (p.t += dt), sd = p.said;
      dollar = false;
      if (t < 1.4) { open = 0; cheek = 1.9; sx = 1.12 + Math.sin(t * 30) * 0.02; sy = 1.05; eyeY = 1.35; brow = 1; if (!sd.a) { sd.a = 1; this.say('ỌC... ỌC...', '#c5e1a5', 0.7); } }
      else if (t < 2.7) { open = 1.35; tongueOut = 0.6; eyeY = 1.4; sx = 1.05; brow = 1; if (!sd.b) { sd.b = 1; this.say('ỌEEEE!', '#9ccc65', 1); this.sfx('blech'); } }
      else if (t < 5.2) {
        const k = ease((t - 2.7) / 0.4);
        sx = lerp(1.05, 0.72, k); sy = lerp(1, 0.86, k); open = 0.1 + Math.abs(Math.sin(t * 3)) * 0.08; dizzy = true; dollar = false; brow = -1; smileDown = true;
        if (!sd.c) { sd.c = 1; this.emo('😵'); }
      } else if (t < 6) { const k = ease((t - 5.2) / 0.5); sx = lerp(0.72, 1, k) + Math.sin(k * Math.PI) * 0.1; sy = lerp(0.86, 1, k); jumpY = Math.sin(k * Math.PI) * 0.15; if (!sd.d) { sd.d = 1; this.sfx('bop'); } }
      else this.pop = null;
    }

    // ộp ộp: túi họng phồng to theo nhịp
    let sac = 1 + Math.max(0, Math.sin(time * 2.4)) * 0.15;
    if (!this.pop && !this.eat) {
      this.croakIn = (this.croakIn ?? 4) - dt;
      if (this.croakIn <= 0) { this.croakIn = 5 + Math.random() * 5; this.croak = 0.9; if (tier) { this.say('Ộp ộp!', '#c5e1a5', 0.55); this.sfx('croak'); } }
    }
    if (this.croak > 0) { this.croak -= dt; sac = 1 + Math.abs(Math.sin(this.croak * 7)) * 0.9; }
    if (this.pop && this.pop.t < 1.4) sac = 1.6 + Math.sin(time * 30) * 0.1;
    this.sac.scale.set(1.3 * sac, 0.7 * sac, 0.8 * sac);
    // đói thì xỉn màu, giàu thì vàng rực
    this.skin.color.lerpColors(this.skinPoor, this.skinRich, tier === 0 ? 0 : 1);
    this.skin.emissiveIntensity = [0.1, 0.35, 0.45, 0.6][tier];
    // đồng xu ngậm: rơi ra khi há to / ói, lắc nhẹ
    this.mouthCoin.visible = open < 0.5 && !(this.pop && this.pop.t > 1.4 && this.pop.t < 5.2);
    this.mouthCoin.rotation.z = Math.sin(time * 3) * 0.12;
    // chớp mắt
    this.blinkIn -= dt;
    if (this.blinkIn <= 0) { this.blinkIn = 2 + Math.random() * 3; this.blink = 0.14; }
    if (this.blink > 0) { this.blink -= dt; if (!dizzy) eyeY = 0.1; }

    const xz = (1 + this.fat) * sx * (1 + breath);
    Bly.scale.set(xz, sy * (1 - this.fat * 0.2) * (1 - breath * 0.6), xz);
    J.position.y = 0.26 + jumpY;

    // mắt nhìn theo người đang tới lượt
    let lx = 0, ly = 0;
    if (lookAt) {
      const loc = this.face.worldToLocal(lookAt.clone());
      const d = new THREE.Vector2(loc.x, loc.z - 0.5);
      lx = clamp(loc.x / 3, -1, 1); ly = clamp(-0.4 + (loc.y - 0.7) / 4, -1, 0.4);
      if (d.length() < 0.01) lx = 0;
    }
    if (dizzy) { lx = 0; ly = 0; }
    this.eyes.forEach(E => {
      E.e.scale.y = eyeY * (tier === 0 && !this.eat ? 0.8 : 1);
      E.pupil.position.set(lx * 0.06, ly * 0.05, 0.12);
      E.pupil.visible = !dollar && !dizzy;
      E.dollar.visible = dollar && !dizzy; E.dollar.rotation.z = dollar ? Math.sin(time * 6) * 0.2 : 0;
      E.spiral.visible = dizzy; E.spiral.rotation.z = -time * 8 * E.s;
      E.brow.rotation.z = -E.s * brow * 0.35;
      E.brow.position.y = 0.22 + (eyeY - 1) * 0.14 + brow * 0.02;
    });
    // miệng
    const o = clamp(open, 0, 1.4);
    this.hole.visible = this.tongue.visible = o > 0.12;
    this.hole.scale.set(1 + o * 0.15, o, 1);
    this.tongue.scale.set(1, clamp(o, 0, 1) * 0.8, 1); this.tongue.position.y = -0.07 * o;
    this.teeth.visible = o > 0.35; this.teeth.position.y = o * 0.17 * 0.8;
    this.smile.visible = o <= 0.12;
    this.smile.rotation.z = smileDown ? 0 : Math.PI;
    this.smile.position.y = smileDown ? -0.06 : 0.05;
    this.lickTongue.visible = tongueOut > 0.05;
    this.lickTongue.position.set(Math.sin(time * 9) * 0.07 * tongueOut, -0.05 - (o > 0.12 ? o * 0.1 : 0.04), 0.03);
    this.lickTongue.scale.set(1, 0.6 + tongueOut * 0.8, 1);
    this.cheeks.forEach(c => { c.scale.setScalar(cheek); c.material.opacity = clamp(0.45 + (cheek - 1) * 0.5, 0, 0.9); });
    // tay: xoa tay khi ăn / giàu, chống nạnh khi bình thường, buông thõng khi xẹp
    this.arms.forEach(A => {
      const r = rub || (tier === 3 && !this.pop ? 0.6 : 0);
      if (this.pop && this.pop.t > 2.7 && this.pop.t < 5.2) { A.pv.rotation.set(0, 0, A.s * 0.15); return; }
      if (this.pop && this.pop.t < 2.7) { A.pv.rotation.set(-0.3, 0, A.s * (1.2 + Math.sin(time * 20) * 0.2)); return; }
      const wave = Math.sin(time * 2 + A.s) * 0.12;
      A.pv.rotation.set(lerp(0, -1.05, r), 0, lerp(A.s * (0.5 + wave), -A.s * (0.62 + Math.sin(time * 16) * 0.12), r));
    });

    // hiệu ứng giàu
    const pulse = 0.5 + 0.5 * Math.sin(time * (tier === 3 ? 5 : 2.5));
    const glow = [0, 0.35, 0.6, 0.9][tier] + pulse * [0, 0.08, 0.12, 0.25][tier];
    this.rays.material.opacity = Math.min(1, glow * 1.1);
    this.rays.rotation.z = time * (0.15 + tier * 0.12);
    this.rays.scale.setScalar(0.8 + tier * 0.18 + pulse * 0.05 * tier);
    this.halo.material.opacity = glow * 0.75;
    this.halo.scale.setScalar(2.2 + tier * 0.45 + pulse * 0.3);
    const ctr = this.group.localToWorld(new THREE.Vector3(0, 0.95, 0));
    const away = ctr.clone().sub(cam).setY(0).normalize();
    this.halo.position.copy(ctr).addScaledVector(away, 0.9).setY(ctr.y + 0.2);
    this.light.intensity = [0, 1.2, 2.2, 3.5][tier] * (0.8 + pulse * 0.3);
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
        const a = Math.random() * Math.PI * 2, r = 0.7 + Math.random() * 0.5;
        u.v = new THREE.Vector3(Math.cos(a) * r, 0.3 + Math.random() * 1.0, Math.sin(a) * r); u.life = 0; u.sz = 0.1 + Math.random() * 0.12;
      }
      const k = u.life / 1.6; s.visible = true;
      s.position.set(u.v.x, u.v.y + k * 1.1, u.v.z);
      s.scale.setScalar(u.sz * Math.sin(k * Math.PI) * 1.6);
      s.material.opacity = Math.sin(k * Math.PI); s.material.rotation = time * 3 + i;
    });
    this.label.position.y = 2.15 + Math.sin(time * 2) * 0.05 + this.fat * 0.3;
    this.updateDrops(dt);
  }
}
