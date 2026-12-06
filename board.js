'use strict';
// Bản đồ các con đường Sài Gòn - 40 ô. Đơn vị tiền: triệu (tr).

const GROUPS = {
  brown:     { name: 'Nâu',       color: '#8d5524' },
  lightblue: { name: 'Xanh nhạt', color: '#4fc3f7' },
  pink:      { name: 'Hồng',      color: '#e05fa8' },
  orange:    { name: 'Cam',       color: '#f39c12' },
  red:       { name: 'Đỏ',        color: '#e53935' },
  yellow:    { name: 'Vàng',      color: '#f7d417' },
  green:     { name: 'Xanh lá',   color: '#2e9d4a' },
  darkblue:  { name: 'Xanh đậm',  color: '#1f4fb5' },
};

const P = (name, group, price, houseCost, rent) => ({ type: 'property', name, group, price, houseCost, rent });
const A = (name) => ({ type: 'airport', name, price: 200 });   // bến xe
const U = (name) => ({ type: 'utility', name, price: 150 });   // công ty điện/nước

const TILES = [
  { type: 'start', name: 'Bắt đầu' },                                    // 0
  P('Nguyễn Huệ', 'brown', 60, 50, [2, 10, 30, 90, 160, 250]),           // 1
  { type: 'chest', name: 'Khí vận' },                                    // 2
  P('Lê Lợi', 'brown', 60, 50, [4, 20, 60, 180, 320, 450]),              // 3
  { type: 'tax', name: 'Thuế thu nhập', amount: 200 },                   // 4
  A('Bến xe Cần Giuộc'),                                                 // 5
  P('Lương Định Của', 'lightblue', 100, 50, [6, 30, 90, 270, 400, 550]), // 6
  { type: 'chance', name: 'Cơ hội' },                                    // 7
  P('Võ Thị Sáu', 'lightblue', 100, 50, [6, 30, 90, 270, 400, 550]),     // 8
  P('Hai Bà Trưng', 'lightblue', 120, 50, [8, 40, 100, 300, 450, 600]),  // 9
  { type: 'jail', name: 'Ở tù / Thăm tù' },                              // 10
  P('Nguyễn Tất Thành', 'pink', 140, 100, [10, 50, 150, 450, 625, 750]), // 11
  U('Công ty Điện lực'),                                                 // 12
  P('Nguyễn Trãi', 'pink', 140, 100, [10, 50, 150, 450, 625, 750]),      // 13
  P('An Dương Vương', 'pink', 160, 100, [12, 60, 180, 500, 700, 900]),   // 14
  A('Bến xe Miền Tây'),                                                  // 15
  P('Hậu Giang', 'orange', 180, 100, [14, 70, 200, 550, 750, 950]),      // 16
  { type: 'chest', name: 'Khí vận' },                                    // 17
  P('Hùng Vương', 'orange', 180, 100, [14, 70, 200, 550, 750, 950]),     // 18
  P('Huỳnh Tấn Phát', 'orange', 200, 100, [16, 80, 220, 600, 800, 1000]), // 19
  { type: 'festival', name: 'Lễ hội' },                                  // 20
  P('Phạm Thế Hiển', 'red', 220, 150, [18, 90, 250, 700, 875, 1050]),    // 21
  { type: 'chance', name: 'Cơ hội' },                                    // 22
  P('Kha Vạn Cân', 'red', 220, 150, [18, 90, 250, 700, 875, 1050]),      // 23
  P('Nguyễn Tri Phương', 'red', 240, 150, [20, 100, 300, 750, 925, 1100]), // 24
  A('Bến xe Chợ Lớn'),                                                   // 25
  P('Lê Đại Hành', 'yellow', 260, 150, [22, 110, 330, 800, 975, 1150]),  // 26
  P('Trường Chinh', 'yellow', 260, 150, [22, 110, 330, 800, 975, 1150]), // 27
  U('Công ty Cấp nước'),                                                 // 28
  P('Hoàng Văn Thụ', 'yellow', 280, 150, [24, 120, 360, 850, 1025, 1200]), // 29
  { type: 'gotojail', name: 'Vào tù' },                                  // 30
  P('Cộng Hòa', 'green', 300, 200, [26, 130, 390, 900, 1100, 1275]),     // 31
  P('Nguyễn Kiệm', 'green', 300, 200, [26, 130, 390, 900, 1100, 1275]),  // 32
  { type: 'chest', name: 'Khí vận' },                                    // 33
  P('Quang Trung', 'green', 320, 200, [28, 150, 450, 1000, 1200, 1400]), // 34
  A('Bến xe Miền Đông'),                                                 // 35
  { type: 'chance', name: 'Cơ hội' },                                    // 36
  P('Lũy Bán Bích', 'darkblue', 350, 200, [35, 175, 500, 1100, 1300, 1500]), // 37
  { type: 'travel', name: 'Du lịch' },                                   // 38
  P('Tân Kỳ Tân Quý', 'darkblue', 400, 200, [50, 200, 600, 1400, 1700, 2000]), // 39
];

// Thẻ (mỗi thẻ có icon minh hoạ, số thứ tự = vị trí trong danh sách + 1)
const CHANCE = [
  { icon: '🏁', text: 'Về ô Bắt đầu, nhận 200tr.', kind: 'moveTo', pos: 0 },
  { icon: '💍', text: 'Đi ăn cưới ở Tân Kỳ Tân Quý.', kind: 'moveTo', pos: 39 },
  { icon: '🍜', text: 'Đi ăn hủ tiếu ở Nguyễn Tri Phương. Đi ngang Bắt đầu nhận 200tr.', kind: 'moveTo', pos: 24 },
  { icon: '🛵', text: 'Chạy xe tới Nguyễn Tất Thành. Đi ngang Bắt đầu nhận 200tr.', kind: 'moveTo', pos: 11 },
  { icon: '🚌', text: 'Ra bến xe gần nhất.', kind: 'nearestAirport' },
  { icon: '↩️', text: 'Đi lùi 3 bước.', kind: 'moveBy', n: -3 },
  { icon: '🚔', text: 'Vượt đèn đỏ! Vào tù, không đi ngang Bắt đầu.', kind: 'jail' },
  { icon: '📈', text: 'Nhận cổ tức cổ phiếu 50tr.', kind: 'money', amount: 50 },
  { icon: '🔓', text: 'Thẻ RA TÙ MIỄN PHÍ (giữ lại để dùng).', kind: 'jailCard' },
  { icon: '🔨', text: 'Sửa chữa nhà: 25tr mỗi nhà, 100tr mỗi khách sạn.', kind: 'repairs', house: 25, hotel: 100 },
  { icon: '👛', text: 'Bị móc túi, mất 15tr.', kind: 'money', amount: -15 },
  { icon: '👔', text: 'Được bầu làm giám đốc, trả mỗi người 50tr.', kind: 'payEach', amount: 50 },
  { icon: '🤝', text: 'Gặp lại cố nhân, được tặng 150tr.', kind: 'money', amount: 150 },
];

const CHEST = [
  { icon: '🏁', text: 'Về ô Bắt đầu, nhận 200tr.', kind: 'moveTo', pos: 0 },
  { icon: '🏦', text: 'Ngân hàng chuyển nhầm cho bạn 200tr.', kind: 'money', amount: 200 },
  { icon: '🏥', text: 'Đi khám bệnh, trả viện phí 100tr.', kind: 'money', amount: -100 },
  { icon: '🎒', text: 'Đóng học phí cho con 50tr.', kind: 'money', amount: -50 },
  { icon: '🎭', text: 'Khai trương nhà hát, bán vé được 50tr.', kind: 'money', amount: 50 },
  { icon: '🔓', text: 'Thẻ RA TÙ MIỄN PHÍ (giữ lại để dùng).', kind: 'jailCard' },
  { icon: '🚔', text: 'Trốn thuế bị phát hiện! Vào tù.', kind: 'jail' },
  { icon: '🎂', text: 'Sinh nhật bạn! Mỗi người mừng bạn 10tr.', kind: 'collectEach', amount: 10 },
  { icon: '⏰', text: 'Làm thêm giờ, nhận 20tr.', kind: 'money', amount: 20 },
  { icon: '🎄', text: 'Quà Giáng sinh 100tr.', kind: 'money', amount: 100 },
  { icon: '🚧', text: 'Sửa đường trước nhà: 40tr mỗi nhà, 115tr mỗi khách sạn.', kind: 'repairs', house: 40, hotel: 115 },
  { icon: '👑', text: 'Đoạt giải Á hậu phường, nhận 10tr.', kind: 'money', amount: 10 },
  { icon: '📜', text: 'Nhận tiền thừa kế 100tr.', kind: 'money', amount: 100 },
];

// 12 con giáp (quân cờ)
const ZODIAC = [
  { name: 'Tý', animal: 'Chuột', emoji: '🐭' },
  { name: 'Sửu', animal: 'Trâu', emoji: '🐃' },
  { name: 'Dần', animal: 'Hổ', emoji: '🐯' },
  { name: 'Mão', animal: 'Mèo', emoji: '🐱' },
  { name: 'Thìn', animal: 'Rồng', emoji: '🐲' },
  { name: 'Tỵ', animal: 'Rắn', emoji: '🐍' },
  { name: 'Ngọ', animal: 'Ngựa', emoji: '🐴' },
  { name: 'Mùi', animal: 'Dê', emoji: '🐐' },
  { name: 'Thân', animal: 'Khỉ', emoji: '🐵' },
  { name: 'Dậu', animal: 'Gà', emoji: '🐓' },
  { name: 'Tuất', animal: 'Chó', emoji: '🐶' },
  { name: 'Hợi', animal: 'Lợn', emoji: '🐷' },
];

// Cấp công trình: chỉ số = số "nhà" (tra bảng tiền thuê rent[cấp])
const LEVELS = ['Đất trống', 'Nhà cấp 4', 'Nhà phố', 'Biệt thự', 'Cao ốc', 'Khách sạn'];

// Sự kiện đầu mỗi vòng (kéo dài hết vòng đó)
const EVENTS = [
  { key: 'tet', icon: '🧧', name: 'Tết Nguyên Đán', text: 'Mọi người nhận lì xì 100tr!' },
  { key: 'storm', icon: '🌧️', name: 'Triều cường', text: 'Đường ngập nước: tiền thuê nhóm Hồng và Cam giảm một nửa trong vòng này.' },
  { key: 'boom', icon: '📈', name: 'Sốt đất', text: 'Tiền thuê nhóm {group} tăng 50% trong vòng này.' },
  { key: 'tight', icon: '🏦', name: 'Ngân hàng thắt chặt', text: 'Lãi vay tăng lên 20% trong vòng này.' },
  { key: 'tourism', icon: '🚌', name: 'Cao điểm về quê', text: 'Tiền thuê bến xe gấp đôi trong vòng này.' },
  { key: 'cheapBuild', icon: '🧱', name: 'Vật liệu giảm giá', text: 'Chi phí xây dựng giảm 50% trong vòng này.' },
  { key: 'tax', icon: '🧾', name: 'Thanh tra thuế', text: 'Mỗi người nộp 50tr tiền thuế.' },
];

// Ô góc 20: Vòng quay may mắn (8 ô đều nhau)
const WHEEL = [
  { key: 'cash', short: '+300tr', icon: '💵', label: '+300tr', color: '#43a047' },
  { key: 'loss', short: '−200tr', icon: '💸', label: '−200tr', color: '#e53935' },
  { key: 'build', short: 'Xây 0đ', icon: '🏗️', label: 'Xây miễn phí 1 cấp', color: '#fb8c00' },
  { key: 'rob', short: 'Cướp 100tr', icon: '🦹', label: 'Lấy 100tr của người giàu nhất', color: '#8e24aa' },
  { key: 'fly', short: 'Bay', icon: '✈️', label: 'Bay tới ô bất kỳ', color: '#1e88e5' },
  { key: 'jail', short: 'Vào tù', icon: '🚔', label: 'Vào tù', color: '#546e7a' },
  { key: 'jailCard', short: 'Ra tù', icon: '🔓', label: 'Thẻ ra tù', color: '#00897b' },
  { key: 'pot', short: 'Nổ hũ', icon: '💥', label: 'Nổ hũ chung (đổ xúc xắc ăn 5–30%)', color: '#fdd835' },
];
// Gói Lễ hội: giá gốc "nổ" thật cao rồi giảm giá sốc
const FEST_PACKS = [
  { mult: 2, was: 1000, price: 100 },
  { mult: 3, was: 2000, price: 240 },
  { mult: 4, was: 3500, price: 420 },
];

// Huy hiệu thành tích (chỉ để khoe)
const BADGES = {
  firstBuy: { icon: '🏡', name: 'Tậu đất đầu tiên', desc: 'Mua ô đất đầu tiên' },
  landlord: { icon: '🗺️', name: 'Địa chủ', desc: 'Sở hữu 8 ô đất cùng lúc' },
  monopoly: { icon: '👑', name: 'Trùm khu phố', desc: 'Sở hữu trọn một nhóm màu' },
  hotel: { icon: '🏨', name: 'Ông trùm khách sạn', desc: 'Xây được Khách sạn' },
  tycoon: { icon: '💎', name: 'Đại gia Sài Gòn', desc: 'Có 3.000tr tiền mặt' },
  bigRent: { icon: '🧛', name: 'Chủ nhà khó tính', desc: 'Thu một lần tiền thuê từ 500tr' },
  ouch: { icon: '🔥', name: 'Cháy túi', desc: 'Trả một lần tiền thuê từ 500tr' },
  jailbird: { icon: '🚔', name: 'Tù nhân gương mẫu', desc: 'Vào tù 3 lần' },
  bigHand: { icon: '🎲', name: 'Tay to', desc: 'Tung ra đôi 2 lần liền' },
  betKing: { icon: '🃏', name: 'Thánh Tài Xỉu', desc: 'Thắng Tài Xỉu 3 lần liền' },
  potHunter: { icon: '💰', name: 'Thợ săn hũ', desc: 'Nổ hũ được từ 100tr' },
  pawnshop: { icon: '💼', name: 'Chủ tiệm cầm đồ', desc: 'Cho bạn bè vay tiền' },
  ruthless: { icon: '🏚️', name: 'Siết nợ không thương tiếc', desc: 'Lấy đất của con nợ' },
  generous: { icon: '🎁', name: 'Mạnh thường quân', desc: 'Tặng bạn bè tổng cộng 300tr' },
  festivalBoss: { icon: '🎉', name: 'Ông bầu lễ hội', desc: 'Mua gói Lễ hội x4' },
  thief: { icon: '🦹', name: 'Siêu trộm', desc: 'Vòng quay cho lấy tiền người giàu nhất' },
  raider: { icon: '🔁', name: 'Cướp đất', desc: 'Mua lại đất của người khác' },
};

module.exports = { TILES, GROUPS, CHANCE, CHEST, ZODIAC, LEVELS, EVENTS, WHEEL, FEST_PACKS, BADGES };
