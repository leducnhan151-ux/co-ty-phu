'use strict';
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const save = require('./save');
const { Game, normalizeSettings, DEFAULT_SETTINGS } = require('./game');
const { TILES, GROUPS, ZODIAC, LEVELS, HOTEL, TOWER_ROUND, PLEDGE_ROUND, BUS_LEVELS, BUS_COST, BUS_MULT, UTIL_LEVELS, UTIL_COST, UTIL_MULT, EVENTS, WHEEL, BADGES, COLLECTORS, SHOW_LEVELS } = require('./board');

const PORT = process.env.PORT || 3000;
const MAX_PLAYERS = 5;
const COLORS = ['#e53935', '#1e88e5', '#43a047', '#fdd835', '#8e24aa'];
const EMOTES = ['😂', '😡', '😭', '💸', '👏', '🔥', '🙏', '😎'];

const app = express();
app.use(express.static(path.join(__dirname, 'public')));
app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules', 'three')));
const { makeBoard, BOARD_SIZES } = require('./board');
const { parseYoutube } = require('./youtube');
const BOARDS = Object.fromEntries(BOARD_SIZES.map(n => { const b = makeBoard(n); return [n, { size: n, tiles: b.tiles, roads: b.roads, groups: b.groups, startMoney: b.startMoney, go: b.go }]; }));
app.get('/board.json', (_req, res) => res.json({ boards: BOARDS, size: 40, tiles: TILES, groups: GROUPS, zodiac: ZODIAC, levels: LEVELS, hotel: HOTEL, towerRound: TOWER_ROUND, pledgeRound: PLEDGE_ROUND, busLevels: BUS_LEVELS, busCost: BUS_COST, busMult: BUS_MULT, utilLevels: UTIL_LEVELS, utilCost: UTIL_COST, utilMult: UTIL_MULT, events: EVENTS, emotes: EMOTES, wheel: WHEEL, badges: BADGES, collectors: COLLECTORS, showLevels: SHOW_LEVELS, quizPacks: require('./quiz').PACKS }));
app.get('/health', (_req, res) => res.json({ ok: true, saveKey: save.keySource }));
const server = http.createServer(app);
const io = new Server(server);

const rooms = new Map(); // code -> room

function makeCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do {
    code = Array.from({ length: 5 }, () => chars[crypto.randomInt(chars.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function cleanName(n) {
  return String(n || '').replace(/[<>]/g, '').trim().slice(0, 16) || 'Người chơi';
}

function publicRoom(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    settings: room.settings,
    members: room.members.map(m => ({ id: m.id, name: m.name, color: m.color, zodiac: m.zodiac, connected: m.connected })),
    game: room.game ? room.game.toJSON() : null,
    chat: room.chat.slice(-40),
    hold: !!room.hold,
    // video chung: sec = đang ở giây thứ mấy, để người vào sau xem đúng đoạn
    yt: room.yt ? { seq: room.yt.seq, id: room.yt.id, by: room.yt.by, byId: room.yt.byId, sec: Math.floor(room.yt.start + (Date.now() - room.yt.at) / 1000) } : null,
  };
}

// ---------- Lưu ván ở máy người chơi (xem save.js) ----------
const SAVE_EVERY = 1500, HOLD_MS = 20000;
function sendSave(room) {
  clearTimeout(room.saveTimer); room.saveTimer = null;
  room.saveSeq = (room.saveSeq || 0) + 1;
  try { io.to(room.code).emit('save', { code: room.code, data: save.pack(room) }); } catch (e) { console.error('Không lưu được ván', e.message); }
}
// Dựng lại phòng từ bản lưu người chơi gửi. Lúc chờ mọi người vào lại, ai có bản mới hơn thì dùng bản đó
function restoreRoom(code, token, text) {
  const cur = rooms.get(code);
  if (cur && !cur.hold) return cur;
  const s = text && save.unpack(text);
  if (!s || s.code !== code || !s.members.some(m => m.token === token) || (cur && s.seq <= cur.restoredSeq)) return cur;
  const room = cur || { code, saveTimer: null };
  const { was, ...rest } = { was: s.members.filter(m => m.was).map(m => m.id), hostId: s.hostId, settings: s.settings, chat: s.chat, yt: s.yt, ytSeq: s.ytSeq, game: s.game, saveSeq: s.seq, restoredSeq: s.seq };
  const old = room.members || [];
  // giữ nguyên đối tượng của người đang nối (socket của họ đang trỏ vào)
  room.members = s.members.map(({ was: _w, ...m }) => { const o = old.find(x => x.id === m.id); return o ? Object.assign(o, m, { left: o.connected ? false : m.left }) : { ...m, connected: false }; });
  old.filter(o => !room.members.includes(o)).forEach(o => io.sockets.sockets.get(o.socketId)?.disconnect());
  Object.assign(room, rest);
  room.chat.push({ name: '🎲', color: '#888', text: 'Máy chủ vừa khởi động lại, đã khôi phục phòng từ bản lưu.' });
  if (room.hold) clearTimeout(room.hold.timer);
  room.hold = { was, timer: setTimeout(() => release(room), HOLD_MS) };
  rooms.set(code, room);
  return room;
}
function release(room) {
  if (!room.hold) return;
  clearTimeout(room.hold.timer); room.hold = null;
  if (room.game && room.game.resume) room.game.resume();
  broadcast(room);
}
const HOLD_MSG = 'Đang khôi phục ván, chờ mọi người vào lại nhé';

function broadcast(room) {
  if (!room.hold && !room.saveTimer) room.saveTimer = setTimeout(() => sendSave(room), SAVE_EVERY);
  const base = publicRoom(room);
  if (!room.game || !room.game.xdHidden()) return io.to(room.code).emit('state', base);
  // Xì dách solo đang chơi: mỗi người chỉ thấy bài mình
  for (const m of room.members) {
    if (m.connected && m.socketId) io.to(m.socketId).emit('state', { ...base, game: { ...base.game, xd: room.game.xdView(m.id) } });
  }
}

function scheduleCleanup(room) {
  clearTimeout(room.cleanupTimer);
  if (room.members.some(m => m.connected)) return;
  room.cleanupTimer = setTimeout(() => {
    if (!room.members.some(m => m.connected)) { clearTimeout(room.saveTimer); rooms.delete(room.code); }
  }, 60 * 60 * 1000); // giữ phòng 1 giờ sau khi mọi người rời đi
}

io.on('connection', socket => {
  let room = null;
  let member = null;

  function attach(r, m) {
    room = r; member = m;
    m.connected = true;
    m.socketId = socket.id;
    socket.join(r.code);
    clearTimeout(r.cleanupTimer);
  }

  socket.on('create', ({ name } = {}, cb = () => {}) => {
    if (room) return cb({ error: 'Bạn đã ở trong một phòng' });
    const r = { code: makeCode(), hostId: null, members: [], game: null, chat: [], settings: { ...DEFAULT_SETTINGS } };
    const m = { id: crypto.randomUUID(), token: crypto.randomUUID(), name: cleanName(name), color: COLORS[0], zodiac: 0 };
    r.members.push(m);
    r.hostId = m.id;
    rooms.set(r.code, r);
    attach(r, m);
    cb({ code: r.code, id: m.id, token: m.token });
    broadcast(r);
  });

  socket.on('join', ({ code, name, token, save: saved } = {}, cb = () => {}) => {
    if (room) return cb({ error: 'Bạn đã ở trong một phòng' });
    const key = String(code || '').toUpperCase().trim();
    const r = token && saved ? restoreRoom(key, token, saved) : rooms.get(key);
    if (!r) return cb({ error: 'Không tìm thấy phòng' });
    // Vào lại (reconnect) bằng token đã lưu
    const old = token && r.members.find(m => m.token === token);
    if (old) {
      old.left = false;
      if (old.connected && old.socketId !== socket.id) io.sockets.sockets.get(old.socketId)?.disconnect();
      attach(r, old);
      cb({ code: r.code, id: old.id, token: old.token });
      if (r.hold && r.hold.was.every(id => r.members.find(m => m.id === id)?.connected)) return release(r);
      return broadcast(r);
    }
    if (r.game) return cb({ error: 'Ván đã bắt đầu, không thể vào thêm' });
    if (r.members.length >= MAX_PLAYERS) return cb({ error: 'Phòng đã đủ người' });
    const used = r.members.map(m => m.color);
    const m = {
      id: crypto.randomUUID(), token: crypto.randomUUID(),
      name: cleanName(name), color: COLORS.find(c => !used.includes(c)),
      zodiac: ZODIAC.findIndex((_, i) => !r.members.some(x => x.zodiac === i)),
    };
    r.members.push(m);
    attach(r, m);
    cb({ code: r.code, id: m.id, token: m.token });
    broadcast(r);
  });

  socket.on('start', (_d, cb = () => {}) => {
    if (!room) return cb({ error: 'Chưa vào phòng' });
    if (room.hold) return cb({ error: HOLD_MSG });
    if (room.hostId !== member.id) return cb({ error: 'Chỉ chủ phòng mới bắt đầu được' });
    if (room.game) return cb({ error: 'Ván đã bắt đầu' });
    if (room.members.length < 2) return cb({ error: 'Cần ít nhất 2 người' });
    room.game = new Game(room.members, room.settings);
    cb({ ok: true });
    broadcast(room);
  });

  socket.on('pickZodiac', ({ zodiac } = {}, cb = () => {}) => {
    if (!room) return cb({ error: 'Chưa vào phòng' });
    if (room.hold) return cb({ error: HOLD_MSG });
    if (room.game) return cb({ error: 'Ván đã bắt đầu' });
    const z = Number(zodiac);
    if (!Number.isInteger(z) || z < 0 || z >= ZODIAC.length) return cb({ error: 'Con giáp không hợp lệ' });
    if (room.members.some(m => m !== member && m.zodiac === z)) return cb({ error: 'Con giáp này đã có người chọn' });
    member.zodiac = z;
    cb({ ok: true });
    broadcast(room);
  });

  socket.on('settings', (input = {}, cb = () => {}) => {
    if (!room) return cb({ error: 'Chưa vào phòng' });
    if (room.hold) return cb({ error: HOLD_MSG });
    if (room.hostId !== member.id) return cb({ error: 'Chỉ chủ phòng mới đổi được cài đặt' });
    if (room.game) return cb({ error: 'Ván đã bắt đầu' });
    room.settings = normalizeSettings(input, room.settings);
    cb({ ok: true });
    broadcast(room);
  });

  socket.on('action', (a = {}, cb = () => {}) => {
    if (!room || !room.game) return cb({ error: 'Ván chưa bắt đầu' });
    if (room.hold) return cb({ error: HOLD_MSG });
    const g = room.game;
    let err;
    if (a.type === 'forceSkip') {
      const cur = room.members.find(m => m.id === g.current().id);
      err = cur && !cur.connected ? g.forceSkip() : 'Người chơi vẫn đang kết nối';
    } else if (a.type === 'newGame') {
      // Ván đã xong: chủ phòng đưa cả phòng về phòng chờ (giữ người chơi, con giáp, luật)
      if (room.hostId !== member.id) err = 'Chỉ chủ phòng mới mở ván mới được';
      else if (!g.winner) err = 'Ván chưa kết thúc';
      else {
        room.members = room.members.filter(m => !m.left);
        if (!room.members.some(m => m.id === room.hostId)) room.hostId = room.members[0].id;
        room.game = null;
        room.chat.push({ name: '🎲', color: '#888', text: 'Chủ phòng mở ván mới. Cả phòng về phòng chờ!' });
        cb({ ok: true });
        return broadcast(room);
      }
    } else if (a.type === 'endGame') {
      err = room.hostId === member.id ? g.endByWorth() : 'Chỉ chủ phòng mới kết thúc được';
    } else {
      err = g.handle(member.id, a);
    }
    if (err) return cb({ error: err });
    cb({ ok: true });
    broadcast(room);
  });

  // Biểu cảm nhanh: không lưu, chỉ phát cho cả phòng (tối đa 1 lần/giây)
  socket.on('emote', (e) => {
    if (!room || !EMOTES.includes(e)) return;
    const now = Date.now();
    if (member.lastEmote && now - member.lastEmote < 1000) return;
    member.lastEmote = now;
    io.to(room.code).emit('emote', { id: member.id, e });
  });

  // Mở / tắt video YouTube chung cho cả phòng. Ai cũng mở được, tắt chung thì người mở hoặc chủ phòng
  socket.on('youtube', (link, cb) => {
    if (typeof cb !== 'function') cb = () => {};
    if (!room) return cb({ error: 'Bạn chưa vào phòng' });
    if (link === null) {
      if (room.yt && room.yt.byId !== member.id && room.hostId !== member.id) return cb({ error: 'Chỉ người mở hoặc chủ phòng tắt được cho cả phòng' });
      room.yt = null; broadcast(room); return cb({ ok: true });
    }
    const v = parseYoutube(link);
    if (!v) return cb({ error: 'Link này không phải video YouTube' });
    const now = Date.now();
    if (room.yt && now - room.yt.at < 3000) return cb({ error: 'Vừa có người đổi video, chờ vài giây nhé' });
    room.yt = { ...v, seq: room.ytSeq = (room.ytSeq || 0) + 1, by: member.name, byId: member.id, at: now };
    broadcast(room); cb({ ok: true });
  });

  socket.on('chat', (text) => {
    if (!room) return;
    const t = String(text || '').trim().slice(0, 200);
    if (!t) return;
    room.chat.push({ name: member.name, color: member.color, text: t });
    if (room.chat.length > 100) room.chat.shift();
    broadcast(room);
  });

  socket.on('leave', () => {
    if (!room) return;
    // Chỉ cho rời hẳn khi ván chưa bắt đầu
    if (!room.game) {
      room.members = room.members.filter(m => m !== member);
      if (room.hostId === member.id && room.members[0]) room.hostId = room.members[0].id;
      if (!room.members.length) { clearTimeout(room.saveTimer); rooms.delete(room.code); }
      else broadcast(room);
    } else {
      member.connected = false;
      member.left = true; // rời hẳn: không đưa vào ván sau
      broadcast(room);
      scheduleCleanup(room);
    }
    socket.leave(room.code);
    room = null; member = null;
  });

  socket.on('disconnect', () => {
    if (!room || member.socketId !== socket.id) return;
    member.connected = false;
    broadcast(room);
    scheduleCleanup(room);
  });
});

// Đồng hồ: kết thúc đấu giá, hết giờ lượt, hết thời gian ván
setInterval(() => {
  for (const room of rooms.values()) {
    if (!room.game || room.hold || !room.members.some(m => m.connected)) continue; // tạm dừng khi cả phòng vắng
    if (room.game.tick()) broadcast(room);
  }
}, 500);

server.listen(PORT, () => console.log(`Cờ Tỷ Phú Việt Nam chạy tại http://localhost:${PORT}`));

// Render tắt máy cũ khi cập nhật: gửi bản lưu mới nhất cho mọi người rồi mới tắt
for (const sig of ['SIGTERM', 'SIGINT']) process.once(sig, () => {
  for (const room of rooms.values()) if (!room.hold) sendSave(room);
  setTimeout(() => process.exit(0), 700);
});
