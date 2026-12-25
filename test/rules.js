'use strict';
// Kiểm tra từng luật với số liệu cụ thể
const assert = require('assert');
const { Game } = require('../game');

function setup(opts = {}) {
  let clock = 0;
  const g = new Game([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }],
    { clock: () => clock, events: false, ...opts });
  g.players.sort((x, y) => x.id.localeCompare(y.id)); g.cur = 0;   // thứ tự cố định A, B, C
  const [A, B, C] = g.players;
  return { g, A, B, C, tick: ms => { clock += ms; return g.tick(); } };
}

// 1. Ô góc 20: 4 trò (Vòng quay, Nổ hũ, Xì dách, Olympia); không còn mua gói Lễ hội
{ const { g, A } = setup();
  A.pos = 20; g.land(A, 5); g.afterAction();
  assert.strictEqual(g.turn.phase, 'corner');
  g.props[39].owner = A.id;
  assert(g.handle(A.id, { type: 'corner', opt: 'festival' }), 'đã bỏ Tổ chức Lễ hội');
  assert(g.handle(A.id, { type: 'corner', opt: 'pot' }), 'hũ trống thì không ôm được');
  assert(g.handle(A.id, { type: 'festival', tile: 39, mult: 2 }), 'không còn hành động mua gói Lễ hội');
  assert.strictEqual(g.toJSON().festival, undefined);
  console.log('✔ Ô góc: 4 trò, đã bỏ Tổ chức Lễ hội'); }

// 1b. Hũ chung, Xì dách, Vòng quay
{ const { g, A, B, C, tick: t1 } = setup();
  const { WHEEL } = require('../board');
  // tiền thuế/phạt vào hũ
  A.pos = 4; g.land(A, 4);
  assert.strictEqual(g.pot, 200, 'thuế vào hũ');
  g.turn = g.newTurn(); A.pos = 20; g.land(A, 5); g.afterAction();
  const m0 = A.money;
  assert.strictEqual(g.handle(A.id, { type: 'corner', opt: 'pot' }), null);
  { const r = g.potRoll; // nổ hũ: 2 xúc xắc × 2,5%, tối đa 30%
    assert.strictEqual(r.pct, (r.dice[0] + r.dice[1]) * 2.5); assert(r.pct >= 5 && r.pct <= 30);
    assert.strictEqual(r.amount, Math.round(200 * r.pct / 100));
    assert.strictEqual(A.money, m0 + r.amount); assert.strictEqual(g.pot, 200 - r.amount, 'phần còn lại giữ trong hũ'); }
  g.pot = 0;
  // Xì dách: tính điểm và so bài
  { const { xdHand: H, xdCompare: X } = require('../game');
    assert.deepStrictEqual(H(['A♠', 'A♥']), { pts: 21, kind: 'xiban' });   // 2 lá A: 11+10
    assert.deepStrictEqual(H(['A♠', 'K♥']), { pts: 21, kind: 'xidach' });
    assert.deepStrictEqual(H(['A♠', '7♥']), { pts: 18, kind: 'diem' });
    assert.deepStrictEqual(H(['A♠', '7♥', '5♦']), { pts: 13, kind: 'diem' }, 'từ 3 lá A chỉ 10/1');
    assert.deepStrictEqual(H(['A♠', '5♥', '6♦']), { pts: 21, kind: 'diem' });
    assert.deepStrictEqual(H(['K♠', '9♥', '5♦']), { pts: 24, kind: 'quac' });
    assert.deepStrictEqual(H(['2♠', '3♥', '4♦', '5♣', '6♠']), { pts: 20, kind: 'ngulinh' });
    assert.strictEqual(X(H(['A♠', 'A♥']), H(['A♣', 'Q♥'])), 3, 'Xì bàng ăn Xì dách ×3');
    assert.strictEqual(X(H(['9♠', '8♥']), H(['A♣', 'Q♥'])), -2, 'thua Xì dách nhà cái ×2');
    assert.strictEqual(X(H(['K♠', '9♥', '5♦']), H(['K♣', '9♦', '8♦'])), 0, 'cùng quắc hòa');
    assert.strictEqual(X(H(['K♠', '9♥', '5♦']), H(['K♣', '8♦'])), -1, 'quắc thua');
    assert.strictEqual(X(H(['K♠', '8♥']), H(['K♣', '7♦'])), 1);
    assert.strictEqual(X(H(['K♠', '8♥']), H(['9♣', '9♦'])), 0, 'bằng điểm hòa');
    assert.strictEqual(X(H(['2♠', '3♥', '4♦', '5♣', '6♠']), H(['K♣', 'Q♦'])), 2, 'Ngũ linh ×2');
    assert.strictEqual(X(H(['2♠', '3♥', '4♦', '5♣', '6♠']), H(['2♣', '2♦', '3♦', '4♣', 'K♠'])), 2, 'hai Ngũ linh: ít điểm hơn thắng (20 < 21)'); }
  // Xì dách: mời cả bàn, không ai vào → đánh với Nhà cái
  const m1 = A.money;
  const xdOpen = (amt = 100) => { g.xd = null; g.turn = g.newTurn(); g.turn.pending = { kind: 'xidach', tile: 20 }; g.afterAction(); return g.handle(A.id, { type: 'xdBet', amount: amt }); };
  g.turn = g.newTurn(); g.land(A, 5); g.afterAction();
  assert.strictEqual(g.handle(A.id, { type: 'corner', opt: 'xidach' }), null);
  assert.strictEqual(g.turn.phase, 'xidach');
  assert(g.handle(A.id, { type: 'xdBet', amount: 40 }), 'tối thiểu 50');
  assert(g.handle(A.id, { type: 'xdBet', amount: 600 }), 'tối đa 500');
  assert(g.handle(B.id, { type: 'xdBet', amount: 100 }), 'chỉ người ở ô được mở sới');
  assert.strictEqual(xdOpen(), null);
  assert.strictEqual(g.xd.stage, 'invite'); assert.deepStrictEqual(g.xd.invited, [B.id, C.id]);
  assert.strictEqual(g.toJSON().turnMsLeft, null, 'đồng hồ lượt dừng');
  assert(g.handle(A.id, { type: 'skip' }), 'đang mời không bỏ được');
  assert(g.handle(A.id, { type: 'xdJoin', yes: true }), 'chủ sới không tự trả lời');
  assert.strictEqual(g.handle(B.id, { type: 'xdJoin', yes: false }), null);
  assert(g.handle(B.id, { type: 'xdJoin', yes: true }), 'trả lời 1 lần');
  assert.strictEqual(g.xd.stage, 'invite');
  assert(t1(10001), 'hết 10 giây: người chưa trả lời tính là không chơi');
  assert.strictEqual(g.xd.mode, 'dealer');
  for (let k = 0; k < 50 && g.xd.stage === 'done'; k++) { A.money = m1; g.pot = 0; xdOpen(); g.handle(B.id, { type: 'xdJoin', yes: false }); g.handle(C.id, { type: 'xdJoin', yes: false }); }
  assert.strictEqual(g.xd.stage, 'play'); assert.strictEqual(g.xd.mode, 'dealer');
  assert.strictEqual(g.toJSON().xd.dealer[1], null, 'lá thứ 2 nhà cái úp');
  g.xd.hands[0].cards = ['K♠', '5♥']; g.xd.dealer = ['10♣', '6♦']; g.xd.deck = ['9♠', '2♣'];
  assert(g.handle(A.id, { type: 'xdStand' }), 'non 15 điểm không được dằn');
  assert(g.handle(B.id, { type: 'xdHit' }), 'người ngoài sới không rút được');
  assert.strictEqual(g.handle(A.id, { type: 'xdHit' }), null);   // rút 2 → 17
  assert.strictEqual(g.handle(A.id, { type: 'xdStand' }), null);   // nhà cái 16 rút 9 → quắc
  assert.strictEqual(g.xd.stage, 'done'); assert.strictEqual(g.xd.result.k, 1);
  assert.strictEqual(A.money, m1 + 100); assert.strictEqual(g.turn.phase, 'done');
  // Nhà cái: hết giờ tự rút khi non, Ngũ linh ×2
  for (let k = 0; k < 50; k++) { A.money = m1; g.pot = 0; xdOpen(200); g.handle(B.id, { type: 'xdJoin', yes: false }); g.handle(C.id, { type: 'xdJoin', yes: false }); if (g.xd.stage === 'play') break; }
  g.xd.hands[0].cards = ['2♠', '3♥']; g.xd.dealer = ['K♣', '9♦']; g.xd.deck = ['K♠', '3♣', '2♦', '4♦'];
  for (let k = 0; k < 3; k++) assert(t1(20001));
  assert.deepStrictEqual(g.xd.hands[0].cards, ['2♠', '3♥', '4♦', '2♦', '3♣'], 'hết giờ: dưới 16 tự rút');
  assert.strictEqual(g.xd.stage, 'done', 'đủ 5 lá tự dằn'); assert.strictEqual(g.xd.result.k, 2, 'Ngũ linh 14 điểm ×2');
  assert.strictEqual(A.money, m1 + 400);
  // Solo 3 người: bài úp, cao nhất ăn cả
  const solo = () => { for (let k = 0; k < 50; k++) { A.money = B.money = C.money = 1000; g.pot = 0; xdOpen(100); g.handle(B.id, { type: 'xdJoin', yes: true }); g.handle(C.id, { type: 'xdJoin', yes: true }); if (g.xd.hands.every(h => !h.done)) return; } assert.fail('không chia được bài thường'); };
  solo();
  assert.strictEqual(g.xd.mode, 'solo'); assert.strictEqual(g.xd.pot, 300);
  assert.deepStrictEqual([A.money, B.money, C.money], [900, 900, 900], 'cược trừ ngay khi vào sới');
  assert(g.xdHidden());
  { const vb = g.xdView(B.id); assert(vb.hands.find(h => h.id === B.id).cards.every(Boolean), 'thấy bài mình');
    assert(vb.hands.find(h => h.id === A.id).cards.every(c => c === null), 'bài người khác úp'); assert.strictEqual(vb.dealer, undefined); }
  g.xd.hands[0].cards = ['K♠', '7♥']; g.xd.hands[1].cards = ['9♠', '9♥']; g.xd.hands[2].cards = ['5♠', '6♥']; g.xd.deck = ['K♦', '7♣'];
  assert.strictEqual(g.handle(B.id, { type: 'xdStand' }), null, 'người được mời tự dằn dù không phải lượt mình');
  assert.strictEqual(g.handle(C.id, { type: 'xdHit' }), null);   // 11 + 7 = 18
  assert.strictEqual(g.handle(C.id, { type: 'xdHit' }), null);   // 18 + K → quắc
  assert.strictEqual(g.xd.stage, 'play', 'A chưa dằn');
  assert.strictEqual(g.handle(A.id, { type: 'xdStand' }), null);
  assert.strictEqual(g.xd.stage, 'done'); assert.deepStrictEqual(g.xd.result.winners, [B.id]);
  assert.deepStrictEqual([A.money, B.money, C.money], [900, 1200, 900], '18 điểm ăn cả 300tr');
  assert.strictEqual(g.turn.phase, 'done'); assert(!g.xdHidden());
  // Solo: bằng điểm chia đều, phần lẻ vào hũ
  solo(); g.xd.hands[0].cards = ['K♠', '9♥']; g.xd.hands[1].cards = ['9♠', 'J♥']; g.xd.hands[2].cards = ['8♠', '9♣'];
  ['xdStand'].forEach(t => [A, B, C].forEach(P => g.handle(P.id, { type: t })));
  assert.deepStrictEqual(g.xd.result, { winners: [A.id, B.id], share: 150 });
  assert.deepStrictEqual([A.money, B.money, C.money], [1050, 1050, 900]);
  // Solo: tất cả quắc → hoàn tiền
  solo(); g.xd.hands.forEach(h => { h.cards = ['K♠', '6♥']; }); g.xd.deck = ['9♦', '8♦', '7♦'];
  [A, B, C].forEach(P => g.handle(P.id, { type: 'xdHit' }));
  assert.deepStrictEqual(g.xd.result.winners, []); assert.deepStrictEqual([A.money, B.money, C.money], [1000, 1000, 1000]);
  // Solo: hết giờ thì tự chơi; chủ sới phá sản giữa chừng → hoàn tiền
  solo(); g.xd.hands.forEach(h => { h.cards = ['K♠', '7♥']; });
  assert(t1(20001)); g.tick(); g.tick(); assert.strictEqual(g.xd.stage, 'done', 'hết giờ: đủ 16 tự dằn');
  assert.deepStrictEqual(g.xd.result.winners.length, 3); assert.strictEqual(g.pot, 0);
  solo(); A.money = -10; assert.strictEqual(g.declareBankrupt(A), null);
  assert.strictEqual(g.xd, null); assert.deepStrictEqual([B.money, C.money], [1000, 1000], 'hoàn tiền khi sới bị hủy');
  // Người không đủ tiền không được mời
  { const t = setup(); t.B.money = 30; t.A.pos = 20; t.g.turn.pending = { kind: 'xidach', tile: 20 }; t.g.afterAction();
    assert.strictEqual(t.g.handle(t.A.id, { type: 'xdBet', amount: 100 }), null); assert.deepStrictEqual(t.g.xd.invited, [t.C.id]); }
  // Vòng quay: mọi ô đều chạy được, tự dừng sau 5 giây
  const seen = new Set();
  for (let k = 0; k < 400 && seen.size < WHEEL.length; k++) {
    const t = setup(); const P = t.A;
    t.g.props[39].owner = P.id; t.g.pot = 70;
    P.pos = 20; t.g.land(P, 5); t.g.afterAction();
    assert.strictEqual(t.g.handle(P.id, { type: 'corner', opt: 'wheel' }), null);
    assert(t.g.handle(P.id, { type: 'endTurn' }), 'đang quay phải bấm Dừng');
    if (k % 2) assert.strictEqual(t.g.handle(P.id, { type: 'wheelStop' }), null); else assert(t.tick(5100));
    const w = WHEEL[t.g.wheel.result]; seen.add(w.key);
    const pd = t.g.turn.pending;
    if (w.key === 'build') { assert.strictEqual(pd.kind, 'freeBuild'); assert.strictEqual(t.g.handle(P.id, { type: 'freeBuild', tile: 39 }), null); assert.strictEqual(t.g.props[39].houses, 1); }
    if (w.key === 'fly') assert.strictEqual(pd.kind, 'travel');
    if (w.key === 'jail') assert(P.inJail);
    if (w.key === 'jailCard') { assert.deepStrictEqual(P.jailCards, ['wheel']); P.inJail = true; t.g.turn = t.g.newTurn(); const n = t.g.decks.chance.length; assert.strictEqual(t.g.handle(P.id, { type: 'useJailCard' }), null); assert.strictEqual(t.g.decks.chance.length, n, 'thẻ từ vòng quay không vào chồng'); }
    if (w.key === 'pot') assert.strictEqual(P.money, 1500 + Math.round(70 * t.g.potRoll.pct / 100));
    if (w.key === 'cash') assert.strictEqual(P.money, 1800);
    if (w.key === 'loss') { assert.strictEqual(P.money, 1300); assert.strictEqual(t.g.pot, 270); }
    if (w.key === 'rob') assert.strictEqual(P.money, 1600);
  }
  assert.strictEqual(seen.size, WHEEL.length, 'quay đủ 8 ô');
  console.log('✔ Ô góc: Hũ chung, Xì dách, Vòng quay may mắn'); }

// 2. Du lịch: bay qua Bắt đầu nhận 200
{ const { g, A } = setup();
  A.pos = 38; g.turn.pending = { kind: 'travel', tile: 38 }; g.afterAction();   // ô Du lịch đã bỏ, còn bay từ Vòng quay
  assert.strictEqual(g.turn.phase, 'travel');
  const m = A.money;
  assert.strictEqual(g.handle(A.id, { type: 'travel', tile: 24 }), null);
  assert.strictEqual(A.pos, 24); assert.strictEqual(A.money, m + 200);
  assert.strictEqual(g.turn.phase, 'buy');
  console.log('✔ Du lịch bay tới ô bất kỳ, qua Bắt đầu nhận 200tr'); }

// 3. Mua lại đất giá x2, chủ đất nhận tiền, không áp dụng Khách sạn
{ const { g, A, B } = setup();
  g.props[24].owner = B.id; g.props[24].houses = 2;
  A.pos = 24; g.land(A, 5); g.afterAction();
  assert.strictEqual(g.turn.phase, 'buyout');
  assert.strictEqual(g.buyoutPrice(24), 2 * (240 + 150 * 2));
  const a0 = A.money, b0 = B.money;
  assert.strictEqual(g.handle(A.id, { type: 'buyout' }), null);
  assert.strictEqual(g.props[24].owner, A.id); assert.strictEqual(g.props[24].houses, 2);
  assert.strictEqual(A.money, a0 - 1080); assert.strictEqual(B.money, b0 + 1080);
  g.props[23].owner = B.id; g.props[23].houses = 5; g.turn = g.newTurn();
  A.pos = 23; A.money = 9999; g.land(A, 5);
  assert.strictEqual(g.turn.pending, null, 'Khách sạn không mua lại được');
  console.log('✔ Mua lại đất x2 (không áp dụng Khách sạn)'); }

// 4. Đấu giá: chủ đất đem đất ra đấu giá, tiền về chủ đất
{ const { g, A, B, C, tick } = setup();
  A.pos = 1; g.land(A, 5); g.afterAction();
  assert.strictEqual(g.handle(A.id, { type: 'skip' }), null);
  assert.strictEqual(g.auction, null, 'bỏ qua đất không còn đấu giá');
  assert.strictEqual(g.props[1].owner, null);
  g.props[3].owner = A.id; g.props[3].houses = 2;
  assert(g.handle(B.id, { type: 'auctionStart', tile: 3, floor: 50 }), 'chưa đến lượt B');
  assert(g.handle(A.id, { type: 'auctionStart', tile: 1, floor: 50 }), 'không phải đất của A');
  assert(g.handle(A.id, { type: 'auctionStart', tile: 3, floor: 5 }), 'giá sàn tối thiểu 10');
  assert.strictEqual(g.handle(A.id, { type: 'auctionStart', tile: 3, floor: 100 }), null);
  assert(g.handle(A.id, { type: 'bid', amount: 120 }), 'người bán không tự trả giá');
  assert(g.handle(B.id, { type: 'bid', amount: 90 }), 'dưới giá sàn');
  assert(g.handle(A.id, { type: 'endTurn' }), 'không làm việc khác khi đang đấu giá');
  assert(g.handle(A.id, { type: 'mortgage', tile: 3 }), 'không thế chấp ô đang đấu giá');
  assert.strictEqual(g.handle(B.id, { type: 'bid', amount: 100 }), null);
  assert(g.handle(C.id, { type: 'bid', amount: 100 }), 'phải trả cao hơn');
  assert.strictEqual(g.handle(C.id, { type: 'bid', amount: 170 }), null);
  const a0 = A.money;
  assert(!tick(5000)); assert(g.auction);
  assert(tick(10000)); assert.strictEqual(g.auction, null);
  assert.strictEqual(g.props[3].owner, C.id); assert.strictEqual(g.props[3].houses, 2, 'bán kèm công trình');
  assert.strictEqual(C.money, 1500 - 170); assert.strictEqual(A.money, a0 + 170);
  assert.strictEqual(g.turn.phase, 'done', 'đấu giá xong quay lại bước cũ');
  // Không ai trả giá: đất vẫn của chủ
  g.props[5].owner = A.id;
  assert.strictEqual(g.handle(A.id, { type: 'auctionStart', tile: 5, floor: 500 }), null);
  tick(13000);
  assert.strictEqual(g.props[5].owner, A.id);
  // Đất thế chấp không đấu giá được
  g.props[5].mortgaged = true;
  assert(g.handle(A.id, { type: 'auctionStart', tile: 5, floor: 50 }), 'đất thế chấp');
  console.log('✔ Đấu giá: chủ đất tự đem ra, giá sàn, tiền về chủ đất'); }

// 4b. Từ vòng 40: bỏ qua đất trống thì ngân hàng đấu giá
{ const open = (round, tile, opts) => { const x = setup(opts); x.g.round = round; x.A.pos = tile; x.g.turn = x.g.newTurn(); x.g.land(x.A, 5); x.g.afterAction(); return x; };
  { const { g, A } = open(39, 1); g.handle(A.id, { type: 'skip' }); assert.strictEqual(g.auction, null, 'trước vòng 40 không đấu giá'); }
  { const { g, A } = open(40, 1, { bankAuction: false }); g.handle(A.id, { type: 'skip' }); assert.strictEqual(g.auction, null, 'tắt luật'); }
  { const { g, A } = open(40, 1); A.money = 5000; g.handle(A.id, { type: 'buy', level: 0 }); assert.strictEqual(g.auction, null, 'mua thì không đấu giá'); }
  const { g, A, B, C, tick } = open(40, 1, { auction: false });   // độc lập với luật tự đem đất đấu giá
  assert.strictEqual(g.handle(A.id, { type: 'skip' }), null);
  assert(g.auction.bank); assert.strictEqual(g.auction.floor, 60);
  assert(g.handle(B.id, { type: 'bid', amount: 59 }), 'dưới giá đất');
  assert.strictEqual(g.handle(A.id, { type: 'bid', amount: 60 }), null, 'người bỏ qua vẫn được trả giá');
  assert.strictEqual(g.handle(B.id, { type: 'bid', amount: 203 }), null);
  assert(g.handle(B.id, { type: 'bankBuild', level: 1 }), 'chưa trúng thì chưa xây');
  assert(tick(13000)); assert.strictEqual(g.auction.stage, 'build');
  assert.strictEqual(g.props[1].owner, B.id); assert.strictEqual(B.money, 1500 - 203); assert.strictEqual(A.money, 1500 + 41); assert.strictEqual(g.pot, 162, '20% + 80% = đủ giá trúng');
  assert.deepStrictEqual(g.toJSON().auction.opts.map(o => o.cost), [0, 50, 100, 150]);
  assert(g.handle(C.id, { type: 'bid', amount: 500 }), 'đã xong phiên'); assert(g.handle(A.id, { type: 'bankBuild', level: 1 }), 'không phải người trúng');
  for (const level of [4, -1, 1.5, '3', undefined, null]) assert(g.handle(B.id, { type: 'bankBuild', level }), 'cấp sai ' + level);
  assert(g.handle(A.id, { type: 'endTurn' }), 'chờ người trúng chọn xong');
  assert.strictEqual(g.handle(B.id, { type: 'bankBuild', level: 3 }), null);
  assert.strictEqual(g.props[1].houses, 3); assert.strictEqual(B.money, 1500 - 203 - 150); assert.strictEqual(g.auction, null); assert.strictEqual(g.turn.phase, 'done'); assert.strictEqual(g.current().id, A.id);
  // người bỏ qua tự trúng: không có 20%; hết giờ chọn thì chỉ lấy đất
  { const { g, A, tick } = open(41, 3); g.handle(A.id, { type: 'skip' }); g.handle(A.id, { type: 'bid', amount: 60 }); tick(13000);
    assert.strictEqual(A.money, 1440); assert.strictEqual(g.pot, 60); assert.strictEqual(g.auction.stage, 'build'); tick(16000);
    assert.strictEqual(g.auction, null); assert.strictEqual(g.props[3].houses, 0); assert.strictEqual(g.props[3].owner, A.id); }
  // không ai trả: ô vẫn trống. Bến xe: trúng thì không có phần xây
  { const { g, A, tick } = open(40, 1); g.handle(A.id, { type: 'skip' }); tick(13000); assert.strictEqual(g.auction, null); assert.strictEqual(g.props[1].owner, null); assert.strictEqual(g.pot, 0); }
  { const { g, A, B, tick } = open(40, 5); g.handle(A.id, { type: 'skip' }); g.handle(B.id, { type: 'bid', amount: 200 }); tick(13000); assert.strictEqual(g.auction, null); assert.strictEqual(g.props[5].owner, B.id); assert.strictEqual(A.money, 1540); }
  // không ai đủ tiền: không mở phiên. Hết giờ lượt hoặc mất kết nối cũng tính là không mua
  { const { g, A, B, C } = open(40, 39); A.money = B.money = C.money = 100; g.handle(A.id, { type: 'skip' }); assert.strictEqual(g.auction, null); }
  { const { g, tick } = open(40, 1); g.resetTimer(); tick(61000); assert(g.auction && g.auction.bank); }
  { const { g, A, tick } = open(40, 1); assert.strictEqual(g.forceSkip(), null); assert(g.auction.bank); tick(13000); assert.strictEqual(g.current().id, A.id); assert.strictEqual(g.forceSkip(), null); assert.notStrictEqual(g.current().id, A.id); }
  // người trúng phá sản lúc đang chọn cấp xây: ván đi tiếp
  { const { g, A, B, tick } = open(40, 1); g.handle(A.id, { type: 'skip' }); g.handle(B.id, { type: 'bid', amount: 100 }); tick(13000); B.money = -1; assert.strictEqual(g.handle(B.id, { type: 'bankrupt' }), null); assert.strictEqual(g.auction, null); assert.strictEqual(g.current().id, A.id); }
  // trúng ô cuối của nhóm thứ 3: thắng ngay
  { const { g, A, B, tick } = open(40, 1); for (const i of [3, 6, 8, 9, 11, 13, 14]) g.props[i].owner = B.id; g.handle(A.id, { type: 'skip' }); g.handle(B.id, { type: 'bid', amount: 100 }); tick(13000); assert.strictEqual(g.winner, B.id); assert.strictEqual(g.auction, null); }
  console.log('✔ Ngân hàng đấu giá từ vòng 40: 20% người bỏ qua, 80% vào hũ, xây tới Biệt thự'); }

// 5. Trao đổi
{ const { g, A, B } = setup();
  g.props[1].owner = A.id; g.props[3].owner = B.id;
  assert.strictEqual(g.handle(A.id, { type: 'tradePropose', to: B.id, giveMoney: 100, giveTiles: [1], getMoney: 0, getTiles: [3] }), null);
  assert(g.handle(A.id, { type: 'tradeAccept' }), 'người đề nghị không tự chấp nhận');
  assert.strictEqual(g.handle(B.id, { type: 'tradeAccept' }), null);
  assert.strictEqual(g.props[1].owner, B.id); assert.strictEqual(g.props[3].owner, A.id);
  assert.strictEqual(A.money, 1400); assert.strictEqual(B.money, 1600);
  assert(g.handle(B.id, { type: 'tradePropose', to: A.id, giveMoney: 10 }), 'chỉ người đến lượt được đề nghị');
  console.log('✔ Trao đổi đất + tiền'); }

// 6. Thắng nhanh: cả cạnh dưới; 3 nhóm màu
{ const { g, A } = setup();
  [1, 3, 6, 8, 9].forEach(i => { g.props[i].owner = A.id; });
  g.checkQuickWin(); assert.strictEqual(g.winner, A.id); assert(/cạnh dưới/.test(g.winReason));
  const s2 = setup(); [1, 3, 11, 13, 14, 37, 39].forEach(i => { s2.g.props[i].owner = s2.B.id; });
  s2.g.checkQuickWin(); assert.strictEqual(s2.g.winner, s2.B.id); assert(/3 nhóm màu/.test(s2.g.winReason));
  const s3 = setup({ quickWin: false }); [1, 3, 6, 8, 9].forEach(i => { s3.g.props[i].owner = s3.A.id; });
  s3.g.checkQuickWin(); assert.strictEqual(s3.g.winner, null);
  console.log('✔ Thắng nhanh (cạnh / 3 nhóm màu), tắt được'); }

// 7. Hết giờ lượt: tự tung, tự bỏ qua, tự kết thúc
{ const { g, A, tick } = setup({ turnSeconds: 30 });
  assert(!tick(29000)); assert(tick(2000));
  assert.strictEqual(g.seq, 1, 'tự tung xúc xắc');
  for (let k = 0; k < 20 && g.current() === A; k++) tick(31000);
  assert.notStrictEqual(g.current(), A, 'hết giờ phải chuyển lượt');
  console.log('✔ Hết giờ lượt tự động thực hiện'); }

// 8. Giới hạn vòng & thời gian
{ const { g, A, B, C } = setup({ limitRounds: 10 });
  for (let r = 0; r < 30 && !g.winner; r++) g.nextTurn();
  assert(g.winner); assert.strictEqual(g.round, 11);
  const t = setup({ limitMinutes: 30, turnSeconds: 0 }); assert(!t.tick(29 * 60000)); assert(t.tick(61000)); assert(t.g.winner);
  console.log('✔ Giới hạn vòng / phút'); }

// 9. Sự kiện
{ const { g, A, B } = setup({ events: true });
  g.props[19].owner = B.id;
  g.event = { key: 'storm' }; assert.strictEqual(g.rentFor(19, 7), 8);
  g.event = { key: 'boom', group: 'orange' }; assert.strictEqual(g.rentFor(19, 7), 24);
  g.props[5].owner = B.id; g.event = { key: 'tourism' }; assert.strictEqual(g.rentFor(5, 7), 50);
  g.props[3].owner = A.id; g.turn.buildTile = 3; g.event = { key: 'cheapBuild' };
  assert.strictEqual(g.buildCost(3, 2), 50);
  A.loan = 100; A.pos = 36; g.event = { key: 'tight' }; const m = A.money; g.moveBy(A, 4, 4);
  assert.strictEqual(A.money, m + 200 - 20);
  console.log('✔ Sự kiện: bão, sốt đất, mùa du lịch, vật liệu rẻ, thắt chặt tín dụng'); }

// 10. Thống kê
{ const { g, A, B } = setup();
  g.props[39].owner = B.id; A.pos = 39; g.land(A, 5);
  assert.strictEqual(A.stats.rentPaid, 50); assert.strictEqual(B.stats.rentGot, 50); assert.strictEqual(g.tileRent[39], 50);
  console.log('✔ Thống kê tiền thuê'); }
// 11. Tự kết thúc lượt sau 3 giây, "Chờ đã" để dừng, tắt được
{ const { g, A, B, tick } = setup();
  A.pos = 4; g.land(A, 5); g.afterAction();          // ô thuế: đi xong
  assert.strictEqual(g.turn.phase, 'done');
  assert(tick(400)); assert(g.autoEndAt, 'bắt đầu đếm');
  assert(!tick(2000)); assert.strictEqual(g.current().id, A.id);
  assert(tick(1100)); assert.strictEqual(g.current().id, B.id, 'hết 3 giây tự chuyển lượt');
  B.pos = 4; g.land(B, 5); g.afterAction(); tick(400);
  assert(g.handle(A.id, { type: 'holdTurn' }), 'không phải lượt A');
  assert.strictEqual(g.handle(B.id, { type: 'holdTurn' }), null);
  tick(5000); tick(5000);
  assert.strictEqual(g.current().id, B.id, 'Chờ đã thì không tự chuyển');
  assert.strictEqual(g.handle(B.id, { type: 'endTurn' }), null);
  // Đang nợ thì không tự chuyển
  const C = g.current(); C.pos = 4; g.land(C, 5); g.afterAction(); C.money = -10;
  tick(400); tick(4000); assert.strictEqual(g.current().id, C.id, 'đang nợ không tự chuyển');
  const off = setup({ autoEnd: false });
  off.A.pos = 4; off.g.land(off.A, 5); off.g.afterAction();
  off.tick(400); off.tick(4000); assert.strictEqual(off.g.current().id, off.A.id, 'tắt thì không tự chuyển');
  console.log('✔ Tự kết thúc lượt sau 3 giây, Chờ đã, đang nợ, tắt được'); }

// 12. Tặng tiền: lúc nào cũng được, không quá tiền mặt, giúp người nhận hết nợ
{ const { g, A, B, C } = setup();
  assert(!require('../board').EVENTS.some(e => e.key === 'charity'), 'bỏ sự kiện tặng tiền ngẫu nhiên');
  assert.strictEqual(g.handle(C.id, { type: 'donate', to: B.id, amount: 100 }), null, 'không cần tới lượt');
  assert.strictEqual(C.money, 1400); assert.strictEqual(B.money, 1600);
  assert(g.handle(C.id, { type: 'donate', to: B.id, amount: 1401 }), 'không quá tiền mặt');
  assert(g.handle(C.id, { type: 'donate', to: C.id, amount: 10 }), 'không tự tặng mình');
  assert(g.handle(C.id, { type: 'donate', to: B.id, amount: 0 }), 'số tiền phải dương');
  A.money = -50; A.debtTo = null; A.debtLast = 50;
  assert(g.handle(A.id, { type: 'donate', to: B.id, amount: 10 }), 'đang nợ không tặng được');
  assert.strictEqual(g.handle(B.id, { type: 'donate', to: A.id, amount: 80 }), null);
  assert.strictEqual(A.money, 30); assert.strictEqual(A.debtLast, 0, 'người nhận hết nợ');
  assert.strictEqual(B.stats.donated, 80); assert.strictEqual(A.stats.received, 80);
  console.log('✔ Tặng tiền tự nguyện'); }

// 13. Xúc xắc: bấm Tung thì quay, bấm Dừng hoặc hết 5 giây mới ra kết quả
{ const { g, A, B, tick } = setup();
  const seq = g.seq;
  assert(g.handle(B.id, { type: 'rollStart' }), 'chưa tới lượt B');
  assert.strictEqual(g.handle(A.id, { type: 'rollStart' }), null);
  assert.strictEqual(g.seq, seq, 'chưa có kết quả khi đang quay');
  assert(g.handle(A.id, { type: 'endTurn' }), 'đang quay không làm việc khác');
  assert(g.handle(A.id, { type: 'rollStart' }), 'không bấm Tung 2 lần');
  assert.strictEqual(g.handle(B.id, { type: 'donate', to: A.id, amount: 10 }), null, 'người khác vẫn tặng tiền được');
  assert.strictEqual(g.handle(A.id, { type: 'roll' }), null, 'bấm Dừng');
  assert.strictEqual(g.seq, seq + 1); assert.strictEqual(g.spinUntil, null);
  // hết 5 giây tự dừng
  g.turn = g.newTurn(); g.cur = 1; A.inJail = false; B.inJail = false;
  assert.strictEqual(g.handle(B.id, { type: 'rollStart' }), null);
  assert(!tick(4000)); assert.strictEqual(g.seq, seq + 1);
  assert(tick(1500)); assert.strictEqual(g.seq, seq + 2, 'tự dừng sau 5 giây');
  console.log('✔ Xúc xắc quay / Dừng / tự dừng sau 5 giây'); }

// 14. Vay tiền giữa người chơi
{ const { g, A, B, C, tick } = setup();
  assert(g.handle(A.id, { type: 'creditPropose', to: B.id, amount: 200, rate: 60, rounds: 2 }), 'lãi tối đa 50%');
  assert(g.handle(A.id, { type: 'creditPropose', to: B.id, amount: 200, rate: 10, rounds: 11 }), 'hạn tối đa 10 vòng');
  assert(g.handle(A.id, { type: 'creditPropose', to: B.id, amount: 5000, rate: 10, rounds: 2 }), 'B không đủ tiền');
  assert.strictEqual(g.handle(A.id, { type: 'creditPropose', to: B.id, amount: 200, rate: 10, rounds: 2 }), null);
  assert(g.handle(C.id, { type: 'creditPropose', to: B.id, amount: 50, rate: 0, rounds: 1 }), 'chỉ 1 đề nghị chờ cùng lúc');
  assert(g.handle(A.id, { type: 'creditAccept' }), 'người vay không tự đồng ý');
  assert.strictEqual(g.handle(B.id, { type: 'creditAccept' }), null);
  assert.strictEqual(A.money, 1700); assert.strictEqual(B.money, 1300);
  assert.strictEqual(g.credits[0].owed, 220); assert.strictEqual(g.credits[0].dueRound, 3);
  assert(g.handle(A.id, { type: 'creditPropose', to: B.id, amount: 50, rate: 0, rounds: 1 }), 'mỗi cặp 1 khoản');
  assert.strictEqual(g.netWorth(B) - g.netWorth(A), (1300 + 220) - (1700 - 220));
  // trả sớm một phần
  assert.strictEqual(g.handle(A.id, { type: 'creditRepay', id: g.credits[0].id, amount: 20 }), null);
  assert.strictEqual(g.credits[0].owed, 200); assert.strictEqual(B.money, 1320);
  // đến hạn, đủ tiền: tự trừ
  g.round = 3; g.collectDueCredits();
  assert.strictEqual(g.credits.length, 0); assert.strictEqual(B.money, 1520); assert.strictEqual(A.money, 1480);
  // đến hạn: chủ nợ chọn đòi tiền hay siết đất; siết theo giá trị, rẻ hơn nợ thì chọn tiếp
  assert.strictEqual(g.handle(C.id, { type: 'creditPropose', to: B.id, amount: 300, rate: 50, rounds: 1 }), null);
  assert.strictEqual(g.handle(B.id, { type: 'creditAccept' }), null);
  C.money = 100; g.props[1].owner = C.id; g.props[1].houses = 2; g.props[3].owner = C.id;
  g.round = 4; g.collectDueCredits();
  assert.strictEqual(C.money, 100, 'chưa tự trừ tiền'); assert.strictEqual(g.seizures[0].stage, 'choose'); assert.strictEqual(g.seizures[0].remaining, 450);
  const zid = g.seizures[0].id;
  assert(g.handle(B.id, { type: 'creditSeize', id: zid, tile: 1 }), 'phải chọn đòi hay siết trước');
  assert(g.handle(C.id, { type: 'creditDue', id: zid, how: 'seize' }), 'chỉ chủ nợ được chọn');
  assert.strictEqual(g.handle(B.id, { type: 'creditDue', id: zid, how: 'seize' }), null);
  assert(g.handle(B.id, { type: 'creditSeize', id: zid, tile: 5 }), 'phải chọn đất của con nợ');
  assert.strictEqual(g.handle(B.id, { type: 'creditSeize', id: zid, tile: 1 }), null);
  assert.strictEqual(g.props[1].owner, B.id); assert.strictEqual(g.props[1].houses, 2, 'lấy cả nhà');
  { const n = g.news.filter(x => x.kind === 'seize').pop();
    assert.deepStrictEqual([n.kind, n.player, n.owner, n.tile, n.value, n.debt, n.change, n.houses], ['seize', B.id, C.id, 1, 160, 450, 0, 2]); }
  assert.strictEqual(g.seizures[0].remaining, 450 - 160, 'Nguyễn Huệ + 2 nhà = 160tr');
  const b0 = B.money;
  assert.strictEqual(g.handle(B.id, { type: 'creditSeize', id: zid, tile: 3 }), null);
  assert.strictEqual(g.seizures.length, 0, 'hết đất thì đòi tiền phần còn lại');
  assert.strictEqual(C.money, 100 - 230); assert.strictEqual(C.debtTo, B.id); assert.strictEqual(B.money, b0 + 230);
  // ô đắt hơn nợ: chủ nợ phải thối lại, thiếu tiền thối thì không lấy được
  C.money = 0; C.debtTo = null; C.debtLast = 0; g.props[8].owner = C.id;
  assert.strictEqual(g.handle(C.id, { type: 'creditPropose', to: B.id, amount: 50, rate: 0, rounds: 1 }), null);
  assert.strictEqual(g.handle(B.id, { type: 'creditAccept' }), null);
  C.money = 0; g.round = 5; g.collectDueCredits();
  const z2 = g.seizures[0].id;
  assert.strictEqual(g.handle(B.id, { type: 'creditDue', id: z2, how: 'seize' }), null);
  const bm = B.money; B.money = 10;
  assert(g.handle(B.id, { type: 'creditSeize', id: z2, tile: 8 }), 'không đủ tiền thối 50tr');
  B.money = bm;
  assert.strictEqual(g.handle(B.id, { type: 'creditSeize', id: z2, tile: 8 }), null);
  assert.strictEqual(C.money, 50); assert.strictEqual(B.money, bm - 50); assert.strictEqual(g.seizures.length, 0);
  // đòi tiền: con nợ thiếu thì thành nợ phải xoay xở
  assert.strictEqual(g.handle(C.id, { type: 'creditPropose', to: A.id, amount: 100, rate: 0, rounds: 1 }), null);
  assert.strictEqual(g.handle(A.id, { type: 'creditAccept' }), null);
  C.money = 30; g.props[6].owner = C.id; g.round = 6; g.collectDueCredits();
  const a0 = A.money;
  assert.strictEqual(g.handle(A.id, { type: 'creditDue', id: g.seizures[0].id, how: 'demand' }), null);
  assert.strictEqual(C.money, -70); assert.strictEqual(C.debtTo, A.id); assert.strictEqual(A.money, a0 + 100);
  // chủ nợ không chọn kịp: con nợ thiếu tiền -> tự siết ô rẻ nhất đủ trừ nợ, thối lại phần dư
  C.money = 0; C.debtTo = null; g.props[1].owner = C.id; g.props[1].houses = 0;   // C có Nguyễn Huệ 60tr, Lương Định Của 100tr
  assert.strictEqual(g.handle(C.id, { type: 'creditPropose', to: A.id, amount: 80, rate: 0, rounds: 1 }), null);
  assert.strictEqual(g.handle(A.id, { type: 'creditAccept' }), null);
  C.money = 0; g.round = 7; g.collectDueCredits();
  assert(tick(31000)); for (let k = 0; k < 5 && g.seizures.length; k++) tick(0); assert.strictEqual(g.props[6].owner, A.id, 'ô 100tr đủ trừ nợ 80tr'); assert.strictEqual(g.props[1].owner, C.id);
  assert.strictEqual(C.money, 20, 'thối lại 20tr');
  console.log('✔ Vay tiền giữa người chơi: đề nghị, đồng ý, trả sớm, đến hạn, lấy đất'); }

// 15. Đang chờ mua lại một ô mà nhận được ô đó qua trao đổi: bỏ lời mời mua lại, không bị kẹt
{ const { g, A, B } = setup();
  g.props[24].owner = B.id;
  // A gửi đề nghị trước khi tung, rồi rơi vào đúng ô đó; B đồng ý sau
  assert.strictEqual(g.handle(A.id, { type: 'tradePropose', to: B.id, giveMoney: 100, giveTiles: [], getMoney: 0, getTiles: [24] }), null);
  A.pos = 24; g.land(A, 5); g.afterAction();
  assert.strictEqual(g.turn.phase, 'buyout');
  assert.strictEqual(g.handle(B.id, { type: 'tradeAccept' }), null);
  assert.strictEqual(g.props[24].owner, A.id);
  assert.strictEqual(g.turn.pending, null); assert.strictEqual(g.turn.phase, 'done');
  assert.strictEqual(g.handle(A.id, { type: 'endTurn' }), null);
  console.log('✔ Trao đổi đúng ô đang chờ mua lại'); }

// 16. Ô Cơ hội/Khí vận: bốc ngay hoặc để dành (úp), tối đa 2, mở trước khi tung, quá 5 lượt tự mở
{ const { g, A, B, C } = setup();
  const { CHANCE } = require('../board');
  A.pos = 7; g.land(A, 7); g.afterAction();
  assert.strictEqual(g.turn.phase, 'card');
  assert(g.handle(A.id, { type: 'endTurn' }), 'phải chọn bốc hay để dành');
  const top = g.decks.chance[0];
  assert.strictEqual(g.handle(A.id, { type: 'cardKeep' }), null);
  assert.strictEqual(A.heldCards.length, 1); assert.strictEqual(A.heldCards[0].idx, top);
  assert.strictEqual(g.decks.chance.length, CHANCE.length - 1, 'thẻ để dành rời khỏi chồng');
  const pub = g.toJSON().players.find(x => x.id === A.id).heldCards;
  assert.deepStrictEqual(pub, [{ deck: 'chance', turnsLeft: 5 }], 'người khác không thấy nội dung thẻ');
  assert.strictEqual(g.turn.phase, 'done');
  // giữ tối đa 2
  A.heldCards.push({ deck: 'chest', idx: g.decks.chest.shift(), turnsLeft: 5 });
  g.turn = g.newTurn(); g.land(A, 7); g.afterAction();
  assert(g.handle(A.id, { type: 'cardKeep' }), 'tối đa 2 thẻ');
  assert.strictEqual(g.handle(A.id, { type: 'cardDraw' }), null);
  // mở thẻ: chỉ trước khi tung, mở xong vẫn tung được (thẻ vừa bốc có thể là "Vào tù": đặt lại)
  g.turn = g.newTurn(); g.cur = 0; A.inJail = false; A.jailTurns = 0; A.pos = 7; A.money = Math.max(A.money, 500);
  A.heldCards = [{ deck: 'chance', idx: CHANCE.findIndex(c => c.kind === 'money' && c.amount === 150), turnsLeft: 3 }];
  g.decks.chance = g.decks.chance.filter(i => i !== A.heldCards[0].idx);
  const m0 = A.money;
  assert.strictEqual(g.handle(A.id, { type: 'cardOpen', i: 0 }), null);
  assert.strictEqual(A.money, m0 + 150); assert.strictEqual(A.heldCards.length, 0);
  assert.strictEqual(g.turn.phase, 'roll', 'mở xong vẫn được tung');
  assert.strictEqual(g.handle(A.id, { type: 'roll' }), null);
  A.heldCards = [{ deck: 'chest', idx: g.decks.chest.shift(), turnsLeft: 1 }];
  assert(g.handle(A.id, { type: 'cardOpen', i: 0 }), 'tung rồi thì không mở được');
  assert(g.handle(B.id, { type: 'cardOpen', i: 0 }), 'không phải lượt');
  // hết hạn: đến lượt A thì tự mở
  g.turn.phase = 'done'; g.turn.pending = null; A.money = Math.max(A.money, 0);
  g.cur = 2; g.nextTurn();
  assert.strictEqual(g.current().id, A.id);
  assert.strictEqual(A.heldCards.length, 0, 'hết hạn tự mở');
  // phá sản: trả thẻ về chồng
  B.heldCards = [{ deck: 'chest', idx: g.decks.chest.shift(), turnsLeft: 4 }];
  const n = g.decks.chest.length; B.money = -1; g.declareBankrupt(B);
  assert.strictEqual(g.decks.chest.length, n + 1);
  console.log('✔ Thẻ Cơ hội/Khí vận: bốc ngay hoặc để dành'); }

// 17. Huy hiệu & tin nóng
{ const { g, A, B } = setup();
  A.pos = 1; g.land(A, 1); g.afterAction();
  assert.strictEqual(g.handle(A.id, { type: 'buy' }), null);
  assert.deepStrictEqual(A.badges, ['firstBuy']);
  assert.strictEqual(g.news.at(-1).kind, 'badge');
  g.handle(A.id, { type: 'buy' }); assert.strictEqual(A.badges.filter(b => b === 'firstBuy').length, 1, 'không nhận trùng');
  g.props[3].owner = A.id; A.money = 3200; g.checkBadges();
  assert(A.badges.includes('monopoly') && A.badges.includes('tycoon'));
  // vào tù có tin nóng kèm lý do
  g.turn = g.newTurn(); A.pos = 30; g.land(A, 5);
  const n = g.news.filter(x => x.kind === 'jail').at(-1);
  assert.strictEqual(n.player, A.id); assert(n.reason);
  // trả thuê lớn
  g.props[39].owner = B.id; g.props[39].houses = 5; g.turn = g.newTurn(); A.inJail = false; A.pos = 39; g.land(A, 5);
  assert(g.news.some(x => x.kind === 'rent' && x.amount >= 300));
  assert(B.badges.includes('bigRent') && A.badges.includes('ouch'));
  assert(g.news.length <= 16, 'chỉ giữ 16 tin gần nhất');
  console.log('✔ Huy hiệu và tin nóng'); }

// 19. Xây dần: vừa mua được xây tới Nhà phố, mỗi lần dừng sau nâng đúng 1 cấp
{ const { g, A } = setup();
  g.turn = g.newTurn(); A.pos = 1; g.land(A, 5); g.afterAction();
  assert.strictEqual(g.handle(A.id, { type: 'buy' }), null);
  assert.strictEqual(g.turn.buildTile, 1);
  assert(g.handle(A.id, { type: 'buildTo', tile: 1, level: 3 }), 'không được xây thẳng lên Biệt thự');
  assert.deepStrictEqual(g.toJSON().buildCosts.map(c => c != null), [true, true, false, false, false]);
  const m0 = A.money;
  assert.strictEqual(g.handle(A.id, { type: 'buildTo', tile: 1, level: 2 }), null);
  assert.strictEqual(g.props[1].houses, 2); assert.strictEqual(A.money, m0 - 100, 'trả 2 cấp');
  assert(g.handle(A.id, { type: 'buildTo', tile: 1, level: 3 }), 'cùng lượt không nâng tiếp');
  g.turn = g.newTurn(); A.pos = 1; g.land(A, 5);
  assert.deepStrictEqual(g.toJSON().buildCosts.map(c => c != null), [false, false, true, false, false]);
  assert(g.handle(A.id, { type: 'buildTo', tile: 1, level: 4 }), 'lần sau chỉ +1');
  assert.strictEqual(g.handle(A.id, { type: 'buildTo', tile: 1, level: 3 }), null);
  // mua xong chỉ xây cấp 4, lần dừng sau lên Nhà phố
  g.turn = g.newTurn(); A.pos = 3; g.land(A, 5); g.afterAction();
  assert.strictEqual(g.handle(A.id, { type: 'buy' }), null);
  assert.strictEqual(g.handle(A.id, { type: 'buildTo', tile: 3, level: 1 }), null);
  g.turn = g.newTurn(); A.pos = 3; g.land(A, 5);
  assert.strictEqual(g.handle(A.id, { type: 'buildTo', tile: 3, level: 2 }), null);
  // mua xong rồi lượt đôi dừng ở đất cũ: chỉ +1
  g.turn = g.newTurn(); A.pos = 6; g.land(A, 5); g.afterAction();
  assert.strictEqual(g.handle(A.id, { type: 'buy' }), null);
  A.pos = 1; g.land(A, 5);
  assert.strictEqual(g.buildLimit(1), 4);
  console.log('✔ Xây dần: mua tới Nhà phố, sau đó +1 cấp mỗi lần dừng'); }

// 20. Vay ngân hàng có hạn 5 vòng: đến hạn thu gốc, thiếu thì siết đất tương xứng, thừa thối lại
{ const { g, A } = setup();
  g.round = 1;
  assert.strictEqual(g.borrow(A, 300), null);
  assert.deepStrictEqual(A.bankLoans, [{ amount: 300, due: 6 }]);
  assert.strictEqual(g.repay(A, 100), null);
  assert.deepStrictEqual(A.bankLoans, [{ amount: 200, due: 6 }]);
  g.news = [];
  g.round = 5; g.collectBankLoans(); assert.strictEqual(A.loan, 200, 'chưa đến hạn');
  assert.deepStrictEqual(g.news.map(n => [n.kind, n.player, n.amount]), [['bankRemind', A.id, 200]], 'trước hạn 1 vòng: tới nhắc');
  g.news = [];
  A.money = 50; g.props[1].owner = A.id; g.props[1].houses = 1; g.props[9].owner = A.id;   // 110tr và 120tr
  g.round = 6; g.collectBankLoans();
  assert.strictEqual(A.loan, 0); assert.deepStrictEqual(A.bankLoans, []);
  assert.strictEqual(g.props[9].owner, null, 'thiếu 150tr: siết ô 120tr trước');
  assert.strictEqual(g.props[1].owner, null); assert.strictEqual(g.props[1].houses, 0);
  assert.strictEqual(A.money, 80, 'còn thiếu 30tr, ô 110tr thối lại 80tr');
  const nk = g.news.map(n => n.kind);
  assert.deepStrictEqual(nk, ['bankCollect', 'bankSeize', 'bankSeize']);
  assert.deepStrictEqual((({ cash, short, amount }) => ({ cash, short, amount }))(g.news[0]), { cash: 50, short: 150, amount: 200 });
  assert.deepStrictEqual((({ tile, value, debt, change }) => ({ tile, value, debt, change }))(g.news[1]), { tile: 9, value: 120, debt: 150, change: 0 });
  assert.deepStrictEqual((({ tile, value, debt, change, houses }) => ({ tile, value, debt, change, houses }))(g.news[2]), { tile: 1, value: 110, debt: 30, change: 80, houses: 1 });
  // không còn đất: thành nợ ngân hàng
  A.bankLoans = [{ amount: 200, due: 8 }]; A.loan = 200; A.money = 50; g.round = 8; g.collectBankLoans();
  assert.strictEqual(A.money, -150); assert.strictEqual(A.debtTo, null);
  console.log('✔ Vay ngân hàng có hạn, thu gốc, siết đất'); }


// 20. Thuê người đòi nợ: trả 20tr/vòng, cuối mỗi vòng thu 10% tổng nợ, thiếu thì âm tiền; ở tù không tính vòng
{ const { g, A, B, C } = setup();
  const { COLLECTORS } = require('../board');
  assert.strictEqual(COLLECTORS.length, 4);
  assert(COLLECTORS.every(w => w.lines.length && w.jail.length && w.whine.length));
  assert.strictEqual(g.handle(A.id, { type: 'creditPropose', to: B.id, amount: 300, rate: 10, rounds: 10 }), null);
  assert.strictEqual(g.handle(B.id, { type: 'creditAccept' }), null);
  const c = g.credits[0]; assert.strictEqual(c.owed, 330);
  assert(g.handle(A.id, { type: 'collectorHire', id: c.id, who: 3, rounds: 3 }), 'chỉ người cho vay được thuê');
  assert(g.handle(B.id, { type: 'collectorHire', id: c.id, who: 4, rounds: 3 }), 'chỉ có 4 nhân vật');
  assert(g.handle(B.id, { type: 'collectorHire', id: c.id, who: 3, rounds: 6 }), 'tối đa 5 vòng');
  const bm = B.money; B.money = 30;
  assert(g.handle(B.id, { type: 'collectorHire', id: c.id, who: 3, rounds: 2 }), 'không đủ 40tr');
  B.money = bm;
  assert.strictEqual(g.handle(B.id, { type: 'collectorHire', id: c.id, who: 3, rounds: 3 }), null, 'thuê được cả khi không phải lượt mình');
  assert.strictEqual(B.money, bm - 60, 'trả trọn gói 3 × 20tr');
  assert.deepStrictEqual(c.collector, { who: 3, roundsLeft: 3, rounds: 3, per: 33 });
  assert(g.handle(B.id, { type: 'collectorHire', id: c.id, who: 0, rounds: 1 }), 'đang có người đòi rồi');
  // con nợ mua đất / nhận tiền: hiện câu đòi nợ, không ảnh hưởng tiền
  A.pos = 1; g.turn = g.newTurn(); g.turn.pending = { kind: 'buy', tile: 1 }; g.turn.phase = 'buy';
  const n0 = g.newsSeq, am = A.money;
  assert.strictEqual(g.handle(A.id, { type: 'buy' }), null);
  assert.strictEqual(A.money, am - 60);
  const nag = g.news.filter(n => n.seq > n0 && n.kind === 'collector');
  assert.strictEqual(nag.length, 1); assert.strictEqual(nag[0].why, 'buy'); assert.strictEqual(nag[0].who, 3);
  const n1 = g.newsSeq;
  assert.strictEqual(g.handle(C.id, { type: 'donate', to: A.id, amount: 5 }), null);
  assert.strictEqual(g.news.filter(n => n.seq > n1 && n.kind === 'collector')[0].why, 'money');
  const n2 = g.newsSeq;
  assert.strictEqual(g.handle(A.id, { type: 'donate', to: C.id, amount: 5 }), null);
  assert(!g.news.some(n => n.seq > n2 && n.kind === 'collector'), 'tiền giảm thì không réo');
  // cuối vòng: thu 33tr
  let a0 = A.money, b0 = B.money;
  g.round++; g.startRound();
  assert.strictEqual(A.money, a0 - 33); assert.strictEqual(B.money, b0 + 33); assert.strictEqual(c.owed, 297); assert.strictEqual(c.collector.roundsLeft, 2);
  // ở tù: than vãn, không tính vòng, không thu tiền; lúc bị bắt thì chửi giọng Bắc
  const n3 = g.newsSeq;
  g.sendToJail(A, 'Thử');
  assert(g.news.some(n => n.seq > n3 && n.kind === 'collectorJail' && n.who === 3));
  a0 = A.money; g.round++; g.startRound();
  assert.strictEqual(A.money, a0); assert.strictEqual(c.collector.roundsLeft, 2);
  assert(g.news.some(n => n.kind === 'collectorWhine'));
  A.inJail = false;
  // thiếu tiền: bị âm, nợ chủ nợ, tự xoay xở hoặc phá sản
  A.money = 10; b0 = B.money;
  g.round++; g.startRound();
  assert.strictEqual(A.money, -23); assert.strictEqual(A.debtTo, B.id); assert.strictEqual(B.money, b0 + 33);
  assert.strictEqual(c.owed, 264); assert.strictEqual(c.collector.roundsLeft, 1);
  A.money = 500; A.debtTo = null; A.debtLast = 0;
  g.round++; g.startRound();
  assert.strictEqual(c.owed, 231); assert.strictEqual(c.collector, null, 'hết hạn thuê thì về');
  assert.strictEqual(g.handle(B.id, { type: 'collectorHire', id: c.id, who: 0, rounds: 1 }), null, 'thuê lại được');
  // khoản nợ nhỏ hơn 10%: thu vừa đủ rồi xoá khoản nợ
  c.owed = 5; g.round++; g.startRound();
  assert.strictEqual(g.credits.length, 0);
  // phá sản: xoá luôn người đòi nợ
  assert.strictEqual(g.handle(C.id, { type: 'creditPropose', to: B.id, amount: 100, rate: 0, rounds: 5 }), null);
  assert.strictEqual(g.handle(B.id, { type: 'creditAccept' }), null);
  assert.strictEqual(g.handle(B.id, { type: 'collectorHire', id: g.credits[0].id, who: 1, rounds: 1 }), null);
  C.money = -1; g.declareBankrupt(C);
  assert.strictEqual(g.credits.length, 0);
  JSON.stringify(g.toJSON());
  console.log('✔ Thuê người đòi nợ: 4 nhân vật, phí theo vòng, thu 10% cuối vòng, ở tù không tính'); }

// 21. Thẻ động đất: mọi người (trừ người ở tù) trượt 1–3 ô, ô mới không tính gì
{ const { CHANCE, CHEST } = require('../board');
  for (const list of [CHANCE, CHEST]) assert(list.some(c => c.kind === 'quake'), 'có thẻ động đất ở cả 2 bộ');
  for (let k = 0; k < 200; k++) {
    const { g, A, B, C } = setup();
    A.pos = 7; B.pos = 39; C.pos = 10; C.inJail = true;
    const money = g.players.map(p => p.money);
    g.applyCard(A, 'chance', CHANCE.findIndex(c => c.kind === 'quake'), 7);
    assert.strictEqual(C.pos, 10, 'người ở tù không trượt');
    for (const m of g.quake.moves) {
      const d = Math.abs(m.n); assert(d >= 1 && d <= 3);
      assert.strictEqual(g.player(m.id).pos, (m.from + m.n + 40) % 40);
    }
    assert.strictEqual(g.quake.moves.length, 2);
    assert.deepStrictEqual(g.players.map(p => p.money), money, 'không tính tiền, không nhận lương qua Bắt đầu');
    assert.strictEqual(g.turn.pending, null, 'ô mới tới không hỏi mua');
    assert(!B.inJail && !A.inJail);
  }
  console.log('✔ Thẻ động đất'); }

// 22. Xúc xắc khổng lồ: lăn qua cạnh có người, đè bẹp mất 1 lượt; tắt sự kiện thì không có
{ const { g, A, B, C } = setup();
  A.pos = 3; B.pos = 5; C.pos = 15;
  g.rollBigDie();
  const d = g.bigDie;
  assert([0, 1].includes(d.side), 'chọn cạnh có người');
  if (d.side === 0) { assert.deepStrictEqual(d.crushed.sort(), ['a', 'b']); assert.strictEqual(C.flat, 0); }
  else assert.deepStrictEqual(d.crushed, ['c']);
  // A bị bẹp: tới lượt A thì bỏ qua
  g.players.forEach(p => { p.flat = 0; }); A.flat = 1; g.cur = 2;
  g.turn.phase = 'done'; assert.strictEqual(g.handle(C.id, { type: 'endTurn' }), null);
  assert.strictEqual(g.current().id, B.id, 'A mất lượt'); assert.strictEqual(A.flat, 0);
  // bị bẹp hết: không kẹt
  g.players.forEach(p => { p.flat = 1; }); g.turn.phase = 'done';
  assert.strictEqual(g.handle(B.id, { type: 'endTurn' }), null);
  assert(g.players.every(p => p.flat === 0));
  // xác suất ~10% mỗi vòng, chỉ khi bật sự kiện
  const on = setup({ events: true }).g; let n = 0;
  for (let k = 0; k < 3000; k++) { const s = on.bigDieSeq; on.startRound(); if (on.bigDieSeq > s) n++; }
  assert(n > 200 && n < 400, 'khoảng 10%: ' + n);
  const off = setup().g; for (let k = 0; k < 500; k++) off.startRound(); assert.strictEqual(off.bigDie, null);
  console.log('✔ Xúc xắc khổng lồ'); }

// 23. Người đòi nợ diễn: 4 mức 10/20/50/80tr vào hũ, chỉ trong lượt mình, 1 lần mỗi lượt, không ảnh hưởng nợ
{ const { g, A, B, C } = setup();
  const { SHOW_LEVELS, COLLECTORS } = require('../board');
  assert.deepStrictEqual(SHOW_LEVELS.map(l => l.price), [10, 20, 50, 80]);
  assert(COLLECTORS.every(w => w.shows.length === 4));
  assert.strictEqual(g.handle(B.id, { type: 'creditPropose', to: A.id, amount: 200, rate: 0, rounds: 5 }), null);
  assert.strictEqual(g.handle(A.id, { type: 'creditAccept' }), null);
  const c = g.credits[0];
  assert(g.handle(A.id, { type: 'collectorShow', id: c.id, level: 0 }), 'chưa thuê thì chưa diễn được');
  assert.strictEqual(g.handle(A.id, { type: 'collectorHire', id: c.id, who: 1, rounds: 2 }), null);
  g.cur = 1;   // lượt của B
  assert(g.handle(A.id, { type: 'collectorShow', id: c.id, level: 0 }), 'chỉ trong lượt mình');
  g.cur = 0;
  assert(g.handle(A.id, { type: 'collectorShow', id: c.id, level: 4 }), 'chỉ có 4 mức');
  assert(g.handle(B.id, { type: 'collectorShow', id: c.id, level: 0 }), 'con nợ không bấm được');
  const m0 = A.money, pot0 = g.pot, owed = c.owed, bm = B.money;
  A.money = 40;
  assert(g.handle(A.id, { type: 'collectorShow', id: c.id, level: 3 }), 'không đủ 80tr');
  A.money = m0;
  assert.strictEqual(g.handle(A.id, { type: 'collectorShow', id: c.id, level: 2 }), null);
  assert.strictEqual(A.money, m0 - 50); assert.strictEqual(g.pot, pot0 + 50, 'tiền diễn vào hũ chung');
  assert.strictEqual(c.owed, owed); assert.strictEqual(B.money, bm, 'chỉ để vui, không đụng tới nợ');
  assert.deepStrictEqual(g.show, { seq: 1, debtor: B.id, lender: A.id, who: 1, level: 2 });
  assert(g.news.some(n => n.kind === 'collectorShow' && n.level === 2));
  assert(g.handle(A.id, { type: 'collectorShow', id: c.id, level: 0 }), 'mỗi lượt 1 lần');
  g.turn.phase = 'done'; assert.strictEqual(g.handle(A.id, { type: 'endTurn' }), null);
  g.cur = 0; g.turn = g.newTurn();
  assert.strictEqual(g.handle(A.id, { type: 'collectorShow', id: c.id, level: 0 }), null, 'lượt sau diễn tiếp được');
  assert.strictEqual(g.show.seq, 2);
  console.log('✔ Người đòi nợ diễn 4 mức, tiền vào hũ, 1 lần mỗi lượt'); }

// 24. Đường lên đỉnh Olympia ở ô Lễ hội: gói 40/60/80, sai câu 1 tù 2/3/4 lượt (không nộp tiền/thẻ/đôi), đúng 1-2 câu nhận mốc, đúng 3 câu nhận mốc cao nhất + thu mỗi người
{ const { QUIZ, PACKS } = require('../quiz');
  for (const k of ['toan', 'ly', 'hoa', 'van', 'su']) for (const pk of [40, 60, 80])
    assert(QUIZ[k].qs[pk].length >= 10 && QUIZ[k].qs[pk].every(q => q.length === 5 && new Set(q.slice(1)).size === 4), `đề ${k} ${pk}`);
  assert.deepStrictEqual([40, 60, 80].map(k => PACKS[k].pay[3]), [450, 650, 700]);
  assert.deepStrictEqual([40, 60, 80].map(k => PACKS[k].collect), [100, 200, 300]);
  assert.deepStrictEqual([40, 60, 80].map(k => PACKS[k].fine), [0, 0, 150]);
  assert.deepStrictEqual([40, 60, 80].map(k => PACKS[k].jail), [2, 3, 4]);
  const play = (pack, answers) => {
    const t = setup(), { g, A, B, C } = t;
    A.pos = 20; g.land(A, 5); g.afterAction();
    assert(g.handle(A.id, { type: 'corner', opt: 'quiz', pack: 50 }), 'chỉ có gói 40/60/80');
    assert.strictEqual(g.handle(A.id, { type: 'corner', opt: 'quiz', pack }), null);
    assert.strictEqual(g.turn.phase, 'quiz');
    assert.strictEqual(g.toJSON().quiz.correct, undefined, 'không lộ đáp án cho client');
    assert.strictEqual(g.toJSON().quiz.seconds, PACKS[pack].seconds);
    assert(g.handle(B.id, { type: 'quizAnswer', choice: 0 }), 'người khác không trả lời được');
    const m0 = A.money, mb = B.money, mc = C.money;
    for (const a of answers) {
      if (!g.quiz) break;
      if (g.quiz.step > 0) { assert.strictEqual(g.handle(A.id, { type: 'quizAnswer', choice: 0 }), 'Chờ câu hỏi tiếp theo'); t.tick(1800); }
      const c = g.quiz.cur.correct;
      if (a === 'time') t.tick(PACKS[pack].seconds * 1000 + 1);
      else assert.strictEqual(g.handle(A.id, { type: 'quizAnswer', choice: a ? c : (c + 1) % 4 }), null);
    }
    return { ...t, gain: A.money - m0, lostB: mb - B.money, lostC: mc - C.money };
  };
  let r = play(40, [false]); assert(r.A.inJail && r.A.jailLock === 2 && !r.g.quiz && r.gain === 0, 'sai câu 1 tù 2 lượt');
  // tù Olympia: không nộp tiền, không dùng thẻ, tung đôi không ra; đủ lượt thì ra miễn phí
  { const { g, A } = r; g.cur = 0; g.turn = g.newTurn(); A.jailCards.push('wheel');
    assert(g.handle(A.id, { type: 'payJail' })); assert(g.handle(A.id, { type: 'useJailCard' }));
    const orig = Math.random; Math.random = () => 0.01;                     // tung đôi 1-1
    assert.strictEqual(g.handle(A.id, { type: 'roll' }), null); assert(A.inJail && A.jailTurns === 1, 'đôi cũng không ra');
    g.cur = 0; g.turn = g.newTurn(); const m = A.money;
    assert.strictEqual(g.handle(A.id, { type: 'roll' }), null); Math.random = orig;
    assert(!A.inJail && A.jailLock === 0 && A.money >= m, 'ngồi đủ 2 lượt thì ra, không mất tiền'); }
  r = play(80, ['time']); assert(r.A.inJail && r.A.jailLock === 4, 'hết giờ câu 1 gói 80: tù 4 lượt');
  assert.strictEqual(r.gain, -150, 'gói 80 sai câu 1 mất thêm 150tr'); assert.strictEqual(r.g.pot, 150, 'tiền phạt vào hũ');
  r = play(40, [true, false]); assert(!r.A.inJail); assert.strictEqual(r.gain, 100);
  r = play(60, [true, true, 'time']); assert.strictEqual(r.gain, 300, 'đúng 2 câu gói 60: 300tr'); assert(!r.A.inJail);
  r = play(80, [true, true, true]); assert.strictEqual(r.gain, 700 + 2 * 300); assert.strictEqual(r.lostB, 300); assert.strictEqual(r.lostC, 300);
  assert(!r.g.quiz && r.g.turn.phase !== 'quiz');
  assert(r.g.news.some(n => n.kind === 'quiz' && n.right === 3 && n.amount === 700 && n.collect === 300));
  console.log('✔ Đường lên đỉnh Olympia: gói 40/60/80, tù N lượt, mốc tiền, thu tiền quán quân'); }

// 25. Nâng tầng khách sạn (từ vòng 100) phải trả lời đúng 1 câu; sai thì không xây, không mất tiền, lượt này không thử lại
{ const { HOTEL } = require('../board');
  const t = setup(), { g, A } = t;
  g.round = 100;
  const tile = 1; g.props[tile].owner = A.id; g.props[tile].houses = HOTEL;
  g.props[3].owner = A.id; g.props[3].houses = HOTEL;
  g.turn.phase = 'done'; g.turn.buildTile = tile; A.money = 5000;
  const m0 = A.money;
  assert.strictEqual(g.handle(A.id, { type: 'buildTo', tile, level: HOTEL + 1 }), null);
  assert(g.quiz && g.quiz.mode === 'build' && g.turn.phase === 'quiz' && g.quiz.total === 1, 'phải hỏi');
  assert.strictEqual(g.props[tile].houses, HOTEL, 'chưa xây khi chưa trả lời');
  let c = g.quiz.cur.correct;
  assert.strictEqual(g.handle(A.id, { type: 'quizAnswer', choice: (c + 1) % 4 }), null);
  assert.strictEqual(g.props[tile].houses, HOTEL); assert.strictEqual(A.money, m0, 'sai không mất tiền');
  assert(g.handle(A.id, { type: 'buildTo', tile, level: HOTEL + 1 }), 'sai thì lượt này không thử lại');
  g.turn = g.newTurn(); g.turn.phase = 'done'; g.turn.buildTile = tile;
  assert.strictEqual(g.handle(A.id, { type: 'buildTo', tile, level: HOTEL + 1 }), null);
  c = g.quiz.cur.correct;
  assert.strictEqual(g.handle(A.id, { type: 'quizAnswer', choice: c }), null);
  assert.strictEqual(g.props[tile].houses, HOTEL + 1, 'đúng thì lên tầng'); assert(A.money < m0, 'trả tiền xây');
  assert(g.turn.phase !== 'quiz');
  console.log('✔ Nâng tầng khách sạn phải trả lời đúng 1 câu'); }

// 26. Thẻ Cơ hội mới: đi tới ô Lễ hội, đi ngang Bắt đầu nhận 200tr
{ const t = setup(), { g, A } = t;
  const { CHANCE } = require('../board');
  const i = CHANCE.findIndex(c => c.kind === 'moveTo' && c.pos === 20);
  assert(i >= 0, 'có thẻ đi Lễ hội');
  A.pos = 36; const m0 = A.money;
  g.applyCard(A, 'chance', i, 7); g.afterAction();
  assert.strictEqual(A.pos, 20); assert.strictEqual(A.money, m0 + 200, 'đi ngang Bắt đầu');
  assert.strictEqual(g.turn.phase, 'corner', 'tới ô Lễ hội thì được chọn trò');
  console.log('✔ Thẻ Cơ hội: đi tới ô Lễ hội'); }

// Thẻ sửa chữa: mất tiền thì nhà được tân trang (tối đa bậc 3), hết nhà thì mất
{ const { g, A, B } = setup(), { CHEST } = require('../board'), k = CHEST.findIndex(c => c.kind === 'repairs');
  Object.assign(g.props[1], { owner: A.id, houses: 2 }); Object.assign(g.props[3], { owner: A.id, houses: 0 }); Object.assign(g.props[6], { owner: B.id, houses: 1 });
  const m = A.money; g.applyCard(A, 'chest', k, 5);
  assert.strictEqual(A.money, m - 2 * CHEST[k].house); assert.strictEqual(g.props[1].reno, 1); assert(!g.props[3].reno && !g.props[6].reno, 'đất trống và nhà người khác không đổi');
  for (let j = 0; j < 4; j++) g.applyCard(A, 'chest', k, 5);
  assert.strictEqual(g.props[1].reno, 3);
  g.props[1].houses = 0; g.checkBadges(); assert(!('reno' in g.props[1]));
  const n = g.news.length; g.applyCard(A, 'chest', k, 5); assert(!g.news.slice(n).some(x => x.kind === 'reno'), 'không có nhà thì không mất tiền, không tân trang');
  console.log('✔ Thẻ sửa chữa tân trang nhà'); }

// Bàn 40/60: vòng ngoài luôn là bàn 40; 60 thêm vòng trong 20 ô: vào từ 4 bến xe, đổ đôi mới được ra, không thì đi đủ 1 vòng
{ const { BOARD_SIZES, CHANCE, CHEST, TILES } = require('../board');
  assert.deepStrictEqual(BOARD_SIZES, [40, 60]);
  for (const size of BOARD_SIZES) {
    const { g, A } = setup({ boardSize: size });
    const B = g.B;
    assert.strictEqual(B.T.length, size);
    B.T.slice(0, 40).forEach((t, i) => assert.strictEqual(t.name, TILES[i].name, 'vòng ngoài giữ nguyên bàn 40'));
    assert(g.players.every(p => p.money === B.startMoney));
    assert.strictEqual(B.roads.reduce((n, r) => n + r.tiles.length, 0), size - 40);
    for (const c of [...CHANCE, ...CHEST]) if (c.kind === 'moveTo') assert.strictEqual(B.posOf(c.pos), c.pos);
    if (size === 40) { assert.deepStrictEqual(B.roads, []); A.pos = 3; g.moveBy(A, 2, 2); assert.strictEqual(A.route, null); continue; }
    const R = B.ring.tiles, at = (g, k, n, out = false) => ({ g, k, n, out });
    assert.strictEqual(R.length, 20); assert.deepStrictEqual(B.ring.gates, [5, 15, 25, 35]);
    for (const k of ['purple', 'teal', 'maroon', 'indigo']) assert.strictEqual(B.groupTiles[k].length, 3);
    // dừng đúng bến 5 -> lượt sau tự vào; không đổ đôi thì đi đủ 20 ô mới ra lại bến 5
    A.pos = 2; g.moveBy(A, 3, 3); assert.strictEqual(A.pos, 5); assert.deepStrictEqual(A.route, at(0, -1, 0));
    g.moveBy(A, 2, 2); assert.strictEqual(A.pos, R[1]); assert.deepStrictEqual(A.route, at(0, 1, 2));
    g.moveBy(A, 11, 11); assert.strictEqual(A.pos, R[12], 'đi ngang 2 cửa mà không đôi: ở lại trong vòng');
    g.moveBy(A, 7, 7); assert.strictEqual(A.pos, R[19]); assert.deepStrictEqual(A.route, at(0, 19, 20));
    g.moveBy(A, 3, 3); assert.strictEqual(A.pos, 7, 'đủ 1 vòng: ra ở bến cũ rồi đi tiếp'); assert.strictEqual(A.route, null);
    assert.deepStrictEqual(A.trail.path, [5, 6, 7]);
    // đổ đôi trong vòng: ra ở cửa tới; chưa tới cửa thì giữ quyền ra cho lượt sau
    A.pos = R[3]; A.route = at(0, 3, 4); g.moveBy(A, 4, 4, true); assert.deepStrictEqual(A.trail.path, [R[4], 15, 16, 17]); assert.strictEqual(A.route, null);
    A.pos = R[1]; A.route = at(0, 1, 2); g.moveBy(A, 2, 2, true); assert.deepStrictEqual(A.route, at(0, 3, 4, true));
    g.moveBy(A, 3, 3); assert.strictEqual(A.pos, 16); assert.strictEqual(A.route, null);
    // vào ở bến 35 thì đi vòng qua điểm nối của vòng (ô 19 -> 0); ra đúng ô bến thì không vào lại
    A.pos = 33; g.moveBy(A, 2, 2); assert.deepStrictEqual(A.route, at(3, -1, 0));
    g.moveBy(A, 6, 6); assert.strictEqual(A.pos, R[0]); assert.deepStrictEqual(A.route, at(3, 0, 6));
    g.moveBy(A, 12, 12); g.moveBy(A, 3, 3); assert.strictEqual(A.pos, 35); assert.strictEqual(A.route, null);
    // vòng ngoài: đôi đi ngang cửa thì rẽ luôn (đôi đó chưa cho ra); không đôi đi thẳng; đôi dừng đúng cửa thì lượt sau vào
    A.pos = 3; g.moveBy(A, 4, 4, true); assert.deepStrictEqual(A.trail.path, [4, 5, R[0], R[1]]); assert.deepStrictEqual(A.route, at(0, 1, 2));
    A.pos = 4; A.route = null; g.moveBy(A, 12, 12, true); assert.strictEqual(A.pos, R[10]); assert.strictEqual(A.route.out, false);
    A.pos = 13; A.route = null; g.moveBy(A, 4, 4); assert.strictEqual(A.pos, 17); assert.strictEqual(A.route, null);
    A.pos = 3; g.moveBy(A, 2, 2, true); assert.deepStrictEqual(A.route, at(0, -1, 0));
    // lùi: về lại bến đã vào rồi lùi tiếp vòng ngoài
    A.pos = R[1]; A.route = at(0, 1, 2); g.moveBack(A, 4, 0); assert.strictEqual(A.pos, 3); assert.strictEqual(A.route, null);
    // bay thẳng vào vòng trong; vào tù hoặc thẻ đi tới ô vòng ngoài thì rời vòng trong
    g.moveTo(A, R[12], 0); assert.deepStrictEqual(A.route, at(2, 12, 3));
    const m0 = A.money; g.moveTo(A, 0, 0); assert.strictEqual(A.money, m0 + B.go); assert.strictEqual(A.route, null);
    // 4 góc vòng trong; ô Du lịch cho bay tới ô bất kỳ
    assert.deepStrictEqual([2, 7, 12, 17].map(k => B.T[R[k]].type), ['chance', 'chest', 'travel', 'tax']);
    g.cur = g.players.indexOf(A); g.turn = g.newTurn(); A.pos = R[10]; A.route = at(0, 10, 11); g.moveBy(A, 2, 2); g.afterAction();
    assert.strictEqual(g.turn.phase, 'travel'); assert.strictEqual(g.handle(A.id, { type: 'travel', tile: 39 }), null); assert.strictEqual(A.pos, 39); assert.strictEqual(A.route, null);
    A.pos = R[2]; A.route = at(0, 2, 3); g.sendToJail(A); assert.strictEqual(A.route, null); assert.strictEqual(A.pos, 10);
  }
  assert.strictEqual(setup({ boardSize: 100 }).g.B.size, 40, 'cỡ lạ thì về 40');
  assert.strictEqual(setup({ boardSize: 80 }).g.B.size, 40, 'bàn 80 đã bỏ: về 40');
  console.log('✔ Bàn 40/60 ô (vòng trong: đổ đôi mới ra, không thì đi đủ vòng)'); }

// Giới hạn số nhà (tuỳ chọn): kho chung cố định theo cỡ bàn, bàn 40: 32 nhà + 12 khách sạn, bàn 60: 48 + 18
{ assert.strictEqual(setup().g.stockLeft(), null, 'mặc định không giới hạn');
  assert.deepStrictEqual(setup({ houseLimit: true }).g.stockCap(), { houses: 32, hotels: 12 });
  assert.deepStrictEqual(setup({ houseLimit: true, boardSize: 60 }).g.stockCap(), { houses: 48, hotels: 18 });
  { const g6 = new Game([1, 2, 3, 4, 5, 6].map(k => ({ id: 'p' + k, name: 'P' + k })), { events: false, houseLimit: true });
    assert.deepStrictEqual(g6.stockCap(), { houses: 32, hotels: 12 }, 'không phụ thuộc số người'); }
  const { g, A, B } = setup({ houseLimit: true });
  for (const i of [6, 8, 9, 11, 13, 14, 16, 18]) { g.props[i].owner = B.id; g.props[i].houses = 4; }
  assert.strictEqual(g.stockLeft().houses, 0);
  g.turn = g.newTurn(); A.pos = 1; g.land(A, 5); g.afterAction();
  assert.strictEqual(g.handle(A.id, { type: 'buy' }), null);
  let j = g.toJSON();
  assert(j.buildCosts.every(c => c == null), 'kho hết nhà: không cấp nào xây được'); assert.strictEqual(j.buildStockErr, 'Kho ngân hàng đã hết nhà');
  assert.strictEqual(g.handle(A.id, { type: 'buildTo', tile: 1, level: 1 }), 'Kho ngân hàng đã hết nhà');
  g.props[6].houses = 5;   // lên khách sạn: trả 4 nhà về kho
  assert.deepStrictEqual([g.stockLeft().houses, g.stockLeft().hotels], [4, 11]);
  assert.strictEqual(g.handle(A.id, { type: 'buildTo', tile: 1, level: 2 }), null);
  assert.strictEqual(g.stockLeft().houses, 2);
  // bán khách sạn khi kho chỉ còn 2 nhà: hạ thẳng xuống Nhà phố, nhận tiền 3 cấp
  const m0 = B.money, refund = [5, 4, 3].reduce((t, l) => t + g.lvCost(6, l) / 2, 0);
  assert.strictEqual(g.sellHouse(B, 6), null);
  assert.strictEqual(g.props[6].houses, 2); assert.strictEqual(B.money, m0 + refund); assert.strictEqual(g.stockLeft().houses, 0);
  // hết khách sạn
  const { g: g2 } = setup({ houseLimit: true });
  const props = Object.keys(g2.props).map(Number).filter(i => g2.B.T[i].type === 'property');
  props.slice(0, 12).forEach(i => { g2.props[i].houses = 5; });
  assert.strictEqual(g2.stockErr(props[12], 4, 5), 'Kho ngân hàng đã hết khách sạn');
  assert.strictEqual(g2.stockErr(props[12], 0, 1), null);
  console.log('✔ Giới hạn số nhà: kho chung, hết nhà/khách sạn, bán khách sạn khi kho thiếu'); }

// Mua đất kèm xây trong một lần, và bảng mua/nâng cấp (buildView)
{ const { g, A, B } = setup({ quickWin: false });
  A.pos = 1; g.turn = g.newTurn(); g.land(A, 5); g.afterAction();
  let v = g.toJSON().build;
  assert.strictEqual(v.kind, 'buy'); assert.strictEqual(v.tile, 1); assert.strictEqual(g.props[1].owner, null, 'tính thử không đổi chủ');
  assert.deepStrictEqual(v.opts.slice(0, 3).map(o => [o.lv, o.cost, o.why]), [[0, 60, null], [1, 110, null], [2, 160, null]]);
  assert.strictEqual(v.opts[3].why, 'Chưa mở'); assert.strictEqual(v.opts[1].rent, g.B.T[1].rent[1]);
  const m0 = A.money;
  assert(g.handle(A.id, { type: 'buy', level: 3 })); assert(g.handle(A.id, { type: 'buy', level: 1.5 })); assert(g.handle(A.id, { type: 'buy', level: '2' }));
  A.money = 150; assert.strictEqual(g.handle(A.id, { type: 'buy', level: 2 }), 'Không đủ tiền để mua và xây');
  assert.strictEqual(g.props[1].owner, null); assert.strictEqual(A.money, 150, 'lỗi thì không trừ tiền'); assert.strictEqual(g.toJSON().build.opts[2].why, 'Thiếu 10tr');
  A.money = m0; assert.strictEqual(g.handle(A.id, { type: 'buy', level: 2 }), null);
  assert.strictEqual(g.props[1].houses, 2); assert.strictEqual(A.money, m0 - 160); assert.strictEqual(g.turn.buildTile, null); assert.strictEqual(g.toJSON().build, null);
  // chỉ mua đất: không hỏi xây nữa; đủ nhóm màu thì tiền thuê đất trống hiện gấp đôi
  A.pos = 3; g.turn = g.newTurn(); g.land(A, 5); g.afterAction();
  assert.strictEqual(g.toJSON().build.opts[0].rent, g.B.T[3].rent[0] * 2);
  assert.strictEqual(g.handle(A.id, { type: 'buy', level: 0 }), null); assert.strictEqual(g.turn.buildTile, null);
  // dừng lại ở đất mình: thẻ đầu là cấp đang có, chỉ cấp kế tiếp chọn được
  A.pos = 1; g.turn = g.newTurn(); g.land(A, 5); g.afterAction(); v = g.toJSON().build;
  assert.strictEqual(v.kind, 'build'); assert.deepStrictEqual(v.opts.map(o => o.why).slice(0, 3), ['Đang có', null, 'Chưa mở']);
  // mua lại đất người khác
  g.props[6].owner = B.id; g.props[6].houses = 1; A.pos = 6; g.turn = g.newTurn(); g.land(A, 5); g.afterAction(); v = g.toJSON().build;
  assert.strictEqual(v.kind, 'buyout'); assert.strictEqual(v.from, B.id); assert.strictEqual(v.opts[0].cost, g.buyoutPrice(6)); assert.strictEqual(v.opts[0].why, null);
  assert.strictEqual(g.props[6].owner, B.id); assert.strictEqual(g.props[6].houses, 1);
  // bến xe: chưa đủ 2 bến thì các cấp trên bị khoá
  A.pos = 5; g.turn = g.newTurn(); g.land(A, 5); g.afterAction(); v = g.toJSON().build;
  assert.strictEqual(v.opts[0].why, null); assert(g.handle(A.id, { type: 'buy', level: 1 })); assert.strictEqual(g.handle(A.id, { type: 'buy', level: 0 }), null);
  console.log('✔ Mua đất kèm xây một lần, bảng mua/nâng cấp'); }

{ const { parseYoutube: y } = require('../youtube'), id = 'jfKfPfyJRdk';
  for (const l of ['https://www.youtube.com/watch?v=' + id + '&list=PL1', 'youtu.be/' + id + '?si=abc', 'https://m.youtube.com/shorts/' + id, 'https://music.youtube.com/watch?v=' + id, 'https://www.youtube.com/live/' + id])
    assert.deepStrictEqual(y(l), { id, start: 0 }, l);
  assert.strictEqual(y('https://youtu.be/' + id + '?t=1m30s').start, 90); assert.strictEqual(y('https://youtu.be/' + id + '?t=75').start, 75); assert.strictEqual(y('https://youtu.be/' + id + '?t=abc').start, 0);
  for (const l of ['', null, {}, 'abc', 'https://evil.com/watch?v=' + id, 'https://youtube.com.evil.com/watch?v=' + id, 'javascript:alert(1)', 'https://youtu.be/"><script>', 'https://www.youtube.com/@kenh']) assert.strictEqual(y(l), null, String(l));
  console.log('✔ Link YouTube'); }

// Thẻ tấn công Cúp điện, Bão
{ const { CHANCE } = require('../board'), bo = CHANCE.findIndex(c => c.kind === 'blackout'), ty = CHANCE.findIndex(c => c.kind === 'typhoon');
  assert(!setup({ attackCards: false }).g.decks.chance.some(i => CHANCE[i].attack), 'tắt thì không có trong bộ bài');
  const { g, A, B, C } = setup({ quickWin: false }); assert(g.decks.chance.includes(bo) && g.decks.chance.includes(ty));
  g.turn = g.newTurn(); g.applyCard(A, 'chance', bo, 5); g.afterAction(); assert.notStrictEqual(g.turn.phase, 'blackout', 'chưa ai có đất thì bỏ qua');
  g.props[39].owner = B.id; g.props[37].owner = B.id; g.props[37].mortgaged = true; g.props[1].owner = A.id;
  g.turn = g.newTurn(); g.applyCard(A, 'chance', bo, 5); g.afterAction();
  assert.strictEqual(g.turn.phase, 'blackout'); assert.deepStrictEqual(g.toJSON().pickTiles, [39]);
  assert(g.handle(A.id, { type: 'blackout', tile: 1 })); assert(g.handle(A.id, { type: 'blackout', tile: 37 })); assert(g.handle(B.id, { type: 'blackout', tile: 39 }));
  assert.strictEqual(g.handle(A.id, { type: 'blackout', tile: 39 }), null); assert.strictEqual(g.props[39].dark, 4);
  // vòng 1 tới hết vòng 4 không thu tiền, vòng 5 thu lại
  for (const r of [1, 2, 3, 4, 5]) { if (r > 1) { g.round = r; g.startRound(); } const m = C.money; C.pos = 39; g.turn = g.newTurn(); g.land(C, 5); assert.strictEqual(m - C.money, r < 5 ? 0 : 100, 'vòng ' + r); }
  // bão: chỉ 1 cạnh, hạ đúng 1 cấp, chừa khách sạn, kể cả nhà mình
  const M = g.players.map(p => p.money); [[1, 1], [3, 4], [6, 5], [11, 2]].forEach(([i, h]) => { g.props[i].owner = A.id; g.props[i].houses = h; });
  g.turn = g.newTurn(); g.doTyphoon(A); const n = g.news[g.news.length - 1]; assert(n.side === 0 || n.side === 1);
  assert.deepStrictEqual([1, 3, 6, 11].map(i => g.props[i].houses), n.side === 0 ? [0, 3, 5, 2] : [1, 4, 5, 1]);
  assert.deepStrictEqual(g.players.map(p => p.money), M, 'bão không đụng tiền');
  // đất về ngân hàng thì hết cúp điện
  g.props[39].dark = 99; B.money = -5; g.declareBankrupt(B); assert.strictEqual(g.props[39].dark, undefined);
  // hết giờ khi đang chọn ô: tự bỏ qua
  { const x = setup(); x.g.props[39].owner = x.B.id; x.g.applyCard(x.A, 'chance', bo, 5); x.g.afterAction(); x.g.autoAct(); assert.notStrictEqual(x.g.turn.phase, 'blackout'); assert.strictEqual(x.g.props[39].dark, undefined); }
  console.log('✔ Thẻ Cúp điện, Bão'); }

// Thưởng dừng đúng ô Bắt đầu
{ const { g, A } = setup();
  A.pos = 35; g.turn = g.newTurn(); g.moveBy(A, 5, 5); g.afterAction(); assert.strictEqual(A.pos, 0); assert.strictEqual(g.turn.phase, 'goBonus');
  assert.strictEqual(g.handle(A.id, { type: 'goBonus', opt: 'build' }), 'Bạn chưa có thành phố nào nâng được');
  g.props[1].owner = A.id; const m = A.money;
  assert.strictEqual(g.handle(A.id, { type: 'goBonus', opt: 'build' }), null); assert.strictEqual(g.turn.phase, 'freeBuild');
  assert.strictEqual(g.handle(A.id, { type: 'freeBuild', tile: 1 }), null); assert.strictEqual(g.props[1].houses, 1); assert.strictEqual(A.money, m); assert.strictEqual(g.turn.phase, 'done');
  // tung thêm: đang có lượt tung đôi thì được cả hai lượt
  g.turn = g.newTurn(); g.turn.extraRoll = true; g.land(A, 5); g.afterAction(); assert.strictEqual(g.handle(A.id, { type: 'goBonus', opt: 'roll' }), null); assert.strictEqual(g.turn.phase, 'roll');
  const R = Math.random; let q = [0.0, 0.2, 0.0, 0.2]; Math.random = () => (q.length ? q.shift() : 0.5);   // 1+2 = 3, không đôi, tới ô 3
  try { g.roll(A); g.turn.pending = null; g.afterAction(); assert.strictEqual(g.turn.phase, 'roll', 'còn lượt thưởng'); g.roll(A); g.turn.pending = null; g.afterAction(); assert.strictEqual(g.turn.phase, 'done', 'hết lượt'); } finally { Math.random = R; }
  // bay tới bằng Du lịch, hoặc tắt luật: không thưởng
  A.pos = 30; g.turn = g.newTurn(); g.turn.pending = { kind: 'travel', tile: 30 }; g.turn.phase = 'travel'; assert.strictEqual(g.handle(A.id, { type: 'travel', tile: 0 }), null); assert.strictEqual(g.turn.phase, 'done');
  { const x = setup({ goBonus: false }); x.A.pos = 0; x.g.land(x.A, 5); x.g.afterAction(); assert.strictEqual(x.g.turn.phase, 'done'); }
  console.log('✔ Thưởng ô Bắt đầu'); }

// Báo trọn bộ, sắp thắng; tự xoay tiền trả nợ; mùa
{ const { g, A, B } = setup(), own = l => l.forEach(i => { g.props[i].owner = A.id; }), kinds = () => g.news.map(n => n.kind).filter(k => k === 'fullSet' || k === 'nearWin');
  own([1, 3]); g.checkBadges(); g.checkBadges(); assert.deepStrictEqual(kinds(), ['fullSet'], 'chỉ báo 1 lần');
  own([37, 39]); g.checkBadges(); assert.deepStrictEqual(kinds(), ['fullSet', 'fullSet', 'nearWin']); assert.deepStrictEqual(g.toJSON().nearWin, [{ player: A.id, why: 'groups' }]);
  g.props[39].owner = B.id; g.checkBadges(); assert.deepStrictEqual(g.toJSON().nearWin, []);
  own([6, 8]); g.checkBadges(); assert.deepStrictEqual(g.toJSON().nearWin, [{ player: A.id, why: 'side', side: 0, tile: 9 }]);
  { const x = setup({ quickWin: false }).g; [1, 3, 6, 8].forEach(i => { x.props[i].owner = 'a'; }); x.checkBadges(); assert.deepStrictEqual(x.nearWin, []); }
  // nợ: tổng xoay được khớp với bán sạch; tự xoay chỉ bán vừa đủ
  g.props[1].houses = 2; A.money = -20; const v = g.toJSON().raise[A.id];
  assert.deepStrictEqual(v.opts.find(o => o.tile === 1), { tile: 1, act: 'sell', gain: 25 }); assert.strictEqual(v.max, 50 + [1, 3, 6, 8, 37].reduce((a, i) => a + g.B.T[i].price / 2, 0));
  assert.strictEqual(g.handle(A.id, { type: 'raiseAuto' }), null); assert(A.money >= 0 && A.money < 30); assert.strictEqual(g.handle(A.id, { type: 'raiseAuto' }), 'Bạn không nợ');
  A.money = -90000; assert(/vẫn thiếu/.test(g.handle(A.id, { type: 'raiseAuto' }))); A.money = 0;
  const s0 = g.toJSON().season; g.round = 6; assert.strictEqual(g.toJSON().season, (s0 + 1) % 5); g.round = 5; assert.strictEqual(g.toJSON().season, s0); g.round = 26; assert.strictEqual(g.toJSON().season, s0);
  console.log('✔ Báo trọn bộ/sắp thắng, tự xoay tiền, đổi mùa'); }

console.log('Tất cả luật OK');
