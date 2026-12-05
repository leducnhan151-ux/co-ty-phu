// Tiền giấy: mệnh giá, màu và hình tờ tiền (vẽ bằng canvas, dùng chung cho bàn 3D và giao diện)
export const DENOMS = [
  { v: 2000, color: '#7b3fa0' },
  { v: 1000, color: '#e89a17' },
  { v: 500, color: '#6aab2e' },
  { v: 100, color: '#d81b60' },
  { v: 50, color: '#1e5fb5' },
  { v: 10, color: '#1fa2d6' },
  { v: 5, color: '#e53935' },
  { v: 2, color: '#ef7a12' },
  { v: 1, color: '#1f9e8f' },
];
const FONT = 'system-ui,"Segoe UI",Roboto,Arial,sans-serif';

// Đổi số tiền thành các tờ tiền (ít tờ nhất)
export function breakdown(amount) {
  const out = [];
  let left = Math.max(0, Math.floor(amount));
  for (const d of DENOMS) {
    const n = Math.floor(left / d.v);
    if (n) { out.push({ ...d, n }); left -= n * d.v; }
  }
  return out;
}

export function denomColor(v) { return (DENOMS.find(d => d.v === v) || DENOMS[DENOMS.length - 1]).color; }

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// Vẽ một tờ tiền vào khung (x, y, w, h)
export function drawNote(ctx, value, x, y, w, h) {
  const color = denomColor(value);
  ctx.save();
  ctx.translate(x, y);
  const u = h / 100;
  rr(ctx, 0, 0, w, h, 6 * u); ctx.fillStyle = color; ctx.fill();
  const m = 7 * u;
  rr(ctx, m, m, w - 2 * m, h - 2 * m, 4 * u); ctx.fillStyle = '#fffdf3'; ctx.fill();
  // hoa văn sóng
  ctx.save();
  rr(ctx, m, m, w - 2 * m, h - 2 * m, 4 * u); ctx.clip();
  ctx.globalAlpha = 0.22; ctx.strokeStyle = color; ctx.lineWidth = 1.2 * u;
  for (let k = 0; k < 9; k++) {
    ctx.beginPath();
    for (let px = m; px <= w - m; px += 3 * u) {
      const py = m + (k + 0.5) * (h - 2 * m) / 9 + Math.sin(px / (9 * u) + k) * 3 * u;
      px === m ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  // viền trong
  ctx.strokeStyle = color; ctx.lineWidth = 2 * u;
  rr(ctx, m + 4 * u, m + 4 * u, w - 2 * m - 8 * u, h - 2 * m - 8 * u, 3 * u); ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = color;
  ctx.font = `800 ${13 * u}px ${FONT}`;
  ctx.fillText('CỜ TỶ PHÚ', w / 2, m + 15 * u);
  ctx.font = `900 ${value >= 1000 ? 38 : 44}px ${FONT}`.replace(/(\d+)px/, (_, n) => `${n * u}px`);
  ctx.fillText(String(value), w / 2, h / 2 + 10 * u);
  ctx.font = `800 ${11 * u}px ${FONT}`;
  ctx.fillText(String(value), m + 14 * u, h - m - 11 * u);
  ctx.fillText(String(value), w - m - 14 * u, h - m - 11 * u);
  ctx.restore();
}

const cache = new Map();
export function noteCanvas(value) {
  if (cache.has(value)) return cache.get(value);
  const c = document.createElement('canvas');
  c.width = 240; c.height = 120;
  drawNote(c.getContext('2d'), value, 0, 0, 240, 120);
  cache.set(value, c);
  return c;
}
const urls = new Map();
export function noteURL(value) {
  if (!urls.has(value)) urls.set(value, noteCanvas(value).toDataURL());
  return urls.get(value);
}
