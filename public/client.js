/* global io */
import { setupInstall, installSteps } from './install.js';
import { play, toggleSfx, toggleMusic, soundState } from './sound.js';
import { fireworks } from './fx.js';
import { breakdown, noteURL } from './money.js';
import { toast, toastErr, fieldErr, busy, setSwitch, ask, say, calm, enterLayer, leaveLayer } from './ui.js';

const socket = io();
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => `${n < 0 ? '-' : ''}${Math.abs(n).toLocaleString('vi-VN')}tr`;
const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

let BOARD = null;          // { tiles, groups, zodiac, levels, events, emotes }
let S = null;              // trạng thái phòng từ server
let prevGame = null;       // trạng thái ván lần trước (để phát âm thanh/hiệu ứng)
let brightness = +localStorage.getItem('ctp_bright') || 100;
let me = JSON.parse(localStorage.getItem('ctp_session') || 'null'); // { code, id, token }
let modal = null;          // { kind: 'tile'|'bank'|'trade'|'stats', ... }
let board3d = null;
let board3dLoading = false;
let lastCardSeq = -1, logKey = '', chatKey = '';
let turnDeadline = null, turnTotal = 1, auctionDeadline = null, autoEndDeadline = null, spinDeadline = null, wheelDeadline = null, stateAt = 0;
let shownWinner = null, turnSaid = '';
let olyOpen = false, quizDeadline = null, quizKey = '', quizTimer = null, quizLastSeen = '', quizSent = '';

// ---------------- Helpers ----------------
let curScreen = null;
let homeStop = null, homeTimer = 0;
// Cảnh 3D màn đầu vào: chỉ chạy khi đang ở màn này (chờ một chút để người đang vào lại ván không phải tải thừa)
function home3d(on) {
  clearTimeout(homeTimer);
  if (!on) { if (homeStop) homeStop(); homeStop = null; return; }
  if (homeStop || !BOARD || !BOARD.boards) return;
  homeTimer = setTimeout(() => import('./home3d.js').then(m => {
    if (homeStop || curScreen !== 'home') return;
    homeStop = m.startHome($('home3d'), BOARD); $('home3d').classList.add('on');
  }).catch(e => console.warn('Không dựng được cảnh 3D màn đầu vào', e)), me ? 1500 : 60);
}
const QUICK = [
  ['🎲', 'Tung xúc xắc, đi theo tổng', 'Tung đôi được đi tiếp, đôi 3 lần liền thì vào tù. Qua ô Bắt đầu nhận 200tr.'],
  ['🏠', 'Dừng ô trống: mua đất, xây nhà', 'Mua xong được xây luôn tới Nhà phố. Mỗi lần quay lại ô của mình được lên thêm 1 cấp.'],
  ['💸', 'Dừng ô người khác: trả tiền thuê', 'Trả xong có thể mua lại ô đó với giá gấp đôi, trừ khi đã là Khách sạn.'],
  ['🏆', 'Thắng khi gom đủ', 'Trọn 3 nhóm màu, hoặc trọn 1 cạnh bàn, hoặc là người cuối cùng chưa phá sản.'],
  ['🏦', 'Hết tiền thì xoay', 'Hạ cấp nhà, thế chấp đất, vay ngân hàng hoặc vay bạn. Vẫn thiếu thì phá sản.'],
];
function quickRules() {
  modal = { kind: 'quick' }; $('modalBody').classList.remove('wideModal');
  $('modalBody').innerHTML = `<div class="mhead" style="background:var(--brand)">⚡ Luật nhanh 30 giây</div><div class="mcontent"><ol class="qrules">${QUICK.map(([i, t, d]) => `<li><i>${i}</i><div><b>${t}</b><span>${d}</span></div></li>`).join('')}</ol>
    <p class="muted">Tới lượt bạn, game luôn hiện nút để bấm. Luật đầy đủ nằm ở mục 📖 Luật chơi trong ván.</p><div class="mbtns"><button class="primary" data-close>Đã hiểu</button></div></div>`;
  wireModal(); revealModal();
}
function show(screen) {
  ['home', 'lobby', 'game'].forEach(s => $(s).classList.toggle('hidden', s !== screen));
  if (screen !== curScreen) { curScreen = screen; scrollTo(0, 0); if (modal && modal.kind === 'quick') closeModal(); }   // đổi màn (vd. vào ván trên điện thoại): về đầu trang để thấy bàn cờ
  home3d(screen === 'home');
}
function saveSession(res) {
  me = { code: res.code, id: res.id, token: res.token };
  localStorage.setItem('ctp_session', JSON.stringify(me));
  history.replaceState(null, '', `?room=${res.code}`);
}
function clearSession() {
  yt.seq = 0; yt.off = 0; yt.form = false; yt.seen = false; $('ytFrame').replaceChildren();
  me = null; S = null;
  localStorage.removeItem('ctp_session'); localStorage.removeItem('ctp_save');
  history.replaceState(null, '', location.pathname);
  resetGameView();
}
// Xoá bàn 3D và các trạng thái hiển thị của ván (khi rời phòng hoặc khi chủ phòng mở ván mới)
function resetGameView() {
  prevGame = null; shownWinner = null;
  if (board3d) { board3d.renderer.setAnimationLoop(null); board3d.renderer.domElement.remove(); board3d = null; }
  lastCardSeq = -1; logKey = ''; logSeen = null; turnSaid = ''; actionsKey = '';
  wheelUI.seq = null; wheelUI.target = null; wheelUI.done = false; newsSeen = null; newsQueue.length = 0; xdUI.key = ''; xdUI.seq = null;
  $('wheelBox').classList.add('hidden'); if ($('xdBox')) $('xdBox').classList.add('hidden');
  if (modal) closeModal();
  if ($('askBox').open) $('askBox').close('');
  hideCard(); $('setBox').className = 'hidden'; $('debtBox').classList.add('hidden');
  document.querySelectorAll('canvas.fxCanvas').forEach(c => c.remove());
}
function act(type, extra = {}) {
  socket.emit('action', { type, ...extra }, res => { if (res && res.error) toastErr(res.error); });
}
function playerById(id) { return S.game.players.find(p => p.id === id); }
function memberById(id) { return S.members.find(m => m.id === id); }
const zEmoji = (z) => (BOARD.zodiac[z] || BOARD.zodiac[0]).emoji;
// tượng con giáp 3D (chưa tải xong hoặc máy không có 3D thì dùng emoji)
const zPic = (z, cls) => { const u = bp.thumbs && bp.thumbs.figureThumb(z); return u ? `<img class="${cls}" src="${u}" alt="">` : `<span class="${cls}">${zEmoji(z)}</span>`; };
const pName = (p) => `${zEmoji(p.zodiac)} ${esc(p.name)}`;
// màu tên người chơi đậm lại cho nền sáng, nhạt lên cho nền tối (vàng trên kem, xanh trên xanh đậm đều khó đọc)
const INK = { '#e53935': ['#b3261e', '#ff9c96'], '#1e88e5': ['#125ea8', '#8fcbff'], '#43a047': ['#24702a', '#9be3a0'], '#fdd835': ['#7a5c00', '#ffe066'], '#8e24aa': ['#7b1c95', '#e5a6f5'] };
const inkP = (col, dark = 0) => (INK[col] || [col, col])[dark];
const isMyTurn = () => S && S.game && S.game.players[S.game.cur].id === me.id && !S.game.winner;
const tileColor = (t) => (t.type === 'property' ? BOARD.groups[t.group].color : t.type === 'airport' ? '#555' : '#9ad');

// Bàn cờ theo số ô của ván (40/60): đổi dữ liệu ô; bàn 3D cũ khác cỡ thì dựng lại
function useBoardSize(n) {
  if (!BOARD || !BOARD.boards || !BOARD.boards[n] || BOARD.size === n) return;
  Object.assign(BOARD, BOARD.boards[n]);
  if (board3d) { board3d.renderer.setAnimationLoop(null); board3d.renderer.domElement.remove(); board3d = null; }
}

// ---------------- 3D ----------------
function ensureBoard3D() {
  if (board3d || board3dLoading) return;
  board3dLoading = true;
  import('./board3d.js').then(({ Board3D }) => {
    try {
      board3d = new Board3D($('three'), BOARD, { onTileClick: onTileClick, onStep: () => play('step'), onSfx: name => play(name) });
      board3d.setBrightness(brightness / 100);
      setSwitch($('followBtn'), board3d.follow);
      if (S && S.game) { board3d.setSeason(S.game.season); board3d.update(S.game, me.id); board3d.setEventFx(S.game.winner ? null : S.game.event); updatePickable(); syncPicking(); }
    } catch (e) {
      console.error(e);
      $('three').innerHTML = '<div class="nogl">Trình duyệt không hỗ trợ đồ họa 3D (WebGL). Hãy thử Chrome/Edge bản mới.</div>';
    }
  }).catch(e => {
    console.error(e);
    $('three').innerHTML = '<div class="nogl">Không tải được bàn cờ 3D. Hãy tải lại trang.</div>';
  }).finally(() => { board3dLoading = false; });
}

function onTileClick(i, from) {
  const g = S && S.game;
  if (g && isMyTurn()) {
    const pd = g.turn.pending;
    const p = pd && ['travel', 'freeBuild', 'blackout'].includes(pd.kind) && pickableTiles();
    if (p && p.tiles.includes(i)) { if (from) closeModal(); pickTile(i); return; }   // chỉ đánh dấu; bấm nút trong bảng mới đi
  }
  const o = g && g.raise[me.id] && g.raise[me.id].opts.find(x => x.tile === i);
  if (o) {
    ask(`${o.act === 'sell' ? `Hạ cấp ${lvName(i, g.props[i].houses)} ở` : 'Thế chấp'} ${BOARD.tiles[i].name}, nhận ${money(o.gain)}?`, o.act === 'sell' ? 'Hạ cấp' : 'Thế chấp').then(ok => {
      const r = S && S.game && S.game.raise[me.id], now = r && r.opts.find(x => x.tile === i);
      if (ok && now && now.act === o.act) act(o.act, { tile: i });   // trong lúc hỏi có thể đã hết nợ hoặc ô đã đổi
    });
    return;
  }
  openModal({ kind: 'tile', i, from });
}

// Ô chọn được trên bàn: { tiles, labels }. Có labels thì các ô khác tối đi
function pickableTiles() {
  const g = S && S.game;
  if (!g || g.winner) return null;
  const pd = g.turn.pending;
  if (isMyTurn() && pd) {
    if (pd.kind === 'travel') return { tiles: BOARD.tiles.map((_, i) => i).filter(i => i !== pd.tile) };
    if (pd.kind === 'freeBuild') return { tiles: freeBuildTiles(), labels: Object.fromEntries(freeBuildTiles().map(i => [i, '⬆ ' + lvName(i, g.props[i].houses + 1)])) };
    if (pd.kind === 'blackout') return { tiles: g.pickTiles, labels: Object.fromEntries(g.pickTiles.map(i => [i, rentText(i)])) };
  }
  const r = g.raise[me.id];
  if (r && r.opts.length) return { tiles: r.opts.map(o => o.tile), labels: Object.fromEntries(r.opts.map(o => [o.tile, `+${money(o.gain)}`])) };
  return null;
}
function updatePickable() { const p = pickableTiles(); if (board3d) board3d.setPickable(p && p.tiles, p && p.labels); }
const rentText = i => (BOARD.tiles[i].type === 'utility' ? `thuê ×${S.game.rents[i]}` : `thuê ${money(S.game.rents[i] || 0)}`);
const rentRank = i => S.game.rents[i] * (BOARD.tiles[i].type === 'utility' ? 7 : 1);   // công ty: tính theo tổng xúc xắc trung bình
function freeBuildTiles() { return S.game.pickTiles || []; }
function myCities() {
  return Object.keys(S.game.props).map(Number).filter(i => S.game.props[i].owner === me.id && BOARD.tiles[i].type === 'property');
}

// ---------------- Âm thanh & hiệu ứng theo thay đổi trạng thái ----------------
function reactToChanges(prev, g) {
  if (!prev) return;
  if (g.seq !== prev.seq) play('dice');
  if (g.spinMsLeft != null && prev.spinMsLeft == null) play('dice');
  if (g.lastCard && (!prev.lastCard || g.lastCard.seq !== prev.lastCard.seq)) play('card');
  const houses = x => Object.values(x.props).reduce((a, s) => a + s.houses, 0);
  if (houses(g) > houses(prev)) setTimeout(() => play('build'), 300);
  if (g.players.some(p => p.inJail && !prev.players.find(q => q.id === p.id)?.inJail)) setTimeout(() => play('jail'), 600);
  const mine = g.players.find(p => p.id === me.id), was = prev.players.find(p => p.id === me.id);
  if (mine && was && mine.money !== was.money) setTimeout(() => play(mine.money > was.money ? 'coin' : 'pay'), 700);
  if (g.players[g.cur].id === me.id && prev.players[prev.cur].id !== me.id && !g.winner) play('turn');
  if (g.auction && !prev.auction) play('hammer');
  else if (g.auction && prev.auction && g.auction.bid !== prev.auction.bid) play('bid');
  else if (!g.auction && prev.auction) play('hammer');
  if (g.trade && (!prev.trade || prev.trade.id !== g.trade.id)) play('trade');
  if (g.round !== prev.round && g.event) play('event');
}

function celebrate(g) {
  if (!g.winner || shownWinner === g.winner) return;
  shownWinner = g.winner;
  if (prevGame) { play('win'); calm.matches || fireworks(); }
  setTimeout(() => S && S.game && S.game.winner && openModal({ kind: 'end' }), prevGame ? 1500 : 0);
}

// ---------------- Render ----------------
function render() {
  if (!S) return show('home');
  if (!BOARD) return;
  if (!S.game) {
    if (board3d || prevGame) resetGameView();
    return renderLobby();
  }
  show('game');
  useBoardSize(S.game.settings.boardSize || 40);
  ensureBoard3D();
  if (board3d) { board3d.update(S.game, me.id); board3d.setEventFx(S.game.winner ? null : S.game.event); }
  if (board3d) board3d.setSeason(S.game.season);
  showSeason(S.game);
  processNews(S.game);
  updatePickable();
  renderPlayers();
  renderHud(); syncPicking();   // sau khi nút lượt đã đổi, để đo đúng chỗ trống
  renderLog();
  renderYt();
  renderChat();
  if (modal && !['trade', 'donate', 'credit'].includes(modal.kind)) openModal(modal);
  celebrate(S.game);
}

function renderLobby() {
  show('lobby');
  renderYt();
  $('roomCode').textContent = S.code;
  // bục đứng: mỗi người 1 tượng con giáp 3D, ghế trống bấm để chép link mời
  $('memberList').innerHTML = S.members.map(m => `<li style="--c:${m.color}"${m.connected ? '' : ' class="off"'}>
    ${zPic(m.zodiac, 'zs')}<i class="podium"></i>
    <b>${m.id === S.hostId ? '👑 ' : ''}${esc(m.name)}</b><small>${m.connected ? (m.id === me.id ? 'Bạn' : 'Đã vào') : 'mất kết nối'}</small></li>`).join('')
    + '<li class="empty"><button type="button" class="seat" aria-label="Mời bạn vào ghế trống"><span class="zs">＋</span><i class="podium"></i><b>Mời bạn</b></button></li>'.repeat(Math.max(0, 5 - S.members.length));
  document.querySelectorAll('#memberList .seat').forEach(b => b.addEventListener('click', () => $('copyBtn').click()));
  loadThumbs();
  $('zodiacGrid').innerHTML = BOARD.zodiac.map((z, i) => {
    const owner = S.members.find(m => m.zodiac === i);
    const mine = owner && owner.id === me.id;
    const taken = owner && !mine;
    return `<button class="zbtn${mine ? ' mine' : ''}" data-z="${i}" ${taken ? 'disabled' : ''}
      aria-pressed="${!!mine}" title="${esc(z.name)} (${esc(z.animal)})${taken ? ' - ' + esc(owner.name) + ' đã chọn' : ''}">
      ${zPic(i, 'zp')}<b>${esc(z.name)}</b>
      ${taken ? `<span class="ztaken" style="background:${owner.color}"></span>` : ''}</button>`;
  }).join('');
  const isHost = S.hostId === me.id;
  const st = S.settings;
  document.querySelectorAll('[data-set]').forEach(el => {
    const k = el.dataset.set;
    el.disabled = !isHost;
    if (k === 'limit') el.value = st.limitRounds ? `r${st.limitRounds}` : st.limitMinutes ? `m${st.limitMinutes}` : '0';
    else if (el.type === 'checkbox') el.checked = !!st[k];
    else el.value = String(st[k]);
  });
  const meM = S.members.find(m => m.id === me.id);
  $('myZodiac').textContent = meM ? `: ${BOARD.zodiac[meM.zodiac].name}` : '';
  const nOn = document.querySelectorAll('#settingsBox input:checked').length;
  $('settingsSum').textContent = `${nOn} luật bật · ${st.diceCount} xúc xắc · ${st.turnSeconds ? st.turnSeconds + ' giây/lượt' : 'không tính giờ'}`;
  $('settingsNote').textContent = $('settingsBox').open ? 'Thu gọn' : isHost ? 'Chỉnh' : 'Xem';
  document.querySelectorAll('#sizePick button').forEach(b => { const on = +b.dataset.size === (st.boardSize || 40); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.disabled = !isHost; });
  $('sizeNote').textContent = isHost ? '' : '(chủ phòng chọn)';
  $('startBtn').classList.toggle('hidden', !isHost);
  $('startBtn').disabled = S.members.length < 2;
  $('startBtn').textContent = S.members.length < 2 ? 'Cần thêm 1 người' : `Bắt đầu ván · ${S.members.length} người`;
  $('waitText').classList.toggle('hidden', isHost);
  $('waitText').textContent = 'Đang chờ chủ phòng bắt đầu…';
}

function renderPlayers() {
  const g = S.game;
  $('players').innerHTML = g.players.map((p, i) => {
    const m = memberById(p.id);
    const owned = Object.entries(g.props).filter(([, s]) => s.owner === p.id);
    const chips = owned.map(([idx, s]) => {
      const t = BOARD.tiles[idx];
      const lv = (s.houses ? ` - ${lvName(idx, s.houses)}` : '') + (isPledged(idx) ? ' · 🔒 cầm cố NH' : '');
      return `<span class="chip${s.mortgaged ? ' m' : ''}" title="${esc(t.name + lv)}" style="background:${tileColor(t)}"></span>`;
    }).join('');
    return `<div class="pcard${i === g.cur && !g.winner ? ' active' : ''}${p.bankrupt ? ' bankrupt' : ''}" style="border-color:${p.color}">
      <div class="row"><b><span class="pz">${zEmoji(p.zodiac)}</span>${esc(p.name)}${p.id === me.id ? ' (bạn)' : ''}${p.id === S.hostId ? ' 👑' : ''}</b>
        <span class="money${p.money < 0 ? ' neg' : ''}">${money(p.money)}</span></div>
      <div class="row muted"><span>${p.inJail ? (p.jailLock ? `🚔 Tù Olympia ${p.jailTurns}/${p.jailLock} lượt` : '🚔 Đang ở tù') : '📍 ' + esc(BOARD.tiles[p.pos].name)}${p.jailCards ? ' · 🎫x' + p.jailCards : ''}${p.heldCards.map(h => ` <span class="held ${h.deck}" title="Thẻ ${h.deck === 'chance' ? 'Cơ hội' : 'Khí vận'} để dành (úp), tự mở sau ${h.turnsLeft} lượt">🂠</span>`).join('')}</span>
        <span>Tài sản: ${money(p.worth)}</span></div>
      ${ringText(p)}
      ${g.nearWin.filter(n => n.player === p.id).map(n => `<div class="nearTag">⚠️ ${nearText(n)}</div>`).join('')}
      ${p.badges.length ? `<div class="badges" title="Huy hiệu">${p.badges.map(k => `<span title="${esc(BOARD.badges[k].name)}: ${esc(BOARD.badges[k].desc)}">${BOARD.badges[k].icon}</span>`).join('')}</div>` : ''}
      ${!p.bankrupt && p.money > 0 ? `<div class="notes" title="Tiền mặt: ${money(p.money)}">${breakdown(p.money).map(n =>
        `<span class="note"><img src="${noteURL(n.v)}" alt="${n.v}">${n.n > 1 ? `<b>×${n.n}</b>` : ''}</span>`).join('')}</div>` : ''}
      ${p.loan ? `<div class="row"><span class="loan">🏦 Nợ ngân hàng ${money(p.loan)}${p.bankLoans && p.bankLoans.length ? ` · hạn vòng ${Math.min(...p.bankLoans.map(l => l.due))}` : ''}</span></div>` : ''}
      ${g.credits.filter(c => c.borrower === p.id).map(c => `<div class="row"><span class="loan">🤲 Nợ ${esc(playerById(c.lender).name)} ${money(c.owed)} · hạn vòng ${c.dueRound}</span></div>${c.collector ? `<div class="row"><span class="collector">${collectorTag(c.collector)}</span></div>` : ''}`).join('')}
      ${p.flat ? '<div class="row"><span class="loan">🫓 Bị xúc xắc khổng lồ đè bẹp, mất 1 lượt</span></div>' : ''}
      ${m && !m.connected ? '<div class="offline">⚠ mất kết nối</div>' : ''}
      <div class="props">${chips}</div></div>`;
  }).join('');
}

const collectorTag = k => { const w = BOARD.collectors[k.who]; return `${w.icon} ${esc(w.name)} đang theo đòi · thu ${money(k.per)}/vòng · còn ${k.roundsLeft} vòng`; };

// Đang ở vòng trong (bàn 60): còn mấy ô nữa hết vòng, có quyền ra chưa
const ringText = p => { const r = p.route, tag = t => `<div class="ringTag">${t}</div>`; return !r || p.inJail ? '' : r.k < 0 ? tag('🔄 Lượt sau vào vòng trong') : r.out ? tag('🚪 Đã đổ đôi, được ra ở cửa tới') : tag(`🔄 Vòng trong ${r.n}/20 ô${S.game.diceCount === 1 ? '' : ' · đổ đôi để ra sớm'}`); };
const SIDE = ['dưới', 'trái', 'trên', 'phải'];
const nearText = n => (n.why === 'groups' ? 'Có 2 bộ màu, thêm 1 bộ là thắng' : `Thiếu ${esc(BOARD.tiles[n.tile].name)} là đủ cạnh ${SIDE[n.side]}, thắng ngay`);

// Bảng thiếu tiền: cần trả bao nhiêu, bán được tối đa bao nhiêu; các ô bán được có nhãn trên bàn
function renderDebt(g, myP) {
  const box = $('debtBox'), r = myP && g.raise[myP.id];
  box.classList.toggle('hidden', !r);
  if (!r) return;
  const need = -myP.money, ok = r.max >= need;
  const html = `<div class="dbHead">⚠️ Bạn đang thiếu tiền</div>
    <div class="dbNums"><div><small>Cần trả</small><b>${money(need)}</b></div><div><small>Bán hết được</small><b>${money(r.max)}</b></div>
      <div><small>${ok ? 'Còn dư' : 'Vẫn thiếu'}</small><b class="${ok ? 'ok' : 'no'}">${money(Math.abs(r.max - need))}</b></div></div>
    <div class="dbNote">${r.opts.length ? 'Bấm ô sáng trên bàn để tự chọn chỗ bán.' : 'Không còn ô nào bán được.'}${g.settings.turnSeconds && isMyTurn() ? ' Hết giờ mà còn nợ là phá sản!' : ''}</div>
    <div class="dbBtns">${ok ? '<button class="primary" data-d="auto">⚡ Bán tự động vừa đủ</button>' : ''}<button data-d="bank"${ok ? '' : ' class="gold wide"'}>🏦 Vay</button><button class="ghostRed" data-d="broke">💀 Phá sản</button></div>`;
  if (renderDebt.html === html && box.childElementCount) return;
  renderDebt.html = html; box.innerHTML = html;
  box.querySelector('[data-d=auto]')?.addEventListener('click', () => act('raiseAuto'));
  box.querySelector('[data-d=bank]').addEventListener('click', () => openModal({ kind: 'bank' }));
  box.querySelector('[data-d=broke]').addEventListener('click', () => { ask('Bạn chắc chắn muốn phá sản?', 'Phá sản').then(ok => { if (ok && S && S.game && S.game.raise[me.id]) act('bankrupt'); }); });
}

function hideCard() { clearTimeout(renderHud.cardTimer); $('cardBox').classList.add('hidden'); $('stage').classList.remove('cardOn'); }
$('cardBox').addEventListener('click', hideCard);
function renderHud() {
  const g = S.game;
  const cur = g.players[g.cur];
  const mine = cur.id === me.id;
  const myP = playerById(me.id);

  // Đồng hồ (đếm ngược phía máy khách)
  stateAt = performance.now();
  turnDeadline = g.turnMsLeft != null && !g.winner ? stateAt + g.turnMsLeft : null;
  turnTotal = (g.settings.turnSeconds || 60) * 1000;
  auctionDeadline = g.auction ? stateAt + g.auction.msLeft : null;
  autoEndDeadline = g.autoEndMsLeft != null ? stateAt + g.autoEndMsLeft : null;
  spinDeadline = g.spinMsLeft != null ? stateAt + g.spinMsLeft : null;
  wheelDeadline = g.wheel && g.wheel.msLeft != null ? stateAt + g.wheel.msLeft : null;
  quizDeadline = g.quiz ? stateAt + g.quiz.msLeft : null;
  renderQuiz(g);
  tickClocks();

  $('diceText').textContent = g.seq
    ? `🎲 ${g.dice.length === 1 ? g.dice[0] : `${g.dice[0]} + ${g.dice[1]} = ${g.dice[0] + g.dice[1]}`}`
    : '';
  const ev = g.event;
  $('eventText').classList.toggle('hidden', !ev);
  // sự kiện mới hiện đầy đủ 4 giây rồi thu gọn còn biểu tượng; bấm để xem lại
  const evKey = ev ? `${ev.key}:${ev.round}:${ev.group || ''}` : null;
  if (ev && evKey !== eventKey) {
    eventKey = evKey;
    $('eventText').innerHTML = `<span class="evIcon">${ev.icon}</span><span class="evBody"> <b>${esc(ev.name)}</b>: ${esc(ev.text)}</span>`;
    $('eventText').title = `${ev.name}: ${ev.text}`; $('eventText').setAttribute('aria-label', `Sự kiện: ${ev.name}: ${ev.text}`);
    expandEvent();
  }
  $('endGameBtn').classList.toggle('hidden', S.hostId !== me.id || !!g.winner);

  // Thẻ vừa rút
  const cb = $('cardBox');
  if (g.lastCard && g.lastCard.seq !== lastCardSeq) {
    const firstLoad = lastCardSeq === -1 && logKey === '';
    lastCardSeq = g.lastCard.seq;
    if (!firstLoad) {
      const c = g.lastCard;
      cb.className = c.deck === 'chance' ? 'chance' : 'chest';
      cb.innerHTML = `<div class="ctop"><i>${c.deck === 'chance' ? 'Cơ Hội' : 'Khí Vận'}</i><span>${String(c.no || '').padStart(2, '0')}</span></div>
        <div class="cbody"><div class="ctext">${esc(c.text)}</div><div class="cart">${c.icon || (c.deck === 'chance' ? '❓' : '🎁')}</div></div>
        <div class="cwho"><span>${esc(c.player)} rút thẻ</span><span>Chạm để đóng ✕</span></div>`;
      clearTimeout(renderHud.cardTimer);
      cb.classList.add('hidden'); $('stage').classList.add('cardOn');   // bảng mua đợi đọc thẻ xong
      if (board3d) board3d.showCard(c);
      // Thẻ 3D bay ra và lật mặt trước, rồi mới hiện hộp chữ để đọc cho rõ
      renderHud.cardTimer = setTimeout(() => {
        cb.classList.remove('hidden');
        renderHud.cardTimer = setTimeout(hideCard, $('stage').classList.contains('picking') ? 2200 : 4500);   // đang phải chọn ô thì trả bàn cờ sớm
      }, board3d ? 1400 : 0);
    }
  }

  renderAuction(g);
  renderTrade(g);
  renderCredit(g);
  renderBuildBox(g, cur, mine);
  renderPickBox(g, cur, mine);
  renderDebt(g, myP);
  renderWheel(g);
  renderXd(g);
  renderPot(g);
  $('tradeBtn').disabled = !(mine && ['roll', 'done'].includes(g.turn.phase) && !g.trade);
  document.querySelectorAll('[data-fwd]').forEach(b => { b.disabled = $(b.dataset.fwd).disabled; });

  // Dựng nút vào một khung tạm; chỉ thay vào trang nếu khác lần trước, để cú bấm không bị mất khi trạng thái cập nhật
  const A = document.createElement('div');
  const btn = (label, onClick, cls = '', disabled = false) => {
    const b = document.createElement('button');
    b.textContent = label; b.className = cls; b.disabled = disabled;
    b.addEventListener('click', onClick);
    A.appendChild(b);
    return b;
  };

  if (g.winner) {
    const w = playerById(g.winner);
    $('turnText').innerHTML = `🏆 ${pName(w)} chiến thắng!`;
    btn('🏆 Kết quả ván', () => openModal({ kind: 'end' }), 'gold');
    if (S.hostId === me.id) btn('🔄 Ván mới (về phòng chờ)', () => act('newGame'), 'primary');
    else A.insertAdjacentHTML('beforeend', '<div class="muted">Chờ chủ phòng mở ván mới…</div>');
    btn('Về trang chủ', () => { socket.emit('leave'); clearSession(); render(); }, 'link');
    return commitActions(A);
  }

  $('turnText').innerHTML = mine
    ? `${zEmoji(cur.zodiac)} <span style="color:var(--danger-ink)">Đến lượt bạn!</span>`
    : `${zEmoji(cur.zodiac)} Lượt của <span style="color:${inkP(cur.color)}">${esc(cur.name)}</span>${spinDeadline ? ' · đang tung 🎲' : g.turn.phase === 'card' ? ' · đang chọn thẻ 🃏' : ''}`;

  if (turnSaid !== cur.id) { turnSaid = cur.id; if (mine) say('Đến lượt bạn!'); }
  if (mine) {
    const ph = g.turn.phase, pd = g.turn.pending;
    if (ph === 'roll') {
      if (cur.inJail && cur.jailLock) {
        if (spinDeadline) btn('⏹ Dừng', () => act('roll'), 'primary spin').id = 'spinBtn';
        else btn(`🎲 Tung (tù Olympia: lượt ${cur.jailTurns + 1}/${cur.jailLock})`, () => act('rollStart'), 'primary', cur.money < 0);
      } else if (cur.inJail) {
        btn('Nộp phạt 50tr', () => act('payJail'), '', cur.money < 50);
        if (cur.jailCards) btn('Dùng thẻ ra tù', () => act('useJailCard'));
        if (spinDeadline) btn('⏹ Dừng', () => act('roll'), 'primary spin').id = 'spinBtn';
        else btn(g.diceCount === 1 ? '🎲 Tung (cầu ra 6)' : '🎲 Tung (cầu đôi)', () => act('rollStart'), 'primary', cur.money < 0);
      } else {
        // Thẻ để dành: mở trước khi tung
        if (!spinDeadline && !g.turn.pending) cur.heldCards.forEach((h, i) => btn(
          `🃏 Mở thẻ ${h.deck === 'chance' ? 'Cơ hội' : 'Khí vận'} để dành${h.turnsLeft <= 1 ? ' (lượt sau tự mở)' : ` (tự mở sau ${h.turnsLeft} lượt)`}`,
          () => act('cardOpen', { i }), h.deck === 'chance' ? 'cardBtn chance' : 'cardBtn chest', cur.money < 0));
        const again = g.diceCount === 1 ? '🎲 Tung tiếp (được 6)' : '🎲 Tung tiếp (được đôi)';
        if (spinDeadline) btn('⏹ Dừng', () => act('roll'), 'primary spin').id = 'spinBtn';
        else btn(g.turn.bonusRoll && !g.turn.extraRoll ? '🎲 Tung thêm (thưởng Bắt đầu)' : g.turn.doubles ? again : '🎲 Tung xúc xắc', () => act('rollStart'), 'primary', cur.money < 0);
      }
    } else if (ph === 'goBonus') {
      const n = g.pickTiles.length;
      A.insertAdjacentHTML('beforeend', '<h2 class="shHead">🏁 Đúng ô Bắt đầu: chọn 1 thưởng</h2>');
      const grid = document.createElement('div'); grid.className = 'cornerMenu go';
      [['🎲', 'Tung thêm', 'thêm 1 lần nữa', 'roll', false], ['🏗️', 'Nâng 1 cấp', n ? 'miễn phí 1 nhà' : 'chưa có đất', 'build', !n]].forEach(([ic, t, sub, opt, off]) => {
        const b = document.createElement('button'); b.className = 'cc ' + opt; b.disabled = off;
        b.innerHTML = `<i>${ic}</i><span><b>${t}</b><small>${sub}</small></span>`;
        b.addEventListener('click', () => act('goBonus', { opt })); grid.appendChild(b);
      });
      A.appendChild(grid);
    } else if (ph === 'corner') {
      // Menu ô Lễ hội: lưới thẻ chọn trò; Olympia mở ra 3 gói riêng
      const grid = document.createElement('div'); grid.className = 'cornerMenu';
      const card = (icon, title, sub, onClick, disabled = false, cls = '') => {
        const b = document.createElement('button');
        b.className = 'cc ' + cls; b.disabled = disabled;
        b.innerHTML = `<i>${icon}</i><span><b>${title}</b><small>${sub}</small></span>`;
        b.addEventListener('click', onClick); grid.appendChild(b);
      };
      const head = document.createElement('h2'); head.className = 'shHead';
      if (!olyOpen) {
        head.textContent = 'Ô Lễ hội: chọn 1 trò';
        card('🎡', 'Vòng quay', '8 ô may rủi', () => act('corner', { opt: 'wheel' }), false, 'wheel');
        card('🃏', 'Xì dách', 'cược 50–500tr', () => act('corner', { opt: 'xidach' }), cur.money < 50, 'xd');
        card('🏔️', 'Olympia', `tối đa ${money(BOARD.quizPacks[80].pay[3])}`, () => { olyOpen = true; render(); }, false, 'oly');
        card('💥', 'Nổ hũ', g.pot ? `hũ đang có ${money(g.pot)}` : 'hũ đang trống', () => act('corner', { opt: 'pot' }), !g.pot, 'pot');
      } else {
        const back = document.createElement('button'); back.className = 'shBack'; back.textContent = '‹'; back.setAttribute('aria-label', 'Quay lại chọn trò');
        back.addEventListener('click', () => { olyOpen = false; render(); });
        head.append(back, 'Olympia: chọn gói câu hỏi'); grid.classList.add('packs');
        [[40, 'Dễ'], [60, 'Vừa'], [80, 'Khó']].forEach(([k, lv]) => card(`<span class="pk">${k}</span>`, lv, `tối đa ${money(BOARD.quizPacks[k].pay[3])}<br>sai câu 1:<br>tù ${BOARD.quizPacks[k].jail} lượt${BOARD.quizPacks[k].fine ? ', −' + money(BOARD.quizPacks[k].fine) : ''}`,
          () => { olyOpen = false; act('corner', { opt: 'quiz', pack: k }); }, false, 'pack p' + k));
      }
      A.append(head, grid);
      btn('Bỏ qua, không chơi', () => { olyOpen = false; act('skip'); }, 'shSkip');
    } else if (ph === 'wheel') {
      btn('⏹ Dừng vòng quay', () => act('wheelStop'), 'primary spin').id = 'wheelBtn';
    } else if (ph === 'card') {
      const name = pd.deck === 'chance' ? 'Cơ hội' : 'Khí vận';
      const full = cur.heldCards.length >= 2;
      btn(`🃏 Bốc thẻ ${name} ngay`, () => act('cardDraw'), 'primary');
      btn(full ? '📥 Để dành (đã giữ đủ 2 thẻ)' : `📥 Để dành, mở sau (đang giữ ${cur.heldCards.length}/2)`, () => act('cardKeep'), `keepBtn ${pd.deck}`, full);
    } else if (ph === 'done') {
      btn('Kết thúc lượt ➜', () => act('endTurn'), 'primary', cur.money < 0).id = 'endBtn';
      if (autoEndDeadline) btn('✋ Chờ đã', () => act('holdTurn'));
    }
    // Người đòi nợ đang theo con nợ của mình: mỗi lượt được cho diễn 1 lần
    if (!spinDeadline && g.credits.some(c => c.lender === me.id && c.collector)) {
      btn(g.turn.showed ? '🎭 Lượt này đã cho diễn' : '🎭 Cho người đòi nợ diễn', () => openModal({ kind: 'show' }), 'showBtn', g.turn.showed);
    }
  } else {
    const m = memberById(cur.id);
    if (m && !m.connected && !g.auction) btn(`Bỏ lượt ${cur.name} (mất kết nối)`, () => act('forceSkip'));
  }
  commitActions(A);
}

let actionsKey = '';
function commitActions(A) {
  const key = A.innerHTML;
  if (key === actionsKey) return;
  actionsKey = key;
  $('actions').classList.toggle('sheet', !!A.querySelector('.cornerMenu'));
  $('actions').replaceChildren(...A.childNodes);
  tickClocks();
}

// Đồng hồ lượt, đồng hồ đấu giá, thời gian ván: cập nhật 4 lần mỗi giây
function tickClocks() {
  if (!S || !S.game) return;
  const g = S.game;
  const now = performance.now();
  const bar = $('timerBar');
  if (turnDeadline && !g.auction) {
    const left = turnDeadline - now;
    bar.classList.remove('hidden');
    $('timerFill').style.width = `${Math.max(0, Math.min(100, left / turnTotal * 100))}%`;
    $('timerFill').classList.toggle('low', left < 10000);
    $('timerText').textContent = innerWidth <= 900 ? `${Math.max(0, Math.ceil(left / 1000))}s` : `⏱️ ${Math.max(0, Math.ceil(left / 1000))} giây`;
    if (isMyTurn() && left < 5500 && left > 0 && Math.ceil(left / 1000) !== tickClocks.lastBeep) { tickClocks.lastBeep = Math.ceil(left / 1000); play('tick'); }
  } else bar.classList.add('hidden');
  const bc = document.querySelector('#buildBox .bpClock'), bcEnd = g.auction ? auctionDeadline : autoEndDeadline || turnDeadline;
  if (bc) bc.textContent = bcEnd ? `${Math.max(0, Math.ceil((bcEnd - now) / 1000))}s` : '';
  const st = g.settings;
  const ex = [];
  if (st.limitMinutes) ex.push(`⏳ còn ${mmss(st.limitMinutes * 60000 - (g.elapsedMs + (now - stateAt)))}`);
  if (g.pot && innerWidth > 900) ex.push(`💰 Hũ ${money(g.pot)}`);   // điện thoại: số tiền đã ghi trên hũ giữa bàn
  if (g.stock) ex.push(`🏠 ${g.stock.houses}/${g.stock.capHouses} · 🏨 ${g.stock.hotels}/${g.stock.capHotels}`);
  $('roundText').textContent = g.winner ? '' : `Vòng ${g.round}${st.limitRounds ? '/' + st.limitRounds : ''}`;
  $('extraText').textContent = g.winner ? '' : ex.join(' · ');
  const sc = document.querySelector('#creditBox .seizeClock');
  if (sc && seizeDeadline) sc.textContent = `Còn ${Math.max(0, Math.ceil((seizeDeadline - now) / 1000))} giây, hết giờ sẽ ${seizeStage === 'choose' ? 'tự đòi tiền nếu con nợ đủ tiền mặt, không thì tự siết đất' : 'tự siết ô tương xứng nhất'}.`;
  const wb = $('wheelBtn');
  if (wb && g.wheel && g.wheel.msLeft != null) wb.textContent = `⏹ Dừng vòng quay (${Math.max(0, Math.ceil((wheelDeadline - now) / 1000))}s)`;
  const spinBtn = $('spinBtn');
  if (spinBtn && spinDeadline) spinBtn.textContent = `⏹ Dừng (${Math.max(0, Math.ceil((spinDeadline - now) / 1000))}s)`;
  const endBtn = $('endBtn');
  if (endBtn) endBtn.textContent = autoEndDeadline ? `Kết thúc lượt ➜ (${Math.max(0, Math.ceil((autoEndDeadline - now) / 1000))}s)` : 'Kết thúc lượt ➜';
  const clock = document.querySelector('#auctionBox .clock');
  if (clock && auctionDeadline) clock.textContent = `⏳ ${Math.max(0, Math.ceil((auctionDeadline - now) / 1000))} giây`;
}
setInterval(tickClocks, 250);

function renderAuction(g) {
  const box = $('auctionBox');
  if (!g.auction) { box.classList.add('hidden'); return; }
  const a = g.auction, t = BOARD.tiles[a.tile], s = g.props[a.tile];
  const myP = playerById(me.id);
  if (a.bank && a.stage === 'build') {   // đã có người trúng: họ chọn cấp xây ở bảng xây nhà, người khác chờ
    const w = playerById(a.bidder);
    if (w.id === me.id) { box.classList.add('hidden'); return; }
    box.className = 'floatPanel';
    box.innerHTML = `<h2>🔨 <span style="color:${inkP(w.color)}">${pName(w)}</span> trúng ${esc(t.name)}</h2><div class="bidnow">${money(a.bid)}</div><div>Đang chọn xây tới Biệt thự…</div><div class="clock"></div>`;
    box.classList.remove('hidden');
    return;
  }
  const seller = a.bank ? null : playerById(a.seller), by = a.bank ? playerById(a.by) : null;
  const leader = a.bidder ? playerById(a.bidder) : null;
  const isSeller = a.seller === me.id;
  const canBid = myP && !myP.bankrupt && !isSeller;
  // Chưa ai trả: giá sàn, sàn+50, sàn+100. Đã có người trả: +10/+50/+100
  const opts = a.bid ? [10, 50, 100].map(d => [`+${d}`, a.bid + d]) : [[a.bank ? 'Khởi điểm' : 'Giá sàn', a.floor], ['+50', a.floor + 50], ['+100', a.floor + 100]];
  box.className = 'floatPanel';
  box.innerHTML = `<h2>🔨 ${a.bank ? 'Ngân hàng' : pName(seller)} đấu giá <span style="background:${tileColor(t)};color:${inkOn(tileColor(t))};padding:1px 8px;border-radius:6px">${esc(t.name)}</span>${s.houses ? ` (kèm ${lvName(a.tile, s.houses)})` : ''}</h2>
    <div class="muted">${a.bank ? `${t.type === 'property' ? 'Trúng được xây ngay tới Biệt thự. ' : ''}${by.id === me.id ? 'Bạn' : pName(by)} nhận 20% giá trúng, còn lại vào hũ${by.id === me.id ? '; bạn tự trúng thì không có 20%' : ''}` : `Giá sàn ${money(a.floor)} · tiền về người bán`}</div>
    <div class="bidnow">${a.bid ? money(a.bid) : 'Chưa ai trả giá'}</div>
    <div>${leader ? `Đang dẫn: <b style="color:${inkP(leader.color)}">${pName(leader)}</b>` : `Trả từ ${money(a.floor)} trở lên`}</div>
    <div class="clock"></div>
    ${canBid ? `<div class="bidbtns">${opts.map(([label, amt]) =>
      `<button data-bid="${amt}" ${amt > myP.money || a.bidder === me.id ? 'disabled' : ''}>${label} → ${money(amt)}</button>`).join('')}</div>
      <div class="muted">Tiền mặt của bạn: ${money(myP.money)}</div>` : ''}
    ${isSeller ? '<div class="muted">Bạn là người bán, hãy chờ mọi người trả giá.</div>' : ''}`;
  box.querySelectorAll('[data-bid]').forEach(b => b.addEventListener('click', () => act('bid', { amount: Number(b.dataset.bid) })));
  box.classList.remove('hidden');
}

function tradeDesc(m, tiles) {
  const parts = tiles.map(i => `<span style="color:${tileColor(BOARD.tiles[i])}">■</span> ${esc(BOARD.tiles[i].name)}${S.game.props[i].houses ? ` (${lvName(i, S.game.props[i].houses)})` : ''}`);
  if (m) parts.push(`💰 ${money(m)}`);
  return parts.length ? parts.join('<br>') : '<span class="muted">(không có)</span>';
}

function renderTrade(g) {
  const box = $('tradeBox');
  const tr = g.trade;
  if (!tr || g.winner) { box.classList.add('hidden'); return; }
  const from = playerById(tr.from), to = playerById(tr.to);
  box.className = 'floatPanel';
  let btns = '';
  if (tr.to === me.id) btns = '<button class="primary" data-t="tradeAccept">✅ Đồng ý</button><button data-t="tradeDecline">❌ Từ chối</button>';
  else if (tr.from === me.id) btns = `<span class="muted">Đang chờ ${esc(to.name)} trả lời…</span><button data-t="tradeCancel">Huỷ đề nghị</button>`;
  box.innerHTML = `<h2>🤝 ${pName(from)} đề nghị trao đổi với ${pName(to)}</h2>
    <div class="cols"><div><b>${esc(from.name)} đưa:</b><br>${tradeDesc(tr.give.money, tr.give.tiles)}</div>
      <div><b>${esc(to.name)} đưa:</b><br>${tradeDesc(tr.get.money, tr.get.tiles)}</div></div>
    <div class="mbtns">${btns}</div>`;
  box.querySelectorAll('[data-t]').forEach(b => b.addEventListener('click', () => act(b.dataset.t)));
  box.classList.remove('hidden');
}

// Đề nghị vay đang chờ và chủ nợ chọn đất
function renderCredit(g) {
  const box = $('creditBox');
  const r = g.creditReq;
  const z = g.seizures.find(x => x.lender === me.id);
  const zb = !z && g.seizures.find(x => x.borrower === me.id);
  if (g.winner || (!r && !z && !zb)) { box.classList.add('hidden'); return; }
  box.className = 'floatPanel';
  let html = '';
  if (r) {
    const b = playerById(r.borrower), l = playerById(r.lender);
    const owed = r.amount + Math.round(r.amount * r.rate / 100);
    let btns = '';
    if (r.lender === me.id) btns = `<button class="primary" data-c="creditAccept" ${l.money < r.amount ? 'disabled' : ''}>✅ Cho vay</button><button data-c="creditDecline">❌ Từ chối</button>`;
    else if (r.borrower === me.id) btns = `<span class="muted">Đang chờ ${esc(l.name)} trả lời…</span><button data-c="creditCancel">Huỷ</button>`;
    html += `<h2>🤲 ${pName(b)} hỏi vay ${pName(l)}</h2>
      <div class="cterms"><b>${money(r.amount)}</b> · lãi ${r.rate}% · hạn ${r.rounds} vòng<br>
      <span class="muted">Đến vòng ${g.round + r.rounds} trả ${money(owed)}. Đến hạn, người cho vay chọn đòi tiền hoặc siết đất (tính theo giá trị ô, thừa thì thối lại).</span></div>
      <div class="mbtns">${btns}</div>`;
  }
  if (z && z.stage === 'choose') {
    const b = playerById(z.borrower);
    html += `<h2>⏰ ${pName(b)} đến hạn trả bạn ${money(z.remaining)}</h2>
      <div class="muted">${esc(b.name)} đang có ${money(b.money)} tiền mặt. Bạn muốn đòi tiền hay siết đất? <span class="seizeClock"></span></div>
      <div class="mbtns"><button class="primary" data-due="demand">💵 Đòi tiền</button><button class="gold" data-due="seize">🏚️ Siết đất</button></div>`;
  } else if (z) {
    const b = playerById(z.borrower), l = playerById(me.id);
    const tiles = Object.keys(g.props).map(Number).filter(i => g.props[i].owner === z.borrower && !(g.auction && g.auction.tile === i) && !isPledged(i));
    html += `<h2>🏚️ Siết đất của ${pName(b)} · còn nợ bạn ${money(z.remaining)}</h2>
      <div class="muted">Ô đáng giá hơn số nợ thì bạn thối lại phần dư, rẻ hơn thì trừ bớt nợ rồi chọn tiếp. <span class="seizeClock"></span></div>
      <div class="seizeList">${tiles.map(i => {
        const t = BOARD.tiles[i], s = g.props[i], v = tileValue(i), change = Math.max(0, v - z.remaining);
        const note = change ? `thối ${money(change)}` : v < z.remaining ? `còn nợ ${money(z.remaining - v)}` : 'vừa đủ';
        return `<button data-seize="${i}" ${change > l.money ? 'disabled title="Không đủ tiền thối"' : ''}><span class="sw" style="background:${tileColor(t)}"></span>${esc(t.name)}${s.houses ? ` · ${lvName(i, s.houses)}` : ''}${s.mortgaged ? ' · thế chấp' : ''}
          <small>đáng ${money(v)} · ${note}</small></button>`;
      }).join('')}</div>
      <div class="mbtns"><button data-due="demand">💵 Thôi, đòi tiền phần còn lại</button></div>`;
  } else if (zb) {
    const l = playerById(zb.lender);
    html += `<h2>⏰ Đến hạn trả ${pName(l)} ${money(zb.remaining)}</h2>
      <div class="muted">${esc(l.name)} đang ${zb.stage === 'choose' ? 'quyết định đòi tiền hay siết đất' : 'chọn ô đất của bạn để siết'}…</div>`;
  }
  box.innerHTML = html;
  box.querySelectorAll('[data-c]').forEach(b => b.addEventListener('click', () => act(b.dataset.c)));
  box.querySelectorAll('[data-seize]').forEach(b => b.addEventListener('click', () => act('creditSeize', { id: z.id, tile: Number(b.dataset.seize) })));
  box.querySelectorAll('[data-due]').forEach(b => b.addEventListener('click', () => act('creditDue', { id: z.id, how: b.dataset.due })));
  seizeDeadline = z ? performance.now() + z.msLeft : null;
  seizeStage = z ? z.stage : null;
  box.classList.remove('hidden');
}
let seizeDeadline = null, seizeStage = null;
function tileValue(i) { const t = BOARD.tiles[i], s = S.game.props[i]; return (s.mortgaged ? t.price / 2 : t.price) + levelValue(i, s.houses); }
// Giá nâng lên cấp k / tổng giá trị công trình / tên cấp (bến xe có bảng cấp riêng)
function lvCost(i, k) { const t = BOARD.tiles[i]; return t.type === 'airport' ? BOARD.busCost[k] || 0 : t.type === 'utility' ? BOARD.utilCost[k] || 0 : t.houseCost || 0; }
function levelValue(i, h) { let v = 0; for (let k = 1; k <= h; k++) v += lvCost(i, k); return v; }
function lvName(i, h) { const ty = BOARD.tiles[i].type; return ty === 'airport' ? BOARD.busLevels[h] : ty === 'utility' ? BOARD.utilLevels[h] : BOARD.levels[h]; }
const isPledged = i => (S.game.pledged || []).includes(+i);

// Chọn ô cho Du lịch / Xây miễn phí, và đặt cược Xì dách
function renderPickBox(g, cur, mine) {
  const box = $('pickBox');
  const pd = g.turn.pending;
  if (!mine || g.winner || !pd || !['travel', 'freeBuild', 'blackout', 'xidach'].includes(pd.kind) || (pd.kind === 'xidach' && g.xd && g.xd.stage !== 'done')) { box.classList.add('hidden'); return; }
  if (pd.kind === 'xidach') return renderBetForm(box, cur);
  const kind = pd.kind, T = BOARD.tiles;
  const ids = kind === 'travel' ? T.map((_, i) => i).filter(i => i !== pd.tile) : [...g.pickTiles].sort((a, b) => (kind === 'blackout' ? rentRank(b) - rentRank(a) : 0));
  const mineOf = i => g.props[i] && g.props[i].owner;
  const note = i => kind === 'blackout' ? rentText(i) : kind === 'freeBuild' ? `lên ${lvName(i, g.props[i].houses + 1)}`
    : !g.props[i] ? '' : !mineOf(i) ? `giá ${money(T[i].price)}` : mineOf(i) === me.id ? (g.props[i].houses ? lvName(i, g.props[i].houses) : 'đất trống') : g.props[i].mortgaged ? 'đang thế chấp' : rentText(i);
  // chia nhóm theo điều người chơi cần biết: ô nào mua được, ô nào phải trả tiền
  const groups = kind === 'freeBuild' ? [['Nhà của bạn', ids]] : [
    ...(kind === 'travel' ? [['🟢 Chưa có chủ', ids.filter(i => g.props[i] && !mineOf(i))], ['🏠 Của bạn', ids.filter(i => mineOf(i) === me.id)]] : []),
    ...g.players.filter(p => p.id !== me.id).map(p => [`💸 Của ${p.name}`, ids.filter(i => mineOf(i) === p.id)]),
    ...(kind === 'travel' ? [['✨ Ô đặc biệt', ids.filter(i => !g.props[i])]] : [])].filter(([, l]) => l.length);
  const html = `${kind === 'blackout' ? '<div class="muted">Ô bị cúp không thu tiền thuê tới hết 3 vòng sau</div>' : ''}
    <select id="pickSel" aria-label="Chọn ô"><option value="">${{ travel: '✈️ Bay tới đâu?', freeBuild: '🏗️ Xây miễn phí ở đâu?', blackout: '🔌 Cúp điện ô nào?' }[kind]} Bấm ô hoặc chọn</option>${groups.map(([n, l]) =>
      `<optgroup label="${esc(n)}">${l.map(i => `<option value="${i}">${esc(T[i].name)}${note(i) ? ' · ' + note(i) : ''}</option>`).join('')}</optgroup>`).join('')}</select>
    <div class="row"><button id="pickSkip">${kind === 'travel' ? 'Ở lại' : 'Bỏ qua'}</button><button class="primary" id="pickGo"></button></div>`;
  box.classList.remove('hidden');
  if (html !== pickKey) {   // chỉ dựng lại khi nội dung đổi, để danh sách đang mở không bị đóng
    pickKey = html; box.innerHTML = html;
    if (!ids.includes(pickCur)) pickCur = ids.length === 1 ? ids[0] : null;
    $('pickSel').addEventListener('change', e => pickTile(e.target.value === '' ? null : Number(e.target.value)));
    $('pickGo').addEventListener('click', () => { if (pickCur != null) act(kind, { tile: pickCur }); });
    $('pickSkip').addEventListener('click', () => act('skip'));
  }
  pickTile(pickCur);
}
let pickCur = null, pickKey = '';
function pickTile(i) {
  const pd = S.game.turn.pending, sel = $('pickSel'), go = $('pickGo'); if (!pd || !sel) return;
  pickCur = i; sel.value = i == null ? '' : String(i); go.disabled = i == null;
  const name = i == null ? '' : BOARD.tiles[i].name;
  go.textContent = i == null ? 'Chọn 1 ô trước' : { travel: `✈️ Bay tới ${name}`, freeBuild: `🏗️ Xây ở ${name}`, blackout: `🔌 Cúp điện ${name}` }[pd.kind];
  if (board3d) board3d.setPickSel(i, name);
}
// Đang chọn ô: gọn HUD và lùi camera cho thấy đủ bàn cờ
function syncPicking() {
  const box = $('pickBox'), on = !box.classList.contains('hidden') && !!$('pickSel'), st = $('stage');
  st.classList.toggle('picking', on);
  if (!on) { pickCur = null; pickKey = ''; }
  if (!board3d) return;
  if (!on) { board3d.setPickSel(null); return board3d.setOverview(null); }
  const r = st.getBoundingClientRect(), narrow = innerWidth <= 900;
  board3d.setOverview({ top: narrow ? $('hudTop').getBoundingClientRect().bottom - r.top + 6 : 60, bottom: r.bottom - box.getBoundingClientRect().top + 8 });
}

function renderBetForm(box, cur) {
  const prev = $('betAmt') ? $('betAmt').value : '100';
  const max = Math.min(500, cur.money);
  box.innerHTML = `<b>🃏 Mở sới Xì dách: cược 50–500tr</b>
    <div class="muted">Cả bàn được mời vào, ai cao điểm nhất ăn hết tiền cược. Không ai vào thì đánh với Nhà cái (Xì bàng ×3 · Xì dách ×2 · Ngũ linh ×2).</div>
    <div class="row chips">${[50, 100, 200, 500].map(v => `<button data-v="${v}" ${v > cur.money ? 'disabled' : ''}>${v}tr</button>`).join('')}
      <input id="betAmt" aria-label="Tiền cược (tr)" type="number" min="50" max="${max}" step="10" value="${prev}"></div>
    <div class="row"><button class="gold big" id="betGo">🃏 Mở sới</button><button id="pickSkip">Bỏ qua</button></div>`;
  box.querySelectorAll('[data-v]').forEach(b => b.addEventListener('click', () => { $('betAmt').value = b.dataset.v; }));
  $('betGo').addEventListener('click', () => act('xdBet', { amount: Math.floor(Number($('betAmt').value)) }));
  $('pickSkip').addEventListener('click', () => act('skip'));
  box.classList.remove('hidden');
}

// Vòng quay may mắn: cả bàn cùng xem
const wheelUI = { seq: null, angle: 0, spinning: false, target: null, raf: 0, hideTimer: 0, done: false };
function buildWheel() {
  const box = $('wheelBox');
  if (box.dataset.built) return;
  const W = BOARD.wheel, n = W.length, seg = 360 / n;
  box.innerHTML = `<div class="wtitle"></div><div class="wwrap"><div class="wpointer">▼</div>
    <div class="wdisc" style="background:conic-gradient(${W.map((w, k) => `${w.color} ${k * seg}deg ${(k + 1) * seg}deg`).join(',')})">
      ${W.map((w, k) => `<div class="wlab" style="transform:rotate(${(k + 0.5) * seg}deg)"><span>${w.icon}<br>${esc(w.short)}</span></div>`).join('')}
    </div><div class="whub">🎡</div></div><div class="wres"></div>`;
  box.dataset.built = '1';
}
function renderWheel(g) {
  const w = g.wheel, box = $('wheelBox');
  if (!w || g.winner) { if (!wheelUI.spinning && !wheelUI.target) box.classList.add('hidden'); return; }
  const fresh = wheelUI.seq !== w.seq;
  if (fresh && w.result != null && !prevGame) { wheelUI.seq = w.seq; wheelUI.done = true; return; } // vừa vào lại trang: không chiếu lại vòng quay cũ
  buildWheel();
  const p = playerById(w.player);
  if (!fresh && wheelUI.done) return; // đã quay xong và đã ẩn
  if (fresh) { wheelUI.seq = w.seq; wheelUI.target = null; wheelUI.done = false; clearTimeout(wheelUI.hideTimer); box.querySelector('.wres').textContent = ''; }
  box.querySelector('.wtitle').innerHTML = `${pName(p)} quay Vòng quay may mắn`;
  box.classList.remove('hidden');
  if (w.result == null) {
    if (!wheelUI.spinning) { wheelUI.spinning = true; play('dice'); animWheel(); }
  } else if (wheelUI.target == null) {
    const seg = 360 / BOARD.wheel.length;
    const want = ((-(w.result + 0.5) * seg) % 360 + 360) % 360;
    const cur = ((wheelUI.angle % 360) + 360) % 360;
    wheelUI.target = { from: wheelUI.angle, to: wheelUI.angle + 720 + ((want - cur + 360) % 360), t0: performance.now(), k: w.result };
    if (!wheelUI.spinning) { wheelUI.spinning = true; animWheel(); }
  }
}
function animWheel() {
  cancelAnimationFrame(wheelUI.raf);
  let last = performance.now();
  const disc = document.querySelector('#wheelBox .wdisc');
  const step = now => {
    const dt = (now - last) / 1000; last = now;
    const t = wheelUI.target;
    if (!t) wheelUI.angle += 600 * dt;
    else {
      const k = Math.min(1, (now - t.t0) / 2200);
      wheelUI.angle = t.from + (t.to - t.from) * (1 - Math.pow(1 - k, 3));
      if (k >= 1) {
        wheelUI.spinning = false;
        const w = BOARD.wheel[t.k];
        $('wheelBox').querySelector('.wres').innerHTML = `${w.icon} <b>${esc(w.label)}</b>`;
        play(['loss', 'jail'].includes(w.key) ? 'jail' : 'coin');
        wheelUI.done = true;
        wheelUI.hideTimer = setTimeout(() => { $('wheelBox').classList.add('hidden'); wheelUI.target = null; }, 3200);
        disc.style.transform = `rotate(${wheelUI.angle}deg)`;
        return;
      }
    }
    disc.style.transform = `rotate(${wheelUI.angle}deg)`;
    wheelUI.raf = requestAnimationFrame(step);
  };
  wheelUI.raf = requestAnimationFrame(step);
}

// ---------------- Tin nóng: biểu ngữ lớn giữa màn hình ----------------
let newsSeen = null;
const newsQueue = [];
const pick = a => a[Math.floor(Math.random() * a.length)];
function processNews(g) {
  const maxSeq = g.news.length ? g.news[g.news.length - 1].seq : 0;
  if (newsSeen === null || !prevGame) { newsSeen = maxSeq; return; } // vừa vào trang: không chiếu lại tin cũ
  for (const n of g.news) if (n.seq > newsSeen) {
    if (n.kind === 'xidach') { setTimeout(() => { newsQueue.push(n); if (!processNews.busy) showNextNews(); }, 4000); continue; }   // chờ lật bài xong, không lộ kết quả
    if (n.kind === 'typhoon') {   // để đọc xong thẻ rồi bão mới tới
      setTimeout(() => { hideCard(); if (board3d) board3d.typhoon(n.side); newsQueue.push(n); if (!processNews.busy) showNextNews(); }, 3400);
      continue;
    }
    if (n.kind === 'reno') {   // đọc thẻ xong, đóng thẻ rồi camera mới ghé xem nhà vừa tân trang
      setTimeout(() => { hideCard(); if (board3d) board3d.showReno(n.tiles); newsQueue.push(n); if (!processNews.busy) showNextNews(); }, 3600);
      continue;
    }
    newsQueue.push(n);
    if (n.kind === 'jail' && board3d) board3d.arrest(n.player, n.from);
    if (n.kind === 'eat' && board3d) board3d.eatRent(n.tile, n.player);
  }
  newsSeen = Math.max(newsSeen, maxSeq);
  if (!processNews.busy) showNextNews();
}
function newsText(n) {
  const P = id => { const p = playerById(id); return p ? `<b style="color:var(--dk, ${inkP(p.color)})">${esc(p.name)}</b>` : '?'; };
  const p = P(n.player), o = n.owner ? P(n.owner) : '', a = n.amount != null ? `<b>${money(n.amount)}</b>` : '';
  const t = n.tile != null ? `<b>${esc(BOARD.tiles[n.tile].name)}</b>` : '';
  switch (n.kind) {
    case 'jail': return { cls: 'jail', big: `🚨 BỊ BẮT! 🚨`, small: `${p} bị áp giải vào tù · Tội danh: <i>${esc(n.reason || '')}</i>` };
    case 'jailOut': return { cls: 'good', big: { double: `🕳️ ${p} đào hầm vượt ngục!`, fine: `💸 ${p} nộp phạt, được thả`, card: `📜 ${p} có giấy ân xá!`, served: `🚪 ${p} mãn hạn tù` }[n.how] || `🔓 ${p} ra tù`,
      small: { double: 'Tung đôi · chui hầm ra ngoài hàng rào', fine: 'Có tiền là có tự do', card: 'Thẻ ra tù miễn phí · quản giáo mở cửa', served: 'Ngồi đủ 3 lượt · nộp phạt rồi đi' }[n.how] || '' };
    case 'rent': return { cls: 'bad', big: pick([`💀 ${p} vừa nộp ${a} cho ${o}!`, `🧛 ${o} hút máu ${p}: ${a}!`, `😭 ${p} khóc thét ở ${t}`, `💸 Tạm biệt ${a}... ${p} ơi!`]), small: n.amount >= 600 ? 'Đau ví quá trời!' : `Tiền thuê ${t}` };
    case 'seize': return { cls: 'bad', big: pick([`😱 ${o} bị siết mất ${t}!`, `🏚️ ${p} xiết nợ: lấy ${t} của ${o}`]), small: 'Vay thì phải trả nha!' };
    case 'pot': return null;
    case 'eat': return null;   // chỉ có hiệu ứng nhà "ăn tiền" trên bàn   // đã có màn nổ hũ giữa màn hình
    case 'bankRemind': return { cls: 'bank', big: pick([`🏦 Ngân hàng tới gõ cửa ${p}`, `💼 ${p} ơi, ngân hàng nhắc nợ nè!`]), small: `Còn 1 vòng nữa đến hạn trả ${a} · lo chuẩn bị tiền nha` };
    case 'bankCollect': return { cls: n.short ? 'bad' : 'bank', big: `🚐 Xe ngân hàng tới thu nợ ${p}: ${a}`, small: n.short ? `Tiền mặt chỉ có ${money(n.cash)} · thiếu ${money(n.short)} → SIẾT ĐẤT!` : 'Trả đủ sòng phẳng · cảm ơn quý khách!' };
    case 'bankSeize': return { cls: 'bad', big: `🏦 Ngân hàng siết ${t} của ${p}`, small: '' };
    case 'xidach': { const N = { xiban: 'Xì bàng', xidach: 'Xì dách', ngulinh: 'Ngũ linh', quac: 'Quắc', diem: 'bài thường' };
      if (n.solo) return { cls: 'good', big: `🃏 ${n.winners.map(id => pName(playerById(id))).join(' & ')} ăn sới Xì dách ${a}!`, small: `Solo ${n.n} người · ${N[n.me]}` };
      return n.k > 0 ? { cls: 'good', big: `🃏 ${p} ăn Nhà cái ${a}!`, small: `${N[n.me]}${n.k > 1 ? ` ×${n.k}` : ''} · Nhà cái khóc ròng` }
        : { cls: 'bad', big: `🃏 ${p} thua Nhà cái ${a}`, small: `Nhà cái ${N[n.dl]}${n.k < -1 ? ` ×${-n.k}` : ''} · hũ chung xin cảm ơn` }; }
    case 'buyout': return { cls: 'bad', big: pick([`🔁 ${p} cướp ${t} từ tay ${o}!`, `😤 ${o} mất ${t} vào tay ${p}`]), small: `Giá ${a}` };
    case 'bankrupt': return { cls: 'bad', big: pick([`💀 ${p} phá sản!`, `🪦 ${p} ra đi với hai bàn tay trắng`]), small: 'Một phút mặc niệm...' };
    case 'collector': case 'collectorJail': case 'collectorWhine': {
      const w = BOARD.collectors[n.who];
      const pool = n.kind === 'collector' ? w.lines : n.kind === 'collectorJail' ? w.jail : w.whine;
      const ctx = n.kind === 'collectorJail' ? `${p} vừa bị bắt vào tù` : n.kind === 'collectorWhine' ? `Đứng chờ ${p} ngoài cổng tù · vòng này không tính` :
        `${p} vừa ${n.why === 'buy' ? 'mua đất' : n.why === 'build' ? 'xây nhà' : 'nhận tiền'} · nợ ${P(n.lender)}`;
      return { cls: 'collector', big: `${w.icon} “${esc(pool[n.line] || pool[0])}”`, small: `${esc(w.name)} · ${ctx}` };
    }
    case 'collectorShow': {
      const w = BOARD.collectors[n.who], lv = BOARD.showLevels[n.level], sh = w.shows[n.level];
      return { cls: 'perf perf' + n.level, big: `🎭 ${'🔥'.repeat(n.level + 1)} ${esc(lv.name.toUpperCase())}: ${esc(sh.name)}!`,
        small: `${w.icon} “${esc(sh.line)}” · ${P(n.lender)} chi ${a} vào hũ · diễn cho ${p} xem` };
    }
    case 'collectorHire': { const w = BOARD.collectors[n.who]; return { cls: 'collector', big: `${w.icon} ${esc(w.name)} bắt đầu theo ${p}!`, small: `${P(n.lender)} thuê đi đòi nợ ${n.rounds} vòng · mỗi vòng thu ${a}` }; }
    case 'collectorTake': { const w = BOARD.collectors[n.who]; return { cls: 'collector', big: `${w.icon} ${esc(w.name)} thu của ${p} ${a}`, small: `Trả cho ${P(n.lender)} · ${n.left ? `còn nợ ${money(n.left)}` : 'hết nợ, đi về!'}` }; }
    case 'nearWin': return { cls: 'near', big: `❗ ${p} sắp thắng!`, small: nearText(n) };
    case 'blackout': return { cls: 'dark', big: `🔌 ${p} cúp điện ${t}!`, small: `${o} không thu được tiền thuê ở đây tới hết vòng ${n.until}` };
    case 'reno': return { cls: 'badge', big: `✨ ${p} tân trang nhà cửa! ✨`, small: `Tốn ${money(n.paid)}, đổi lại ${n.tiles.length} công trình lên đèn kết hoa` };
    case 'typhoon': return { cls: 'quake', big: '🌪️ BÃO VỀ! 🌪️', small: n.hit.length ? `Cạnh ${SIDE[n.side]}: ${n.hit.map(i => esc(BOARD.tiles[i].name)).join(', ')} hạ 1 cấp nhà` : 'Bão quét ngang, không nhà nào bị ảnh hưởng' };
    case 'quake': return { cls: 'quake', big: '🌋 ĐỘNG ĐẤT! 🌋', small: `${p} rút trúng thẻ động đất · cả bàn trượt chân` };
    case 'bigDie': {
      const who = (n.players || []).map(P).join(', ');
      return { cls: 'bad', big: '🎲 XÚC XẮC KHỔNG LỒ! 🎲', small: who ? `${who} bị đè bẹp dí · mất 1 lượt 🫓` : 'Lăn ngang bàn cờ… may quá, không trúng ai!' };
    }
    case 'quiz': {
      const L = n.last, ans = L ? `Câu ${L.seq} (${esc(L.subj)}): đáp án đúng là <b>${'ABCD'[L.correct]}. ${esc(L.a[L.correct])}</b>` : '';
      if (n.mode === 'build') return L.ok ? { cls: 'good', big: `🧠 ${p} trả lời đúng, nâng tầng ${esc(BOARD.tiles[n.tile].name)}! 🏗️`, small: ans }
        : { cls: 'bad', big: `🧠 ${p} trả lời sai, chưa được nâng tầng ${esc(BOARD.tiles[n.tile].name)}`, small: ans };
      if (n.right === 0) return { cls: 'jail', big: `🏔️ ${p} trượt câu 1 Olympia gói ${n.pack} → tù ${n.jail} lượt${n.fine ? ` + phạt ${money(n.fine)}` : ''}! 🚔`, small: ans };
      if (n.right === 3) return { cls: 'good', big: `🏆 ${p} chinh phục đỉnh Olympia gói ${n.pack}! +${money(n.amount)}`, small: `Mỗi người mừng quán quân ${money(n.collect)} 🎉` };
      return { cls: 'good', big: `🏔️ ${p} đúng ${n.right}/3 câu Olympia gói ${n.pack} · +${money(n.amount)}`, small: ans };
    }
    case 'badge': { const b = BOARD.badges[n.key]; return { cls: 'badge', big: `🏅 ${p} đạt huy hiệu ${b.icon} ${esc(b.name)}`, small: esc(b.desc) }; }
  }
  return null;
}
// Cô Tư livestream bóc phốt: khung LIVE, tim và bình luận bay trên màn hình mọi người
function liveOverlay(n) {
  const p = playerById(n.player);
  const box = document.createElement('div');
  box.className = 'liveBox';
  box.innerHTML = `<div class="liveTag">🔴 LIVE · ${Math.floor(1000 + Math.random() * 9000).toLocaleString('vi-VN')} đang xem</div><div class="liveTitle">Bóc phốt ${esc(p ? p.name : '')} quỵt nợ!!!</div>`;
  $('three').appendChild(box);
  const cmts = ['😂😂😂', 'trả nợ đi bạn ơi', 'hóng drama 🍿', 'ai quen người này hông?', 'share mạnh lên mọi người', 'cô Tư đỉnh quá', '+1 gạch đá 🧱', 'quỵt nợ là hông được nha', 'xin link full', '🤣 chết cười', 'nợ bao nhiêu vậy cô?', 'thả tim cho cô Tư ❤️'];
  let k = 0;
  const iv = setInterval(() => {
    const e = document.createElement('div');
    if (k % 2) { e.className = 'liveHeart'; e.textContent = ['❤️', '😂', '👍', '😮', '😡'][Math.floor(Math.random() * 5)]; e.style.right = (8 + Math.random() * 60) + 'px'; }
    else { e.className = 'liveCmt'; e.innerHTML = `<b>${['Tèo', 'Mai', 'Tuấn', 'Hoa', 'Bảo', 'Ngân'][Math.floor(Math.random() * 6)]}</b> ${esc(cmts[Math.floor(Math.random() * cmts.length)])}`; }
    box.appendChild(e);
    setTimeout(() => e.remove(), 3000);
    if (++k > 34) clearInterval(iv);
  }, 280);
  setTimeout(() => { clearInterval(iv); box.remove(); }, 10500);
}

function showNextNews() {
  const n = newsQueue.shift();
  const el = $('newsBanner');
  if (!n || !S || !S.game) { processNews.busy = false; el.classList.add('hidden'); document.body.classList.remove('policeFlash', 'quakeShake'); return; }
  if (n.kind === 'seize' || n.kind === 'bankSeize') { processNews.busy = true; el.classList.add('hidden'); seizeCard(n); play('seize'); setTimeout(showNextNews, 5200); return; }
  if (n.kind === 'fullSet') { processNews.busy = true; el.classList.add('hidden'); fullSetShow(n); setTimeout(showNextNews, 3000); return; }
  const x = newsText(n);
  if (!x) return showNextNews();
  processNews.busy = true;
  el.className = 'news ' + x.cls;
  el.innerHTML = `<div class="big">${x.big}</div><div class="small">${x.small}</div>`;
  void el.offsetWidth; el.classList.add('show');
  document.body.classList.toggle('policeFlash', n.kind === 'jail');
  document.body.classList.toggle('quakeShake', n.kind === 'quake');
  if (n.kind === 'collectorShow' && n.who === 1 && n.level === 3) liveOverlay(n);
  const sfx = { collectorShow: 'show', jail: 'siren', badge: 'badge', quake: 'quake', typhoon: 'quake', reno: 'badge', blackout: 'jail', nearWin: 'hammer', bigDie: 'bigDie', collector: 'nag', collectorJail: 'nag', collectorWhine: 'nag', collectorHire: 'nag' }[n.kind];
  play(sfx || (x.cls === 'good' ? 'coin' : 'pay'));
  setTimeout(showNextNews, n.kind === 'jail' ? 3200 : n.kind === 'collectorShow' ? 4200 : ['nearWin', 'typhoon', 'blackout'].includes(n.kind) ? 3600 : n.kind.startsWith('collector') ? 3000 : 2400);
}

// Màn TRỌN BỘ: tia sáng màu người chơi, tượng con giáp, các thẻ đất của bộ
function fullSetShow(n) {
  const p = playerById(n.player), G = BOARD.groups[n.group], box = $('setBox');
  if (!p || !G) return;
  const tiles = BOARD.tiles.map((t, i) => [t, i]).filter(([t]) => t.group === n.group), mid = (tiles.length - 1) / 2;
  const hero = bp.thumbs && bp.thumbs.figureHero(p.zodiac);
  box.style.setProperty('--c', p.color); box.style.setProperty('--g', G.color); box.style.setProperty('--gi', inkOn(G.color));
  box.innerHTML = `<div class="rays"></div><div class="fsIn">
    <div class="fsCards">${tiles.map(([t, i], k) => `<div class="fsCard" style="--r:${(k - mid) * 9}deg;--y:${Math.abs(k - mid) * 10}px;animation-delay:${0.15 + k * 0.12}s"><i></i><b>${esc(t.name)}</b><small>${esc(lvName(i, S.game.props[i].houses))}</small></div>`).join('')}</div>
    ${hero ? `<img class="fsHero" src="${hero}" alt="">` : `<div class="fsHero emo">${zEmoji(p.zodiac)}</div>`}
    <div class="fsRibbon">TRỌN BỘ!</div>
    <div class="fsWho"><b>${esc(p.name)}</b> gom đủ nhóm ${esc(G.name)}<br>Đất trống thu tiền thuê gấp đôi</div></div>`;
  box.className = ''; void box.offsetWidth; box.className = 'show'; play('badge');
  clearTimeout(fullSetShow.h); fullSetShow.h = setTimeout(() => { box.className = 'hidden'; }, 2900);
}

// Đổi mùa: báo tên mùa
const SEASON_NAMES = [['🌼', 'Tết về, dạo đường hoa'], ['☀️', 'Mùa nắng, ra biển chơi'], ['🌧️', 'Mùa mưa, về miền Tây đi chợ nổi'], ['🏮', 'Trung thu, rước đèn phố cổ'], ['🎄', 'Giáng sinh, về lại Sài Gòn']];
function showSeason(g) {
  if (prevGame && prevGame.season !== g.season) toast(`${SEASON_NAMES[g.season].join(' ')}!`);
}

// Giấy niêm phong siết nợ: ai bị siết ô nào, giá trị, trừ nợ, thối lại
function seizeCard(n) {
  const box = $('seizeBox'), t = BOARD.tiles[n.tile];
  const P = id => { const p = playerById(id); return p ? `<b style="color:var(--dk, ${inkP(p.color)})">${esc(p.name)}</b>` : '?'; };
  const bank = n.kind === 'bankSeize', victim = bank ? n.player : n.owner;
  const col = t.group != null && BOARD.groups[t.group] ? BOARD.groups[t.group].color : '#9e9e9e';
  const lvl = n.houses ? lvName(n.tile, n.houses) : 'Đất trống';
  const left = Math.max(0, (n.debt || 0) - (n.value || 0));
  box.innerHTML = `<div class="sz-stamp">SIẾT NỢ</div>
    <div class="sz-head">${bank ? '🏦 NGÂN HÀNG SÀI GÒN' : '🧾 GIẤY ĐÒI NỢ CỦA CHỦ NỢ'}<br>THÔNG BÁO SIẾT TÀI SẢN</div>
    <div class="sz-who">${P(victim)} bị ${bank ? 'ngân hàng' : P(n.player)} siết</div>
    <div class="sz-tile"><div class="sz-band" style="background:${col}"></div><div class="sz-name">${esc(t.name)}</div><div class="sz-lvl">🏠 ${esc(lvl)}${bank && n.houses ? ' · nhà bị cẩu đi' : !bank && n.houses ? ' · lấy luôn cả nhà' : ''}</div></div>
    <table class="sz-tab">
      <tr><td>Giá trị tài sản</td><td>${money(n.value || 0)}</td></tr>
      <tr><td>Nợ cần trả</td><td>${money(n.debt || 0)}</td></tr>
      ${n.change ? `<tr class="g"><td>Thối lại cho ${P(victim)}</td><td>+${money(n.change)}</td></tr>` : left ? `<tr class="r"><td>Vẫn còn thiếu</td><td>${money(left)}</td></tr>` : `<tr class="g"><td>Còn nợ</td><td>Hết nợ</td></tr>`}
    </table>
    <div class="sz-to">${bank ? 'Tài sản về tay ngân hàng, ô trở lại để mua' : `Sổ đỏ chuyển sang tên ${P(n.player)}`}</div>`;
  box.className = 'show';
  clearTimeout(seizeCard.h);
  seizeCard.h = setTimeout(() => { box.className = 'hidden'; }, 5000);
}

// Xì dách: mời cả bàn → solo (bài úp, lật cuối ván) hoặc đánh với Nhà cái. Cả bàn cùng xem.
const xdUI = { key: '', seq: null, shown: {}, deadline: null, timer: null, hide: null };
const XD_NAME = { xiban: 'XÌ BÀNG', xidach: 'XÌ DÁCH', ngulinh: 'NGŨ LINH', quac: 'QUẮC' };
const xdDesc = h => (h ? XD_NAME[h.kind] || `${h.pts} điểm` : '?');
function xdCard(c, delay) {
  if (!c) return '<div class="xc back"></div>';
  const su = c.slice(-1), red = su === '♥' || su === '♦';
  return `<div class="xc${red ? ' red' : ''}${delay != null ? ' flip' : ''}" style="animation-delay:${delay || 0}s"><b>${c.slice(0, -1)}</b><i>${su}</i></div>`;
}
function renderXd(g) {
  let box = $('xdBox');
  if (!box) { box = document.createElement('div'); box.id = 'xdBox'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Xì dách'); box.className = 'hidden'; document.body.appendChild(box); }
  const z = g && g.xd;
  if (!z) { leaveLayer(box); box.classList.add('hidden'); return; }
  if (z.stage === 'done' && z.seq !== xdUI.seq && !prevGame) { xdUI.seq = z.seq; xdUI.key = `${z.seq}:done`; return; }   // vừa vào lại trang: không chiếu lại ván cũ
  const key = z.stage === 'done' ? `${z.seq}:done` : JSON.stringify([z.seq, z.stage, z.answers, z.hands.map(h => [h.n, h.done])]);
  const mh = z.hands.find(h => h.id === me.id);
  xdUI.deadline = z.stage === 'invite' ? stateAt + z.inviteMsLeft : mh && mh.msLeft != null ? stateAt + mh.msLeft : null;
  if (key === xdUI.key) return;
  if (xdUI.seq !== z.seq) xdUI.shown = {};
  xdUI.key = key; xdUI.seq = z.seq;
  const host = playerById(z.host), nm = p => `<span style="color:${p ? inkP(p.color, 1) : '#fff'}">${esc(p ? p.name : '?')}</span>`;
  let body = '', foot = '', bar = false, flips = 0;
  // hiện bài, lá mới (hoặc vừa lật) có hiệu ứng lật lần lượt
  const hand = (id, cards) => {
    const was = xdUI.shown[id] || 0;
    const html = cards.map((c, k) => xdCard(c, c && k >= was ? 0.35 * flips++ : null)).join('');
    xdUI.shown[id] = cards.filter(Boolean).length;
    return html;
  };
  if (z.stage === 'invite') {
    const invited = z.invited.map(playerById);
    body = `<div class="xinv">${nm(host)} mở sới, mỗi người cược <b>${money(z.bet)}</b><br>Ai cao điểm nhất ăn hết · không ai vào thì đánh với Nhà cái</div>
      <div class="xwho">${[host, ...invited].map((p, k) => { const a = k ? z.answers[p.id] : true;
        return `<span class="${a === true ? 'yes' : a === false ? 'no' : ''}">${a === true ? '✅' : a === false ? '❌' : '⏳'} ${esc(p.name)}</span>`; }).join('')}</div>`;
    foot = z.invited.includes(me.id) && z.answers[me.id] == null
      ? `<div class="row"><button class="gold big" id="xdYes">🃏 Vào chơi (${money(z.bet)})</button><button class="big" id="xdNo">Không</button></div>`
      : `<div class="muted">${z.host === me.id ? 'Đang chờ mọi người trả lời…' : 'Đang chờ…'}</div>`;
    bar = true;
  } else {
    const r = z.result, done = z.stage === 'done';
    if (z.mode === 'dealer') body += `<div class="xside"><div class="xlab">🎩 Nhà cái · <b>${done ? xdDesc(r.dl) : '?'}</b></div><div class="xhand">${hand('dealer', z.dealer)}</div></div>`;
    for (const h of z.hands) {
      const p = playerById(h.id), win = done && z.mode === 'solo' && r.winners.includes(h.id);
      const st = done ? xdDesc(h.hand) : h.hand ? xdDesc(h.hand) + (h.done ? ' · đã dằn' : '') : h.done ? 'đã dằn' : 'đang rút…';
      body += `<div class="xside${win ? ' xwin' : ''}"><div class="xlab">${nm(p)}${p && p.id === me.id ? ' (bạn)' : ''} · <b>${st}</b>${win ? ' 🏆' : ''}</div><div class="xhand">${hand(h.id, h.cards)}</div></div>`;
    }
    if (done) {
      const res = z.mode === 'dealer'
        ? (r.k > 0 ? `<div class="xres win">🎉 ${esc(host.name)} THẮNG +${money(r.amount)}${r.k > 1 ? ` (×${r.k})` : ''}</div>`
          : r.k < 0 ? `<div class="xres lose">💸 Nhà cái ăn −${money(r.amount)}${r.k < -1 ? ` (×${-r.k})` : ''} · vào hũ</div>` : '<div class="xres draw">🤝 HÒA · hoàn tiền cược</div>')
        : (r.winners.length ? `<div class="xres win">🏆 ${r.winners.map(id => esc(playerById(id).name)).join(' & ')} ăn ${money(r.share)}${r.winners.length > 1 ? ' mỗi người' : ''}</div>`
          : '<div class="xres draw">💥 Tất cả quắc · hoàn tiền cược</div>');
      foot = '<div class="xwait">Lật bài…</div>';
      clearTimeout(xdUI.hide); clearInterval(xdUI.timer);
      const meIn = z.hands.some(h => h.id === me.id), iWon = z.mode === 'solo' ? r.winners.includes(me.id) : r.k > 0;
      xdUI.hide = setTimeout(() => {
        const f = box.querySelector('.xfoot'); if (f) f.innerHTML = res;
        play(!meIn ? 'card' : iWon ? 'coin' : 'pay');
        xdUI.hide = setTimeout(() => { leaveLayer(box); box.classList.add('hidden'); }, 4000);
      }, flips * 350 + 500);
    } else if (mh && !mh.done) {
      foot = `<div class="row"><button class="gold big" id="xdHit" ${mh.n >= 5 ? 'disabled' : ''}>🂠 Rút</button><button class="primary big" id="xdStand" ${mh.hand.pts < 16 ? 'disabled' : ''}>✋ Dằn</button></div>
        ${mh.hand.pts < 16 ? '<div class="muted">Dưới 16 điểm (non) phải rút thêm</div>' : ''}`;
      bar = true;
    } else foot = `<div class="muted">${mh ? 'Chờ người khác…' : 'Đang xem…'}</div>`;
  }
  const title = z.stage === 'invite' ? 'MỜI VÀO SỚI' : z.mode === 'solo' ? `SOLO ${z.hands.length} NGƯỜI · ${money(z.pot)}` : `${esc(host.name)} vs NHÀ CÁI · ${money(z.bet)}`;
  box.innerHTML = `<div class="xt"><div class="xhead">🃏 XÌ DÁCH · ${title}</div>${body}
    <div class="xfoot">${foot}${bar ? '<div class="qzBar"><i></i><span></span></div>' : ''}</div></div>`;
  if (box.classList.contains('hidden')) { box.classList.remove('hidden'); if (z.host === me.id || z.invited.includes(me.id)) enterLayer(box); }
  if (flips) play('card');
  const on = (id, f) => { const b = $(id); if (b) b.addEventListener('click', e => { e.target.disabled = true; f(); }); };
  on('xdYes', () => act('xdJoin', { yes: true })); on('xdNo', () => act('xdJoin', { yes: false }));
  on('xdHit', () => act('xdHit')); on('xdStand', () => act('xdStand'));
  if (z.stage === 'done') return;
  clearTimeout(xdUI.hide); clearInterval(xdUI.timer);
  const total = (z.stage === 'invite' ? z.inviteSeconds : z.seconds) * 1000;
  let lastSec = null;
  xdUI.timer = setInterval(() => {
    const b = box.querySelector('.qzBar');
    if (!b || xdUI.deadline == null) return;
    const left = Math.max(0, xdUI.deadline - performance.now()), sec = Math.ceil(left / 1000);
    b.querySelector('i').style.width = `${(left / total) * 100}%`;
    b.classList.toggle('hurry', sec <= 3);
    b.querySelector('span').textContent = `${sec}s`;
    if (box.querySelector('#xdHit, #xdYes') && sec <= 3 && sec > 0 && sec !== lastSec) play('tick');
    lastSec = sec;
  }, 100);
}

// Nổ hũ: hũ giữa màn hình, đổ 2 xúc xắc ra phần trăm được nhận
let potSeqShown = null;
function renderPot(g) {
  const r = g.potRoll, box = $('potBox');
  const seq = r ? r.seq : 0;
  if (seq === potSeqShown) return;
  const first = potSeqShown === null || !prevGame;
  potSeqShown = seq;
  if (first || !r) return; // vừa vào lại trang: không chiếu lại
  const p = playerById(r.player);
  const F = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
  const total = r.amount + r.left;
  box.className = 'pshake';
  box.innerHTML = `<div class="ptitle">💥 NỔ HŨ! 💥</div>
    <div class="pjar">🐼<span>${money(total)}</span></div>
    <div class="pwho">${pName(p)} đổ xúc xắc</div>
    <div class="pdice"><span>⚀</span><span>⚀</span></div>
    <div class="pres">&nbsp;</div>`;
  const spans = box.querySelectorAll('.pdice span');
  play('dice');
  let n = 0;
  clearInterval(renderPot.iv); clearTimeout(renderPot.hide);
  renderPot.iv = setInterval(() => {
    spans.forEach(s => { s.textContent = F[Math.floor(Math.random() * 6)]; });
    if (++n >= 16) {
      clearInterval(renderPot.iv);
      spans.forEach((s, k) => { s.textContent = F[r.dice[k] - 1]; });
      const sum = r.dice[0] + r.dice[1];
      box.classList.add(r.pct >= 25 ? 'jackpot' : 'boom');
      box.querySelector('.pres').innerHTML = `${r.dice[0]} + ${r.dice[1]} = <b>${sum}</b> → <b>${String(r.pct).replace('.', ',')}%</b>
        <div class="pwin">+${money(r.amount)}</div><div class="pleft">Hũ còn ${money(r.left)}</div>`;
      box.querySelector('.pjar span').textContent = money(r.left);
      play(r.pct >= 25 ? 'win' : 'coin');
      renderPot.hide = setTimeout(() => box.classList.add('hidden'), 2700);
    }
  }, 90);
}

// Bảng mua đất / mua lại / nâng cấp: chọn thẻ cấp nhà có hình, xem tổng tiền + tiền thuê + tiền còn lại, bấm 1 nút
const bp = { key: '', html: '', sel: 0, thumbs: null, loading: false };
const inkOn = hex => { const n = parseInt(hex.slice(1).replace(/^(.)(.)(.)$/, '$1$1$2$2$3$3'), 16); return ((n >> 16) * 299 + (n >> 8 & 255) * 587 + (n & 255) * 114) / 1000 > 150 ? '#1d2a24' : '#fff'; };
function loadThumbs() {
  if (bp.thumbs || bp.loading) return;
  bp.loading = true;
  import('./thumbs.js').then(m => { bp.thumbs = m; if (S) render(); }).catch(() => {});
}
// Dữ liệu bảng xây: của người đang đi, hoặc của người vừa trúng đấu giá ngân hàng (có thể không phải lượt họ)
function buildData(g) {
  const a = g.auction;
  return a && a.stage === 'build' ? (a.bidder === me.id ? { kind: 'bank', tile: a.tile, now: 0, base: 0, cheap: !!(g.event && g.event.key === 'cheapBuild'), opts: a.opts } : null) : g.build;
}
function renderBuildBox(g, cur, mine) {
  const box = $('buildBox'), v = buildData(g);
  if (v && v.kind === 'bank') { mine = true; cur = playerById(me.id); }
  if (!mine || g.winner || !v || (g.auction && v.kind !== 'bank') || g.quiz) { box.classList.add('hidden'); bp.key = bp.html = ''; return; }
  const i = v.tile, t = BOARD.tiles[i], isP = t.type === 'property', color = isP ? BOARD.groups[t.group].color : t.type === 'airport' ? '#1e88e5' : '#00838f';
  const opts = v.opts.filter(o => v.kind !== 'buyout' ? o.lv <= Math.max(BOARD.hotel, v.now) || v.now >= BOARD.hotel : o.lv === v.now);
  const key = [g.round, cur.id, v.kind, i, v.now].join('|');
  if (key !== bp.key) {   // mở bảng mới: chọn sẵn "chỉ mua đất", hoặc cấp kế tiếp nếu là nâng cấp
    bp.key = key; box.classList.remove('peek');
    const first = v.kind === 'build' ? opts.find(o => o.lv > v.now) : opts[0];
    bp.sel = first ? first.lv : v.now;
  }
  loadThumbs();
  const o = opts.find(x => x.lv === bp.sel) || opts[0], rent = r => (t.type === 'utility' ? `${r} × xúc xắc` : money(r));
  const quiz = l => isP && l > BOARD.hotel && l > v.now;
  const name = l => (isP && l === 0 ? 'Đất' : lvName(i, l));
  const title = v.kind === 'bank' ? '🔨 Trúng đấu giá!' : v.kind === 'buy' ? 'Đất chưa có chủ' : v.kind === 'buyout' ? `Mua lại từ ${pName(playerById(v.from))}` : 'Đất của bạn';
  const slim = v.kind === 'build' && opts.every(x => x.why);
  const verb = v.kind === 'bank' ? (o.lv ? `Xây ${name(o.lv)}` : 'Chỉ lấy đất') : v.kind === 'buy' ? (o.lv ? `Mua + xây ${name(o.lv)}` : 'Mua') : v.kind === 'buyout' ? 'Mua lại' : quiz(o.lv) ? '🧠 Trả lời để nâng tầng' : `${isP && !v.now ? 'Xây' : 'Nâng lên'} ${name(o.lv)}`;
  const cards = slim ? '' : `<div class="bpCards n${opts.length}" role="radiogroup" aria-label="Chọn cấp xây">${opts.map(x => {
    const own = v.kind === 'build' && x.lv === v.now, url = bp.thumbs ? bp.thumbs.buildingThumb(t, x.lv, color) : '';
    const step = own ? 'Đang có' : x.why || (x.lv === v.now ? (v.kind === 'bank' ? 'Đã trả' : money(x.cost)) : `+${money(x.cost - (v.kind === 'build' ? 0 : v.base))}`);
    return `<button role="radio" aria-checked="${x === o}" data-lv="${x.lv}" class="${x === o ? 'on' : ''}${own ? ' own' : ''}" ${x.why ? 'disabled' : ''}>
      ${url ? `<img src="${url}" alt="">` : `<i>${x.lv ? '🏠' : '🚩'}</i>`}<b>${name(x.lv)}</b><small>${step}</small></button>`;
  }).join('')}</div>`;
  const why = slim ? (opts.find(x => x.lv > v.now) || {}).why : o.why;
  const html = `<div class="bpHead" style="background:${color};color:${inkOn(color)}"><b>${esc(t.name)}</b><span>${title}</span>${v.cheap ? '<em>🧱 Xây giảm 50%</em>' : ''}<i class="bpClock"></i></div>
    ${cards}${slim ? `<div class="bpWhy">Chưa nâng cấp được: ${esc(why || '')}</div>` : `<div class="bpSum">
      <div><small>Tiền thuê thu được</small><b>${rent(o.rent)}</b></div>
      <div><small>Tổng trả</small><b>${money(o.cost)}</b></div>
      <div><small>Tiền mặt còn</small><b class="${cur.money < o.cost ? 'neg' : ''}">${money(cur.money - o.cost)}</b></div></div>
    <div class="bpBtns"><button class="bpPeek" title="Nhấn giữ để nhìn bàn cờ">👁 <span>Giữ<span> để xem bàn</span></span></button>
      ${v.kind === 'build' || v.kind === 'bank' ? '' : `<button class="bpSkip">${v.kind === 'buyout' ? 'Không mua' : g.bankAuctionOn ? 'Bỏ → 🔨 đấu giá' : 'Bỏ qua'}</button>`}
      <button class="bpGo" ${o.why ? 'disabled' : ''}>${o.why ? esc(o.why) : `${verb} · ${money(o.cost)}`}</button></div>`}`;
  box.classList.toggle('slim', slim);
  if (html !== bp.html) {
    const old = box.querySelector('.bpCards'), sx = old ? old.scrollLeft : 0, focus = box.contains(document.activeElement) && document.activeElement.dataset.lv;
    bp.html = html; box.innerHTML = html;
    const c = box.querySelector('.bpCards'); if (c) c.scrollLeft = sx;
    if (focus) { const f = box.querySelector(`[data-lv="${focus}"]`); if (f) f.focus({ preventScroll: true }); }
  }
  box.classList.remove('hidden');
}
{ const box = $('buildBox'), unpeek = () => box.classList.remove('peek');
  box.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) holdIfCounting();   // đang chọn thì không tự kết thúc lượt
    if (e.target.closest('.bpPeek')) { e.preventDefault(); box.classList.add('peek'); }
  });
  for (const ev of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(ev, unpeek);
  box.addEventListener('contextmenu', e => { if (e.target.closest('.bpPeek')) e.preventDefault(); });
  box.addEventListener('keydown', e => { if (e.target.closest('.bpPeek') && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); box.classList.add('peek'); } });
  box.addEventListener('keyup', unpeek);
  box.addEventListener('click', e => {
    const b = e.target.closest('button'), v = S && S.game && buildData(S.game); if (!b || !v) return;
    if (b.dataset.lv) { bp.sel = Number(b.dataset.lv); render(); }
    else if (b.classList.contains('bpSkip')) act('skip');
    else if (b.classList.contains('bpGo') && v.kind === 'bank') act('bankBuild', { level: bp.sel });
    else if (b.classList.contains('bpGo')) act(v.kind === 'buy' ? 'buy' : v.kind === 'buyout' ? 'buyout' : 'buildTo', v.kind === 'buyout' ? {} : { tile: v.tile, level: bp.sel });
  }); }

let logSeen = null;
function renderLog() {
  const g = S.game;
  const el = $('log');
  const key = g.log.length + g.log[g.log.length - 1];
  if (key === logKey) return;
  logKey = key;
  // đọc các dòng mới; vừa vào ván (chưa có dòng cũ) thì không đọc lại cả nhật ký
  if (logSeen) {
    const same = i => g.log[i] === logSeen[logSeen.length - 1] && (i === 0 || logSeen.length < 2 || g.log[i - 1] === logSeen[logSeen.length - 2]);
    let i = g.log.length - 1; while (i >= 0 && !same(i)) i--;
    g.log.slice(i + 1).slice(-6).forEach(say);
  }
  logSeen = g.log.slice(-2);
  el.innerHTML = g.log.map(l => `<div>${esc(l)}</div>`).join('');
  el.scrollTop = el.scrollHeight;
}

// ---------------- YouTube chung cả phòng ----------------
// Mọi máy cùng phát 1 video, tính giờ từ lúc mở. Ai không muốn nghe thì tắt riêng máy mình.
const yt = { seq: 0, t0: 0, off: 0, form: false, place: '' };
const ytSec = () => Math.max(0, Math.floor((performance.now() - yt.t0) / 1000));
function ytPlay() {
  const f = document.createElement('iframe');
  f.src = `https://www.youtube.com/embed/${encodeURIComponent(S.yt.id)}?autoplay=1&playsinline=1&rel=0&start=${ytSec()}`;
  f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true;
  f.referrerPolicy = 'strict-origin-when-cross-origin'; f.title = 'Video YouTube chung của phòng';
  $('ytFrame').replaceChildren(f);
}
function renderYt() {
  const v = S.yt, place = S.game ? 'ytGame' : 'ytLobby', moved = place !== yt.place;
  if (moved) { yt.place = place; $(place).appendChild($('ytBox')); }   // dời khung làm iframe tải lại, nên phát lại đúng giây
  const fresh = !!v && v.seq !== yt.seq;
  if (fresh) {
    yt.t0 = performance.now() - v.sec * 1000; yt.form = false;
    if (yt.seen && v.byId !== me.id) toast(`🎵 ${v.by} mở YouTube cho cả phòng`);
  }
  yt.seq = v ? v.seq : 0; yt.seen = true;
  const on = !!v && yt.off !== v.seq;
  if (!on) $('ytFrame').replaceChildren();
  else if (fresh || moved || !$('ytFrame').firstChild) ytPlay();
  const vis = (id, x) => $(id).classList.toggle('hidden', !x);
  vis('ytOpen', !v && !yt.form); vis('ytHead', v); vis('ytFrame', on); vis('ytForm', yt.form);
  vis('ytFoot', v && !yt.form); vis('ytSync', on);
  if (!v) return;
  $('ytBy').textContent = `🎵 ${v.by} mở`;
  $('ytMine').textContent = on ? 'Tắt ở máy tôi' : '▶ Xem cùng';
  vis('ytStop', v.byId === me.id || S.hostId === me.id);
}
function renderChat() {
  const el = $('chat');
  const last = S.chat[S.chat.length - 1];
  const key = S.chat.length + (last ? last.name + last.text : '');
  if (key === chatKey) return;
  chatKey = key;
  if (S.chat.length && tab !== 'chatPanel' && getComputedStyle($('tabs')).display !== 'none') $('chatDot').classList.remove('hidden');
  el.innerHTML = S.chat.map(c => `<div><b style="color:${inkP(c.color)}">${esc(c.name)}:</b> ${esc(c.text)}</div>`).join('');
  el.scrollTop = el.scrollHeight;
}

// ---------------- Hộp thoại ----------------
// Đang đếm ngược tự kết thúc lượt mà mở hộp thoại để làm việc thì tạm dừng đếm
function holdIfCounting() { if (autoEndDeadline && isMyTurn()) act('holdTurn'); }

function openModal(m) {
  const fresh = !modal || modal.kind !== m.kind || modal.i !== m.i;
  if (fresh && (m.kind === 'bank' || m.kind === 'trade' || m.kind === 'credit' || m.kind === 'show' ||
    (m.kind === 'tile' && S.game.props[m.i] && S.game.props[m.i].owner === me.id))) holdIfCounting();
  modal = m;
  $('modalBody').classList.toggle('wideModal', m.kind === 'trade' || m.kind === 'stats');
  $('modalBody').classList.toggle('full', ['trade', 'bank', 'stats', 'credit', 'tiles'].includes(m.kind));
  const scroller = () => $('modalBody').querySelector('.fMain') || $('modalBody'), top = fresh ? 0 : scroller().scrollTop;
  if (m.kind === 'tile') tileModal(m.i);
  else if (m.kind === 'bank') bankModal();
  else if (m.kind === 'trade') tradeModal();
  else if (m.kind === 'donate') donateModal();
  else if (m.kind === 'credit') creditModal();
  else if (m.kind === 'stats') statsModal();
  else if (m.kind === 'end') endModal();
  else if (m.kind === 'show') showModal();
  else if (m.kind === 'tiles') tilesModal();
  if (!modal) return;   // hộp thoại tự đóng vì không còn dùng được
  revealModal(); scroller().scrollTop = top;
}
const mHead = (title, color, extra = '') => `<div class="fHead" style="background:${color}"><div><h3>${title}</h3><button data-close aria-label="Đóng">✕</button></div>${extra}</div>`;
let modalOpener = null;
const SCREENS = ['home', 'lobby', 'game'];
// Hiện hộp thoại: khoá phần phía sau, đưa focus vào hộp; đóng thì trả focus về nút đã mở
function revealModal() {
  const body = $('modalBody'), h = body.querySelector('.fHead h3, .mhead, h2');
  body.setAttribute('aria-label', h ? h.textContent : 'Hộp thoại');
  if (!$('modal').classList.contains('hidden')) return;
  modalOpener = document.activeElement;
  $('modal').classList.remove('hidden');
  SCREENS.forEach(id => { $(id).inert = true; });
  body.focus({ preventScroll: true });
}
function closeModal() {
  modal = null;
  if ($('modal').classList.contains('hidden')) return;
  $('modal').classList.add('hidden');
  SCREENS.forEach(id => { $(id).inert = false; });
  const back = [modalOpener, $('moreBtn')].find(e => e && e !== document.body && e.isConnected && !e.disabled && e.getClientRects().length);
  if (back) back.focus({ preventScroll: true });
  modalOpener = null;
}
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || $('askBox').open || ['quizBox', 'xdBox'].some(id => $(id) && !$(id).classList.contains('hidden'))) return;
  if (modal) closeModal();
  else if (!$('moreMenu').classList.contains('hidden')) setMore(false);
  else if (!$('cardBox').classList.contains('hidden')) hideCard();
});
$('modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });

function wireModal(handlers = {}) {
  const body = $('modalBody');
  body.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => handlers[b.dataset.a](b)));
  body.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeModal));
}

// Danh sách mọi ô: xem và quản lý đất không cần bấm trên bàn 3D
function tilesModal() {
  const g = S.game, f = modal.f || 'all', mineN = Object.values(g.props).filter(p => p.owner === me.id).length;
  const raise = g.raise[me.id], rows = BOARD.tiles.map((t, i) => [t, i, g.props[i]])
    .filter(([, , p]) => f === 'all' || (p && (f === 'mine' ? p.owner === me.id : !p.owner)));
  $('modalBody').innerHTML = `${mHead('🗺️ Danh sách ô đất', 'var(--brand)')}<div class="fMain">
    <div class="seg crTabs">${[['all', 'Tất cả'], ['mine', `Của bạn (${mineN})`], ['free', 'Chưa có chủ']].map(([k, t]) => `<button data-a="tab" data-tab="${k}" aria-pressed="${f === k}">${t}</button>`).join('')}</div>
    <ul class="tileList">${rows.map(([t, i, p]) => {
    const owner = p && p.owner && playerById(p.owner), here = g.players.filter(x => x.pos === i && !x.bankrupt), o = raise && raise.opts.find(x => x.tile === i);
    const sub = !p ? '' : owner ? `Chủ: ${esc(owner.name)}${p.houses ? ` · ${lvName(i, p.houses)}` : ''}${p.mortgaged ? ' · đang thế chấp' : ''}` : 'Chưa có chủ';
    return `<li><button data-a="tile" data-i="${i}"><i style="background:${tileColor(t)}"></i><span><b>${esc(t.name)}</b><small>${[sub, here.length && `📍 ${here.map(x => esc(x.name)).join(', ')}`].filter(Boolean).join(' · ')}</small></span>
      <strong>${o ? `Bán được +${money(o.gain)}` : t.price ? money(t.price) : ''}</strong></button></li>`;
  }).join('') || '<li class="tNone">Chưa có ô nào</li>'}</ul></div>`;
  wireModal({ tab: b => openModal({ kind: 'tiles', f: b.dataset.tab }), tile: b => onTileClick(Number(b.dataset.i), f) });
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
      if (k > BOARD.hotel && g.maxLevel <= BOARD.hotel && !(s.houses > BOARD.hotel)) return;   // tầng khách sạn chỉ hiện từ vòng 100
      const label = k === 0 ? 'Đất trống' : BOARD.levels[k];
      html += `<tr class="${s.owner && s.houses === k ? 'on' : ''}"><td>${label}</td><td>thuê ${money(r)}</td></tr>`;
    });
    html += `</table><div>Giá đất: <b>${money(t.price)}</b> · Mỗi cấp xây: <b>${money(t.houseCost)}</b></div>
      <div class="muted">Sở hữu cả nhóm màu, chưa xây: tiền thuê x2</div>`;
  } else if (t.type === 'airport') {
    html += `<table>${[25, 50, 100, 200].map((r, k) => `<tr><td>Sở hữu ${k + 1} bến xe</td><td>${money(r)}</td></tr>`).join('')}</table>
      <div style="margin-top:4px"><b>Nâng cấp bến</b> (khi sở hữu từ 2 bến, dừng ở bến của mình được nâng 1 cấp):</div>
      <table>${BOARD.busLevels.map((n, k) => `<tr class="${s.owner && s.houses === k ? 'on' : ''}"><td>${n}</td><td>${k ? `+${money(BOARD.busCost[k])} · ` : ''}thuê x${BOARD.busMult[k]}</td></tr>`).join('')}</table>
      <div>Giá: <b>${money(t.price)}</b></div>`;
  } else if (t.type === 'utility') {
    html += `<p>3 công ty: Điện lực, Cấp nước, Nhà máy Gas.<br>Sở hữu 1 công ty: tiền thuê = 4 × tổng xúc xắc · 2 công ty: 10 × · cả 3: 20 ×.</p>
      <div style="margin-top:4px"><b>Nâng cấp công ty</b> (khi sở hữu từ 2 công ty, dừng ở công ty của mình được nâng 1 cấp):</div>
      <table>${BOARD.utilLevels.map((n, k) => `<tr class="${s.owner && s.houses === k ? 'on' : ''}"><td>${n}</td><td>${k ? `+${money(BOARD.utilCost[k])} · ` : ''}thuê x${BOARD.utilMult[k]}</td></tr>`).join('')}</table>
      <div>Giá: <b>${money(t.price)}</b></div>`;
  } else {
    const desc = {
      start: 'Mỗi lần đi qua hoặc dừng ở đây nhận 200tr (người đang vay ngân hàng trả lãi tại đây).',
      chest: 'Rút một thẻ Khí vận.', chance: 'Rút một thẻ Cơ hội.',
      tax: `Nộp ${money(t.amount || 0)} cho ngân hàng.`,
      jail: 'Chỉ thăm tù nếu đi ngang qua. Ở tù: nộp 50tr, dùng thẻ, hoặc tung ra đôi (1 xúc xắc: ra 6).',
      festival: 'Chọn 1 trong 4 trò: 🎡 Vòng quay may mắn · 💥 Nổ hũ chung (tiền thuế, phạt, thua cược dồn vào) · 🃏 Xì dách: mở sới cả bàn (không ai vào thì đánh với Nhà cái), cược 50–500tr · 🏔️ Đường lên đỉnh Olympia (3 câu hỏi, gói 40/60/80).',
      travel: 'Bay thẳng tới bất kỳ ô nào trên bàn cờ. Bay đúng ô Bắt đầu thì nhận lương, hoặc chọn ở lại.',
      gotojail: 'Vào tù ngay lập tức, không được nhận 200tr.',
    };
    html += `<p>${desc[t.type] || ''}</p>`;
  }

  if (s) {
    const owner = s.owner ? playerById(s.owner) : null;
    html += `<div style="margin-top:6px">Chủ sở hữu: <b style="color:${owner ? inkP(owner.color) : 'inherit'}">${owner ? pName(owner) : 'Chưa có'}</b>${s.mortgaged ? ' · <span style="color:var(--danger-ink)">đang thế chấp</span>' : ''}</div>`;
    if (s.houses) html += `<div>Công trình: <b>${lvName(i, s.houses)}</b>${s.reno ? ` · ✨ Đã tân trang bậc ${s.reno}/3` : ''}</div>`;
    if (isPledged(i)) html += '<div style="color:var(--info);font-weight:700">🔒 Đang cầm cố cho ngân hàng: không bán, hạ cấp, thế chấp, trao đổi hay đấu giá được tới khi trả hết khoản vay</div>';
    if (g.tileRent[i]) html += `<div class="muted">Đã thu được: ${money(g.tileRent[i])} tiền thuê</div>`;
    html += `<div class="muted">Giá trị thế chấp: ${money(t.price / 2)}</div>`;
    if (owner && owner.id === me.id && !g.winner) {
      const myP = playerById(me.id);
      const canAuction = g.settings.auction && isMyTurn() && !g.auction && !g.trade && !s.mortgaged &&
        (['roll', 'done'].includes(g.turn.phase) || myP.money < 0);
      if (g.settings.auction && !s.mortgaged && !isPledged(i)) {
        const prevFloor = $('floorInput') ? $('floorInput').value : String(t.price + levelValue(i, s.houses));
        html += `<div class="auctionRow"><label>🔨 Đấu giá ô này, giá sàn (tr)
          <input id="floorInput" type="number" min="10" step="10" value="${esc(prevFloor)}"></label>
          <button class="gold" data-a="auction" ${canAuction ? '' : 'disabled'}>Đem ra đấu giá</button></div>
          ${canAuction ? '' : '<div class="muted">Chỉ đấu giá được trong lượt của bạn (trước khi tung hoặc sau khi xong việc).</div>'}`;
      }
      html += '<div class="mbtns">';
      const lock = isPledged(i) ? 'disabled title="Đang cầm cố cho ngân hàng"' : '';
      if (t.type === 'property' || s.houses) {
        html += `<button data-a="sell" ${!s.houses ? 'disabled' : lock}>Hạ 1 cấp (+${money(lvCost(i, s.houses || 1) / 2)})</button>`;
      }
      html += s.mortgaged
        ? `<button data-a="unmortgage">Chuộc lại (${money(Math.round(t.price / 2 * 1.1))})</button>`
        : `<button data-a="mortgage" ${s.houses ? 'disabled title="Hạ hết công trình trước"' : lock}>Thế chấp (+${money(t.price / 2)})</button>`;
      html += '</div>';
    }
  }
  html += `<div class="mbtns">${modal.from ? '<button data-a="back">‹ Danh sách ô</button>' : ''}<button data-close>Đóng</button></div></div>`;
  $('modalBody').innerHTML = html;
  wireModal({
    back: () => openModal({ kind: 'tiles', f: modal.from }),
    sell: () => act('sell', { tile: i }),
    mortgage: () => act('mortgage', { tile: i }),
    unmortgage: () => act('unmortgage', { tile: i }),
    auction: () => socket.emit('action', { type: 'auctionStart', tile: i, floor: Math.floor(Number($('floorInput').value)) },
      res => { if (res && res.error) toastErr(res.error); else closeModal(); }),
  });
}

function bankModal() {
  const g = S.game;
  const p = playerById(me.id);
  if (!p) return;
  const myTurn = isMyTurn(), tab = modal.tab || 'vay', vay = tab === 'vay';
  const canAct = !p.bankrupt && !g.winner && (vay ? myTurn || p.money < 0 : myTurn && !g.auction);
  const max = vay ? p.maxBorrow : Math.max(0, Math.min(p.loan, p.money));
  const rate = g.event && g.event.key === 'tight' ? 0.2 : 0.1;
  const loans = (p.bankLoans || []).slice().sort((x, y) => x.due - y.due);
  const pledgeable = g.needPledge && vay ? Object.keys(g.props).map(Number).filter(i => g.props[i].owner === me.id && !g.props[i].mortgaged && !isPledged(i) && !(g.auction && g.auction.tile === i)) : null;
  if (pledgeable) modal.pledge = (modal.pledge || []).filter(i => pledgeable.includes(i));
  const pledged = pledgeable ? modal.pledge.reduce((s, i) => s + tileValue(i), 0) : 0;
  // trạng thái cập nhật mà số liệu không đổi thì giữ nguyên, để không ngắt tay đang kéo
  const key = JSON.stringify([tab, canAct, max, p.money, p.loan, loans, rate, g.round, pledgeable, modal.pledge]);
  if (modal.key === key && $('bankAmount')) return;
  modal.key = key;
  const rulesOpen = !!$('modalBody').querySelector('.bkRules[open]'), sy = $('modalBody').querySelector('.fMain')?.scrollTop || 0;
  if (modal.amt == null) modal.amt = vay ? 500 : max;
  modal.amt = Math.max(0, Math.min(max, modal.amt));
  const due = loans.length ? loans[0].due : g.round + 5;
  $('modalBody').innerHTML = `${mHead('🏦 Ngân hàng Sài Gòn', 'var(--info)', `<dl><div><dt>Tiền mặt</dt><dd>${money(p.money)}</dd></div><div><dt>Đang nợ</dt><dd>${money(p.loan)}</dd></div><div><dt>Vay thêm được</dt><dd>${money(p.maxBorrow)}</dd></div></dl>`)}
    <div class="fMain">
      <div class="seg"><button data-tab="vay" aria-pressed="${vay}">Vay tiền</button><button data-tab="tra" aria-pressed="${!vay}">Trả nợ</button></div>
      ${max > 0 ? `<div class="bkAmt"><button data-st="-50" aria-label="Bớt 50tr">−</button><label><input id="bankAmount" type="number" inputmode="numeric" min="0" max="${max}" aria-label="Số tiền (tr)"><span>tr</span></label><button data-st="50" aria-label="Thêm 50tr">+</button></div>
      <input id="bankRange" type="range" min="0" max="${max}" step="1" aria-label="Kéo chọn số tiền">
      <div class="bkQuick">${[100, 200, 500].map(v => `<button data-v="${v}" ${v > max ? 'disabled' : ''}>${v}tr</button>`).join('')}<button data-v="${max}">${vay ? 'Tối đa' : 'Trả hết'}</button></div>
      <div class="bkLines"></div>` : `<p class="bkNone">${vay ? 'Hiện chưa vay thêm được: đã chạm mức 50% tài sản ròng.' : p.loan ? 'Bạn chưa có tiền mặt để trả nợ.' : 'Bạn không nợ ngân hàng đồng nào.'}</p>`}
      ${pledgeable ? `<div class="pledgeBox"><b>🔒 Từ vòng ${BOARD.pledgeRound}: chọn đất cầm cố, tổng giá trị ít nhất bằng số tiền vay</b>
        <div class="pledgeList">${pledgeable.length ? pledgeable.map(i => `<label><input type="checkbox" data-pl="${i}" ${modal.pledge.includes(i) ? 'checked' : ''}>
          <span class="sw" style="background:${tileColor(BOARD.tiles[i])}"></span>${esc(BOARD.tiles[i].name)} <small>${money(tileValue(i))}</small></label>`).join('') : '<div class="muted">Không còn ô nào để cầm cố</div>'}</div>
        <div>Đang chọn: <b>${money(pledged)}</b></div></div>` : ''}
      ${loans.length ? `<div class="bkLoans"><b>Các khoản đang nợ</b>${loans.map(l => `<div><span>${l.due <= g.round + 1 ? '⚠️ ' : ''}Hạn vòng ${l.due}${l.pledge ? `<small>🔒 ${l.pledge.map(i => esc(BOARD.tiles[i].name)).join(', ')}</small>` : ''}</span><b>${money(l.amount)}</b></div>`).join('')}</div>` : ''}
      <details class="bkRules" ${rulesOpen ? 'open' : ''}><summary>Quy định vay</summary><ul>
        <li>Vay tối đa 50% tài sản ròng, trong lượt của mình hoặc khi đang thiếu tiền. Hạn trả gốc 5 vòng.</li>
        <li>Mỗi lần qua Bắt đầu trả lãi 10% số nợ; gặp sự kiện "Ngân hàng thắt chặt" là 20%.</li>
        <li>Đang nợ mà vay thêm: khoản mới cùng hạn với khoản cũ sớm nhất.</li>
        <li>Trả sớm thì trừ vào khoản đến hạn trước. Tới hạn thiếu tiền: ngân hàng siết đất, thừa thì thối lại.</li>
        <li>Từ vòng ${BOARD.pledgeRound} phải cầm cố đất. Đất cầm cố bị khoá tới khi trả hết khoản đó, quá hạn bị siết trước.</li>
        <li>Phá sản khi còn nợ: đất về ngân hàng.</li></ul></details>
    </div>
    <div class="fFoot"><button id="bankGo" class="gold"></button></div>`;
  const body = $('modalBody'), amt = $('bankAmount'), range = $('bankRange'), go = $('bankGo');
  const show = from => {
    const v = modal.amt, bad = pledgeable && pledged < v;
    if (amt) {
      if (from !== amt) amt.value = v;
      amt.style.width = Math.max(1, amt.value.length) + 0.4 + 'ch';
      if (from !== range) range.value = v;
      body.querySelectorAll('[data-v]').forEach(b => b.classList.toggle('on', +b.dataset.v === v));
      const lines = vay ? [['Tiền mặt sau khi vay', money(p.money + v)], [`Lãi mỗi lần qua Bắt đầu (${rate * 100}%)`, money(Math.ceil((p.loan + v) * rate))], ['Hạn trả gốc', `vòng ${due} (còn ${Math.max(0, due - g.round)} vòng)`]]
        : [['Tiền mặt sau khi trả', money(p.money - v)], ['Còn nợ', money(p.loan - v)], [`Lãi lần qua Bắt đầu tới (${rate * 100}%)`, money(Math.ceil((p.loan - v) * rate))]];
      body.querySelector('.bkLines').innerHTML = lines.map(([k, x]) => `<div><span>${k}</span><b>${x}</b></div>`).join('');
    }
    go.disabled = !canAct || !v || !!bad;
    go.textContent = max <= 0 ? (vay ? 'Chưa vay thêm được' : p.loan ? 'Chưa có tiền để trả' : 'Không có nợ để trả') : !canAct ? 'Chờ đến lượt bạn' : !v ? 'Chọn số tiền' : bad ? `Cầm cố thêm ${money(v - pledged)} đất` : `${vay ? 'Vay' : 'Trả'} ${money(v)}`;
  };
  const put = (v, from) => { modal.amt = Math.max(0, Math.min(max, Math.floor(Number(v) || 0))); show(from); };
  body.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { modal.tab = b.dataset.tab; modal.amt = null; bankModal(); }));
  body.querySelectorAll('[data-st]').forEach(b => b.addEventListener('click', () => put(modal.amt + +b.dataset.st)));
  body.querySelectorAll('[data-v]').forEach(b => b.addEventListener('click', () => put(b.dataset.v)));
  if (amt) {
    amt.addEventListener('input', () => put(amt.value, amt)); amt.addEventListener('blur', () => show());
    range.addEventListener('input', () => put(max - range.value < 5 ? max : Math.round(range.value / 10) * 10, range));
  }
  go.addEventListener('click', () => {
    const amount = modal.amt; modal.amt = 0; show();   // về 0 để lỡ bấm đúp không vay hai lần
    act(vay ? 'borrow' : 'repay', vay ? { amount, pledge: modal.pledge || [] } : { amount });
  });
  body.querySelectorAll('[data-pl]').forEach(x => x.addEventListener('change', () => {
    const i = Number(x.dataset.pl);
    modal.pledge = x.checked ? [...modal.pledge, i] : modal.pledge.filter(k => k !== i);
    bankModal();
  }));
  show(); body.querySelector('.fMain').scrollTop = sy;
  wireModal();
}

// Soạn đề nghị trao đổi
function tradeModal() {
  const g = S.game;
  const others = g.players.filter(p => !p.bankrupt && p.id !== me.id);
  if (!others.length) return closeModal();
  const sel = modal.to && others.some(o => o.id === modal.to) ? modal.to : others[0].id;
  modal.to = sel;
  const other = playerById(sel), mine = playerById(me.id), sides = [[mine, 'Bạn đưa', 'give'], [other, 'Bạn nhận', 'get']];
  const list = (pid, name) => {
    const tiles = Object.keys(g.props).map(Number).filter(i => g.props[i].owner === pid);
    if (!tiles.length) return '<div class="tNone">Chưa có đất</div>';
    return tiles.map(i => {
      const t = BOARD.tiles[i], s = g.props[i], lock = isPledged(i);
      const sub = [s.houses ? lvName(i, s.houses) : 'Chưa xây', s.mortgaged && 'thế chấp', lock && '🔒 cầm cố'].filter(Boolean).join(' · ');
      return `<label class="tRow"><i style="background:${tileColor(t)}"></i><span><b>${esc(t.name)}</b><small>${sub}</small></span><input type="checkbox" name="${name}" value="${i}" ${lock ? 'disabled' : ''}></label>`;
    }).join('');
  };
  $('modalBody').innerHTML = `${mHead('🤝 Đề nghị trao đổi', 'var(--info)')}
    <div class="fMain tradeMain">
      <label class="tTo">Đổi với <select id="tradeTo">${others.map(o => `<option value="${o.id}" ${o.id === sel ? 'selected' : ''}>${zEmoji(o.zodiac)} ${esc(o.name)} · có ${money(o.money)}</option>`).join('')}</select></label>
      <div class="tCols">${sides.map(([p, title, k]) => `<section class="${k}"><h4>${title}</h4><div class="tList">${list(p.id, k)}</div>
        <div class="tCash"><span>Thêm tiền (tối đa ${money(Math.max(0, p.money))})</span><div><button data-m="${k}" data-d="-50" aria-label="Bớt 50tr">−</button><input id="${k}Money" type="number" inputmode="numeric" min="0" step="10" value="0" aria-label="${title}: tiền (tr)"><button data-m="${k}" data-d="50" aria-label="Thêm 50tr">+</button></div></div></section>`).join('')}</div>
    </div>
    <div class="fFoot"><p id="tradeSum" aria-live="polite"></p><button class="primary" data-a="send" id="tradeSend"></button></div>`;
  $('tradeTo').addEventListener('change', e => { modal.to = e.target.value; tradeModal(); });
  const checked = name => [...document.querySelectorAll(`input[name="${name}"]:checked`)].map(x => Number(x.value));
  const cash = k => Math.max(0, Math.min(Math.max(0, (k === 'give' ? mine : other).money), Math.floor(Number($(k + 'Money').value) || 0)));
  const sum = () => {
    const say = k => { const l = checked(k), o = l.length > 2 ? [`${l.length} ô đất`] : l.map(i => esc(BOARD.tiles[i].name)); if (cash(k)) o.push(money(cash(k))); return o.join(' + '); };
    const a = say('give'), b = say('get');
    $('tradeSum').innerHTML = a || b ? `Bạn đưa <b>${a || 'không gì cả'}</b>, nhận <b>${b || 'không gì cả'}</b>. Nhà trên đất đi theo đất.` : 'Bấm vào ô đất hoặc thêm tiền ở hai bên.';
    $('tradeSend').disabled = !(a || b);
    $('tradeSend').textContent = a || b ? `Gửi cho ${other.name}` : 'Chọn ít nhất 1 thứ để đổi';
  };
  $('modalBody').querySelectorAll('[data-m]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.m, i = $(k + 'Money'); i.value = cash(k) + +b.dataset.d; i.value = cash(k); sum(); }));
  $('modalBody').querySelectorAll('.tRow input, .tCash input').forEach(x => { x.addEventListener('input', sum); x.addEventListener('change', () => { if (x.type === 'number') x.value = cash(x.id.replace('Money', '')); sum(); }); });
  sum();
  wireModal({
    send: () => {
      socket.emit('action', {
        type: 'tradePropose', to: sel,
        giveTiles: checked('give'), getTiles: checked('get'), giveMoney: cash('give'), getMoney: cash('get'),
      }, res => { if (res.error) toastErr(res.error); else closeModal(); });
    },
  });
}

// Tặng tiền cho người khác (lúc nào cũng được, người nhận không cần đồng ý)
function donateModal() {
  const g = S.game;
  const mine = playerById(me.id);
  const others = g.players.filter(p => !p.bankrupt && p.id !== me.id);
  if (!mine || mine.bankrupt || !others.length || g.winner) return closeModal();
  const can = mine.money > 0;
  $('modalBody').innerHTML = `<div class="mhead" style="background:var(--success)">🎁 Tặng tiền</div><div class="mcontent">
    <label>Tặng cho
      <select id="donateTo">${others.map(o => `<option value="${o.id}">${zEmoji(o.zodiac)} ${esc(o.name)} · đang có ${money(o.money)}</option>`).join('')}</select></label>
    <label>Số tiền (tr) · bạn có ${money(mine.money)}<input id="donateAmount" type="number" min="1" step="10" value="50"></label>
    <div class="quick">${[10, 50, 100, 200].map(v => `<button data-a="q" data-v="${v}">${v}</button>`).join('')}</div>
    <div class="muted">Tiền chuyển ngay, người nhận không cần bấm đồng ý. Chỉ tặng được tiền mặt đang có.</div>
    ${can ? '' : '<div class="warn">Bạn không có tiền mặt để tặng.</div>'}
    <div class="mbtns"><button class="gold" data-a="send" ${can ? '' : 'disabled'}>Tặng</button><button data-close>Huỷ</button></div></div>`;
  wireModal({
    q: b => { $('donateAmount').value = b.dataset.v; },
    send: () => {
      const to = $('donateTo').value, amount = Math.floor(Number($('donateAmount').value));
      socket.emit('action', { type: 'donate', to, amount }, res => {
        if (res && res.error) toastErr(res.error);
        else { closeModal(); toast(`Đã tặng ${playerById(to).name} ${money(amount)}`); }
      });
    },
  });
}

// Vay tiền bạn bè: xem các khoản nợ, trả sớm, gửi đề nghị vay mới, thuê người đòi nợ
const hirePick = {}; let hireOpen = null;
function creditModal() {
  const g = S.game;
  const mine = playerById(me.id);
  const others = g.players.filter(p => !p.bankrupt && p.id !== me.id);
  if (!mine || mine.bankrupt || g.winner) return closeModal();
  const owe = g.credits.filter(c => c.borrower === me.id);
  const lent = g.credits.filter(c => c.lender === me.id);
  const nm = id => esc(playerById(id).name), tabs = [['hoi', 'Hỏi vay', 0], ['no', 'Bạn nợ', owe.length], ['cho', 'Cho vay', lent.length]];
  const tab = modal.tab || (owe.length ? 'no' : lent.length ? 'cho' : 'hoi'), sy = $('modalBody').querySelector('.fMain')?.scrollTop || 0;
  modal.tab = tab;
  const sum = l => l.reduce((x, y) => x + y.owed, 0), canAsk = others.length && !g.creditReq;
  $('modalBody').innerHTML = `${mHead('🤲 Vay tiền bạn bè', 'var(--brown)', `<dl><div><dt>Tiền mặt</dt><dd>${money(mine.money)}</dd></div><div><dt>Bạn nợ</dt><dd>${money(sum(owe))}</dd></div><div><dt>Bạn cho vay</dt><dd>${money(sum(lent))}</dd></div></dl>`)}
    <div class="fMain">
    <div class="seg crTabs">${tabs.map(([k, t, n]) => `<button data-a="tab" data-tab="${k}" aria-pressed="${tab === k}">${t}${n ? ` (${n})` : ''}</button>`).join('')}</div>
    ${tab === 'no' ? owe.map(c => `<div class="crCard"><div class="crTop"><span>Nợ <b>${nm(c.lender)}</b><small>Hạn vòng ${c.dueRound}</small></span><b>${money(c.owed)}</b></div>
      ${c.collector ? `<div class="collector">${collectorTag(c.collector)}</div>` : ''}
      <div class="crPay"><input type="number" inputmode="numeric" min="1" step="10" value="${Math.max(0, Math.min(c.owed, mine.money))}" data-rep="${c.id}" aria-label="Số tiền trả (tr)"><button class="primary" data-a="repay" data-id="${c.id}" ${mine.money > 0 ? '' : 'disabled'}>Trả</button></div></div>`).join('') || '<p class="bkNone">Bạn không nợ ai.</p>' : ''}
    ${tab === 'cho' ? lent.map(c => `<div class="crCard"><div class="crTop"><span><b>${nm(c.borrower)}</b> nợ bạn<small>Hạn vòng ${c.dueRound}</small></span><b>${money(c.owed)}</b></div>
      ${c.collector ? `<div class="collector">${collectorTag(c.collector)}</div>` : `<details data-hd="${c.id}" ${hireOpen === c.id ? 'open' : ''}><summary>🧾 Thuê người đi đòi</summary>
        <p>Cuối mỗi vòng tự thu ${money(Math.max(1, Math.ceil(c.owed / 10)))} (10% tổng nợ). Phí ${money(g.collectorFee)}/vòng, trả trước.</p>
        <div class="hirePick">${BOARD.collectors.map((w, k) => `<button data-a="pickW" data-id="${c.id}" data-w="${k}" class="${(hirePick[c.id] ?? 0) === k ? 'on' : ''}" title="${esc(w.lines[0])}"><span>${w.icon}</span>${esc(w.name)}</button>`).join('')}</div>
        <div class="hireRow"><select data-hr="${c.id}" aria-label="Số vòng thuê">${[1, 2, 3, 4, 5].map(v => `<option value="${v}">${v} vòng · ${money(v * g.collectorFee)}</option>`).join('')}</select>
        <button class="gold" data-a="hire" data-id="${c.id}">Thuê đi đòi</button></div></details>`}</div>`).join('') || '<p class="bkNone">Bạn chưa cho ai vay.</p>' : ''}
    ${tab === 'hoi' ? `<label>Vay của
      <select id="crTo">${others.map(o => `<option value="${o.id}">${zEmoji(o.zodiac)} ${esc(o.name)} · có ${money(o.money)}</option>`).join('')}</select></label>
    <div class="tradeGrid">
      <label>Số tiền (tr)<input id="crAmount" type="number" inputmode="numeric" min="10" step="10" value="200"></label>
      <label>Lãi<select id="crRate">${[0, 5, 10, 15, 20, 25, 30, 40, 50].map(v => `<option value="${v}" ${v === 10 ? 'selected' : ''}>${v}%</option>`).join('')}</select></label>
      <label>Hạn trả<select id="crRounds">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(v => `<option value="${v}" ${v === 3 ? 'selected' : ''}>${v} vòng</option>`).join('')}</select></label>
    </div>
    <div class="bkLines"><div><span>Phải trả</span><b id="crNote"></b></div></div>
    <p class="muted">Trả sớm được nhưng vẫn tính đủ lãi. Quá hạn không đủ tiền thì người cho vay được lấy 1 ô đất của bạn.</p>` : ''}
    </div>
    ${tab === 'hoi' ? `<div class="fFoot">${g.creditReq ? '<p>Đang có một đề nghị vay chờ trả lời, hãy chờ xong.</p>' : ''}<button class="gold" data-a="send" ${canAsk ? '' : 'disabled'}>Gửi đề nghị vay</button></div>` : ''}`;
  $('modalBody').querySelector('.fMain').scrollTop = sy;
  $('modalBody').querySelectorAll('[data-hd]').forEach(d => d.addEventListener('toggle', () => { if (d.open) hireOpen = Number(d.dataset.hd); else if (hireOpen === Number(d.dataset.hd)) hireOpen = null; }));
  const note = () => {
    const a = Math.floor(Number($('crAmount').value)) || 0, r = Number($('crRate').value), n = Number($('crRounds').value);
    $('crNote').textContent = `${money(a + Math.round(a * r / 100))} ở vòng ${g.round + n}`;
  };
  if (tab === 'hoi') { ['crAmount', 'crRate', 'crRounds'].forEach(id => $(id).addEventListener('input', note)); note(); }
  wireModal({
    tab: b => { modal.tab = b.dataset.tab; creditModal(); $('modalBody').querySelector('.fMain').scrollTop = 0; },
    pickW: b => { hirePick[b.dataset.id] = Number(b.dataset.w); creditModal(); },
    hire: b => {
      const id = Number(b.dataset.id);
      socket.emit('action', { type: 'collectorHire', id, who: hirePick[id] ?? 0, rounds: Number(document.querySelector(`[data-hr="${id}"]`).value) },
        res => { if (res && res.error) toastErr(res.error); else setTimeout(() => modal && modal.kind === 'credit' && creditModal(), 300); });
    },
    repay: b => {
      const id = Number(b.dataset.id);
      act('creditRepay', { id, amount: Math.floor(Number(document.querySelector(`[data-rep="${id}"]`).value)) });
      setTimeout(() => modal && modal.kind === 'credit' && creditModal(), 400);
    },
    send: () => socket.emit('action', {
      type: 'creditPropose', to: $('crTo').value, amount: Math.floor(Number($('crAmount').value)),
      rate: Number($('crRate').value), rounds: Number($('crRounds').value),
    }, res => { if (res && res.error) toastErr(res.error); else closeModal(); }),
  });
}

// Cho người đòi nợ diễn: chọn 1 trong 4 mức, tiền vào hũ chung, chỉ để vui
function showModal() {
  const g = S.game, mine = playerById(me.id);
  const list = g.credits.filter(c => c.lender === me.id && c.collector);
  if (!mine || g.winner || !isMyTurn() || g.turn.showed || !list.length) return closeModal();
  $('modalBody').innerHTML = `<div class="mhead" style="background:var(--purple)">🎭 Cho người đòi nợ diễn</div><div class="mcontent">
    <div class="muted">Diễn liền 2 lần cho cả bàn xem. Chỉ để vui, không đổi số nợ. Tiền diễn vào hũ chung. Mỗi lượt cho diễn 1 lần.</div>
    ${list.map(c => {
      const w = BOARD.collectors[c.collector.who], b = playerById(c.borrower);
      return `<h5>${w.icon} ${esc(w.name)} → ${pName(b)}</h5><div class="showList">${BOARD.showLevels.map((lv, k) => `
        <button class="lv${k}" data-a="show" data-id="${c.id}" data-lv="${k}" ${mine.money < lv.price ? 'disabled' : ''}>
          <b>${'🔥'.repeat(k + 1)} ${esc(lv.name)} · ${money(lv.price)}</b><small>${esc(w.shows[k].name)}</small></button>`).join('')}</div>`;
    }).join('')}
    <div class="mbtns"><button data-close>Đóng</button></div></div>`;
  wireModal({
    show: b => socket.emit('action', { type: 'collectorShow', id: Number(b.dataset.id), level: Number(b.dataset.lv) },
      res => { if (res && res.error) toastErr(res.error); else closeModal(); }),
  });
}

// Thống kê ván
// Màn kết thúc: tượng người thắng, lý do, bảng hạng, chia sẻ
function endModal() {
  const g = S.game, w = playerById(g.winner), hero = bp.thumbs && bp.thumbs.figureHero(w.zodiac);
  loadThumbs();
  const rank = [...g.players].sort((a, b) => (b.id === g.winner) - (a.id === g.winner) || a.bankrupt - b.bankrupt || b.worth - a.worth);
  const host = S.hostId === me.id;
  $('modalBody').innerHTML = `<div class="endTop" style="--c:${w.color}"><div class="rays"></div>
      ${hero ? `<img src="${hero}" alt="">` : `<div class="emo">${zEmoji(w.zodiac)}</div>`}<i class="podium"></i></div>
    <div class="mcontent end"><div class="endSub">Ván kết thúc · Vòng ${g.round}</div>
      <h2>🏆 ${esc(w.name)} thắng!</h2><div class="endWhy">Vì ${esc(g.winReason)}</div>
      <ol class="rank">${rank.map((p, k) => `<li class="${k ? '' : 'first'}"><b>${k + 1}</b>${zPic(p.zodiac, 'zm')}<span>${esc(p.name)}${p.id === me.id ? ' <em>bạn</em>' : ''}</span>${p.bankrupt ? '<strong class="broke">Phá sản</strong>' : `<strong>${money(p.worth)}</strong>`}</li>`).join('')}</ol>
      ${host ? '<button class="primary big" id="endNew">🔄 Ván mới</button>' : '<div class="muted endWait">Chờ chủ phòng mở ván mới…</div>'}
      <div class="mbtns"><button id="endStats">📊 Thống kê</button><button id="endShare">📤 Chia sẻ</button><button data-close>Xem bàn</button></div></div>`;
  wireModal();
  if (host) $('endNew').addEventListener('click', () => act('newGame'));
  $('endStats').addEventListener('click', () => openModal({ kind: 'stats' }));
  $('endShare').addEventListener('click', () => {
    const text = `🏆 ${w.name} thắng Cờ Tỷ Phú Sài Gòn sau ${g.round} vòng!\n${rank.map((p, k) => `${k + 1}. ${p.name}: ${p.bankrupt ? 'phá sản' : money(p.worth)}`).join('\n')}`, url = location.origin;
    if (navigator.share) navigator.share({ title: 'Cờ Tỷ Phú Sài Gòn', text, url }).catch(() => {});
    else navigator.clipboard?.writeText(`${text}\n${url}`).then(() => toast('Đã chép kết quả, dán vào nhóm chat nhé!'), () => prompt('Chép kết quả:', text));
  });
}

function statsModal() {
  const g = S.game;
  const ps = g.players;
  const best = (key, fn = p => p.stats[key]) => {
    const top = [...ps].sort((a, b) => fn(b) - fn(a))[0];
    return top && fn(top) > 0 ? top : null;
  };
  const awards = [];
  const add = (icon, title, p, val) => { if (p) awards.push(`<div class="award"><span class="ai">${icon}</span><div><b>${title}</b><br>${pName(p)} · ${val}</div></div>`); };
  let r;
  r = best('rentGot'); add('💰', 'Đại gia thu tô', r, r && `thu ${money(r.stats.rentGot)} tiền thuê`);
  r = best('rentPaid'); add('💸', 'Khách trọ chăm chỉ', r, r && `trả ${money(r.stats.rentPaid)} tiền thuê`);
  r = best('buildSpent'); add('🏗️', 'Ông trùm xây dựng', r, r && `xây hết ${money(r.stats.buildSpent)}`);
  r = best('jail'); add('🚔', 'Khách quen nhà tù', r, r && `vào tù ${r.stats.jail} lần`);
  r = best('borrowed'); add('🏦', 'Con nợ ngân hàng', r, r && `vay tổng ${money(r.stats.borrowed)}`);
  r = best('maxMoney'); add('🤑', 'Từng giàu nhất', r, r && `có lúc cầm ${money(r.stats.maxMoney)} tiền mặt`);
  r = best('buyouts'); add('🔁', 'Thánh mua lại', r, r && `${r.stats.buyouts} lần mua lại đất`);
  r = best('auctionsWon'); add('🔨', 'Vua đấu giá', r, r && `thắng ${r.stats.auctionsWon} phiên`);
  r = best('p2pLent'); add('💼', 'Chủ tiệm cầm đồ', r, r && `cho bạn vay ${money(r.stats.p2pLent)}`);
  r = best('donated'); add('💝', 'Tấm lòng vàng', r, r && `tặng ${money(r.stats.donated)} cho bạn bè`);
  r = best('auctionsSold'); add('🏷️', 'Nhà buôn đất', r, r && `bán được ${r.stats.auctionsSold} ô qua đấu giá`);
  const topTile = Object.entries(g.tileRent).sort((a, b) => b[1] - a[1])[0];
  if (topTile) awards.push(`<div class="award"><span class="ai">📍</span><div><b>Ô hái ra tiền</b><br>${esc(BOARD.tiles[topTile[0]].name)} · thu ${money(topTile[1])}</div></div>`);

  // số tiền trong bảng bỏ chữ "tr" cho vừa màn hình điện thoại
  const n = v => v.toLocaleString('vi-VN');
  const rows = [
    ['Thu tiền thuê', p => p.stats.rentGot], ['Trả tiền thuê', p => p.stats.rentPaid], ['Chi xây dựng', p => p.stats.buildSpent], ['Đất đã mua', p => p.stats.bought],
    ['Qua Bắt đầu', p => p.stats.passGo], ['Rút thẻ', p => p.stats.cards], ['Đã vay ngân hàng', p => p.stats.borrowed], ['Trả lãi', p => p.stats.interest],
    ['Vay của bạn', p => p.stats.p2pBorrowed], ['Cho bạn vay', p => p.stats.p2pLent], ['Trao đổi', p => p.stats.trades], ['Vào tù', p => p.stats.jail],
    ['Siết đất', p => p.stats.seized], ['Đã tặng', p => p.stats.donated], ['Được tặng', p => p.stats.received], ['Huy hiệu', p => p.badges.length],
  ];
  const sorted = [...ps].sort((a, b) => (b.id === g.winner) - (a.id === g.winner) || b.worth - a.worth);
  const winner = g.winner && playerById(g.winner), top = Math.max(1, ...ps.map(p => p.worth));
  const some = rows.filter(([, f]) => ps.some(p => f(p) > 0)), main = some.slice(0, 7), rest = [...some.slice(7), ...rows.filter(r => !some.includes(r))];
  const table = (list, label) => `<table class="stats" aria-label="${label}"><thead><tr><th scope="col">Số liệu<br><small>tiền: triệu</small></th>${sorted.map(p => `<th scope="col" title="${esc(p.name)}">${zEmoji(p.zodiac)}<span>${esc(p.name)}</span></th>`).join('')}</tr></thead>
    <tbody>${list.map(([t, f]) => { const m = Math.max(...ps.map(f)), solo = m > 0 && ps.filter(p => f(p) === m).length === 1;
      return `<tr><th scope="row">${t}</th>${sorted.map(p => `<td${solo && f(p) === m ? ' class="hi"' : ''}>${n(f(p))}</td>`).join('')}</tr>`; }).join('')}</tbody></table>`;
  const old = $('modalBody').querySelector('.fMain.st'), sy = old ? old.scrollTop : 0, open = !!(old && old.querySelector('details[open]'));
  $('modalBody').innerHTML = `${mHead(`📊 Thống kê · Vòng ${g.round}`, 'var(--brown)')}<div class="fMain st">
    ${winner ? `<div class="stWin">🏆 <b>${pName(winner)}</b> thắng vì ${esc(g.winReason)}</div>` : ''}
    <ol class="stRank">${sorted.map((p, k) => `<li class="${p.id === me.id ? 'me' : ''}" style="--c:${p.color}"><b class="no">${k + 1}</b>${zPic(p.zodiac, 'zs')}<div><div class="l1"><b>${esc(p.name)}${p.id === me.id ? ' (bạn)' : ''}${p.bankrupt ? ' 💀' : ''}</b><b>${money(p.worth)}</b></div>
      <div class="bar"><i style="width:${Math.max(0, Math.round(p.worth / top * 100))}%"></i></div><small>Tiền mặt ${money(p.money)}${p.badges.length ? ' · ' + p.badges.map(k2 => `<span title="${esc(BOARD.badges[k2].name)}">${BOARD.badges[k2].icon}</span>`).join('') : ''}</small></div></li>`).join('')}</ol>
    ${awards.length ? `<div class="awards">${awards.slice(0, 4).join('')}</div>` : ''}
    ${main.length ? table(main, 'Số liệu chính') : '<p class="muted">Ván mới bắt đầu, chưa có số liệu.</p>'}
    <details ${open ? 'open' : ''}><summary>Xem đủ</summary>${awards.length > 4 ? `<div class="awards">${awards.slice(4).join('')}</div>` : ''}${rest.length ? table(rest, 'Số liệu còn lại') : ''}</details>
  </div>`;
  $('modalBody').querySelector('.fMain').scrollTop = sy;
  loadThumbs();
  wireModal();
}

// ---------------- Socket ----------------
function rejoin() {
  if (!me) return;
  let save = null;   // bản lưu đã mã hoá: máy chủ vừa khởi động lại thì dựng lại ván từ đây
  try { const v = JSON.parse(localStorage.getItem('ctp_save')); if (v && v.code === me.code) save = v.data; } catch { /* bỏ qua */ }
  socket.emit('join', { code: me.code, token: me.token, save }, res => {
    if (res.error) { toastErr(res.error); clearSession(); render(); }
  });
}
socket.on('connect', () => { clearTimeout(lostTimer); netBar(''); rejoin(); });
socket.on('save', v => { if (me && v.code === me.code) try { localStorage.setItem('ctp_save', JSON.stringify(v)); } catch { /* hết chỗ thì thôi */ } });
// Mất mạng hoặc máy chủ đang khởi động lại: báo để khỏi tưởng bị treo (chớp nhoáng dưới 1 giây thì thôi)
let lostTimer = null;
const netBar = t => { $('netBar').textContent = t; $('netBar').classList.toggle('hidden', !t); };
socket.on('disconnect', () => { clearTimeout(lostTimer); if (me) lostTimer = setTimeout(() => netBar('📶 Mất kết nối, đang nối lại… Ván vẫn được giữ.'), 1000); });
socket.on('state', s => {
  const prev = S && S.game;
  S = s;
  netBar(s.hold ? '⏳ Đang khôi phục ván, chờ mọi người vào lại…' : '');
  if (S.game && prev) reactToChanges(prev, S.game);
  render();
  prevGame = S.game;
});
socket.on('emote', ({ id, e }) => {
  if (board3d) board3d.emote(id, e);
  play('emote');
});

// ---------------- Sự kiện giao diện ----------------
const params = new URLSearchParams(location.search);
if (params.get('room')) $('codeInput').value = params.get('room').toUpperCase();
if (me && params.get('room') && params.get('room').toUpperCase() !== me.code) clearSession();
$('nameInput').value = localStorage.getItem('ctp_name') || '';

function getName() {
  const n = $('nameInput').value.trim();
  if (!n) { fieldErr('nameInput', 'Hãy nhập tên của bạn'); return null; }
  localStorage.setItem('ctp_name', n);
  return n;
}
$('quickRulesBtn').addEventListener('click', quickRules);
setupInstall($('installBtn'), () => {
  modal = { kind: 'quick' }; $('modalBody').classList.remove('wideModal');
  $('modalBody').innerHTML = `<div class="mhead" style="background:var(--brand)">📲 Cài như app</div><div class="mcontent"><ol class="qrules">${installSteps().map((t, i) => `<li><i class="stepNo">${i + 1}</i><div>${t}</div></li>`).join('')}</ol>
    <div class="mbtns"><button class="primary" data-close>Đã hiểu</button></div></div>`;
  wireModal(); revealModal();
});
// Mở từ link mời: nút vào phòng thành nút chính. Enter ở ô nào thì bấm nút của ô đó
const invited = () => $('codeInput').value.trim().length === 5;
const syncJoin = () => { $('joinBtn').classList.toggle('primary', invited()); $('joinBtn').classList.toggle('gold', !invited()); $('createBtn').classList.toggle('primary', !invited()); };
$('codeInput').addEventListener('input', syncJoin); syncJoin();
$('codeInput').addEventListener('keydown', e => { if (e.key === 'Enter') $('joinBtn').click(); });
$('nameInput').addEventListener('keydown', e => { if (e.key === 'Enter') $(invited() ? 'joinBtn' : 'createBtn').click(); });
$('createBtn').addEventListener('click', () => {
  const name = getName(); if (!name) return;
  busy($('createBtn'), true, 'Đang tạo phòng…');
  socket.emit('create', { name }, res => { busy($('createBtn'), false); if (res.error) return toastErr(res.error); saveSession(res); });
});
$('joinBtn').addEventListener('click', () => {
  const name = getName(); if (!name) return;
  const code = $('codeInput').value.trim().toUpperCase();
  if (!code) return fieldErr('codeInput', 'Hãy nhập mã phòng');
  busy($('joinBtn'), true, 'Đang vào…');
  socket.emit('join', { code, name }, res => { busy($('joinBtn'), false); if (res.error) return fieldErr('codeInput', res.error); saveSession(res); });
});
['nameInput', 'codeInput'].forEach(id => $(id).addEventListener('input', () => fieldErr(id)));
socket.on('disconnect', () => { busy($('createBtn'), false); busy($('joinBtn'), false); });   // máy chủ sẽ không trả lời lần bấm cũ nữa
const ytForm = open => { yt.form = open; renderYt(); if (open) $('ytLink').focus(); };
$('ytOpen').addEventListener('click', () => ytForm(true));
$('ytChange').addEventListener('click', () => ytForm(true));
$('ytLink').addEventListener('keydown', e => { if (e.key === 'Escape') ytForm(false); });
$('ytForm').addEventListener('submit', e => {
  e.preventDefault();
  const link = $('ytLink').value.trim();
  if (!link) return ytForm(false);
  socket.emit('youtube', link, res => { if (res.error) return toastErr(res.error); $('ytLink').value = ''; });
});
$('ytSync').addEventListener('click', ytPlay);
$('ytMine').addEventListener('click', () => { yt.off = yt.off === S.yt.seq ? 0 : S.yt.seq; renderYt(); });
$('ytStop').addEventListener('click', () => socket.emit('youtube', null, res => { if (res.error) toastErr(res.error); }));
$('zodiacGrid').addEventListener('click', e => {
  const b = e.target.closest('[data-z]');
  if (b) socket.emit('pickZodiac', { zodiac: Number(b.dataset.z) }, res => { if (res.error) toastErr(res.error); });
});
document.querySelectorAll('[data-set]').forEach(el => el.addEventListener('change', () => {
  const k = el.dataset.set;
  let input;
  if (k === 'limit') {
    const v = el.value;
    input = { limitRounds: v[0] === 'r' ? Number(v.slice(1)) : 0, limitMinutes: v[0] === 'm' ? Number(v.slice(1)) : 0 };
  } else input = { [k]: el.type === 'checkbox' ? el.checked : Number(el.value) };
  socket.emit('settings', input, res => { if (res.error) toastErr(res.error); });
}));
document.querySelectorAll('#sizePick button').forEach(b => b.addEventListener('click', () =>
  socket.emit('settings', { boardSize: +b.dataset.size }, res => { if (res.error) toastErr(res.error); })));
if (innerWidth > 900) $('settingsBox').open = true;   // máy tính đủ chỗ: mở sẵn luật ở cột phải
$('settingsBox').addEventListener('toggle', () => { if (!S || S.game) return; renderLobby(); if ($('settingsBox').open && innerWidth <= 900) $('settingsBox').scrollIntoView({ block: 'start', behavior: calm.matches ? 'auto' : 'smooth' }); });
$('startBtn').addEventListener('click', () => socket.emit('start', null, res => { if (res.error) toastErr(res.error); }));
$('copyBtn').addEventListener('click', () => {
  const link = `${location.origin}${location.pathname}?room=${S.code}`;
  navigator.clipboard?.writeText(link).then(() => toast('Đã chép link mời, dán gửi bạn bè nhé!'), () => prompt('Sao chép link này:', link));
});
$('leaveBtn').addEventListener('click', () => ask('Rời phòng chờ này?', 'Rời phòng').then(ok => { if (ok && S && !S.game) { socket.emit('leave'); clearSession(); render(); } }));
$('viewBtn').addEventListener('click', () => board3d && board3d.resetView());
$('followBtn').addEventListener('click', () => {
  if (!board3d) return;
  board3d.setFollow(!board3d.follow);
  setSwitch($('followBtn'), board3d.follow);
  toast(board3d.follow ? 'Camera sẽ theo quân cờ đang đi' : 'Đã tắt camera theo quân cờ');
});
$('sfxBtn').addEventListener('click', () => { const on = toggleSfx(); setSwitch($('sfxBtn'), on); $('sfxBtn').querySelector('i').textContent = on ? '🔊' : '🔇'; });
$('musicBtn').addEventListener('click', () => { const on = toggleMusic(); setSwitch($('musicBtn'), on); });
$('sfxBtn').querySelector('i').textContent = soundState.sfx ? '🔊' : '🔇';
// menu ⋯: các nút ít dùng (camera, âm thanh, kết thúc ván)
// Độ sáng cảnh 3D: mỗi máy tự chỉnh, tự nhớ
function setBright(v) {
  brightness = Math.min(140, Math.max(60, Math.round(v) || 100));
  $('brightRange').value = brightness; $('brightReset').textContent = `${brightness}%`;
  if (board3d) board3d.setBrightness(brightness / 100);
}
setBright(brightness);
const keepBright = () => { try { localStorage.setItem('ctp_bright', brightness); } catch { /* bỏ qua */ } };
$('brightRange').addEventListener('input', e => setBright(+e.target.value));
$('brightRange').addEventListener('change', keepBright);
$('brightReset').addEventListener('click', () => { setBright(100); keepBright(); });
const setMore = open => { if (!open && $('moreMenu').contains(document.activeElement)) $('moreBtn').focus(); $('moreMenu').classList.toggle('hidden', !open); $('moreBtn').setAttribute('aria-expanded', open); };
$('moreBtn').addEventListener('click', e => { e.stopPropagation(); setMore($('moreMenu').classList.contains('hidden')); });
$('moreMenu').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.id === 'brightReset') return; setMore(false); if (b.dataset.fwd) $(b.dataset.fwd).click(); });
document.addEventListener('click', e => { if (!e.target.closest('#moreMenu, #moreBtn')) setMore(false); });
$('endGameBtn').addEventListener('click', () => { ask('Kết thúc ván ngay? Người có tổng tài sản cao nhất sẽ thắng.', 'Kết thúc ván').then(ok => { if (ok && S && S.game && !S.game.winner) act('endGame'); }); });
// bảng sự kiện: bấm để mở lại / thu gọn
let eventKey = null, eventTimer = null;
function expandEvent() {
  $('eventText').classList.remove('mini'); clearTimeout(eventTimer);
  eventTimer = setTimeout(() => $('eventText').classList.add('mini'), 4000);
}
$('eventText').addEventListener('click', () => { if ($('eventText').classList.contains('mini')) expandEvent(); else { clearTimeout(eventTimer); $('eventText').classList.add('mini'); } });
// Nhật ký / Trò chuyện: 2 tab trên điện thoại
let tab = 'logPanel';
function setTab(t) {
  tab = t;
  document.querySelectorAll('#tabs button').forEach(b => { const on = b.dataset.tab === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
  for (const id of ['logPanel', 'chatPanel']) $(id).classList.toggle('tabOff', id !== t);
  if (t === 'chatPanel') $('chatDot').classList.add('hidden');
}
$('tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });
$('tabs').addEventListener('keydown', e => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; setTab(tab === 'logPanel' ? 'chatPanel' : 'logPanel'); $('tabs').querySelector('.on').focus(); });
setTab('logPanel');
setSwitch($('sfxBtn'), soundState.sfx);
setSwitch($('musicBtn'), soundState.music);
$('bankBtn').addEventListener('click', () => openModal({ kind: 'bank' }));
$('tradeBtn').addEventListener('click', () => openModal({ kind: 'trade' }));
$('donateBtn').addEventListener('click', () => openModal({ kind: 'donate' }));
$('creditBtn').addEventListener('click', () => openModal({ kind: 'credit' }));
$('tilesBtn').addEventListener('click', () => openModal({ kind: 'tiles' }));
$('statsBtn').addEventListener('click', () => openModal({ kind: 'stats' }));
$('chatForm').addEventListener('submit', e => {
  e.preventDefault();
  const v = $('chatInput').value.trim();
  if (v) socket.emit('chat', v);
  $('chatInput').value = '';
});

fetch('board.json').then(r => r.json()).then(b => {
  BOARD = b;
  const EMO = { '😂': 'cười', '😡': 'giận', '😭': 'khóc', '💸': 'tiền bay', '👏': 'vỗ tay', '🔥': 'cháy', '🙏': 'xin', '😎': 'ngầu' };
  $('emoteBar').innerHTML = b.emotes.map(e => `<button data-e="${e}" title="Gửi ${e} ${EMO[e] || ''}" aria-label="Gửi biểu cảm ${EMO[e] || e}">${e}</button>`).join('');
  $('emoteBar').addEventListener('click', ev => {
    const btn = ev.target.closest('[data-e]');
    if (btn) socket.emit('emote', btn.dataset.e);
  });
  render();
});

// ---------- Đường lên đỉnh Olympia / câu hỏi nâng tầng: ai cũng xem được, chỉ người chơi bấm được ----------
function renderQuiz(g) {
  let box = $('quizBox');
  if (!box) { box = document.createElement('div'); box.id = 'quizBox'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Câu hỏi'); box.className = 'hidden'; document.body.appendChild(box); }
  const z = g && g.quiz;
  if (!z) { leaveLayer(box); box.classList.add('hidden'); quizKey = ''; clearInterval(quizTimer); quizTimer = null; return; }
  // vừa có kết quả câu trước: phát âm thanh đúng/sai
  const lk = z.last ? `${z.seq}:${z.last.seq}` : '';
  if (lk && lk !== quizLastSeen) { quizLastSeen = lk; play(z.last.ok ? 'coin' : 'pay'); }
  const reveal = z.last && performance.now() < quizDeadline - z.seconds * 1000;
  const key = `${z.seq}:${z.step}:${reveal ? 'r' : 'q'}`;
  if (key !== quizKey) {
    quizKey = key;
    const p = playerById(z.player), mine = z.player === me.id;
    const shown = reveal ? z.last : z;
    const no = reveal ? z.last.seq : z.step + 1;
    const P = z.rules, build = z.mode === 'build';
    const rungs = build ? [['1 câu hỏi', `đúng → nâng ${esc(lvName(z.tile, z.level))}`]]
      : [['Câu 1', `đúng: ${money(P.pay[1])} · sai: 🚔 tù ${P.jail} lượt${P.fine ? ` −${money(P.fine)}` : ''}`], ['Câu 2', `đúng: ${money(P.pay[2])}`], ['Câu 3', `đúng: ${money(P.pay[3])} + ${money(P.collect)}/người`]];
    const ladder = rungs
      .map(([a, b], k) => `<div class="${k + 1 === no ? 'on' : k + 1 < no ? 'done' : ''}"><b>${a}</b><span>${b}</span></div>`).join('');
    box.innerHTML = `<div class="qz">
      <div class="qzHead">${build ? '🏗️ NÂNG TẦNG KHÁCH SẠN' : `🏔️ ĐƯỜNG LÊN ĐỈNH OLYMPIA · GÓI ${z.pack}`} · <span style="color:${p ? inkP(p.color, 1) : '#fff'}">${esc(p ? p.name : '?')}</span></div>
      <div class="qzLadder${build ? ' one' : ''}">${ladder}</div>
      <div class="qzSubj">${reveal ? (z.last.ok ? '✅ Chính xác!' : '❌ Sai rồi!') : `${z.icon} ${esc(z.subj)}`} · Câu ${no}/${z.total}</div>
      <div class="qzQ">${esc(shown.q)}</div>
      <div class="qzA">${shown.a.map((t, k) => {
        const cls = reveal ? (k === z.last.correct ? 'right' : k === z.last.chosen ? 'wrong' : '') : '';
        return `<button data-qa="${k}" class="${cls}" ${mine && !reveal ? '' : 'disabled'}><b>${'ABCD'[k]}.</b> ${esc(t)}</button>`;
      }).join('')}</div>
      <div class="qzBar"><i></i><span></span></div>
      ${mine ? '' : '<div class="muted">Đang xem người khác trả lời…</div>'}
    </div>`;
    box.querySelectorAll('[data-qa]').forEach(b => b.addEventListener('click', () => {
      const k = `${z.seq}:${z.step}`;
      if (quizSent === k) return;
      quizSent = k; b.classList.add('picked');
      box.querySelectorAll('[data-qa]').forEach(x => { x.disabled = true; });
      act('quizAnswer', { choice: Number(b.dataset.qa) });
    }));
  }
  if (box.classList.contains('hidden')) { box.classList.remove('hidden'); if (z.player === me.id) enterLayer(box); }
  if (!quizTimer) {
    let lastSec = null;
    quizTimer = setInterval(() => {
      const zz = S && S.game && S.game.quiz;
      if (!zz || quizDeadline == null) return;
      const left = Math.max(0, quizDeadline - performance.now()), total = zz.seconds * 1000;
      const rev = zz.last && left > total;
      if ((rev ? 'r' : 'q') !== quizKey.split(':')[2]) return renderQuiz(S.game);     // hết phần xem đáp án → hiện câu mới
      const bar = $('quizBox').querySelector('.qzBar');
      if (!bar) return;
      const l = rev ? total : left, sec = Math.ceil(l / 1000);
      bar.querySelector('i').style.width = `${(l / total) * 100}%`;
      bar.classList.toggle('hurry', !rev && sec <= 3);
      bar.querySelector('span').textContent = rev ? '' : `${sec}s`;
      if (!rev && sec <= 3 && sec !== lastSec && sec > 0) play('tick');
      lastSec = sec;
    }, 100);
  }
}
