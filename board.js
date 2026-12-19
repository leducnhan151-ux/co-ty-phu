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

// rent[0..5] theo bảng; rent[6..9]: mỗi tầng khách sạn thêm +30% tiền thuê khách sạn
const P = (name, group, price, houseCost, rent) => ({ type: 'property', name, group, price, houseCost,
  rent: [...rent, ...[1, 2, 3, 4].map(k => Math.round(rent[5] * (1 + 0.3 * k) / 10) * 10)] });
const A = (name) => ({ type: 'airport', name, price: 200 });   // bến xe
const U = (name, kind) => ({ type: 'utility', name, kind, price: 150 });   // công ty điện/nước/gas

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
  U('Công ty Điện lực', 'power'),                                        // 12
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
  U('Công ty Cấp nước', 'water'),                                        // 28
  P('Hoàng Văn Thụ', 'yellow', 280, 150, [24, 120, 360, 850, 1025, 1200]), // 29
  { type: 'gotojail', name: 'Vào tù' },                                  // 30
  P('Cộng Hòa', 'green', 300, 200, [26, 130, 390, 900, 1100, 1275]),     // 31
  P('Nguyễn Kiệm', 'green', 300, 200, [26, 130, 390, 900, 1100, 1275]),  // 32
  { type: 'chest', name: 'Khí vận' },                                    // 33
  P('Quang Trung', 'green', 320, 200, [28, 150, 450, 1000, 1200, 1400]), // 34
  A('Bến xe Miền Đông'),                                                 // 35
  { type: 'chance', name: 'Cơ hội' },                                    // 36
  P('Lũy Bán Bích', 'darkblue', 350, 200, [35, 175, 500, 1100, 1300, 1500]), // 37
  U('Nhà máy Gas', 'gas'),                                               // 38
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
  { icon: '🌋', text: 'ĐỘNG ĐẤT! Bàn cờ nghiêng, quân của mọi người trượt 1–3 ô (ô mới tới không tính gì).', kind: 'quake' },
  { icon: '🎉', text: 'Đi dự Lễ hội. Đi ngang Bắt đầu nhận 200tr.', kind: 'moveTo', pos: 20 },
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
  { icon: '🌋', text: 'ĐỘNG ĐẤT! Bàn cờ nghiêng, quân của mọi người trượt 1–3 ô (ô mới tới không tính gì).', kind: 'quake' },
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
const LEVELS = ['Đất trống', 'Nhà cấp 4', 'Nhà phố', 'Biệt thự', 'Cao ốc', 'Khách sạn',
  'Khách sạn +1 tầng', 'Khách sạn +2 tầng', 'Khách sạn +3 tầng', 'Khách sạn +4 tầng'];
const HOTEL = 5;              // cấp Khách sạn
const TOWER_ROUND = 100;      // từ vòng này khách sạn được nâng thêm tối đa 4 tầng (cấp 6-9)
const PLEDGE_ROUND = 80;
// Nâng cấp bến xe (cần sở hữu từ 2 bến): tên cấp, giá nâng lên từng cấp, hệ số tiền thuê
const BUS_LEVELS = ['Bến xe', 'Bến xe liên tỉnh', 'Bến xe khách VIP', 'Trung tâm vận tải'];
const BUS_COST = [0, 100, 150, 200];
const BUS_MULT = [1, 1.5, 2, 3];
// Công ty Điện/Nước: có đủ 2 công ty thì dừng ở công ty của mình được nâng 1 cấp
const UTIL_LEVELS = ['Công ty', 'Nhà máy', 'Tổng công ty', 'Tập đoàn'];
const UTIL_COST = [0, 100, 150, 200];
const UTIL_MULT = [1, 2, 4, 8];      // từ vòng này vay ngân hàng phải cầm cố đất có giá trị >= số vay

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
// Người đòi nợ thuê: đi theo con nợ, cuối mỗi vòng tự thu 10% tổng nợ.
// lines: câu đòi nợ khi con nợ mua đất, xây nhà hoặc nhận tiền (chỉ để vui)
// jail: câu chửi giọng Bắc khi con nợ bị bắt vào tù; whine: than vãn khi đứng chờ ngoài tù
const COLLECTORS = [
  { key: 'ba', icon: '👨‍🦲', name: 'Anh Ba Đầu Trọc',
    shows: [
      { name: 'Bẻ khớp tay', line: 'Rắc… rắc… Thấy cái tay tui chưa? Trả tiền lẹ đi!' },
      { name: 'Xé áo khoe xăm', line: 'Nhìn kỹ hình xăm nè: chữ NỢ đó, xăm vì cưng đó!' },
      { name: 'Gọi đàn em', line: 'Tụi bây đâu, ra đây đứng với anh coi!' },
      { name: 'Xe độ vòng quanh bàn', line: 'Bin bin! Cả Sài Gòn biết cưng nợ tui rồi nha!' },
    ],
    lines: ['Mua nhà đẹp ghê ta, vậy chừng nào trả tui?', 'Có tiền xây nhà mà không có tiền trả nợ hả?', 'Tui đứng đây hoài nha, đừng có giả bộ không thấy!', 'Tiền vô túi rồi thì móc ra trả tui liền!'],
    jail: ['Ối giời ơi, nợ chưa trả đã vào bóc lịch, thế tôi đòi ai bây giờ!', 'Đi tù cũng phải trả nợ nhé, đừng tưởng trốn được tôi!', 'Thôi xong, ông đứng đây canh cửa trại giam cho mà xem!'],
    whine: ['Đứng ngoài cổng trại giam muỗi đốt khắp người, khổ thân tôi chưa!', 'Bao giờ mới ra hả giời, tôi còn đi đòi nhà khác nữa!'] },
  { key: 'tu', icon: '🙎‍♀️', name: 'Cô Tư Bán Cá',
    shows: [
      { name: 'Bắc loa la làng', line: 'Alô alô! Bà con ra coi người ăn quỵt nè!' },
      { name: 'Ném cá', line: 'Cho con cá ươn nè, nợ thì cũng ươn y chang!' },
      { name: 'Bày sạp cá trước cửa', line: 'Nợ tươi đây bà con ơi, ai mua nợ hông!' },
      { name: 'Livestream bóc phốt', line: 'Cả nhà ơi thả tim giùm em, bóc phốt người quỵt nợ nè!' },
    ],
    lines: ['Bà con ơi coi nè, nợ chưa trả mà xây khách sạn kìa!', 'Tiền đâu mà mua đất dữ vậy? Trả tui trước đi!', 'Cá tui ươn hết rồi nè, trả tiền lẹ lên!', 'Nhận tiền rồi đó nha, tui thấy hết rồi đó nha!'],
    jail: ['Thôi xong, mất cả chì lẫn chài rồi các bác ơi!', 'Nợ ngập đầu còn vào tù ngồi, đúng là cái loại ăn quỵt!', 'Các bác xem này, vào tù để trốn nợ đấy!'],
    whine: ['Đứng chờ cả buổi, cá ở nhà thối hết rồi đây này!', 'Ra nhanh lên mà trả tiền, bà không đứng mãi được đâu!'] },
  { key: 'sau', icon: '👵', name: 'Bà Sáu Cho Vay',
    shows: [
      { name: 'Bấm đốt ngón tay tính lãi', line: 'Tháng này lãi, tháng sau lãi của lãi… chậc chậc.' },
      { name: 'Gõ dép tổ ong', line: 'Bà gõ cho tỉnh nè, nhớ ra chưa con?' },
      { name: 'Đạp xe chở bàn tính', line: 'Lạch cạch lạch cạch, lãi lên vù vù nè con ơi!' },
      { name: 'Ăn vạ cùng hội hàng xóm', line: 'Trời ơi bà con ơi, nó quỵt tiền bà già này!' },
    ],
    lines: ['Lãi mẹ đẻ lãi con rồi đó nghen cưng.', 'Ăn sung mặc sướng vậy mà quên bà Sáu rồi hả?', 'Bà già rồi, đừng để bà đạp xe theo hoài nghen!', 'Có tiền thì nhớ phần bà Sáu nghen con.'],
    jail: ['Vào đấy ăn cơm tù cho no, ra là trả bà ngay nhé!', 'Giời đất ơi, cho vay xong nó đi tù, bà đòi ai bây giờ!', 'Đã nghèo còn mắc cái eo, đi tù nữa thì chết!'],
    whine: ['Bà ngồi ngoài cổng tù đan len chờ đấy, đừng hòng trốn!', 'Già cả rồi còn phải đứng canh trại giam, khổ thân bà!'] },
  { key: 'bi', icon: '🧒', name: 'Bé Bi',
    shows: [
      { name: 'Dậm chân phồng má', line: 'Hứ! Hứ! Trả tiền đi mà!' },
      { name: 'Lăn đùng ra khóc', line: 'Oa oa oa! Chú không trả là con khóc tới sáng luôn!' },
      { name: 'Gọi mẹ tới', line: 'Mẹ ơiii! Chú này nè mẹ!' },
      { name: 'Cả họ kéo tới', line: 'Ông bà bố mẹ ơi, ra đây hết đi!' },
    ],
    lines: ['Mẹ con biểu đòi tiền nè, trả lẹ đi không con khóc á!', 'Chú mua nhà rồi kìa, mẹ con nói chú còn nợ mà!', 'Con đứng đây tới chiều luôn á, trả tiền đi chú!', 'Chú có tiền rồi kìa, đưa con mang về cho mẹ đi!'],
    jail: ['Huhu, mẹ ơi chú ấy đi tù rồi, con về kiểu gì đây!', 'Chú hư quá, mẹ cháu bảo chú phải trả tiền cơ!', 'Oa oa, chú vào tù thì ai trả tiền kẹo cho cháu!'],
    whine: ['Cháu đói rồi, chú ra nhanh lên để cháu còn về ăn cơm!', 'Mẹ ơi, chú ấy chưa ra tù, cháu đứng mỏi chân quá!'] },
];

// Giá các mức diễn: Lố, Rất lố, Siêu lố, Cực kỳ lố (tiền vào hũ chung)
const SHOW_LEVELS = [
  { name: 'Lố', price: 10 },
  { name: 'Rất lố', price: 20 },
  { name: 'Siêu lố', price: 50 },
  { name: 'Cực kỳ lố', price: 80 },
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
  betKing: { icon: '🃏', name: 'Thần bài', desc: 'Thắng Xì dách 3 lần liền' },
  potHunter: { icon: '💰', name: 'Thợ săn hũ', desc: 'Nổ hũ được từ 100tr' },
  pawnshop: { icon: '💼', name: 'Chủ tiệm cầm đồ', desc: 'Cho bạn bè vay tiền' },
  ruthless: { icon: '🏚️', name: 'Siết nợ không thương tiếc', desc: 'Lấy đất của con nợ' },
  generous: { icon: '🎁', name: 'Mạnh thường quân', desc: 'Tặng bạn bè tổng cộng 300tr' },
  thief: { icon: '🦹', name: 'Siêu trộm', desc: 'Vòng quay cho lấy tiền người giàu nhất' },
  raider: { icon: '🔁', name: 'Cướp đất', desc: 'Mua lại đất của người khác' },
};

// ---------- Bàn nhiều ô (40/60/80/100) ----------
// Bàn lớn giữ nguyên 22 con đường của bàn 40 và chèn thêm nhóm màu mới (giá nội suy giữa các nhóm cũ).
// 4 góc luôn ở 0, N/4, N/2, 3N/4. Ô đặc biệt rải đều; tiền khởi đầu & tiền qua Bắt đầu tăng theo cỡ bàn.
const NEW_GROUPS = [   // [khoá, tên, màu, [giá 2 đường đầu, giá đường thứ 3], tên đường]; bàn 60 dùng 4 nhóm đầu, bàn 80 dùng 7, bàn 100 dùng cả 12
  ['purple', 'Tím', '#9c27b0', [125, 130], ['Pasteur', 'Nam Kỳ Khởi Nghĩa', 'Điện Biên Phủ']],
  ['teal', 'Xanh ngọc', '#00a99d', [205, 210], ['Cách Mạng Tháng Tám', 'Lý Thường Kiệt', 'Ba Tháng Hai']],
  ['maroon', 'Đỏ đô', '#7b1f3a', [285, 290], ['Trần Hưng Đạo', 'Võ Văn Kiệt', 'Nguyễn Thị Minh Khai']],
  ['indigo', 'Tím than', '#4a148c', [330, 335], ['Đồng Khởi', 'Lê Thánh Tôn', 'Tôn Đức Thắng']],
  ['grey', 'Xám', '#78909c', [80, 90], ['Âu Cơ', 'Lạc Long Quân', 'Thành Thái']],
  ['coral', 'San hô', '#ff7f6e', [165, 170], ['Nguyễn Văn Cừ', 'Hồng Bàng', 'Kinh Dương Vương']],
  ['lime', 'Xanh chanh', '#9ccc3c', [245, 250], ['Phan Xích Long', 'Phan Đăng Lưu', 'Lê Văn Sỹ']],
  ['bronze', 'Đồng', '#a0712b', [130, 135], ['Tô Hiến Thành', 'Sư Vạn Hạnh', 'Ngô Gia Tự']],
  ['olive', 'Xanh rêu', '#5d7a2e', [210, 215], ['Nguyễn Văn Linh', 'Nguyễn Oanh', 'Phan Văn Trị']],
  ['sky', 'Xanh biển', '#0288d1', [250, 255], ['Xô Viết Nghệ Tĩnh', 'Bạch Đằng', 'Nguyễn Văn Trỗi']],
  ['cream', 'Kem', '#e0cfa8', [290, 295], ['Nguyễn Đình Chiểu', 'Bà Huyện Thanh Quan', 'Trần Quốc Thảo']],
  ['gold', 'Vàng kim', '#c9a227', [340, 345], ['Hàm Nghi', 'Mai Chí Thọ', 'Thảo Điền']],
];
NEW_GROUPS.forEach(([k, name, color]) => { GROUPS[k] = { name, color }; });
const EXTRA_BUS = ['Bến xe An Sương', 'Bến xe Ngã Tư Ga', 'Bến xe Văn Thánh', 'Bến xe Quận 8'];
const EXTRA_UTIL = [['Điện lực Thủ Đức', 'power'], ['Cấp nước Chợ Lớn', 'water'], ['Gas Phú Mỹ', 'gas']];
// Bàn 60: một vòng. Bàn 80/100: hai vòng lồng nhau (vòng ngoài 40/60 + vòng trong 40).
// Mỗi vòng: số nhóm mới, số ô đặc biệt (không kể 4 góc); bến xe ở giữa mỗi cạnh.
const RING_PLAN = {
  60: [{ len: 60, groups: [0, 4], util: 4, tax: 2, chance: 6, chest: 6 }],
  80: [{ len: 40, base: true }, { len: 40, groups: [0, 7], util: 2, tax: 3, chance: 3, chest: 3 }],
  100: [{ len: 60, groups: [0, 4], util: 4, tax: 2, chance: 6, chest: 6 }, { len: 40, groups: [4, 12], util: 2, tax: 2, chance: 2, chest: 2 }],
};
const BOARD_MONEY = { 40: [1500, 200], 60: [1800, 250], 80: [1800, 200], 100: [2100, 250] };
const BOARD_SIZES = [40, 60, 80, 100];
// 4 góc vòng trong: Bắt đầu riêng (cũng nhận lương), 2 ô nghỉ, Lễ hội
const INNER_CORNERS = [
  { type: 'start', name: 'Bắt đầu vòng trong', inner: true },
  { type: 'rest', name: 'Công viên Tao Đàn' },
  { type: 'festival', name: 'Lễ hội Phố đi bộ', inner: true },
  { type: 'rest', name: 'Thảo Cầm Viên' },
];

// Nội suy tiền thuê theo giá đất từ các đường của bàn 40
function rentByPrice(price) {
  const rows = TILES.filter(t => t.type === 'property').map(t => [t.price, t.rent.slice(0, 6)]).sort((a, b) => a[0] - b[0]);
  let lo = rows[0], hi = rows[rows.length - 1];
  for (let k = 0; k < rows.length - 1; k++) if (price >= rows[k][0] && price <= rows[k + 1][0]) { lo = rows[k]; hi = rows[k + 1]; break; }
  const f = hi[0] === lo[0] ? 0 : (price - lo[0]) / (hi[0] - lo[0]);
  return lo[1].map((v, j) => Math.max(2, Math.round((v + (hi[1][j] - v) * f) / (j ? 10 : 2)) * (j ? 10 : 2)));
}
function houseCostByPrice(price) { return price < 100 ? 50 : price < 200 ? 100 : price < 300 ? 150 : 200; }

// Sinh một vòng len ô: đất xếp giá tăng dần, bến xe giữa mỗi cạnh, ô đặc biệt rải đều
function makeRing(len, props, plan, corners, busNames, utilDefs) {
  const q = len / 4, slots = [], busAt = new Set();
  for (let k = 0; k < len; k++) if (k % q) slots.push(k);
  for (let side = 0; side < 4; side++) busAt.add(side * q + Math.round(q / 2));
  const rest = slots.filter(k => !busAt.has(k));
  const pool = { chance: plan.chance, chest: plan.chest, tax: plan.tax, util: plan.util };
  const total = Object.values(pool).reduce((a, b) => a + b, 0), kinds = [];
  const acc = { chance: 0.5, chest: 0.2, tax: 0.8, util: 0.35 };   // trộn đều các loại (kiểu Bresenham)
  for (let n = 0; n < total; n++) {
    Object.keys(pool).forEach(k => { acc[k] += pool[k] / total; });
    const k = Object.keys(pool).filter(x => pool[x] > 0).sort((a, b) => acc[b] - acc[a])[0];
    acc[k] -= 1; pool[k]--; kinds.push(k);
  }
  const step = rest.length / total, specialAt = new Map();
  kinds.forEach((k, n) => specialAt.set(rest[Math.min(rest.length - 1, Math.floor(step * n + step * 0.4))], k));
  let bus = 0, util = 0, tax = 0, pi = 0;
  const tiles = Array.from({ length: len }, (_, k) => {
    if (k % q === 0) return corners[k / q];
    if (busAt.has(k)) return A(busNames[bus++]);
    const sp = specialAt.get(k);
    if (sp === 'chance') return { type: 'chance', name: 'Cơ hội' };
    if (sp === 'chest') return { type: 'chest', name: 'Khí vận' };
    if (sp === 'tax') return (tax++ % 2) ? { type: 'tax', name: 'Thuế tài sản', amount: 150 } : { type: 'tax', name: 'Thuế thu nhập', amount: 200 };
    if (sp === 'util') { const [n, kind] = utilDefs[util++]; return U(n, kind); }
    return props[pi++];
  });
  if (pi !== props.length) throw new Error(`Vòng ${len}: dư/thiếu ô đất (${pi}/${props.length})`);
  return tiles;
}

const newGroupTiles = ([a, b]) => NEW_GROUPS.slice(a, b).map(([key, , , [p1, p3], names]) => ({ key, price: (2 * p1 + p3) / 3,
  tiles: names.map((n, j) => { const pr = j === 2 ? p3 : p1; return P(n, key, pr, houseCostByPrice(pr), rentByPrice(pr)); }) }));
const byPrice = gs => gs.sort((a, b) => a.price - b.price).flatMap(g => g.tiles);

const boardCache = {};
// Trả về { size, tiles, rings: [{start, len}], links: {ô bến xe: ô bến xe cặp ở vòng kia}, groups, startMoney, go }
function makeBoard(size) {
  size = BOARD_SIZES.includes(Number(size)) ? Number(size) : 40;
  if (boardCache[size]) return boardCache[size];
  let tiles = [];
  const rings = [], links = {};
  if (size === 40) { tiles = TILES; rings.push({ start: 0, len: 40 }); }
  else {
    const buses = ['Bến xe Cần Giuộc', 'Bến xe Miền Tây', 'Bến xe Chợ Lớn', 'Bến xe Miền Đông', ...EXTRA_BUS];
    const utils = [['Công ty Điện lực', 'power'], ['Công ty Cấp nước', 'water'], ['Nhà máy Gas', 'gas'], ...EXTRA_UTIL];
    let bi = 0, ui = 0;
    RING_PLAN[size].forEach((rp, r) => {
      let ring;
      if (rp.base) { ring = TILES; bi += 4; ui += 3; }
      else {
        const old = r === 0 ? Object.keys(GROUPS).filter(k => TILES.some(t => t.group === k)).map(k => {
          const ts = TILES.filter(t => t.group === k); return { key: k, price: ts.reduce((a, t) => a + t.price, 0) / ts.length, tiles: ts };
        }) : [];
        const corners = r === 0 ? [TILES[0], TILES[10], TILES[20], TILES[30]] : INNER_CORNERS;
        ring = makeRing(rp.len, byPrice([...old, ...newGroupTiles(rp.groups)]), rp, corners, buses.slice(bi, bi + 4), utils.slice(ui, ui + rp.util));
        bi += 4; ui += rp.util;
      }
      rings.push({ start: tiles.length, len: rp.len });
      tiles = tiles.concat(ring);
    });
    // nối bến xe từng cạnh của vòng ngoài với bến xe cùng cạnh của vòng trong
    if (rings.length > 1) {
      const busOf = R => tiles.map((t, i) => i).filter(i => i >= R.start && i < R.start + R.len && tiles[i].type === 'airport');
      const o = busOf(rings[0]), n = busOf(rings[1]);
      o.forEach((i, k) => { links[i] = n[k]; links[n[k]] = i; });
    }
  }
  if (tiles.length !== size) throw new Error(`Bàn ${size}: ${tiles.length} ô`);
  const groups = {};
  tiles.forEach(t => { if (t.type === 'property') groups[t.group] = GROUPS[t.group]; });
  const [startMoney, go] = BOARD_MONEY[size];
  return (boardCache[size] = { size, tiles, rings, links, groups, startMoney, go });
}

module.exports = { makeBoard, BOARD_SIZES, TILES, GROUPS, CHANCE, CHEST, ZODIAC, LEVELS, HOTEL, TOWER_ROUND, PLEDGE_ROUND, BUS_LEVELS, BUS_COST, BUS_MULT, UTIL_LEVELS, UTIL_COST, UTIL_MULT, EVENTS, WHEEL, BADGES, COLLECTORS, SHOW_LEVELS };
