'use strict';
// Mô phỏng hàng nghìn ván với 3 "bot" ngẫu nhiên để tìm lỗi logic.
const assert = require('assert');
const { Game } = require('../game');
const { TILES } = require('../board');

const GAMES = Number(process.argv[2] || 2000);
let finished = 0, totalTurns = 0;

for (let gi = 0; gi < GAMES; gi++) {
  const g = new Game([
    { id: 'a', name: 'An', color: 'r' },
    { id: 'b', name: 'Bình', color: 'g' },
    { id: 'c', name: 'Chi', color: 'b' },
  ], { diceCount: gi % 2 ? 1 : 2 });
  let steps = 0;
  while (!g.winner && steps < 20000) {
    steps++;
    // Người chơi bất kỳ đang nợ (không phải lượt mình) có thể xử lý nợ
    for (const p of g.players) {
      if (p.bankrupt || p.money >= 0) continue;
      const own = Object.keys(g.props).filter(i => g.props[i].owner === p.id);
      let fixed = false;
      for (const i of own) { if (!g.handle(p.id, { type: 'sell', tile: i })) { fixed = true; break; } }
      if (!fixed) for (const i of own) { if (!g.handle(p.id, { type: 'mortgage', tile: i })) { fixed = true; break; } }
      if (!fixed && Math.random() < 0.5) g.handle(p.id, { type: 'bankrupt' });
      if (g.winner) break;
    }
    if (g.winner) break;
    const p = g.current();
    const ph = g.turn.phase;
    if (p.money < 0) {
      if (Object.values(g.props).every(s => s.owner !== p.id || (s.mortgaged && !s.houses))) {
        assert.strictEqual(g.handle(p.id, { type: 'bankrupt' }), null);
      }
      continue;
    }
    if (ph === 'roll') {
      if (p.inJail && Math.random() < 0.3) g.handle(p.id, { type: p.jailCards.length ? 'useJailCard' : 'payJail' });
      // thử xây nhà
      for (const i of Object.keys(g.props)) if (Math.random() < 0.2) g.handle(p.id, { type: 'build', tile: i });
      for (const i of Object.keys(g.props)) if (Math.random() < 0.05) g.handle(p.id, { type: 'unmortgage', tile: i });
      assert.strictEqual(g.handle(p.id, { type: 'roll' }), null);
    } else if (ph === 'buy') {
      const t = TILES[g.turn.pendingBuy];
      const r = (p.money >= t.price && Math.random() < 0.8) ? g.handle(p.id, { type: 'buy' }) : g.handle(p.id, { type: 'skip' });
      assert.strictEqual(r, null);
    } else if (ph === 'done') {
      assert.strictEqual(g.handle(p.id, { type: 'endTurn' }), null);
      totalTurns++;
    }
    // Bất biến
    for (const pl of g.players) {
      assert(pl.pos >= 0 && pl.pos < 40, 'vị trí sai');
      if (pl.bankrupt) assert(Object.values(g.props).every(s => s.owner !== pl.id), 'người phá sản vẫn còn đất');
    }
    for (const s of Object.values(g.props)) assert(s.houses >= 0 && s.houses <= 5);
    assert(!g.players[g.cur].bankrupt || g.winner, 'lượt thuộc người phá sản');
    JSON.stringify(g.toJSON());
    assert.strictEqual(g.dice.length, g.diceCount, 'sai số xúc xắc');
    assert(g.dice.every(d => d >= 1 && d <= 6));
  }
  if (g.winner) finished++;
  // Thử kết thúc sớm
  if (!g.winner) assert.strictEqual(g.endByWorth(), null);
}
console.log(`OK: ${GAMES} ván, ${finished} ván kết thúc bằng phá sản, trung bình ${(totalTurns / GAMES).toFixed(0)} lượt/ván`);
