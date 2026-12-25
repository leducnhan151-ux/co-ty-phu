// Phần dùng chung của giao diện: thông báo, hộp xác nhận, lỗi dưới ô nhập, giữ focus bàn phím.
const $ = id => document.getElementById(id);
export const calm = matchMedia('(prefers-reduced-motion: reduce)');   // người dùng xin giảm chuyển động

// ---------- Đọc cho trình đọc màn hình ----------
export function say(text) {
  const d = document.createElement('div'); d.textContent = text;
  $('live').append(d);
  while ($('live').childElementCount > 20) $('live').firstChild.remove();
}

// ---------- Thông báo nổi ----------
let toastTimer = null;
export function toast(msg, kind = 'ok') {
  const t = $('toast');
  t.textContent = msg; t.className = kind; say(msg);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), kind === 'err' ? 5000 : 3000);
}
export const toastErr = msg => toast(msg, 'err');

// ---------- Lỗi ngay dưới ô nhập ----------
export function fieldErr(id, msg) {
  const p = $(id + 'Err');
  p.textContent = msg || ''; p.classList.toggle('hidden', !msg);
  if (msg) { $(id).setAttribute('aria-invalid', 'true'); $(id).focus(); say(msg); } else $(id).removeAttribute('aria-invalid');
}

// ---------- Nút đang chờ máy chủ / nút bật tắt ----------
export function busy(b, on, label) {
  if (on) { if (!b.dataset.label) b.dataset.label = b.textContent; b.textContent = label; } else if (b.dataset.label) { b.textContent = b.dataset.label; delete b.dataset.label; }
  b.disabled = on; b.setAttribute('aria-busy', on);
}
export function setSwitch(b, on) { b.setAttribute('aria-pressed', on); b.querySelector('.sw').textContent = on ? 'Bật' : 'Tắt'; }

// ---------- Hỏi lại trước việc không hoàn tác được ----------
export function ask(msg, yes) {
  const d = $('askBox');
  if (d.open) return Promise.resolve(false);
  $('askMsg').textContent = msg; $('askYes').textContent = yes; d.returnValue = '';
  d.showModal(); $('askNo').focus();
  return new Promise(done => d.addEventListener('close', () => done(d.returnValue === 'yes'), { once: true }));
}
$('askNo').addEventListener('click', () => $('askBox').close(''));
$('askYes').addEventListener('click', () => $('askBox').close('yes'));

// ---------- Giữ focus bàn phím khi một vùng bị vẽ lại ----------
// Màn hình vẽ lại mỗi khi có trạng thái mới; phần tử đang focus bị thay bằng bản mới thì chuyển focus sang bản mới đó.
const ZONES = '#modalBody,#memberList,#zodiacGrid,#actions,#buildBox,#pickBox,#debtBox,#auctionBox,#tradeBox,#creditBox,#quizBox,#xdBox';
const CAN = 'button,input,select,textarea,summary,a[href]';
const sig = e => e.id || [e.tagName, e.className.includes('shBack') ? 'back' : '', JSON.stringify(e.dataset), e.getAttribute('aria-label') || '',
  Object.keys(e.dataset).length ? '' : e.textContent.replace(/\d+/g, '')].join('|');
const usable = e => !e.disabled && e.getClientRects().length > 0;
// Các bảng nối tiếp nhau trong một lượt (tung → mua → kết thúc): bảng này xong thì focus sang bảng kế tiếp
const TURN = ['debtBox', 'pickBox', 'buildBox', 'actions'];
function firstTurnButton() {
  for (const id of TURN) {
    const all = [...$(id).querySelectorAll(CAN)].filter(usable);
    if (all.length) return all.find(e => e.matches('[role=radio].on, .primary')) || all[0];
  }
  return null;
}
let keys = false, last = null;   // keys: người dùng đang dùng bàn phím
document.addEventListener('keydown', e => {
  keys = true;
  // giữ phím Enter không được bấm liền nhiều nút (vd. tung → dừng → mua)
  if (e.repeat && e.key === 'Enter' && e.target.closest?.('#actions button, #buildBox button')) e.preventDefault();
}, true);
document.addEventListener('pointerdown', () => { keys = false; last = null; }, true);
document.addEventListener('focusin', e => { const zone = e.target.closest(ZONES); last = zone && e.target !== zone ? { zone: zone.id, sig: sig(e.target) } : null; });
document.addEventListener('focusout', e => { const el = e.target, was = last; if (!e.relatedTarget) queueMicrotask(() => { if (last !== was) return; if (usable(el)) last = null; else restore(); }); });
function restore() {
  if (!keys || !last || $('askBox').open) return;
  const now = document.activeElement;
  if (now && now !== document.body && usable(now)) return;   // còn focus ở chỗ dùng được (phần tử vừa bị ẩn thì coi như mất)
  const zone = $(last.zone);
  if (!zone) return;
  const all = [...zone.querySelectorAll(CAN)].filter(usable);
  const next = all.find(e => sig(e) === last.sig) || (TURN.includes(zone.id) && firstTurnButton());
  if (next) next.focus({ preventScroll: true });
  else if (zone.id === 'modalBody' && zone.getClientRects().length) zone.focus({ preventScroll: true });
}
new MutationObserver(restore).observe(document.body, { childList: true, subtree: true });

// Khung phủ kín màn hình (câu hỏi, Xì dách) vừa hiện: đưa focus vào để phím Tab tới được các nút trả lời
export function enterLayer(box) {
  if (!keys) return;
  box.tabIndex = -1; box.focus({ preventScroll: true });
}
export function leaveLayer(box) {
  if (!keys || !box.contains(document.activeElement)) return;
  document.activeElement.blur();
  last = { zone: 'actions', sig: '' };   // nút lượt kế tiếp hiện ra thì nhận focus
}
