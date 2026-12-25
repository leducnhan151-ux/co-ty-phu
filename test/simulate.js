'use strict';
// Mô phỏng nhiều ván với 3 "bot" ngẫu nhiên để tìm lỗi logic.
// Dùng đồng hồ giả để kiểm tra cả đấu giá, hết giờ lượt và giới hạn thời gian.
const assert = require('assert');
const { Game } = require('../game');
const save = require('../save');
const { CHANCE, CHEST, HOTEL } = require('../board');
const BOARD = require('../board');
const pledgeAll = (g, p) => Object.keys(g.props).map(Number).filter(i => g.props[i].owner === p.id && !g.props[i].mortgaged && !g.isPledged(i));
function tryBorrow(g, p, amount) {
  const before = p.bankLoans.length ? Math.min(...p.bankLoans.map(l => l.due)) : null;
  const err = g.handle(p.id, { type: 'borrow', amount, pledge: pledgeAll(g, p) });
  if (!err && before != null) assert.strictEqual(p.bankLoans[p.bankLoans.length - 1].due, before, 'vay thêm không được kéo dài hạn');
  if (!err && g.round >= BOARD.PLEDGE_ROUND) assert(p.bankLoans[p.bankLoans.length - 1].pledge, 'từ vòng 80 phải cầm cố');
  return err;
}

const GAMES = Number(process.argv[2] || 200);
const SIZES = process.argv[3] ? process.argv[3].split(',').map(Number) : BOARD.BOARD_SIZES;
const rnd = n => Math.floor(Math.random() * n);
const pick = a => a[rnd(a.length)];
let finished = 0, totalTurns = 0;
const reasons = {};
const { PACKS } = require('../quiz');
const seen = { corner: 0, wheel: 0, xidach: 0, xdSolo: 0, pot: 0, freeBuild: 0, card: 0, kept: 0, opened: 0, auction: 0, trade: 0, travel: 0, buyout: 0, timeout: 0, event: 0, quiz: 0, quizJail: 0, quizWin: 0, quizChamp: 0, buildQuiz: 0, buildQuizOk: 0, jailLock: 0 };

for (let gi = 0; gi < GAMES; gi++) {
  let clock = 0;
  let g = new Game([
    { id: 'a', name: 'An', color: 'r', zodiac: 0 },
    { id: 'b', name: 'Bình', color: 'g', zodiac: 1 },
    { id: 'c', name: 'Chi', color: 'b', zodiac: 2 },
    ...(gi % 3 === 1 ? [{ id: 'd', name: 'Dũng', color: 'y', zodiac: 3 }, { id: 'e', name: 'Em', color: 'p', zodiac: 4 }] : []),
  ], {
    clock: () => clock,
    diceCount: gi % 2 ? 1 : 2,
    quickWin: gi % 3 !== 0,
    houseLimit: gi % 2 === 0,
    events: gi % 4 !== 0,
    buyout: gi % 5 !== 0,
    auction: gi % 6 !== 0,
    bankAuction: gi % 5 !== 1,
    attackCards: gi % 4 !== 1,
    goBonus: gi % 5 !== 2,
    limitRounds: gi % 7 === 0 ? 10 : 0,
    limitMinutes: gi % 11 === 0 ? 30 : 0,
    turnSeconds: 60,
    boardSize: SIZES[gi % SIZES.length],
  });
  let steps = 0;
  while (!g.winner && steps < 6000) {
    steps++;
    clock += 1000;
    // máy chủ khởi động lại giữa ván: dựng lại từ bản lưu rồi chơi tiếp
    if (Math.random() < 0.05) { const js = JSON.stringify(g), r = save.unpack(save.pack({ code: 'X', members: [], game: g })); assert(r, 'khôi phục được'); assert.strictEqual(JSON.stringify(r.game), js); g = r.game; g.now = () => clock; delete g.resume; seen.restored = (seen.restored || 0) + 1; }
    // Đôi khi để hết giờ
    if (Math.random() < 0.01) { clock += 61000; if (g.tick()) seen.timeout++; continue; }

    // Người đang nợ tự xử lý
    for (const p of g.players) {
      if (p.bankrupt || p.money >= 0 || g.winner) continue;
      const own = Object.keys(g.props).filter(i => g.props[i].owner === p.id);
      let fixed = false;
      if (Math.random() < 0.5 && !g.handle(p.id, { type: 'raiseAuto' })) { assert(p.money >= 0); seen.raiseAuto = (seen.raiseAuto || 0) + 1; continue; }
      for (const i of own) { if (!g.handle(p.id, { type: 'sell', tile: i })) { fixed = true; break; } }
      if (!fixed) for (const i of own) { if (!g.handle(p.id, { type: 'mortgage', tile: i })) { fixed = true; break; } }
      if (!fixed && g.maxBorrow(p) > 0 && Math.random() < 0.5) tryBorrow(g, p, g.maxBorrow(p));
      else if (!fixed && Math.random() < 0.5) g.handle(p.id, { type: 'bankrupt' });
    }
    if (g.winner) break;

    // Đấu giá: người khác trả giá ngẫu nhiên, rồi để hết giờ
    if (g.auction && g.auction.bank) {
      seen.bankAuction = (seen.bankAuction || 0) + 1;
      const a = g.auction, tile = a.tile;
      if (a.stage === 'build') {
        const w = g.player(a.bidder), m = w.money, lv = rnd(4), o = g.toJSON().auction.opts[lv];
        const err = g.handle(w.id, { type: 'bankBuild', level: lv });
        if (o.why) assert(err); else { assert.strictEqual(err, null); assert.strictEqual(w.money, m - o.cost); assert.strictEqual(g.props[tile].houses, lv); assert.strictEqual(g.auction, null); }
        if (err) clock += 16000, g.tick();
        continue;
      }
      assert(g.round >= 40); assert.strictEqual(g.props[tile].owner, null);
      for (const p of g.active()) { const amt = Math.max(a.floor, a.bid + 10); if (Math.random() < 0.4 && p.money >= amt) assert.strictEqual(g.handle(p.id, { type: 'bid', amount: amt }), null); }
      const sum = () => g.pot + g.players.reduce((s, p) => s + p.money, 0), w = a.bidder && g.player(a.bidder), was = sum(), pot = g.pot;
      clock += 13000;
      for (let k = 0; k < 6 && g.auction === a && !g.winner; k++) assert(g.tick());
      if (g.props[tile].owner != null) { assert.strictEqual(g.props[tile].owner, w.id); assert(g.pot > pot); assert.strictEqual(sum(), was, 'tiền chỉ chuyển chỗ, không mất'); seen.bankSold = (seen.bankSold || 0) + 1; }
      continue;
    }
    if (g.auction) {
      seen.auction++;
      const a = g.auction, seller = g.player(a.seller), tile = a.tile;
      assert(g.handle(seller.id, { type: 'bid', amount: a.floor + 10 }), 'người bán không được tự trả giá');
      assert(g.handle(seller.id, { type: 'mortgage', tile }), 'không thế chấp ô đang đấu giá');
      for (const p of g.active()) {
        if (p.id === seller.id) continue;
        const amt = Math.max(a.floor, a.bid + 10 + rnd(60));
        if (Math.random() < 0.5 && p.money >= amt) assert.strictEqual(g.handle(p.id, { type: 'bid', amount: amt }), null);
      }
      assert(g.handle(g.current().id, { type: 'roll' }), 'không được tung khi đang đấu giá');
      const winner = a.bidder, price = a.bid;
      let sm = seller.money;
      clock += 13000;
      // mỗi tick xử lý 1 việc (vd. khoản nợ đến hạn hết giờ chọn được xử lý trước)
      let canPay = true;
      for (let k = 0; k < 6 && g.auction && !g.winner; k++) {
        sm = seller.money; canPay = winner && g.player(winner).money >= price && g.props[tile].owner === seller.id;
        assert(g.tick(), 'đấu giá phải kết thúc');
      }
      if (g.winner) break;
      assert.strictEqual(g.auction, null);
      if (winner && canPay) {
        assert.strictEqual(g.props[tile].owner, winner, 'người trả cao nhất nhận đất');
        assert.strictEqual(seller.money, sm + price, 'tiền về người bán');
      } else if (!winner) assert.strictEqual(g.props[tile].owner, seller.id, 'không ai trả thì đất vẫn của chủ');
      continue;
    }

    // Vay giữa người chơi: người cho vay trả lời, chủ nợ chọn đất, thỉnh thoảng có đề nghị mới / trả sớm
    if (g.creditReq) {
      const r = g.creditReq;
      const err = g.handle(r.lender, { type: Math.random() < 0.6 ? 'creditAccept' : 'creditDecline' });
      if (err) assert.strictEqual(g.handle(r.borrower, { type: 'creditCancel' }), null);
      seen.credit = (seen.credit || 0) + 1;
      continue;
    }
    if (g.seizures.length && Math.random() < 0.5) {
      const z = g.seizures[0];
      const own = Object.keys(g.props).map(Number).filter(i => g.props[i].owner === z.borrower && !g.isPledged(i));
      const l = g.player(z.lender), b = g.player(z.borrower);
      if (z.stage === 'choose') {
        const how = Math.random() < 0.5 ? 'demand' : 'seize';
        if (how === 'demand') {
          const lm = l.money, bm = b.money, owe = z.remaining;
          assert.strictEqual(g.handle(z.lender, { type: 'creditDue', id: z.id, how }), null);
          assert.strictEqual(l.money, lm + owe); assert.strictEqual(b.money, bm - owe);
          seen.demand = (seen.demand || 0) + 1;
        } else assert.strictEqual(g.handle(z.lender, { type: 'creditDue', id: z.id, how }), own.length ? null : g.handle(z.lender, { type: 'creditDue', id: z.id, how }));
      } else if (own.length) {
        const t = pick(own), v = g.tileValue(t), change = Math.max(0, v - z.remaining), lm = l.money, bm = b.money, rem = z.remaining;
        const err = g.handle(z.lender, { type: 'creditSeize', id: z.id, tile: t });
        if (change > lm || (g.auction && g.auction.tile === t)) assert(err);
        else {
          assert.strictEqual(err, null); seen.seize = (seen.seize || 0) + 1;
          assert.strictEqual(g.props[t].owner, l.id);
          if (change) { assert.strictEqual(l.money, lm - change); assert.strictEqual(b.money, bm + change); }
          else if (rem - v > 0 && own.length === 1) assert.strictEqual(b.money, bm - (rem - v), 'hết đất thì đòi phần còn lại');
        }
      }
      if (g.winner) break;
    }
    if (Math.random() < 0.02) {
      const al = g.active();
      if (al.length > 1) {
        const [b, l] = [pick(al), pick(al)];
        if (b !== l && b.money >= 0) g.handle(b.id, { type: 'creditPropose', to: l.id, amount: 10 * (1 + rnd(30)), rate: rnd(51), rounds: 1 + rnd(10) });
      }
    }
    for (const c of g.credits) if (Math.random() < 0.02) g.handle(c.borrower, { type: 'creditRepay', id: c.id, amount: 1 + rnd(c.owed) });
    // Người cho vay (đang tới lượt) cho người đòi nợ diễn
    for (const c of g.credits) if (c.collector && c.lender === g.current().id && Math.random() < 0.1) {
      const l = g.player(c.lender), lv = rnd(4), price = [10, 20, 50, 80][lv], m0 = l.money, pot0 = g.pot, was = g.turn.showed;
      const err = g.handle(l.id, { type: 'collectorShow', id: c.id, level: lv });
      if (!was && m0 >= price && !g.auction && !g.spinUntil) { assert.strictEqual(err, null); assert.strictEqual(g.pot, pot0 + price); seen.show = (seen.show || 0) + 1; }
      else assert(err, 'diễn sai điều kiện');
    }
    // Người cho vay thuê người đòi nợ
    for (const c of g.credits) if (!c.collector && Math.random() < 0.05) {
      const l = g.player(c.lender), rounds = 1 + rnd(5), m0 = l.money;
      const err = g.handle(l.id, { type: 'collectorHire', id: c.id, who: rnd(4), rounds });
      if (m0 >= rounds * 20) { assert.strictEqual(err, null); assert.strictEqual(l.money, m0 - rounds * 20); seen.hire = (seen.hire || 0) + 1; }
      else assert(err, 'không đủ tiền thuê');
    }
    if (g.winner) break;
    // Tung bằng cách bấm Tung rồi Dừng (hoặc để tự dừng)
    if (g.turn.phase === 'roll' && !g.spinUntil && Math.random() < 0.3 && g.current().money >= 0) {
      assert.strictEqual(g.handle(g.current().id, { type: 'rollStart' }), null);
      if (Math.random() < 0.5) { clock += 5100; assert(g.tick(), 'tự dừng'); if (!g.winner) assert.strictEqual(g.spinUntil, null); }
      else assert.strictEqual(g.handle(g.current().id, { type: 'roll' }), null);
      continue;
    }

    // Trao đổi đang chờ: người nhận trả lời
    if (g.trade) {
      const to = g.player(g.trade.to);
      assert.strictEqual(g.handle(to.id, { type: Math.random() < 0.5 ? 'tradeAccept' : 'tradeDecline' }), null);
      seen.trade++;
      continue;
    }

    const p = g.current();
    const ph = g.turn.phase;
    if (p.money < 0) continue;
    const others = g.active().filter(o => o.id !== p.id);
    // Chủ đất đem đất ra đấu giá
    if ((ph === 'roll' || ph === 'done') && Math.random() < 0.03) {
      const mine = Object.keys(g.props).filter(i => g.props[i].owner === p.id && !g.props[i].mortgaged && !g.isPledged(i)).map(Number);
      if (mine.length) {
        const i = pick(mine);
        const err = g.handle(p.id, { type: 'auctionStart', tile: i, floor: 10 + rnd(g.B.T[i].price) });
        if (g.settings.auction) assert.strictEqual(err, null); else assert(err);
        continue;
      }
    }
    if ((ph === 'roll' || ph === 'done') && Math.random() < 0.04 && others.length) {
      const o = pick(others);
      const mine = Object.keys(g.props).filter(i => g.props[i].owner === p.id).map(Number);
      const theirs = Object.keys(g.props).filter(i => g.props[i].owner === o.id).map(Number);
      g.handle(p.id, { type: 'tradePropose', to: o.id, giveMoney: rnd(Math.max(1, p.money / 4)),
        giveTiles: mine.length ? [pick(mine)] : [], getMoney: 0, getTiles: theirs.length ? [pick(theirs)] : [] });
      continue;
    }
    if (ph === 'roll') {
      if (p.inJail && p.jailLock) {   // tù Olympia: không nộp tiền / dùng thẻ được, tung đôi cũng không ra
        seen.jailLock++;
        assert(g.handle(p.id, { type: 'payJail' })); assert(g.handle(p.id, { type: 'useJailCard' }));
        const t0 = p.jailTurns, lock = p.jailLock;
        assert.strictEqual(g.handle(p.id, { type: 'roll' }), null);
        if (t0 + 1 < lock) assert(p.inJail && p.jailTurns === t0 + 1, 'tù Olympia phải ngồi đủ lượt');
        else assert(!p.inJail || p.jailLock === 0, 'đủ lượt thì ra tù');
        continue;
      }
      if (p.inJail && Math.random() < 0.3) g.handle(p.id, { type: p.jailCards.length ? 'useJailCard' : 'payJail' });
      if (Math.random() < 0.05) tryBorrow(g, p, 1 + rnd(Math.max(1, g.maxBorrow(p))));
      if (p.loan && Math.random() < 0.2) g.handle(p.id, { type: 'repay', amount: Math.min(p.loan, Math.max(1, p.money)) });
      for (const i of Object.keys(g.props)) if (Math.random() < 0.05) g.handle(p.id, { type: 'unmortgage', tile: i });
      if (p.heldCards.length && !p.inJail && p.money >= 0 && Math.random() < 0.3) {
        assert.strictEqual(g.handle(p.id, { type: 'cardOpen', i: rnd(p.heldCards.length) }), null);
        seen.opened++;
        continue; // làm theo thẻ xong vẫn được tung (vòng lặp sau)
      }
      assert.strictEqual(g.handle(p.id, { type: 'roll' }), null);
    } else if (ph === 'buy') {
      const t = g.B.T[g.turn.pending.tile];
      assert.strictEqual(p.money >= t.price && Math.random() < 0.6 ? g.handle(p.id, { type: 'buy', ...(Math.random() < 0.5 ? { level: Math.max(...g.toJSON().build.opts.filter(o => !o.why).map(o => o.lv)) } : {}) }) : g.handle(p.id, { type: 'skip' }), null);
    } else if (ph === 'buyout') {
      seen.buyout++;
      const owner = g.props[g.turn.pending.tile].owner;
      if (Math.random() < 0.5 && p.money >= g.buyoutPrice(g.turn.pending.tile)) {
        assert.strictEqual(g.handle(p.id, { type: 'buyout' }), null);
        assert.strictEqual(g.props[p.pos].owner, p.id, 'mua lại phải đổi chủ');
        assert.notStrictEqual(owner, p.id);
      } else assert.strictEqual(g.handle(p.id, { type: 'skip' }), null);
    } else if (ph === 'card') {
      seen.card++;
      if (p.heldCards.length >= 2) assert(g.handle(p.id, { type: 'cardKeep' }), 'giữ tối đa 2 thẻ');
      if (p.heldCards.length < 2 && Math.random() < 0.4) { assert.strictEqual(g.handle(p.id, { type: 'cardKeep' }), null); seen.kept++; }
      else assert.strictEqual(g.handle(p.id, { type: 'cardDraw' }), null);
    } else if (ph === 'blackout') {
      const l = g.toJSON().pickTiles; assert(l.length);
      if (Math.random() < 0.9) { assert.strictEqual(g.handle(p.id, { type: 'blackout', tile: pick(l) }), null); seen.blackout = (seen.blackout || 0) + 1; } else g.handle(p.id, { type: 'skip' });
    } else if (ph === 'goBonus') {
      const o = g.toJSON().pickTiles.length ? pick(['roll', 'build', 'skip']) : 'roll'; seen.goBonus = (seen.goBonus || 0) + 1;
      assert.strictEqual(g.handle(p.id, o === 'skip' ? { type: 'skip' } : { type: 'goBonus', opt: o }), null);
    } else if (ph === 'corner') {
      seen.corner++;
      const opts = ['wheel', 'xidach', 'pot', 'quiz', 'skip'];
      const o = pick(opts);
      if (o === 'skip') assert.strictEqual(g.handle(p.id, { type: 'skip' }), null);
      else {
        const ok = o === 'pot' ? g.pot > 0 : true;
        const pot0 = g.pot, m0 = p.money;
        const r = g.handle(p.id, { type: 'corner', opt: o, pack: pick([40, 60, 80]) });
        if (ok) assert.strictEqual(r, null); else { assert(r); assert.strictEqual(g.handle(p.id, { type: 'skip' }), null); }
        if (ok && o === 'pot') { seen.pot++; const r = g.potRoll; assert(r.pct >= 5 && r.pct <= 30); assert.strictEqual(p.money, m0 + r.amount); assert.strictEqual(g.pot, pot0 - r.amount); }
      }
    } else if (ph === 'quiz') {
      // Olympia / nâng tầng: trả lời ngẫu nhiên hoặc để hết giờ; kiểm tra thưởng/phạt
      seen.quiz++;
      const z = g.quiz, P = PACKS[z.pack], m0 = p.money, step0 = z.step;
      const h0 = z.mode === 'build' ? g.props[z.tile].houses : 0;
      assert(z && z.player === p.id && z.cur.a.length === 4, 'quiz state');
      clock = Math.max(clock, z.deadline - P.seconds * 1000);
      const right = Math.random() < 0.6;
      if (Math.random() < 0.15) { clock = z.deadline; assert(g.tick()); }
      else assert.strictEqual(g.handle(p.id, { type: 'quizAnswer', choice: right ? z.cur.correct : (z.cur.correct + 1) % 4 }), null);
      if (!g.quiz && z.mode === 'build') {
        seen.buildQuiz++;
        if (z.last.ok) { seen.buildQuizOk++; assert.strictEqual(g.props[z.tile].houses, z.level, 'đúng thì nâng tầng'); }
        else {
          assert.strictEqual(g.props[z.tile].houses, h0); assert.strictEqual(p.money, m0, 'sai không mất tiền');
          assert(g.handle(p.id, { type: 'buildTo', tile: z.tile, level: z.level }), 'sai thì lượt này không thử lại');
        }
      } else if (!g.quiz) {
        const ok = z.last.ok, k = z.step;
        if (k === 0) { seen.quizJail++; assert(p.inJail && p.jailLock === P.jail, 'sai câu 1 phải vào tù N lượt'); assert.strictEqual(p.money, m0 - P.fine); }
        else if (k < 3) { seen.quizWin++; assert.strictEqual(p.money, m0 + P.pay[k], 'thưởng Olympia'); }
        else {
          seen.quizChamp++;
          // quán quân nhận mốc cao nhất + tiền mừng của từng người
          assert(p.money >= m0 + P.pay[3], 'thưởng quán quân');
        }
        assert(k === 3 ? ok : !ok);
      } else assert.strictEqual(g.quiz.step, step0 + 1);
    } else if (ph === 'wheel') {
      seen.wheel++;
      if (Math.random() < 0.5) assert.strictEqual(g.handle(p.id, { type: 'wheelStop' }), null);
      else { clock += 5100; assert(g.tick()); }
      if (!g.winner) assert.notStrictEqual(g.wheel.result, null, 'wheel ' + JSON.stringify({w: g.winner, ph: g.turn.phase}));
    } else if (ph === 'freeBuild') {
      seen.freeBuild++;
      const ok = g.freeBuildTiles(p);
      if (ok.length && Math.random() < 0.8) { const i = pick(ok); const h = g.props[i].houses; assert.strictEqual(g.handle(p.id, { type: 'freeBuild', tile: i }), null); assert.strictEqual(g.props[i].houses, h + 1); }
      else assert.strictEqual(g.handle(p.id, { type: 'skip' }), null);
    } else if (ph === 'xidach') {
      const z = g.xd, sum = () => g.players.reduce((t, o) => t + o.money, 0) + g.pot + (g.xd && g.xd.stage === 'play' && g.xd.mode === 'solo' ? g.xd.pot : 0);
      if (!z || z.stage === 'done') {
        seen.xidach++;
        const amt = 50 + 10 * rnd(46);
        if (amt <= p.money) assert.strictEqual(g.handle(p.id, { type: 'xdBet', amount: amt }), null);
        else { assert(g.handle(p.id, { type: 'xdBet', amount: amt })); assert.strictEqual(g.handle(p.id, { type: 'skip' }), null); }
      } else if (z.stage === 'invite') {
        const id = z.invited.find(i => z.answers[i] == null);
        if (Math.random() < 0.15) { clock += 10001; assert(g.tick()); }
        else {
          const yes = Math.random() < 0.6;
          if (yes && g.player(id).money < z.bet) { assert(g.handle(id, { type: 'xdJoin', yes })); assert.strictEqual(g.handle(id, { type: 'xdJoin', yes: false }), null); }
          else assert.strictEqual(g.handle(id, { type: 'xdJoin', yes }), null);
        }
        if (g.xd.stage !== 'invite' && g.xd.mode === 'solo') seen.xdSolo++;
      } else {
        const h = z.hands.find(x => !x.done), o = g.player(h.id), s0 = sum(), solo = z.mode === 'solo', pts = g.xdView(h.id).hands.find(x => x.id === h.id).hand.pts;
        if (Math.random() < 0.15) { clock = Math.max(clock, h.deadline) + 1; assert(g.tick()); }
        else if (pts < 16 || (pts < 18 && Math.random() < 0.5)) assert.strictEqual(g.handle(o.id, { type: 'xdHit' }), null);
        else assert.strictEqual(g.handle(o.id, { type: 'xdStand' }), null);
        if (solo) assert.strictEqual(sum(), s0, 'solo không sinh/mất tiền');
        assert(z.hands.every(x => x.cards.length <= 5));
      }
    } else if (ph === 'travel') {
      seen.travel++;
      assert(g.handle(p.id, { type: 'travel', tile: g.turn.pending.tile }), 'không bay tới chính ô đang đứng');
      { let t; do t = rnd(g.B.size); while (t === g.turn.pending.tile); assert.strictEqual(g.handle(p.id, { type: 'travel', tile: t }), null); }
    } else if (ph === 'done') {
      if (g.turn.buildTile != null && Math.random() < 0.6) {
        const i = g.turn.buildTile;
        const h0 = g.props[i].houses;
        const lim = g.buildLimit(i);
        assert(lim === h0 + 1 || (lim === 2 && h0 === 0), 'giới hạn cấp xây sai');
        if (lim < g.tileMax(i)) assert(g.handle(p.id, { type: 'buildTo', tile: i, level: lim + 1 }), 'không được vượt giới hạn');
        const lv = h0 + 1 + rnd(lim - h0);
        if (!g.handle(p.id, { type: 'buildTo', tile: i, level: lv })) {
          if (g.B.T[i].type === 'property' && lv > HOTEL) { assert(g.quiz && g.quiz.mode === 'build' && g.turn.phase === 'quiz', 'nâng tầng phải hỏi'); continue; }
          assert.strictEqual(g.props[i].houses, lv);
        }
      }
      assert.strictEqual(g.handle(p.id, { type: 'endTurn' }), null);
      totalTurns++;
    }
    if (g.event) seen.event++;

    // Bất biến
    for (const [deck, list] of [['chance', CHANCE], ['chest', CHEST]]) {
      const n = g.decks[deck].length + g.players.reduce((a, pl) => a + pl.heldCards.filter(h => h.deck === deck).length + pl.jailCards.filter(d => d === deck).length, 0);
      assert.strictEqual(n, list.filter(c => g.settings.attackCards || !c.attack).length, 'mất hoặc thừa thẻ ' + deck);
    }
    if (g.settings.houseLimit) { const st = g.stockLeft(); assert(st.houses >= 0 && st.hotels >= 0, 'kho nhà âm'); seen.stockOut = (seen.stockOut || 0) + (st.houses === 0 ? 1 : 0); }
    for (const pl of g.players) assert(pl.heldCards.length <= 2 && pl.heldCards.every(h => h.turnsLeft >= 0), 'thẻ để dành sai');
    for (const pl of g.players) {
      assert(pl.pos >= 0 && pl.pos < g.B.size, 'vị trí sai');
      if (pl.pos >= 40) assert(pl.route && g.B.ring.tiles[pl.route.k] === pl.pos && pl.route.n >= 1 && pl.route.n <= 20, 'ở vòng trong phải có route');
      if (pl.route) { if (pl.route.k >= 0) seen.road = (seen.road || 0) + 1; }
      assert(pl.loan >= 0 && Number.isFinite(pl.money));
      assert.strictEqual(pl.loan, pl.bankLoans.reduce((x, l) => x + l.amount, 0), 'tổng nợ ngân hàng khớp các khoản');
      if (pl.bankrupt) {
        assert(Object.values(g.props).every(s => s.owner !== pl.id), 'người phá sản vẫn còn đất');
        assert.strictEqual(pl.loan, 0);
      }
    }
    for (const [i, s] of Object.entries(g.props)) {
      const ty = g.B.T[i].type;
      assert(s.houses >= 0 && s.houses <= (ty === 'airport' || ty === 'utility' ? 3 : g.round >= BOARD.TOWER_ROUND ? 9 : 5), 'cấp công trình sai');
      if (s.houses > 5) seen.tower = (seen.tower || 0) + 1;
      if (ty === 'airport' && s.houses) seen.bus = (seen.bus || 0) + 1;
      if (ty === 'utility' && s.houses) seen.util = (seen.util || 0) + 1;
    }
    for (const pl of g.players) for (const l of pl.bankLoans) if (l.pledge) {
      seen.pledge = (seen.pledge || 0) + 1;
      for (const i of l.pledge) if (g.props[i].owner === pl.id) {
        assert(g.handle(pl.id, { type: 'mortgage', tile: i }), 'đất cầm cố không được thế chấp');
        if (g.props[i].houses) assert(g.handle(pl.id, { type: 'sell', tile: i }), 'đất cầm cố không được hạ cấp');
      }
    }
    for (const c of g.credits) {
      assert(c.owed > 0, 'khoản nợ đã hết phải bị xoá');
      if (c.collector) assert(c.collector.roundsLeft >= 1 && c.collector.roundsLeft <= 5 && c.collector.per >= 1, 'người đòi nợ sai');
    }
    for (const pl of g.players) assert(pl.flat === 0 || (pl.flat === 1 && !pl.bankrupt), 'bẹp dí sai');
    if (!g.winner) assert.strictEqual(g.players[g.cur].flat, 0, 'người bị bẹp không được tới lượt');
    if (g.quake && g.quake.seq !== seen.lastQuake) { seen.lastQuake = g.quake.seq; seen.quake = (seen.quake || 0) + 1; }
    if (g.bigDie && g.bigDie.seq !== seen.lastBig) { seen.lastBig = g.bigDie.seq; seen.bigDie = (seen.bigDie || 0) + 1; }
    if (!g.winner) assert(!g.players[g.cur].bankrupt, 'lượt thuộc người phá sản');
    if (g.settings.limitRounds) assert(g.round <= g.settings.limitRounds || g.winner);
    JSON.stringify(g.toJSON());
  }
  if (!g.winner) g.endByWorth('Mô phỏng dừng');
  finished++;
  const key = g.winReason.replace(/\(.*\)/, '').replace(/cạnh \S+/, 'cạnh').trim();
  reasons[key] = (reasons[key] || 0) + 1;
}
console.log(`OK: ${GAMES} ván, trung bình ${(totalTurns / GAMES).toFixed(0)} lượt/ván`);
console.log('Lý do thắng:', reasons);
delete seen.lastQuake; delete seen.lastBig;
console.log('Số lần gặp:', seen);
