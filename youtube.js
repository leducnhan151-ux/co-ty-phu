// Đọc link YouTube: trả { id, start } hoặc null. Chỉ nhận đúng tên miền YouTube, không giữ lại gì khác từ link.
function parseYoutube(text) {
  let s = String(text || '').trim().slice(0, 500);
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  let u; try { u = new URL(s); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
  const seg = u.pathname.split('/').filter(Boolean);
  let id = null;
  if (host === 'youtu.be') id = seg[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') id = ['shorts', 'live', 'embed'].includes(seg[0]) ? seg[1] : seg[0] === 'watch' ? u.searchParams.get('v') : null;
  if (!/^[\w-]{11}$/.test(id || '')) return null;
  const m = /^(?:(\d{1,2})h)?(?:(\d{1,3})m)?(?:(\d{1,5})s?)?$/.exec(u.searchParams.get('t') || u.searchParams.get('start') || '');
  return { id, start: m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0 };
}
module.exports = { parseYoutube };
