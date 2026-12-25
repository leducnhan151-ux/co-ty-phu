// Pháo hoa + giấy màu khi có người thắng (canvas 2D phủ toàn màn hình)
export function fireworks(durationMs = 6000) {
  const cv = document.createElement('canvas');
  cv.className = 'fxCanvas'; cv.setAttribute('aria-hidden', 'true');
  Object.assign(cv.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: 30 });
  document.body.appendChild(cv);
  const ctx = cv.getContext('2d');
  const resize = () => { cv.width = innerWidth; cv.height = innerHeight; };
  resize();
  addEventListener('resize', resize);
  const colors = ['#ffd54a', '#e53935', '#43a047', '#1e88e5', '#ff7eb6', '#ffffff', '#f39c12'];
  const parts = [];
  const burst = () => {
    const x = cv.width * (0.15 + Math.random() * 0.7), y = cv.height * (0.15 + Math.random() * 0.35);
    const c = colors[Math.floor(Math.random() * colors.length)];
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 5;
      parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, c, r: 2 + Math.random() * 2, kind: 'spark' });
    }
  };
  for (let i = 0; i < 160; i++) {
    parts.push({ x: Math.random() * cv.width, y: -20 - Math.random() * cv.height, vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 3,
      life: 1, c: colors[i % colors.length], r: 4 + Math.random() * 4, rot: Math.random() * 6, kind: 'paper' });
  }
  const start = performance.now();
  let nextBurst = 0;
  const loop = (t) => {
    const el = t - start;
    if (el > nextBurst && el < durationMs - 1500) { burst(); nextBurst = el + 350 + Math.random() * 400; }
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy;
      if (p.kind === 'spark') { p.vy += 0.06; p.vx *= 0.985; p.life -= 0.014; }
      else { p.vx += Math.sin((el + p.r * 100) / 300) * 0.05; p.rot += 0.1; if (el > durationMs - 1500) p.life -= 0.02; }
      if (p.life <= 0) continue;
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.c;
      if (p.kind === 'spark') { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); }
      else { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); ctx.restore(); }
    }
    ctx.globalAlpha = 1;
    if (el < durationMs) requestAnimationFrame(loop);
    else { cv.remove(); removeEventListener('resize', resize); }
  };
  requestAnimationFrame(loop);
}
