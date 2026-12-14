// Tòa ngân hàng sau bàn cờ + xe ngân hàng đi nhắc nợ / thu nợ + xe cẩu siết nhà + sổ đỏ bay khi bạn siết
import * as THREE from 'three';
import { mat, emojiTexture, HALF, tileGeom, makeBuilding } from './board3d.js';

const FONT = 'system-ui,"Segoe UI",Roboto,Arial,sans-serif';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = x => { x = clamp(x, 0, 1); return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; };
const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const KINDS = ['bankRemind', 'bankCollect', 'bankSeize', 'seize'];

export function canvasTex(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
export function boxM(w, h, d, m, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y + h / 2, z); o.castShadow = true; o.receiveShadow = true; return o;
}
// Bong bóng lời thoại, tự co theo độ dài chữ
export function bubble(text, color = '#1a1a1a', bg = '#ffffff') {
  const cv = document.createElement('canvas'), x = cv.getContext('2d');
  x.font = `900 44px ${FONT}`;
  const w = Math.ceil(x.measureText(text).width) + 60;
  cv.width = w; cv.height = 110;
  x.font = `900 44px ${FONT}`;
  x.fillStyle = bg; x.strokeStyle = '#222'; x.lineWidth = 6;
  x.beginPath(); x.roundRect(4, 4, w - 8, 78, 34); x.fill(); x.stroke();
  x.beginPath(); x.moveTo(w / 2 - 14, 80); x.lineTo(w / 2, 104); x.lineTo(w / 2 + 14, 80); x.fill();
  x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, 45);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  sp.scale.set(w / 110 * 0.42, 0.42, 1); sp.renderOrder = 12;
  return sp;
}
export function emo(e, s = 0.5) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture(e), transparent: true, depthTest: false }));
  sp.scale.set(s, s, s); sp.renderOrder = 12; return sp;
}

// ---------- Xe ----------
function wheels(g, xs, zs, r = 0.09) {
  const wm = mat('#212121'), hm = mat('#bdbdbd', { metalness: 0.6 });
  const out = [];
  for (const x of xs) for (const z of zs) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.06, 14), wm); w.rotation.z = Math.PI / 2; w.position.set(x, r, z); g.add(w);
    const h = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.065, 10), hm); h.rotation.z = Math.PI / 2; h.position.set(x, r, z); g.add(h);
    out.push(w);
  }
  return out;
}
function makeVan() {
  const g = new THREE.Group();
  const side = canvasTex(256, 128, (x) => {
    x.fillStyle = '#eceff1'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#0d47a1'; x.fillRect(0, 70, 256, 30);
    x.fillStyle = '#0d47a1'; x.font = `900 34px ${FONT}`; x.textAlign = 'center'; x.fillText('NGÂN HÀNG', 128, 50);
    x.fillStyle = '#ffd54f'; x.font = `900 22px ${FONT}`; x.fillText('CHỞ TIỀN · SÀI GÒN', 128, 93);
  });
  const sm = new THREE.MeshStandardMaterial({ map: side, roughness: 0.5 }), wm = mat('#eceff1', { roughness: 0.5 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.62), [sm, sm, wm, wm, wm, wm]); body.position.set(0, 0.29, -0.06); g.add(body);
  g.add(boxM(0.42, 0.24, 0.24, mat('#0d47a1'), 0, 0.12, 0.33));
  g.add(boxM(0.38, 0.12, 0.02, mat('#90caf9', { roughness: 0.1, metalness: 0.3 }), 0, 0.27, 0.45));
  const lights = [-0.12, 0.12].map(x => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.08), new THREE.MeshStandardMaterial({ color: '#ffb300', emissive: '#ff6f00', emissiveIntensity: 1 })); m.position.set(x, 0.49, 0.1); g.add(m); return m; });
  g.userData = { wheels: wheels(g, [-0.22, 0.22], [-0.24, 0.3]), lights };
  return g;
}
function makeCrane() {
  const g = new THREE.Group();
  const yel = mat('#fbc02d', { roughness: 0.5 });
  g.add(boxM(0.46, 0.08, 0.95, mat('#424242'), 0, 0.12, -0.05));           // sàn xe
  g.add(boxM(0.46, 0.3, 0.28, yel, 0, 0.18, 0.33));                       // cabin
  g.add(boxM(0.42, 0.12, 0.02, mat('#90caf9', { roughness: 0.1 }), 0, 0.34, 0.475));
  const strip = canvasTex(256, 64, (x) => { for (let k = 0; k < 8; k++) { x.fillStyle = k % 2 ? '#212121' : '#fbc02d'; x.beginPath(); x.moveTo(k * 40 - 20, 64); x.lineTo(k * 40 + 20, 0); x.lineTo(k * 40 + 40, 0); x.lineTo(k * 40, 64); x.fill(); } });
  const sb = boxM(0.47, 0.06, 0.6, new THREE.MeshStandardMaterial({ map: strip }), 0, 0.2, -0.22); g.add(sb);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshStandardMaterial({ color: '#ff9800', emissive: '#ff6d00', emissiveIntensity: 1 })); beacon.position.set(0, 0.52, 0.33); g.add(beacon);
  // cần cẩu: trụ xoay + cánh tay
  const turret = new THREE.Group(); turret.position.set(0, 0.2, 0.08); g.add(turret);
  turret.add(boxM(0.16, 0.16, 0.16, yel));
  const boom = new THREE.Group(); boom.position.y = 0.14; turret.add(boom);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 1.1), yel); arm.position.z = 0.55; arm.castShadow = true; boom.add(arm);
  const tip = new THREE.Object3D(); tip.position.z = 1.1; boom.add(tip);
  boom.rotation.x = -0.75;
  const cg = new THREE.CylinderGeometry(0.008, 0.008, 1, 6); cg.translate(0, 0.5, 0); cg.rotateX(Math.PI / 2);
  const cable = new THREE.Mesh(cg, mat('#212121')); cable.visible = false;
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.012, 6, 12, Math.PI * 1.4), mat('#757575', { metalness: 0.7 })); hook.visible = false;
  g.userData = { wheels: wheels(g, [-0.24, 0.24], [-0.38, 0.32]), turret, boom, tip, cable, hook, beacon, bed: new THREE.Vector3(0, 0.2, -0.25) };
  return g;
}
// Nhân viên ngân hàng: vest xanh đậm, cà vạt đỏ, kính, cặp da
function makeBanker() {
  const g = new THREE.Group();
  const suit = mat('#1a237e'), skin = mat('#f1c27d');
  const legs = [-0.045, 0.045].map(x => { const p = new THREE.Group(); p.position.set(x, 0.2, 0); const l = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 8), mat('#111')); l.position.y = -0.1; p.add(l); g.add(p); return p; });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.24, 12), suit); body.position.y = 0.32; g.add(body);
  const shirt = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.16), mat('#ffffff')); shirt.position.set(0, 0.34, 0.081); g.add(shirt);
  const tie = new THREE.Mesh(new THREE.PlaneGeometry(0.025, 0.13), mat('#d50000')); tie.position.set(0, 0.34, 0.083); g.add(tie);
  const head = new THREE.Group(); head.position.y = 0.53; g.add(head);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), skin));
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.088, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.2), mat('#212121')); hair.position.y = 0.01; head.add(hair);
  const gl = mat('#111');
  [-0.035, 0.035].forEach(x => { const r = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 6, 14), gl); r.position.set(x, 0.0, 0.08); head.add(r); });
  const arms = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 0.1, 0.42, 0); const a = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 8), suit); a.position.y = -0.1; p.add(a); const h = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), skin); h.position.y = -0.21; p.add(h); g.add(p); return p; });
  const bag = boxM(0.12, 0.09, 0.04, mat('#5d4037'), 0, -0.29, 0); arms[0].add(bag);
  g.userData = { legs, arms, head };
  g.scale.setScalar(1.3);
  return g;
}

export class BankFx {
  constructor(B) {
    this.B = B; this.jobs = []; this.seen = null; this.free = 0; this.lastPlayers = null;
    this.buildBank();
  }

  buildBank() {
    const B = this.B, g = this.bank = new THREE.Group();
    const Z = -HALF - 1.45;
    g.position.set(0, 0, Z); g.scale.setScalar(0.82);
    const stone = mat('#f3ead7', { roughness: 0.6 }), white = mat('#ffffff', { roughness: 0.4 });
    const gold = mat('#f7c325', { metalness: 0.85, roughness: 0.22, emissive: '#6b4500', emissiveIntensity: 0.4 });
    // bậc thềm
    g.add(boxM(5.6, 0.1, 2.5, mat('#cfc5b0'), 0, 0, 0.1));
    g.add(boxM(5.3, 0.1, 2.3, mat('#ddd3bd'), 0, 0.1, 0.05));
    g.add(boxM(5.0, 0.1, 2.1, stone, 0, 0.2, 0));
    // thân nhà
    g.add(boxM(4.6, 1.5, 1.4, stone, 0, 0.3, -0.25));
    // cửa lớn
    g.add(boxM(0.9, 0.95, 0.06, mat('#3e2723'), 0, 0.3, 0.47));
    g.add(boxM(1.02, 0.08, 0.08, gold, 0, 1.25, 0.47));
    const vault = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.05, 28), gold); vault.rotation.x = Math.PI / 2; vault.position.set(0, 0.78, 0.51); g.add(vault);
    this.vault = vault;
    // cửa sổ sáng đèn
    const winM = new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffcc66', emissiveIntensity: 0.9 });
    [-1.7, -1.05, 1.05, 1.7].forEach(x => { g.add(boxM(0.36, 0.55, 0.04, winM, x, 0.62, 0.46)); g.add(boxM(0.42, 0.05, 0.06, gold, x, 1.18, 0.47)); });
    // 6 cột đá
    [-2.0, -1.35, -0.6, 0.6, 1.35, 2.0].forEach(x => {
      g.add(boxM(0.32, 0.08, 0.32, white, x, 0.3, 0.75));
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.32, 16), white); c.position.set(x, 1.04, 0.75); c.castShadow = true; g.add(c);
      g.add(boxM(0.32, 0.08, 0.32, white, x, 1.7, 0.75));
    });
    // dầm + bảng hiệu
    g.add(boxM(4.9, 0.36, 1.85, white, 0, 1.78, 0.0));
    const sign = canvasTex(1024, 96, (x, w, h) => {
      const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0d47a1'); gr.addColorStop(1, '#082c66');
      x.fillStyle = gr; x.fillRect(0, 0, w, h); x.strokeStyle = '#ffd54f'; x.lineWidth = 6; x.strokeRect(4, 4, w - 8, h - 8);
      const tg = x.createLinearGradient(0, 20, 0, 80); tg.addColorStop(0, '#fff8d0'); tg.addColorStop(1, '#f9a825');
      x.fillStyle = tg; x.font = `900 62px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🏦 NGÂN HÀNG SÀI GÒN', w / 2, h / 2 + 3);
    });
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.32), new THREE.MeshBasicMaterial({ map: sign })); sg.position.set(0, 1.96, 0.931); g.add(sg);
    // mái tam giác + huy hiệu ₫
    const tri = new THREE.Shape(); tri.moveTo(-2.45, 0); tri.lineTo(2.45, 0); tri.lineTo(0, 0.75); tri.lineTo(-2.45, 0);
    const ped = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 1.7, bevelEnabled: false }), white); ped.position.set(0, 2.14, -0.85); ped.castShadow = true; g.add(ped);
    const emb = new THREE.Mesh(new THREE.CircleGeometry(0.26, 32), new THREE.MeshStandardMaterial({ map: canvasTex(128, 128, (x) => { x.fillStyle = '#f7c325'; x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fill(); x.fillStyle = '#8a1010'; x.font = `900 84px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('₫', 64, 70); }), metalness: 0.5, roughness: 0.3 }));
    emb.position.set(0, 2.42, 0.86); g.add(emb);
    // mái vòm vàng + đồng xu xoay + cờ
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.45, 28), stone); drum.position.set(0, 2.55, -0.45); g.add(drum);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.75, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), gold); dome.position.set(0, 2.77, -0.45); dome.castShadow = true; g.add(dome);
    const coin = this.coin = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 28), [gold, new THREE.MeshStandardMaterial({ map: emb.material.map, metalness: 0.5, roughness: 0.3 }), new THREE.MeshStandardMaterial({ map: emb.material.map, metalness: 0.5, roughness: 0.3 })]);
    coin.rotation.x = Math.PI / 2; coin.position.set(0, 3.9, -0.45); g.add(coin);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 8), mat('#9e9e9e')); pole.position.set(0, 3.8, -0.45); pole.visible = false; g.add(pole);
    // đèn đường hai bên
    [-2.75, 2.75].forEach(x => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.2, 8), mat('#212121')); p.position.set(x, 0.6, 1.0); g.add(p);
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), new THREE.MeshStandardMaterial({ color: '#fff8e1', emissive: '#ffd54f', emissiveIntensity: 1.2 })); l.position.set(x, 1.25, 1.0); g.add(l);
    });
    // đèn rọi trời quét qua lại
    const bm = new THREE.MeshBasicMaterial({ color: '#fff3b0', transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const bg = new THREE.ConeGeometry(0.5, 5, 20, 1, true); bg.translate(0, -2.5, 0); bg.rotateX(Math.PI);
    this.beams = [-2.2, 2.2].map((x, i) => { const b = new THREE.Mesh(bg, bm); b.position.set(x, 0.4, 0.3); b.userData.ph = i * 2; g.add(b); return b; });
    this.door = new THREE.Vector3(0, 0, Z + 1.1);         // trước cửa ngân hàng (toạ độ thế giới)
    B.scene.add(g);
  }

  // ---------- nhận sự kiện ----------
  onGame(game) {
    const news = game.news || [];
    const maxSeq = news.length ? news[news.length - 1].seq : 0;
    if (this.seen === null) this.seen = maxSeq;
    for (const n of news) if (n.seq > this.seen && KINDS.includes(n.kind)) this.schedule(n);
    this.seen = Math.max(this.seen, maxSeq);
  }

  frame(dt, time) {
    this.coin.rotation.z = time * 1.6;
    this.beams.forEach(b => { b.rotation.z = Math.sin(time * 0.6 + b.userData.ph) * 0.45; b.rotation.x = -0.15 + Math.cos(time * 0.4 + b.userData.ph) * 0.15; });
    const now = performance.now() / 1000;
    this.jobs = this.jobs.filter(j => {
      const t = now - j.start;
      if (t < 0) return true;
      if (!j.init) { j.init = true; j.setup(); }
      const done = j.run(t, dt, time);
      if (done) { j.cleanup(); return false; }
      return true;
    });
  }

  schedule(n) {
    const now = performance.now() / 1000;
    // 2 làn: xe ngân hàng (nhắc/thu nợ) và siết (xe cẩu/sổ đỏ) chạy song song để khớp với giấy niêm phong
    const van = n.kind === 'bankRemind' || n.kind === 'bankCollect';
    const job = n.kind === 'seize' ? this.deedJob(n) : n.kind === 'bankSeize' ? this.craneJob(n) : this.vanJob(n);
    if (van) { job.start = Math.max(now, this.free); this.free = job.start + job.dur - 0.8; }
    else { job.start = Math.max(now + (n.kind === 'bankSeize' ? 1.2 : 0), this.seizeFree || 0); this.seizeFree = job.start + (n.kind === 'seize' ? 5 : 8.5); }
    this.jobs.push(job);
  }

  say(text, pos, color, bg) {
    const sp = bubble(text, color, bg);
    this.B.addFloater(sp, { from: pos.clone().add(new THREE.Vector3(0, 0.95, 0)), dur: 1.8, rise: 0.35 });
  }
  pop(e, pos, s = 0.5) { this.B.addFloater(emo(e, s), { from: pos.clone().add(new THREE.Vector3(0, 0.9, 0)), dur: 1.5, rise: 0.8 }); }
  sfx(n) { this.B.onSfx && this.B.onSfx(n); }

  drive(v, from, to, k, time) {
    const p = from.clone().lerp(to, ease(k));
    v.position.copy(p);
    const d = to.clone().sub(from);
    if (d.lengthSq() > 1e-4) v.rotation.y = Math.atan2(d.x, d.z);
    const spin = (k > 0 && k < 1) ? 0.4 : 0;
    v.userData.wheels.forEach(w => { w.rotation.x += spin; });
    if (v.userData.lights) v.userData.lights.forEach((l, i) => { l.material.emissiveIntensity = Math.sin(time * 14 + i * Math.PI) > 0 ? 1.6 : 0.2; });
    if (v.userData.beacon) v.userData.beacon.material.emissiveIntensity = Math.sin(time * 12) > 0 ? 1.6 : 0.2;
  }
  // điểm dừng xe: phía trong bàn, cách quân cờ / ô một đoạn
  stopNear(p, back = 1.0) {
    const d = new THREE.Vector3(-p.x, 0, -p.z); if (d.lengthSq() < 1e-4) d.set(0, 0, 1);
    return p.clone().setY(0).addScaledVector(d.normalize(), back);
  }
  walk(m, from, to, k, time) {
    m.position.copy(from.clone().lerp(to, k));
    const d = to.clone().sub(from); if (d.lengthSq() > 1e-4) m.rotation.y = Math.atan2(d.x, d.z);
    const sw = k > 0 && k < 1 ? Math.sin(time * 14) * 0.5 : 0;
    m.userData.legs[0].rotation.x = sw; m.userData.legs[1].rotation.x = -sw;
  }

  // Xe ngân hàng: nhắc nợ (trước hạn 1 vòng) hoặc thu nợ (đến hạn)
  vanJob(n) {
    const B = this.B, remind = n.kind === 'bankRemind';
    const job = { dur: 8 };
    let van, man, T, S, D;
    job.setup = () => {
      T = B.tokenPos(n.player) || new THREE.Vector3(); T.y = 0;
      D = this.door.clone(); S = this.stopNear(T, 1.05);
      van = makeVan(); van.position.copy(D); B.scene.add(van);
      man = makeBanker(); man.visible = false; B.scene.add(man);
      this.sfx('truck');
    };
    job.run = (t, dt, time) => {
      const near = T.clone().addScaledVector(S.clone().sub(T).normalize(), 0.38);
      if (t < 2) this.drive(van, D, S, seg(t, 0, 2), time);
      else if (t < 2.4) { this.drive(van, S, S, 1, time); man.visible = true; man.position.copy(S).add(new THREE.Vector3(0.3, 0, 0)); man.scale.setScalar(1.3 * seg(t, 2, 2.4)); }
      else if (t < 3.1) this.walk(man, S.clone().add(new THREE.Vector3(0.3, 0, 0)), near, seg(t, 2.4, 3.1), time);
      else if (t < 5) {
        this.walk(man, near, near, 1, time); man.rotation.y = Math.atan2(T.x - near.x, T.z - near.z);
        const A = man.userData.arms[1];
        if (remind) {
          A.rotation.x = -1.4 + Math.abs(Math.sin(t * 12)) * 0.5;                // gõ cửa
          if (!job.a) { job.a = 1; this.sfx('knock'); this.say('Cốc cốc! Ngân hàng đây ạ', man.position, '#0d47a1'); }
          if (t > 4 && !job.b) { job.b = 1; this.say(`Còn 1 vòng nữa đến hạn ${n.amount}tr nha!`, man.position, '#c62828'); this.pop('📅', T); }
        } else {
          A.rotation.x = -1.2;
          if (!job.a) { job.a = 1; this.say(`Đến hạn rồi! Thu ${n.amount}tr ạ`, man.position, '#0d47a1'); }
          if (t > 3.8 && !job.b) {
            job.b = 1; this.sfx('pay');
            if (n.cash) { this.pop('💰', T, 0.6); B.addFloater(bubble(`-${n.cash}tr`, '#c62828', '#fff'), { from: T.clone().add(new THREE.Vector3(0, 0.5, 0)), dur: 1.6, rise: 0.9 }); }
            if (n.short) { this.say(`Thiếu ${n.short}tr? SIẾT NHÀ!`, man.position, '#ffffff', '#c62828'); this.pop('😠', man.position, 0.45); }
            else this.say('Cảm ơn quý khách! 🙏', man.position, '#1b5e20');
          }
        }
      } else if (t < 5.7) { man.userData.arms[1].rotation.x = 0; this.walk(man, near, S.clone().add(new THREE.Vector3(0.3, 0, 0)), seg(t, 5, 5.7), time); }
      else if (t < 8) { man.visible = false; this.drive(van, S, D, seg(t, 5.8, 7.6), time); van.scale.setScalar(1 - seg(t, 7.6, 8)); }
      return t >= 8;
    };
    job.cleanup = () => { B.scene.remove(van); B.scene.remove(man); };
    return job;
  }

  // Băng niêm phong + nháy đỏ trên ô bị siết
  tapeOn(tile) {
    const g = tileGeom(tile), grp = new THREE.Group();
    const w = g.x1 - g.x0, d = g.z1 - g.z0;
    const flash = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ color: '#ff1744', transparent: true, opacity: 0, depthWrite: false }));
    flash.rotation.x = -Math.PI / 2; flash.position.y = 0.03; grp.add(flash);
    const tex = canvasTex(512, 48, (x) => {
      for (let k = 0; k < 16; k++) { x.fillStyle = k % 2 ? '#d50000' : '#ffffff'; x.beginPath(); x.moveTo(k * 40, 48); x.lineTo(k * 40 + 24, 0); x.lineTo(k * 40 + 48, 0); x.lineTo(k * 40 + 24, 48); x.fill(); }
      x.fillStyle = '#d50000'; x.fillRect(150, 6, 212, 36); x.fillStyle = '#fff'; x.font = `900 30px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('SIẾT NỢ', 256, 25);
    });
    const L = Math.hypot(w, d) * 1.05;
    [1, -1].forEach(s => {
      const t = new THREE.Mesh(new THREE.PlaneGeometry(L, 0.16), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
      t.rotation.x = -Math.PI / 2; t.rotation.z = s * Math.atan2(d, w); t.position.y = 0.05 + (s > 0 ? 0.005 : 0); grp.add(t);
    });
    grp.position.set(g.cx, 0, g.cz); grp.scale.setScalar(0.01);
    this.B.scene.add(grp);
    return { grp, flash };
  }

  // Ngân hàng siết: xe cẩu tới nhấc nhà (hoặc sổ đỏ) chở về ngân hàng
  craneJob(n) {
    const B = this.B, job = { dur: 10 };
    let truck, cargo, tape, D, S, P0, g;
    job.setup = () => {
      g = tileGeom(n.tile);
      P0 = new THREE.Vector3(g.cx + g.n[0] * 0.58, 0, g.cz + g.n[1] * 0.58);  // chỗ nhà đứng
      D = this.door.clone(); S = this.stopNear(P0, 1.15);
      truck = makeCrane(); truck.position.copy(D); B.scene.add(truck);
      const t = B.board.tiles[n.tile];
      cargo = n.houses ? makeBuilding(n.houses, t.group ? B.board.groups[t.group].color : '#1e88e5', t.group, t.type === 'airport', t.type === 'utility' ? (n.tile === 12 ? 'power' : 'water') : null) : this.deedMesh();
      cargo.position.copy(P0); cargo.rotation.y = -g.angle; B.scene.add(cargo);
      const u = truck.userData; B.scene.add(u.cable, u.hook);
      tape = this.tapeOn(n.tile);
      this.sfx('truck');
    };
    job.run = (t, dt, time) => {
      const u = truck.userData;
      tape.grp.scale.setScalar(Math.min(1, 0.01 + seg(t, 0.2, 0.6) * 1.2));
      tape.flash.material.opacity = t < 9.4 ? (0.25 + 0.25 * Math.sin(time * 10)) : 0;
      if (t < 2.2) { this.drive(truck, D, S, seg(t, 0, 2.2), time); return false; }
      if (t > 8) { this.drive(truck, S, D, seg(t, 8, 9.6), time); truck.scale.setScalar(1 - seg(t, 9.6, 10)); }
      else this.drive(truck, S, S, 1, time);
      // cần cẩu quay về phía nhà, hạ móc, nhấc lên, đặt lên thùng xe
      const local = truck.worldToLocal(P0.clone());
      const yawTo = Math.atan2(local.x, local.z);
      const yawBed = Math.PI;
      const k1 = seg(t, 2.2, 3), k3 = seg(t, 4.6, 5.8);
      u.turret.rotation.y = k3 > 0 ? yawTo + (yawBed - yawTo) * ease(k3) : yawTo * ease(k1);
      u.boom.rotation.x = -0.75 + (k3 > 0 ? -0.3 * ease(k3) : 0);
      const tip = u.tip.getWorldPosition(new THREE.Vector3());
      let hookY;
      if (t < 3) hookY = tip.y - 0.3;
      else if (t < 3.6) hookY = THREE.MathUtils.lerp(tip.y - 0.3, (n.houses ? cargo.position.y + 0.25 + n.houses * 0.18 : 0.25), seg(t, 3, 3.6));
      if (t >= 3.6 && t < 8) {
        if (!job.lift) { job.lift = 1; this.say('Nhà này ngân hàng siết nha!', truck.position, '#ffffff', '#c62828'); this.sfx('seize'); }
        const k2 = seg(t, 3.7, 4.6);
        const bedW = truck.localToWorld(u.bed.clone());
        if (t < 5.8) {
          const hx = tip.x, hz = tip.z;
          cargo.position.set(THREE.MathUtils.lerp(P0.x, hx, ease(k2)), THREE.MathUtils.lerp(0, Math.max(0.2, tip.y - 0.95), ease(k2)), THREE.MathUtils.lerp(P0.z, hz, ease(k2)));
          cargo.rotation.z = Math.sin(time * 5) * 0.08 * k2;
        } else {
          const k4 = seg(t, 5.8, 6.4);
          cargo.position.lerp(bedW, ease(k4)); cargo.rotation.z = 0;
          cargo.rotation.y = truck.rotation.y;
        }
        hookY = cargo.position.y + 0.3 + (n.houses ? n.houses * 0.18 : 0);
        if (t >= 6.4) { cargo.position.copy(bedW); cargo.rotation.y = truck.rotation.y; }
      }
      const showCable = t >= 2.2 && t < 6.6;
      u.cable.visible = u.hook.visible = showCable;
      if (showCable) {
        const hp = t >= 3.6 ? cargo.position.clone().setY(hookY) : new THREE.Vector3(tip.x, hookY, tip.z);
        if (t < 3.6) hp.lerp(new THREE.Vector3(P0.x, hookY, P0.z), seg(t, 2.6, 3.4));
        u.hook.position.copy(hp);
        u.cable.position.copy(tip); u.cable.lookAt(hp); u.cable.scale.set(1, 1, Math.max(0.01, tip.distanceTo(hp)));
      }
      if (t >= 8) { const bedW = truck.localToWorld(u.bed.clone()); cargo.position.copy(bedW); cargo.rotation.y = truck.rotation.y; cargo.scale.setScalar(truck.scale.x); }
      return t >= 10;
    };
    job.cleanup = () => { const u = truck.userData; [truck, cargo, u.cable, u.hook, tape.grp].forEach(o => B.scene.remove(o)); };
    return job;
  }

  deedMesh() {
    const tex = canvasTex(256, 192, (x) => {
      x.fillStyle = '#c62828'; x.fillRect(0, 0, 256, 192); x.strokeStyle = '#ffd54f'; x.lineWidth = 8; x.strokeRect(10, 10, 236, 172);
      x.fillStyle = '#ffd54f'; x.font = `900 54px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('SỔ ĐỎ', 128, 80);
      x.font = `700 22px ${FONT}`; x.fillText('Giấy chứng nhận', 128, 134);
    });
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.34), [mat('#eee'), mat('#eee'), new THREE.MeshStandardMaterial({ map: tex }), mat('#8e0000'), mat('#eee'), mat('#eee')]);
    m.position.y = 0.03; const g = new THREE.Group(); g.add(m); return g;
  }

  // Bạn siết: niêm phong ô, sổ đỏ bay từ ô sang quân của chủ nợ
  deedJob(n) {
    const B = this.B, job = { dur: 5.5 };
    let tape, deed, P0, stamp;
    job.setup = () => {
      const g = tileGeom(n.tile);
      P0 = new THREE.Vector3(g.cx, 0, g.cz);
      tape = this.tapeOn(n.tile);
      deed = this.deedMesh(); deed.position.copy(P0); deed.scale.setScalar(1.6); B.scene.add(deed);
      stamp = emo('🏚️', 0.6); stamp.position.copy(P0).setY(0.7); B.scene.add(stamp);
      this.sfx('seize');
      this.say('Niêm phong! Sổ đỏ đổi chủ!', P0, '#ffffff', '#c62828');
    };
    job.run = (t, dt, time) => {
      tape.grp.scale.setScalar(Math.min(1, 0.01 + seg(t, 0, 0.4) * 1.2));
      tape.flash.material.opacity = t < 5 ? (0.25 + 0.25 * Math.sin(time * 10)) : 0;
      stamp.material.opacity = 1 - seg(t, 1, 1.6); stamp.scale.setScalar(0.6 + seg(t, 0, 0.3) * 0.3);
      const T = B.tokenPos(n.player) || P0;
      const k = seg(t, 1.2, 3.2);
      if (t < 1.2) { deed.position.copy(P0).setY(0.1 + seg(t, 0.2, 1.2) * 0.9); deed.rotation.y = t * 4; }
      else {
        const p = P0.clone().setY(1).lerp(T.clone().setY(0.6), ease(k)); p.y += Math.sin(k * Math.PI) * 1.2;
        deed.position.copy(p); deed.rotation.y = t * 6; deed.scale.setScalar(1.6 * (1 - seg(t, 3.2, 3.6)) + 0.001);
        if (k >= 1 && !job.got) { job.got = 1; this.pop('📜', T); this.sfx('coin'); }
      }
      return t >= 5.5;
    };
    job.cleanup = () => { [tape.grp, deed, stamp].forEach(o => B.scene.remove(o)); };
    return job;
  }
}
