// Cảnh 3D màn đầu vào: đúng bàn cờ Sài Gòn 60 ô, có sẵn nhà cửa, con giáp dạo quanh bàn, camera xoay chậm.
import { Board3D } from './board3d.js';

export function startHome(container, board) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const B = new Board3D(container, { ...board, ...board.boards[60] });
  B.follow = false; B.warmed = true; B.controls.enabled = false; B.highlight.visible = false;
  B.setSeason([0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 1, 4][new Date().getMonth()]);   // khu phố quanh bàn theo mùa của tháng này
  // vài khu phố đã xây sẵn
  const level = i => [0, 2, 4, 1, 5, 3, 0, 9, 2, 5, 3][(i * 7) % 11], props = {};
  B.board.tiles.forEach((t, i) => { props[i] = { houses: t.type === 'property' ? level(i) : t.type === 'airport' ? 2 : t.type === 'utility' ? 1 : 0 }; });
  B.updateBuildings({ props });
  const players = [[1, 2, '#1e88e5'], [3, 38, '#8e24aa'], [2, 8, '#43a047'], [4, 23, '#e53935'], [9, 33, '#fb8c00']]
    .map(([zodiac, pos, color], id) => ({ id, zodiac, pos, color }));
  B.updateTokens({ players });

  const cam = { a: 0.55, dist: 15, y: 9, ty: 0.2 };
  B.resetView = () => {
    const w = container.clientWidth, h = container.clientHeight, wide = w > 900;
    cam.dist = wide ? 14.5 : Math.max(12, 12.5 / Math.min(1.25, w / h)); cam.y = cam.dist * 0.62;
    if (wide) B.camera.setViewOffset(w, h, -w * 0.17, 0, w, h); else B.camera.clearViewOffset();   // chừa chỗ cho bảng bên trái
  };
  B.resize();
  const place = () => { B.camera.position.set(Math.sin(cam.a) * cam.dist, cam.y, Math.cos(cam.a) * cam.dist); B.controls.target.set(0, cam.ty, 0); };
  const gap = B.lite ? 32 : 15;   // điện thoại: khoảng 30 khung hình/giây cho đỡ nóng máy
  let last = 0, walk = 0, turn = 0;
  place();
  B.renderer.setAnimationLoop(now => {
    if (now - last < gap) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!still) {
      cam.a += dt * 0.045;
      if ((walk += dt) > 1.7) { walk = 0; const p = players[turn++ % players.length]; p.pos = (p.pos + 2 + turn % 4) % 40; B.updateTokens({ players }); }
    }
    place(); B.frame();
  });
  return () => { B.renderer.setAnimationLoop(null); B.renderer.domElement.remove(); B.renderer.dispose(); B.renderer.forceContextLoss(); };
}
