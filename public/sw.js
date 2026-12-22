// Chỉ lo một việc: mất mạng thì hiện trang báo thay vì trang lỗi của trình duyệt.
// Cố ý KHÔNG lưu tạm file của game: lần nào mở cũng lấy bản mới nhất từ máy chủ.
const OFFLINE = `<!DOCTYPE html><html lang="vi"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Mất mạng</title>
<body style="margin:0;min-height:100vh;display:grid;place-content:center;gap:16px;padding:24px;text-align:center;background:#0f3d2e;color:#fff;font:17px/1.5 system-ui,sans-serif">
<b style="font-size:24px">Chưa kết nối được</b><span>Kiểm tra mạng rồi thử lại. Nếu đang trong ván, bạn sẽ vào lại đúng chỗ của mình.</span>
<button onclick="location.reload()" style="min-height:48px;border:0;border-radius:10px;background:#d62828;color:#fff;font:700 17px system-ui,sans-serif">Thử lại</button>`;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => new Response(OFFLINE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});
