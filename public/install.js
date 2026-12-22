// Cài game ra màn hình chính. Android/Chrome có hộp cài sẵn; iPhone phải bấm tay nên chỉ hướng dẫn.
const ua = navigator.userAgent;
const inApp = /Zalo|FBAN|FBAV|FB_IAB|Messenger|Instagram|TikTok|musical_ly/i.test(ua);
const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const installed = () => navigator.standalone === true || ['fullscreen', 'standalone'].some(m => matchMedia(`(display-mode: ${m})`).matches);
let ask = null;

export const installSteps = () => inApp
  ? ['Bạn đang mở game trong một ứng dụng khác (Zalo, Facebook…), ở đây không cài được.', `Bấm nút <b>⋯</b> ở góc trên, chọn <b>Mở bằng ${ios ? 'Safari' : 'Chrome'}</b> hoặc <b>Mở bằng trình duyệt</b>.`, 'Vào lại màn này rồi bấm <b>Cài như app</b>.']
  : ios
    ? ['Bấm nút <b>Chia sẻ</b> (ô vuông có mũi tên lên). Nếu không thấy, bấm <b>⋯</b> trước.', 'Kéo xuống, chọn <b>Thêm vào MH chính</b> (Add to Home Screen).', 'Bấm <b>Thêm</b>. Từ lần sau, mở game bằng biểu tượng con trâu.']
    : ['Bấm nút <b>⋮</b> ở góc trên của trình duyệt.', 'Chọn <b>Cài đặt ứng dụng</b> hoặc <b>Thêm vào màn hình chính</b>.', 'Bấm <b>Cài đặt</b>. Từ lần sau, mở game bằng biểu tượng con trâu.'];

export function setupInstall(btn, guide) {
  const refresh = () => btn.classList.toggle('hidden', installed() || !(ask || matchMedia('(pointer: coarse)').matches));
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; refresh(); });
  addEventListener('appinstalled', () => { ask = null; btn.classList.add('hidden'); });
  btn.addEventListener('click', async () => {
    if (!ask) return guide();
    const e = ask; ask = null;   // mỗi lần trình duyệt chỉ cho hỏi một lần
    await e.prompt(); refresh();
  });
  refresh();
  if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
