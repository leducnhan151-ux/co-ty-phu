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

// 1. Lễ hội: tiền thuê x2
{ const { g, A, B } = setup();
  g.props[39].owner = A.id;
  A.pos = 20; g.land(A, 5); assert.strictEqual(g.turn.pending.kind, 'festival');
  g.afterAction();
  assert(g.handle(A.id, { type: 'festival', tile: 37 }), 'không tổ chức ở đất người khác');
  assert.strictEqual(g.handle(A.id, { type: 'festival', tile: 39 }), null);
  assert.strictEqual(g.rentFor(39, 7), 100); // 50 x2
  console.log('✔ Lễ hội x2 tiền thuê'); }

// 2. Du lịch: bay qua Bắt đầu nhận 200
{ const { g, A } = setup();
  A.pos = 38; g.land(A, 5); g.afterAction();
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
  for (let k = 0; k < 6 && g.current() === A; k++) tick(31000);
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

console.log('Tất cả luật OK');
