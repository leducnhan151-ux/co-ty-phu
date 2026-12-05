'use strict';
const { TILES, CHANCE, CHEST, LEVELS } = require('./board');

const START_MONEY = 1500;
const GO_SALARY = 200;
const JAIL_FINE = 50;
const JAIL_POS = 10;
const AIRPORTS = [5, 15, 25, 35];
const OWNABLE = ['property', 'airport', 'utility'];
const LOAN_RATIO = 0.5;     // vay tối đa 50% tài sản ròng
const LOAN_INTEREST = 0.1;  // lãi 10% mỗi lần qua Xuất phát

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

class Game {
  constructor(members, opts = {}) {
    this.diceCount = opts.diceCount === 1 ? 1 : 2;
    this.players = shuffle(members.map(m => ({
      id: m.id, name: m.name, color: m.color, zodiac: m.zodiac ?? 0,
      money: START_MONEY, loan: 0, pos: 0, inJail: false, jailTurns: 0,
      jailCards: [], bankrupt: false, debtTo: null, debtLast: 0,
    })));
    this.props = {};
    TILES.forEach((t, i) => {
      if (OWNABLE.includes(t.type)) this.props[i] = { owner: null, houses: 0, mortgaged: false };
    });
    this.decks = {
      chance: shuffle(CHANCE.map((_, i) => i)),
      chest: shuffle(CHEST.map((_, i) => i)),
    };
    this.cur = 0;
    this.turn = this.newTurn();
    this.dice = [1, 1];
    this.seq = 0;
    this.cardSeq = 0;
    this.lastCard = null;
    this.log = [];
    this.winner = null;
    this.addLog(`Ván bắt đầu! Thứ tự: ${this.players.map(p => p.name).join(' → ')}.`);
  }

  newTurn() { return { phase: 'roll', doubles: 0, extraRoll: false, pendingBuy: null, buildTile: null }; }
  addLog(msg) { this.log.push(msg); if (this.log.length > 80) this.log.shift(); }
  player(id) { return this.players.find(p => p.id === id); }
  current() { return this.players[this.cur]; }
  active() { return this.players.filter(p => !p.bankrupt); }

  // ---------- Dispatcher ----------
  handle(pid, a) {
    if (this.winner) return 'Ván đã kết thúc';
    const p = this.player(pid);
    if (!p) return 'Bạn không ở trong ván này';
    if (p.bankrupt) return 'Bạn đã phá sản';
    const isCur = this.current().id === pid;
    const mine = ['roll', 'buy', 'skip', 'payJail', 'useJailCard', 'endTurn', 'buildTo', 'unmortgage', 'repay'];
    if (mine.includes(a.type) && !isCur) return 'Chưa đến lượt bạn';
    if (a.type === 'borrow' && !isCur && p.money >= 0) return 'Chỉ vay được trong lượt của bạn (hoặc khi đang nợ)';
    const idx = Number(a.tile);
    switch (a.type) {
      case 'roll': return this.roll(p);
      case 'buy': return this.buy(p);
      case 'skip': return this.skip(p);
      case 'payJail': return this.payJail(p);
      case 'useJailCard': return this.useJailCard(p);
      case 'endTurn': return this.endTurn(p);
      case 'buildTo': return this.buildTo(p, idx, Number(a.level));
      case 'borrow': return this.borrow(p, Number(a.amount));
      case 'repay': return this.repay(p, Number(a.amount));
      case 'sell': return this.sellHouse(p, idx);
      case 'mortgage': return this.mortgage(p, idx);
      case 'unmortgage': return this.unmortgage(p, idx);
      case 'bankrupt': return this.declareBankrupt(p);
      default: return 'Hành động không hợp lệ';
    }
  }

  // ---------- Turn flow ----------
  roll(p) {
    if (this.turn.phase !== 'roll') return 'Không thể tung xúc xắc lúc này';
    if (p.money < 0) return 'Bạn đang nợ: hãy bán nhà/thế chấp đất hoặc tuyên bố phá sản';
    const one = this.diceCount === 1;
    this.turn.buildTile = null;
    this.dice = Array.from({ length: this.diceCount }, () => 1 + Math.floor(Math.random() * 6));
    this.seq++;
    const [d1, d2] = this.dice;
    // "Đôi" = 2 xúc xắc giống nhau; với 1 xúc xắc thì tung ra 6
    const dbl = one ? d1 === 6 : d1 === d2;
    const total = one ? d1 : d1 + d2;
    const bonus = one ? 'ra 6' : 'đôi';
    this.addLog(one
      ? `🎲 ${p.name} tung được ${total}${dbl ? ' (ra 6!)' : ''}`
      : `🎲 ${p.name} tung ${d1} + ${d2} = ${total}${dbl ? ' (đôi!)' : ''}`);
    this.turn.extraRoll = false;

    if (p.inJail) {
      if (dbl) {
        p.inJail = false; p.jailTurns = 0;
        this.addLog(`${p.name} tung được ${bonus}, ra tù!`);
        if (one) { this.turn.doubles++; this.turn.extraRoll = true; }
        this.moveBy(p, total, total);
      } else {
        p.jailTurns++;
        if (p.jailTurns >= 3) {
          this.addLog(`${p.name} ở tù đủ 3 lượt, nộp phạt ${JAIL_FINE}tr và ra tù.`);
          this.pay(p, JAIL_FINE, null);
          p.inJail = false; p.jailTurns = 0;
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
      if (this.turn.doubles >= 3) {
        this.addLog(`${p.name} tung ${bonus} 3 lần liên tiếp, bị bắt vào tù!`);
        this.sendToJail(p);
        this.afterAction();
        return null;
      }
      this.turn.extraRoll = true;
    }
    this.moveBy(p, total, total);
    this.afterAction();
    return null;
  }

  afterAction() {
    const p = this.current();
    if (this.turn.pendingBuy != null) this.turn.phase = 'buy';
    else this.turn.phase = (this.turn.extraRoll && !p.inJail) ? 'roll' : 'done';
  }

  buy(p) {
    if (this.turn.phase !== 'buy') return 'Không có đất để mua';
    const idx = this.turn.pendingBuy, t = TILES[idx];
    if (p.money < t.price) return 'Không đủ tiền để mua';
    p.money -= t.price;
    this.props[idx].owner = p.id;
    this.addLog(`🏠 ${p.name} mua ${t.name} giá ${t.price}tr.`);
    if (t.type === 'property') this.turn.buildTile = idx; // mua xong được xây luôn
    this.turn.pendingBuy = null;
    this.afterAction();
    return null;
  }

  skip(p) {
    if (this.turn.phase !== 'buy') return 'Không có đất để bỏ qua';
    this.addLog(`${p.name} không mua ${TILES[this.turn.pendingBuy].name}.`);
    this.turn.pendingBuy = null;
    this.afterAction();
    return null;
  }

  payJail(p) {
    if (!p.inJail || this.turn.phase !== 'roll') return 'Không thể nộp phạt lúc này';
    if (p.money < JAIL_FINE) return 'Không đủ tiền nộp phạt';
    p.money -= JAIL_FINE;
    p.inJail = false; p.jailTurns = 0;
    this.addLog(`${p.name} nộp phạt ${JAIL_FINE}tr để ra tù.`);
    return null;
  }

  useJailCard(p) {
    if (!p.inJail || this.turn.phase !== 'roll') return 'Không thể dùng thẻ lúc này';
    if (!p.jailCards.length) return 'Bạn không có thẻ ra tù';
    const deck = p.jailCards.pop();
    const list = deck === 'chance' ? CHANCE : CHEST;
    this.decks[deck].push(list.findIndex(c => c.kind === 'jailCard'));
    p.inJail = false; p.jailTurns = 0;
    this.addLog(`${p.name} dùng thẻ ra tù miễn phí.`);
    return null;
  }

  endTurn(p) {
    if (this.turn.phase !== 'done') return 'Bạn chưa thể kết thúc lượt';
    if (p.money < 0) return 'Bạn đang nợ: hãy bán nhà/thế chấp đất hoặc tuyên bố phá sản';
    this.nextTurn();
    return null;
  }

  nextTurn() {
    if (this.winner) return;
    let i = this.cur;
    do { i = (i + 1) % this.players.length; } while (this.players[i].bankrupt);
    this.cur = i;
    this.turn = this.newTurn();
    const p = this.current();
    this.addLog(`— Lượt của ${p.name}${p.inJail ? ' (đang ở tù)' : ''} —`);
  }

  // Bỏ lượt người đang mất kết nối (server gọi)
  forceSkip() {
    if (this.winner) return 'Ván đã kết thúc';
    this.addLog(`${this.current().name} mất kết nối, bỏ qua lượt.`);
    this.turn.pendingBuy = null;
    this.nextTurn();
    return null;
  }

  // ---------- Movement ----------
  collectGo(p) {
    p.money += GO_SALARY;
    this.addLog(`${p.name} đi qua Xuất phát, nhận ${GO_SALARY}tr.`);
    if (p.loan > 0) {
      const interest = Math.ceil(p.loan * LOAN_INTEREST);
      this.addLog(`🏦 ${p.name} trả lãi ngân hàng ${interest}tr (10% khoản vay ${p.loan}tr).`);
      this.pay(p, interest, null);
    }
  }

  moveBy(p, n, dice) {
    let np = p.pos + n;
    if (np >= 40) { np -= 40; this.collectGo(p); }
    p.pos = np;
    this.land(p, dice);
  }

  moveBack(p, n, dice) {
    p.pos = (p.pos - n + 40) % 40;
    this.land(p, dice);
  }

  moveTo(p, pos, dice) {
    if (pos < p.pos || (pos === 0 && p.pos !== 0)) this.collectGo(p);
    p.pos = pos;
    this.land(p, dice);
  }

  sendToJail(p) {
    p.pos = JAIL_POS; p.inJail = true; p.jailTurns = 0;
    this.turn.extraRoll = false;
    this.addLog(`🚔 ${p.name} vào tù!`);
  }

  land(p, dice) {
    const t = TILES[p.pos];
    switch (t.type) {
      case 'property': case 'airport': case 'utility': {
        const s = this.props[p.pos];
        if (s.owner == null) { this.turn.pendingBuy = p.pos; return; }
        if (s.owner === p.id) {
          if (t.type === 'property' && !s.mortgaged && s.houses < 5) this.turn.buildTile = p.pos;
          return;
        }
        if (s.mortgaged) { this.addLog(`${t.name} đang thế chấp, không phải trả tiền thuê.`); return; }
        const owner = this.player(s.owner);
        const rent = this.rentFor(p.pos, dice);
        this.addLog(`💸 ${p.name} trả ${rent}tr tiền thuê ${t.name} cho ${owner.name}.`);
        this.pay(p, rent, owner);
        return;
      }
      case 'tax':
        this.addLog(`${p.name} nộp ${t.name} ${t.amount}tr.`);
        this.pay(p, t.amount, null);
        return;
      case 'chance': case 'chest':
        this.drawCard(p, t.type, dice);
        return;
      case 'gotojail':
        this.sendToJail(p);
        return;
      default:
        return;
    }
  }

  drawCard(p, deck, dice) {
    const list = deck === 'chance' ? CHANCE : CHEST;
    const idx = this.decks[deck].shift();
    const c = list[idx];
    if (c.kind !== 'jailCard') this.decks[deck].push(idx);
    this.lastCard = { deck, text: c.text, player: p.name, seq: ++this.cardSeq };
    this.addLog(`🃏 ${p.name} rút thẻ ${deck === 'chance' ? 'Cơ hội' : 'Khí vận'}: ${c.text}`);
    const others = this.active().filter(o => o.id !== p.id);
    switch (c.kind) {
      case 'money':
        if (c.amount >= 0) p.money += c.amount; else this.pay(p, -c.amount, null);
        break;
      case 'moveTo': this.moveTo(p, c.pos, dice); break;
      case 'moveBy':
        if (c.n < 0) this.moveBack(p, -c.n, dice); else this.moveBy(p, c.n, dice);
        break;
      case 'nearestAirport': {
        const pos = AIRPORTS.find(a => a > p.pos) ?? AIRPORTS[0];
        this.moveTo(p, pos, dice);
        break;
      }
      case 'jail': this.sendToJail(p); break;
      case 'jailCard': p.jailCards.push(deck); break;
      case 'repairs': {
        let total = 0;
        for (const [i, s] of Object.entries(this.props)) {
          if (s.owner !== p.id) continue;
          total += s.houses === 5 ? c.hotel : s.houses * c.house;
          void i;
        }
        if (total > 0) { this.addLog(`${p.name} trả ${total}tr tiền sửa chữa.`); this.pay(p, total, null); }
        break;
      }
      case 'payEach': others.forEach(o => this.pay(p, c.amount, o)); break;
      case 'collectEach': others.forEach(o => this.pay(o, c.amount, p)); break;
    }
  }

  // ---------- Money ----------
  pay(from, amount, to) {
    from.money -= amount;
    if (to) to.money += amount;
    if (from.money < 0) {
      from.debtTo = to ? to.id : null;
      from.debtLast = amount;
      this.addLog(`⚠️ ${from.name} đang nợ ${-from.money}tr! Cần bán nhà/thế chấp hoặc phá sản.`);
    }
  }

  ownsGroup(pid, group) {
    return TILES.every((t, i) => t.group !== group || this.props[i].owner === pid);
  }

  rentFor(idx, dice) {
    const t = TILES[idx], s = this.props[idx];
    if (!s || s.owner == null || s.mortgaged) return 0;
    if (t.type === 'property') {
      if (s.houses > 0) return t.rent[s.houses];
      return this.ownsGroup(s.owner, t.group) ? t.rent[0] * 2 : t.rent[0];
    }
    if (t.type === 'airport') {
      const n = AIRPORTS.filter(a => this.props[a].owner === s.owner).length;
      return 25 * 2 ** (n - 1);
    }
    const n = [12, 28].filter(u => this.props[u].owner === s.owner).length;
    return (n === 2 ? 10 : 4) * dice;
  }

  // ---------- Building & mortgage ----------
  checkOwn(p, idx) {
    const s = this.props[idx];
    if (!s) return 'Ô này không phải đất';
    if (s.owner !== p.id) return 'Đất này không phải của bạn';
    return null;
  }

  // Xây thẳng lên cấp mong muốn (chỉ khi dừng ở đất của mình trong lượt này)
  buildTo(p, idx, level) {
    const err = this.checkOwn(p, idx); if (err) return err;
    const t = TILES[idx], s = this.props[idx];
    if (t.type !== 'property') return 'Chỉ xây được trên đất thành phố';
    if (this.turn.phase === 'buy') return 'Hãy quyết định mua/bỏ qua trước';
    if (this.turn.buildTile !== idx) return 'Chỉ xây được khi vừa dừng ở đất của mình';
    if (s.mortgaged) return 'Đất đang thế chấp';
    if (!Number.isInteger(level) || level < 1 || level > 5) return 'Cấp không hợp lệ';
    if (level <= s.houses) return `Đã có ${LEVELS[s.houses]}`;
    const cost = (level - s.houses) * t.houseCost;
    if (p.money < cost) return 'Không đủ tiền';
    p.money -= cost;
    s.houses = level;
    this.turn.buildTile = null;
    this.addLog(`🏗️ ${p.name} xây ${LEVELS[level]} ở ${t.name} (${cost}tr).`);
    return null;
  }

  sellHouse(p, idx) {
    const err = this.checkOwn(p, idx); if (err) return err;
    const t = TILES[idx], s = this.props[idx];
    if (!s.houses) return 'Không có công trình để bán';
    s.houses--;
    const refund = t.houseCost / 2;
    p.money += refund;
    this.addLog(`${p.name} hạ ${t.name} xuống ${LEVELS[s.houses]}, nhận ${refund}tr.`);
    this.clearDebt(p);
    return null;
  }

  mortgage(p, idx) {
    const err = this.checkOwn(p, idx); if (err) return err;
    const t = TILES[idx], s = this.props[idx];
    if (s.mortgaged) return 'Đất đã thế chấp';
    if (s.houses > 0) return 'Phải bán hết công trình trên đất trước khi thế chấp';
    s.mortgaged = true;
    p.money += t.price / 2;
    if (this.turn.buildTile === idx) this.turn.buildTile = null;
    this.addLog(`${p.name} thế chấp ${t.name}, nhận ${t.price / 2}tr.`);
    this.clearDebt(p);
    return null;
  }

  unmortgage(p, idx) {
    const err = this.checkOwn(p, idx); if (err) return err;
    const t = TILES[idx], s = this.props[idx];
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

  borrow(p, amount) {
    if (!Number.isInteger(amount) || amount <= 0) return 'Số tiền không hợp lệ';
    const max = this.maxBorrow(p);
    if (amount > max) return `Bạn chỉ được vay thêm tối đa ${max}tr`;
    p.loan += amount;
    p.money += amount;
    this.addLog(`🏦 ${p.name} vay ngân hàng ${amount}tr (tổng nợ vay ${p.loan}tr).`);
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
    this.addLog(`🏦 ${p.name} trả ngân hàng ${amount}tr${p.loan ? ` (còn nợ ${p.loan}tr)` : ', đã tất toán khoản vay'}.`);
    return null;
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
    const creditor = p.debtTo ? this.player(p.debtTo) : null;
    const wasCurrent = this.current().id === p.id;
    // Bán hết nhà cho ngân hàng (nửa giá)
    for (const [i, s] of Object.entries(this.props)) {
      if (s.owner !== p.id) continue;
      if (s.houses) { p.money += s.houses * TILES[i].houseCost / 2; s.houses = 0; }
    }
    // Còn nợ vay ngân hàng: đất về ngân hàng trước, chủ nợ khác không nhận đất
    const bankFirst = p.loan > 0;
    const heir = !bankFirst && creditor && !creditor.bankrupt ? creditor : null;
    for (const s of Object.values(this.props)) {
      if (s.owner !== p.id) continue;
      if (heir) s.owner = heir.id;
      else { s.owner = null; s.mortgaged = false; }
    }
    if (creditor && !creditor.bankrupt && p.money < 0) {
      // Chủ nợ đã nhận đủ tiền lúc thanh toán, trừ lại phần con nợ không trả nổi
      creditor.money += Math.max(p.money, -p.debtLast);
    } else if (heir && p.money > 0) {
      heir.money += p.money;
    }
    p.jailCards.forEach(deck => {
      const list = deck === 'chance' ? CHANCE : CHEST;
      this.decks[deck].push(list.findIndex(c => c.kind === 'jailCard'));
    });
    p.jailCards = [];
    p.money = 0; p.loan = 0; p.bankrupt = true; p.inJail = false;
    this.addLog(`💀 ${p.name} PHÁ SẢN!${heir ? ` Tài sản chuyển cho ${heir.name}.` : ' Tài sản về ngân hàng.'}`);

    const alive = this.active();
    if (alive.length === 1) {
      this.winner = alive[0].id;
      this.addLog(`🏆 ${alive[0].name} CHIẾN THẮNG!`);
    } else if (wasCurrent) {
      this.nextTurn();
    }
    return null;
  }

  netWorth(p) {
    let v = p.money;
    for (const [i, s] of Object.entries(this.props)) {
      if (s.owner !== p.id) continue;
      const t = TILES[i];
      v += s.mortgaged ? t.price / 2 : t.price;
      if (s.houses) v += s.houses * t.houseCost;
    }
    return v - p.loan;
  }

  // Chủ phòng kết thúc sớm: người có tổng tài sản cao nhất thắng
  endByWorth() {
    if (this.winner) return 'Ván đã kết thúc';
    const best = this.active().sort((a, b) => this.netWorth(b) - this.netWorth(a))[0];
    this.winner = best.id;
    this.addLog(`Chủ phòng kết thúc ván. 🏆 ${best.name} thắng với tổng tài sản ${this.netWorth(best)}tr!`);
    return null;
  }

  toJSON() {
    return {
      players: this.players.map(p => ({
        id: p.id, name: p.name, color: p.color, zodiac: p.zodiac, money: p.money, pos: p.pos,
        loan: p.loan, maxBorrow: this.maxBorrow(p),
        inJail: p.inJail, jailTurns: p.jailTurns, jailCards: p.jailCards.length,
        bankrupt: p.bankrupt, worth: this.netWorth(p),
      })),
      props: this.props,
      cur: this.cur,
      diceCount: this.diceCount,
      turn: this.turn,
      dice: this.dice,
      seq: this.seq,
      lastCard: this.lastCard,
      log: this.log.slice(-60),
      winner: this.winner,
    };
  }
}

module.exports = { Game };
