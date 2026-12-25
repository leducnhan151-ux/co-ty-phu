'use strict';
// Lưu ván mà không cần cơ sở dữ liệu: máy chủ gửi bản lưu đã mã hoá cho máy của từng người chơi giữ.
// Máy chủ khởi động lại (cập nhật, ngủ quên) thì người vào lại gửi trả bản lưu, máy chủ dựng lại đúng ván cũ.
// Người chơi không đọc hay sửa được bản lưu (AES-256-GCM).
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const v8 = require('v8');
const zlib = require('zlib');
const { Game } = require('./game');

const VER = 1;                          // đổi khi cấu trúc ván thay đổi tới mức bản lưu cũ không chạy được
const MAX_AGE = 3 * 24 * 3600 * 1000;   // bản lưu dùng được 3 ngày
const MAX_LEN = 400000;

// Khoá phải giữ nguyên qua các lần khởi động: SAVE_KEY nếu có, không thì mã dịch vụ Render, không thì tệp .savekey trên máy
function loadKey() {
  const { SAVE_KEY, RENDER_SERVICE_ID } = process.env;
  if (SAVE_KEY) return ['env', SAVE_KEY];
  if (RENDER_SERVICE_ID) return ['render', RENDER_SERVICE_ID];
  const f = path.join(__dirname, '.savekey');
  try { return ['file', fs.readFileSync(f, 'utf8')]; } catch { /* chưa có thì tạo */ }
  const k = crypto.randomBytes(32).toString('hex');
  try { fs.writeFileSync(f, k, { mode: 0o600 }); return ['file', k]; } catch { return ['tam', k]; }
}
const [keySource, secret] = loadKey();
const KEY = crypto.scryptSync(secret, 'co-ty-phu/ban-luu', 32);

function pack(room) {
  const g = room.game;
  let game = null;
  if (g) { game = { ...g, savedNow: g.now() }; delete game.now; delete game.B; }
  const data = v8.serialize({
    ver: VER, at: Date.now(), seq: room.saveSeq, code: room.code, hostId: room.hostId, settings: room.settings, chat: room.chat, yt: room.yt || null, ytSeq: room.ytSeq || 0,
    members: room.members.map(m => ({ id: m.id, token: m.token, name: m.name, color: m.color, zodiac: m.zodiac, left: !!m.left, was: !!m.connected })), game,
  });
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const body = Buffer.concat([c.update(zlib.deflateRawSync(data)), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
}

// Trả về bản lưu (game đã là ván chạy được, đồng hồ đứng yên tới khi gọi game.resume()), hoặc null nếu hỏng / quá cũ
function unpack(text) {
  if (typeof text !== 'string' || text.length > MAX_LEN) return null;
  try {
    const b = Buffer.from(text, 'base64'), d = crypto.createDecipheriv('aes-256-gcm', KEY, b.subarray(0, 12), { authTagLength: 16 });
    d.setAuthTag(b.subarray(12, 28));
    const s = v8.deserialize(zlib.inflateRawSync(Buffer.concat([d.update(b.subarray(28)), d.final()])));
    if (s.ver !== VER || Date.now() - s.at > MAX_AGE) return null;
    if (s.game) { s.game = Game.restore(s.game); s.game.toJSON(); }
    return s;
  } catch { return null; }
}

module.exports = { pack, unpack, keySource };
