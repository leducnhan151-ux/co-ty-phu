/* global io */
const socket = io();
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => `${n < 0 ? '-' : ''}${Math.abs(n).toLocaleString('vi-VN')}tr`;

let BOARD = null;          // { tiles, groups, zodiac, levels }
let S = null;              // trạng thái phòng từ server
let me = JSON.parse(localStorage.getItem('ctp_session') || 'null'); // { code, id, token }
let modal = null;          // { kind: 'tile', i } | { kind: 'bank' }
let board3d = null;        // bàn cờ 3D
let board3dLoading = false;
let lastCardSeq = -1, logKey = '', chatKey = '';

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
  if (board3d) { board3d.renderer.setAnimationLoop(null); board3d.renderer.domElement.remove(); board3d = null; }
  lastCardSeq = -1; logKey = ''; chatKey = '';
}
function act(type, extra = {}) {
  socket.emit('action', { type, ...extra }, res => { if (res && res.error) toast(res.error); });
}
function playerById(id) { return S.game.players.find(p => p.id === id); }
function memberById(id) { return S.members.find(m => m.id === id); }
const zEmoji = (z) => (BOARD.zodiac[z] || BOARD.zodiac[0]).emoji;

// ---------------- 3D ----------------
function ensureBoard3D() {
  if (board3d || board3dLoading) return;
  board3dLoading = true;
  import('./board3d.js').then(({ Board3D }) => {
    try {
      board3d = new Board3D($('three'), BOARD, { onTileClick: i => openModal({ kind: 'tile', i }) });
      if (S && S.game) board3d.update(S.game, me.id);
    } catch (e) {
      console.error(e);
      $('three').innerHTML = '<div class="nogl">Trình duyệt không hỗ trợ đồ họa 3D (WebGL). Hãy thử Chrome/Edge bản mới.</div>';
    }
  }).catch(e => {
    console.error(e);
    $('three').innerHTML = '<div class="nogl">Không tải được bàn cờ 3D. Hãy tải lại trang.</div>';
  }).finally(() => { board3dLoading = false; });
}

// ---------------- Render ----------------
function render() {
  if (!S) return show('home');
  if (!BOARD) return;
  if (!S.game) return renderLobby();
  show('game');
  ensureBoard3D();
  if (board3d) board3d.update(S.game, me.id);
  renderPlayers();
  renderHud();
  renderLog();
  renderChat();
  if (modal) openModal(modal);
}

function renderLobby() {
  show('lobby');
  $('roomCode').textContent = S.code;
  $('memberList').innerHTML = S.members.map(m => `
    <li><span class="dot" style="background:${m.color}"></span><span style="font-size:20px">${zEmoji(m.zodiac)}</span>
    <b>${esc(m.name)}</b>${m.id === S.hostId ? ' 👑' : ''}${m.id === me.id ? ' (bạn)' : ''}
    ${m.connected ? '' : '<span class="offline">mất kết nối</span>'}</li>`).join('');
  $('zodiacGrid').innerHTML = BOARD.zodiac.map((z, i) => {
    const owner = S.members.find(m => m.zodiac === i);
    const mine = owner && owner.id === me.id;
    const taken = owner && !mine;
    return `<button class="zbtn${mine ? ' mine' : ''}" data-z="${i}" ${taken ? 'disabled' : ''}
      title="${esc(z.name)} (${esc(z.animal)})${taken ? ' - ' + esc(owner.name) + ' đã chọn' : ''}">
      <span class="ze">${z.emoji}</span>${esc(z.name)} · ${esc(z.animal)}
      ${taken ? `<span class="ztaken" style="background:${owner.color}"></span>` : ''}</button>`;
  }).join('');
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

function renderPlayers() {
  const g = S.game;
  $('players').innerHTML = g.players.map((p, i) => {
    const m = memberById(p.id);
    const owned = Object.entries(g.props).filter(([, s]) => s.owner === p.id);
    const chips = owned.map(([idx, s]) => {
      const t = BOARD.tiles[idx];
      const c = t.type === 'property' ? BOARD.groups[t.group].color : (t.type === 'airport' ? '#555' : '#9ad');
      const lv = s.houses ? ` - ${BOARD.levels[s.houses]}` : '';
      return `<span class="chip${s.mortgaged ? ' m' : ''}" title="${esc(t.name + lv)}" style="background:${c}"></span>`;
    }).join('');
    return `<div class="pcard${i === g.cur && !g.winner ? ' active' : ''}${p.bankrupt ? ' bankrupt' : ''}" style="border-color:${p.color}">
      <div class="row"><b><span class="pz">${zEmoji(p.zodiac)}</span>${esc(p.name)}${p.id === me.id ? ' (bạn)' : ''}${p.id === S.hostId ? ' 👑' : ''}</b>
        <span class="money${p.money < 0 ? ' neg' : ''}">${money(p.money)}</span></div>
      <div class="row muted"><span>${p.inJail ? '🚔 Đang ở tù' : '📍 ' + esc(BOARD.tiles[p.pos].name)}${p.jailCards ? ' · 🎫x' + p.jailCards : ''}</span>
        <span>Tài sản: ${money(p.worth)}</span></div>
      ${p.loan ? `<div class="row"><span class="loan">🏦 Nợ vay: ${money(p.loan)}</span></div>` : ''}
      ${m && !m.connected ? '<div class="offline">⚠ mất kết nối</div>' : ''}
      <div class="props">${chips}</div></div>`;
  }).join('');
}

function renderHud() {
  const g = S.game;
  const cur = g.players[g.cur];
  const mine = cur.id === me.id;
  const myP = playerById(me.id);

  // Kết quả xúc xắc
  $('diceText').textContent = g.seq
    ? `🎲 ${g.dice.length === 1 ? g.dice[0] : `${g.dice[0]} + ${g.dice[1]} = ${g.dice[0] + g.dice[1]}`}`
    : '';

  // Thẻ vừa rút
  const cb = $('cardBox');
  if (g.lastCard && g.lastCard.seq !== lastCardSeq) {
    const firstLoad = lastCardSeq === -1 && logKey === '';
    lastCardSeq = g.lastCard.seq;
    if (!firstLoad) {
      cb.innerHTML = `<b>${g.lastCard.deck === 'chance' ? '❓ CƠ HỘI' : '🎁 KHÍ VẬN'} · ${esc(g.lastCard.player)}</b>${esc(g.lastCard.text)}`;
      cb.classList.remove('hidden');
      clearTimeout(renderHud.cardTimer);
      renderHud.cardTimer = setTimeout(() => cb.classList.add('hidden'), 5000);
    }
  }

  const A = $('actions');
  A.innerHTML = '';
  const btn = (label, onClick, cls = '', disabled = false) => {
    const b = document.createElement('button');
    b.textContent = label; b.className = cls; b.disabled = disabled;
    b.addEventListener('click', onClick);
    A.appendChild(b);
    return b;
  };
  renderBuildBox(g, cur, mine);

  if (g.winner) {
    $('turnText').innerHTML = `🏆 ${zEmoji(playerById(g.winner).zodiac)} ${esc(playerById(g.winner).name)} chiến thắng!`;
    btn('Về trang chủ', () => { socket.emit('leave'); clearSession(); render(); }, 'primary');
    return;
  }

  $('turnText').innerHTML = mine
    ? `${zEmoji(cur.zodiac)} <span style="color:var(--accent)">Đến lượt bạn!</span>`
    : `${zEmoji(cur.zodiac)} Lượt của <span style="color:${cur.color}">${esc(cur.name)}</span>`;

  if (myP && !myP.bankrupt && myP.money < 0) {
    A.insertAdjacentHTML('beforeend', '<div class="warn">Bạn đang nợ! Bấm vào đất của bạn để hạ cấp nhà/thế chấp, hoặc vay ngân hàng.</div>');
  }
  if (mine) {
    const ph = g.turn.phase;
    if (ph === 'roll') {
      if (cur.inJail) {
        btn('Nộp phạt 50tr', () => act('payJail'), '', cur.money < 50);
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

// Hộp chọn cấp xây (khi vừa mua/dừng ở đất của mình)
function buildOptions(i, p) {
  const t = BOARD.tiles[i], s = S.game.props[i];
  const out = [];
  for (let lv = s.houses + 1; lv <= 5; lv++) {
    const cost = (lv - s.houses) * t.houseCost;
    out.push({ lv, cost, rent: t.rent[lv], ok: p.money >= cost });
  }
  return out;
}
function renderBuildBox(g, cur, mine) {
  const box = $('buildBox');
  const i = g.turn.buildTile;
  if (!mine || g.winner || i == null || g.turn.phase === 'buy') { box.classList.add('hidden'); return; }
  const t = BOARD.tiles[i], s = g.props[i];
  box.innerHTML = `<div class="bt">🏗️ Xây ở ${esc(t.name)} · hiện có: ${BOARD.levels[s.houses]}</div><div class="bl">${
    buildOptions(i, cur).map(o => `<button data-lv="${o.lv}" ${o.ok ? '' : 'disabled'}>
      <b>${BOARD.levels[o.lv]}</b><span>${money(o.cost)} · thuê ${money(o.rent)}</span></button>`).join('')}</div>`;
  box.querySelectorAll('[data-lv]').forEach(b => b.addEventListener('click', () => act('buildTo', { tile: i, level: Number(b.dataset.lv) })));
  box.classList.remove('hidden');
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

// ---------------- Hộp thoại ----------------
function openModal(m) {
  modal = m;
  if (m.kind === 'tile') tileModal(m.i); else bankModal();
  $('modal').classList.remove('hidden');
}
function closeModal() { modal = null; $('modal').classList.add('hidden'); }
$('modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });

function wireModal(handlers = {}) {
  const body = $('modalBody');
  body.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => handlers[b.dataset.a](b)));
  body.querySelector('[data-close]').addEventListener('click', closeModal);
}

function tileModal(i) {
  const t = BOARD.tiles[i];
  const g = S.game;
  const s = g.props[i];
  const head = t.type === 'property' ? BOARD.groups[t.group].color : '#1d2a24';
  let html = `<div class="mhead" style="background:${head}">${esc(t.name)}</div><div class="mcontent">`;

  if (t.type === 'property') {
    html += `<div class="muted">Nhóm: ${esc(BOARD.groups[t.group].name)}</div><table>`;
    t.rent.forEach((r, k) => {
      const label = k === 0 ? 'Đất trống' : BOARD.levels[k];
      html += `<tr class="${s.owner && s.houses === k ? 'on' : ''}"><td>${label}</td><td>thuê ${money(r)}</td></tr>`;
    });
    html += `</table><div>Giá đất: <b>${money(t.price)}</b> · Mỗi cấp xây: <b>${money(t.houseCost)}</b></div>
      <div class="muted">Sở hữu cả nhóm màu, chưa xây: tiền thuê x2</div>`;
  } else if (t.type === 'airport') {
    html += `<table>${[25, 50, 100, 200].map((r, k) => `<tr><td>Sở hữu ${k + 1} sân bay</td><td>${money(r)}</td></tr>`).join('')}</table>
      <div>Giá: <b>${money(t.price)}</b></div>`;
  } else if (t.type === 'utility') {
    html += `<p>Sở hữu 1 nhà máy: tiền thuê = 4 × tổng xúc xắc.<br>Sở hữu 2 nhà máy: 10 × tổng xúc xắc.</p><div>Giá: <b>${money(t.price)}</b></div>`;
  } else {
    const desc = {
      start: 'Mỗi lần đi qua hoặc dừng ở đây nhận 200tr (người đang vay ngân hàng trả lãi 10% tại đây).',
      chest: 'Rút một thẻ Khí vận.', chance: 'Rút một thẻ Cơ hội.',
      tax: `Nộp ${money(t.amount || 0)} cho ngân hàng.`,
      jail: 'Chỉ thăm tù nếu đi ngang qua. Ở tù: nộp 50tr, dùng thẻ, hoặc tung ra đôi (1 xúc xắc: ra 6).',
      parking: 'Nghỉ ngơi, không có gì xảy ra.', gotojail: 'Vào tù ngay lập tức, không được nhận 200tr.',
    };
    html += `<p>${desc[t.type] || ''}</p>`;
  }

  if (s) {
    const owner = s.owner ? playerById(s.owner) : null;
    html += `<div style="margin-top:6px">Chủ sở hữu: <b style="color:${owner ? owner.color : 'inherit'}">${owner ? zEmoji(owner.zodiac) + ' ' + esc(owner.name) : 'Chưa có'}</b>${s.mortgaged ? ' · <span style="color:#a00">đang thế chấp</span>' : ''}</div>`;
    if (t.type === 'property' && s.houses) html += `<div>Công trình: <b>${BOARD.levels[s.houses]}</b></div>`;
    html += `<div class="muted">Giá trị thế chấp: ${money(t.price / 2)}</div>`;
    if (owner && owner.id === me.id && !g.winner) {
      html += '<div class="mbtns">';
      if (t.type === 'property' && g.turn.buildTile === i && playerById(me.id) === g.players[g.cur]) {
        buildOptions(i, owner).forEach(o => {
          html += `<button data-a="build" data-lv="${o.lv}" ${o.ok ? '' : 'disabled'}>🏗️ ${BOARD.levels[o.lv]} (${money(o.cost)})</button>`;
        });
      }
      if (t.type === 'property') {
        html += `<button data-a="sell" ${!s.houses ? 'disabled' : ''}>Hạ 1 cấp (+${money(t.houseCost / 2)})</button>`;
      }
      html += s.mortgaged
        ? `<button data-a="unmortgage">Chuộc lại (${money(Math.round(t.price / 2 * 1.1))})</button>`
        : `<button data-a="mortgage" ${s.houses ? 'disabled title="Hạ hết công trình trước"' : ''}>Thế chấp (+${money(t.price / 2)})</button>`;
      html += '</div>';
    }
  }
  html += '<div class="mbtns"><button data-close>Đóng</button></div></div>';
  $('modalBody').innerHTML = html;
  wireModal({
    build: b => act('buildTo', { tile: i, level: Number(b.dataset.lv) }),
    sell: () => act('sell', { tile: i }),
    mortgage: () => act('mortgage', { tile: i }),
    unmortgage: () => act('unmortgage', { tile: i }),
  });
}

function bankModal() {
  const g = S.game;
  const p = playerById(me.id);
  if (!p) return;
  const prev = $('bankAmount') ? $('bankAmount').value : '';
  const myTurn = g.players[g.cur].id === me.id && !g.winner;
  const canBorrow = !p.bankrupt && !g.winner && (myTurn || p.money < 0) && p.maxBorrow > 0;
  const canRepay = myTurn && p.loan > 0 && p.money > 0;
  const html = `<div class="mhead" style="background:#1f4fb5">🏦 Ngân hàng</div><div class="mcontent">
    <div class="bankstat">
      <span>Tiền mặt</span><b>${money(p.money)}</b>
      <span>Đang nợ vay</span><b style="color:var(--accent)">${money(p.loan)}</b>
      <span>Có thể vay thêm</span><b>${money(p.maxBorrow)}</b>
      <span>Lãi lần qua Xuất phát tới</span><b>${money(Math.ceil(p.loan * 0.1))}</b>
    </div>
    <div class="muted">Vay tối đa 50% tài sản ròng. Mỗi lần đi qua Xuất phát trả lãi 10% khoản vay.
      Vay được trong lượt của mình (hoặc khi đang nợ). Phá sản khi còn nợ vay thì đất về ngân hàng.</div>
    <label>Số tiền (tr)<input id="bankAmount" type="number" min="1" step="10" value="${esc(prev)}" placeholder="VD: 200"></label>
    <div class="quick">${[100, 200, 500].map(v => `<button data-a="q" data-v="${v}">${v}</button>`).join('')}
      <button data-a="q" data-v="max">Tối đa vay</button><button data-a="q" data-v="all">Trả hết</button></div>
    <div class="mbtns">
      <button class="gold" data-a="borrow" ${canBorrow ? '' : 'disabled'}>Vay</button>
      <button class="primary" data-a="repay" ${canRepay ? '' : 'disabled'}>Trả nợ</button>
    </div>
    ${!myTurn && p.money >= 0 ? '<div class="muted" style="margin-top:6px">Chờ đến lượt bạn để vay hoặc trả nợ.</div>' : ''}
    <div class="mbtns"><button data-close>Đóng</button></div></div>`;
  $('modalBody').innerHTML = html;
  const amount = () => Math.floor(Number($('bankAmount').value));
  wireModal({
    q: b => {
      const v = b.dataset.v;
      $('bankAmount').value = v === 'max' ? p.maxBorrow : v === 'all' ? Math.min(p.loan, Math.max(0, p.money)) : v;
    },
    borrow: () => act('borrow', { amount: amount() }),
    repay: () => act('repay', { amount: amount() }),
  });
}

// ---------------- Socket ----------------
function rejoin() {
  if (!me) return;
  socket.emit('join', { code: me.code, token: me.token }, res => {
    if (res.error) { toast(res.error); clearSession(); render(); }
  });
}
socket.on('connect', rejoin);
socket.on('state', s => { S = s; render(); });

// ---------------- Sự kiện giao diện ----------------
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
$('zodiacGrid').addEventListener('click', e => {
  const b = e.target.closest('[data-z]');
  if (b) socket.emit('pickZodiac', { zodiac: Number(b.dataset.z) }, res => { if (res.error) toast(res.error); });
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
$('viewBtn').addEventListener('click', () => board3d && board3d.resetView());
$('bankBtn').addEventListener('click', () => openModal({ kind: 'bank' }));
$('chatForm').addEventListener('submit', e => {
  e.preventDefault();
  const v = $('chatInput').value.trim();
  if (v) socket.emit('chat', v);
  $('chatInput').value = '';
});

fetch('board.json').then(r => r.json()).then(b => { BOARD = b; render(); });
