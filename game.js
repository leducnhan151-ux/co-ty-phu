'use strict';
const { makeBoard, BOARD_SIZES, TILES: TILES40, GROUPS, CHANCE, CHEST, LEVELS, HOTEL, TOWER_ROUND, PLEDGE_ROUND, BUS_LEVELS, BUS_COST, BUS_MULT, UTIL_LEVELS, UTIL_COST, UTIL_MULT, EVENTS, WHEEL, BADGES, COLLECTORS, SHOW_LEVELS } = require('./board');
const { QUIZ, PACKS, BUILD_PACK, QUIZ_REVEAL_MS } = require('./quiz');

const JAIL_FINE = 50;
const OWNABLE = ['property', 'airport', 'utility'];
const LOAN_RATIO = 0.5;       // vay tối đa 50% tài sản ròng
const LOAN_INTEREST = 0.1;    // lãi 10% mỗi lần qua Bắt đầu
const LOAN_ROUNDS = 5;        // mỗi khoản vay ngân hàng có hạn trả gốc 5 vòng
const BUY_BUILD_MAX = 2;       // vừa mua đất: được xây thẳng tới Nhà phố
const POT_STEP = 2.5;         // nổ hũ: tổng 2 xúc xắc × 2,5% (tối đa 30%)
const COLLECTOR_FEE = 20;     // thuê người đòi nợ: 20tr mỗi vòng, trả trọn gói lúc thuê
const COLLECTOR_MAX = 5;      // thuê tối đa 5 vòng mỗi lần
const COLLECT_PCT = 10;       // cuối mỗi vòng tự thu 10% tổng nợ lúc thuê
const BIG_DIE_CHANCE = 0.1;   // đầu mỗi vòng 10% có xúc xắc khổng lồ lăn qua một cạnh bàn
const AUCTION_MS = 12000;     // thời gian đấu giá ban đầu
const AUCTION_BID_MS = 7000;  // mỗi lần trả giá, đồng hồ còn ít nhất 7 giây
const BANK_AUCTION_ROUND = 40;   // từ vòng này, đất trống bị bỏ qua thì ngân hàng đem đấu giá
const BANK_AUCTION_CUT = 20;     // % giá trúng chia cho người đạp vô mà không mua, còn lại vào hũ
const BANK_BUILD_MAX = 3;        // trúng đấu giá của ngân hàng: được xây ngay tới Biệt thự
const RENO_MAX = 3;            // số bậc tân trang nhà (thẻ sửa chữa)
const BLACKOUT_ROUNDS = 3;       // thẻ Cúp điện: ô bị cúp không thu tiền thuê thêm 3 vòng nữa
const SEASON_ROUNDS = 10, SEASONS = 5;   // cứ 10 vòng đổi mùa trên bàn (chỉ là hình ảnh)
const BANK_BUILD_MS = 15000;     // thời gian chọn cấp xây sau khi trúng

const DEFAULT_SETTINGS = {
  diceCount: 2,
  quickWin: true,      // thắng ngay khi độc quyền 3 nhóm màu hoặc 1 cạnh
  events: true,        // sự kiện mỗi vòng
  buyout: true,        // mua lại đất người khác giá gấp đôi
  auction: true,       // chủ đất được đem đất ra đấu giá
  bankAuction: true,   // từ vòng 40: không mua đất trống thì ngân hàng đem đấu giá
  attackCards: true,   // thẻ tấn công Cúp điện, Bão trong bộ Cơ hội
  goBonus: true,       // dừng đúng ô Bắt đầu: tung thêm hoặc nâng 1 nhà miễn phí
  limitRounds: 0,      // 0 = không giới hạn
  limitMinutes: 0,
  turnSeconds: 60,     // 0 = không giới hạn thời gian mỗi lượt
  autoEnd: true,       // đi xong tự kết thúc lượt sau 3 giây
  boardSize: 40,       // số ô bàn cờ: 40/60
  houseLimit: false,   // kho nhà chung của ngân hàng: bàn 40 có 32 nhà + 12 khách sạn, bàn 60 có 48 + 18
};
const AUTO_END_MS = 3000;
const SPIN_MS = 5000;         // xúc xắc quay tối đa 5 giây rồi tự dừng
const SEIZE_MS = 30000;
const BET_MIN = 50, BET_MAX = 500, XD_SEC = 20, XD_INVITE = 10;
// Xì dách: A tính 11/10/1 khi có 2 lá, 10/1 khi từ 3 lá. Thắng/thua nhân theo bài của bên thắng.
const XD_MULT = { xiban: 3, xidach: 2, ngulinh: 2, diem: 1, quac: 1 };
const XD_RANK = { xiban: 4, xidach: 3, ngulinh: 2, diem: 1, quac: 0 };
function xdHand(cards) {
  const rk = c => c.slice(0, -1);
  let sum = 0, aces = 0;
  for (const c of cards) { const r = rk(c); if (r === 'A') aces++; else sum += 'JQK'.includes(r) ? 10 : Number(r); }
  const opts = cards.length <= 2 ? [11, 10, 1] : [10, 1];
  let tot = [sum];
  for (let k = 0; k < aces; k++) tot = tot.flatMap(t => opts.map(v => t + v));
  const ok = tot.filter(t => t <= 21), pts = ok.length ? Math.max(...ok) : Math.min(...tot);
  const ten = c => ['10', 'J', 'Q', 'K'].includes(rk(c));
  let kind = 'diem';
  if (cards.length === 2 && aces === 2) kind = 'xiban';
  else if (cards.length === 2 && aces === 1 && cards.some(ten)) kind = 'xidach';
  else if (pts > 21) kind = 'quac';
  else if (cards.length === 5) kind = 'ngulinh';
  return { pts, kind };
}
// Điểm xếp hạng khi solo: Xì bàng > Xì dách > Ngũ linh (ít điểm hơn thắng) > điểm cao; quắc = -1
function xdScore(h) { return h.kind === 'quac' ? -1 : XD_RANK[h.kind] * 100 + (h.kind === 'diem' ? h.pts : h.kind === 'ngulinh' ? 30 - h.pts : 0); }
// Kết quả cho người chơi: số dương = thắng ×n, âm = thua ×n, 0 = hòa
function xdCompare(me, dl) {
  if (me.kind === 'quac' && dl.kind === 'quac') return 0;
  if (me.kind === 'quac') return -XD_MULT[dl.kind];
  if (dl.kind === 'quac') return XD_MULT[me.kind];
  if (XD_RANK[me.kind] !== XD_RANK[dl.kind]) return XD_RANK[me.kind] > XD_RANK[dl.kind] ? XD_MULT[me.kind] : -XD_MULT[dl.kind];
  if (me.kind === 'diem') return Math.sign(me.pts - dl.pts);
  if (me.kind === 'ngulinh') return Math.sign(dl.pts - me.pts) * 2;   // Ngũ linh gặp nhau: ít điểm hơn thắng
  return 0;
}
const HELD_MAX = 2;            // giữ tối đa 2 thẻ để dành
const HELD_TURNS = 5;          // sau 5 lượt của mình chưa mở thì tự mở       // chủ nợ có 30 giây để chọn ô đất khi con nợ quá hạn
// Hành động làm được bất cứ lúc nào (kể cả lúc đang đấu giá, đang tung xúc xắc)
const ANYTIME = ['donate', 'creditPropose', 'creditAccept', 'creditDecline', 'creditCancel', 'creditRepay', 'creditSeize', 'creditDue', 'collectorHire'];

function normalizeSettings(input = {}, base = DEFAULT_SETTINGS) {
  const s = { ...base };
  const pick = (k, allowed) => { if (k in input && allowed.includes(Number(input[k]))) s[k] = Number(input[k]); };
  pick('diceCount', [1, 2]);
  pick('boardSize', BOARD_SIZES);
  pick('limitRounds', [0, 10, 15, 20, 30]);
  pick('limitMinutes', [0, 30, 45, 60, 90]);
  pick('turnSeconds', [0, 30, 60, 90, 120]);
  for (const k of ['quickWin', 'events', 'buyout', 'auction', 'bankAuction', 'autoEnd', 'houseLimit', 'attackCards', 'goBonus']) if (k in input) s[k] = !!input[k];
  if (s.limitRounds && s.limitMinutes) {
    // chỉ dùng một kiểu giới hạn: kiểu vừa được chọn
    if ('limitRounds' in input && Number(input.limitRounds)) s.limitMinutes = 0; else s.limitRounds = 0;
  }
  return s;
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Thông tin bàn cờ theo số ô (40/60), tính sẵn một lần cho mỗi cỡ
const boardInfo = {};
function getBoard(size) {
  const b = makeBoard(size);
  if (boardInfo[b.size]) return boardInfo[b.size];
  const T = b.tiles, q = 10, idx = ty => T.map((t, i) => (t.type === ty ? i : -1)).filter(i => i >= 0);
  const groupTiles = {};
  T.forEach((t, i) => { if (t.type === 'property') (groupTiles[t.group] = groupTiles[t.group] || []).push(i); });
  const sideTiles = [0, 1, 2, 3].map(sd => T.map((t, i) => i).filter(i => i > sd * q && i < (sd + 1) * q && T[i].type === 'property'));
  // ô đích của thẻ "đi tới": tìm theo tên ô trên bàn 40 (vòng ngoài luôn là bàn 40)
  const posOf = i40 => { const n = TILES40[i40].name; const k = T.findIndex(t => t.name === n); return k < 0 ? 0 : k; };
  // Vòng trong (bàn 60): route = { g: vào ở cửa thứ mấy, k: vị trí trong vòng (-1 = đang đứng ở bến, lượt sau vào), n: số ô đã đi trong vòng, out: đã đổ đôi nên được ra }
  // Ra vòng ngoài khi tới 1 cửa mà đã đổ đôi trong vòng, hoặc đã đi đủ 1 vòng (về lại đúng cửa vào).
  const roads = b.roads || [], ring = roads[0] || null, RL = ring ? ring.tiles.length : 0, STEP = ring ? RL / ring.gates.length : 0;
  const ringAt = {}, entry = {};
  if (ring) { ring.tiles.forEach((t, k) => { ringAt[t] = k; }); ring.gates.forEach((t, g) => { entry[t] = g; }); }
  // route của người vừa bay thẳng vào ô thứ k trong vòng: coi như vào từ cửa liền trước
  const routeAt = pos => (ringAt[pos] == null ? null : { g: Math.floor(ringAt[pos] / STEP), k: ringAt[pos], n: ringAt[pos] % STEP + 1, out: false });
  // Đi n ô (âm = lùi). Trả về ô tới, route mới, đường đi, số lần qua Bắt đầu, exited: bước cuối vừa ra khỏi vòng trong, left: ra ở bến nào
  // turn: lượt tung đôi, đi ngang qua cửa vào (chưa phải bước cuối) thì rẽ luôn vào vòng trong, tối đa 1 lần
  const walk = (pos, route, n, turn = false) => {
    const path = []; let go = 0, exited = false, turned = null, left = null;
    route = route ? { ...route } : null;
    for (let s = 0; s < Math.abs(n); s++) {
      exited = false;
      if (n > 0) {
        if (route) {
          const next = route.k < 0 ? route.g * STEP : (route.k + 1) % RL;
          if (route.k >= 0 && next % STEP === 0 && (route.out || route.n >= RL)) {
            pos = left = ring.gates[next / STEP]; exited = true; route = null; turn = false;   // vừa ra thì không rẽ vào lại trong cùng lượt
          } else { route.k = next; route.n++; pos = ring.tiles[next]; }
        } else {
          pos = (pos + 1) % 40; if (pos === 0) go++;
          if (turn && turned == null && s < n - 1 && entry[pos] != null) { route = { g: entry[pos], k: -1, n: 0, out: false }; turned = pos; }
        }
      } else if (route && route.k >= 0) {
        if (route.n > 1) { route.k = (route.k + RL - 1) % RL; route.n--; pos = ring.tiles[route.k]; } else { pos = ring.gates[route.g]; route = null; }
      } else { route = null; pos = (pos + 39) % 40; }
      path.push(pos);
    }
    return { pos, route, path, go, exited, turned, left };
  };
  return (boardInfo[b.size] = { size: b.size, q, T, groups: b.groups, groupTiles, sideTiles, jail: q,
    airports: idx('airport'), utilities: idx('utility'), startMoney: b.startMoney, go: b.go, posOf,
    roads, ring, entry, routeAt, walk });
}

class Game {
  constructor(members, opts = {}) {
    this.now = opts.clock || Date.now;
    this.settings = normalizeSettings(opts);
    this.B = getBoard(this.settings.boardSize);
    this.diceCount = this.settings.diceCount;
    this.players = shuffle(members.map(m => ({
      id: m.id, name: m.name, color: m.color, zodiac: m.zodiac ?? 0,
      money: this.B.startMoney, loan: 0, bankLoans: [], pos: 0, route: null, trail: null, inJail: false, jailTurns: 0, jailLock: 0,
      jailCards: [], heldCards: [], badges: [], betStreak: 0, bankrupt: false, debtTo: null, debtLast: 0, flat: 0,
      stats: { rentPaid: 0, rentGot: 0, jail: 0, bought: 0, buildSpent: 0, borrowed: 0, interest: 0,
        cards: 0, passGo: 0, maxMoney: this.B.startMoney, auctionsWon: 0, auctionsSold: 0, donated: 0, received: 0, p2pLent: 0, p2pBorrowed: 0, seized: 0, buyouts: 0, trades: 0, taxPaid: 0 },
    })));
    this.props = {};
    this.B.T.forEach((t, i) => {
      if (OWNABLE.includes(t.type)) this.props[i] = { owner: null, houses: 0, mortgaged: false };
    });
    this.tileRent = {};
    this.decks = {
      chance: shuffle(CHANCE.map((_, i) => i).filter(i => this.settings.attackCards || !CHANCE[i].attack)),
      chest: shuffle(CHEST.map((_, i) => i)),
    };
    this.cur = 0;
    this.round = 1;
    this.season0 = Math.floor(Math.random() * SEASONS);   // mùa lúc mở ván
    this.fullSets = {};     // nhóm màu -> người đang giữ trọn bộ
    this.nearWin = [];      // người sắp thắng nhanh { player, why: 'groups' | 'side', side, tile }
    this.startedAt = this.now();
    this.dice = [1, 1];
    this.seq = 0;
    this.cardSeq = 0;
    this.lastCard = null;
    this.log = [];
    this.winner = null;
    this.winReason = '';
    this.pot = 0;           // hũ tiền chung (thuế, phạt, thẻ phạt, thua cược)
    this.wheel = null;      // vòng quay may mắn { until, result, seq, player }
    this.wheelSeq = 0;
    this.quiz = null; this.quizSeq = 0;
    this.xd = null;         // ván Xì dách đang chơi / vừa xong
    this.xdSeq = 0;
    this.news = [];         // tin nóng cho biểu ngữ giữa màn hình (bị bắt, trả thuê lớn, huy hiệu...)
    this.newsSeq = 0;
    this.event = null;      // sự kiện của vòng hiện tại
    this.auction = null;    // { tile, seller, floor, bid, bidder, endsAt }
    this.trade = null;      // đề nghị trao đổi đang chờ
    this.autoEndAt = null;  // thời điểm tự kết thúc lượt
    this.spinUntil = null;  // xúc xắc đang quay (chờ bấm Dừng)
    this.credits = [];      // khoản vay giữa người chơi { id, borrower, lender, amount, owed, rate, dueRound }
    this.creditReq = null;  // đề nghị vay đang chờ người cho vay trả lời
    this.seizures = [];     // khoản vay bạn đến hạn: chủ nợ chọn đòi tiền hay siết đất { id, lender, borrower, remaining, stage: 'choose'|'seize', endsAt }
    this.potRoll = null;    // lần nổ hũ gần nhất { seq, player, dice, pct, amount, left }
    this.potSeq = 0;
    this.show = null;       // màn diễn gần nhất của người đòi nợ { seq, debtor, lender, who, level }
    this.showSeq = 0;
    this.quake = null;      // động đất gần nhất { seq, moves: [{ id, from, to }] }
    this.quakeSeq = 0; this.trailSeq = 0;
    this.bigDie = null;     // xúc xắc khổng lồ gần nhất { seq, side, crushed: [id] }
    this.bigDieSeq = 0;
    this.nagged = new Set(); // con nợ đã bị réo trong thao tác này (mỗi thao tác réo tối đa 1 lần)
    this.creditSeq = 0;
    this.tradeSeq = 0;
    this.turn = this.newTurn();
    this.addLog(`Ván bắt đầu! Thứ tự: ${this.players.map(p => p.name).join(' → ')}.`);
    this.startRound();
    this.resetTimer();
  }

  // Dựng lại ván từ bản lưu (save.js). Đồng hồ đứng ở lúc lưu, resume() thì chạy tiếp, nên không ai mất giờ vì máy chủ tắt
  static restore({ savedNow, ...data }) {
    const g = Object.assign(Object.create(Game.prototype), data);
    g.B = getBoard(g.settings.boardSize);
    g.now = () => savedNow;
    g.resume = () => { const off = Date.now() - savedNow; g.now = () => Date.now() - off; delete g.resume; };
    return g;
  }

  newTurn() { return { phase: 'roll', doubles: 0, extraRoll: false, bonusRoll: false, pending: null, buildTile: null, hold: false, showed: false }; }
  addLog(msg) { this.log.push(msg); if (this.log.length > 100) this.log.shift(); }
  player(id) { return this.players.find(p => p.id === id); }
  current() { return this.players[this.cur]; }
  active() { return this.players.filter(p => !p.bankrupt); }
  ev(key) { return this.settings.events && this.event && this.event.key === key; }

  resetTimer() {
    const paused = this.quiz || (this.xd && this.xd.stage !== 'done');   // câu hỏi / Xì dách có đồng hồ riêng
    this.turnDeadline = this.settings.turnSeconds && !paused ? this.now() + this.settings.turnSeconds * 1000 : null;
  }

  // ---------- Dispatcher ----------
  handle(pid, a) {
    const snap = this.nagSnap();
    const err = this.dispatch(pid, a);
    if (!err) this.nagFlush(snap, a.type);
    return err;
  }

  dispatch(pid, a) {
    if (this.winner) return 'Ván đã kết thúc';
    const p = this.player(pid);
    if (!p) return 'Bạn không ở trong ván này';
    if (p.bankrupt) return 'Bạn đã phá sản';
    const isCur = this.current().id === pid;
    const mine = ['roll', 'buy', 'skip', 'payJail', 'useJailCard', 'endTurn', 'buildTo', 'unmortgage', 'repay',
      'buyout', 'travel', 'tradePropose', 'tradeCancel', 'auctionStart', 'holdTurn', 'rollStart', 'cardDraw', 'cardKeep', 'cardOpen', 'corner', 'wheelStop', 'freeBuild', 'blackout', 'goBonus', 'xdBet', 'collectorShow', 'quizAnswer'];
    if (mine.includes(a.type) && !isCur) return 'Chưa đến lượt bạn';
    if (this.auction && !['bid', 'bankBuild', 'sell', 'mortgage', 'raiseAuto', 'borrow', 'bankrupt', ...ANYTIME].includes(a.type)) return 'Đang đấu giá, hãy chờ kết thúc';
    if (this.spinUntil && isCur && a.type !== 'roll' && !ANYTIME.includes(a.type)) return 'Đang tung xúc xắc, hãy bấm Dừng';
    if (this.auction && ['sell', 'mortgage'].includes(a.type) && Number(a.tile) === this.auction.tile) return 'Ô này đang được đấu giá';
    if (a.type === 'borrow' && !isCur && p.money >= 0) return 'Chỉ vay được trong lượt của bạn (hoặc khi đang nợ)';
    const idx = Number(a.tile);
    let err;
    switch (a.type) {
      case 'roll': err = this.roll(p); break;
      case 'rollStart': err = this.rollStart(p); break;
      case 'creditPropose': err = this.creditPropose(p, a); break;
      case 'creditAccept': err = this.creditAccept(p); break;
      case 'creditDecline': err = this.creditDecline(p); break;
      case 'creditCancel': err = this.creditCancel(p); break;
      case 'creditRepay': err = this.creditRepay(p, Number(a.id), Number(a.amount)); break;
      case 'creditSeize': err = this.creditSeize(p, Number(a.id), idx); break;
      case 'creditDue': err = this.creditDue(p, Number(a.id), a.how); break;
      case 'collectorShow': err = this.collectorShow(p, Number(a.id), Number(a.level)); break;
      case 'collectorHire': err = this.collectorHire(p, Number(a.id), Number(a.who), Number(a.rounds)); break;
      case 'buy': err = this.buy(p, a.level); break;
      case 'cardDraw': err = this.cardDraw(p); break;
      case 'cardKeep': err = this.cardKeep(p); break;
      case 'cardOpen': err = this.cardOpen(p, Number(a.i)); break;
      case 'skip': err = this.skip(p); break;
      case 'payJail': err = this.payJail(p); break;
      case 'useJailCard': err = this.useJailCard(p); break;
      case 'endTurn': err = this.endTurn(p); break;
      case 'buildTo': err = this.buildTo(p, idx, Number(a.level)); break;
      case 'sell': err = this.sellHouse(p, idx); break;
      case 'mortgage': err = this.mortgage(p, idx); break;
      case 'unmortgage': err = this.unmortgage(p, idx); break;
      case 'borrow': err = this.borrow(p, Number(a.amount), a.pledge); break;
      case 'repay': err = this.repay(p, Number(a.amount)); break;
      case 'bankrupt': err = this.declareBankrupt(p); break;
      case 'buyout': err = this.doBuyout(p); break;
      case 'corner': err = this.cornerPick(p, a.opt, Number(a.pack)); break;
      case 'wheelStop': err = this.wheelStop(p); break;
      case 'quizAnswer': err = this.quizAnswer(p, a.choice); break;
      case 'freeBuild': err = this.freeBuild(p, idx); break;
      case 'blackout': err = this.blackout(p, idx); break;
      case 'goBonus': err = this.goBonusPick(p, a.opt); break;
      case 'raiseAuto': err = this.raiseAuto(p); break;
      case 'xdBet': err = this.xdBet(p, Number(a.amount)); break;
      case 'xdHit': err = this.xdHit(p); break;
      case 'xdStand': err = this.xdStand(p); break;
      case 'xdJoin': err = this.xdJoin(p, !!a.yes); break;
      case 'travel': err = this.travel(p, idx); break;
      case 'bid': err = this.bid(p, Number(a.amount)); break;
      case 'bankBuild': err = this.bankBuild(p, a.level); break;
      case 'holdTurn':
        if (this.turn.hold) return null;
        this.turn.hold = true; this.autoEndAt = null; err = null;
        this.addLog(`✋ ${p.name} tạm dừng tự kết thúc lượt.`);
        break;
      case 'auctionStart': err = this.startAuction(p, idx, Number(a.floor)); break;
      case 'tradePropose': err = this.proposeTrade(p, a); break;
      case 'tradeAccept': err = this.acceptTrade(p); break;
      case 'tradeDecline': err = this.declineTrade(p); break;
      case 'tradeCancel': err = this.cancelTrade(p); break;
      case 'donate': err = this.donate(p, a.to, Number(a.amount)); break;
      default: err = 'Hành động không hợp lệ';
    }
    if (!err) {
      this.checkBadges();
      this.autoEndAt = null; // có thao tác mới: đếm lại 3 giây
      if (isCur && !this.auction) this.resetTimer();
      this.trackMoney();
    }
    return err;
  }

  // Gọi định kỳ bởi server. Trả về true nếu trạng thái thay đổi.
  tick() {
    const snap = this.nagSnap();
    const changed = this.tickOnce();
    if (changed) this.nagFlush(snap, 'tick');
    return changed;
  }

  tickOnce() {
    if (this.winner) return false;
    const now = this.now();
    if (this.settings.limitMinutes && now - this.startedAt >= this.settings.limitMinutes * 60000) {
      this.endByWorth(`Hết ${this.settings.limitMinutes} phút`);
      return true;
    }
    // Xúc xắc quay quá 5 giây: tự dừng
    if (this.spinUntil && now >= this.spinUntil) {
      this.roll(this.current());
      this.trackMoney(); this.checkBadges();
      return true;
    }
    // Câu hỏi Olympia / nâng tầng: hết giờ chưa trả lời thì tính là sai
    if (this.quiz && now >= this.quiz.deadline) {
      this.quizAnswer(this.player(this.quiz.player), null);
      this.trackMoney(); this.checkBadges();
      return true;
    }
    // Xì dách hết giờ: dưới 16 thì tự rút, đủ thì dằn
    if (this.xd && this.xd.stage !== 'done') {
      const z = this.xd, pd = this.turn.pending;
      let hit = false;
      if (this.player(z.host).bankrupt || !pd || pd.kind !== 'xidach') { this.xdAbort(); hit = true; }   // chủ bàn đã rời ván
      else if (z.stage === 'invite' && now >= z.inviteUntil) { this.xdStart(); hit = true; }
      else if (z.stage === 'play') {
        const h = z.hands.find(x => !x.done && now >= x.deadline);
        if (h) { const p = this.player(h.id); if (xdHand(h.cards).pts < 16) this.xdHit(p); else this.xdStand(p); hit = true; }
      }
      if (hit) { this.trackMoney(); this.checkBadges(); return true; }
    }
    // Vòng quay quá 5 giây: tự dừng
    if (this.wheel && this.wheel.until && now >= this.wheel.until) {
      this.wheelStop(this.current());
      this.trackMoney(); this.checkBadges();
      return true;
    }
    // Chủ nợ không chọn kịp: đủ tiền mặt thì đòi tiền, không thì tự siết ô có giá trị tương xứng nhất
    const sz = this.seizures.find(x => now >= x.endsAt);
    if (sz) {
      const l = this.player(sz.lender), b = this.player(sz.borrower);
      const pick = this.seizePick(sz, l);
      if (sz.stage === 'choose' && b.money >= sz.remaining) this.creditDue(l, sz.id, 'demand', true);
      else if (pick == null || (sz.stage = 'seize', this.creditSeize(l, sz.id, pick, true))) this.creditDue(l, sz.id, 'demand', true);
      this.trackMoney(); this.checkBadges();
      return true;
    }
    if (this.auction && now >= this.auction.endsAt) {
      if (this.auction.stage === 'build') this.bankBuild(this.player(this.auction.bidder), 0);
      else this.finishAuction();
      this.trackMoney(); this.checkBadges();
      return true;
    }
    // Tự kết thúc lượt sau khi đi xong
    if (this.canAutoEnd()) {
      if (!this.autoEndAt) { this.autoEndAt = now + AUTO_END_MS + (this.turn.showMs || 0); return true; }
      if (now >= this.autoEndAt) {
        this.autoEndAt = null;
        this.endTurn(this.current());
        this.trackMoney();
        return true;
      }
    } else if (this.autoEndAt) { this.autoEndAt = null; return true; }
    if (!this.auction && this.turnDeadline && now >= this.turnDeadline) {
      this.autoAct();
      this.trackMoney(); this.checkBadges();
      return true;
    }
    return false;
  }

  canAutoEnd() {
    return this.settings.autoEnd && this.turn.phase === 'done' && !this.turn.hold && !this.auction && !this.trade &&
      this.current().money >= 0;
  }

  // Hết giờ: tự làm thay người chơi
  autoAct() {
    const p = this.current();
    this.addLog(`⏰ ${p.name} hết giờ, tự động thực hiện.`);
    if (p.money < 0) { this.declareBankrupt(p); this.resetTimer(); return; }
    switch (this.turn.phase) {
      case 'roll': this.roll(p); break;
      case 'buy': case 'buyout': case 'travel': this.skip(p); break;
      case 'card': this.cardDraw(p); break;
      case 'corner': case 'xidach': case 'freeBuild': case 'blackout': this.skip(p); break;
      case 'goBonus': this.goBonusPick(p, 'roll'); break;
      case 'wheel': this.wheelStop(p); break;
      case 'done': this.endTurn(p); break;
    }
    if (!this.auction) this.resetTimer();
  }

  // ---------- Tin nóng & huy hiệu ----------
  headline(kind, data = {}) {
    this.news.push({ kind, ...data, seq: ++this.newsSeq });
    if (this.news.length > 16) this.news.shift();
  }

  award(p, key) {
    if (!p || p.bankrupt || p.badges.includes(key) || !BADGES[key]) return;
    p.badges.push(key);
    this.addLog(`🏅 ${p.name} đạt huy hiệu ${BADGES[key].icon} ${BADGES[key].name}!`);
    this.headline('badge', { player: p.id, key });
  }

  // Huy hiệu theo trạng thái: kiểm tra sau mỗi thao tác
  checkBadges() {
    if (this.winner) return;
    this.watchSets();
    for (const s of Object.values(this.props)) if (s.reno && !s.houses) delete s.reno;   // hết nhà thì hết tân trang
    for (const p of this.active()) {
      const mine = this.tilesOf(p.id);
      if (mine.length >= 8) this.award(p, 'landlord');
      if (p.money >= 3000) this.award(p, 'tycoon');
      if (p.stats.jail >= 3) this.award(p, 'jailbird');
      if (p.stats.donated >= 300) this.award(p, 'generous');
      if (mine.some(i => this.props[i].houses >= HOTEL)) this.award(p, 'hotel');
      if (Object.keys(this.B.groups).some(gk => this.ownsGroup(p.id, gk))) this.award(p, 'monopoly');
    }
  }

  // Trọn bộ màu và sắp thắng nhanh: báo cho cả bàn (mỗi lần đạt báo 1 lần, mất rồi có lại thì báo lại)
  watchSets() {
    for (const [g, l] of Object.entries(this.B.groupTiles)) {
      const o = this.props[l[0]].owner, full = o && l.every(i => this.props[i].owner === o) ? o : null;
      if (full && full !== this.fullSets[g]) this.headline('fullSet', { player: full, group: g });
      this.fullSets[g] = full;
    }
    const near = [];
    if (this.settings.quickWin) for (const p of this.active()) {
      if (Object.values(this.fullSets).filter(o => o === p.id).length === 2) near.push({ player: p.id, why: 'groups' });
      this.B.sideTiles.forEach((l, side) => {
        const miss = l.filter(i => this.props[i].owner !== p.id);
        if (miss.length === 1) near.push({ player: p.id, why: 'side', side, tile: miss[0] });
      });
    }
    const key = n => `${n.player}|${n.why}|${n.side}`, had = new Set(this.nearWin.map(key));
    for (const n of near) if (!had.has(key(n))) this.headline('nearWin', n);
    this.nearWin = near;
  }

  trackMoney() {
    for (const p of this.players) if (p.money > p.stats.maxMoney) p.stats.maxMoney = p.money;
  }

  // ---------- Turn flow ----------
  // Bấm "Tung": xúc xắc bắt đầu quay; kết quả chỉ được bốc khi bấm Dừng (roll) hoặc hết 5 giây
  rollStart(p) {
    if (this.turn.phase !== 'roll') return 'Không thể tung xúc xắc lúc này';
    if (p.money < 0) return 'Bạn đang nợ: hãy hạ cấp nhà/thế chấp/vay hoặc tuyên bố phá sản';
    if (this.spinUntil) return 'Xúc xắc đang quay';
    this.spinUntil = this.now() + SPIN_MS;
    return null;
  }

  roll(p) {
    if (this.turn.phase !== 'roll') return 'Không thể tung xúc xắc lúc này';
    if (p.money < 0) return 'Bạn đang nợ: hãy hạ cấp nhà/thế chấp/vay hoặc tuyên bố phá sản';
    this.spinUntil = null;
    this.turn.buildTile = null;
    const one = this.diceCount === 1;
    this.dice = Array.from({ length: this.diceCount }, () => 1 + Math.floor(Math.random() * 6));
    this.seq++;
    const [d1, d2] = this.dice;
    // "Đôi" = 2 xúc xắc giống nhau; với 1 xúc xắc thì tung ra 6
    const dbl = one ? d1 === 6 : d1 === d2;
    const total = one ? d1 : d1 + d2;
    const bonus = one ? 'ra 6' : 'đôi';
    if (this.turn.extraRoll) this.turn.extraRoll = false; else this.turn.bonusRoll = false;   // dùng lượt tung đôi trước, rồi tới lượt thưởng
    this.addLog(one
      ? `🎲 ${p.name} tung được ${total}${dbl ? ' (ra 6!)' : ''}`
      : `🎲 ${p.name} tung ${d1} + ${d2} = ${total}${dbl ? ' (đôi!)' : ''}`);

    if (p.inJail && p.jailLock) {          // tù Olympia: ngồi đủ lượt, không ra bằng xúc xắc đôi
      p.jailTurns++;
      if (p.jailTurns >= p.jailLock) {
        this.addLog(`${p.name} ngồi đủ ${p.jailLock} lượt tù Olympia, ra tù.`);
        p.inJail = false; p.jailTurns = 0; p.jailLock = 0;
        this.headline('jailOut', { player: p.id, how: 'served' });
        this.moveBy(p, total, total);
      } else this.addLog(`${p.name} vẫn ngồi tù Olympia (lượt ${p.jailTurns}/${p.jailLock}).`);
      this.afterAction();
      return null;
    }
    if (p.inJail) {
      if (dbl) {
        p.inJail = false; p.jailTurns = 0;
        this.headline('jailOut', { player: p.id, how: 'double' });
        this.addLog(`${p.name} tung được ${bonus}, ra tù!`);
        if (one) { this.turn.doubles++; this.turn.extraRoll = true; }
        this.moveBy(p, total, total, true);
      } else {
        p.jailTurns++;
        if (p.jailTurns >= 3) {
          this.addLog(`${p.name} ở tù đủ 3 lượt, nộp phạt ${JAIL_FINE}tr và ra tù.`);
          this.toPot(p, JAIL_FINE);
          p.inJail = false; p.jailTurns = 0;
          this.headline('jailOut', { player: p.id, how: 'served' });
          this.moveBy(p, total, total);
        } else {
          this.addLog(`${p.name} vẫn ở trong tù (lượt ${p.jailTurns}/3).`);
        }
      }
      this.afterAction();
      return null;
    }

    if (dbl) {
      this.turn.doubles++;
      if (this.turn.doubles === 2) this.award(p, 'bigHand');
      if (this.turn.doubles >= 3) {
        this.addLog(`${p.name} tung ${bonus} 3 lần liên tiếp, bị bắt vào tù!`);
        this.sendToJail(p, `Tung ${bonus} 3 lần liền, nghi gian lận`);
        this.afterAction();
        return null;
      }
      this.turn.extraRoll = true;
    }
    this.moveBy(p, total, total, dbl);
    this.afterAction();
    return null;
  }

  afterAction() {
    const p = this.current();
    this.checkQuickWin();
    if (this.winner) return;
    if (this.turn.pending) this.turn.phase = this.turn.pending.kind;
    else this.turn.phase = ((this.turn.extraRoll || this.turn.bonusRoll) && !p.inJail) ? 'roll' : 'done';
  }

  // level (tuỳ chọn): mua đất và xây luôn tới cấp đó trong một lần (0 = chỉ mua đất, không hỏi xây nữa)
  buy(p, level) {
    const pd = this.turn.pending;
    if (!pd || pd.kind !== 'buy') return 'Không có đất để mua';
    const t = this.B.T[pd.tile];
    if (p.money < t.price) return 'Không đủ tiền để mua';
    if (level != null) {   // kiểm tra trọn gói trước khi trừ tiền
      if (!Number.isInteger(level) || level < 0 || level > (t.type === 'property' ? BUY_BUILD_MAX : 0)) return 'Cấp không hợp lệ';
      const se = this.stockErr(pd.tile, 0, level); if (se) return se;
      if (p.money < t.price + this.buildCost(pd.tile, level)) return 'Không đủ tiền để mua và xây';
    }
    p.money -= t.price;
    this.props[pd.tile].owner = p.id;
    p.stats.bought++;
    this.award(p, 'firstBuy');
    this.addLog(`🏠 ${p.name} mua ${t.name} giá ${t.price}tr.`);
    this.nag(p, 'buy');
    if (t.type === 'property') { this.turn.buildTile = pd.tile; this.turn.buildMax = BUY_BUILD_MAX; } // mua xong được xây luôn, tối đa Nhà phố
    this.turn.pending = null;
    if (level > 0) this.buildTo(p, pd.tile, level);
    else if (level === 0) this.turn.buildTile = null;
    this.afterAction();
    return null;
  }

  // Bỏ qua quyết định đang chờ (mua đất, mua lại, lễ hội, du lịch)
  skip(p) {
    const pd = this.turn.pending;
    if (!pd) return 'Không có gì để bỏ qua';
    if (pd.kind === 'xidach' && this.xd && this.xd.stage !== 'done') return 'Đang chơi Xì dách';
    this.turn.pending = null;
    if (pd.kind === 'buy') {
      this.addLog(`${p.name} không mua ${this.B.T[pd.tile].name}.`);
    } else if (pd.kind === 'buyout') {
      this.addLog(`${p.name} không mua lại ${this.B.T[pd.tile].name}.`);
    } else if (pd.kind === 'corner') {
      this.addLog(`${p.name} không chơi gì ở ô Lễ hội.`);
    } else if (pd.kind === 'xidach') {
      this.addLog(`${p.name} không chơi Xì dách.`);
    } else if (pd.kind === 'freeBuild') {
      this.addLog(`${p.name} bỏ lượt xây miễn phí.`);
    } else if (pd.kind === 'blackout') {
      this.addLog(`${p.name} không dùng thẻ Cúp điện.`);
    } else if (pd.kind === 'goBonus') {
      this.addLog(`${p.name} không nhận thưởng ô Bắt đầu.`);
    } else if (pd.kind === 'quiz') {
      this.turn.pending = pd;
      return 'Đang trả lời câu hỏi, hãy chọn đáp án';
    } else if (pd.kind === 'wheel') {
      this.turn.pending = pd;
      return 'Hãy bấm Dừng vòng quay';
    } else if (pd.kind === 'travel') {
      this.addLog(`${p.name} ở lại, không đi du lịch.`);
    }
    this.afterAction();
    if (pd.kind === 'buy') this.startBankAuction(p, pd.tile);
    return null;
  }

  payJail(p) {
    if (!p.inJail || this.turn.phase !== 'roll') return 'Không thể nộp phạt lúc này';
    if (p.jailLock) return `Tù Olympia: phải ngồi đủ ${p.jailLock} lượt`;
    if (p.money < JAIL_FINE) return 'Không đủ tiền nộp phạt';
    this.toPot(p, JAIL_FINE);
    p.inJail = false; p.jailTurns = 0;
    this.headline('jailOut', { player: p.id, how: 'fine' });
    this.addLog(`${p.name} nộp phạt ${JAIL_FINE}tr để ra tù.`);
    return null;
  }

  useJailCard(p) {
    if (!p.inJail || this.turn.phase !== 'roll') return 'Không thể dùng thẻ lúc này';
    if (p.jailLock) return `Tù Olympia: phải ngồi đủ ${p.jailLock} lượt`;
    if (!p.jailCards.length) return 'Bạn không có thẻ ra tù';
    const deck = p.jailCards.pop();
    const list = deck === 'chance' ? CHANCE : CHEST;
    if (deck !== 'wheel') this.decks[deck].push(list.findIndex(c => c.kind === 'jailCard'));
    p.inJail = false; p.jailTurns = 0;
    this.headline('jailOut', { player: p.id, how: 'card' });
    this.addLog(`${p.name} dùng thẻ ra tù miễn phí.`);
    return null;
  }

  endTurn(p) {
    if (this.turn.phase !== 'done') return 'Bạn chưa thể kết thúc lượt';
    if (p.money < 0) return 'Bạn đang nợ: hãy hạ cấp nhà/thế chấp/vay hoặc tuyên bố phá sản';
    this.nextTurn();
    return null;
  }

  nextTurn() {
    if (this.winner) return;
    if (this.trade) { this.addLog('Đề nghị trao đổi chưa được trả lời đã bị huỷ.'); this.trade = null; }
    let i = this.cur;
    let wrapped = false;
    do {
      i = (i + 1) % this.players.length;
      if (i === 0) wrapped = true;
    } while (this.players[i].bankrupt);
    this.cur = i;
    this.turn = this.newTurn();
    this.spinUntil = null;
    if (wrapped) {
      this.round++;
      if (this.settings.limitRounds && this.round > this.settings.limitRounds) {
        this.endByWorth(`Hết ${this.settings.limitRounds} vòng`);
        return;
      }
      this.startRound();
      if (this.winner) return;
    }
    const p = this.current();
    if (p.flat > 0) {
      // bị xúc xắc khổng lồ đè bẹp: mất lượt này
      p.flat--;
      this.addLog(`🫓 ${p.name} còn bẹp dí vì bị xúc xắc khổng lồ đè, mất lượt.`);
      return this.nextTurn();
    }
    this.addLog(`— Lượt của ${p.name}${p.inJail ? ' (đang ở tù)' : ''} —`);
    this.resetTimer();
    // Thẻ để dành: đếm lùi mỗi lượt, hết hạn thì tự mở đầu lượt (đang ở tù thì chờ ra tù)
    p.heldCards.forEach(h => { if (h.turnsLeft > 0) h.turnsLeft--; });
    const due = p.heldCards.findIndex(h => h.turnsLeft <= 0);
    if (due >= 0 && !p.inJail) this.cardOpen(p, due, true);
  }

  // Bỏ lượt người đang mất kết nối (server gọi)
  forceSkip() {
    if (this.winner) return 'Ván đã kết thúc';
    if (this.auction) return 'Đang đấu giá, hãy chờ kết thúc';
    this.addLog(`${this.current().name} mất kết nối, bỏ qua lượt.`);
    if (this.turn.pending && this.turn.pending.kind === 'buy') {
      this.skip(this.current());
      if (this.auction) return null;   // ngân hàng đang đấu giá ô đó: xong phiên rồi mới qua lượt
    }
    this.turn.pending = null;
    this.nextTurn();
    return null;
  }

  // ---------- Sự kiện mỗi vòng ----------
  startRound() {
    this.addLog(`══ Vòng ${this.round}${this.settings.limitRounds ? '/' + this.settings.limitRounds : ''} ══`);
    for (const [i, s] of Object.entries(this.props)) if (s.dark && this.round > s.dark) { delete s.dark; this.addLog(`💡 ${this.B.T[i].name} có điện lại, thu tiền thuê bình thường.`); }
    this.runCollectors();
    this.collectDueCredits();
    this.collectBankLoans();
    if (!this.settings.events) { this.event = null; return; }
    if (Math.random() < BIG_DIE_CHANCE) this.rollBigDie();
    let def;
    do { def = EVENTS[Math.floor(Math.random() * EVENTS.length)]; } while (this.event && def.key === this.event.key && EVENTS.length > 1);
    const e = { key: def.key, icon: def.icon, name: def.name, text: def.text, round: this.round };
    const alive = this.active();
    if (def.key === 'boom') {
      const keys = Object.keys(this.B.groups);
      e.group = keys[Math.floor(Math.random() * keys.length)];
      e.text = def.text.replace('{group}', GROUPS[e.group].name);
    }
    this.event = e;
    this.addLog(`${e.icon} Sự kiện: ${e.name}. ${e.text}`);
    if (def.key === 'tet') alive.forEach(p => { p.money += 100; this.clearDebt(p); });
    if (def.key === 'tax') alive.forEach(p => { p.stats.taxPaid += 50; this.toPot(p, 50); });
  }

  // ---------- Movement ----------
  collectGo(p) {
    p.money += this.B.go;
    p.stats.passGo++;
    this.addLog(`${p.name} đi qua Bắt đầu, nhận ${this.B.go}tr.`);
    if (p.loan > 0) {
      const rate = this.ev('tight') ? 0.2 : LOAN_INTEREST;
      const interest = Math.ceil(p.loan * rate);
      p.stats.interest += interest;
      this.addLog(`🏦 ${p.name} trả lãi ngân hàng ${interest}tr (${rate * 100}% khoản vay ${p.loan}tr).`);
      this.pay(p, interest, null);
    }
  }

  // Đi tới/lùi n ô theo vòng ngoài hoặc trong vòng trong (bàn 60)
  // turn = lượt tung đôi: đi ngang qua bến có cửa thì rẽ luôn vào vòng trong; đang ở vòng trong thì được ra ở cửa tới
  moveBy(p, n, dice, turn = false) {
    if (turn && n > 0 && p.route && p.route.k >= 0 && !p.route.out) {
      p.route = { ...p.route, out: true };
      this.addLog(`🚪 ${p.name} đổ đôi trong vòng trong, được ra ở cửa tới.`);
    }
    const w = this.B.walk(p.pos, p.route, n, turn);
    if (w.turned != null) this.addLog(`🔀 ${p.name} tung đôi, đi ngang qua ${this.B.T[w.turned].name} nên rẽ luôn vào vòng trong.`);
    if (w.left != null) this.addLog(`🔀 ${p.name} ra khỏi vòng trong ở ${this.B.T[w.left].name}.`);
    for (let k = 0; k < w.go; k++) this.collectGo(p);
    p.pos = w.pos; p.route = w.route;
    p.trail = { seq: ++this.trailSeq, path: w.path };
    this.land(p, dice, w.exited);
  }

  moveBack(p, n, dice) { this.moveBy(p, -n, dice); }

  moveTo(p, pos, dice) {
    // đi vòng qua Bắt đầu (trên vòng ngoài) hoặc tới thẳng ô Bắt đầu thì nhận lương
    if (pos !== p.pos && (pos === 0 || (pos < 40 && p.pos < 40 && pos < p.pos))) this.collectGo(p);
    p.pos = pos; p.route = this.B.routeAt(pos);
    this.land(p, dice, !!p.route);
  }

  sendToJail(p, reason = 'Gây rối trật tự') {
    this.headline('jail', { player: p.id, reason, from: p.pos });
    p.pos = this.B.jail; p.inJail = true; p.jailTurns = 0; p.jailLock = 0; p.route = null;
    p.stats.jail++;
    this.turn.extraRoll = false; this.turn.bonusRoll = false;
    this.addLog(`🚔 ${p.name} vào tù!`);
    const c = this.credits.find(x => x.borrower === p.id && x.collector);
    if (c) {
      const who = COLLECTORS[c.collector.who];
      const line = Math.floor(Math.random() * who.jail.length);
      this.headline('collectorJail', { player: p.id, lender: c.lender, who: c.collector.who, line });
      this.addLog(`🧾 ${who.name}: "${who.jail[line]}"`);
    }
  }

  land(p, dice, exited = false) {
    const t = this.B.T[p.pos];
    // dừng đúng bến có cửa (không phải vừa từ vòng trong ra): lượt sau tự vào vòng trong
    const door = this.B.entry[p.pos];
    if (door != null && !exited && !p.inJail) {
      p.route = { g: door, k: -1, n: 0, out: false };
      this.addLog(`🔀 ${p.name} dừng ở cửa vòng trong, lượt sau tự đi vào.`);
    } else if (p.pos < 40) p.route = null;
    switch (t.type) {
      case 'property': case 'airport': case 'utility': {
        const s = this.props[p.pos];
        if (s.owner == null) { this.turn.pending = { kind: 'buy', tile: p.pos }; return; }
        if (s.owner === p.id) {
          if (!s.mortgaged && s.houses < this.tileMax(p.pos)) { this.turn.buildTile = p.pos; this.turn.buildMax = null; }
          return;
        }
        if (s.mortgaged) { this.addLog(`${t.name} đang thế chấp, không phải trả tiền thuê.`); return; }
        if (s.dark) { this.addLog(`🔌 ${t.name} đang cúp điện, ${p.name} không phải trả tiền thuê.`); return; }
        const owner = this.player(s.owner);
        const rent = this.rentFor(p.pos, dice);
        this.addLog(`💸 ${p.name} trả ${rent}tr tiền thuê ${t.name} cho ${owner.name}.`);
        this.pay(p, rent, owner);
        p.stats.rentPaid += rent;
        owner.stats.rentGot += rent;
        if (t.type === 'property' && s.houses >= 3) this.headline('eat', { player: p.id, tile: p.pos, level: s.houses });   // nhà "ăn tiền" (chỉ hiệu ứng)
        if (rent >= 300) this.headline('rent', { player: p.id, owner: owner.id, amount: rent, tile: p.pos });
        if (rent >= 500) { this.award(owner, 'bigRent'); this.award(p, 'ouch'); }
        this.tileRent[p.pos] = (this.tileRent[p.pos] || 0) + rent;
        // Mua lại đất (giá gấp đôi), không áp dụng với Khách sạn
        if (this.settings.buyout && s.houses < HOTEL && !this.isPledged(p.pos) && p.money >= this.buyoutPrice(p.pos)) {
          this.turn.pending = { kind: 'buyout', tile: p.pos };
        }
        return;
      }
      case 'tax':
        this.addLog(`${p.name} nộp ${t.name} ${t.amount}tr.`);
        p.stats.taxPaid += t.amount;
        this.toPot(p, t.amount);
        return;
      case 'chance': case 'chest':
        // Chọn bốc ngay hoặc để dành (úp, mở sau)
        this.turn.pending = { kind: 'card', deck: t.type, tile: p.pos, dice };
        return;
      case 'gotojail':
        this.sendToJail(p, 'Lảng vảng gần đồn công an');
        return;
      case 'festival':
        // Ô góc giải trí: chọn Vòng quay / Nổ hũ / Tài Xỉu / Olympia
        this.turn.pending = { kind: 'corner', tile: p.pos };
        return;
      case 'travel':
        this.turn.pending = { kind: 'travel', tile: p.pos };
        return;
      case 'start':
        // bay tới bằng Du lịch thì không có thưởng này
        if (this.settings.goBonus && !this.flying) this.turn.pending = { kind: 'goBonus', tile: p.pos };
        return;
      default:
        return;
    }
  }

  // ---------- Ô Cơ hội / Khí vận: bốc ngay hoặc để dành ----------
  cardDraw(p) {
    const pd = this.turn.pending;
    if (!pd || pd.kind !== 'card') return 'Không có thẻ để bốc';
    this.turn.pending = null;
    this.drawCard(p, pd.deck, pd.dice);
    this.afterAction();
    return null;
  }

  cardKeep(p) {
    const pd = this.turn.pending;
    if (!pd || pd.kind !== 'card') return 'Không có thẻ để bốc';
    if (p.heldCards.length >= HELD_MAX) return `Chỉ giữ tối đa ${HELD_MAX} thẻ để dành`;
    this.turn.pending = null;
    p.heldCards.push({ deck: pd.deck, idx: this.decks[pd.deck].shift(), turnsLeft: HELD_TURNS });
    this.addLog(`📥 ${p.name} để dành 1 thẻ ${pd.deck === 'chance' ? 'Cơ hội' : 'Khí vận'} (úp, chưa ai biết).`);
    this.afterAction();
    return null;
  }

  // Mở thẻ để dành: trong lượt mình, trước khi tung. Làm theo thẻ xong vẫn được tung xúc xắc.
  cardOpen(p, i, auto = false) {
    const h = p.heldCards[i];
    if (!h) return 'Không có thẻ này';
    if (!auto) {
      if (this.turn.phase !== 'roll' || this.turn.pending) return 'Chỉ mở thẻ để dành trước khi tung xúc xắc';
      if (p.inJail) return 'Đang ở tù, chưa mở thẻ được';
      if (p.money < 0) return 'Bạn đang nợ, hãy trả nợ trước';
    }
    p.heldCards.splice(i, 1);
    this.addLog(`📤 ${p.name} ${auto ? 'hết hạn, tự ' : ''}mở thẻ ${h.deck === 'chance' ? 'Cơ hội' : 'Khí vận'} để dành.`);
    this.turn.extraRoll = true; // làm theo thẻ xong vẫn còn lượt tung
    const dice = this.dice.reduce((a, b) => a + b, 0) || 7;
    this.applyCard(p, h.deck, h.idx, dice);
    this.afterAction();
    return null;
  }

  // Trả thẻ để dành về chồng (khi phá sản)
  returnHeld(p) {
    p.heldCards.forEach(h => this.decks[h.deck].push(h.idx));
    p.heldCards = [];
  }

  drawCard(p, deck, dice) {
    this.applyCard(p, deck, this.decks[deck].shift(), dice);
  }

  applyCard(p, deck, idx, dice) {
    const list = deck === 'chance' ? CHANCE : CHEST;
    const c = list[idx];
    if (c.kind !== 'jailCard') this.decks[deck].push(idx);
    p.stats.cards++;
    this.lastCard = { deck, text: c.text.replace(/nhận 200tr/g, `nhận ${this.B.go}tr`), icon: c.icon, no: idx + 1, player: p.name, seq: ++this.cardSeq };
    this.addLog(`🃏 ${p.name} rút thẻ ${deck === 'chance' ? 'Cơ hội' : 'Khí vận'}: ${c.text}`);
    const others = this.active().filter(o => o.id !== p.id);
    switch (c.kind) {
      case 'money':
        if (c.amount >= 0) p.money += c.amount; else this.toPot(p, -c.amount);
        break;
      case 'moveTo': this.moveTo(p, this.B.posOf(c.pos), dice); break;
      case 'moveBy':
        if (c.n < 0) this.moveBack(p, -c.n, dice); else this.moveBy(p, c.n, dice);
        break;
      case 'nearestAirport': {
        const pos = this.B.airports.find(a => a > p.pos) ?? this.B.airports[0];
        this.moveTo(p, pos, dice);
        break;
      }
      case 'jail': this.sendToJail(p, 'Vượt đèn đỏ'); break;
      case 'jailCard': p.jailCards.push(deck); break;
      case 'repairs': {
        let total = 0; const fixed = [];
        for (const [i, s] of Object.entries(this.props)) {
          if (s.owner !== p.id || this.B.T[i].type !== 'property') continue;
          if (s.houses) fixed.push(+i);
          total += s.houses >= HOTEL ? c.hotel + (s.houses - HOTEL) * c.house : s.houses * c.house;
        }
        if (total > 0) { this.addLog(`${p.name} trả ${total}tr tiền sửa chữa, ${fixed.length} công trình được tân trang.`); this.toPot(p, total);
          // đã mất tiền thì nhà đẹp lên: s.reno = bậc tân trang 1–3 (chỉ là hình ảnh)
          for (const i of fixed) this.props[i].reno = Math.min(RENO_MAX, (this.props[i].reno || 0) + 1);
          this.headline('reno', { player: p.id, tiles: fixed, paid: total });
          this.turn.showMs = 4500;   // chờ thẻ đóng rồi ngắm nhà mới xong mới tự kết thúc lượt
        }
        break;
      }
      case 'quake': this.doQuake(p); break;
      case 'typhoon': this.doTyphoon(p); break;
      case 'blackout':
        if (this.blackoutTiles(p).length) this.turn.pending = { kind: 'blackout' };
        else this.addLog('🔌 Chưa có ô nào của đối thủ để cúp điện.');
        break;
      case 'payEach': others.forEach(o => this.pay(p, c.amount, o)); break;
      case 'collectEach': others.forEach(o => this.pay(o, c.amount, p)); break;
    }
  }

  // ---------- Thẻ tấn công ----------
  blackoutTiles(p) {
    return Object.keys(this.props).map(Number).filter(i => { const s = this.props[i]; return s.owner && s.owner !== p.id && !s.mortgaged && !s.dark; });
  }
  blackout(p, idx) {
    const pd = this.turn.pending;
    if (!pd || pd.kind !== 'blackout') return 'Bạn không có thẻ Cúp điện đang dùng';
    if (!this.blackoutTiles(p).includes(idx)) return 'Hãy chọn ô của đối thủ (chưa thế chấp, chưa bị cúp điện)';
    const s = this.props[idx];
    s.dark = this.round + BLACKOUT_ROUNDS;
    this.turn.pending = null;
    this.addLog(`🔌 ${p.name} cúp điện ${this.B.T[idx].name} của ${this.player(s.owner).name}: không thu tiền thuê tới hết vòng ${s.dark}.`);
    this.headline('blackout', { player: p.id, owner: s.owner, tile: idx, until: s.dark });
    this.afterAction();
    return null;
  }
  // Bão: chọn ngẫu nhiên 1 cạnh đang có nhà (cấp 1-4), mọi nhà trên cạnh đó hạ 1 cấp, của ai cũng vậy
  doTyphoon(p) {
    const weak = l => l.filter(i => this.props[i].houses > 0 && this.props[i].houses < HOTEL);
    const sides = [0, 1, 2, 3].filter(k => weak(this.B.sideTiles[k]).length);
    const side = sides.length ? sides[Math.floor(Math.random() * sides.length)] : Math.floor(Math.random() * 4);
    const hit = weak(this.B.sideTiles[side]);
    hit.forEach(i => { this.props[i].houses--; });
    this.addLog(`🌪️ Bão quét cạnh ${['dưới', 'trái', 'trên', 'phải'][side]}: ${hit.length ? `${hit.map(i => this.B.T[i].name).join(', ')} hạ 1 cấp nhà` : 'không nhà nào bị ảnh hưởng'}.`);
    this.headline('typhoon', { player: p.id, side, hit });
  }

  // ---------- Dừng đúng ô Bắt đầu: tung thêm 1 lần hoặc nâng 1 nhà miễn phí ----------
  goBonusPick(p, opt) {
    const pd = this.turn.pending;
    if (!pd || pd.kind !== 'goBonus') return 'Bạn không có thưởng ô Bắt đầu';
    if (opt === 'roll') {
      this.turn.pending = null; this.turn.bonusRoll = true;
      this.addLog(`🏁 ${p.name} dừng đúng ô Bắt đầu, chọn tung thêm 1 lần.`);
    } else if (opt === 'build') {
      if (!this.freeBuildTiles(p).length) return 'Bạn chưa có thành phố nào nâng được';
      this.turn.pending = { kind: 'freeBuild', tile: pd.tile };
      this.addLog(`🏁 ${p.name} dừng đúng ô Bắt đầu, chọn nâng 1 nhà miễn phí.`);
    } else return 'Lựa chọn không hợp lệ';
    this.afterAction();
    return null;
  }

  // ---------- Ô Lễ hội & Du lịch ----------
  // Chọn 1 trong 4 trò ở ô góc
  cornerPick(p, opt, pack) {
    const pd = this.turn.pending;
    if (!pd || pd.kind !== 'corner') return 'Bạn không ở ô Lễ hội';
    if (opt === 'pot') {
      if (!this.pot) return 'Hũ chung đang trống';
      this.turn.pending = null;
      this.collectPot(p);
    } else if (opt === 'wheel') {
      this.turn.pending = { kind: 'wheel', tile: pd.tile };
      this.wheel = { until: this.now() + SPIN_MS, result: null, seq: ++this.wheelSeq, player: p.id };
      this.addLog(`🎡 ${p.name} quay Vòng quay may mắn...`);
    } else if (opt === 'xidach') {
      this.turn.pending = { kind: 'xidach', tile: pd.tile };
    } else if (opt === 'quiz') {
      if (!PACKS[pack]) return 'Hãy chọn mốc 40, 60 hoặc 80';
      this.quizStart(p, { mode: 'olympia', pack, total: 3, tile: pd.tile });
      this.addLog(`🏔️ ${p.name} leo Đường lên đỉnh Olympia, chọn gói ${pack} điểm!`);
    } else return 'Lựa chọn không hợp lệ';
    this.afterAction();
    return null;
  }

  // ---------- Đường lên đỉnh Olympia (ô Lễ hội) & câu hỏi nâng tầng khách sạn ----------
  // Olympia: 3 câu, môn ngẫu nhiên, gói 40/60/80 (PACKS). Sai câu 1: tù 2/3/4 lượt, không được nộp tiền ra.
  // Đúng 1 hoặc 2 câu rồi sai: nhận mốc đã đạt. Đúng cả 3: nhận mốc cao nhất và thu mỗi người tiền mừng quán quân.
  // Nâng tầng: 1 câu gói BUILD_PACK, đúng mới xây, sai thì lượt này không nâng tầng được (không mất tiền).
  quizStart(p, o) {
    this.turn.pending = { kind: 'quiz', tile: o.tile };
    this.quiz = { ...o, player: p.id, step: 0, seq: ++this.quizSeq, used: [], last: null };
    this.quizNext(0);
    this.turnDeadline = null;      // đồng hồ lượt tạm dừng, mỗi câu có giờ riêng
  }
  quizNext(delay) {
    const z = this.quiz, keys = Object.keys(QUIZ);
    let subj, idx, tries = 0;
    do { subj = keys[Math.floor(Math.random() * keys.length)]; idx = Math.floor(Math.random() * QUIZ[subj].qs[z.pack].length); } while (z.used.includes(subj + idx) && ++tries < 50);
    z.used.push(subj + idx);
    const [q, ...opts] = QUIZ[subj].qs[z.pack][idx];
    const order = shuffle([0, 1, 2, 3]);
    z.cur = { subj, q, a: order.map(k => opts[k]), correct: order.indexOf(0) };
    z.deadline = this.now() + delay + PACKS[z.pack].seconds * 1000;
  }
  quizAnswer(p, choice) {
    const z = this.quiz, pd = this.turn.pending;
    if (!z || !pd || pd.kind !== 'quiz' || z.player !== p.id) return 'Bạn không đang trả lời câu hỏi';
    if (choice != null && (!Number.isInteger(choice) || choice < 0 || choice > 3)) return 'Đáp án không hợp lệ';
    if (this.now() < z.deadline - PACKS[z.pack].seconds * 1000) return 'Chờ câu hỏi tiếp theo';
    const ok = choice === z.cur.correct;
    z.last = { seq: z.step + 1, subj: z.cur.subj, q: z.cur.q, a: z.cur.a, correct: z.cur.correct, chosen: choice, ok };
    if (ok) z.step++;
    if (ok && z.step < z.total) { this.quizNext(QUIZ_REVEAL_MS); return null; }
    // Kết thúc
    const right = z.step, P = PACKS[z.pack];
    this.quiz = null; this.turn.pending = null;
    const res = { player: p.id, mode: z.mode, pack: z.pack, right, last: { ...z.last, subj: QUIZ[z.last.subj].name } };
    if (z.mode === 'build') {
      this.headline('quiz', { ...res, tile: z.tile, level: z.level });
      if (ok) {
        this.addLog(`🧠 ${p.name} trả lời đúng, được nâng tầng ${this.B.T[z.tile].name}!`);
        this.quizPass = z.tile;
        const err = this.buildTo(p, z.tile, z.level);
        this.quizPass = null;
        if (err) this.addLog(`${p.name} không nâng tầng được: ${err}`);
      } else {
        this.turn.buildQuizFail = z.tile;
        this.addLog(`🧠 ${p.name} ${choice == null ? 'hết giờ' : 'trả lời sai'}, lượt này không nâng tầng được ${this.B.T[z.tile].name}.`);
      }
    } else if (right === 0) {
      this.addLog(`🏔️ ${p.name} ${choice == null ? 'hết giờ' : 'trả lời sai'} ngay câu 1 Olympia.`);
      this.headline('quiz', { ...res, amount: 0, jail: P.jail, fine: P.fine });
      if (P.fine) { this.addLog(`${p.name} nộp phạt ${P.fine}tr vào hũ.`); this.toPot(p, P.fine); }
      this.sendToJail(p, `Trượt câu 1 Đường lên đỉnh Olympia (${P.jail} lượt)`);
      p.jailLock = P.jail;
    } else {
      const amount = P.pay[right];
      p.money += amount;
      let collect = 0;
      if (right === 3) {
        const others = this.active().filter(o => o.id !== p.id);
        others.forEach(o => this.pay(o, P.collect, p));
        collect = P.collect;
        this.addLog(`🏆 ${p.name} chinh phục đỉnh Olympia gói ${z.pack}: +${amount}tr, mỗi người mừng quán quân ${P.collect}tr!`);
      } else this.addLog(`🏔️ ${p.name} trả lời đúng ${right}/3 câu Olympia, nhận ${amount}tr.`);
      this.headline('quiz', { ...res, amount, collect });
    }
    this.afterAction();
    this.resetTimer();
    return null;
  }

  // Dừng vòng quay: server bốc kết quả lúc này
  wheelStop(p) {
    const pd = this.turn.pending;
    if (!pd || pd.kind !== 'wheel' || !this.wheel || this.wheel.result != null) return 'Không có vòng quay nào đang quay';
    const k = Math.floor(Math.random() * WHEEL.length);
    this.wheel.result = k; this.wheel.until = null;
    this.turn.pending = null;
    const w = WHEEL[k];
    this.addLog(`🎡 ${p.name} quay trúng: ${w.icon} ${w.label}!`);
    switch (w.key) {
      case 'cash': p.money += 300; break;
      case 'loss': this.toPot(p, 200); break;
      case 'build':
        if (this.freeBuildTiles(p).length) this.turn.pending = { kind: 'freeBuild', tile: pd.tile };
        else this.addLog(`${p.name} chưa có thành phố nào xây thêm được.`);
        break;
      case 'rob': {
        const r = this.active().filter(o => o.id !== p.id).sort((a, b) => b.money - a.money)[0];
        const amt = r ? Math.min(100, Math.max(0, r.money)) : 0;
        if (amt) { this.pay(r, amt, p); this.addLog(`🦹 ${p.name} lấy ${amt}tr của ${r.name}.`); this.award(p, 'thief'); }
        break;
      }
      case 'fly': this.turn.pending = { kind: 'travel', tile: pd.tile }; break;
      case 'jail': this.sendToJail(p, 'Quay trúng ô xui'); break;
      case 'jailCard': p.jailCards.push('wheel'); break;
      case 'pot': this.collectPot(p); break;
    }
    this.afterAction();
    return null;
  }

  freeBuildTiles(p) {
    return this.tilesOf(p.id).filter(i => this.B.T[i].type === 'property' && !this.props[i].mortgaged && this.props[i].houses < HOTEL
      && !this.stockErr(i, this.props[i].houses, this.props[i].houses + 1));
  }

  // ---------- Kho nhà chung (tuỳ chọn houseLimit) ----------
  // Cấp 1-4 trên đất thành phố dùng 1 nhà mỗi cấp; Khách sạn (và các tầng trên) dùng 1 khách sạn, trả 4 nhà về kho.
  // Bến xe/công ty không tính. Số còn lại tính từ trạng thái các ô nên bán, siết, phá sản đều tự trả về kho.
  stockCap() {
    if (!this.settings.houseLimit) return null;
    return { ...({ 40: { houses: 32, hotels: 12 }, 60: { houses: 48, hotels: 18 } }[this.B.size] || { houses: 32, hotels: 12 }) };   // kho cố định theo cỡ bàn
  }
  stockLeft() {
    const cap = this.stockCap(); if (!cap) return null;
    let h = 0, k = 0;
    for (const [i, s] of Object.entries(this.props)) if (this.B.T[i].type === 'property') { if (s.houses >= HOTEL) k++; else h += s.houses; }
    return { houses: cap.houses - h, hotels: cap.hotels - k, cap };
  }
  // lỗi nếu kho không đủ để đổi ô idx từ cấp a lên cấp b
  stockErr(idx, a, b) {
    if (this.B.T[idx].type !== 'property') return null;
    const left = this.stockLeft(); if (!left) return null;
    const use = l => (l >= HOTEL ? [0, 1] : [l, 0]), [ha, ka] = use(a), [hb, kb] = use(b);
    if (kb - ka > left.hotels) return 'Kho ngân hàng đã hết khách sạn';
    if (hb - ha > left.houses) return left.houses > 0 ? `Kho ngân hàng chỉ còn ${left.houses} nhà` : 'Kho ngân hàng đã hết nhà';
    return null;
  }

  freeBuild(p, idx) {
    const pd = this.turn.pending;
    if (!pd || pd.kind !== 'freeBuild') return 'Không có lượt xây miễn phí';
    if (!this.freeBuildTiles(p).includes(idx)) return 'Hãy chọn thành phố của bạn (chưa thế chấp, chưa có khách sạn)';
    this.props[idx].houses++;
    this.turn.pending = null;
    this.addLog(`🏗️ ${p.name} xây miễn phí ${this.B.T[idx].name} lên ${LEVELS[this.props[idx].houses]}.`);
    this.nag(p, 'build');
    this.afterAction();
    return null;
  }

  // ---------- Xì dách (ô Lễ hội) ----------
  // Người đứng ở ô đặt cược 50–500tr, cả bàn được mời vào trong 10 giây (phải đủ tiền mặt bằng mức cược).
  // Không ai vào: chơi với Nhà cái (Xì bàng ×3, Xì dách ×2, Ngũ linh ×2; thua vào hũ chung; nhà cái rút tới 17).
  // Từ 2 người: solo, bài úp, mỗi người tự rút/dằn (đủ 16 mới dằn, tối đa 5 lá). Cao nhất ăn cả tiền cược trên bàn,
  // bằng nhau chia đều (phần lẻ vào hũ), tất cả quắc thì hoàn tiền.
  xdBet(p, amount) {
    const pd = this.turn.pending;
    if (!pd || pd.kind !== 'xidach') return 'Bạn không ở bàn Xì dách';
    if (this.xd && this.xd.stage !== 'done') return 'Ván đang chơi';
    if (!Number.isInteger(amount) || amount < BET_MIN || amount > BET_MAX) return `Tiền cược từ ${BET_MIN}tr đến ${BET_MAX}tr`;
    if (amount > p.money) return 'Không đủ tiền mặt để cược';
    const invited = this.active().filter(o => o.id !== p.id && o.money >= amount).map(o => o.id);
    this.xd = { seq: ++this.xdSeq, host: p.id, bet: amount, stage: 'invite', invited, answers: {}, inviteUntil: this.now() + XD_INVITE * 1000, hands: [], result: null };
    this.turnDeadline = null;      // đồng hồ lượt tạm dừng, Xì dách có giờ riêng
    this.addLog(`🃏 ${p.name} mở sới Xì dách, cược ${amount}tr.${invited.length ? ' Mời cả bàn vào chơi!' : ''}`);
    if (!invited.length) this.xdStart();
    return null;
  }
  xdJoin(p, yes) {
    const z = this.xd;
    if (!z || z.stage !== 'invite' || !z.invited.includes(p.id)) return 'Không có lời mời Xì dách nào';
    if (z.answers[p.id] != null) return 'Bạn đã trả lời rồi';
    if (yes && p.money < z.bet) return 'Không đủ tiền mặt để vào chơi';
    z.answers[p.id] = yes;
    this.addLog(`🃏 ${p.name} ${yes ? 'vào sới Xì dách!' : 'không chơi Xì dách.'}`);
    if (z.invited.every(id => z.answers[id] != null)) this.xdStart();
    return null;
  }
  xdStart() {
    const z = this.xd;
    const ids = [z.host, ...z.invited.filter(id => z.answers[id] && !this.player(id).bankrupt && this.player(id).money >= z.bet)];
    const deck = shuffle(['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'].flatMap(r => ['♠', '♣', '♥', '♦'].map(su => r + su)));
    const dl = this.now() + XD_SEC * 1000;
    z.deck = deck; z.stage = 'play'; z.mode = ids.length > 1 ? 'solo' : 'dealer';
    z.hands = ids.map(id => ({ id, cards: [deck.pop(), deck.pop()], done: false, deadline: dl }));
    const special = h => ['xiban', 'xidach'].includes(xdHand(h).kind);
    if (z.mode === 'dealer') {
      z.dealer = [deck.pop(), deck.pop()];
      this.addLog(`🃏 Không ai vào sới, ${this.player(z.host).name} đánh với Nhà cái.`);
      if (special(z.hands[0].cards) || special(z.dealer)) return this.xdFinish(false);
      return null;
    }
    z.pot = z.bet * ids.length;
    ids.forEach(id => { this.player(id).money -= z.bet; });
    this.addLog(`🃏 Sới Xì dách ${ids.length} người, tổng cược ${z.pot}tr!`);
    z.hands.forEach(h => { if (special(h.cards)) h.done = true; });
    if (z.hands.every(h => h.done)) return this.xdFinish(false);
    return null;
  }
  xdHandOf(p) {
    const z = this.xd;
    if (!z || z.stage !== 'play') return null;
    const h = z.hands.find(x => x.id === p.id);
    return h && !h.done ? h : null;
  }
  xdHit(p) {
    const h = this.xdHandOf(p);
    if (!h) return 'Bạn không đang chơi Xì dách';
    if (h.cards.length >= 5) return 'Đã đủ 5 lá';
    h.cards.push(this.xd.deck.pop());
    const x = xdHand(h.cards);
    if (x.kind === 'quac' || h.cards.length === 5 || x.pts === 21) return this.xdDone(h);
    h.deadline = this.now() + XD_SEC * 1000;
    return null;
  }
  xdStand(p) {
    const h = this.xdHandOf(p);
    if (!h) return 'Bạn không đang chơi Xì dách';
    if (xdHand(h.cards).pts < 16) return 'Chưa đủ 16 điểm (non), phải rút thêm';
    return this.xdDone(h);
  }
  xdDone(h) {
    h.done = true;
    if (this.xd.hands.every(x => x.done)) return this.xdFinish(true);
    return null;
  }
  // Chủ bàn rời ván giữa chừng: hoàn tiền cược cho mọi người
  xdAbort() {
    const z = this.xd;
    if (z.stage === 'play' && z.mode === 'solo') z.hands.forEach(h => { this.player(h.id).money += z.bet; });
    this.xd = null;
  }
  xdFinish(dealerPlays) {
    const z = this.xd, host = this.player(z.host);
    const NAME = { xiban: 'Xì bàng', xidach: 'Xì dách', ngulinh: 'Ngũ linh', quac: 'Quắc' };
    const desc = h => NAME[h.kind] || `${h.pts} điểm`;
    if (z.mode === 'dealer' && dealerPlays) while (z.dealer.length < 5 && xdHand(z.dealer).pts < 17) z.dealer.push(z.deck.pop());
    z.stage = 'done'; delete z.deck;
    z.hands.forEach(h => { h.done = true; h.hand = xdHand(h.cards); delete h.deadline; });
    if (z.mode === 'dealer') {
      const me = z.hands[0].hand, dl = xdHand(z.dealer), k = xdCompare(me, dl), amount = Math.abs(k) * z.bet;
      if (k > 0) host.money += amount; else if (k < 0) this.toPot(host, amount);
      host.betStreak = k > 0 ? host.betStreak + 1 : k < 0 ? 0 : host.betStreak;
      z.result = { me, dl, k, amount };
      this.addLog(`🃏 ${host.name} (${desc(me)}) gặp Nhà cái (${desc(dl)}): ${k > 0 ? `thắng ${amount}tr!` : k < 0 ? `thua ${amount}tr vào hũ chung.` : 'hòa.'}`);
      if (amount >= 300 || Math.abs(k) >= 2) this.headline('xidach', { player: host.id, amount, k, me: me.kind, dl: dl.kind });
      if (host.betStreak >= 3) this.award(host, 'betKing');
    } else {
      const best = Math.max(...z.hands.map(h => xdScore(h.hand)));
      const winners = best < 0 ? [] : z.hands.filter(h => xdScore(h.hand) === best).map(h => h.id);
      const share = winners.length ? Math.floor(z.pot / winners.length) : 0;
      if (!winners.length) z.hands.forEach(h => { this.player(h.id).money += z.bet; });
      else {
        winners.forEach(id => { this.player(id).money += share; });
        const rest = z.pot - share * winners.length;
        if (rest) this.pot += rest;
      }
      z.hands.forEach(h => { const o = this.player(h.id); o.betStreak = winners.includes(h.id) ? o.betStreak + 1 : winners.length ? 0 : o.betStreak; });
      z.result = { winners, share };
      this.addLog(`🃏 Lật bài: ${z.hands.map(h => `${this.player(h.id).name} ${desc(h.hand)}`).join(', ')}. ${!winners.length ? 'Tất cả quắc, hoàn tiền cược.' : `${winners.map(id => this.player(id).name).join(', ')} ăn ${share}tr!`}`);
      if (winners.length) this.headline('xidach', { solo: true, player: winners[0], winners, amount: share, n: z.hands.length, me: z.hands.find(h => h.id === winners[0]).hand.kind });
      winners.forEach(id => { if (this.player(id).betStreak >= 3) this.award(this.player(id), 'betKing'); });
    }
    this.turn.pending = null;
    this.afterAction();
    this.resetTimer();
    return null;
  }
  // Bản xem Xì dách cho từng người: khi solo đang chơi, bài người khác bị úp
  xdView(viewer) {
    const z = this.xd, now = this.now();
    if (!z) return null;
    const hide = z.stage === 'play' && z.mode === 'solo';
    return { seq: z.seq, host: z.host, bet: z.bet, stage: z.stage, mode: z.mode, invited: z.invited, answers: z.answers, pot: z.pot, result: z.result,
      seconds: XD_SEC, inviteSeconds: XD_INVITE, inviteMsLeft: z.stage === 'invite' ? Math.max(0, z.inviteUntil - now) : null,
      dealer: z.dealer && (z.stage === 'done' ? z.dealer : [z.dealer[0], null]),
      hands: z.hands.map(h => {
        const open = !hide || h.id === viewer;
        return { id: h.id, done: h.done, n: h.cards.length, cards: open ? h.cards : h.cards.map(() => null), hand: open ? xdHand(h.cards) : null,
          msLeft: h.deadline && !h.done ? Math.max(0, h.deadline - now) : null };
      }) };
  }
  xdHidden() { return !!(this.xd && this.xd.stage === 'play' && this.xd.mode === 'solo'); }

  travel(p, idx) {
    const pd = this.turn.pending;
    if (!pd || pd.kind !== 'travel') return 'Bạn không ở ô Du lịch';
    if (!Number.isInteger(idx) || idx < 0 || idx >= this.B.size || idx === pd.tile) return 'Hãy chọn một ô khác để bay tới';
    this.turn.pending = null;
    this.addLog(`🧳 ${p.name} đi du lịch đến ${this.B.T[idx].name}.`);
    this.flying = true;
    this.moveTo(p, idx, this.dice.reduce((a, b) => a + b, 0));
    this.flying = false;
    this.afterAction();
    return null;
  }

  // ---------- Mua lại đất ----------
  buyoutPrice(idx) {
    const t = this.B.T[idx], s = this.props[idx];
    return 2 * (t.price + this.levelValue(idx));
  }

  doBuyout(p) {
    const pd = this.turn.pending;
    if (!pd || pd.kind !== 'buyout') return 'Không có đất để mua lại';
    const idx = pd.tile, s = this.props[idx], t = this.B.T[idx];
    if (s.owner === p.id || s.houses >= HOTEL || this.isPledged(idx)) return 'Không thể mua lại đất này';
    const price = this.buyoutPrice(idx);
    if (p.money < price) return 'Không đủ tiền mua lại';
    const owner = this.player(s.owner);
    this.pay(p, price, owner);
    s.owner = p.id;
    p.stats.buyouts++;
    this.addLog(`🔁 ${p.name} mua lại ${t.name} từ ${owner.name} với giá ${price}tr!`);
    this.headline('buyout', { player: p.id, owner: owner.id, tile: idx, amount: price });
    this.nag(p, 'buy');
    this.award(p, 'raider');
    this.turn.pending = null;
    if (s.houses < this.tileMax(idx) && !s.mortgaged) { this.turn.buildTile = idx; this.turn.buildMax = null; }
    this.afterAction();
    return null;
  }

  // ---------- Đấu giá ----------
  // Chủ đất đem 1 ô của mình ra đấu giá (trong lượt mình, hoặc khi đang nợ)
  startAuction(p, idx, floor) {
    if (!this.settings.auction) return 'Luật đấu giá đang tắt';
    if (this.trade) return 'Đang có đề nghị trao đổi chờ trả lời';
    if (!['roll', 'done'].includes(this.turn.phase) && p.money >= 0) return 'Hãy xong việc đang làm rồi mới đấu giá';
    const s = this.props[idx];
    if (!s || s.owner !== p.id) return 'Đây không phải đất của bạn';
    if (s.mortgaged) return 'Đất đang thế chấp, hãy chuộc lại trước';
    if (this.isPledged(idx)) return 'Đất đang cầm cố cho ngân hàng, trả hết khoản vay trước';
    if (!Number.isInteger(floor) || floor < 10) return 'Giá sàn tối thiểu 10tr';
    if (!this.active().some(o => o.id !== p.id)) return 'Không có ai để trả giá';
    this.auction = { tile: idx, seller: p.id, floor, bid: 0, bidder: null, endsAt: this.now() + AUCTION_MS };
    if (this.turn.buildTile === idx) this.turn.buildTile = null;
    const lv = s.houses ? ` (kèm ${this.lvName(idx)})` : '';
    this.addLog(`🔨 ${p.name} đem ${this.B.T[idx].name}${lv} ra đấu giá, giá sàn ${floor}tr!`);
    return null;
  }

  // Từ vòng 40, ô trống bị bỏ qua: ngân hàng đấu giá, khởi điểm bằng giá đất. Ai cũng trả giá được, kể cả người vừa bỏ qua
  bankAuctionOn() { return this.settings.bankAuction && this.round >= BANK_AUCTION_ROUND; }
  startBankAuction(p, idx) {
    if (!this.bankAuctionOn() || this.winner || this.auction || this.props[idx].owner != null) return;
    const t = this.B.T[idx];
    if (!this.active().some(o => o.money >= t.price)) { this.addLog(`🔨 Không ai đủ ${t.price}tr nên ngân hàng không đấu giá ${t.name}.`); return; }
    this.auction = { tile: idx, seller: null, bank: true, by: p.id, stage: 'bid', floor: t.price, bid: 0, bidder: null, endsAt: this.now() + AUCTION_MS };
    this.addLog(`🔨 Ngân hàng đem ${t.name} ra đấu giá, khởi điểm ${t.price}tr!`);
  }

  finishBankAuction(a) {
    const t = this.B.T[a.tile], s = this.props[a.tile], w = a.bidder && this.player(a.bidder), by = this.player(a.by);
    if (w && !w.bankrupt && w.money >= a.bid && s.owner == null) {
      // người bỏ qua nhận 20%; tự trúng hoặc đã phá sản thì tất cả vào hũ
      const cut = by.id === w.id || by.bankrupt ? 0 : Math.round(a.bid * BANK_AUCTION_CUT / 100);
      w.money -= a.bid; by.money += cut; this.pot += a.bid - cut;
      s.owner = w.id; s.houses = 0; s.mortgaged = false;
      w.stats.auctionsWon++; w.stats.bought++;
      this.award(w, 'firstBuy');
      this.addLog(`🔨 ${w.name} trúng đấu giá ${t.name} với ${a.bid}tr. ${cut ? `${by.name} nhận ${cut}tr, ` : ''}hũ chung thêm ${a.bid - cut}tr.`);
      if (cut) this.clearDebt(by);
      this.nag(w, 'buy');
      this.checkQuickWin();
      if (this.winner) return;
      // đặc quyền: xây ngay tới Biệt thự (tự trả tiền xây)
      if (t.type === 'property' && this.bankOpts(a.tile, w).some(o => o.lv && !o.why)) {
        this.auction = { ...a, stage: 'build', endsAt: this.now() + BANK_BUILD_MS };
        return;
      }
    } else this.addLog(`🔨 Không ai mua được ${t.name}, ô vẫn để trống.`);
    this.afterAction();
    this.resetTimer();
  }

  bankOpts(idx, p) {
    const s = this.props[idx], now = s.houses;
    return Array.from({ length: BANK_BUILD_MAX + 1 }, (_, lv) => {
      s.houses = now;
      const cost = lv ? this.buildCost(idx, lv) : 0, why = (lv && this.stockErr(idx, 0, lv)) || (p.money < cost ? `Thiếu ${cost - p.money}tr` : null);
      s.houses = lv; const rent = this.rentFor(idx, 1); s.houses = now;
      return { lv, cost, rent, why };
    });
  }

  // Người trúng chọn cấp xây (0 = chỉ lấy đất)
  bankBuild(p, level) {
    const a = this.auction;
    if (!a || a.stage !== 'build') return 'Không có lượt xây sau đấu giá';
    if (p.id !== a.bidder) return 'Chỉ người trúng đấu giá được xây';
    const o = this.bankOpts(a.tile, p)[level];
    if (!Number.isInteger(level) || !o) return 'Chỉ xây được tới Biệt thự';
    if (level && o.why) return o.why;
    if (level) {
      p.money -= o.cost; p.stats.buildSpent += o.cost;
      this.props[a.tile].houses = level;
      this.addLog(`🏗️ ${p.name} xây ${this.lvName(a.tile, level)} ở ${this.B.T[a.tile].name} (${o.cost}tr).`);
      this.nag(p, 'build');
    }
    this.auction = null;
    this.afterAction();
    this.resetTimer();
    return null;
  }

  bid(p, amount) {
    const a = this.auction;
    if (!a) return 'Không có phiên đấu giá nào';
    if (a.stage === 'build') return 'Phiên đấu giá đã xong';
    if (p.id === a.seller) return 'Bạn là người bán, không thể trả giá';
    if (!Number.isInteger(amount)) return 'Giá không hợp lệ';
    if (amount < a.floor) return `Giá sàn là ${a.floor}tr`;
    if (amount <= a.bid) return `Phải trả cao hơn ${a.bid}tr`;
    if (amount > p.money) return 'Không đủ tiền mặt';
    a.bid = amount;
    a.bidder = p.id;
    a.endsAt = Math.max(a.endsAt, this.now() + AUCTION_BID_MS);
    this.addLog(`🔨 ${p.name} trả ${amount}tr.`);
    return null;
  }

  finishAuction() {
    const a = this.auction;
    this.auction = null;
    if (a.bank) return this.finishBankAuction(a);
    const t = this.B.T[a.tile];
    const s = this.props[a.tile];
    const seller = this.player(a.seller);
    const w = a.bidder && this.player(a.bidder);
    if (w && !w.bankrupt && w.money >= a.bid && s.owner === a.seller && !s.mortgaged) {
      w.money -= a.bid;
      seller.money += a.bid;
      s.owner = w.id;
      w.stats.auctionsWon++;
      w.stats.bought++;
      seller.stats.auctionsSold++;
      this.addLog(`🔨 ${w.name} thắng đấu giá ${t.name} với ${a.bid}tr, trả cho ${seller.name}!`);
      this.nag(w, 'buy');
    } else {
      this.addLog(`🔨 Không ai trả đủ giá sàn, ${t.name} vẫn thuộc về ${seller.name}.`);
    }
    this.afterAction();
    this.resetTimer();
  }

  // ---------- Tặng tiền (tự nguyện, lúc nào cũng được) ----------
  donate(p, toId, amount) {
    const to = this.player(toId);
    if (!to || to.bankrupt || to.id === p.id) return 'Chọn người để tặng';
    if (!Number.isInteger(amount) || amount < 1) return 'Số tiền không hợp lệ';
    if (p.money <= 0) return 'Bạn không có tiền mặt để tặng';
    if (amount > p.money) return `Bạn chỉ có ${p.money}tr tiền mặt`;
    p.money -= amount;
    to.money += amount;
    p.stats.donated += amount;
    to.stats.received += amount;
    this.clearDebt(to);
    this.addLog(`🎁 ${p.name} tặng ${to.name} ${amount}tr.`);
    return null;
  }

  // ---------- Vay tiền giữa người chơi ----------
  tilesOf(pid) { return Object.keys(this.props).map(Number).filter(i => this.props[i].owner === pid); }
  tileValue(i) { const t = this.B.T[i], s = this.props[i]; return (s.mortgaged ? t.price / 2 : t.price) + this.levelValue(i); }
  // Giá nâng từ cấp k-1 lên cấp k (đất: giá 1 nhà; bến xe: bảng BUS_COST)
  lvCost(i, k) { const t = this.B.T[i]; return t.type === 'airport' ? BUS_COST[k] || 0 : t.type === 'utility' ? UTIL_COST[k] || 0 : t.houseCost || 0; }
  // Tổng giá trị công trình đang có trên ô
  levelValue(i, h = this.props[i].houses) { let v = 0; for (let k = 1; k <= h; k++) v += this.lvCost(i, k); return v; }
  lvName(i, h = this.props[i].houses) { const ty = this.B.T[i].type; return ty === 'airport' ? BUS_LEVELS[h] : ty === 'utility' ? UTIL_LEVELS[h] : LEVELS[h]; }
  busCount(id) { return this.B.airports.filter(a => this.props[a].owner === id).length; }
  utilCount(id) { return this.B.utilities.filter(u => this.props[u].owner === id).length; }
  // Cấp cao nhất của ô: bến xe 3 cấp (khi có từ 2 bến), đất thành phố theo maxLevel()
  tileMax(i) {
    const t = this.B.T[i], o = this.props[i].owner;
    if (t.type === 'airport') return this.busCount(o) >= 2 ? 3 : 0;
    if (t.type === 'utility') return this.utilCount(o) >= 2 ? 3 : 0;
    return t.type === 'property' ? this.maxLevel() : 0;
  }

  // Người vay gửi đề nghị: vay ai, bao nhiêu, lãi %, hạn mấy vòng
  creditPropose(p, a) {
    if (this.creditReq) return 'Đang có một đề nghị vay chờ trả lời';
    const lender = this.player(a.to);
    if (!lender || lender.bankrupt || lender.id === p.id) return 'Chọn người cho vay';
    const amount = Number(a.amount), rate = Number(a.rate), rounds = Number(a.rounds);
    if (!Number.isInteger(amount) || amount < 10) return 'Số tiền vay tối thiểu 10tr';
    if (!Number.isInteger(rate) || rate < 0 || rate > 50) return 'Lãi từ 0% đến 50%';
    if (!Number.isInteger(rounds) || rounds < 1 || rounds > 10) return 'Hạn trả từ 1 đến 10 vòng';
    if (this.credits.some(c => c.borrower === p.id && c.lender === lender.id)) return `Bạn đang còn nợ ${lender.name}, hãy trả xong trước`;
    if (amount > lender.money) return `${lender.name} không có đủ tiền mặt`;
    this.creditReq = { id: ++this.creditSeq, borrower: p.id, lender: lender.id, amount, rate, rounds };
    this.addLog(`🤲 ${p.name} hỏi vay ${lender.name} ${amount}tr (lãi ${rate}%, hạn ${rounds} vòng).`);
    return null;
  }

  creditAccept(p) {
    const r = this.creditReq;
    if (!r || r.lender !== p.id) return 'Không có đề nghị vay nào gửi bạn';
    const b = this.player(r.borrower);
    if (p.money < r.amount) return 'Bạn không có đủ tiền mặt để cho vay';
    this.creditReq = null;
    p.money -= r.amount;
    b.money += r.amount;
    const owed = r.amount + Math.round(r.amount * r.rate / 100);
    this.credits.push({ id: r.id, borrower: b.id, lender: p.id, amount: r.amount, owed, rate: r.rate, dueRound: this.round + r.rounds });
    p.stats.p2pLent += r.amount;
    this.award(p, 'pawnshop');
    b.stats.p2pBorrowed += r.amount;
    this.clearDebt(b);
    this.addLog(`🤝 ${p.name} cho ${b.name} vay ${r.amount}tr. Đến vòng ${this.round + r.rounds} phải trả ${owed}tr.`);
    return null;
  }

  creditDecline(p) {
    const r = this.creditReq;
    if (!r || r.lender !== p.id) return 'Không có đề nghị vay nào gửi bạn';
    this.creditReq = null;
    this.addLog(`🙅 ${p.name} từ chối cho ${this.player(r.borrower).name} vay.`);
    return null;
  }

  creditCancel(p) {
    const r = this.creditReq;
    if (!r || r.borrower !== p.id) return 'Bạn không có đề nghị vay nào';
    this.creditReq = null;
    this.addLog(`${p.name} huỷ đề nghị vay.`);
    return null;
  }

  // Trả nợ sớm (một phần hoặc hết), tiền lãi đã tính sẵn trong số phải trả
  creditRepay(p, id, amount) {
    const c = this.credits.find(x => x.id === id && x.borrower === p.id);
    if (!c) return 'Không tìm thấy khoản nợ';
    if (!Number.isInteger(amount) || amount < 1) return 'Số tiền không hợp lệ';
    if (p.money <= 0) return 'Bạn không có tiền mặt';
    const x = Math.min(amount, c.owed, p.money);
    const lender = this.player(c.lender);
    p.money -= x; lender.money += x; c.owed -= x;
    this.clearDebt(lender);
    if (!c.owed) this.credits = this.credits.filter(y => y !== c);
    this.addLog(`💵 ${p.name} trả ${lender.name} ${x}tr${c.owed ? `, còn nợ ${c.owed}tr` : ', đã trả hết nợ'}.`);
    return null;
  }

  // ---------- Thuê người đòi nợ ----------
  // Người cho vay thuê 1 trong 4 nhân vật đi theo con nợ trong số vòng chọn (trả trọn gói 20tr/vòng).
  // Cuối mỗi vòng nhân vật tự thu 10% tổng nợ (lúc thuê); thiếu tiền thì con nợ bị âm tiền, tự xoay xở hoặc phá sản.
  // Con nợ ở tù: nhân vật đứng ngoài tù than vãn, vòng đó không tính và không thu.
  collectorHire(p, id, who, rounds) {
    const c = this.credits.find(x => x.id === id && x.lender === p.id);
    if (!c) return 'Không tìm thấy khoản cho vay';
    if (c.collector) return `${COLLECTORS[c.collector.who].name} đang đi đòi khoản này rồi`;
    if (!Number.isInteger(who) || !COLLECTORS[who]) return 'Hãy chọn người đi đòi nợ';
    if (!Number.isInteger(rounds) || rounds < 1 || rounds > COLLECTOR_MAX) return `Thuê từ 1 đến ${COLLECTOR_MAX} vòng`;
    const fee = rounds * COLLECTOR_FEE;
    if (p.money < fee) return `Cần ${fee}tr tiền mặt để thuê`;
    p.money -= fee;
    const per = Math.max(1, Math.ceil(c.owed * COLLECT_PCT / 100));
    c.collector = { who, roundsLeft: rounds, rounds, per };
    const b = this.player(c.borrower), w = COLLECTORS[who];
    this.addLog(`🧾 ${p.name} thuê ${w.icon} ${w.name} đi đòi nợ ${b.name} trong ${rounds} vòng (${fee}tr). Cuối mỗi vòng thu ${per}tr.`);
    this.headline('collectorHire', { player: b.id, lender: p.id, who, rounds, amount: per });
    return null;
  }

  // Người cho vay trả tiền cho người đòi nợ diễn (chỉ để vui, tiền vào hũ chung).
  // Chỉ trong lượt của mình, mỗi lượt 1 lần. Nhân vật diễn liền 2 lần cho cả bàn xem.
  collectorShow(p, id, level) {
    const c = this.credits.find(x => x.id === id && x.lender === p.id);
    if (!c) return 'Không tìm thấy khoản cho vay';
    if (!c.collector) return 'Hãy thuê người đi đòi trước';
    if (this.turn.showed) return 'Mỗi lượt chỉ được cho diễn 1 lần';
    const lv = SHOW_LEVELS[level];
    if (!Number.isInteger(level) || !lv) return 'Hãy chọn mức diễn';
    if (p.money < lv.price) return `Cần ${lv.price}tr tiền mặt`;
    this.toPot(p, lv.price);
    this.turn.showed = true;
    const w = COLLECTORS[c.collector.who], b = this.player(c.borrower);
    this.show = { seq: ++this.showSeq, debtor: b.id, lender: p.id, who: c.collector.who, level };
    this.headline('collectorShow', { player: b.id, lender: p.id, who: c.collector.who, level, amount: lv.price });
    this.addLog(`🎭 ${p.name} chi ${lv.price}tr (vào hũ) cho ${w.name} diễn "${w.shows[level].name}" (${lv.name}) trước mặt ${b.name}!`);
    return null;
  }

  // Cuối vòng (đầu vòng mới): người đòi nợ thu tiền
  runCollectors() {
    for (const c of [...this.credits]) {
      const k = c.collector;
      if (!k) continue;
      const b = this.player(c.borrower), l = this.player(c.lender), w = COLLECTORS[k.who];
      if (b.inJail) {
        const line = Math.floor(Math.random() * w.whine.length);
        this.addLog(`🧾 ${w.name} đứng ngoài tù chờ ${b.name}: "${w.whine[line]}" (vòng này không tính)`);
        this.headline('collectorWhine', { player: b.id, lender: l.id, who: k.who, line });
        continue;
      }
      const x = Math.min(k.per, c.owed);
      this.pay(b, x, l);
      this.clearDebt(l);
      c.owed -= x;
      k.roundsLeft--;
      this.addLog(`🧾 ${w.name} thu của ${b.name} ${x}tr trả ${l.name}${c.owed ? `, còn nợ ${c.owed}tr` : ', hết nợ'}.`);
      this.headline('collectorTake', { player: b.id, lender: l.id, who: k.who, amount: x, left: c.owed });
      if (!c.owed) { this.credits = this.credits.filter(y => y !== c); continue; }
      if (k.roundsLeft <= 0) { c.collector = null; this.addLog(`🧾 ${w.name} hết hạn thuê, đi về.`); }
    }
  }

  // Con nợ đang bị theo đòi mua đất / xây nhà / nhận tiền: hiện câu đòi nợ ngẫu nhiên (chỉ để vui)
  nag(p, why) {
    if (!p || p.bankrupt || this.nagged.has(p.id)) return;
    const c = this.credits.find(x => x.borrower === p.id && x.collector);
    if (!c) return;
    this.nagged.add(p.id);
    const w = COLLECTORS[c.collector.who];
    const line = Math.floor(Math.random() * w.lines.length);
    this.headline('collector', { player: p.id, lender: c.lender, who: c.collector.who, line, why });
  }

  nagSnap() {
    this.nagged = new Set();
    const snap = new Map();
    for (const c of this.credits) if (c.collector) snap.set(c.borrower, this.player(c.borrower).money);
    return snap;
  }

  // Sau mỗi thao tác: con nợ có tiền tăng thì bị réo (trừ khi tự bán nhà/thế chấp để xoay tiền)
  nagFlush(snap, type) {
    if (!snap.size || ['sell', 'mortgage'].includes(type)) return;
    for (const [id, m0] of snap) {
      const p = this.player(id);
      if (p && p.money > m0) this.nag(p, 'money');
    }
  }

  // ---------- Động đất (thẻ Cơ hội/Khí vận) ----------
  // Quân của mọi người (trừ người đang ở tù) trượt ngẫu nhiên 1–3 ô tới hoặc lui. Ô mới tới không tính gì, qua Bắt đầu không nhận tiền.
  doQuake(p) {
    const moves = [];
    for (const o of this.active()) {
      if (o.inJail) continue;
      const n = (1 + Math.floor(Math.random() * 3)) * (Math.random() < 0.5 ? -1 : 1);
      const from = o.pos, w = this.B.walk(from, o.route, n), to = w.pos;
      o.pos = to; o.route = w.route; o.trail = { seq: ++this.trailSeq, path: w.path, slide: true };
      moves.push({ id: o.id, from, to, n });
      if (o.id === this.current().id) this.turn.buildTile = null;
    }
    this.quake = { seq: ++this.quakeSeq, by: p.id, moves };
    this.headline('quake', { player: p.id });
    this.addLog(`🌋 Động đất! ${moves.map(m => `${this.player(m.id).name} trượt ${m.n > 0 ? 'tới' : 'lùi'} ${Math.abs(m.n)} ô`).join(', ') || 'Không ai bị trượt'}.`);
  }

  // ---------- Xúc xắc khổng lồ (đầu vòng, 10%) ----------
  // Lăn dọc một cạnh bàn (ưu tiên cạnh có người), ai đứng ở ô thường trên cạnh đó bị đè bẹp, mất 1 lượt.
  rollBigDie() {
    const onSide = s => this.active().filter(o => !o.inJail && o.pos > s * this.B.q && o.pos < (s + 1) * this.B.q);
    const busy = [0, 1, 2, 3].filter(s => onSide(s).length);
    const side = busy.length ? busy[Math.floor(Math.random() * busy.length)] : Math.floor(Math.random() * 4);
    const crushed = onSide(side);
    crushed.forEach(o => { o.flat = 1; });
    this.bigDie = { seq: ++this.bigDieSeq, side, crushed: crushed.map(o => o.id), face: 1 + Math.floor(Math.random() * 6) };
    this.headline('bigDie', { players: crushed.map(o => o.id) });
    this.addLog(`🎲 Xúc xắc khổng lồ lăn qua bàn cờ! ${crushed.length ? `${crushed.map(o => o.name).join(', ')} bị đè bẹp, mất 1 lượt.` : 'May quá, không trúng ai.'}`);
  }

  // Đầu vòng: khoản vay bạn đến hạn -> hỏi chủ nợ muốn đòi tiền hay siết đất
  collectDueCredits() {
    for (const c of [...this.credits]) {
      if (c.dueRound > this.round) continue;
      const b = this.player(c.borrower), l = this.player(c.lender);
      this.credits = this.credits.filter(y => y !== c);
      const z = { id: c.id, lender: l.id, borrower: b.id, remaining: c.owed, stage: 'choose', endsAt: this.now() + SEIZE_MS };
      if (!this.tilesOf(b.id).some(i => !this.isPledged(i))) { this.seizures.push(z); this.creditDue(l, z.id, 'demand', true); continue; }
      this.seizures.push(z);
      this.addLog(`⏰ Đến hạn: ${b.name} nợ ${l.name} ${c.owed}tr. ${l.name} chọn đòi tiền hay siết đất!`);
    }
  }

  // Chủ nợ chọn: 'demand' đòi tiền mặt (thiếu thì con nợ phải xoay xở như nợ tiền thuê), 'seize' siết đất
  creditDue(p, id, how, auto = false) {
    const z = this.seizures.find(x => x.id === id && x.lender === p.id);
    if (!z) return 'Không có khoản nợ đến hạn nào';
    const b = this.player(z.borrower);
    if (how === 'seize') {
      if (z.stage === 'seize') return 'Hãy chọn ô đất để siết';
      if (!this.tilesOf(b.id).some(i => !this.isPledged(i))) return `${b.name} không còn đất để siết (đất cầm cố ngân hàng không siết được)`;
      z.stage = 'seize'; z.endsAt = this.now() + SEIZE_MS;
      this.addLog(`🏚️ ${p.name} quyết siết đất của ${b.name} (nợ ${z.remaining}tr).`);
      return null;
    }
    if (how !== 'demand') return 'Hãy chọn đòi tiền hoặc siết đất';
    this.seizures = this.seizures.filter(x => x !== z);
    this.addLog(`💵 ${p.name} ${auto ? '(tự động) ' : ''}đòi ${b.name} trả ${z.remaining}tr.`);
    this.pay(b, z.remaining, p);
    this.clearDebt(p);
    return null;
  }

  // Ô nên siết khi hết giờ: ô rẻ nhất mà đủ trừ hết nợ (chủ nợ đủ tiền thối), không có thì ô đắt nhất dưới mức nợ
  seizePick(z, l) {
    const tiles = this.tilesOf(z.borrower).filter(i => !(this.auction && this.auction.tile === i) && (z.bank || !this.isPledged(i)));
    const cover = tiles.filter(i => this.tileValue(i) >= z.remaining && l.money >= this.tileValue(i) - z.remaining)
      .sort((a, b) => this.tileValue(a) - this.tileValue(b));
    if (cover.length) return cover[0];
    const under = tiles.filter(i => this.tileValue(i) < z.remaining).sort((a, b) => this.tileValue(b) - this.tileValue(a));
    return under.length ? under[0] : null;
  }

  // Siết 1 ô theo giá trị (giá đất + nhà): đắt hơn nợ thì chủ nợ thối lại phần chênh, rẻ hơn thì trừ bớt nợ và chọn tiếp
  creditSeize(p, id, tile, auto = false) {
    const z = this.seizures.find(x => x.id === id && x.lender === p.id);
    if (!z) return 'Không có ô đất nào để bạn chọn';
    if (z.stage !== 'seize') return 'Hãy chọn đòi tiền hay siết đất trước';
    if (!this.props[tile] || this.props[tile].owner !== z.borrower) return 'Hãy chọn một ô đất của con nợ';
    if (this.auction && this.auction.tile === tile) return 'Ô này đang được đấu giá';
    if (this.isPledged(tile)) return 'Ô này đang cầm cố cho ngân hàng';
    const b = this.player(z.borrower), v = this.tileValue(tile);
    const change = Math.max(0, v - z.remaining);
    if (change > p.money) return `Ô này đáng ${v}tr, bạn phải thối lại ${change}tr nhưng không đủ tiền mặt`;
    const debt = z.remaining, houses = this.props[tile].houses;
    this.props[tile].owner = p.id;
    if (this.turn.buildTile === tile) this.turn.buildTile = null;
    this.dropStalePending();
    p.stats.seized++;
    this.headline('seize', { player: p.id, owner: z.borrower, tile, value: v, debt, change, houses });
    this.award(p, 'ruthless');
    if (change) {
      p.money -= change; b.money += change; this.clearDebt(b);
      this.seizures = this.seizures.filter(x => x !== z);
      this.addLog(`🏚️ ${p.name} ${auto ? '(tự động) ' : ''}siết ${this.B.T[tile].name} (đáng ${v}tr) trừ nợ ${z.remaining}tr, thối lại ${b.name} ${change}tr.`);
    } else {
      z.remaining -= v;
      this.addLog(`🏚️ ${p.name} ${auto ? '(tự động) ' : ''}siết ${this.B.T[tile].name} (đáng ${v}tr) của ${b.name}${z.remaining ? `, còn thiếu ${z.remaining}tr` : ', xong nợ'}.`);
      if (!z.remaining) this.seizures = this.seizures.filter(x => x !== z);
      else if (this.tilesOf(b.id).some(i => !this.isPledged(i))) z.endsAt = this.now() + SEIZE_MS;
      else this.creditDue(p, z.id, 'demand', true);
    }
    this.checkQuickWin();
    return null;
  }

  // Đất đổi chủ ngoài lượt (trao đổi, siết nợ) có thể làm việc đang chờ không còn hợp lệ:
  // - đang được hỏi mua lại một ô mà giờ chính mình sở hữu (hoặc ô đã về ngân hàng)
  // - đang chọn ô tổ chức Lễ hội nhưng không còn ô đất thành phố nào
  dropStalePending() {
    const pd = this.turn.pending;
    if (!pd) return;
    const cur = this.current();
    const stale = (pd.kind === 'buyout' && (!this.props[pd.tile] || this.props[pd.tile].owner === cur.id)) ||
      (pd.kind === 'freeBuild' && !this.freeBuildTiles(cur).length) || (pd.kind === 'blackout' && !this.blackoutTiles(cur).length);
    if (!stale) return;
    this.turn.pending = null;
    this.afterAction();
  }

  // ---------- Trao đổi ----------
  proposeTrade(p, a) {
    if (this.trade) return 'Đang có một đề nghị trao đổi chờ trả lời';
    if (!['roll', 'done'].includes(this.turn.phase)) return 'Hãy xong việc đang làm rồi mới trao đổi';
    const to = this.player(a.to);
    if (!to || to.bankrupt || to.id === p.id) return 'Chọn người để trao đổi';
    const ints = v => Math.max(0, Math.floor(Number(v) || 0));
    const tiles = v => [...new Set((Array.isArray(v) ? v : []).map(Number))];
    const offer = {
      give: { money: ints(a.giveMoney), tiles: tiles(a.giveTiles) },
      get: { money: ints(a.getMoney), tiles: tiles(a.getTiles) },
    };
    const err = this.validateTrade(p, to, offer);
    if (err) return err;
    if (!offer.give.money && !offer.get.money && !offer.give.tiles.length && !offer.get.tiles.length) return 'Đề nghị đang trống';
    this.trade = { id: ++this.tradeSeq, from: p.id, to: to.id, ...offer };
    this.addLog(`🤝 ${p.name} đề nghị trao đổi với ${to.name}.`);
    return null;
  }

  validateTrade(from, to, offer) {
    for (const i of offer.give.tiles) if (!this.props[i] || this.props[i].owner !== from.id) return 'Có ô không còn là của người đưa';
    for (const i of offer.get.tiles) if (!this.props[i] || this.props[i].owner !== to.id) return 'Có ô không còn là của người nhận';
    if ([...offer.give.tiles, ...offer.get.tiles].some(i => this.isPledged(i))) return 'Có ô đang cầm cố cho ngân hàng, không trao đổi được';
    if (offer.give.money > Math.max(0, from.money)) return `${from.name} không đủ tiền mặt`;
    if (offer.get.money > Math.max(0, to.money)) return `${to.name} không đủ tiền mặt`;
    return null;
  }

  acceptTrade(p) {
    const tr = this.trade;
    if (!tr || tr.to !== p.id) return 'Không có đề nghị nào cho bạn';
    const from = this.player(tr.from);
    const err = this.validateTrade(from, p, tr);
    if (err) { this.trade = null; this.addLog(`🤝 Trao đổi bị huỷ: ${err}.`); return null; }
    from.money -= tr.give.money; p.money += tr.give.money;
    p.money -= tr.get.money; from.money += tr.get.money;
    tr.give.tiles.forEach(i => { this.props[i].owner = p.id; });
    tr.get.tiles.forEach(i => { this.props[i].owner = from.id; });
    from.stats.trades++; p.stats.trades++;
    this.clearDebt(from); this.clearDebt(p);
    this.trade = null;
    this.dropStalePending();
    const names = l => l.map(i => this.B.T[i].name).join(', ');
    const desc = (m, l) => [m ? `${m}tr` : '', l.length ? names(l) : ''].filter(Boolean).join(' + ') || 'không gì';
    this.addLog(`🤝 ${from.name} và ${p.name} đã trao đổi: ${from.name} đưa ${desc(tr.give.money, tr.give.tiles)}, nhận ${desc(tr.get.money, tr.get.tiles)}.`);
    this.checkQuickWin();
    return null;
  }

  declineTrade(p) {
    if (!this.trade || this.trade.to !== p.id) return 'Không có đề nghị nào cho bạn';
    this.addLog(`🤝 ${p.name} từ chối trao đổi.`);
    this.trade = null;
    return null;
  }

  cancelTrade(p) {
    if (!this.trade || this.trade.from !== p.id) return 'Bạn không có đề nghị nào';
    this.addLog(`🤝 ${p.name} huỷ đề nghị trao đổi.`);
    this.trade = null;
    return null;
  }

  // ---------- Thắng nhanh ----------
  checkQuickWin() {
    if (this.winner || !this.settings.quickWin) return;
    for (const p of this.active()) {
      const groups = Object.keys(this.B.groupTiles).filter(g => this.B.groupTiles[g].every(i => this.props[i].owner === p.id));
      if (groups.length >= 3) {
        return this.setWinner(p, `độc quyền 3 nhóm màu (${groups.map(g => GROUPS[g].name).join(', ')})`);
      }
      const side = this.B.sideTiles.findIndex(l => l.every(i => this.props[i].owner === p.id));
      if (side >= 0) return this.setWinner(p, `độc quyền cả cạnh ${['dưới', 'trái', 'trên', 'phải'][side]} của bàn cờ`);
    }
  }

  setWinner(p, reason) {
    this.winner = p.id;
    this.winReason = reason;
    this.auction = null; this.trade = null;
    this.addLog(`🏆 ${p.name} CHIẾN THẮNG vì ${reason}!`);
  }

  // ---------- Money ----------
  pay(from, amount, to) {
    from.money -= amount;
    if (to) to.money += amount;
    if (from.money < 0) {
      from.debtTo = to ? to.id : null;
      from.debtLast = amount;
      this.addLog(`⚠️ ${from.name} đang nợ ${-from.money}tr! Cần hạ cấp nhà/thế chấp/vay hoặc phá sản.`);
    }
  }

  // Tiền phạt/thuế: vào hũ chung giữa bàn
  toPot(from, amount) {
    this.pay(from, amount, null);
    this.pot += amount;
  }

  die() { return 1 + Math.floor(Math.random() * 6); }

  // Nổ hũ: đổ 2 xúc xắc, nhận (tổng × 2,5%) của hũ (5%–30%), phần còn lại giữ trong hũ
  collectPot(p) {
    if (!this.pot) { this.addLog(`💰 Hũ chung đang trống, ${p.name} không được gì.`); return; }
    const dice = [this.die(), this.die()];
    const pct = (dice[0] + dice[1]) * POT_STEP;
    const amount = Math.max(1, Math.round(this.pot * pct / 100));
    this.pot -= amount;
    p.money += amount;
    this.potRoll = { seq: ++this.potSeq, player: p.id, dice, pct, amount, left: this.pot };
    this.addLog(`💥 ${p.name} nổ hũ: đổ ${dice[0]} + ${dice[1]} → ${String(pct).replace('.', ',')}% = ${amount}tr (hũ còn ${this.pot}tr).`);
    if (amount >= 100) this.headline('pot', { player: p.id, amount, pct });
    if (amount >= 100) this.award(p, 'potHunter');
  }

  ownsGroup(pid, group) {
    return this.B.groupTiles[group].every(i => this.props[i].owner === pid);
  }

  rentFor(idx, dice) {
    const t = this.B.T[idx], s = this.props[idx];
    if (!s || s.owner == null || s.mortgaged) return 0;
    let rent;
    if (t.type === 'property') {
      rent = s.houses > 0 ? t.rent[s.houses] : (this.ownsGroup(s.owner, t.group) ? t.rent[0] * 2 : t.rent[0]);
      if (this.ev('storm') && (t.group === 'pink' || t.group === 'orange')) rent *= 0.5;
      if (this.ev('boom') && this.event.group === t.group) rent *= 1.5;
    } else if (t.type === 'airport') {
      // bàn có nhiều bến xe: tính theo tỉ lệ bến sở hữu (sở hữu hết = mức 4 bến)
      const n = Math.ceil(this.busCount(s.owner) * 4 / this.B.airports.length);
      rent = 25 * 2 ** (n - 1) * BUS_MULT[s.houses || 0];
      if (this.ev('tourism')) rent *= 2;
    } else {
      rent = [4, 10, 20][Math.ceil(this.utilCount(s.owner) * 3 / this.B.utilities.length) - 1] * dice * UTIL_MULT[s.houses || 0];   // theo tỉ lệ công ty sở hữu
    }
    return Math.round(rent);
  }

  // ---------- Building & mortgage ----------
  checkOwn(p, idx) {
    const s = this.props[idx];
    if (!s) return 'Ô này không phải đất';
    if (s.owner !== p.id) return 'Đất này không phải của bạn';
    return null;
  }

  buildCost(idx, level) {
    const t = this.B.T[idx], s = this.props[idx];
    const cost = this.levelValue(idx, level) - this.levelValue(idx);
    return this.ev('cheapBuild') ? Math.round(cost / 2) : cost;
  }

  // Bảng mua/nâng cấp của người đang đi: mọi cấp của ô kèm giá cộng dồn, tiền thuê thật và lý do chưa chọn được
  buildView() {
    const pd = this.turn.pending, p = this.current();
    const kind = pd ? pd.kind : this.turn.buildTile != null ? 'build' : null;
    if (this.winner || !['buy', 'buyout', 'build'].includes(kind)) return null;
    const i = pd ? pd.tile : this.turn.buildTile, t = this.B.T[i], s = this.props[i], now = s.houses;
    const base = kind === 'buy' ? t.price : kind === 'buyout' ? this.buyoutPrice(i) : 0;
    const limit = kind === 'buy' ? (t.type === 'property' ? BUY_BUILD_MAX : 0) : kind === 'buyout' ? now : this.buildLimit(i);
    const few = t.type === 'airport' ? this.busCount(p.id) < 2 && 'Cần từ 2 bến xe' : t.type === 'utility' ? this.utilCount(p.id) < 2 && 'Cần từ 2 công ty' : null;
    const opts = [], keep = s.owner;
    s.owner = p.id;   // tính thử tiền thuê như thể đã là đất của mình
    for (let l = kind === 'buy' ? 0 : now; l <= this.tileMax(i); l++) {
      s.houses = now;
      const cost = base + (l > now ? this.buildCost(i, l) : 0), stock = l > now ? this.stockErr(i, now, l) : null;
      let why = null;
      if (l === now && kind === 'build') why = 'Đang có';
      else if (l > now && few) why = few;
      else if (l > limit) why = 'Chưa mở';
      else if (stock) why = stock;
      else if (kind === 'build' && l > HOTEL && t.type === 'property' && this.turn.buildQuizFail === i) why = 'Sai câu hỏi, chờ lượt sau';
      else if (p.money < cost) why = `Thiếu ${cost - p.money}tr`;
      s.houses = l;
      opts.push({ lv: l, cost, rent: this.rentFor(i, 1), why });
    }
    s.houses = now; s.owner = keep;
    return { kind, tile: i, now, base, from: kind === 'buyout' ? keep : null, cheap: !!this.ev('cheapBuild'), opts };
  }

  // Cấp cao nhất được xây lượt này: vừa mua thì tới Nhà phố, dừng ở đất mình thì +1 cấp
  buildLimit(idx) { return Math.max(this.props[idx].houses + 1, this.turn.buildMax || 0); }

  // Xây/nâng cấp (chỉ khi vừa mua hoặc dừng ở đất của mình trong lượt này)
  buildTo(p, idx, level) {
    const err = this.checkOwn(p, idx); if (err) return err;
    const t = this.B.T[idx], s = this.props[idx];
    if (t.type === 'airport' && this.busCount(p.id) < 2) return 'Cần sở hữu từ 2 bến xe mới được nâng cấp bến';
    if (t.type === 'utility' && this.utilCount(p.id) < 2) return 'Cần sở hữu từ 2 công ty (Điện, Nước, Gas) mới được nâng cấp';
    if (!['property', 'airport', 'utility'].includes(t.type)) return 'Chỉ xây được trên đất thành phố, bến xe hoặc công ty';
    if (this.turn.pending) return 'Hãy quyết định việc đang chờ trước';
    if (this.turn.buildTile !== idx) return 'Chỉ xây được khi vừa dừng ở đất của mình';
    if (s.mortgaged) return 'Đất đang thế chấp';
    if (!Number.isInteger(level) || level < 1 || level > this.tileMax(idx)) return t.type === 'property' && level > HOTEL ? `Từ vòng ${TOWER_ROUND} mới được nâng tầng khách sạn` : 'Cấp không hợp lệ';
    if (level <= s.houses) return `Đã có ${this.lvName(idx)}`;
    if (level > this.buildLimit(idx)) return `Lần này chỉ xây được tới ${this.lvName(idx, this.buildLimit(idx))}`;
    const se = this.stockErr(idx, s.houses, level); if (se) return se;
    const cost = this.buildCost(idx, level);
    if (p.money < cost) return 'Không đủ tiền';
    if (t.type === 'property' && level > HOTEL && this.quizPass !== idx) {   // nâng tầng khách sạn: phải trả lời đúng 1 câu
      if (this.turn.buildQuizFail === idx) return 'Bạn đã trả lời sai, lượt sau mới được thử nâng tầng lại';
      this.quizStart(p, { mode: 'build', pack: BUILD_PACK, total: 1, tile: idx, level });
      this.addLog(`🧠 ${p.name} trả lời câu hỏi để nâng tầng ${t.name}...`);
      this.afterAction();
      return null;
    }
    p.money -= cost;
    p.stats.buildSpent += cost;
    s.houses = level;
    this.turn.buildTile = null;
    this.addLog(`🏗️ ${p.name} ${t.type !== 'property' ? 'nâng cấp thành' : 'xây'} ${this.lvName(idx, level)} ở ${t.name} (${cost}tr).`);
    this.nag(p, 'build');
    return null;
  }

  // Bán 1 lần thì ô idx còn cấp nào, nhận lại bao nhiêu
  sellStep(idx) {
    const t = this.B.T[idx], s = this.props[idx];
    let to = s.houses - 1;
    // bán khách sạn mà kho không đủ 4 nhà: hạ xuống mức kho cho phép (luật gốc)
    const left = t.type === 'property' && s.houses === HOTEL ? this.stockLeft() : null;
    const short = !!left && left.houses < HOTEL - 1;
    if (short) to = Math.max(0, left.houses);
    let refund = 0;
    for (let l = s.houses; l > to; l--) refund += this.lvCost(idx, l) / 2;
    return { to, refund, left, short };
  }

  // Đang nợ: các cách xoay tiền (mỗi ô 1 bước: hạ nhà, hết nhà thì thế chấp) và tổng tối đa xoay được
  raiseView(p) {
    const opts = []; let max = 0;
    for (const i of this.tilesOf(p.id)) {
      const s = this.props[i];
      if (s.mortgaged || this.isPledged(i) || (this.auction && this.auction.tile === i)) continue;
      opts.push(s.houses ? { tile: i, act: 'sell', gain: this.sellStep(i).refund } : { tile: i, act: 'mortgage', gain: this.B.T[i].price / 2 });
      max += (s.houses ? this.levelValue(i) / 2 : 0) + this.B.T[i].price / 2;
    }
    return { opts, max };
  }
  // Tự xoay tiền: mỗi bước chọn khoản nhỏ nhất đủ trả hết nợ, không có thì chọn khoản lớn nhất
  raiseAuto(p) {
    if (p.money >= 0) return 'Bạn không nợ';
    const { max } = this.raiseView(p);
    if (p.money + max < 0) return `Bán hết vẫn thiếu ${-(p.money + max)}tr, hãy vay thêm hoặc tuyên bố phá sản`;
    for (let k = 0; k < 500 && p.money < 0; k++) {
      const { opts } = this.raiseView(p), o = opts.filter(x => x.gain >= -p.money).sort((a, b) => a.gain - b.gain)[0] || opts.sort((a, b) => b.gain - a.gain)[0];
      if (!o) break;
      const err = o.act === 'sell' ? this.sellHouse(p, o.tile) : this.mortgage(p, o.tile);
      if (err) return err;
    }
    return null;
  }

  sellHouse(p, idx) {
    const err = this.checkOwn(p, idx); if (err) return err;
    const t = this.B.T[idx], s = this.props[idx];
    if (!s.houses) return 'Không có công trình để bán';
    if (this.isPledged(idx)) return 'Đất đang cầm cố cho ngân hàng, trả hết khoản vay trước';
    const { to, refund, left, short } = this.sellStep(idx);
    s.houses = to;
    p.money += refund;
    this.addLog(`${p.name} hạ ${t.name} xuống ${this.lvName(idx)}, nhận ${refund}tr.${short ? ` (kho chỉ còn ${Math.max(0, left.houses)} nhà)` : ''}`);
    this.clearDebt(p);
    return null;
  }

  mortgage(p, idx) {
    const err = this.checkOwn(p, idx); if (err) return err;
    const t = this.B.T[idx], s = this.props[idx];
    if (s.mortgaged) return 'Đất đã thế chấp';
    if (s.houses > 0) return 'Phải bán hết công trình trên đất trước khi thế chấp';
    if (this.isPledged(idx)) return 'Đất đang cầm cố cho ngân hàng';
    s.mortgaged = true;
    p.money += t.price / 2;
    if (this.turn.buildTile === idx) this.turn.buildTile = null;
    this.addLog(`${p.name} thế chấp ${t.name}, nhận ${t.price / 2}tr.`);
    this.clearDebt(p);
    return null;
  }

  unmortgage(p, idx) {
    const err = this.checkOwn(p, idx); if (err) return err;
    const t = this.B.T[idx], s = this.props[idx];
    if (!s.mortgaged) return 'Đất không bị thế chấp';
    const cost = Math.round(t.price / 2 * 1.1);
    if (p.money < cost) return 'Không đủ tiền';
    p.money -= cost;
    s.mortgaged = false;
    this.addLog(`${p.name} chuộc lại ${t.name} (${cost}tr).`);
    return null;
  }

  // ---------- Ngân hàng ----------
  maxBorrow(p) {
    return Math.max(0, Math.floor(this.netWorth(p) * LOAN_RATIO) - p.loan);
  }

  // Ô đang được cầm cố cho một khoản vay ngân hàng (khoá: không bán/hạ cấp/thế chấp/trao đổi/đấu giá)
  isPledged(i) {
    const s = this.props[i], o = s && s.owner && this.player(s.owner);
    return !!o && o.bankLoans.some(l => l.pledge && l.pledge.includes(+i));
  }
  needPledge() { return this.round >= PLEDGE_ROUND; }
  // Cấp công trình cao nhất: Khách sạn, từ vòng TOWER_ROUND thêm tối đa 4 tầng
  maxLevel() { return this.round >= TOWER_ROUND ? HOTEL + 4 : HOTEL; }

  borrow(p, amount, pledge) {
    if (!Number.isInteger(amount) || amount <= 0) return 'Số tiền không hợp lệ';
    const max = this.maxBorrow(p);
    if (amount > max) return `Bạn chỉ được vay thêm tối đa ${max}tr`;
    let tiles = [];
    if (this.needPledge()) {
      tiles = [...new Set((Array.isArray(pledge) ? pledge : []).map(Number))];
      for (const i of tiles) {
        const s = this.props[i];
        if (!s || s.owner !== p.id) return 'Chỉ cầm cố được đất của bạn';
        if (s.mortgaged) return `${this.B.T[i].name} đang thế chấp`;
        if (this.isPledged(i)) return `${this.B.T[i].name} đã cầm cố cho khoản vay khác`;
        if (this.auction && this.auction.tile === i) return `${this.B.T[i].name} đang đấu giá`;
      }
      const val = tiles.reduce((a, i) => a + this.tileValue(i), 0);
      if (val < amount) return `Từ vòng ${PLEDGE_ROUND}: phải cầm cố đất trị giá ít nhất ${amount}tr (đang chọn ${val}tr)`;
    }
    // Đang nợ mà vay thêm: khoản mới cùng hạn với khoản cũ sớm nhất (không lấy nợ mới trả nợ cũ để kéo dài hạn)
    const due = p.bankLoans.length ? Math.min(...p.bankLoans.map(l => l.due)) : this.round + LOAN_ROUNDS;
    p.loan += amount;
    p.bankLoans.push({ amount, due, ...(tiles.length ? { pledge: tiles } : {}) });
    p.money += amount;
    p.stats.borrowed += amount;
    this.addLog(`🏦 ${p.name} vay ngân hàng ${amount}tr, hạn trả vòng ${due}${tiles.length ? `, cầm cố ${tiles.map(i => this.B.T[i].name).join(', ')}` : ''} (tổng nợ vay ${p.loan}tr).`);
    this.clearDebt(p);
    return null;
  }

  repay(p, amount) {
    if (!Number.isInteger(amount) || amount <= 0) return 'Số tiền không hợp lệ';
    if (!p.loan) return 'Bạn không có khoản vay nào';
    if (amount > p.loan) return `Bạn chỉ còn nợ ${p.loan}tr`;
    if (amount > p.money) return 'Không đủ tiền mặt';
    p.loan -= amount;
    p.money -= amount;
    this.reduceBankLoans(p, amount);
    this.addLog(`🏦 ${p.name} trả ngân hàng ${amount}tr${p.loan ? ` (còn nợ ${p.loan}tr)` : ', đã tất toán khoản vay'}.`);
    return null;
  }

  // Trả bớt nợ ngân hàng: trừ vào khoản đến hạn sớm nhất trước
  reduceBankLoans(p, amount) {
    p.bankLoans.sort((a, b) => a.due - b.due);
    for (const l of p.bankLoans) { const x = Math.min(l.amount, amount); l.amount -= x; amount -= x; if (!amount) break; }
    p.bankLoans = p.bankLoans.filter(l => l.amount > 0);
  }

  // Đầu vòng: khoản vay ngân hàng đến hạn -> ngân hàng đòi gốc. Thiếu tiền mặt thì siết đất theo giá trị tương xứng (thừa thì thối lại)
  collectBankLoans() {
    for (const p of this.active()) {
      // còn 1 vòng nữa đến hạn: nhân viên ngân hàng tới nhắc (chỉ để vui)
      const soon = p.bankLoans.filter(l => l.due === this.round + 1).reduce((a, l) => a + l.amount, 0);
      if (soon) this.headline('bankRemind', { player: p.id, amount: soon });
      const due = p.bankLoans.filter(l => l.due <= this.round);
      if (!due.length) continue;
      let owed = due.reduce((a, l) => a + l.amount, 0);
      const pledged = due.flatMap(l => l.pledge || []).filter(i => this.props[i].owner === p.id);
      p.bankLoans = p.bankLoans.filter(l => l.due > this.round);
      p.loan -= owed;
      const cash = Math.min(Math.max(0, p.money), owed);
      p.money -= cash; owed -= cash;
      this.addLog(`🏦 Đến hạn: ngân hàng thu ${cash + owed}tr tiền gốc của ${p.name}${owed ? `, thiếu ${owed}tr` : ''}.`);
      this.headline('bankCollect', { player: p.id, amount: cash + owed, cash, short: owed });
      while (owed > 0) {
        const z = { borrower: p.id, remaining: owed, bank: true };
        // siết đất đã cầm cố trước (ô rẻ nhất đủ trả nợ, không thì ô đắt nhất), rồi mới tới đất khác
        const pl = pledged.filter(i => this.props[i].owner === p.id);
        const cover = pl.filter(i => this.tileValue(i) >= owed).sort((a, b) => this.tileValue(a) - this.tileValue(b));
        const tile = pl.length ? (cover[0] ?? pl.sort((a, b) => this.tileValue(b) - this.tileValue(a))[0]) : this.seizePick(z, { money: Infinity });
        if (tile == null) break;
        const v = this.tileValue(tile), s = this.props[tile], debt = owed, houses = s.houses;
        s.owner = null; s.houses = 0; s.mortgaged = false; delete s.dark;
        if (this.turn.buildTile === tile) this.turn.buildTile = null;
        const change = Math.max(0, v - owed);
        p.money += change; owed = Math.max(0, owed - v);
        this.headline('bankSeize', { player: p.id, tile, value: v, debt, change, houses });
        this.addLog(`🏦 Ngân hàng siết ${this.B.T[tile].name} (đáng ${v}tr) của ${p.name}${change ? `, thối lại ${change}tr` : owed ? `, còn thiếu ${owed}tr` : ''}.`);
      }
      if (owed > 0) this.pay(p, owed, null);
      this.dropStalePending();
    }
  }

  clearDebt(p) {
    if (p.money >= 0 && (p.debtTo !== null || p.debtLast)) {
      p.debtTo = null; p.debtLast = 0;
      this.addLog(`${p.name} đã trả hết nợ.`);
    }
  }

  // ---------- Bankruptcy & end ----------
  declareBankrupt(p) {
    if (p.money >= 0) return 'Bạn chưa nợ nên không thể phá sản';
    if (this.xd && this.xd.stage !== 'done' && this.xd.host === p.id) this.xdAbort();   // chủ sới phá sản: hủy sới, hoàn tiền
    this.headline('bankrupt', { player: p.id });
    const creditor = p.debtTo ? this.player(p.debtTo) : null;
    const wasCurrent = this.current().id === p.id;
    // Bán hết nhà cho ngân hàng (nửa giá)
    for (const [i, s] of Object.entries(this.props)) {
      if (s.owner !== p.id) continue;
      if (s.houses) { p.money += this.levelValue(i) / 2; s.houses = 0; }
    }
    // Còn nợ vay ngân hàng: đất về ngân hàng trước, chủ nợ khác không nhận đất
    const bankFirst = p.loan > 0;
    const heir = !bankFirst && creditor && !creditor.bankrupt ? creditor : null;
    for (const s of Object.values(this.props)) {
      if (s.owner !== p.id) continue;
      if (heir) s.owner = heir.id;
      else { s.owner = null; s.mortgaged = false; delete s.dark; }
    }
    if (creditor && !creditor.bankrupt && p.money < 0) {
      // Chủ nợ đã nhận đủ tiền lúc thanh toán, trừ lại phần con nợ không trả nổi
      creditor.money += Math.max(p.money, -p.debtLast);
    } else if (heir && p.money > 0) {
      heir.money += p.money;
    }
    p.jailCards.filter(d => d !== 'wheel').forEach(deck => {
      const list = deck === 'chance' ? CHANCE : CHEST;
      this.decks[deck].push(list.findIndex(c => c.kind === 'jailCard'));
    });
    p.jailCards = [];
    this.returnHeld(p);
    p.money = 0; p.loan = 0; p.bankLoans = []; p.bankrupt = true; p.inJail = false; p.jailLock = 0; p.flat = 0;
    if (this.trade && (this.trade.from === p.id || this.trade.to === p.id)) this.trade = null;
    if (this.creditReq && (this.creditReq.borrower === p.id || this.creditReq.lender === p.id)) this.creditReq = null;
    this.credits = this.credits.filter(c => c.borrower !== p.id && c.lender !== p.id);
    this.seizures = this.seizures.filter(z => z.borrower !== p.id && z.lender !== p.id);
    if (this.auction && this.auction.seller === p.id) { this.auction = null; this.addLog('🔨 Phiên đấu giá bị huỷ.'); }
    if (this.auction && this.auction.stage === 'build' && this.auction.bidder === p.id) { this.auction = null; this.resetTimer(); }   // trúng xong thì phá sản: thôi xây
    if (this.auction && this.auction.bidder === p.id) { this.auction.bidder = null; this.auction.bid = 0; }
    this.addLog(`💀 ${p.name} PHÁ SẢN!${heir ? ` Tài sản chuyển cho ${heir.name}.` : ' Tài sản về ngân hàng.'}`);

    const alive = this.active();
    if (alive.length === 1) {
      this.setWinner(alive[0], 'là người cuối cùng trụ lại');
    } else {
      this.checkQuickWin();
      if (!this.winner && wasCurrent) {
        if (this.auction) { this.auction = null; this.addLog('🔨 Phiên đấu giá bị huỷ.'); }
        this.nextTurn();
      }
    }
    return null;
  }

  netWorth(p) {
    let v = p.money;
    for (const [i, s] of Object.entries(this.props)) {
      if (s.owner !== p.id) continue;
      const t = this.B.T[i];
      v += s.mortgaged ? t.price / 2 : t.price;
      if (s.houses) v += this.levelValue(i);
    }
    for (const c of this.credits) {
      if (c.lender === p.id) v += c.owed;
      if (c.borrower === p.id) v -= c.owed;
    }
    return v - p.loan;
  }

  // Kết thúc theo tài sản (chủ phòng bấm, hết vòng hoặc hết giờ)
  endByWorth(why = 'Chủ phòng kết thúc ván') {
    if (this.winner) return 'Ván đã kết thúc';
    const best = [...this.active()].sort((a, b) => this.netWorth(b) - this.netWorth(a))[0];
    this.addLog(`⏱️ ${why}.`);
    this.setWinner(best, `có tổng tài sản cao nhất (${this.netWorth(best).toLocaleString('vi-VN')}tr)`);
    return null;
  }

  toJSON() {
    const now = this.now();
    return {
      players: this.players.map(p => ({
        id: p.id, name: p.name, color: p.color, zodiac: p.zodiac, money: p.money, pos: p.pos, route: p.route, trail: p.trail,
        loan: p.loan, bankLoans: p.bankLoans, maxBorrow: this.maxBorrow(p),
        inJail: p.inJail, jailTurns: p.jailTurns, jailLock: p.jailLock, jailCards: p.jailCards.length, heldCards: p.heldCards.map(h => ({ deck: h.deck, turnsLeft: h.turnsLeft })), badges: p.badges,
        bankrupt: p.bankrupt, flat: p.flat, worth: this.netWorth(p), stats: p.stats,
      })),
      props: this.props,
      settings: this.settings,
      cur: this.cur,
      round: this.round,
      elapsedMs: now - this.startedAt,
      diceCount: this.diceCount,
      turn: this.turn,
      autoEndMsLeft: this.autoEndAt ? Math.max(0, this.autoEndAt - now) : null,
      turnMsLeft: this.turnDeadline && !this.auction ? Math.max(0, this.turnDeadline - now) : null,
      auction: this.auction && { tile: this.auction.tile, seller: this.auction.seller, floor: this.auction.floor, bid: this.auction.bid, bidder: this.auction.bidder, msLeft: Math.max(0, this.auction.endsAt - now),
        bank: !!this.auction.bank, by: this.auction.by || null, stage: this.auction.stage || 'bid', opts: this.auction.stage === 'build' ? this.bankOpts(this.auction.tile, this.player(this.auction.bidder)) : null },
      bankAuctionOn: this.bankAuctionOn(),
      trade: this.trade,
      spinMsLeft: this.spinUntil && !this.winner ? Math.max(0, this.spinUntil - now) : null,
      credits: this.credits,
      creditReq: this.creditReq,
      seizures: this.seizures.map(z => ({ ...z, msLeft: Math.max(0, z.endsAt - now) })),
      season: (this.season0 + Math.floor((this.round - 1) / SEASON_ROUNDS)) % SEASONS,
      nearWin: this.winner ? [] : this.nearWin,
      rents: Object.fromEntries(Object.keys(this.props).filter(i => this.props[i].owner && !this.props[i].mortgaged).map(i => [i, this.rentFor(+i, 1)])),
      raise: this.winner ? {} : Object.fromEntries(this.active().filter(p => p.money < 0).map(p => [p.id, this.raiseView(p)])),
      pickTiles: this.turn.pending && !this.winner ? { freeBuild: () => this.freeBuildTiles(this.current()), blackout: () => this.blackoutTiles(this.current()), goBonus: () => this.freeBuildTiles(this.current()) }[this.turn.pending.kind]?.() || null : null,
      pot: this.pot,
      potRoll: this.potRoll,
      quake: this.quake,
      show: this.show,
      bigDie: this.bigDie,
      collectorFee: COLLECTOR_FEE,
      quiz: this.quiz ? { seq: this.quiz.seq, player: this.quiz.player, step: this.quiz.step, msLeft: Math.max(0, this.quiz.deadline - now), seconds: PACKS[this.quiz.pack].seconds, revealMs: QUIZ_REVEAL_MS,
        mode: this.quiz.mode, pack: this.quiz.pack, total: this.quiz.total, tile: this.quiz.tile, level: this.quiz.level, rules: PACKS[this.quiz.pack],
        subj: QUIZ[this.quiz.cur.subj].name, icon: QUIZ[this.quiz.cur.subj].icon, q: this.quiz.cur.q, a: this.quiz.cur.a, last: this.quiz.last && { ...this.quiz.last, subj: QUIZ[this.quiz.last.subj].name } } : null,
      wheel: this.wheel ? { seq: this.wheel.seq, player: this.wheel.player, result: this.wheel.result,
        msLeft: this.wheel.until ? Math.max(0, this.wheel.until - now) : null } : null,
      xd: this.xdView(null),
      news: this.news,
      event: this.settings.events ? this.event : null,
      buyoutPrice: this.turn.pending && this.turn.pending.kind === 'buyout' ? this.buyoutPrice(this.turn.pending.tile) : null,
      maxLevel: this.maxLevel(), needPledge: this.needPledge(),
      pledged: Object.keys(this.props).filter(i => this.isPledged(i)).map(Number),
      build: this.buildView(),
      buildCosts: this.turn.buildTile != null ? Array.from({ length: this.tileMax(this.turn.buildTile) }, (_, k) => k + 1).map(l => (l > this.props[this.turn.buildTile].houses && l <= this.buildLimit(this.turn.buildTile) && !this.stockErr(this.turn.buildTile, this.props[this.turn.buildTile].houses, l) ? this.buildCost(this.turn.buildTile, l) : null)) : null,
      buildStockErr: this.turn.buildTile != null ? this.stockErr(this.turn.buildTile, this.props[this.turn.buildTile].houses, this.props[this.turn.buildTile].houses + 1) : null,
      stock: (l => (l ? { houses: l.houses, hotels: l.hotels, capHouses: l.cap.houses, capHotels: l.cap.hotels } : null))(this.stockLeft()),
      tileRent: this.tileRent,
      dice: this.dice,
      seq: this.seq,
      lastCard: this.lastCard,
      log: this.log.slice(-60),
      winner: this.winner,
      winReason: this.winReason,
    };
  }
}

module.exports = { Game, normalizeSettings, DEFAULT_SETTINGS, xdHand, xdCompare };
