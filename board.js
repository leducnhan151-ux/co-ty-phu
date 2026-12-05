'use strict';
// Bản đồ Việt Nam - 40 ô. Đơn vị tiền: triệu (tr).

const GROUPS = {
  brown:     { name: 'Tây Bắc',      color: '#8d5524' },
  lightblue: { name: 'Đông Bắc',     color: '#7fd3f5' },
  pink:      { name: 'Bắc Trung Bộ', color: '#e05fa8' },
  orange:    { name: 'Miền Trung',   color: '#f39c12' },
  red:       { name: 'Duyên hải',    color: '#e53935' },
  yellow:    { name: 'Biển đảo',     color: '#f7d417' },
  green:     { name: 'Đô thị biển',  color: '#2e9d4a' },
  darkblue:  { name: 'Thủ phủ',      color: '#1f4fb5' },
};

const P = (name, group, price, houseCost, rent) => ({ type: 'property', name, group, price, houseCost, rent });
const A = (name) => ({ type: 'airport', name, price: 200 });
const U = (name) => ({ type: 'utility', name, price: 150 });

const TILES = [
  { type: 'start', name: 'Xuất phát' },                                  // 0
  P('Hà Giang', 'brown', 60, 50, [2, 10, 30, 90, 160, 250]),             // 1
  { type: 'chest', name: 'Khí vận' },                                    // 2
  P('Cao Bằng', 'brown', 60, 50, [4, 20, 60, 180, 320, 450]),            // 3
  { type: 'tax', name: 'Thuế thu nhập', amount: 200 },                   // 4
  A('Sân bay Nội Bài'),                                                  // 5
  P('Lạng Sơn', 'lightblue', 100, 50, [6, 30, 90, 270, 400, 550]),       // 6
  { type: 'chance', name: 'Cơ hội' },                                    // 7
  P('Sa Pa', 'lightblue', 100, 50, [6, 30, 90, 270, 400, 550]),          // 8
  P('Điện Biên', 'lightblue', 120, 50, [8, 40, 100, 300, 450, 600]),     // 9
  { type: 'jail', name: 'Nhà tù / Thăm tù' },                            // 10
  P('Thanh Hóa', 'pink', 140, 100, [10, 50, 150, 450, 625, 750]),        // 11
  U('Nhà máy điện'),                                                     // 12
  P('Ninh Bình', 'pink', 140, 100, [10, 50, 150, 450, 625, 750]),        // 13
  P('Vinh', 'pink', 160, 100, [12, 60, 180, 500, 700, 900]),             // 14
  A('Sân bay Phú Bài'),                                                  // 15
  P('Quảng Bình', 'orange', 180, 100, [14, 70, 200, 550, 750, 950]),     // 16
  { type: 'chest', name: 'Khí vận' },                                    // 17
  P('Huế', 'orange', 180, 100, [14, 70, 200, 550, 750, 950]),            // 18
  P('Quy Nhơn', 'orange', 200, 100, [16, 80, 220, 600, 800, 1000]),      // 19
  { type: 'festival', name: 'Lễ hội' },                                  // 20
  P('Hội An', 'red', 220, 150, [18, 90, 250, 700, 875, 1050]),           // 21
  { type: 'chance', name: 'Cơ hội' },                                    // 22
  P('Cần Thơ', 'red', 220, 150, [18, 90, 250, 700, 875, 1050]),          // 23
  P('Đà Lạt', 'red', 240, 150, [20, 100, 300, 750, 925, 1100]),          // 24
  A('Sân bay Cam Ranh'),                                                 // 25
  P('Nha Trang', 'yellow', 260, 150, [22, 110, 330, 800, 975, 1150]),    // 26
  P('Phú Quốc', 'yellow', 260, 150, [22, 110, 330, 800, 975, 1150]),     // 27
  U('Nhà máy nước'),                                                     // 28
  P('Vũng Tàu', 'yellow', 280, 150, [24, 120, 360, 850, 1025, 1200]),    // 29
  { type: 'gotojail', name: 'Vào tù' },                                  // 30
  P('Hải Phòng', 'green', 300, 200, [26, 130, 390, 900, 1100, 1275]),    // 31
  P('Hạ Long', 'green', 300, 200, [26, 130, 390, 900, 1100, 1275]),      // 32
  { type: 'chest', name: 'Khí vận' },                                    // 33
  P('Đà Nẵng', 'green', 320, 200, [28, 150, 450, 1000, 1200, 1400]),     // 34
  A('Sân bay Tân Sơn Nhất'),                                             // 35
  { type: 'chance', name: 'Cơ hội' },                                    // 36
  P('Hà Nội', 'darkblue', 350, 200, [35, 175, 500, 1100, 1300, 1500]),   // 37
  { type: 'travel', name: 'Du lịch' },                                   // 38
  P('TP. Hồ Chí Minh', 'darkblue', 400, 200, [50, 200, 600, 1400, 1700, 2000]), // 39
];

const CHANCE = [
  { text: 'Về thẳng ô Xuất phát, nhận 200tr.', kind: 'moveTo', pos: 0 },
  { text: 'Bay ra Hà Nội công tác.', kind: 'moveTo', pos: 37 },
  { text: 'Đi nghỉ mát ở Đà Lạt.', kind: 'moveTo', pos: 24 },
  { text: 'Đi du lịch Huế.', kind: 'moveTo', pos: 18 },
  { text: 'Ra sân bay gần nhất.', kind: 'nearestAirport' },
  { text: 'Đi nhầm đường, lùi lại 3 ô.', kind: 'moveBy', n: -3 },
  { text: 'Vi phạm giao thông nghiêm trọng! Vào tù.', kind: 'jail' },
  { text: 'Nhận cổ tức cổ phiếu 50tr.', kind: 'money', amount: 50 },
  { text: 'Thẻ RA TÙ MIỄN PHÍ (giữ lại để dùng).', kind: 'jailCard' },
  { text: 'Sửa chữa nhà cửa: 25tr mỗi nhà, 100tr mỗi khách sạn.', kind: 'repairs', house: 25, hotel: 100 },
  { text: 'Chạy quá tốc độ, nộp phạt 15tr.', kind: 'money', amount: -15 },
  { text: 'Được bầu làm trưởng nhóm, trả mỗi người 50tr.', kind: 'payEach', amount: 50 },
  { text: 'Khoản đầu tư đáo hạn, nhận 150tr.', kind: 'money', amount: 150 },
];

const CHEST = [
  { text: 'Về thẳng ô Xuất phát, nhận 200tr.', kind: 'moveTo', pos: 0 },
  { text: 'Ngân hàng chuyển nhầm cho bạn 200tr.', kind: 'money', amount: 200 },
  { text: 'Đi khám bệnh, trả viện phí 100tr.', kind: 'money', amount: -100 },
  { text: 'Đóng học phí 50tr.', kind: 'money', amount: -50 },
  { text: 'Bán cổ phiếu được 50tr.', kind: 'money', amount: 50 },
  { text: 'Thẻ RA TÙ MIỄN PHÍ (giữ lại để dùng).', kind: 'jailCard' },
  { text: 'Trốn thuế bị phát hiện! Vào tù.', kind: 'jail' },
  { text: 'Sinh nhật bạn! Mỗi người mừng bạn 10tr.', kind: 'collectEach', amount: 10 },
  { text: 'Được hoàn thuế 20tr.', kind: 'money', amount: 20 },
  { text: 'Thưởng Tết 100tr.', kind: 'money', amount: 100 },
  { text: 'Sửa đường trước nhà: 40tr mỗi nhà, 115tr mỗi khách sạn.', kind: 'repairs', house: 40, hotel: 115 },
  { text: 'Đạt giải nhì cuộc thi nấu phở, nhận 10tr.', kind: 'money', amount: 10 },
  { text: 'Nhận thừa kế 100tr.', kind: 'money', amount: 100 },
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
  { key: 'storm', icon: '🌀', name: 'Bão miền Trung', text: 'Tiền thuê nhóm Bắc Trung Bộ và Miền Trung giảm một nửa trong vòng này.' },
  { key: 'boom', icon: '📈', name: 'Sốt đất', text: 'Tiền thuê nhóm {group} tăng 50% trong vòng này.' },
  { key: 'tight', icon: '🏦', name: 'Ngân hàng thắt chặt', text: 'Lãi vay tăng lên 20% trong vòng này.' },
  { key: 'tourism', icon: '✈️', name: 'Mùa du lịch', text: 'Tiền thuê sân bay gấp đôi trong vòng này.' },
  { key: 'cheapBuild', icon: '🧱', name: 'Vật liệu giảm giá', text: 'Chi phí xây dựng giảm 50% trong vòng này.' },
  { key: 'tax', icon: '🧾', name: 'Thanh tra thuế', text: 'Mỗi người nộp 50tr tiền thuế.' },
  { key: 'charity', icon: '🤝', name: 'Lá lành đùm lá rách', text: 'Người nhiều tiền mặt nhất tặng 100tr cho người ít tiền nhất.' },
];

module.exports = { TILES, GROUPS, CHANCE, CHEST, ZODIAC, LEVELS, EVENTS };
