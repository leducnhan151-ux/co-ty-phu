// Bàn cờ 3D dùng Three.js
import * as THREE from 'three';
import { startPerf, runPerf, endPerf, updatePerfParts } from './perform.js';
import { LivingJar } from './jar.js';
import { BankFx } from './bank3d.js';
import { JailFx } from './jail3d.js';
import { makeFigure } from './figures.js';
import { makeHotel, makeHouse, makeBusStation, makeUtility, animateHotels, bakeBuilding } from './hotels.js';
const FIG_S = 1.2;   // cỡ tượng quân cờ
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { addReno } from './reno.js';
import { makeSeason } from './season3d.js';
import { drawNote, noteCanvas, breakdown } from './money.js';

const C = 1.6;                 // cạnh ô góc
const W = 1;                   // bề ngang ô thường
// Bàn cờ: vòng ngoài luôn là bàn 40 ô. Bàn 60 có thêm vòng trong hình vuông 20 ô (đi theo chiều kim đồng hồ),
// nối với 4 bến xe giữa cạnh bằng 4 lối vào/ra; sông Sài Gòn nằm trong lòng vòng. Đặt bằng setBoardLayout trước khi dựng bàn.
export let N = 40, Q = 10;     // tổng số ô, số ô mỗi cạnh vòng ngoài (kể cả 1 góc)
const SIZE = 2 * C + 9 * W;    // 12.2
export const HALF = SIZE / 2;
const TEX = 2048;              // độ phân giải texture mặt bàn
const PX = TEX / SIZE;
export const CS = 1, BS = 1;   // (giữ cho các module khác: bàn không đổi cỡ)
export let HUB = 0;            // bán kính cù lao gấu trúc giữa sông (0 = bàn 40, không có vòng trong)
let ROADS = [];                // [{ gates, tiles }]
let ROADGEOM = new Map();      // ô vòng trong -> hình học
const RZ = 0.9, RH = 3 * RZ;   // cạnh 1 ô vòng trong, nửa cạnh ngoài của vòng trong
const GATE_W = 1.24;           // bề ngang lối vào/ra
// điểm cửa vào của ô vòng ngoài i (trên mép trong của vòng ngoài) và hướng vào tâm
function doorPoint(i) {
  const e = HALF - C;
  if (i % 10 === 0) { const sx = i === 0 || i === 30 ? 1 : -1, sz = i === 0 || i === 10 ? 1 : -1; return [sx * e, sz * e]; }
  const g = tileGeom(i); return [g.cx + g.n[0] * C / 2, g.cz + g.n[1] * C / 2];
}
export function setBoardLayout(roads) {
  ROADS = roads || []; ROADGEOM = new Map();
  N = 40 + ROADS.reduce((t, r) => t + r.tiles.length, 0);
  HUB = ROADS.length ? 0.85 : 0;
  if (!HUB) return;
  // cạnh 0 dưới, 1 trái, 2 trên, 3 phải; ô thứ k tính từ giữa cạnh dưới đi sang trái
  const N4 = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  ROADS[0].tiles.forEach((ti, k) => {
    const sd = Math.floor(((k + 2) % 20) / 5), n = N4[sd], t = [-n[1], n[0]];
    const m = ((k + 2) % 20) % 5, along = (2 - m) * RZ - RZ / 2, mid = RH - RZ / 2;   // m = 4 là ô góc cuối cạnh
    const cx = -n[0] * mid + t[0] * along, cz = -n[1] * mid + t[1] * along;
    ROADGEOM.set(ti, { x0: cx - RZ / 2, x1: cx + RZ / 2, z0: cz - RZ / 2, z1: cz + RZ / 2, cx, cz, side: 'road', angle: Math.atan2(n[0], -n[1]), n, t,
      corner: false, w: RZ, h: RZ, s: 0.78, road: true });
  });
}
// 4 lối nối bến xe với vòng trong: p = mép vòng ngoài, d = hướng vào trong, t = hướng ngang (phía -t là làn vào, +t là làn ra)
const gateArms = () => ROADS[0].gates.map(i => { const [px, pz] = doorPoint(i), g = tileGeom(i); return { px, pz, d: g.n, t: g.t, len: HALF - C - RH }; });
// Sông Sài Gòn (bàn 60): nằm gọn trong lòng vòng vuông, chảy quanh cù lao gấu trúc. Hình vuông bo tròn (superellipse).
function riverSpec() {
  if (!HUB) return null;
  const sq = th => 1 / Math.pow(Math.abs(Math.cos(th)) ** 5 + Math.abs(Math.sin(th)) ** 5, 1 / 5);
  const rout = th => 1.68 * sq(th), rin = th => 1.0 + 0.16 * (sq(th) - 1);
  return { rin, rout, rc: th => (rin(th) + rout(th)) / 2 };
}
// số bước đi tới trên vòng ngoài từ ô a tới ô b (khác vòng ngoài: null)
const outerSteps = (a, b) => (a < 40 && b < 40 ? (b - a + 40) % 40 : null);
const EMOJI_FONT = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
const FONT = 'system-ui,"Segoe UI",Roboto,Arial,sans-serif';
const ICONS = { start: '🏁', chest: '🎁', chance: '❓', tax: '💰', airport: '🚌', jail: '🚔', festival: '🎉', travel: '🧳', gotojail: '👮' };

// ---------- Hình học các ô ----------
export function tileGeom(i) {
  if (i >= 40) return ROADGEOM.get(i);
  let x0, x1, z0, z1, side;
  if (i === 0) { x0 = HALF - C; x1 = HALF; z0 = HALF - C; z1 = HALF; side = 'bottom'; }
  else if (i < Q) { x1 = HALF - C - (i - 1) * W; x0 = x1 - W; z0 = HALF - C; z1 = HALF; side = 'bottom'; }
  else if (i === Q) { x0 = -HALF; x1 = -HALF + C; z0 = HALF - C; z1 = HALF; side = 'bottom'; }
  else if (i < 2 * Q) { x0 = -HALF; x1 = -HALF + C; z1 = HALF - C - (i - Q - 1) * W; z0 = z1 - W; side = 'left'; }
  else if (i === 2 * Q) { x0 = -HALF; x1 = -HALF + C; z0 = -HALF; z1 = -HALF + C; side = 'top'; }
  else if (i < 3 * Q) { x0 = -HALF + C + (i - 2 * Q - 1) * W; x1 = x0 + W; z0 = -HALF; z1 = -HALF + C; side = 'top'; }
  else if (i === 3 * Q) { x0 = HALF - C; x1 = HALF; z0 = -HALF; z1 = -HALF + C; side = 'top'; }
  else { x0 = HALF - C; x1 = HALF; z0 = -HALF + C + (i - 3 * Q - 1) * W; z1 = z0 + W; side = 'right'; }
  const angle = { bottom: 0, left: Math.PI / 2, top: Math.PI, right: -Math.PI / 2 }[side];
  const n = { bottom: [0, -1], left: [1, 0], top: [0, 1], right: [-1, 0] }[side]; // hướng vào tâm bàn
  const t = [-n[1], n[0]];                                                          // hướng dọc theo cạnh
  const corner = i % Q === 0, sideways = side === 'left' || side === 'right';
  return { x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, side, angle, n, t, corner, s: 1,
    w: sideways ? z1 - z0 : x1 - x0, h: sideways ? x1 - x0 : z1 - z0 };
}

function tileAt(x, z) {
  for (let i = 0; i < N; i++) {
    const g = tileGeom(i);
    if (g.road) { const dx = x - g.cx, dz = z - g.cz; if (Math.abs(dx * g.t[0] + dz * g.t[1]) <= g.w / 2 && Math.abs(dx * g.n[0] + dz * g.n[1]) <= g.h / 2) return i; }
    else if (x >= g.x0 && x <= g.x1 && z >= g.z0 && z <= g.z1) return i;
  }
  return null;
}

function wrapText(ctx, text, maxW) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

// ---------- Thẻ Cơ hội / Khí vận (3D) ----------
const CARD_W = 640, CARD_H = 400;
function cardBackTexture(deck) {
  const c = document.createElement('canvas');
  c.width = CARD_W; c.height = CARD_H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = deck === 'chance' ? '#e53935' : '#f7d417';
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.strokeStyle = '#1b1b1b'; ctx.lineWidth = 14; ctx.strokeRect(7, 7, CARD_W - 14, CARD_H - 14);
  ctx.lineWidth = 4; ctx.strokeRect(30, 30, CARD_W - 60, CARD_H - 60);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = deck === 'chance' ? '#fff' : '#1b1b1b';
  ctx.font = `900 200px ${FONT}`; ctx.fillText(deck === 'chance' ? '?' : '★', CARD_W / 2, CARD_H / 2 - 30);
  ctx.font = `900 56px ${FONT}`; ctx.fillText(deck === 'chance' ? 'CƠ HỘI' : 'KHÍ VẬN', CARD_W / 2, CARD_H - 75);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function cardFaceTexture(card) {
  const c = document.createElement('canvas');
  c.width = CARD_W; c.height = CARD_H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = card.deck === 'chance' ? '#e53935' : '#f7d417';
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.strokeStyle = '#1b1b1b'; ctx.lineWidth = 14; ctx.strokeRect(7, 7, CARD_W - 14, CARD_H - 14);
  ctx.fillStyle = '#1b1b1b'; ctx.textBaseline = 'middle';
  ctx.font = `italic 800 44px ${FONT}`; ctx.textAlign = 'left';
  ctx.fillText(card.deck === 'chance' ? 'Cơ Hội' : 'Khí Vận', 36, 52);
  ctx.font = `800 36px ${FONT}`; ctx.textAlign = 'right';
  ctx.fillText(String(card.no || '').padStart(2, '0'), CARD_W - 36, 52);
  ctx.textAlign = 'left'; ctx.font = `800 40px ${FONT}`;
  const lines = wrapText(ctx, card.text, CARD_W * 0.6);
  const y0 = CARD_H / 2 + 20 - (lines.length - 1) * 25;
  lines.forEach((l, k) => ctx.fillText(l, 36, y0 + k * 50));
  ctx.textAlign = 'center'; ctx.font = `150px ${EMOJI_FONT}`;
  ctx.fillText(card.icon || (card.deck === 'chance' ? '❓' : '🎁'), CARD_W * 0.8, CARD_H / 2 + 25);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- Trang trí kiểu bàn cờ giấy ----------
// Nền giấy in: trắng ngà, lấm tấm và các nếp gấp (vẽ 1 lần, dùng lại)
function paperCanvas() {
  const c = document.createElement('canvas');
  c.width = c.height = TEX;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fbfaf3'; ctx.fillRect(0, 0, TEX, TEX);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 6000; k++) {
    ctx.fillStyle = `rgba(90,80,60,${0.02 + rnd() * 0.05})`;
    ctx.fillRect(rnd() * TEX, rnd() * TEX, 1 + rnd() * 3, 1 + rnd() * 3);
  }
  // nếp gấp: vệt tối mảnh + vệt sáng bên cạnh
  const fold = (x0, y0, x1, y1) => {
    ctx.strokeStyle = 'rgba(0,0,0,.07)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x0 + 5, y0 + 5); ctx.lineTo(x1 + 5, y1 + 5); ctx.stroke();
  };
  [0.5, 0.25, 0.75].forEach(f => { fold(TEX * f, 0, TEX * f, TEX); fold(0, TEX * f, TEX, TEX * f); });
  return c;
}

// Tranh cho 4 ô góc (vẽ thẳng, đọc từ phía dưới bàn)
let GO = 200;
function cornerArt(ctx, t, w, h) {
  const INK = '#1b1b1b', RED = '#d62828';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const emoji = (e, x, y, size) => { ctx.font = `${size * PX}px ${EMOJI_FONT}`; ctx.fillText(e, x, y); };
  const text = (s, x, y, size, color = INK, weight = 900) => {
    ctx.font = `${weight} ${size * PX}px ${FONT}`; ctx.fillStyle = color; ctx.fillText(s, x, y);
  };
  if (t.type === 'start') {
    text('BẮT ĐẦU', 0, -0.35 * PX, 0.3, RED);
    if (t.inner) text('VÒNG TRONG', 0, -0.62 * PX, 0.12, INK, 800);
    text(`Nhận ${GO}tr khi đi ngang`, 0, -0.05 * PX, 0.1, INK, 700);
    // mũi tên đỏ chỉ chiều đi (sang trái)
    ctx.fillStyle = RED;
    ctx.beginPath();
    ctx.moveTo(-0.62 * PX, 0.38 * PX); ctx.lineTo(-0.3 * PX, 0.16 * PX); ctx.lineTo(-0.3 * PX, 0.3 * PX);
    ctx.lineTo(0.6 * PX, 0.3 * PX); ctx.lineTo(0.6 * PX, 0.46 * PX); ctx.lineTo(-0.3 * PX, 0.46 * PX);
    ctx.lineTo(-0.3 * PX, 0.6 * PX); ctx.closePath(); ctx.fill();
  } else if (t.type === 'jail') {
    // Ô "Ở tù" phía trong, viền "Thăm tù" phía ngoài
    const b = 0.62 * w, bx = w / 2 - b, by = -h / 2;
    ctx.fillStyle = '#f39c12'; ctx.fillRect(bx, by, b, b);
    ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.strokeRect(bx, by, b, b);
    emoji('😟', bx + b / 2, by + b * 0.45, 0.42);
    ctx.lineWidth = 6;
    for (let k = 1; k < 5; k++) { ctx.beginPath(); ctx.moveTo(bx + b * k / 5, by + b * 0.12); ctx.lineTo(bx + b * k / 5, by + b * 0.78); ctx.stroke(); }
    text('Ở TÙ', bx + b / 2, by + b * 0.9, 0.15);
    ctx.save(); ctx.translate(-w / 2 + (w - b) / 2, -h / 2 + b / 2); ctx.rotate(-Math.PI / 2);
    text('THĂM', 0, 0, 0.16, RED); ctx.restore();
    text('TÙ', bx + b / 2, h / 2 - (h - b) / 2, 0.16, RED);
  } else if (t.type === 'festival') {
    emoji('🎉', 0, -0.25 * PX, 0.62);
    text('LỄ HỘI', 0, 0.3 * PX, 0.26, RED);
    text('Quay · Hũ · Xì dách · Olympia', 0, 0.56 * PX, 0.09, INK, 700);
  } else if (t.type === 'rest') {
    emoji('🌳', 0, -0.22 * PX, 0.62);
    const ws = t.name.toLocaleUpperCase('vi-VN').split(' '), m = Math.ceil(ws.length / 2);
    text(ws.slice(0, m).join(' '), 0, 0.3 * PX, 0.16, '#2e7d32');
    text(ws.slice(m).join(' '), 0, 0.5 * PX, 0.16, '#2e7d32');
    text('Nghỉ chân', 0, 0.68 * PX, 0.09, INK, 700);
  } else if (t.type === 'gotojail') {
    emoji('👮', 0, -0.22 * PX, 0.62);
    text('VÀO TÙ', 0, 0.36 * PX, 0.28, RED);
  }
}

// Linh vật: đồng xu vàng biết cười, tay cầm túi tiền và tờ tiền (tự vẽ)
function drawMascot(ctx, cx, cy, s) {
  const r = s * 0.42;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const INK = '#2a1d0c';
  // chân + giày
  ctx.strokeStyle = INK; ctx.lineWidth = s * 0.05;
  [[-0.35, 0.95, -0.45, 1.25], [0.35, 0.95, 0.5, 1.22]].forEach(([x0, y0, x1, y1]) => {
    ctx.beginPath(); ctx.moveTo(x0 * r, y0 * r); ctx.lineTo(x1 * r, y1 * r); ctx.stroke();
  });
  ctx.fillStyle = '#c0392b';
  [[-0.55, 1.28], [0.62, 1.25]].forEach(([x, y]) => { ctx.beginPath(); ctx.ellipse(x * r, y * r, r * 0.24, r * 0.12, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); });
  // tay
  ctx.beginPath(); ctx.moveTo(-0.95 * r, 0.05 * r); ctx.quadraticCurveTo(-1.35 * r, -0.2 * r, -1.35 * r, -0.75 * r); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0.95 * r, 0.1 * r); ctx.quadraticCurveTo(1.35 * r, 0.3 * r, 1.45 * r, 0.6 * r); ctx.stroke();
  // tờ tiền trên tay trái
  ctx.save(); ctx.translate(-1.4 * r, -0.95 * r); ctx.rotate(-0.35);
  drawNote(ctx, 100, -0.55 * r, -0.28 * r, 1.1 * r, 0.55 * r);
  ctx.restore();
  // thân đồng xu
  const grd = ctx.createRadialGradient(-0.3 * r, -0.35 * r, r * 0.1, 0, 0, r);
  grd.addColorStop(0, '#fff3a6'); grd.addColorStop(0.55, '#ffd12e'); grd.addColorStop(1, '#e0a100');
  ctx.fillStyle = grd;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = s * 0.035; ctx.strokeStyle = '#a86f00'; ctx.stroke();
  ctx.lineWidth = s * 0.012; ctx.strokeStyle = 'rgba(168,111,0,.7)';
  ctx.beginPath(); ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2); ctx.stroke();
  // mặt
  ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = s * 0.015;
  [-0.32, 0.32].forEach(x => { ctx.beginPath(); ctx.ellipse(x * r, -0.22 * r, 0.17 * r, 0.22 * r, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); });
  ctx.fillStyle = INK;
  [-0.28, 0.36].forEach(x => { ctx.beginPath(); ctx.arc(x * r, -0.18 * r, 0.08 * r, 0, Math.PI * 2); ctx.fill(); });
  ctx.lineWidth = s * 0.02;
  [[-0.5, -0.52, -0.15, -0.6], [0.15, -0.6, 0.5, -0.52]].forEach(([a, b, c, d]) => { ctx.beginPath(); ctx.moveTo(a * r, b * r); ctx.lineTo(c * r, d * r); ctx.stroke(); });
  ctx.fillStyle = 'rgba(255,110,110,.55)';
  [-0.58, 0.58].forEach(x => { ctx.beginPath(); ctx.ellipse(x * r, 0.12 * r, 0.14 * r, 0.09 * r, 0, 0, Math.PI * 2); ctx.fill(); });
  ctx.fillStyle = '#8b1a1a';
  ctx.beginPath(); ctx.moveTo(-0.4 * r, 0.18 * r); ctx.quadraticCurveTo(0, 0.75 * r, 0.4 * r, 0.18 * r); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ff8a8a';
  ctx.beginPath(); ctx.ellipse(0, 0.4 * r, 0.16 * r, 0.08 * r, 0, 0, Math.PI * 2); ctx.fill();
  // túi tiền tay phải
  ctx.save(); ctx.translate(1.5 * r, 0.85 * r);
  ctx.fillStyle = '#b5651d'; ctx.strokeStyle = INK; ctx.lineWidth = s * 0.015;
  ctx.beginPath(); ctx.ellipse(0, 0.15 * r, 0.42 * r, 0.4 * r, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-0.15 * r, -0.22 * r); ctx.lineTo(-0.25 * r, -0.42 * r); ctx.lineTo(0.25 * r, -0.42 * r); ctx.lineTo(0.15 * r, -0.22 * r); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffe066'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `900 ${0.45 * r}px ${FONT}`; ctx.fillText('₫', 0, 0.18 * r);
  ctx.restore();
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const emojiCache = new Map();
export function emojiTexture(emoji, size = 128) {
  const key = emoji + '|' + size;
  if (emojiCache.has(key)) return emojiCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.font = `${size * 0.8}px ${EMOJI_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, size / 2, size / 2 + size * 0.05);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.keep = true; emojiCache.set(key, tex);
  return tex;
}

export function textSprite(text, color, halo = false) {   // halo: chữ đậm viền trắng, nổi trên mọi màu nền
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  ctx.font = `900 64px ${FONT}`;
  const w = Math.max(320, Math.ceil(ctx.measureText(text).width) + 28);   // chữ dài thì nới rộng cho khỏi cắt mép
  c.width = w; c.height = 96; ctx.font = `900 64px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  if (halo) { ctx.lineWidth = 22; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.strokeText(text, w / 2, 50); }
  ctx.lineWidth = halo ? 16 : 12; ctx.strokeStyle = halo ? '#fff' : 'rgba(0,0,0,.75)';
  ctx.strokeText(text, w / 2, 50);
  ctx.fillStyle = color; ctx.fillText(text, w / 2, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set(1.5 * w / 320, 0.45, 1);
  sp.renderOrder = 10;
  return sp;
}

// Nhãn viên thuốc nền sáng, luôn quay về camera
function pillSprite(text, k = 1) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), f = `900 52px ${FONT},${EMOJI_FONT}`;
  x.font = f; const w = Math.ceil(x.measureText(text).width) + 48;
  c.width = w; c.height = 84; x.font = f;
  x.fillStyle = '#1b1b1b'; x.beginPath(); x.roundRect(0, 0, w, 84, 26); x.fill();
  x.fillStyle = '#fffdf3'; x.beginPath(); x.roundRect(5, 5, w - 10, 74, 22); x.fill();
  x.fillStyle = '#1b1b1b'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, 45);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set(0.0052 * w * k, 0.0052 * 84 * k, 1); sp.renderOrder = 9;
  return sp;
}

function diceFaceTexture(v) {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fdfdf8';
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = '#d8d4c4'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, s - 6, s - 6);
  const P = { 1: [[.5, .5]], 2: [[.27, .27], [.73, .73]], 3: [[.25, .25], [.5, .5], [.75, .75]],
    4: [[.27, .27], [.73, .27], [.27, .73], [.73, .73]], 5: [[.25, .25], [.75, .25], [.5, .5], [.25, .75], [.75, .75]],
    6: [[.27, .22], [.73, .22], [.27, .5], [.73, .5], [.27, .78], [.73, .78]] }[v];
  ctx.fillStyle = v === 1 || v === 4 ? '#c62828' : '#1d2a24';
  for (const [x, y] of P) { ctx.beginPath(); ctx.arc(x * s, y * s, v === 1 ? 17 : 11, 0, Math.PI * 2); ctx.fill(); }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Mặt xúc xắc theo thứ tự vật liệu của BoxGeometry: +x, -x, +y, -y, +z, -z
const DIE_FACES = [1, 6, 2, 5, 3, 4];
const FACE_UP = {
  2: new THREE.Euler(0, 0, 0), 5: new THREE.Euler(Math.PI, 0, 0),
  1: new THREE.Euler(0, 0, Math.PI / 2), 6: new THREE.Euler(0, 0, -Math.PI / 2),
  3: new THREE.Euler(-Math.PI / 2, 0, 0), 4: new THREE.Euler(Math.PI / 2, 0, 0),
};
function dieQuaternion(v, yaw) {
  const q = new THREE.Quaternion().setFromEuler(FACE_UP[v]);
  return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(q);
}

// ---------- Công trình theo cấp ----------
export function mat(color, opts = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...opts }); }
function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y + h / 2, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function roof(r, h, material, y, sx = 1, sz = 0.75) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 4), material);
  m.rotation.y = Math.PI / 4;
  m.scale.set(sx, 1, sz);
  m.position.y = y + h / 2;
  m.castShadow = true;
  return m;
}

// group = khoá nhóm màu (kiểu khách sạn), bus = bến xe (cấp 1-3)
export function makeBuilding(level, groupColor, group, bus, util) {
  if (util) return makeUtility(util, level);
  if (bus) return makeBusStation(level);
  if (level >= 5) return makeHotel(group, level);
  if (group) return makeHouse(group, level);
  const g = new THREE.Group();
  const accent = mat(groupColor);
  const wall = mat('#f6ead0');
  const win = mat('#5d8fb8', { roughness: 0.2, metalness: 0.3 });
  if (level === 1) {                 // Nhà cấp 4
    g.add(box(0.42, 0.22, 0.3, wall));
    g.add(roof(0.34, 0.2, accent, 0.22, 1, 0.8));
  } else if (level === 2) {          // Nhà phố
    g.add(box(0.34, 0.52, 0.3, wall));
    g.add(box(0.38, 0.05, 0.34, accent, 0, 0.52));
    g.add(box(0.2, 0.12, 0.02, win, 0, 0.3, 0.155));
    g.add(box(0.2, 0.12, 0.02, win, 0, 0.1, 0.155));
  } else if (level === 3) {          // Biệt thự
    g.add(box(0.62, 0.3, 0.32, mat('#ffffff')));
    g.add(roof(0.5, 0.22, accent, 0.3, 1.05, 0.62));
    g.add(box(0.18, 0.5, 0.18, mat('#ffffff'), 0.32, 0, 0.02));
    g.add(roof(0.15, 0.14, accent, 0.5).translateX(0.32));
  } else if (level === 4) {          // Cao ốc
    g.add(box(0.4, 1.0, 0.32, win));
    for (let k = 1; k < 5; k++) g.add(box(0.42, 0.03, 0.34, accent, 0, k * 0.2));
    g.add(box(0.03, 0.25, 0.03, mat('#cccccc'), 0, 1.0));
  } else if (level === 5) {          // Khách sạn
    g.add(box(0.72, 1.2, 0.34, mat('#c62828')));
    for (let k = 0; k < 5; k++) g.add(box(0.6, 0.08, 0.02, win, 0, 0.15 + k * 0.2, 0.175));
    g.add(box(0.76, 0.08, 0.38, mat('#f2b705', { metalness: 0.6, roughness: 0.3 }), 0, 1.2));
    g.add(box(0.3, 0.16, 0.04, mat('#f2b705', { emissive: '#7a5a00' }), 0, 1.28));
  }
  return g;
}

// ---------- Lớp chính ----------
// ---------- Nhân vật đòi nợ 3D (ghép từ khối đơn giản) ----------
// Mặt hướng về +z. userData: head, armL, armR, legL, legR (xoay quanh khớp vai/hông), size
export function makeCollector(key) {
  const SKIN = '#f1c27d';
  const C = {
    ba:  { shirt: '#212121', pants: '#37474f', size: 1.0 },
    tu:  { shirt: '#e91e63', pants: '#4e342e', size: 0.95 },
    sau: { shirt: '#5d4037', pants: '#212121', size: 0.9 },
    bi:  { shirt: '#29b6f6', pants: '#1565c0', size: 0.72 },
  }[key] || { shirt: '#666', pants: '#333', size: 1 };
  const g = new THREE.Group(), u = g.userData;
  const m = (c, o) => mat(c, o);
  const add = (parent, geo, material, x, y, z) => { const o = new THREE.Mesh(geo, material); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
  const kid = key === 'bi';
  // chân (khớp ở hông)
  const leg = side => {
    const j = new THREE.Group(); j.position.set(side * 0.075, 0.3, 0); g.add(j);
    add(j, new THREE.CylinderGeometry(0.045, 0.04, 0.27, 10), m(C.pants), 0, -0.14, 0);
    add(j, new THREE.BoxGeometry(0.08, 0.05, 0.13), m(key === 'sau' ? '#8d6e63' : '#111'), 0, -0.28, 0.03);
    return j;
  };
  u.legL = leg(1); u.legR = leg(-1);
  // thân
  const body = u.body = add(g, new THREE.CylinderGeometry(0.13, 0.15, 0.32, 14), m(C.shirt), 0, 0.46, 0);
  u.props = [];
  // tay (khớp ở vai)
  const arm = side => {
    const j = new THREE.Group(); j.position.set(side * 0.17, 0.59, 0); g.add(j);
    const bare = key === 'ba';   // anh Ba mặc ba lỗ, tay xăm kín
    add(j, new THREE.CylinderGeometry(0.035, 0.032, 0.25, 8), m(bare ? '#3e5f8a' : C.shirt), 0, -0.12, 0);
    add(j, new THREE.SphereGeometry(0.04, 10, 8), m(SKIN), 0, -0.26, 0);
    return j;
  };
  u.armL = arm(1); u.armR = arm(-1);
  // đầu
  const head = u.head = new THREE.Group(); head.position.y = 0.6; g.add(head);
  const hr = kid ? 0.15 : 0.12;
  add(head, new THREE.SphereGeometry(hr, 20, 16), m(SKIN, { roughness: key === 'ba' ? 0.25 : 0.7 }), 0, hr * 0.8, 0);
  const eyes = m('#111');
  for (const sx of [-1, 1]) add(head, new THREE.SphereGeometry(kid ? 0.022 : 0.017, 8, 6), eyes, sx * hr * 0.38, hr * 0.9, hr * 0.92);
  add(head, new THREE.BoxGeometry(hr * 0.6, 0.014, 0.01), m('#8d1c1c'), 0, hr * 0.45, hr * 0.98);   // miệng
  if (key === 'ba') {
    // kính đen, dây chuyền vàng, xăm trên ngực
    u.glasses = add(head, new THREE.BoxGeometry(0.2, 0.045, 0.03), m('#000', { roughness: 0.1, metalness: 0.5 }), 0, hr * 0.92, hr * 0.95);
    const chain = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.014, 8, 24), m('#ffc400', { metalness: 0.9, roughness: 0.2, emissive: '#5a4300' }));
    chain.position.set(0, 0.58, 0.07); chain.rotation.x = 1.2; g.add(chain); u.props.push(chain);
  } else if (key === 'tu') {
    // búi tóc, loa cầm tay, con cá
    add(head, new THREE.SphereGeometry(hr * 1.02, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), m('#1b1b1b'), 0, hr * 0.85, -0.01);
    add(head, new THREE.SphereGeometry(0.06, 12, 10), m('#1b1b1b'), 0, hr * 1.7, -0.06);
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 14, 1, true), m('#fdd835', { side: THREE.DoubleSide }));
    horn.position.set(0, -0.3, 0.08); horn.rotation.x = -Math.PI / 2; u.armR.add(horn); u.props.push(horn); u.horn = horn;
    const fish = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), m('#90a4ae', { metalness: 0.4 }));
    fish.scale.set(0.6, 0.6, 2); fish.position.set(0, -0.3, 0.05); u.armL.add(fish); u.props.push(fish);
  } else if (key === 'sau') {
    // nón lá, tóc bạc, giỏ xách
    add(head, new THREE.SphereGeometry(hr * 1.02, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), m('#e0e0e0'), 0, hr * 0.85, -0.01);
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.16, 24), m('#e8d29a', { roughness: 0.9 }));
    hat.position.y = hr * 1.85; hat.castShadow = true; head.add(hat);
    const bag = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.08, 12), m('#a1887f'));
    bag.position.set(0, -0.32, 0); u.armL.add(bag); u.props.push(bag);
  } else if (key === 'bi') {
    // mũ lưỡi trai, kẹo mút
    add(head, new THREE.SphereGeometry(hr * 1.04, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), m('#e53935'), 0, hr * 0.95, 0);
    add(head, new THREE.BoxGeometry(0.16, 0.02, 0.12), m('#e53935'), 0, hr * 1.05, hr + 0.03);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 6), m('#fff'));
    stick.position.set(0, -0.33, 0.02); u.armL.add(stick); u.props.push(stick);
    const pop = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.02, 8, 16), m('#ff4081', { emissive: '#5a0020' }));
    pop.position.set(0, -0.42, 0.02); u.armL.add(pop); u.props.push(pop);
  }
  // tờ giấy nợ trên tay phải (trừ cô Tư đang cầm loa)
  if (key !== 'tu') {
    if (!makeCollector.billTex) {
      const c = document.createElement('canvas'); c.width = 96; c.height = 128;
      const x = c.getContext('2d');
      x.fillStyle = '#fffde7'; x.fillRect(0, 0, 96, 128);
      x.strokeStyle = '#999'; x.lineWidth = 3; x.strokeRect(2, 2, 92, 124);
      x.fillStyle = '#c62828'; x.font = `900 44px ${FONT}`; x.textAlign = 'center'; x.fillText('NỢ', 48, 58);
      x.fillStyle = '#555'; for (let k = 0; k < 4; k++) x.fillRect(14, 76 + k * 12, 68 - (k % 2) * 20, 4);
      makeCollector.billTex = new THREE.CanvasTexture(c); makeCollector.billTex.colorSpace = THREE.SRGBColorSpace;
    }
    const bill = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.17), new THREE.MeshBasicMaterial({ map: makeCollector.billTex, side: THREE.DoubleSide }));
    bill.position.set(0, -0.34, 0.04); u.armR.add(bill); u.bill = bill; u.props.push(bill);
  }
  // bóng dưới chân
  const sh = new THREE.Mesh(new THREE.CircleGeometry(0.17, 20), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.22, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.012; g.add(sh);
  u.size = C.size * 1.3;
  return g;
}

export class Board3D {
  constructor(container, board, { onTileClick, onStep, onSfx } = {}) {
    setBoardLayout(board.roads);
    this.compact = (container.clientWidth || innerWidth) < 600;   // màn điện thoại: ô vòng trong vẽ gọn
    GO = board.go || 200;
    this.onStep = onStep;
    this.onSfx = onSfx || (() => {});
    this.showSeq = null;
    this.perfParts = [];
    this.floaters = [];        // hiệu ứng bay (biểu cảm, tiền, đồng xu)
    this.prevMoney = null;
    const follow = localStorage.getItem('ctp_follow');
    this.follow = follow ? follow === 'on' : !matchMedia('(prefers-reduced-motion: reduce)').matches;   // máy xin giảm chuyển động thì mặc định đứng yên
    this.board = board;
    this.container = container;
    this.onTileClick = onTileClick;
    this.tokens = new Map();     // id -> { group, queue, anim, tile }
    this.buildings = new Map();  // tile -> { key, obj }
    this.lastSeq = null;
    this.clock = new THREE.Clock();

    // Chế độ nhẹ cho điện thoại/máy bảng: độ phân giải tối đa 1,5, bóng đổ 1024px, bóng cứng
    const lite = this.lite = window.matchMedia('(pointer: coarse)').matches;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio, lite ? 1.5 : 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = lite ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    r.shadowMap.autoUpdate = false;     // bóng chỉ vẽ lại liên tục khi có thứ chuyển động (xem frame)
    this.shadowHot = 2; this.shadowTick = 0;
    container.appendChild(r.domElement);
    r.domElement.setAttribute('role', 'img'); r.domElement.setAttribute('aria-label', 'Bàn cờ 3D. Xem từng ô bằng bàn phím ở menu Thêm, mục Danh sách ô đất.');

    const scene = this.scene = new THREE.Scene();
    // Gom vật thể bị gỡ khỏi scene để giải phóng bộ nhớ GPU (xem gcScene)
    this.trash = []; this.gcAt = 0;
    const rm = scene.remove.bind(scene);
    scene.remove = (...objs) => { this.trash.push(...objs); return rm(...objs); };
    scene.background = new THREE.Color('#0f3d2e');
    scene.fog = new THREE.Fog('#0f3d2e', 30 * BS, 60 * BS + 20 * (BS - 1));

    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
    this.controls = new OrbitControls(this.camera, r.domElement);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = 1.3;
    this.controls.minDistance = 5;
    this.controls.maxDistance = 32 * BS;

    this.hemi = new THREE.HemisphereLight('#ffffff', '#2c4a3a', 1.6);
    scene.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight('#fff6e0', 2.2);
    sun.position.set(6 * BS, 16 * BS, 9 * BS);
    sun.castShadow = true;
    sun.shadow.mapSize.set(lite ? 1024 : 2048, lite ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -HALF - 3, right: HALF + 3, top: HALF + 3, bottom: -HALF - 3, near: 1, far: 40 + 20 * (BS - 1) });
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    // Mặt bàn (vẽ bằng canvas)
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = TEX;
    this.boardTex = new THREE.CanvasTexture(this.canvas);
    this.boardTex.colorSpace = THREE.SRGBColorSpace;
    this.boardTex.anisotropy = r.capabilities.getMaxAnisotropy();
    const wood = mat('#6b4423');
    const top = new THREE.MeshStandardMaterial({ map: this.boardTex, roughness: 0.85 });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(SIZE, 0.3, SIZE), [wood, wood, top, wood, wood, wood]);
    slab.position.y = -0.15;
    slab.receiveShadow = true;
    scene.add(slab);
    const table = this.table = new THREE.Mesh(new THREE.CircleGeometry(40 * Math.max(1, BS), 48), mat('#174d39'));
    table.rotation.x = -Math.PI / 2;
    table.position.y = -0.3;
    table.receiveShadow = true;
    scene.add(table);

    // Ô đang có lượt (viền vàng nhấp nháy)
    this.highlight = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: '#ffd54a', transparent: true, opacity: 0.45, depthWrite: false }));
    this.highlight.rotation.x = -Math.PI / 2;
    this.highlight.position.y = 0.01;
    scene.add(this.highlight);

    // chỗ xúc xắc nằm: giữa bàn phía dưới; có vòng trong thì dời vào khe trống bên phải
    [this.diceX, this.diceZ] = !ROADS.length ? [0, 3.0] : [2.5, 3.6];
    // Xúc xắc
    const faceMats = DIE_FACES.map(v => new THREE.MeshStandardMaterial({ map: diceFaceTexture(v), roughness: 0.4 }));
    this.dice = [0, 1].map(k => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), faceMats);
      m.castShadow = true;
      m.userData.home = new THREE.Vector3((k === 0 ? -0.45 : 0.45) + this.diceX, 0.275, this.diceZ);
      m.position.copy(m.userData.home);
      scene.add(m);
      return m;
    });
    this.diceAnim = [];
    this.spinning = false;
    this.spinAxisA = new THREE.Vector3(1, 0.6, 0.3).normalize();
    this.spinAxisB = new THREE.Vector3(-0.4, 1, 0.7).normalize();

    // Hai chồng thẻ 3D đặt trên ô Cơ hội / Khí vận giữa bàn
    // chỗ đặt 2 chồng thẻ: bàn 60 thì nằm ở góc giữa 2 vòng
    const dk = ROADS.length ? [3.58, -3.58] : [2.75, -2.75];
    this.deckPos = { chance: new THREE.Vector3(-dk[0], 0, dk[1]), chest: new THREE.Vector3(dk[0], 0, dk[1]) };
    for (const deck of ['chance', 'chest']) {
      const side = mat(deck === 'chance' ? '#b71c1c' : '#c9a800');
      const topM = new THREE.MeshStandardMaterial({ map: cardBackTexture(deck), roughness: 0.6 });
      const pile = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 0.58), [side, side, topM, side, side, side]);
      pile.position.copy(this.deckPos[deck]).setY(0.06); pile.position.z -= 0.26;   // lùi lên trên, chừa chữ Cơ hội / Khí vận in dưới bàn
      pile.castShadow = true;
      scene.add(pile);
    }
    if (HUB) this.makeRiver();
    this.makeJar();
    this.bankFx = new BankFx(this);
    this.jailFx = new JailFx(this);
    this.cardAnim = null;
    this.arrests = [];        // xe công an đang chạy
    this.collectors = new Map(); // con nợ id -> { group, who } người đòi nợ đi theo
    this.quakeSeq = null; this.quakeT = null; this.slideIds = new Set();
    this.bigDieSeq = null; this.giant = null; this.squash = new Map(); // id -> thời điểm (0..1) xúc xắc lăn tới
    this.fx = null;           // hiệu ứng thời tiết theo sự kiện vòng
    this.fxKey = null;

    this.drawBoard(null);
    this.resetView();
    this.bindPointer();
    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
    r.setAnimationLoop(() => this.frame());
  }

  // ---------- Camera / input ----------
  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (!this.userMovedCamera) this.resetView();
  }

  resetView() {
    const aspect = this.camera.aspect || 1;
    const portrait = aspect < 1;
    // Màn hình dọc: đặt camera đủ xa để vừa chiều ngang bàn cờ
    const halfFov = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const dist = (portrait ? 6.9 / (Math.tan(halfFov) * aspect) : 18.6 * Math.max(1, 1.15 / aspect)) * (HALF / 6.1);
    const elev = portrait ? 1.2 : 0.95; // màn hình dọc nhìn từ trên xuống nhiều hơn
    const tz = portrait ? -1.6 : -0.5;  // lùi tâm nhìn về phía sau để thấy tòa ngân hàng
    this.camera.position.set(0, Math.sin(elev) * dist, Math.cos(elev) * dist + tz);
    this.controls.target.set(0, 0, tz);
    this.controls.update();
    this.home = { pos: this.camera.position.clone(), target: this.controls.target.clone() };
    this.userMovedCamera = false;
  }

  setFollow(on) {
    this.follow = on;
    localStorage.setItem('ctp_follow', on ? 'on' : 'off');
    if (on) this.userMovedCamera = false;
  }

  // Đánh dấu các ô có thể chọn. labels { ô: chữ }: các ô khác tối đi, ô chọn được có nhãn nổi trên bàn (bấm nhãn cũng được)
  setPickable(tiles, labels = null) {
    const key = JSON.stringify([tiles, labels]);
    if (key === this.pickKey) return;
    this.pickKey = key;
    if (!this.pickMarks) {
      const plane = new THREE.PlaneGeometry(1, 1);
      const layer = (color, opacity, y) => Array.from({ length: N }, (_, i) => {
        const m = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })), g = tileGeom(i);
        m.position.set(g.cx, y, g.cz); m.visible = false;
        if (g.road) { m.rotation.set(-Math.PI / 2, 0, -g.angle); m.scale.set(g.w, g.h, 1); }
        else { m.rotation.x = -Math.PI / 2; m.scale.set(g.x1 - g.x0, g.z1 - g.z0, 1); }
        this.scene.add(m);
        return m;
      });
      this.pickMarks = layer('#4fc3f7', 0.35, 0.012); this.dimMarks = layer('#071a13', 0.6, 0.011);
      this.pickMarks.forEach(m => m.scale.multiplyScalar(0.92));
    }
    const set = new Set(tiles || []);
    this.pickMarks.forEach((m, i) => { m.visible = set.has(i); });
    this.dimMarks.forEach((m, i) => { m.visible = !!labels && !set.has(i); });
    (this.pickLabels || []).forEach(sp => { this.scene.remove(sp); sp.material.map.dispose(); sp.material.dispose(); });
    this.pickLabels = !labels ? [] : [...set].filter(i => labels[i]).map(i => {
      const sp = pillSprite(labels[i], this.compact ? 1.45 : 1), g = tileGeom(i), b = this.buildings.get(i);
      sp.position.set(g.cx, b ? 1.25 : 0.6, g.cz); sp.userData.tile = i;
      this.scene.add(sp);
      return sp;
    });
  }

  // ---------- Thẻ Cúp điện: ổ cắm rút nổi trên ô bị cúp ----------
  updateDark(game) {
    if (!this.darkMarks) this.darkMarks = new Map();
    for (const [k, st] of Object.entries(game.props)) {
      const i = +k, cur = this.darkMarks.get(i);
      if (!!st.dark === !!cur) continue;
      if (cur) { this.scene.remove(cur); this.darkMarks.delete(i); continue; }
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture('🔌'), transparent: true, depthWrite: false })), g = tileGeom(i);
      sp.scale.setScalar(0.55); sp.position.set(g.cx, 1.5, g.cz);
      this.scene.add(sp); this.darkMarks.set(i, sp);
    }
  }

  // ---------- Thẻ Bão: lốc xoáy chạy dọc 1 cạnh bàn ----------
  typhoon(side) {
    const g0 = tileGeom(side * 10), g1 = tileGeom((side * 10 + 10) % 40), group = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color: '#90a4ae', transparent: true, opacity: 0.75, roughness: 1 });
    const rings = Array.from({ length: 9 }, (_, k) => {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.13 + k * 0.075, 0.07 + k * 0.012, 6, 18), m);
      r.rotation.x = Math.PI / 2; r.position.y = 0.1 + k * 0.22; group.add(r); return r;
    });
    for (let k = 0; k < 5; k++) {
      const c = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture(k % 2 ? '⚡' : '☁️'), transparent: true, depthWrite: false }));
      c.material.color.set(k % 2 ? '#ffffff' : '#78909c'); c.scale.setScalar(k % 2 ? 0.6 : 1.3);
      c.position.set(Math.cos(k * 1.3) * 0.7, 2.25, Math.sin(k * 1.3) * 0.5); group.add(c);
    }
    group.visible = false; this.scene.add(group);
    this.storm = { group, rings, t: 0, from: new THREE.Vector3(g0.cx, 0, g0.cz), to: new THREE.Vector3(g1.cx, 0, g1.cz) };
  }
  updateStorm(dt) {
    const s = this.storm; if (!s) return;
    s.t += dt; if (s.t < 0) return;
    const k = s.t / 3.4;
    if (k >= 1) { this.scene.remove(s.group); this.storm = null; return; }
    s.group.visible = true; this.shadowHot = Math.max(this.shadowHot, 0.2);
    s.group.position.lerpVectors(s.from, s.to, k);
    s.group.scale.setScalar(Math.min(1, k * 8, (1 - k) * 8));
    s.rings.forEach((r, j) => { r.position.x = Math.sin(s.t * 9 - j * 0.7) * 0.03 * j; r.position.z = Math.cos(s.t * 9 - j * 0.7) * 0.03 * j; });
  }

  tokenPos(id) {
    const tk = this.tokens.get(id);
    return tk ? tk.group.position.clone() : null;
  }

  // ---------- Nhà "ăn tiền": có người dừng ở nhà cấp 3+ của người khác ----------
  // Nhà nhai nhóp nhép, tiền giấy từ quân cờ bay vào cửa, cuối cùng nuốt ực và hất quân cờ nảy lên.
  // Càng cấp cao càng mạnh: nhiều tiền hơn, nhai lâu hơn, nhún mạnh hơn.
  eatRent(tile, playerId) {
    const b = this.buildings.get(tile);
    if (!b || b.level < 3) return;
    (this.eats || (this.eats = [])).push({ tile, id: playerId, t: -this.movingTime() - 0.15, notes: null });
    if (b.level >= 4) (this.parties || (this.parties = [])).push({ tile, t: -this.movingTime() - 0.5, parts: null });   // cao ốc trở lên: ăn mừng
  }

  // ---------- Cao ốc trở lên "mở tiệc" khi có người dừng: cả tòa nhấp nháy, pháo hoa, cư dân nhảy múa ----------
  // Càng cấp cao càng nhiều pháo hoa và cư dân. Dọn sạch sau ~3,2 giây.
  startParty(e, b) {
    const obj = b.obj, lv = b.level, k = Math.min(lv - 4, 5) / 5;      // 0 (cao ốc) .. 1 (khách sạn +4 tầng)
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const root = new THREE.Group(); this.scene.add(root); e.root = root;
    // vỏ sáng ôm cả tòa nhà, đổi màu và nhấp nháy
    e.shellMat = new THREE.MeshBasicMaterial({ color: 0xffd54a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const shell = new THREE.Mesh(new THREE.BoxGeometry(size.x * 1.08 + 0.04, size.y * 1.04 + 0.04, size.z * 1.08 + 0.04), e.shellMat);
    shell.position.copy(c); root.add(shell);
    // pháo hoa: mỗi quả bay lên từ nóc rồi nổ thành chùm hạt
    const top = box.max.y;
    e.fireworks = Array.from({ length: 3 + Math.round(k * 5) }, (_, i) => {
      const n = 60, pos = new Float32Array(n * 3), vel = [];
      for (let j = 0; j < n; j++) {
        const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), sp = 1.3 + Math.random() * 0.6;
        vel.push(new THREE.Vector3(r * Math.cos(a) * sp, u * sp + 0.3, r * Math.sin(a) * sp));
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({ map: this.sparkTex(), color: new THREE.Color().setHSL(Math.random(), 1, 0.6), size: 0.24, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      const pts = new THREE.Points(geo, mat); pts.visible = false; root.add(pts);
      const rocket = new THREE.Mesh(this.partyGeo('rocket'), mat); rocket.visible = false; root.add(rocket);
      const at = new THREE.Vector3(c.x + (Math.random() - 0.5) * 0.9, top + 0.9 + Math.random() * 0.6, c.z + (Math.random() - 0.5) * 0.9);
      return { pts, rocket, mat, vel, at, from: new THREE.Vector3(c.x, top, c.z), d: 0.15 + i * (1.9 / (3 + k * 5)) };
    });
    // cư dân đứng quanh chân tòa nhà nhảy cẫng lên, vẫy tay, đội mũ tiệc
    const R = Math.max(size.x, size.z) / 2 + 0.22, cnt = 5 + Math.round(k * 4);
    e.people = Array.from({ length: cnt }, (_, i) => {
      const a = (i / cnt) * Math.PI * 2 + 0.3, man = new THREE.Group();
      const shirt = new THREE.MeshLambertMaterial({ color: new THREE.Color().setHSL(i / cnt, 0.75, 0.55) });
      const body = new THREE.Mesh(this.partyGeo('body'), shirt); body.position.y = 0.1; man.add(body);
      const head = new THREE.Mesh(this.partyGeo('head'), this.partyMat('skin')); head.position.y = 0.23; man.add(head);
      const hat = new THREE.Mesh(this.partyGeo('hat'), new THREE.MeshLambertMaterial({ color: new THREE.Color().setHSL((i / cnt + 0.5) % 1, 0.9, 0.55) })); hat.position.y = 0.3; man.add(hat);
      const arms = [-1, 1].map(sd => { const arm = new THREE.Mesh(this.partyGeo('arm'), shirt); arm.position.set(sd * 0.065, 0.16, 0); man.add(arm); return arm; });
      man.position.set(c.x + Math.cos(a) * R, 0, c.z + Math.sin(a) * R);
      man.lookAt(c.x + Math.cos(a) * R * 3, 0, c.z + Math.sin(a) * R * 3);
      man.scale.setScalar(0.01); root.add(man);
      return { man, arms, ph: Math.random() * Math.PI * 2, shirt, hatMat: hat.material };
    });
    e.cheers = ['🎉', '🥳', '🎊'].slice(0, 2 + Math.round(k)).map((em, i) => ({ em, d: 0.3 + i * 0.5, done: false }));
    e.c = c; e.top = top;
    this.onSfx('party');
  }
  sparkTex() {   // hạt pháo hoa tròn, sáng ở tâm
    if (!this._spark) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64;
      const x = cv.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, '#fff'); gr.addColorStop(0.3, 'rgba(255,255,255,.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
      this._spark = new THREE.CanvasTexture(cv);
    }
    return this._spark;
  }
  partyGeo(kind) {
    const G = this.partyGeos || (this.partyGeos = {});
    if (!G[kind]) G[kind] = kind === 'body' ? new THREE.CylinderGeometry(0.045, 0.06, 0.18, 8)
      : kind === 'head' ? new THREE.SphereGeometry(0.05, 10, 8)
      : kind === 'hat' ? new THREE.ConeGeometry(0.035, 0.08, 8)
      : kind === 'arm' ? new THREE.BoxGeometry(0.025, 0.12, 0.025).translate(0, 0.06, 0)
      : new THREE.SphereGeometry(0.04, 6, 4);
    return G[kind];
  }
  partyMat(kind) {
    const M = this.partyMats || (this.partyMats = {});
    return M[kind] || (M[kind] = new THREE.MeshLambertMaterial({ color: 0xffcc99 }));
  }
  updateParties(dt) {
    if (!this.parties || !this.parties.length) return;
    const DUR = 3.2;
    this.parties = this.parties.filter(e => {
      e.t += dt;
      if (e.t < 0) return true;
      const b = this.buildings.get(e.tile);
      if (!e.root) { if (!b || b.level < 4) return false; this.startParty(e, b); }
      const t = e.t, fade = Math.min(1, (DUR - t) / 0.5);
      // nhấp nháy đổi màu
      const blink = (Math.sin(t * 22) > 0 ? 1 : 0.35) * fade;
      e.shellMat.color.setHSL((t * 0.8) % 1, 1, 0.55);
      e.shellMat.opacity = 0.28 * blink;
      // pháo hoa
      for (const f of e.fireworks) {
        const u = t - f.d;
        f.rocket.visible = u > 0 && u < 0.35;
        if (f.rocket.visible) f.rocket.position.lerpVectors(f.from, f.at, u / 0.35);
        const v = u - 0.35;
        f.pts.visible = v > 0 && v < 1.3;
        if (!f.pts.visible) continue;
        if (!f.popped) { f.popped = true; this.onSfx('pop'); }
        const a = f.pts.geometry.attributes.position;
        for (let j = 0; j < f.vel.length; j++) {
          const w = f.vel[j];
          a.setXYZ(j, f.at.x + w.x * v, f.at.y + w.y * v - 0.9 * v * v, f.at.z + w.z * v);
        }
        a.needsUpdate = true;
        f.mat.opacity = Math.max(0, 1 - v / 1.3);
      }
      // cư dân nhảy múa
      for (const p of e.people) {
        const grow = Math.min(1, t / 0.25) * fade * 1.5;
        p.man.scale.setScalar(Math.max(0.01, grow));
        p.man.position.y = Math.abs(Math.sin(t * 9 + p.ph)) * 0.1;
        p.arms.forEach((arm, i) => { arm.rotation.z = (i ? -1 : 1) * (2.4 + Math.sin(t * 14 + p.ph + i) * 0.5); });
      }
      for (const ch of e.cheers) if (!ch.done && t > ch.d) {
        ch.done = true;
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture(ch.em), transparent: true, depthTest: false }));
        sp.scale.setScalar(0.85); sp.renderOrder = 11;
        this.addFloater(sp, { from: new THREE.Vector3(e.c.x + (Math.random() - 0.5) * 0.6, e.top + 0.3, e.c.z + (Math.random() - 0.5) * 0.6), dur: 1.6, rise: 1.1 });
      }
      if (t < DUR) return true;
      this.scene.remove(e.root);
      e.root.traverse(o => {
        if (o.isPoints || (o.geometry && o.geometry.type === 'BoxGeometry' && o.material === e.shellMat)) o.geometry.dispose();
        if (o.material && o.material !== this.partyMats.skin) o.material.dispose();
      });
      return false;
    });
  }
  updateEats(dt) {
    if (!this.eats || !this.eats.length) return;
    this.eats = this.eats.filter(e => {
      e.t += dt;
      if (e.t < 0) return true;
      const b = this.buildings.get(e.tile), tk = this.tokens.get(e.id);
      if (!b) return false;
      const lv = b.level, k = Math.min(lv - 3, 6) / 6;          // 0 (biệt thự) .. 1 (khách sạn +4 tầng)
      const dur = 1.3 + k * 0.9, obj = b.obj;
      if (!e.notes) {                                            // bắt đầu: thả tiền bay vào cửa
        this.onSfx('chomp');
        const door = obj.localToWorld(new THREE.Vector3(0, 0.15, 0.3));
        const from = tk ? tk.group.position.clone().setY(0.7) : door.clone().setY(1);
        if (!this.noteMat) {
          const tex = new THREE.CanvasTexture(noteCanvas(100)); tex.colorSpace = THREE.SRGBColorSpace;
          this.noteMat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }); this.noteGeo = new THREE.PlaneGeometry(0.4, 0.2);
        }
        e.notes = Array.from({ length: 3 + Math.round(k * 9) }, (_, i) => {
          const m = new THREE.Mesh(this.noteGeo, this.noteMat); m.visible = false; this.scene.add(m);
          return { m, d: i * 0.09, from: from.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0, (Math.random() - 0.5) * 0.3)), to: door, spin: (Math.random() - 0.5) * 12 };
        });
        e.base = obj.position.y;
      }
      for (const n of e.notes) {                                 // tiền bay vòng cung rồi teo lại khi lọt vào cửa
        const u = (e.t - n.d) / 0.55;
        n.m.visible = u > 0 && u < 1;
        if (!n.m.visible) continue;
        n.m.position.lerpVectors(n.from, n.to, u); n.m.position.y += Math.sin(u * Math.PI) * 0.6;
        n.m.rotation.set(-1.1, e.t * n.spin, 0); n.m.scale.setScalar(1 - u * 0.7);
      }
      const u = Math.min(e.t / dur, 1);
      const amp = (0.07 + 0.1 * k) * (1 - u);
      const chew = u < 0.75 ? Math.sin(e.t * 17) * amp : 0;
      const gulp = u >= 0.75 ? Math.sin((u - 0.75) / 0.25 * Math.PI) : 0;    // nuốt ực: vươn cao rồi về
      if (obj.userData.grow >= 1) obj.scale.set(1 - chew * 0.6 - gulp * 0.08, 1 + chew + gulp * (0.12 + 0.12 * k), 1 - chew * 0.6 - gulp * 0.08);
      obj.position.y = e.base + gulp * 0.05;
      if (tk && !tk.anim && !tk.queue.length && u >= 0.75) tk.group.position.y = gulp * (0.35 + 0.35 * k);   // hất quân cờ nảy lên
      if (u < 1) return true;
      obj.scale.set(1, 1, 1); obj.position.y = e.base;
      if (tk && !tk.anim) tk.group.position.y = 0;
      e.notes.forEach(n => this.scene.remove(n.m));
      return false;
    });
  }

  // Thời gian còn lại cho tới khi mọi quân cờ đi xong
  movingTime() {
    let max = 0;
    for (const tk of this.tokens.values()) {
      let t = tk.anim ? tk.anim.dur - tk.anim.t : 0;
      for (const q of tk.queue) t += q.dur;
      max = Math.max(max, t);
    }
    return max;
  }

  addFloater(obj, { from, to = null, dur = 1.6, rise = 1.2, delay = 0, arc = 0 }) {
    obj.visible = false;
    obj.position.copy(from);
    this.scene.add(obj);
    this.floaters.push({ obj, from: from.clone(), to: to && to.clone(), dur, rise, arc, t: -delay });
  }

  // Biểu cảm bay lên trên quân cờ
  emote(id, emoji) {
    const pos = this.tokenPos(id);
    if (!pos) return;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture(emoji), transparent: true, depthTest: false }));
    sp.scale.set(0.9, 0.9, 0.9);
    sp.renderOrder = 11;
    this.addFloater(sp, { from: pos.add(new THREE.Vector3(0, 1.0, 0)), dur: 2, rise: 1.6 });
  }

  // Số tiền +/- nổi lên, đồng xu bay từ người trả sang người nhận
  moneyEffects(game) {
    const now = Object.fromEntries(game.players.map(p => [p.id, p.money]));
    const prev = this.prevMoney;
    this.prevMoney = now;
    if (!prev) return;
    const delay = this.movingTime();
    const payers = [], payees = [];
    for (const p of game.players) {
      const d = now[p.id] - (prev[p.id] ?? now[p.id]);
      if (!d || p.bankrupt) continue;
      const pos = this.tokenPos(p.id);
      if (!pos) continue;
      (d < 0 ? payers : payees).push({ id: p.id, d });
      const sp = textSprite(`${d > 0 ? '+' : ''}${d}tr`, d > 0 ? '#128a35' : '#d01818', true);
      this.addFloater(sp, { from: pos.add(new THREE.Vector3(0, 1.1, 0)), dur: 1.8, rise: 1.0, delay });
    }
    if (payers.length && payees.length) {
      // Tờ tiền giấy bay từ người trả sang người nhận (đúng mệnh giá, tối đa 6 tờ)
      const geo = new THREE.PlaneGeometry(0.56, 0.28);
      for (const a of payers) for (const b of payees) {
        const amount = Math.min(-a.d, b.d);
        const notes = breakdown(amount).flatMap(n => Array(n.n).fill(n.v)).slice(0, 6);
        notes.forEach((v, k) => {
          if (!this.noteTex) this.noteTex = new Map();
          if (!this.noteTex.has(v)) {
            const tex = new THREE.CanvasTexture(noteCanvas(v));
            tex.colorSpace = THREE.SRGBColorSpace;
            this.noteTex.set(v, new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
          }
          const note = new THREE.Mesh(geo, this.noteTex.get(v));
          note.rotation.set(-Math.PI / 2 + 0.5, 0, Math.random() * 6);
          // vị trí lúc bắt đầu bay được tính lại khi hiệu ứng chạy (quân có thể còn đang đi)
          const f = { obj: note, fromId: a.id, toId: b.id, dur: 0.9, rise: 0, arc: 1.5, spin: 5, t: -(delay + k * 0.12) };
          note.visible = false;
          this.scene.add(note);
          this.floaters.push(f);
        });
      }
    }
  }

  bindPointer() {
    const el = this.renderer.domElement;
    let down = null;
    el.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
    el.addEventListener('pointermove', e => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) { this.camGoal = null; this.camBack = null; } });
    el.addEventListener('pointerup', e => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved > 6) { this.userMovedCamera = true; return; }
      const rect = el.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      const ray = new THREE.Raycaster();
      ray.setFromCamera(ndc, this.camera);
      const lab = this.pickLabels && this.pickLabels.length ? ray.intersectObjects(this.pickLabels)[0] : null;
      if (lab) { if (this.onTileClick) this.onTileClick(lab.object.userData.tile); return; }
      const hit = new THREE.Vector3();
      if (ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit)) {
        const i = tileAt(hit.x, hit.z);
        if (i !== null && this.onTileClick) this.onTileClick(i);
      }
    });
    el.addEventListener('wheel', () => { this.userMovedCamera = true; this.camGoal = null; this.camBack = null; }, { passive: true });
  }

  // ---------- Vẽ mặt bàn ----------
  drawBoard(game) {
    const ctx = this.canvas.getContext('2d');
    const { tiles, groups } = this.board;
    const players = new Map((game ? game.players : []).map(p => [p.id, p]));
    const INK = '#1b1b1b', RED = '#d62828';

    // Giấy in: nền trắng ngà, lấm tấm, nếp gấp
    if (!this.paper) this.paper = paperCanvas();
    ctx.drawImage(this.paper, 0, 0);

    // ---- Giữa bàn (bàn lớn: phóng to phần trang trí giữa theo tỉ lệ) ----
    const at = (x, z) => [(x + HALF) * PX, (z + HALF) * PX];
    ctx.save();
    // Ô đặt thẻ (xoay chéo như trên bàn giấy)
    const deck = (x, z, color, ink, label) => {
      ctx.save();
      ctx.translate(...at(x, z)); ctx.rotate(Math.PI / 4);
      const w = 1.7 * PX;
      if (ROADS.length) { ctx.rotate(-Math.PI / 4); ctx.scale(0.82, 0.82); }
      ctx.fillStyle = color; ctx.fillRect(-w / 2, -w / 2, w, w);
      ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.strokeRect(-w / 2, -w / 2, w, w);
      if (!ROADS.length) ctx.rotate(-Math.PI / 4);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = ink;
      ctx.font = `900 ${(ROADS.length ? 0.36 : 0.29) * PX}px ${FONT}`; ctx.fillText(label, 0, (ROADS.length ? 0.5 : 0.36) * PX);
      ctx.restore();
    };
    const dp = this.deckPos;
    deck(dp.chance.x, dp.chance.z, '#e53935', '#fff', 'CƠ HỘI');
    deck(dp.chest.x, dp.chest.z, '#f7d417', INK, 'KHÍ VẬN');

    // Tiền giấy bay quanh linh vật
    (!ROADS.length ? [[-1.7, -1.5, -0.5, 500], [1.6, -1.2, 0.4, 100], [-1.2, -3.4, 0.3, 50], [1.3, -3.5, -0.35, 1000], [2.6, -0.4, 0.6, 10]]
      : [[-3.6, -1.7, -0.4, 500], [3.6, -1.7, 0.4, 100], [-1.6, -3.6, 0.3, 50], [1.6, -3.6, -0.35, 1000], [3.6, 1.8, 0.5, 10]])
      .forEach(([x, z, r, v]) => {
        ctx.save(); ctx.translate(...at(x, z)); ctx.rotate(r);
        ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 6;
        drawNote(ctx, v, -0.5 * PX, -0.25 * PX, 1.0 * PX, 0.5 * PX);
        ctx.restore();
      });
    // Linh vật và logo: bàn không có vòng trong thì ở giữa; bàn 60 thì dời vào khoảng giữa 2 vòng
    const LG = !ROADS.length ? { m: [0, -2.2, 1.05], l: [0, 1.25, 1] } : { m: [-3.6, 1.6, 0.62], l: [-2.65, 3.35, 0.56] };
    drawMascot(ctx, ...at(LG.m[0], LG.m[1]), LG.m[2] * PX);

    // Logo
    ctx.save();
    ctx.translate(...at(LG.l[0], LG.l[1])); ctx.scale(LG.l[2], LG.l[2]); ctx.rotate(-0.06);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `900 ${0.95 * PX}px ${FONT}`;
    ctx.lineJoin = 'round'; ctx.lineWidth = 0.12 * PX; ctx.strokeStyle = '#fff';
    ctx.strokeText('CỜ TỶ PHÚ', 0, 0);
    ctx.fillStyle = '#f2b705'; ctx.fillText('CỜ TỶ PHÚ', 6, 7);
    ctx.fillStyle = RED; ctx.fillText('CỜ TỶ PHÚ', 0, 0);
    ctx.font = `900 ${0.5 * PX}px ${FONT}`;
    ctx.strokeText('SÀI GÒN', 0, 0.85 * PX);
    ctx.fillStyle = '#1f4fb5'; ctx.fillText('SÀI GÒN', 0, 0.85 * PX);
    ctx.restore();
    ctx.restore();   // hết phần giữa bàn
    if (HUB) this.drawRoads(ctx);

    // ---- Các ô (nền, không có chủ; chủ sở hữu/thế chấp vẽ ở tấm phủ riêng, xem updateTileOverlays) ----
    tiles.forEach((t, i) => {
      const g = tileGeom(i);
      ctx.save(); ctx.translate((g.cx + HALF) * PX, (g.cz + HALF) * PX); ctx.scale(g.s, g.s);
      this.drawTile(ctx, i, null, players, false);
      ctx.restore();
    });
    this.strokeRings(ctx);
    this.boardTex.needsUpdate = true;
  }

  // Viền trong/ngoài của bàn và viền 2 mép vòng trong
  strokeRings(ctx) {
    ctx.strokeStyle = '#1b1b1b'; ctx.lineWidth = 8;
    ctx.strokeRect(C * PX, C * PX, (Q - 1) * W * PX, (Q - 1) * W * PX);
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, TEX - 10, TEX - 10);
  }

  // Vòng trong: lối vào/ra ở 4 bến, viền đá quanh vòng, bãi cỏ, sông và cù lao gấu trúc
  drawRoads(ctx) {
    const P = (x, z) => [(x + HALF) * PX, (z + HALF) * PX], rv = riverSpec();
    const rect = (h, fill) => { const [x, z] = P(-h, -h); ctx.fillStyle = fill; ctx.fillRect(x, z, 2 * h * PX, 2 * h * PX); };
    const loop = (rf, fill) => {
      ctx.beginPath();
      for (let j = 0; j <= 180; j++) { const th = j / 180 * Math.PI * 2, r = rf(th), [x, z] = P(Math.cos(th) * r, Math.sin(th) * r); j ? ctx.lineTo(x, z) : ctx.moveTo(x, z); }
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    };
    ctx.save();
    rect(RH + 0.16, '#8d8574'); rect(RH + 0.11, '#e4ddcb');
    // nền đá cẩm thạch viền vàng dưới lối vào/ra (thảm mũi tên chạy, cổng vòm, rào hoa là 3D: xem makeGates)
    for (const a of gateArms()) {
      ctx.save(); ctx.translate(...P(a.px, a.pz)); ctx.rotate(Math.atan2(a.d[0], -a.d[1])); ctx.scale(PX, PX);   // trục -y = vào trong
      const L = a.len - 0.12, w = GATE_W / 2 + 0.2;
      ctx.fillStyle = '#7a5a1e'; ctx.fillRect(-w - 0.05, -L, 2 * w + 0.1, L); ctx.fillStyle = '#fff4d6'; ctx.fillRect(-w - 0.015, -L, 2 * w + 0.03, L);
      ctx.restore();
    }
    rect(RH - RZ, '#7cb342');
    loop(th => rv.rout(th) + 0.07, '#a89676'); loop(rv.rout, '#2f7fb8');
    loop(rv.rin, '#a89676'); loop(th => rv.rin(th) - 0.06, '#7cb342');
    const [cx, cz] = P(0, 0), R = HUB * PX;
    ctx.fillStyle = '#e4ddcb'; ctx.beginPath(); ctx.arc(cx, cz, R * 0.92, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8d8574'; ctx.lineWidth = 0.03 * PX; ctx.stroke();
    ctx.restore();
  }

  // Vẽ 1 ô; ctx đã dời tới tâm ô. s = trạng thái sở hữu (null = ô trống). flat: ô vòng trong vẽ thẳng (tấm phủ tự xoay)
  drawTile(ctx, i, s, players, flat = false) {
    const { tiles, groups } = this.board;
    const t = tiles[i];
    const INK = '#1b1b1b', RED = '#d62828';
    const upper = s => s.toLocaleUpperCase('vi-VN');
    const g = tileGeom(i);
    const w = g.w * PX / g.s;   // vẽ theo cỡ chuẩn; ô vòng trong do ctx thu nhỏ theo g.s
    const h = g.h * PX / g.s;
    ctx.save();
    ctx.rotate(g.corner || flat ? 0 : g.angle);
    if (g.road) { ctx.fillStyle = '#f4efe1'; ctx.fillRect(-w / 2, -h / 2, w, h); }   // nền giấy (đè lên mặt nhựa đường)
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = INK;

    let bodyTop = -h / 2;
    if (t.type === 'property') {
      ctx.fillStyle = groups[t.group].color;
      ctx.fillRect(-w / 2, -h / 2, w, h * 0.2);
      ctx.fillStyle = INK; ctx.fillRect(-w / 2, -h / 2 + h * 0.2 - 2, w, 4);
      bodyTop += h * 0.2;
    } else if (s && s.owner && players.get(s.owner)) bodyTop += h * 0.2;   // chừa chỗ dải tên chủ
    const bodyH = h / 2 - bodyTop;
    // màn nhỏ: ô vòng trong chỉ hiện giá to + dải màu nhóm (bấm vào ô để xem tên)
    const mini = g.road && this.compact;
    const name = (txt, y, size = 0.15) => {
      if (mini) return;
      ctx.font = `800 ${size * PX}px ${FONT}`; ctx.fillStyle = INK;
      wrapText(ctx, upper(txt), w - 16).forEach((l, k) => ctx.fillText(l, 0, y + k * (size + 0.02) * PX));
    };
    const price = (txt) => {
      if (s && s.owner && !s.mortgaged) {   // đã có chủ: hiện tiền thuê thay giá mua
        const c = s.dark ? '#5d4037' : '#c62828', v = s.dark ? '🔌 0tr' : t.type === 'utility' ? `×${s.rent}🎲` : `${s.rent}tr`;
        ctx.fillStyle = c; ctx.font = `900 ${(mini ? 0.28 : 0.23) * PX}px ${FONT}, ${EMOJI_FONT}`;
        const m = ctx.measureText(v).width, max = w - 12;
        ctx.save(); ctx.translate(0, mini ? (t.type === 'property' ? bodyTop + bodyH / 2 : h / 2 - 0.2 * PX) : h / 2 - 0.17 * PX); if (m > max) ctx.scale(max / m, max / m);
        ctx.fillText(v, 0, 0); ctx.restore(); ctx.fillStyle = INK;
        return;
      }
      if (mini) { ctx.font = `900 ${0.26 * PX}px ${FONT}`; ctx.fillStyle = INK; ctx.fillText(txt.replace('Nộp ', ''), 0, t.type === 'property' ? bodyTop + bodyH / 2 : h / 2 - 0.2 * PX); return; }
      ctx.font = `700 ${0.15 * PX}px ${FONT}`; ctx.fillStyle = INK; ctx.fillText(txt, 0, h / 2 - 0.16 * PX);
    };
    const emoji = (e, y, size = 0.36) => { ctx.font = `${size * PX}px ${EMOJI_FONT}`; ctx.fillText(e, 0, y); };

    if (g.corner) cornerArt(ctx, t, w, h, i);
    else if (t.type === 'property') { name(t.name, bodyTop + bodyH * 0.22); price(`${t.price}tr`); }
    else if (t.type === 'chance') {
      name('Cơ hội', bodyTop + 0.16 * PX);
      ctx.font = `900 ${0.7 * PX}px ${FONT}`; ctx.fillStyle = RED; ctx.fillText('?', 0, 0.2 * PX);
    } else if (t.type === 'chest') {
      ctx.fillStyle = '#f7d417'; ctx.fillRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12);
      name('Khí vận', bodyTop + 0.2 * PX);
      emoji('🎁', 0.22 * PX, 0.5);
    } else if (t.type === 'tax') {
      ctx.font = `900 ${0.26 * PX}px ${FONT}`; ctx.fillText('THUẾ', 0, bodyTop + 0.25 * PX);
      name(t.name.replace(/^Thuế /, ''), bodyTop + 0.52 * PX, 0.13);
      if (!g.road) emoji('💰', 0.3 * PX, 0.32);
      price(`Nộp ${t.amount}tr`);
    } else if (t.type === 'airport') {
      name(t.name, bodyTop + 0.17 * PX, 0.13);
      emoji('🚌', 0.22 * PX, 0.42);
      price(`${t.price}tr`);
    } else if (t.type === 'utility') {
      name(t.name, bodyTop + 0.17 * PX, 0.13);
      emoji({ power: '💡', water: '🚰', gas: '🔥' }[t.kind] || '🏭', (!g.road ? 0.22 : mini ? (s && s.owner ? -0.08 : -0.2) : s && s.owner ? 0.17 : 0.1) * PX, g.road ? 0.34 : 0.42);
      price(`${t.price}tr`);
    } else if (t.type === 'travel') {
      const sky = ctx.createLinearGradient(0, -h / 2, 0, h / 2); sky.addColorStop(0, '#4fc3f7'); sky.addColorStop(1, '#e1f5fe');
      ctx.fillStyle = sky; ctx.fillRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12);
      name('Du lịch', bodyTop + 0.2 * PX, 0.17);
      emoji('✈️', mini ? 0 : 0.08 * PX, mini ? 0.62 : 0.5);
      if (!mini) { ctx.font = `700 ${0.115 * PX}px ${FONT}`; ctx.fillStyle = INK; ctx.fillText('Bay tới ô bất kỳ', 0, h / 2 - 0.16 * PX); }
    }

    // Chủ sở hữu
    if (s && s.owner && players.get(s.owner)) {
      const o = players.get(s.owner);
      ctx.strokeStyle = o.color; ctx.lineWidth = 14;
      ctx.strokeRect(-w / 2 + 7, -h / 2 + 7, w - 14, h - 14);
      // tên chủ trên dải màu đầu ô (ô không có dải thì vẽ dải màu chủ)
      const bh = h * 0.2, by = -h / 2 + bh / 2;
      if (t.type !== 'property') {
        ctx.fillStyle = o.color; ctx.fillRect(-w / 2, -h / 2, w, bh);
        ctx.fillStyle = INK; ctx.fillRect(-w / 2, -h / 2 + bh - 2, w, 4);
      }
      const z = this.board.zodiac[o.zodiac];
      const lock = s.pledged ? '🔒' : '';
      let label = lock + (z ? z.emoji + ' ' : '') + o.name;
      let fs = 0.15 * PX;
      ctx.font = `900 ${fs}px ${FONT}, ${EMOJI_FONT}`;
      const given = n => n.trim().split(/\s+/).pop();
      if (ctx.measureText(label).width > w - 14 && [...players.values()].filter(q => given(q.name) === given(o.name)).length === 1)
        label = lock + (z ? z.emoji + ' ' : '') + given(o.name);   // tên dài: lấy tên gọi (nếu không trùng ai)
      while (ctx.measureText(label).width > w - 14 && fs > 0.11 * PX) { fs -= 2; ctx.font = `900 ${fs}px ${FONT}, ${EMOJI_FONT}`; }
      while (ctx.measureText(label).width > w - 14 && label.length > 3) label = label.slice(0, -2) + '…';
      ctx.lineJoin = 'round'; ctx.lineWidth = 0.035 * PX; ctx.strokeStyle = 'rgba(0,0,0,.75)';
      ctx.strokeText(label, 0, by + 1); ctx.fillStyle = '#fff'; ctx.fillText(label, 0, by + 1);
    }
    if (s && s.mortgaged) {
      ctx.fillStyle = 'rgba(60,60,60,.5)'; ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.save(); ctx.rotate(-0.6);
      ctx.font = `900 ${0.16 * PX}px ${FONT}`; ctx.fillStyle = '#ffdddd'; ctx.fillText('THẾ CHẤP', 0, 0);
      ctx.restore();
    }
    ctx.strokeStyle = INK; ctx.lineWidth = 4;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }

  // Tấm phủ cho ô có chủ / thế chấp: canvas nhỏ thay vì vẽ lại cả mặt bàn 2048px (tránh khựng)
  updateTileOverlays(game) {
    if (!this.tileOv) this.tileOv = new Map();
    const players = new Map(game.players.map(p => [p.id, p]));
    const names = game.players.map(p => p.name).join('|'), rents = game.rents || {};
    for (const [k, st] of Object.entries(game.props)) {
      const i = +k, o = st.owner && players.get(st.owner);
      const pledged = (game.pledged || []).includes(i);
      const sig = o || st.mortgaged ? [o && o.id, o && o.color, o && o.zodiac, o && o.name, st.mortgaged, o && names, pledged, st.dark ? 'dark' : rents[i]].join(',') : '';
      const cur = this.tileOv.get(i);
      if ((cur ? cur.sig : '') === sig) continue;
      if (cur) { this.scene.remove(cur.mesh); cur.mesh.material.map.dispose(); cur.mesh.material.dispose(); cur.mesh.geometry.dispose(); this.tileOv.delete(i); }
      if (!sig) continue;
      const g = tileGeom(i);
      if (g.road) {   // ô vòng trong (có thể nằm chéo): canvas theo khung của ô, tấm phủ tự xoay theo hướng ô
        const cw = Math.round(g.w * PX), ch = Math.round(g.h * PX);
        const c = document.createElement('canvas'); c.width = cw; c.height = ch;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#f4efe1'; ctx.fillRect(0, 0, cw, ch);
        ctx.translate(cw / 2, ch / 2); ctx.scale(g.s, g.s);
        this.drawTile(ctx, i, { ...st, pledged, rent: rents[i] ?? 0 }, players, true);
        const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(g.w, g.h),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
        mesh.rotation.set(-Math.PI / 2, 0, -g.angle); mesh.position.set(g.cx, 0.001, g.cz);
        mesh.receiveShadow = true;
        this.scene.add(mesh);
        this.tileOv.set(i, { sig, mesh });
        continue;
      }
      const sx = Math.round((g.x0 + HALF) * PX), sy = Math.round((g.z0 + HALF) * PX);
      const sw = Math.round((g.x1 + HALF) * PX) - sx, sh = Math.round((g.z1 + HALF) * PX) - sy;
      const c = document.createElement('canvas'); c.width = sw; c.height = sh;
      const ctx = c.getContext('2d');
      ctx.drawImage(this.paper, sx, sy, sw, sh, 0, 0, sw, sh);
      ctx.translate((g.cx + HALF) * PX - sx, (g.cz + HALF) * PX - sy); ctx.scale(g.s, g.s);
      this.drawTile(ctx, i, { ...st, pledged, rent: rents[i] ?? 0 }, players);
      ctx.setTransform(1, 0, 0, 1, -sx, -sy);   // kẻ lại viền trong/ngoài của bàn như mặt bàn gốc
      this.strokeRings(ctx);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(sw / PX, sh / PX),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
      mesh.rotation.x = -Math.PI / 2; mesh.position.set((sx + sw / 2) / PX - HALF, 0.001, (sy + sh / 2) / PX - HALF);
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.tileOv.set(i, { sig, mesh });
    }
  }

  // ---------- Quân cờ ----------
  makeToken(p, isMe) {
    const group = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.27, 0.1, 32), mat(p.color, { roughness: 0.4 }));
    base.position.y = 0.05; base.castShadow = true;
    group.add(base);
    if (isMe) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.03, 8, 40), mat('#ffd54a', { emissive: '#7a5a00' }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03;
      group.add(ring);
    }
    // tượng con giáp 3D kiểu đồ chơi; pivot xoay theo hướng đi / nhìn camera
    const pivot = new THREE.Group(); pivot.position.y = 0.1;
    const fig = makeFigure(p.zodiac);
    pivot.add(fig); group.add(pivot);
    group.userData.pivot = pivot; group.userData.fig = fig;
    pivot.scale.setScalar(FIG_S);
    group.userData.top = 0.1 + fig.userData.top * FIG_S;
    group.userData.phase = Math.random() * 6;
    this.scene.add(group);
    return group;
  }

  // Tượng quay mặt theo hướng di chuyển, đứng yên thì quay về phía camera + thở nhẹ
  faceTokens(dt, time) {
    for (const tk of this.tokens.values()) {
      const pv = tk.group.userData.pivot; if (!pv) continue;
      const pos = tk.group.position;
      if (!tk.lastPos) tk.lastPos = pos.clone();
      const dx = pos.x - tk.lastPos.x, dz = pos.z - tk.lastPos.z;
      tk.lastPos.copy(pos);
      let target;
      if (dx * dx + dz * dz > 1e-6) { target = Math.atan2(dx, dz); tk.moveT = 0.4; }
      else if ((tk.moveT = (tk.moveT || 0) - dt) > 0) target = pv.rotation.y;
      else target = Math.atan2(this.camera.position.x - pos.x, this.camera.position.z - pos.z);
      let d = target - pv.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      pv.rotation.y += d * Math.min(1, dt * 8);
      const ph = time * 2.2 + tk.group.userData.phase;
      const moving = tk.moveT > 0;
      pv.scale.set(FIG_S, FIG_S * (1 + (moving ? 0 : Math.sin(ph) * 0.025)), FIG_S);
      pv.rotation.x = moving ? 0.12 : 0;
    }
  }

  // Vị trí của quân thứ k trong m quân trên cùng một ô
  slot(tile, k, m, jailed = false) {
    if (tile === Q && this.jailFx) return this.jailFx.slot(k, m, jailed);
    const g = tileGeom(tile);
    if (g.corner) {
      const off = [[-0.35, 0.3], [0.35, 0.3], [-0.35, -0.3], [0.35, -0.3], [0, 0]][k % 5];
      return new THREE.Vector3(g.cx + off[0] * g.s, 0, g.cz + off[1] * g.s);
    }
    if (g.road) {   // ô vòng trong nhỏ: xếp quân sát nhau quanh tâm ô
      const off = m === 1 ? [0, -0.16] : [[-0.22, -0.2], [0.22, -0.2], [-0.22, 0.12], [0.22, 0.12], [0, -0.04]][k % 5];
      return new THREE.Vector3(g.cx + g.t[0] * off[0] + g.n[0] * off[1], 0, g.cz + g.t[1] * off[0] + g.n[1] * off[1]);
    }
    let along = 0, depth = -0.3;
    if (m === 2) along = (k - 0.5) * 0.48;
    else if (m > 4) { along = k < 3 ? (k - 1) * 0.42 : (k - 3.5) * 0.46; depth = k < 3 ? -0.48 : -0.05; }   // 5 quân: hàng 3 + hàng 2
    else if (m > 2) { along = (k % 2 - 0.5) * 0.46; depth = k < 2 ? -0.48 : -0.05; }
    along *= g.s; depth *= g.s;
    return new THREE.Vector3(g.cx + g.t[0] * along + g.n[0] * depth, 0, g.cz + g.t[1] * along + g.n[1] * depth);
  }

  updateTokens(game, meId) {
    const alive = game.players.filter(p => !p.bankrupt);
    // bỏ quân của người phá sản
    for (const [id, tk] of this.tokens) {
      if (!alive.some(p => p.id === id)) { this.scene.remove(tk.group); if (tk.dizzy) this.scene.remove(tk.dizzy); this.tokens.delete(id); }
    }
    const byTile = {};
    const key = p => p.inJail ? 'J' : p.pos;
    alive.forEach(p => { (byTile[key(p)] = byTile[key(p)] || []).push(p.id); });
    alive.forEach(p => {
      let tk = this.tokens.get(p.id);
      const same = byTile[key(p)];
      const final = this.slot(p.pos, same.indexOf(p.id), same.length, p.inJail);
      if (!tk) {
        tk = { group: this.makeToken(p, p.id === meId), queue: [], anim: null, tile: p.pos };
        tk.group.position.copy(final);
        this.tokens.set(p.id, tk);
        return;
      }
      if (tk.arrested) return; // đang bị xe công an áp giải
      if (tk.tile === p.pos) {
        if (!tk.queue.length && !tk.anim && tk.group.position.distanceTo(final) > 0.01) tk.queue.push({ to: final, h: 0, dur: 0.25 });
        return;
      }
      tk.prevTile = tk.tile;
      // đường đi: lấy từ server (đi theo xúc xắc, có thể qua vòng trong); không có thì đếm trên vòng ngoài
      const tr = p.trail && p.trail.seq !== tk.trailSeq && p.trail.path[p.trail.path.length - 1] === p.pos ? p.trail : null;
      if (tr) tk.trailSeq = tr.seq;
      const path = tr ? tr.path : (() => { const n = outerSteps(tk.tile, p.pos); return n != null && n <= 12 ? Array.from({ length: n }, (_, k) => (tk.tile + k + 1) % 40) : null; })();
      const slide = this.slideIds.has(p.id) || (tr && tr.slide);
      this.slideIds.delete(p.id);
      if (path && slide) {
        // động đất: trượt sát mặt bàn qua từng ô, tới hoặc lùi
        for (let s = 0; s < path.length - 1; s++) tk.queue.push({ to: this.slot(path[s], 0, 1), h: 0.02, dur: 0.32, slide: true });
        tk.queue.push({ to: final, h: 0.02, dur: 0.36, slide: true });
      } else if (path && path.length <= 14) {
        for (let s = 0; s < path.length - 1; s++) tk.queue.push({ to: this.slot(path[s], 0, 1), h: 0.45, dur: 0.17 });
        tk.queue.push({ to: final, h: 0.45, dur: 0.2 });
      } else {
        tk.queue.push({ to: final, h: 2.2, dur: 0.8 }); // nhảy thẳng (vào tù, bay, thẻ...)
      }
      tk.lastPath = path;
      tk.tile = p.pos;
    });
  }

  // ---------- Công trình ----------
  updateBuildings(game) {
    const { tiles, groups } = this.board;
    tiles.forEach((t, i) => {
      if (!['property', 'airport', 'utility'].includes(t.type)) return;
      const level = game.props[i].houses, reno = level ? game.props[i].reno || 0 : 0;
      const cur = this.buildings.get(i);
      if (cur && cur.level === level && cur.reno === reno) return;
      // vừa trúng thẻ tân trang: chờ thẻ đóng (client gọi showReno) mới thay nhà, để cả phòng kịp thấy
      if (cur && cur.level === level && reno > cur.reno && !(this.renoNow && this.renoNow.has(i))) {
        this.renoWait = this.renoWait || new Map();
        if (!this.renoWait.has(i)) this.renoWait.set(i, setTimeout(() => this.showReno([i], false), 9000));   // phòng khi client không gọi
        return;
      }
      if (cur) this.scene.remove(cur.holder || cur.obj);
      this.buildings.delete(i);
      if (!level) return;
      const g = tileGeom(i);
      const bus = t.type === 'airport';
      const util = t.type === 'utility' ? t.kind : null;
      const raw = makeBuilding(level, bus || util ? '#1e88e5' : groups[t.group].color, t.group, bus, util), rn = reno ? addReno(raw, reno) : null;
      const obj = bakeBuilding(raw);
      let glint = null;
      if (rn) {   // lấp lánh trên nóc nhà đã tân trang
        glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture('✨'), transparent: true, depthWrite: false }));
        glint.position.set(rn.cx + 0.2, rn.top, rn.cz + 0.1); obj.add(glint);
        if (cur && reno > cur.reno) this.renoPop(i, rn.top);
      }
      obj.scale.setScalar(cur ? 0.2 : 1);
      obj.userData.grow = 0;
      // ô vòng trong nhỏ hơn: bọc công trình trong nhóm thu nhỏ (giữ nguyên các hiệu ứng co giãn của obj)
      const holder = g.road ? new THREE.Group() : obj;
      if (holder !== obj) { holder.add(obj); holder.scale.setScalar(g.s); }
      const push = g.road ? 0.24 : 0.58 * g.s;
      if (g.road) holder.scale.setScalar(0.62);
      holder.position.set(g.cx + g.n[0] * push, 0, g.cz + g.n[1] * push);
      holder.rotation.y = -g.angle;
      this.scene.add(holder);
      this.buildings.set(i, { level, reno, glint, obj, holder: holder !== obj ? holder : null });
    });
  }

  // Thay nhà tân trang: camera ghé tối đa 3 cụm nhà, tới cụm nào cụm đó mới bung sao
  showReno(tiles, tour = true) {
    const game = this.lastGame, wait = this.renoWait; if (!game || !wait) return;
    const left = tiles.filter(i => wait.has(i)).sort((a, b) => game.props[b].houses - game.props[a].houses);
    if (!left.length) return;
    const stops = [];
    for (const i of left) {
      const g = tileGeom(i), near = stops.map(s => [Math.hypot(s.g.cx - g.cx, s.g.cz - g.cz), s]).sort((a, b) => a[0] - b[0])[0];
      if (near && (near[0] < 3 || stops.length === 3)) near[1].tiles.push(i); else stops.push({ g, tiles: [i] });
    }
    const move = tour && this.follow && !this.userMovedCamera && this.home;
    stops.forEach((s, k) => setTimeout(() => {
      if (move && !this.userMovedCamera && !this.overview) {
        const target = new THREE.Vector3(s.g.cx, 0, s.g.cz);
        this.camGoal = { target, pos: this.home.pos.clone().sub(this.home.target).multiplyScalar(0.42).add(target), rate: 5 };
      }
      setTimeout(() => {
        s.tiles.forEach(i => { clearTimeout(wait.get(i)); wait.delete(i); });
        this.renoNow = new Set(s.tiles); this.updateBuildings(this.lastGame); this.renoNow = null;
      }, move ? 450 : 0);
    }, k * 1500));
    if (move) setTimeout(() => { if (!this.overview) this.camGoal = null; }, stops.length * 1500 + 300);
  }

  // Đang chọn ô (bay, xây miễn phí, cúp điện): thu cả bàn cờ vào phần màn hình không bị bảng chọn che. insets: px
  setOverview(insets) {
    if (!insets) {
      if (!this.overview) return;
      this.overview = null; this.camGoal = this.camBack || null; this.camBack = null;
      if (this.camGoal) { const g = this.camGoal; setTimeout(() => { if (this.camGoal === g) { this.camGoal = null; this.userMovedCamera = true; } }, 1500); }
      return;
    }
    const w = this.renderer.domElement.clientWidth, h = this.renderer.domElement.clientHeight, key = [w, h, insets.top, insets.bottom].join();
    if (!this.home || (this.overview === key)) return;
    if (!this.overview) this.camBack = this.userMovedCamera || !this.follow ? { pos: this.camera.position.clone(), target: this.controls.target.clone(), rate: 5 } : null;
    this.overview = key;
    const dir = this.home.pos.clone().sub(this.home.target), target = new THREE.Vector3(), cam = this.camera.clone(), v = new THREE.Vector3();
    const Y0 = 1 - 2 * insets.top / h, Y1 = -1 + 2 * insets.bottom / h; let s = 1;
    for (let n = 0; n < 24; n++) {
      cam.position.copy(target).addScaledVector(dir, s); cam.lookAt(target); cam.updateMatrixWorld();
      let x = 0, lo = 9, hi = -9;
      for (const a of [-1, 1]) for (const b of [-1, 1]) { v.set(a * HALF, 0, b * HALF).project(cam); x = Math.max(x, Math.abs(v.x)); lo = Math.min(lo, v.y); hi = Math.max(hi, v.y); }
      const k = Math.max(x / 0.97, (hi - lo) / (Y0 - Y1));
      target.z += ((Y0 + Y1) - (hi + lo)) / 2 * (2 * HALF / (hi - lo));   // khung cần lên cao thì tâm nhìn lùi về phía người xem
      s = Math.min(2.2, Math.max(0.6, s * (1 + (k - 1) * 0.7)));
    }
    this.camGoal = { target, pos: target.clone().addScaledVector(dir, s), rate: 5 };
  }

  // Ô đang được chọn: tô vàng, kèm nhãn tên ô
  setPickSel(i, text) {
    const key = i == null ? null : i + text; if (key === this.pickSelKey) return; this.pickSelKey = key;
    if (this.selLabel) { this.scene.remove(this.selLabel); this.selLabel.material.map.dispose(); this.selLabel.material.dispose(); this.selLabel = null; }
    (this.pickMarks || []).forEach((m, k) => { m.material.color.set(k === i ? '#ffc400' : '#4fc3f7'); m.material.opacity = k === i ? 0.75 : 0.35; });
    if (i == null) return;
    const g = tileGeom(i), sp = pillSprite(text, this.compact ? 1.7 : 1.15);
    sp.position.set(Math.max(-HALF + 1.6, Math.min(HALF - 1.6, g.cx)), 1.5, g.cz); sp.renderOrder = 12; this.scene.add(sp); this.selLabel = sp;
  }

  // Vừa tân trang xong: sao lấp lánh bung lên quanh nhà
  renoPop(i, top) {
    const g = tileGeom(i), k0 = g.road ? 0.24 : 0.58;
    for (let k = 0; k < 9; k++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture(k % 3 ? '✨' : '⭐'), transparent: true, depthWrite: false })), a = k * 0.7;
      sp.position.set(g.cx + g.n[0] * k0 + Math.cos(a) * 0.3, 0.2, g.cz + g.n[1] * k0 + Math.sin(a) * 0.3); sp.scale.setScalar(0.01); this.scene.add(sp);
      (this.pops = this.pops || []).push({ sp, t: -k * 0.09, a, top });
    }
  }
  updatePops(dt) {
    if (!this.pops || !this.pops.length) return;
    this.pops = this.pops.filter(o => {
      o.t += dt; if (o.t < 0) return true;
      const k = o.t / 1.8; if (k >= 1) { this.scene.remove(o.sp); o.sp.material.dispose(); return false; }
      o.sp.position.y = 0.2 + (o.top + 0.7) * k; o.sp.position.x += Math.cos(o.a) * 0.25 * dt; o.sp.position.z += Math.sin(o.a) * 0.25 * dt;
      o.sp.scale.setScalar(0.34 * Math.sin(Math.PI * Math.min(1, k * 1.1 + 0.05)) + 0.01); return true;
    });
  }

  // ---------- Xúc xắc ----------
  updateDice(game) {
    const n = game.diceCount || 2;
    this.dice.forEach((d, k) => {
      d.visible = k < n;
      d.userData.home.x = this.diceX + (n === 1 ? 0 : (k === 0 ? -0.45 : 0.45));
    });
    const wasSpinning = this.spinning;
    this.spinning = game.spinMsLeft != null;   // đang chờ người tung bấm Dừng
    const first = this.lastSeq === null;
    if (game.seq === this.lastSeq) return;
    this.lastSeq = game.seq;
    this.dice.slice(0, n).forEach((d, k) => {
      const qEnd = dieQuaternion(game.dice[k], (Math.random() - 0.5) * 0.8);
      if (first) { d.position.copy(d.userData.home); d.quaternion.copy(qEnd); return; }
      this.diceAnim[k] = {
        t: 0, dur: 1.1, qEnd, qMid: null,
        from: wasSpinning ? d.position.clone() : new THREE.Vector3(d.userData.home.x - 2 + k, 0.3, d.userData.home.z + 1.5),
        axis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
      };
    });
  }

  update(game, meId) {
    this.lastGame = game;
    this.shadowHot = Math.max(this.shadowHot, 1.5);   // có state mới: vẽ bóng liên tục một lúc
    this.updateTileOverlays(game);
    this.updateDark(game);
    this.updateQuake(game);
    this.updateBigDie(game);
    this.updateTokens(game, meId);
    this.updateCollectors(game);
    this.updateShow(game);
    this.updateBuildings(game);
    this.updateDice(game);
    this.moneyEffects(game);
    this.updatePot(game);
    this.bankFx.onGame(game);
    this.jailFx.onGame(game);
    const cur = game.players[game.cur];
    if (game.winner || !cur) this.highlight.visible = false;
    else {
      const g = tileGeom(cur.pos);
      this.highlight.visible = true;
      this.highlight.position.set(g.cx, 0.01, g.cz);
      if (g.road) { this.highlight.rotation.set(-Math.PI / 2, 0, -g.angle); this.highlight.scale.set(g.w, g.h, 1); }
      else { this.highlight.rotation.set(-Math.PI / 2, 0, 0); this.highlight.scale.set(g.x1 - g.x0, g.z1 - g.z0, 1); }
    }
  }

  // ---------- Động đất ----------
  updateQuake(game) {
    const q = game.quake, seq = q ? q.seq : 0;
    if (this.quakeSeq === null) { this.quakeSeq = seq; return; }
    if (seq === this.quakeSeq) return;
    this.quakeSeq = seq;
    this.quakeT = 0;
    q.moves.forEach(m => this.slideIds.add(m.id));
  }

  // ---------- Xúc xắc khổng lồ: lăn dọc một cạnh bàn, đè bẹp quân đứng trên đó ----------
  updateBigDie(game) {
    const d = game.bigDie, seq = d ? d.seq : 0;
    // hết bẹp (đã qua lượt bị mất): phồng lại, nhưng giữ ít nhất vài giây sau khi bị đè cho cả bàn kịp thấy
    const now = performance.now();
    for (const p of game.players) {
      const q = this.squash.get(p.id);
      if (q && !p.flat && !this.giant && now > q.keep) this.squash.delete(p.id);
    }
    clearTimeout(this.squashTimer);
    if (this.squash.size) this.squashTimer = setTimeout(() => this.lastGame && this.updateBigDie(this.lastGame), 1000);
    this.lastGame = game;
    if (this.bigDieSeq === null) {
      this.bigDieSeq = seq;
      game.players.forEach(p => { if (p.flat) this.squash.set(p.id, { u: 0, keep: 0 }); });
      return;
    }
    if (seq === this.bigDieSeq) return;
    this.bigDieSeq = seq;
    const side = d.side;
    const a = tileGeom(side * Q), b = tileGeom((side * Q + Q) % (4 * Q));
    const from = new THREE.Vector3(a.cx, 0, a.cz), to = new THREE.Vector3(b.cx, 0, b.cz);
    const dir = to.clone().sub(from);
    const len = dir.length(); dir.normalize();
    from.addScaledVector(dir, -2.5); to.addScaledVector(dir, 2.5);
    if (!this.giantMats) this.giantMats = DIE_FACES.map(v => new THREE.MeshStandardMaterial({ map: diceFaceTexture(v), roughness: 0.4 }));
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 1.3), this.giantMats);
    m.castShadow = true;
    m.position.copy(from).setY(4);
    this.scene.add(m);
    const total = len + 5;
    const axis = new THREE.Vector3(dir.z, 0, -dir.x);   // trục lăn vuông góc hướng đi
    this.giant = { m, from, to, axis, t: -0.3, dur: 2.6, total };
    for (const id of d.crushed) {
      const tk = this.tokens.get(id);
      const pos = tk ? tk.group.position.clone().setY(0) : from;
      const u = Math.min(1, Math.max(0, pos.clone().sub(from).dot(dir) / total));
      this.squash.set(id, { u: u + 0.02, keep: now + 6000 });
    }
  }

  updateGiant(dt) {
    const g = this.giant;
    if (!g) return;
    g.t += dt;
    if (g.t < 0) { g.m.position.y = 4 + g.t * 8; return; }
    const k = Math.min(1, g.t / g.dur);
    g.k = k;
    g.m.position.lerpVectors(g.from, g.to, k);
    g.m.position.y = 0.65 + Math.abs(Math.sin(k * Math.PI * 5)) * 0.5 * (1 - k * 0.6);
    g.m.rotateOnWorldAxis(g.axis, -dt * (g.total / g.dur) / 0.65);
    if (k >= 1) {
      g.m.position.y -= dt * 3;
      if (g.t > g.dur + 0.8) { this.scene.remove(g.m); this.giant = null; }
    }
  }

  // Quân bị đè: dẹp lép, có biểu tượng chóng mặt
  updateSquash(dt) {
    for (const [id, tk] of this.tokens) {
      const q = this.squash.get(id);
      const hit = q != null && (!this.giant || (this.giant.k ?? 0) >= q.u);
      const want = hit ? 0.22 : tk.bonkUntil && performance.now() < tk.bonkUntil ? 0.45 : 1;
      const s = tk.group.scale.y;
      tk.group.scale.y = s + (want - s) * Math.min(1, dt * (hit ? 18 : 4));
      tk.group.scale.x = tk.group.scale.z = 1 + (1 - tk.group.scale.y) * 0.5;
      if (hit && !tk.dizzy) {
        tk.dizzy = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture('😵'), transparent: true, depthTest: false }));
        tk.dizzy.scale.set(0.45, 0.45, 0.45); tk.dizzy.renderOrder = 12;
        this.scene.add(tk.dizzy);
      } else if (!hit && tk.dizzy) { this.scene.remove(tk.dizzy); tk.dizzy = null; }
      if (tk.dizzy) tk.dizzy.position.copy(tk.group.position).add(new THREE.Vector3(0, (tk.group.userData.top || 0.6) + 0.12, 0));
    }
  }

  // ---------- Người đòi nợ thuê: nhân vật 3D đi theo con nợ ----------
  // Con nợ đi thì chạy theo; con nợ đứng yên thì đi vòng quanh, xoay, nhảy, giơ nắm đấm, vẫy giấy nợ; ở tù thì đi tới đi lui ngoài cổng
  updateCollectors(game) {
    const want = new Map();
    for (const c of game.credits) if (c.collector) want.set(c.borrower, c.collector.who);
    for (const [id, k] of this.collectors) {
      if (want.get(id) !== k.who) { if (k.perf) endPerf(this, k); this.scene.remove(k.group); this.collectors.delete(id); }
    }
    for (const [id, who] of want) {
      const p = game.players.find(x => x.id === id);
      if (!p || p.bankrupt) continue;
      let k = this.collectors.get(id);
      if (!k) {
        const group = makeCollector(this.board.collectors[who].key);
        const tk = this.tokens.get(id);
        if (tk) group.position.copy(tk.group.position).add(new THREE.Vector3(0.6, 0, 0.6));
        group.scale.setScalar(0.01);
        this.scene.add(group);
        k = { group, who, mode: 0, modeT: 0, phase: Math.random() * 6, born: 0 };
        this.collectors.set(id, k);
      }
      k.inJail = p.inJail;
    }
  }

  // Màn diễn mới của người đòi nợ (người cho vay vừa trả tiền)
  updateShow(game) {
    const s = game.show, seq = s ? s.seq : 0;
    if (this.showSeq === null) { this.showSeq = seq; return; }
    if (seq === this.showSeq) return;
    this.showSeq = seq;
    const k = this.collectors.get(s.debtor);
    if (k) startPerf(this, k, this.board.collectors[s.who].key, s.level);
  }

  updateCollectorsFrame(dt, time) {
    for (const [id, k] of this.collectors) {
      const tk = this.tokens.get(id);
      if (!tk) continue;
      const g = k.group, u = g.userData;
      // mới thuê: nhân vật bật lên từ mặt bàn
      k.born = Math.min(1, k.born + dt * 2.5);
      g.scale.setScalar(u.size * (k.born < 1 ? 1 - Math.pow(1 - k.born, 3) * Math.cos(k.born * 9) : 1));
      const pawn = tk.group.position.clone().setY(0);
      if (k.perf) { runPerf(this, k, tk, pawn, dt, time); continue; }
      const busy = tk.anim || tk.queue.length || tk.arrested;
      const jail = k.inJail && !tk.arrested;
      let base;
      if (jail) {
        const t = tileGeom(Q);
        base = new THREE.Vector3(t.cx + 0.95, 0, t.cz - 0.95);   // ngoài cổng tù, phía trong bàn
      } else {
        const toC = new THREE.Vector3(-pawn.x, 0, -pawn.z).normalize();
        base = pawn.clone().addScaledVector(toC, 0.6);
      }
      let target = base, act = 'walk';
      if (!busy) {
        // đứng yên lâu thì đổi trò mỗi ~3 giây
        k.modeT += dt;
        if (k.modeT > 3.2) { k.modeT = 0; k.mode = (k.mode + 1 + Math.floor(Math.random() * 3)) % 5; }
        const t = time + k.phase;
        const modes = jail ? ['pace', 'stomp', 'pace', 'fist', 'spin'] : ['circle', 'spin', 'jump', 'fist', 'pace'];
        act = modes[k.mode];
        if (act === 'circle') {
          const r = 0.55, a = t * 1.6;
          target = pawn.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
        } else if (act === 'pace') {
          const side = jail ? new THREE.Vector3(1, 0, 1).normalize() : new THREE.Vector3(base.z - pawn.z, 0, pawn.x - base.x).normalize();
          target = base.clone().addScaledVector(side, Math.sin(t * 1.8) * 0.45);
        }
      } else k.modeT = 3.2;   // vừa dừng là múa ngay
      const before = g.position.clone().setY(0);
      const cur = before.clone().lerp(target, 1 - Math.exp(-dt * (act === 'circle' ? 9 : 4)));
      const vel = cur.clone().sub(before);
      const speed = vel.length() / Math.max(dt, 1e-3);
      g.position.set(cur.x, 0, cur.z);
      // hướng mặt: theo hướng đi, đứng yên thì nhìn con nợ
      let yaw = g.rotation.y;
      if (act === 'spin') yaw += dt * 9;
      else if (speed > 0.15) yaw = Math.atan2(vel.x, vel.z);
      else { const d = pawn.clone().sub(cur); if (d.lengthSq() > 1e-4) yaw = Math.atan2(d.x, d.z); }
      if (act !== 'spin') { let dy = yaw - g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); g.rotation.y += dy * Math.min(1, dt * 10); }
      else g.rotation.y = yaw;
      // tay chân
      const t = time + k.phase, walk = Math.min(1, speed * 1.5);
      const swing = Math.sin(t * 14) * 0.8 * walk;
      u.legL.rotation.x = swing; u.legR.rotation.x = -swing;
      let aL = -swing * 0.8, aR = swing * 0.8, zL = 0.15, zR = -0.15, hop = Math.abs(Math.sin(t * 14)) * 0.05 * walk;
      if (act === 'spin') { zL = 1.4; zR = -1.4; aL = aR = 0; hop = Math.abs(Math.sin(t * 6)) * 0.08; }
      else if (act === 'jump') { hop = Math.max(0, Math.sin(t * 7)) * 0.35; aL = aR = -2.6 + Math.sin(t * 14) * 0.3; zL = 0.3; zR = -0.3; u.legL.rotation.x = u.legR.rotation.x = hop > 0.05 ? -0.5 : 0; }
      else if (act === 'fist') { aR = -2.7 + Math.sin(t * 16) * 0.45; aL = -0.4; zR = -0.2; hop = Math.abs(Math.sin(t * 8)) * 0.04; }   // giơ nắm đấm, lắc lắc
      else if (act === 'stomp') { const st = Math.max(0, Math.sin(t * 9)); u.legL.rotation.x = -st * 0.9; aL = aR = -0.9 + Math.sin(t * 9) * 0.4; zL = 0.6; zR = -0.6; hop = 0; }
      else if (act === 'circle' || act === 'pace') { aR = -2.2 + Math.sin(t * 10) * 0.5; }   // vừa đi vừa vẫy giấy nợ
      u.armL.rotation.x = aL; u.armR.rotation.x = aR; u.armL.rotation.z = zL; u.armR.rotation.z = zR;
      u.head.rotation.z = Math.sin(t * 5) * 0.12;
      g.position.y = hop;
      if (u.bill) u.bill.rotation.z = Math.sin(t * 12) * 0.4;
    }
  }

  // Thẻ vừa rút: bay lên từ chồng thẻ, lật mặt về phía người xem
  showCard(card) {
    if (this.cardAnim) this.scene.remove(this.cardAnim.group);
    const group = new THREE.Group();
    const geo = new THREE.PlaneGeometry(1.9, 1.19);
    const front = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: cardFaceTexture(card) }));
    const back = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: cardBackTexture(card.deck) }));
    back.rotation.y = Math.PI;
    group.add(front, back);
    const from = this.deckPos[card.deck].clone().setY(0.15);
    const lift = from.clone().setY(0.75);
    const q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, Math.PI / 4)); // úp mặt xuống
    group.position.copy(from);
    group.quaternion.copy(q0);
    this.scene.add(group);
    this.cardAnim = { group, t: 0, start: performance.now(), from, lift, q0, to: new THREE.Vector3() };
  }

  // ---------- Bị bắt: xe công an chạy tới, chở quân cờ vào tù, song sắt sập xuống ----------
  // ---------- Sông Sài Gòn: mặt nước gợn sóng, ghe chạy, cầu dây văng, cây trên cù lao ----------
  makeRiver() {
    const rv = riverSpec(), scene = this.scene, TAU = Math.PI * 2;
    // sóng: texture lặp, trôi dọc theo dòng sông
    const wc = document.createElement('canvas'); wc.width = 256; wc.height = 128;
    const w = wc.getContext('2d'), gr = w.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#2a74ad'); gr.addColorStop(0.5, '#3d93cf'); gr.addColorStop(1, '#2a74ad');
    w.fillStyle = gr; w.fillRect(0, 0, 256, 128);
    w.strokeStyle = 'rgba(255,255,255,.55)'; w.lineWidth = 3; w.lineCap = 'round';
    for (const [y0, x0, len] of [[22, 10, 60], [48, 120, 70], [70, 30, 50], [92, 160, 60], [110, 80, 40], [36, 200, 40]]) {
      w.beginPath();
      for (let x = 0; x <= len; x += 4) { const px = (x0 + x) % 256, py = y0 + Math.sin(x / 9) * 3; x ? w.lineTo(px, py) : w.moveTo(px, py); }
      w.stroke();
    }
    const tex = new THREE.CanvasTexture(wc); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    const pos = [], uv = [], idx = [], SEG = 120, RAD = 3;
    for (let j = 0; j <= SEG; j++) for (let q = 0; q <= RAD; q++) {
      const th = TAU * j / SEG, r = rv.rin(th) + (rv.rout(th) - rv.rin(th)) * q / RAD;
      pos.push(Math.cos(th) * r, 0.006, Math.sin(th) * r); uv.push(j / SEG * 7, q / RAD);
      if (j < SEG && q < RAD) { const p0 = j * (RAD + 1) + q, p1 = p0 + RAD + 1; idx.push(p0, p0 + 1, p1, p1, p0 + 1, p1 + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const water = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.2, metalness: 0.15, side: THREE.DoubleSide }));
    water.receiveShadow = true; scene.add(water);

    // 4 góc bãi cỏ: cây; mặt sông: lá sen có bông
    const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), n = 4;
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.04, 0.16, 6), new THREE.MeshStandardMaterial({ color: '#6d4c41' }), n);
    const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.15, 0), new THREE.MeshStandardMaterial({ color: '#2e7d32', flatShading: true }), n * 2);
    const pads = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.085, 0.085, 0.012, 14, 1, false, 0.35, TAU - 0.7), new THREE.MeshStandardMaterial({ color: '#43a047' }), n * 3);
    const lotus = new THREE.InstancedMesh(new THREE.ConeGeometry(0.045, 0.07, 6).rotateX(Math.PI), new THREE.MeshStandardMaterial({ color: '#ff80ab', flatShading: true }), n);
    for (let i = 0; i < n; i++) {
      const th = TAU * (i + 0.5) / n, x = Math.cos(th) * 2.27, z = Math.sin(th) * 2.27;
      trunk.setMatrixAt(i, m4.compose(new THREE.Vector3(x, 0.08, z), qt.identity(), one));
      crown.setMatrixAt(2 * i, m4.compose(new THREE.Vector3(x, 0.22, z), qt.identity(), one));
      crown.setMatrixAt(2 * i + 1, m4.compose(new THREE.Vector3(x, 0.34, z), qt.setFromAxisAngle(up, i), one.clone().multiplyScalar(0.7)));
      for (let k = 0; k < 3; k++) {
        const a = th + (k - 1) * 0.13, r = rv.rout(a) - 0.14 - (k === 1 ? 0.06 : 0);
        pads.setMatrixAt(3 * i + k, m4.compose(new THREE.Vector3(Math.cos(a) * r, 0.014, Math.sin(a) * r), qt.setFromAxisAngle(up, i + k * 2), one));
        if (k === 1) lotus.setMatrixAt(i, m4.compose(new THREE.Vector3(Math.cos(a) * r, 0.055, Math.sin(a) * r), qt.identity(), one));
      }
    }
    trunk.castShadow = crown.castShadow = true; scene.add(trunk, crown, pads, lotus);

    // ghe: chạy vòng quanh cù lao
    const hullShape = new THREE.Shape([[-0.17, -0.055], [0.09, -0.055], [0.2, 0], [0.09, 0.055], [-0.17, 0.055]].map(([x, y]) => new THREE.Vector2(x, y)));
    const hullG = new THREE.ExtrudeGeometry(hullShape, { depth: 0.07, bevelEnabled: false }); hullG.rotateX(Math.PI / 2); hullG.translate(0, 0.075, 0);
    const cabG = new THREE.BoxGeometry(0.11, 0.07, 0.085), roofG = new THREE.BoxGeometry(0.14, 0.02, 0.11);
    const cabM = new THREE.MeshStandardMaterial({ color: '#fafafa' });
    const boats = [];
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Group();
      b.add(new THREE.Mesh(hullG, new THREE.MeshStandardMaterial({ color: ['#8d4a2b', '#1565c0', '#c62828', '#2e7d32'][boats.length % 4], roughness: 0.7 })));
      const cab = new THREE.Mesh(cabG, cabM); cab.position.set(-0.04, 0.11, 0); b.add(cab);
      const roof = new THREE.Mesh(roofG, new THREE.MeshStandardMaterial({ color: ['#f9a825', '#ef6c00', '#fdd835', '#d84315'][boats.length % 4] })); roof.position.set(-0.04, 0.155, 0); b.add(roof);
      scene.add(b);
      boats.push({ b, ph: i * TAU / 3 });
    }
    this.river = { tex, boats, rv };
    this.makeGates();
  }

  // Lối vòng trong: 2 làn thảm sáng có mũi tên chạy theo hướng đi (xanh ngọc = vào, đỏ = ra), cổng vòm vàng giữa 2 tháp mái ngói,
  // bóng đèn nháy so le, đồng tiền vàng xoay trên đỉnh, rào hoa và đèn hai bên. Không dùng chữ.
  makeGates() {
    const GATE_H = 0.68;   // vòm thấp để không át nhà cửa quanh đó
    const arms = gateArms(), w = GATE_W / 2 + 0.12, L0 = HALF - C - RH - 0.12;
    // thảm: 1 texture mũi tên cho mỗi làn, trôi theo hướng đi (xem updateGates)
    const lane = (c0, c1, edge, arrow) => {
      const c = document.createElement('canvas'); c.width = 128; c.height = 128; const x = c.getContext('2d');
      const g = x.createLinearGradient(0, 0, 128, 0); g.addColorStop(0, c0); g.addColorStop(0.5, c1); g.addColorStop(1, c0); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
      x.fillStyle = edge; x.fillRect(4, 0, 7, 128); x.fillRect(117, 0, 7, 128); x.fillStyle = 'rgba(255,255,255,.35)'; for (let k = 0; k < 4; k++) { x.fillRect(16, k * 32 + 12, 4, 8); x.fillRect(108, k * 32 + 12, 4, 8); }
      const v = (y, lw, col) => { x.strokeStyle = col; x.lineWidth = lw; x.lineJoin = 'round'; x.lineCap = 'round'; for (const o of [-128, 0, 128]) { x.beginPath(); x.moveTo(34, y + 22 + o); x.lineTo(64, y - 10 + o); x.lineTo(94, y + 22 + o); x.stroke(); } };
      v(58, 30, 'rgba(0,0,0,.28)'); v(56, 20, arrow); v(56, 7, '#fffdf0');
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
    };
    const texIn = lane('#00695c', '#00a383', '#ffd54a', '#ffd21f'), texOut = lane('#9b1420', '#e0343f', '#ffd54a', '#ff9f1a'), lw = GATE_W / 2 - 0.02;
    const carpet = side => {   // side -1: làn vào (mũi tên hướng vào), +1: làn ra
      const pos = [], uv = [], idx = [], n = L0 / lw;
      arms.forEach((a, i) => {
        const x0 = side * 0.01, x1 = side * (lw + 0.01);
        for (const [x, d, u, v] of [[x0, 0, 0, 0], [x1, 0, 1, 0], [x1, L0, 1, n], [x0, L0, 0, n]]) { pos.push(a.px + a.t[0] * x + a.d[0] * d, 0.012, a.pz + a.t[1] * x + a.d[1] * d); uv.push(u, side < 0 ? v : -v); }
        idx.push(4 * i, 4 * i + 1, 4 * i + 2, 4 * i, 4 * i + 2, 4 * i + 3);
      });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: side < 0 ? texIn : texOut, emissiveMap: side < 0 ? texIn : texOut, emissive: '#ffffff', emissiveIntensity: 0.28, roughness: 0.55, side: THREE.DoubleSide })); m.receiveShadow = true; this.scene.add(m);
    };
    carpet(-1); carpet(1);

    const root = new THREE.Group(), red = mat('#c21f1f'), tile = mat('#e8622c', { flatShading: true }), hedge = mat('#3f9142', { flatShading: true }), stone = mat('#fff1cf');
    const gold = mat('#ffc928', { metalness: 0.35, roughness: 0.3, emissive: '#c98a00', emissiveIntensity: 0.45 }), lan = mat('#ff3b30', { emissive: '#ff2a1f', emissiveIntensity: 0.6 }), pink = mat('#ff86b3', { emissive: '#ff4f8b', emissiveIntensity: 0.35 });
    const bulbs = ['#fff3b0', '#ff7ad1'].map(c => mat(c, { emissive: c, emissiveIntensity: 1 })), flowers = ['#ff5a8a', '#ffd21f', '#ffffff'].map(q => mat(q));
    const add = (g, geo, m, x, y, z, cast = true) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = cast; g.add(o); return o; };
    const B = (...a) => new THREE.BoxGeometry(...a), Cy = (...a) => new THREE.CylinderGeometry(...a), coins = [], AY = 0.62, SQ = 0.78;   // chân vòm, độ dẹt của vòm
    for (const a of arms) {
      const g = new THREE.Group(); g.position.set(a.px + a.d[0] * a.len * 0.5, 0, a.pz + a.d[1] * a.len * 0.5); g.rotation.y = Math.atan2(-a.d[0], -a.d[1]); g.scale.y = GATE_H;
      for (const s of [-1, 1]) {
        const x = s * w;   // tháp: bệ đá, cột đỏ đai vàng, 2 tầng mái vuông vểnh, chóp vàng
        add(g, B(0.26, 0.1, 0.26), stone, x, 0.05, 0); add(g, Cy(0.065, 0.075, 0.6, 10), red, x, 0.38, 0); add(g, Cy(0.085, 0.085, 0.04, 10), gold, x, 0.18, 0); add(g, Cy(0.085, 0.085, 0.04, 10), gold, x, 0.56, 0);
        [[0.2, 0.13, 0.66]].forEach(([r, h, y]) => {
          add(g, new THREE.ConeGeometry(r, h, 4, 1).rotateY(Math.PI / 4), tile, x, y + h / 2, 0); add(g, B(r * 1.42, 0.022, r * 1.42), gold, x, y, 0); add(g, B(r * 0.7, 0.07, r * 0.7), red, x, y - 0.035, 0);
          for (const u of [-1, 1]) for (const v of [-1, 1]) add(g, new THREE.SphereGeometry(0.02, 6, 5), bulbs[(u * v + 1) / 2], x + u * r * 0.72, y + 0.01, v * r * 0.72, false);
        });
        add(g, new THREE.SphereGeometry(0.04, 8, 6), gold, x, 0.8, 0); add(g, new THREE.ConeGeometry(0.02, 0.12, 6), gold, x, 0.88, 0);
        // lồng đèn trước/sau tháp, rào hoa, trụ đèn ở 2 miệng lối
        for (const z of [-0.2, 0.2]) { const l = add(g, new THREE.SphereGeometry(0.06, 10, 8), lan, x, 0.5, z); l.scale.y = 0.85; add(g, Cy(0.022, 0.022, 0.14, 6), gold, x, 0.5, z); }
        for (const z of [-0.5, 0.5]) { add(g, B(0.12, 0.11, 0.5), hedge, x, 0.055, z); for (let k = 0; k < 5; k++) add(g, new THREE.OctahedronGeometry(0.04), flowers[(k + (s > 0 ? 1 : 0)) % 3], x + (k % 2 ? 0.025 : -0.025), 0.135, z - 0.2 + k * 0.1, false); }
        for (const z of [-0.74, 0.8]) { add(g, Cy(0.03, 0.045, 0.2, 8), gold, x, 0.1, z); add(g, new THREE.SphereGeometry(0.055, 10, 8), bulbs[0], x, 0.24, z, false); }
      }
      // vòm vàng kép + bóng đèn so le chạy dọc vòm
      for (const [z, m, r] of [[0.05, gold, 0.036], [-0.05, gold, 0.036], [0, red, 0.05]]) { const t = add(g, new THREE.TorusGeometry(w, r, 8, 28, Math.PI), m, 0, AY, z); t.scale.y = SQ; }
      for (let k = 1; k < 14; k++) { const th = Math.PI * k / 14; for (const z of [0.09, -0.09]) add(g, new THREE.SphereGeometry(0.027, 7, 5), bulbs[k % 2], Math.cos(th) * w, AY + Math.sin(th) * w * SQ, z, false); }
      // đài sen trên đỉnh vòm đỡ đồng tiền
      const top = AY + w * SQ; for (let k = 0; k < 7; k++) { const p = add(g, new THREE.ConeGeometry(0.05, 0.17, 5), k % 2 ? pink : gold, Math.cos(k * 0.9) * 0.085, top + 0.09, Math.sin(k * 0.9) * 0.085); p.rotation.set(Math.sin(k * 0.9) * 0.6, 0, -Math.cos(k * 0.9) * 0.6); }
      root.add(g);
      // đồng tiền vàng lỗ vuông xoay chậm
      const sh = new THREE.Shape(); sh.absarc(0, 0, 0.17, 0, Math.PI * 2); const ho = new THREE.Path(); ho.moveTo(-0.05, -0.05); ho.lineTo(-0.05, 0.05); ho.lineTo(0.05, 0.05); ho.lineTo(0.05, -0.05); ho.closePath(); sh.holes.push(ho);
      const coin = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1, curveSegments: 20 }).translate(0, 0, -0.0175), gold);
      coin.scale.setScalar(0.72); coin.position.set(g.position.x, 1, g.position.z); coin.userData.y = (top + 0.15) * GATE_H + 0.14; coin.castShadow = true; this.scene.add(coin); coins.push(coin);
    }
    this.scene.add(bakeBuilding(root));
    this.gates = { texIn, texOut, bulbs, coins };
  }
  updateGates(dt, time) {
    const g = this.gates; if (!g) return;
    g.texIn.offset.y = (g.texIn.offset.y - dt * 0.75) % 1; g.texOut.offset.y = (g.texOut.offset.y - dt * 0.75) % 1;
    const k = Math.sin(time * 5) > 0; g.bulbs[0].emissiveIntensity = k ? 1.4 : 0.35; g.bulbs[1].emissiveIntensity = k ? 0.35 : 1.4;
    g.coins.forEach((c, i) => { c.rotation.y = time * 1.4 + i; c.position.y = c.userData.y + Math.sin(time * 2 + i) * 0.03; });
  }

  updateRiver(dt, time) {
    const { tex, boats, rv } = this.river;
    tex.offset.x = (tex.offset.x + dt * 0.06) % 1;
    for (const o of boats) {
      const at = th => [Math.cos(th) * rv.rc(th), Math.sin(th) * rv.rc(th)], th = o.ph + time * 0.12, [x, z] = at(th), [x1, z1] = at(th + 0.05);
      o.b.position.set(x, Math.sin(time * 2 + o.ph) * 0.008, z);
      o.b.rotation.y = Math.atan2(-(z1 - z), x1 - x);
      o.b.rotation.z = Math.sin(time * 2.3 + o.ph) * 0.04;
    }
  }

  // ---------- Hũ chung giữa bàn ----------
  makeJar() {
    this.jarObj = new LivingJar(this);
    this.jar = this.jarObj.group;
    if (HUB) {   // có vòng trong: gấu trúc ngồi trên cù lao giữa sông, thu nhỏ cho vừa
      const h = new THREE.Group(); h.scale.setScalar(0.62); this.scene.add(h); h.add(this.jar);
    }
    this.jarPot = null; this.jarBursts = []; this.potSeq = null; this.jarLookId = null;
  }

  updatePot(game) {
    const cur = game.players[game.cur];
    this.jarLookId = cur ? cur.id : null;
    if (game.pot !== this.jarPot) {
      if (this.jarPot != null && game.pot > this.jarPot) this.jarObj.feed();
      this.jarPot = game.pot; this.jarObj.setAmount(game.pot);
    }
    const r = game.potRoll;
    const seq = r ? r.seq : 0;
    if (this.potSeq === null) { this.potSeq = seq; return; }
    if (seq !== this.potSeq) { this.potSeq = seq; this.potBurst(r); }
  }

  // Nổ hũ: hũ phồng má rồi ói tiền ra, đồng vàng bay tới người trúng
  potBurst(r) {
    this.jarWait = { r, at: performance.now() + 4300 };     // chờ bảng NỔ HŨ đóng rồi mới ói tiền
  }

  potSpew(r) {
    this.jarObj.burst();
    const geo = new THREE.CylinderGeometry(0.11, 0.11, 0.03, 16);
    const n = Math.min(22, 8 + Math.round(r.pct / 2));
    for (let k = 0; k < n; k++) {
      const c = new THREE.Mesh(geo, this.jarObj.gold);
      c.visible = false; this.scene.add(c);
      this.jarBursts.push({ obj: c, t: -(1.45 + k * 0.05), dur: 1.2, pid: r.player,
        spread: new THREE.Vector3((Math.random() - 0.5) * 1.6, 1.2 + Math.random() * 1.4, (Math.random() - 0.5) * 1.6), spin: 6 + Math.random() * 8 });
    }
  }

  updateJar(dt, time) {
    if (this.jarWait && performance.now() >= this.jarWait.at) { const r = this.jarWait.r; this.jarWait = null; this.potSpew(r); }
    this.jarObj.update(dt, time, this.jarLookId != null ? this.tokenPos(this.jarLookId) : null);
    this.jarBursts = this.jarBursts.filter(b => {
      b.t += dt;
      if (b.t < 0) return true;
      const k = Math.min(b.t / b.dur, 1);
      if (!b.from) {      // phun ra từ cửa bụng, hướng về phía trước mặt
        b.from = this.jarObj.spewWorld();
        const fwd = b.from.clone().sub(this.jar.getWorldPosition(new THREE.Vector3())).setY(0).normalize();
        b.spread.addScaledVector(fwd, 0.9);
      }
      b.obj.visible = true;
      const to = this.tokenPos(b.pid) || b.from.clone();
      to.y += 0.4;
      const mid = b.from.clone().add(b.spread);
      const a = b.from.clone().lerp(mid, k), c = mid.clone().lerp(to, k);
      b.obj.position.copy(a.lerp(c, k));
      b.obj.rotation.x += dt * b.spin; b.obj.rotation.z += dt * b.spin * 0.7;
      if (k >= 1) { this.scene.remove(b.obj); return false; }
      return true;
    });
  }

  makePoliceCar() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.28, 0.5), mat('#f5f5f5'));
    body.position.y = 0.22;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 0.52), mat('#1e3a8a'));
    stripe.position.y = 0.24;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.44), mat('#cfd8dc', { metalness: 0.3 }));
    cabin.position.set(-0.05, 0.47, 0);
    const red = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.16), new THREE.MeshStandardMaterial({ color: '#ff1744', emissive: '#ff1744' }));
    const blue = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.16), new THREE.MeshStandardMaterial({ color: '#2979ff', emissive: '#2979ff' }));
    red.position.set(-0.05, 0.62, -0.1); blue.position.set(-0.05, 0.62, 0.1);
    g.add(body, stripe, cabin, red, blue);
    for (const [x, z] of [[0.3, 0.26], [-0.3, 0.26], [0.3, -0.26], [-0.3, -0.26]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.07, 14), mat('#222'));
      w.rotation.x = Math.PI / 2; w.position.set(x, 0.1, z); g.add(w);
    }
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture('🚨') }));
    sp.scale.set(0.45, 0.45, 0.45); sp.position.y = 0.95; g.add(sp);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    g.userData = { red, blue };
    return g;
  }

  arrest(pid, from) {
    const tk = this.tokens.get(pid);
    if (!tk) return;
    // Lấy chỗ đứng trong tù đã xếp sẵn, cho quân cờ đi tới ô bị bắt trước rồi mới gọi xe
    const last = tk.queue[tk.queue.length - 1];
    const jailTo = last ? last.to.clone() : tk.group.position.clone();
    tk.queue = [];
    const start = tk.prevTile != null ? tk.prevTile : tk.tile;
    if (from != null && from !== tk.tile) {
      // đi theo đường vừa đi (kể cả vòng trong) tới ô bị bắt; không có thì đếm trên vòng ngoài
      const lp = tk.lastPath && tk.lastPath[tk.lastPath.length - 1] === from ? tk.lastPath : null;
      const n = outerSteps(start, from);
      const path = lp || (n > 0 && n <= 12 ? Array.from({ length: n }, (_, k) => (start + k + 1) % 40) : null);
      if (path) path.forEach(t => tk.queue.push({ to: this.slot(t, 0, 1), h: 0.45, dur: 0.17 }));
      else tk.queue.push({ to: this.slot(from, 0, 1), h: 2.2, dur: 0.8 });
    }
    tk.arrested = true;
    const car = this.makePoliceCar();
    car.visible = false;
    this.scene.add(car);
    this.arrests.push({ tk, car, jailTo, t: -1, start: null });
  }

  updateArrests(dt) {
    this.arrests = this.arrests.filter(a => {
      const { tk, car } = a;
      if (a.t < 0) { // chờ quân cờ đi tới ô bị bắt
        if (tk.anim || tk.queue.length) return true;
        a.pawn = tk.group.position.clone();
        const out = a.pawn.clone().setY(0); out.multiplyScalar(1.6); if (out.length() < 3) out.set(a.pawn.x + 4, 0, a.pawn.z + 4);
        a.from = out; a.t = 0; car.visible = true; car.position.copy(out);
      }
      a.t += dt;
      const blink = Math.floor(a.t * 8) % 2;
      car.userData.red.material.emissiveIntensity = blink ? 2 : 0.1;
      car.userData.blue.material.emissiveIntensity = blink ? 0.1 : 2;
      const face = (to) => { const d = to.clone().sub(car.position); if (d.lengthSq() > 1e-4) car.rotation.y = Math.atan2(-d.z, d.x); };
      const ease = x => x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
      const T1 = 1.1, T2 = 1.5, T3 = 2.8, T4 = 3.4;
      if (a.t < T1) { const to = a.pawn.clone().setY(0); face(to); car.position.lerpVectors(a.from, to, ease(a.t / T1)); }
      else if (a.t < T2) { tk.group.visible = false; }                       // còng tay, lên xe
      else if (a.t < T3) { const k = ease((a.t - T2) / (T3 - T2)); const to = this.jailFx.doorOut.clone().add(new THREE.Vector3(0.55, 0, 0.1)); face(to);
        car.position.lerpVectors(a.pawn.clone().setY(0), to, k); }
      else if (!a.inside) {                                                     // tới cổng trại giam: đẩy vào buồng, cửa đóng sầm
        a.inside = true;
        tk.group.visible = true; tk.arrested = false;
        this.jailFx.admit(tk, a.jailTo);
      } else {
        if (a.t > T4) car.position.y -= dt * 2;                                // xe chạy đi
        if (a.t > T4 + 2.2) { this.scene.remove(car); return false; }
      }
      return true;
    });
  }

  makeCage() {
    const g = new THREE.Group();
    const m = mat('#37474f', { metalness: 0.6, roughness: 0.3 });
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * Math.PI * 2;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.0, 6), m);
      bar.position.set(Math.cos(a) * 0.32, 0.5, Math.sin(a) * 0.32); g.add(bar);
    }
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 20), m);
    top.position.y = 1.0; g.add(top);
    return g;
  }

  // ---------- Thời tiết / hiệu ứng theo sự kiện vòng ----------
  // Ánh sáng = mức của sự kiện × độ sáng người chơi chọn (0.6–1.4, chỉ trên máy này)
  setLight(hemi, sun) { this.light = [hemi, sun]; this.applyLight(); }
  setBrightness(v) { this.bright = v; this.applyLight(); }
  applyLight() {
    const b = this.bright || 1, [h, s] = this.light || [1.6, 2.2];
    this.hemi.intensity = h * b; this.sun.intensity = s * b;
    if (this.season) for (const c of [this.scene.background, this.scene.fog.color]) { c.set(this.season.sky).multiplyScalar(b); c.setRGB(Math.min(1, c.r), Math.min(1, c.g), Math.min(1, c.b)); }
  }

  setEventFx(ev) {
    const key = ev ? `${ev.key}:${ev.group || ''}:${ev.round}` : null;
    if (key === this.fxKey) return;
    this.fxKey = key;
    if (this.fx) { this.scene.remove(this.fx.group); this.fx = null; }
    this.setLight(1.6, 2.2);
    if (!ev) return;
    const group = new THREE.Group();
    const fx = { key: ev.key, group, parts: [], t: 0 };
    const sprite = (emoji, size) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture(emoji), transparent: true, depthWrite: false })); s.scale.set(size, size, size); return s; };
    const rand = (a, b) => a + Math.random() * (b - a);
    // Hạt rơi từ trên xuống (hoa mai, gạch, giấy tờ)
    const fall = (emojis, n, size, speed, swirl = 0.6) => {
      for (let k = 0; k < n; k++) {
        const s = sprite(emojis[k % emojis.length], size);
        s.position.set(rand(-HALF, HALF), rand(0.5, 7), rand(-HALF, HALF));
        group.add(s);
        fx.parts.push({ o: s, kind: 'fall', v: speed * rand(0.7, 1.3), ph: rand(0, 6), swirl });
      }
    };
    const groupTiles = g => this.board.tiles.map((t, i) => [t, i]).filter(([t]) => t.type === 'property' && t.group === g).map(([, i]) => i);
    switch (ev.key) {
      case 'tet': {
        fall(['🌼', '🌸', '🧧'], 28, 0.32, 0.6);
        for (const [x, z] of [[-HALF, -HALF], [HALF, -HALF], [-HALF, HALF], [HALF, HALF]]) {
          const l = sprite('🏮', 0.9); l.position.set(x * 0.92, 2.2, z * 0.92); group.add(l);
          fx.parts.push({ o: l, kind: 'bob', base: 2.2, ph: rand(0, 6) });
        }
        break;
      }
      case 'storm': {
        const n = 500, pos = new Float32Array(n * 6);
        for (let k = 0; k < n; k++) { const x = rand(-HALF - 2, HALF + 2), y = rand(0, 9), z = rand(-HALF - 2, HALF + 2); pos.set([x, y, z, x - 0.03, y - 0.35, z], k * 6); }
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#9ecbff', transparent: true, opacity: 0.6 }));
        group.add(rain); fx.rain = rain;
        const water = new THREE.MeshStandardMaterial({ color: '#4fc3f7', transparent: true, opacity: 0.45, roughness: 0.1, metalness: 0.2, depthWrite: false });
        for (const i of [...groupTiles('pink'), ...groupTiles('orange')]) {
          const g = tileGeom(i);
          const w = new THREE.Mesh(new THREE.BoxGeometry((g.x1 - g.x0) * 0.98, 0.1, (g.z1 - g.z0) * 0.98), water);
          w.position.set(g.cx, 0.05, g.cz); group.add(w);
          fx.parts.push({ o: w, kind: 'water', ph: rand(0, 6) });
        }
        this.setLight(1.45, 1.8);
        break;
      }
      case 'boom':
        for (const i of groupTiles(ev.group)) {
          const g = tileGeom(i);
          for (let k = 0; k < 3; k++) {
            const a = sprite(k % 2 ? '📈' : '⬆️', 0.6); a.position.set(g.cx + rand(-0.25, 0.25), rand(0, 2), g.cz + rand(-0.25, 0.25)); group.add(a);
            fx.parts.push({ o: a, kind: 'rise', base: 0.3, top: 2.4, v: rand(0.6, 1.1) });
          }
        }
        break;
      case 'tourism': {
        for (let k = 0; k < 2; k++) {
          const b = sprite('🚌', 1.1); group.add(b);
          fx.parts.push({ o: b, kind: 'lap', off: k * 0.5 });
        }
        break;
      }
      case 'tax':
        fall(['📄', '🧾', '📑'], 20, 0.34, 0.5, 1.4);
        break;
      case 'tight':
        for (let k = 0; k < 10; k++) {
          const c = sprite('☁️', rand(0.9, 1.4)); c.position.set(rand(-HALF, HALF), rand(6.5, 8), rand(-HALF, HALF)); c.material.color.set('#9aa3ad'); c.material.opacity = 0.75; group.add(c);
          fx.parts.push({ o: c, kind: 'drift', v: rand(0.2, 0.5) });
        }
        this.setLight(1.35, 1.65);
        break;
      case 'cheapBuild': {
        fall(['🧱'], 16, 0.3, 1.4, 0.2);
        // bàn có vòng trong: cần cẩu đứng ngoài mép trên cho khỏi che ô
        const cr = sprite('🏗️', 1.6), cy = HUB ? 1.0 : 1.2; cr.position.set(HUB ? 2.6 : 0, cy, HUB ? -HALF - 0.8 : -1.2); group.add(cr);
        fx.parts.push({ o: cr, kind: 'bob', base: cy, ph: 0 });
        break;
      }
    }
    this.scene.add(group);
    this.fx = fx;
  }

  // ---------- Mùa trên bàn (chỉ hình ảnh): nền, ánh sáng, cây cối và đồ trang trí quanh bàn ----------
  setSeason(k) {
    if (k === this.seasonKey) return;
    this.seasonKey = k;
    if (this.season) { this.scene.remove(this.season.group); this.season = null; }
    const s = this.season = makeSeason(k, { lite: this.lite });
    this.applyLight(); this.table.material.color.set(s.ground);
    this.hemi.color.set(s.hemi[0]); this.hemi.groundColor.set(s.hemi[1]); this.sun.color.set(s.sun);
    this.scene.add(s.group); this.shadowHot = 2;
  }

  updateFx(dt) {
    const fx = this.fx; if (!fx) return;
    fx.t += dt;
    for (const p of fx.parts) {
      const o = p.o;
      if (p.kind === 'fall') {
        o.position.y -= p.v * dt;
        o.position.x += Math.sin(fx.t * 1.3 + p.ph) * p.swirl * dt;
        o.material.rotation += dt * p.swirl;
        o.material.opacity = Math.min(1, Math.max(0, (o.position.y - 0.6) / 1.4));   // mờ dần trước khi chạm mặt bàn, không đè chữ trên ô
        if (o.position.y < 0.6) { o.position.y = 7; o.position.x = (Math.random() - 0.5) * SIZE; o.position.z = (Math.random() - 0.5) * SIZE; }
      } else if (p.kind === 'bob') o.position.y = p.base + Math.sin(fx.t * 2 + p.ph) * 0.12;
      else if (p.kind === 'water') { o.scale.y = 1 + 1.5 * (0.5 + 0.5 * Math.sin(fx.t * 1.5 + p.ph)); o.position.y = 0.05 * o.scale.y; }
      else if (p.kind === 'rise') { o.position.y += p.v * dt; if (o.position.y > p.top) o.position.y = p.base; o.material.opacity = 1 - (o.position.y - p.base) / (p.top - p.base); }
      else if (p.kind === 'drift') { o.position.x += p.v * dt; if (o.position.x > HALF + 2) o.position.x = -HALF - 2; }
      else if (p.kind === 'lap') {
        // chạy vòng quanh mép bàn
        const k = ((fx.t / 16 + p.off) % 1) * 4, side = Math.floor(k), f = k - side, e = HALF + 0.55;
        const pts = [[-e, e], [-e, -e], [e, -e], [e, e]];
        const [x0, z0] = pts[side], [x1, z1] = pts[(side + 1) % 4];
        o.position.set(x0 + (x1 - x0) * f, 0.4 + Math.abs(Math.sin(fx.t * 8)) * 0.05, z0 + (z1 - z0) * f);
      }
    }
    if (fx.rain) {
      const a = fx.rain.geometry.attributes.position, arr = a.array;
      for (let k = 0; k < arr.length; k += 6) {
        arr[k + 1] -= 9 * dt; arr[k + 4] -= 9 * dt;
        if (arr[k + 4] < 0) { arr[k + 1] += 9; arr[k + 4] += 9; }
      }
      a.needsUpdate = true;
    }
  }

  // ---------- Vòng lặp vẽ ----------
  // Biên dịch sẵn mọi biến thể shader mà các hiệu ứng dùng, để lần đầu hiệu ứng xuất hiện giữa ván không bị khựng
  warmShaders() {
    const g = new THREE.Group(), geo = new THREE.PlaneGeometry(0.01, 0.01), tex = emojiTexture('⭐');
    for (const M of [THREE.MeshBasicMaterial, THREE.MeshStandardMaterial, THREE.MeshPhysicalMaterial])
      for (const map of [null, tex]) for (const transparent of [false, true]) for (const side of [THREE.FrontSide, THREE.DoubleSide]) {
        const m = new THREE.Mesh(geo, new M({ map, transparent, side })); m.castShadow = true; m.receiveShadow = true; g.add(m);
      }
    const lg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0.01, 0)]);
    for (const transparent of [false, true]) g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ transparent })));
    g.add(new THREE.Sprite(new THREE.SpriteMaterial({ map: tex })));
    // khách sạn/bến xe: biên dịch sẵn mọi vật liệu để lần xây đầu không bị khựng
    for (const k of ['brown', 'lightblue', 'pink', 'orange', 'red', 'yellow', 'green', 'darkblue']) for (const lv of [1, 2, 3, 4, 9]) { const h = (lv < 5 ? makeHouse : makeHotel)(k, lv); h.scale.setScalar(0.001); g.add(h); }
    for (const l of [1, 2, 3]) { const b = makeBusStation(l); b.scale.setScalar(0.001); g.add(b); for (const u of ['power', 'water', 'gas']) { const m = makeUtility(u, l); m.scale.setScalar(0.001); g.add(m); } }
    try {   // biên dịch song song nếu trình duyệt hỗ trợ (không chặn khung hình)
      if (this.renderer.compileAsync) this.renderer.compileAsync(g, this.camera, this.scene).catch(() => {});
      else this.renderer.compile(g, this.camera, this.scene);
    } catch (e) { /* không quan trọng */ }
  }

  // Giải phóng geometry/texture của vật thể đã gỡ mà không còn vật nào trong scene dùng chung
  // (trước đây không giải phóng gì: chơi lâu bộ nhớ GPU phình dần, điện thoại bị giật/đứng)
  gcScene() {
    const trash = this.trash; this.trash = [];
    const used = new Set();
    const texOf = m => { for (const k in m) { const v = m[k]; if (v && v.isTexture) used.add(v); } };
    const markUsed = o => {
      if (o.geometry) used.add(o.geometry);
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      ms.forEach(m => { used.add(m); texOf(m); });
    };
    this.scene.traverse(markUsed);
    const free = new Set();
    trash.forEach(r => { if (r.parent) return; r.traverse(o => {   // đã được thêm lại vào scene thì bỏ qua
      if (o.geometry && !used.has(o.geometry)) free.add(o.geometry);
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      // material không dispose: giữ shader đã biên dịch để lần sau hiện hiệu ứng không phải biên dịch lại (gây khựng)
      ms.forEach(m => { for (const k in m) { const v = m[k]; if (v && v.isTexture && !used.has(v) && !v.userData.keep) free.add(v); } });
    }); });
    free.forEach(x => x.dispose());
  }

  frame() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const time = this.clock.elapsedTime;
    if (this.trash.length && time > this.gcAt) { this.gcAt = time + 3; this.gcScene(); }
    if (!this.warmed && time > 0.5) { this.warmed = true; this.warmShaders(); }   // sau vài khung hình: đèn/bóng đã đúng trạng thái thật
    this.highlight.material.opacity = 0.25 + 0.2 * Math.sin(time * 4);

    this.updateArrests(dt);
    this.updateFx(dt);
    this.updateJar(dt, time);
    if (this.river) { this.updateRiver(dt, time); this.updateGates(dt, time); }
    this.bankFx.frame(dt, time);
    this.jailFx.frame(dt, time);
    const nowMs = performance.now();
    for (const tk of this.tokens.values()) {
      if (tk.hold > nowMs) continue;   // đang diễn cảnh ở trại giam
      if (!tk.anim && tk.queue.length) {
        const step = tk.queue.shift();
        tk.anim = { ...step, from: tk.group.position.clone(), t: 0 };
        if (this.onStep) this.onStep();
      }
      if (tk.anim) {
        this.shadowHot = Math.max(this.shadowHot, 0.3);
        const a = tk.anim;
        a.t += dt;
        const k = Math.min(a.t / a.dur, 1);
        tk.group.position.lerpVectors(a.from, a.to, k);
        tk.group.position.y = Math.sin(k * Math.PI) * a.h;
        if (a.slide) tk.group.rotation.z = Math.sin(time * 30) * 0.25 * (1 - k);
        if (k >= 1) { tk.anim = null; tk.group.rotation.z = 0; }
      }
    }
    this.faceTokens(dt, time);
    animateHotels(time, dt);
    this.updateSquash(dt);
    this.updateEats(dt);
    this.updateParties(dt);
    this.updateCollectorsFrame(dt, time);
    updatePerfParts(this, dt);
    this.updateGiant(dt);
    this.updateStorm(dt); this.updatePops(dt);
    if (this.season) this.season.frame(dt, time, this.camera);
    if (this.quakeT != null) {
      // động đất: cả bàn nghiêng lắc, tắt dần
      this.quakeT += dt;
      const k = Math.max(0, 1 - this.quakeT / 2.4);
      this.scene.rotation.x = Math.sin(this.quakeT * 23) * 0.035 * k;
      this.scene.rotation.z = Math.sin(this.quakeT * 17 + 1) * 0.05 * k;
      if (!k) { this.quakeT = null; this.scene.rotation.set(0, 0, 0); }
    }

    for (const [i, b] of this.buildings) {
      if (b.glint) { const k = Math.max(0, Math.sin(time * 2.2 + i)); b.glint.material.opacity = k; b.glint.scale.setScalar(0.1 + 0.2 * k); }
      if (b.obj.userData.grow < 1) {
        this.shadowHot = Math.max(this.shadowHot, 0.2);
        b.obj.userData.grow = Math.min(1, b.obj.userData.grow + dt * 2.5);
        const s = 1 - Math.pow(1 - b.obj.userData.grow, 3);
        b.obj.scale.set(1, Math.max(0.05, s), 1);
      }
    }

    // Xúc xắc đang quay lơ lửng chờ bấm Dừng
    this.dice.forEach((d, k) => {
      if (this.diceAnim[k] || !d.visible) return;
      if (this.spinning) {
        d.position.set(d.userData.home.x, 1.1 + Math.sin(time * 7 + k * 2) * 0.15, d.userData.home.z - 0.3);
        d.rotateOnWorldAxis(k ? this.spinAxisB : this.spinAxisA, dt * 13);
      } else if (d.position.y > d.userData.home.y + 0.01) d.position.copy(d.userData.home);
    });

    this.diceAnim.forEach((a, k) => {
      if (!a) return;
      const d = this.dice[k];
      a.t += dt;
      const p = Math.min(a.t / a.dur, 1);
      d.position.lerpVectors(a.from, d.userData.home, 1 - Math.pow(1 - p, 2));
      d.position.y = d.userData.home.y + Math.abs(Math.sin(p * Math.PI * 2.5)) * (1 - p) * 1.6;
      if (p < 0.72) d.rotateOnWorldAxis(a.axis, dt * 18 * (1 - p));
      else {
        if (!a.qMid) a.qMid = d.quaternion.clone();
        d.quaternion.slerpQuaternions(a.qMid, a.qEnd, Math.min(1, (p - 0.72) / 0.28));
      }
      if (p >= 1) { d.position.copy(d.userData.home); d.quaternion.copy(a.qEnd); this.diceAnim[k] = null; }
    });

    // Hiệu ứng bay
    this.floaters = this.floaters.filter(f => {
      f.t += dt;
      if (f.t < 0) return true;
      const k = Math.min(f.t / f.dur, 1);
      f.obj.visible = true;
      if (f.fromId) {
        const a = this.tokenPos(f.fromId), b = this.tokenPos(f.toId);
        if (a && b) { f.obj.position.lerpVectors(a, b, k); f.obj.position.y = 0.4 + Math.sin(k * Math.PI) * f.arc; }
        f.obj.rotation.z += dt * (f.spin ?? 12);
      } else {
        f.obj.position.y = f.from.y + f.rise * k;
        if (f.obj.material) f.obj.material.opacity = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      }
      if (k >= 1) { this.scene.remove(f.obj); return false; }
      return true;
    });

    // Camera có điểm đến riêng (ngắm nhà tân trang, xem cả bàn để chọn ô); chạm kéo là trả lại cho người xem
    if (this.camGoal) {
      const a = 1 - Math.exp(-dt * this.camGoal.rate);
      this.controls.target.lerp(this.camGoal.target, a); this.camera.position.lerp(this.camGoal.pos, a);
    } else if (this.overview) { /* người chơi tự xoay trong lúc chọn ô */
    // Camera theo quân cờ đang di chuyển
    } else if (this.follow && !this.userMovedCamera && this.home) {
      let mover = null;
      for (const tk of this.tokens.values()) if (tk.anim || tk.queue.length) { mover = tk; break; }
      if (mover) this.lastMove = time;
      const goTarget = new THREE.Vector3(), goPos = new THREE.Vector3();
      if (mover || (this.lastMove && time - this.lastMove < 1.2 && this.lastMover)) {
        const m = mover || this.lastMover;
        this.lastMover = m;
        goTarget.copy(m.group.position).setY(0);
        goPos.copy(this.home.pos).sub(this.home.target).multiplyScalar(0.62).add(goTarget);
      } else {
        goTarget.copy(this.home.target); goPos.copy(this.home.pos);
      }
      const a = 1 - Math.exp(-dt * 2.5);
      this.controls.target.lerp(goTarget, a);
      this.camera.position.lerp(goPos, a);
    }

    this.controls.update();

    // Thẻ bay ra từ chồng thẻ và lật mặt
    if (this.cardAnim) {
      const c = this.cardAnim;
      c.t = (performance.now() - c.start) / 1000; // theo giờ thật để máy chậm vẫn khớp với hộp thẻ
      const g = c.group;
      const ease = x => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
      // Đặt sau khi camera đã cập nhật để thẻ không bị lệch khi máy chậm
      // Điểm đến luôn ở giữa màn hình (camera có thể đang lia theo quân), thẻ cao ~45% khung nhìn
      const cam = this.camera;
      const span = 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
      const dist = Math.max(1.19 / (0.45 * span), 1.9 / (0.85 * span * cam.aspect));
      c.to.copy(cam.position).add(cam.getWorldDirection(new THREE.Vector3()).multiplyScalar(dist));
      const q1 = cam.quaternion;
      if (c.t < 0.35) {
        g.position.copy(c.from).setY(0.15 + ease(c.t / 0.35) * 0.6);
      } else if (c.t < 1.15) {
        const k = ease((c.t - 0.35) / 0.8);
        g.position.lerpVectors(c.lift, c.to, k);
        g.quaternion.slerpQuaternions(c.q0, q1, k);
      } else if (c.t < 1.5) {
        g.position.copy(c.to);
        g.quaternion.copy(q1);
      } else {
        // hộp chữ đã hiện: thẻ thu nhỏ bay về chồng thẻ
        const k = ease((c.t - 1.5) / 0.5);
        g.position.lerpVectors(c.to, c.from, k);
        g.scale.setScalar(Math.max(0.01, 1 - k));
        if (c.t >= 2) { this.scene.remove(g); this.cardAnim = null; }
      }
    }

    // Bóng đổ: vẽ lại mỗi khung khi đang có chuyển động, lúc yên chỉ ~10 lần/giây
    this.shadowHot = Math.max(0, this.shadowHot - dt);
    if (this.shadowHot > 0 || ++this.shadowTick % 6 === 0) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }
}
