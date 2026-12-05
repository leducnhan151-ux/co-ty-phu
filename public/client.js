'use strict';
/* global io */
const socket = io();
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => `${n < 0 ? '-' : ''}${Math.abs(n).toLocaleString('vi-VN')}tr`;
const DICE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
const ICONS = { start: '🏁', chest: '🎁', chance: '❓', tax: '💰', airport: '✈️', jail: '🚔', parking: '☕', gotojail: '👮' };

let BOARD = null;          // { tiles, groups }
let S = null;              // trạng thái phòng từ server
let me = JSON.parse(localStorage.getItem('ctp_session') || 'null'); // { code, id, token }
let openTile = null;       // ô đang mở trong modal
const shownPos = {};       // vị trí quân đang hiển thị (để tạo hiệu ứng đi từng ô)
let animTimer = null;
let lastSeq = -1, lastCardSeq = -1, logKey = '', chatKey = '';

// ---------------- Helpers ----------------
function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.add('hidden'), 3000);
}
function show(screen) {
  ['home', 'lobby', 'game'].forEach(s => $(s).classList.toggle('hidden', s !== screen));
}
function saveSession(res) {
  me = { code: res.code, id: res.id, token: res.token };
  localStorage.setItem('ctp_session', JSON.stringify(me));
  history.replaceState(null, '', `?room=${res.code}`);
}
function clearSession() {
  me = null; S = null;
  localStorage.removeItem('ctp_session');
  history.replaceState(null, '', location.pathname);
}
function act(type, extra = {}) {
  socket.emit('action', { type, ...extra }, res => { if (res && res.error) toast(res.error); });
}
function playerById(id) { return S.game.players.find(p => p.id === id); }
function memberById(id) { return S.members.find(m => m.id === id); }

// ---------------- Board geometry ----------------
function gridPos(i) {
  if (i <= 10) return { row: 11, col: 11 - i, side: 'bottom' };
  if (i < 20) return { row: 11 - (i - 10), col: 1, side: 'left' };
  if (i <= 30) return { row: 1, col: 1 + (i - 20), side: 'top' };
  return { row: 1 + (i - 30), col: 11, side: 'right' };
}

function buildBoard() {
  const board = $('board');
  BOARD.tiles.forEach((t, i) => {
    const { row, col, side } = gridPos(i);
    const el = document.createElement('div');
    el.className = `tile side-${side}${i % 10 === 0 ? ' corner' : ''}`;
    el.id = `tile-${i}`;
    el.style.gridRow = row; el.style.gridColumn = col;
    let inner = '';
    if (t.type === 'property') {
      inner += `<div class="bar" style="background:${BOARD.groups[t.group].color}"></div>`;
    }
    const icon = t.type === 'utility' ? (i === 12 ? '⚡' : '💧') : ICONS[t.type];
    inner += `<div class="tbody">${icon ? `<div class="ticon">${icon}</div>` : ''}
      <div class="tname">${esc(t.name)}</div>
      ${t.price ? `<div class="tprice">${money(t.price)}</div>` : ''}
      ${t.amount ? `<div class="tprice">Nộp ${money(t.amount)}</div>` : ''}</div>
      <div class="tokens"></div>`;
    el.innerHTML = inner;
    el.addEventListener('click', () => openTileModal(i));
    board.appendChild(el);
  });
}

// ---------------- Render ----------------
function render() {
  if (!S) return show('home');
  if (!S.game) return renderLobby();
  if (!BOARD) return;
  show('game');
  renderTiles();
  renderPlayers();
  renderCenter();
  renderLog();
  renderChat();
  animateTokens();
  if (openTile !== null) openTileModal(openTile);
}

function renderLobby() {
  show('lobby');
  $('roomCode').textContent = S.code;
  $('memberList').innerHTML = S.members.map(m => `
    <li><span class="dot" style="background:${m.color}"></span>
    <b>${esc(m.name)}</b>${m.id === S.hostId ? ' 👑' : ''}${m.id === me.id ? ' (bạn)' : ''}
    ${m.connected ? '' : '<span class="offline">mất kết nối</span>'}</li>`).join('');
  const isHost = S.hostId === me.id;
  const sel = $('diceSelect');
  sel.value = String(S.settings.diceCount);
  sel.disabled = !isHost;
  $('startBtn').classList.toggle('hidden', !isHost);
  $('startBtn').disabled = S.members.length < 2;
  $('waitText').textContent = isHost
    ? (S.members.length < 2 ? 'Cần ít nhất 2 người để bắt đầu.' : `Đã có ${S.members.length} người. Bấm bắt đầu khi đủ người!`)
    : 'Đang chờ chủ phòng bắt đầu...';
}

function renderTiles() {
  const g = S.game;
  const curPos = g.players[g.cur].pos;
  BOARD.tiles.forEach((t, i) => {
    const el = $(`tile-${i}`);
    el.classList.toggle('current', i === curPos && !g.winner);
    const s = g.props[i];
    if (!s) return;
    el.classList.toggle('mortgaged', s.mortgaged);
    let flag = el.querySelector('.owner-flag');
    if (s.owner) {
      if (!flag) { flag = document.createElement('div'); flag.className = 'owner-flag'; el.appendChild(flag); }
      flag.style.background = playerById(s.owner).color;
    } else if (flag) flag.remove();
    const bar = el.querySelector('.bar');
    if (bar) {
      bar.innerHTML = s.houses === 5 ? '<span class="hotel"></span>'
        : '<span class="house"></span>'.repeat(s.houses);
    }
  });
}

function animateTokens() {
  const g = S.game;
  g.players.forEach(p => {
    if (shownPos[p.id] === undefined) shownPos[p.id] = p.pos;
    const diff = (p.pos - shownPos[p.id] + 40) % 40;
    if (diff > 12) shownPos[p.id] = p.pos; // nhảy thẳng (vào tù, lùi, ...)
  });
  drawTokens();
  if (animTimer) return;
  animTimer = setInterval(() => {
    let moving = false;
    S.game.players.forEach(p => {
      if (shownPos[p.id] !== p.pos) { shownPos[p.id] = (shownPos[p.id] + 1) % 40; moving = true; }
    });
    drawTokens();
    if (!moving) { clearInterval(animTimer); animTimer = null; }
  }, 130);
}

function drawTokens() {
  document.querySelectorAll('.tokens').forEach(t => { t.innerHTML = ''; });
  S.game.players.forEach(p => {
    if (p.bankrupt) return;
    const box = $(`tile-${shownPos[p.id]}`).querySelector('.tokens');
    const tk = document.createElement('div');
    tk.className = `token${p.id === me.id ? ' me' : ''}`;
    tk.style.background = p.color;
    tk.textContent = p.name[0].toUpperCase();
    tk.title = p.name;
    box.appendChild(tk);
  });
}

function renderPlayers() {
  const g = S.game;
  $('players').innerHTML = g.players.map((p, i) => {
    const m = memberById(p.id);
    const owned = Object.entries(g.props).filter(([, s]) => s.owner === p.id);
    const chips = owned.map(([idx, s]) => {
      const t = BOARD.tiles[idx];
      const c = t.type === 'property' ? BOARD.groups[t.group].color : (t.type === 'airport' ? '#555' : '#9ad');
      return `<span class="chip${s.mortgaged ? ' m' : ''}" title="${esc(t.name)}" style="background:${c}"></span>`;
    }).join('');
    return `<div class="pcard${i === g.cur && !g.winner ? ' active' : ''}${p.bankrupt ? ' bankrupt' : ''}" style="border-color:${p.color}">
      <div class="row"><b>${esc(p.name)}${p.id === me.id ? ' (bạn)' : ''}${p.id === S.hostId ? ' 👑' : ''}</b>
        <span class="money${p.money < 0 ? ' neg' : ''}">${money(p.money)}</span></div>
      <div class="row muted"><span>${p.inJail ? '🚔 Đang ở tù' : '📍 ' + esc(BOARD.tiles[p.pos].name)}${p.jailCards ? ' · 🎫x' + p.jailCards : ''}</span>
        <span>Tài sản: ${money(p.worth)}</span></div>
      ${m && !m.connected ? '<div class="offline">⚠ mất kết nối</div>' : ''}
      <div class="props">${chips}</div></div>`;
  }).join('');
}

function renderCenter() {
  const g = S.game;
  const cur = g.players[g.cur];
  const mine = cur.id === me.id;
  const myP = playerById(me.id);

  // Xúc xắc
  const dice = document.querySelectorAll('.die');
  dice.forEach((d, i) => {
    d.classList.toggle('hidden', i >= g.diceCount);
    d.textContent = DICE[g.dice[i]] || '';
    if (g.seq !== lastSeq && lastSeq !== -1) { d.classList.remove('roll'); void d.offsetWidth; d.classList.add('roll'); }
  });
  lastSeq = g.seq;

  // Thẻ vừa rút
  const cb = $('cardBox');
  if (g.lastCard && g.lastCard.seq !== lastCardSeq) {
    lastCardSeq = g.lastCard.seq;
    cb.innerHTML = `<b>${g.lastCard.deck === 'chance' ? '❓ CƠ HỘI' : '🎁 KHÍ VẬN'} · ${esc(g.lastCard.player)}</b>${esc(g.lastCard.text)}`;
    cb.classList.remove('hidden');
    clearTimeout(renderCenter.cardTimer);
    renderCenter.cardTimer = setTimeout(() => cb.classList.add('hidden'), 6000);
  }

  const A = $('actions');
  const btn = (label, onClick, cls = '', disabled = false) => {
    const b = document.createElement('button');
    b.textContent = label; b.className = cls; b.disabled = disabled;
    b.addEventListener('click', onClick);
    A.appendChild(b);
  };
  A.innerHTML = '';

  if (g.winner) {
    $('turnText').innerHTML = `🏆 ${esc(playerById(g.winner).name)} chiến thắng!`;
    btn('Về trang chủ', () => { socket.emit('leave'); clearSession(); render(); }, 'primary');
    return;
  }

  $('turnText').innerHTML = mine
    ? '<span style="color:var(--accent)">Đến lượt bạn!</span>'
    : `Lượt của <span style="color:${cur.color}">${esc(cur.name)}</span>`;

  if (mine) {
    const ph = g.turn.phase;
    if (cur.money < 0) {
      A.insertAdjacentHTML('beforeend', '<div style="width:100%;text-align:center;color:var(--accent);font-weight:700">Bạn đang nợ! Bấm vào đất của bạn để bán nhà/thế chấp.</div>');
    }
    if (ph === 'roll') {
      if (cur.inJail) {
        btn(`Nộp phạt 50tr`, () => act('payJail'), '', cur.money < 50);
        if (cur.jailCards) btn('Dùng thẻ ra tù', () => act('useJailCard'));
        btn(g.diceCount === 1 ? '🎲 Tung (cầu ra 6)' : '🎲 Tung (cầu đôi)', () => act('roll'), 'primary', cur.money < 0);
      } else {
        const again = g.diceCount === 1 ? '🎲 Tung tiếp (được 6)' : '🎲 Tung tiếp (được đôi)';
        btn(g.turn.doubles ? again : '🎲 Tung xúc xắc', () => act('roll'), 'primary', cur.money < 0);
      }
    } else if (ph === 'buy') {
      const t = BOARD.tiles[g.turn.pendingBuy];
      btn(`Mua ${t.name} (${money(t.price)})`, () => act('buy'), 'gold', cur.money < t.price);
      btn('Bỏ qua', () => act('skip'));
    } else if (ph === 'done') {
      btn('Kết thúc lượt ➜', () => act('endTurn'), 'primary', cur.money < 0);
    }
  } else {
    const m = memberById(cur.id);
    if (m && !m.connected) btn(`Bỏ lượt ${cur.name} (mất kết nối)`, () => act('forceSkip'));
  }
  if (myP && !myP.bankrupt && myP.money < 0) {
    btn('💀 Tuyên bố phá sản', () => { if (confirm('Bạn chắc chắn muốn phá sản?')) act('bankrupt'); });
  }
  if (S.hostId === me.id) {
    btn('Kết thúc ván (tính tài sản)', () => {
      if (confirm('Kết thúc ván ngay? Người có tổng tài sản cao nhất sẽ thắng.')) act('endGame');
    }, 'link');
  }
}

function renderLog() {
  const g = S.game;
  const el = $('log');
  const key = g.log.length + g.log[g.log.length - 1];
  if (key === logKey) return;
  logKey = key;
  el.innerHTML = g.log.map(l => `<div>${esc(l)}</div>`).join('');
  el.scrollTop = el.scrollHeight;
}

function renderChat() {
  const el = $('chat');
  const last = S.chat[S.chat.length - 1];
  const key = S.chat.length + (last ? last.name + last.text : '');
  if (key === chatKey) return;
  chatKey = key;
  el.innerHTML = S.chat.map(c => `<div><b style="color:${c.color}">${esc(c.name)}:</b> ${esc(c.text)}</div>`).join('');
  el.scrollTop = el.scrollHeight;
}

// ---------------- Tile modal ----------------
function openTileModal(i) {
  openTile = i;
  const t = BOARD.tiles[i];
  const g = S.game;
  const s = g.props[i];
  const head = t.type === 'property' ? BOARD.groups[t.group].color : '#1d2a24';
  let html = `<div class="mhead" style="background:${head}">${esc(t.name)}</div><div class="mcontent">`;

  if (t.type === 'property') {
    const labels = ['Tiền thuê', '1 nhà', '2 nhà', '3 nhà', '4 nhà', 'Khách sạn'];
    html += `<div class="muted">Nhóm: ${esc(BOARD.groups[t.group].name)}</div><table>`;
    t.rent.forEach((r, k) => {
      html += `<tr class="${s.owner && s.houses === k ? 'on' : ''}"><td>${labels[k]}</td><td>${money(r)}</td></tr>`;
    });
    html += `</table><div>Giá đất: <b>${money(t.price)}</b> · Xây nhà: <b>${money(t.houseCost)}</b>/căn</div>
      <div class="muted">Sở hữu cả nhóm, chưa xây: tiền thuê x2</div>`;
  } else if (t.type === 'airport') {
    html += `<table>${[25, 50, 100, 200].map((r, k) => `<tr><td>Sở hữu ${k + 1} sân bay</td><td>${money(r)}</td></tr>`).join('')}</table>
      <div>Giá: <b>${money(t.price)}</b></div>`;
  } else if (t.type === 'utility') {
    html += `<p>Sở hữu 1 nhà máy: tiền thuê = 4 × tổng xúc xắc.<br>Sở hữu 2 nhà máy: 10 × tổng xúc xắc.</p><div>Giá: <b>${money(t.price)}</b></div>`;
  } else {
    const desc = {
      start: 'Mỗi lần đi qua hoặc dừng ở đây nhận 200tr.',
      chest: 'Rút một thẻ Khí vận.', chance: 'Rút một thẻ Cơ hội.',
      tax: `Nộp ${money(t.amount || 0)} cho ngân hàng.`,
      jail: 'Chỉ thăm tù nếu đi ngang qua. Ở tù: nộp 50tr, dùng thẻ, hoặc tung ra đôi.',
      parking: 'Nghỉ ngơi, không có gì xảy ra.', gotojail: 'Vào tù ngay lập tức, không được nhận 200tr.',
    };
    html += `<p>${desc[t.type] || ''}</p>`;
  }

  if (s) {
    html += `<div style="margin-top:6px">Giá trị thế chấp: <b>${money(t.price / 2)}</b></div>`;
    const owner = s.owner ? playerById(s.owner) : null;
    html += `<div>Chủ sở hữu: <b style="color:${owner ? owner.color : 'inherit'}">${owner ? esc(owner.name) : 'Chưa có'}</b>${s.mortgaged ? ' · <span style="color:#a00">đang thế chấp</span>' : ''}</div>`;
    if (owner && owner.id === me.id && !g.winner) {
      html += '<div class="mbtns">';
      if (t.type === 'property') {
        html += `<button data-a="build" ${s.houses >= 5 ? 'disabled' : ''}>🏗️ Xây ${s.houses === 4 ? 'khách sạn' : 'nhà'} (${money(t.houseCost)})</button>`;
        html += `<button data-a="sell" ${!s.houses ? 'disabled' : ''}>Bán 1 nhà (+${money(t.houseCost / 2)})</button>`;
      }
      html += s.mortgaged
        ? `<button data-a="unmortgage">Chuộc lại (${money(Math.round(t.price / 2 * 1.1))})</button>`
        : `<button data-a="mortgage">Thế chấp (+${money(t.price / 2)})</button>`;
      html += '</div>';
    }
  }
  html += '<div class="mbtns"><button data-close>Đóng</button></div></div>';
  $('modalBody').innerHTML = html;
  $('modalBody').querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => act(b.dataset.a, { tile: i })));
  $('modalBody').querySelector('[data-close]').addEventListener('click', closeModal);
  $('modal').classList.remove('hidden');
}
function closeModal() { openTile = null; $('modal').classList.add('hidden'); }
$('modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });

// ---------------- Socket ----------------
function rejoin() {
  if (!me) return;
  socket.emit('join', { code: me.code, token: me.token }, res => {
    if (res.error) { toast(res.error); clearSession(); render(); }
  });
}
socket.on('connect', rejoin);
socket.on('state', s => { S = s; render(); });

// ---------------- Home / lobby events ----------------
const params = new URLSearchParams(location.search);
if (params.get('room')) $('codeInput').value = params.get('room').toUpperCase();
if (me && params.get('room') && params.get('room').toUpperCase() !== me.code) clearSession();
$('nameInput').value = localStorage.getItem('ctp_name') || '';

function getName() {
  const n = $('nameInput').value.trim();
  if (!n) { toast('Hãy nhập tên của bạn'); $('nameInput').focus(); return null; }
  localStorage.setItem('ctp_name', n);
  return n;
}
$('createBtn').addEventListener('click', () => {
  const name = getName(); if (!name) return;
  socket.emit('create', { name }, res => { if (res.error) return toast(res.error); saveSession(res); });
});
$('joinBtn').addEventListener('click', () => {
  const name = getName(); if (!name) return;
  const code = $('codeInput').value.trim().toUpperCase();
  if (!code) return toast('Hãy nhập mã phòng');
  socket.emit('join', { code, name }, res => { if (res.error) return toast(res.error); saveSession(res); });
});
$('diceSelect').addEventListener('change', e => {
  socket.emit('settings', { diceCount: Number(e.target.value) }, res => { if (res.error) toast(res.error); });
});
$('startBtn').addEventListener('click', () => socket.emit('start', null, res => { if (res.error) toast(res.error); }));
$('copyBtn').addEventListener('click', () => {
  const link = `${location.origin}${location.pathname}?room=${S.code}`;
  navigator.clipboard?.writeText(link).then(() => toast('Đã sao chép link mời!'), () => prompt('Sao chép link này:', link));
});
$('leaveBtn').addEventListener('click', () => { socket.emit('leave'); clearSession(); render(); });
$('chatForm').addEventListener('submit', e => {
  e.preventDefault();
  const v = $('chatInput').value.trim();
  if (v) socket.emit('chat', v);
  $('chatInput').value = '';
});

fetch('board.json').then(r => r.json()).then(b => { BOARD = b; buildBoard(); render(); });
