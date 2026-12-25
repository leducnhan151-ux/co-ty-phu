# 🇻🇳 Cờ Tỷ Phú Việt Nam (chơi online)

Game cờ tỷ phú với bản đồ các con đường Sài Gòn, giao diện kiểu bàn cờ giấy in (thẻ Cơ hội đỏ, Khí vận vàng, tiền giấy nhiều mệnh giá), chơi qua trình duyệt cho 2–5 người (thiết kế cho 3 người).

## Chạy thử trên máy

Cần cài [Node.js](https://nodejs.org) phiên bản 18 trở lên.

```bash
npm install
npm start
```

Mở `http://localhost:3000`. Bạn bè chỉ vào được nếu cùng mạng Wi-Fi, qua địa chỉ `http://<IP-máy-bạn>:3000`.
Để chơi qua internet, hãy đưa game lên mạng theo hướng dẫn dưới đây.

## Đưa lên mạng miễn phí (Render)

1. Đưa thư mục này lên một repository GitHub.
2. Vào https://render.com → **New → Web Service** → chọn repository đó.
3. Điền: Build Command `npm install`, Start Command `npm start`, Instance Type **Free**.
4. Bấm Deploy. Render sẽ cho bạn một link dạng `https://ten-game.onrender.com`. Gửi link đó cho bạn bè.

Gói miễn phí của Render sẽ "ngủ" khi không có người dùng. Lần mở đầu tiên có thể mất khoảng 30–60 giây.
Khi server khởi động lại, các ván đang chơi sẽ mất.

### Máy chủ khởi động lại thì ván vẫn còn

Máy của mỗi người chơi giữ một bản lưu đã mã hoá, cập nhật khoảng 1,5 giây một lần. Khi máy chủ cập nhật hoặc "ngủ" rồi bật lại, trang tự nối lại và máy chủ dựng lại ván từ bản mới nhất. Ván tạm dừng tới khi mọi người vào lại, tối đa 20 giây. Bản lưu dùng được 3 ngày.

Khoá mã hoá lấy từ `RENDER_SERVICE_ID`. Muốn dùng khoá riêng thì đặt biến môi trường `SAVE_KEY` (chuỗi dài, ngẫu nhiên). Đổi khoá thì các bản lưu cũ hết dùng được. Chạy trên máy nhà thì khoá nằm trong tệp `.savekey`.

## Cách chơi

1. Một người bấm **Tạo phòng** rồi bấm **Sao chép link mời** và gửi cho 2 người còn lại.
2. Hai người kia mở link, nhập tên, bấm **Vào phòng**.
3. Chủ phòng (👑) bấm **Bắt đầu ván**. Thứ tự đi được chọn ngẫu nhiên.
4. Bấm vào một ô bất kỳ trên bàn cờ để xem chi tiết, xây nhà, bán nhà hoặc thế chấp.
5. Nếu lỡ tải lại trang hay mất mạng, chỉ cần mở lại link là vào lại đúng ván.
6. Hết ván, chủ phòng bấm **🔄 Ván mới** để cả nhóm về lại phòng chờ (giữ nguyên mã phòng, con giáp và luật; có thể đổi luật, thêm người rồi bấm Bắt đầu).

## Tính năng

- **Bàn cờ 3D** (Three.js): kéo để xoay, cuộn/chụm để phóng to, nút 🎥 để về góc nhìn ban đầu. Quân cờ nhảy từng ô, xúc xắc 3D lăn thật, nhà mọc lên theo cấp. Ô đã mua có viền màu chủ và **tên chủ nhà** (kèm emoji con giáp) ghi trên dải màu đầu ô, nhìn toàn bàn là biết ai sở hữu gì.
- **Màn đầu vào 3D:** nền là bàn cờ 60 ô thật xoay chậm, con giáp dạo quanh bàn; có nút ⚡ Luật nhanh 30 giây. Điện thoại vẽ khoảng 30 khung hình/giây cho nhẹ máy.
- **📲 Cài như app:** nút ở màn đầu vào; game hiện biểu tượng con trâu ngoài màn hình chính và mở toàn màn hình (iPhone vẫn giữ thanh giờ). Không lưu tạm file game nên luôn chạy bản mới nhất.
- **🎵 YouTube chung:** ở phòng chờ hoặc trong ván, ai cũng dán được link để cả phòng xem cùng một đoạn. Mỗi người tắt riêng được ở máy mình; người mở hoặc chủ phòng tắt cho cả phòng.
- **12 con giáp:** mỗi người chọn 1 con ở phòng chờ, không ai trùng nhau. Quân cờ là tượng 3D kiểu đồ chơi cùng một nét vẽ "đầu to má hồng", mỗi con một món đồ (trâu đội nón lá, mèo cầm cà phê sữa đá, dê ôm bánh mì, gà quàng khăn rằn…); phòng chờ hiện đúng hình các tượng này, quay mặt theo hướng đi, đứng yên thì nhìn về phía người chơi và thở nhẹ.
- **Xây theo cấp:** Nhà cấp 4 → Nhà phố → Biệt thự → Cao ốc → Khách sạn; từ vòng 100 khách sạn được nâng thêm tối đa 4 tầng, mỗi lần nâng tầng phải trả lời đúng 1 câu hỏi (gói 60, 10 giây; sai thì không xây, không mất tiền, lượt sau thử lại). Cao ốc trở lên: có người dừng ở là cả tòa nhấp nháy, bắn pháo hoa, cư dân nhảy múa ăn mừng. Khách sạn 3D mỗi nhóm màu một kiểu: resort gỗ mái lá (Nâu), khách sạn biển có cây dừa (Xanh nhạt), boutique cửa vòm (Hồng), resort bậc thang (Cam), mái cong Á Đông (Đỏ), kiểu Pháp cổ mái vòm (Vàng), tháp xanh vườn treo (Xanh lá), cao ốc kính neon có sân trực thăng (Xanh đậm).
- **Tung xúc xắc kiểu bấm dừng:** bấm Tung thì xúc xắc quay (cả bàn đều thấy), bấm **⏹ Dừng** hoặc chờ 5 giây để ra kết quả. Kết quả do server bốc lúc dừng.
- **Thẻ lật 3D:** thẻ Cơ hội/Khí vận bay ra từ chồng thẻ giữa bàn, lật ngửa trước mặt, rồi hiện khung chữ để đọc.
- **Ngân hàng cho vay** (nút 🏦) và **vay tiền bạn bè** (nút 🤲).
- **Trao đổi** đất/tiền giữa người chơi (nút 🤝), **đấu giá** đất của mình, **tặng tiền** (nút 🎁), **biểu cảm nhanh** (😂😡😭💸👏🔥🙏😎).
- **Ô mới:** 🎉 Lễ hội (ô 20) và 🔥 Nhà máy Gas (ô 38, công ty thứ 3 cùng Điện lực và Cấp nước).
- **🏅 Huy hiệu thành tích** (16 loại, chỉ để khoe): Tậu đất đầu tiên, Địa chủ, Trùm khu phố, Ông trùm khách sạn, Đại gia Sài Gòn, Chủ nhà khó tính, Cháy túi, Tù nhân gương mẫu, Tay to, Thần bài, Thợ săn hũ, Chủ tiệm cầm đồ, Siết nợ không thương tiếc, Mạnh thường quân, Siêu trộm, Cướp đất. Hiện ở thẻ người chơi và bảng thống kê.
- **📣 Tin nóng:** biểu ngữ lớn giữa màn hình cho cả bàn khi có chuyện lớn (trả thuê từ 300tr, bị siết đất, bị mua lại đất, thắng/thua Xì dách từ 300tr hoặc ăn ×2 trở lên, phá sản, đạt huy hiệu), câu chữ đổi ngẫu nhiên.
- **🚨 Bị bắt vào tù:** còi hú, màn hình nhấp nháy đèn xanh đỏ, biểu ngữ "BỊ BẮT!" kèm tội danh, xe công an 3D chạy tới chở quân cờ tới cổng trại giam, quản giáo đẩy vào buồng rồi cửa đóng sầm.
- **🚔 Trại giam ở ô Tù:** buồng giam 3D có tường gạch, song sắt, cửa khóa đồng, đèn treo đung đưa, bảng hiệu "TRẠI GIAM" và bảng đen điểm danh vạch lượt 1/3, 2/3, 3/3. Ngoài mép bàn có tháp canh với đèn pha quét và đèn báo động, cùng hàng rào kẽm gai. Quản giáo đi tuần, thỉnh thoảng nhắc nhở. Tù nhân đội mũ sọc, đeo bảng số, chân kéo quả tạ xích; lúc rảnh thì lắc song sắt kêu oan (bị quản giáo thổi còi "Trật tự!"), thở dài nhớ nhà, ăn cơm tù hoặc lấy muỗng đục tường (lỗ to dần). Người ghé ô Thăm tù thì tới cửa sổ đưa cơm cho tù nhân. Ra tù mỗi cách một cảnh: tung đôi thì đào hầm chui ra ngoài hàng rào, quản giáo hô "Vượt ngục!"; nộp phạt thì tiền bay vào tay quản giáo rồi được mở cửa; thẻ ra tù thì giấy ân xá bay xuống; ở đủ 3 lượt thì cửa kẽo kẹt mở, bước ra than "3 lượt dài như 3 năm...".
- **🌦️ Hiệu ứng theo sự kiện vòng trên bàn 3D:** Tết (hoa mai, lì xì, lồng đèn), Triều cường (mưa, nước dâng ở nhóm Hồng/Cam), Sốt đất (mũi tên tăng ở nhóm sốt), Về quê (xe buýt chạy quanh bàn), Thanh tra thuế (giấy tờ bay), Ngân hàng thắt chặt (trời tối, mây xám), Vật liệu giảm giá (gạch rơi, cần cẩu).
- **🐼 Gấu trúc giữ hũ chung giữa bàn cờ:** gấu trúc trắng đen mũm mĩm ngồi trên núi châu báu chất từ cọc xu vàng bạc, cọc đôla, thỏi vàng, ngọc, ngọc trai; càng nhiều tiền núi càng cao, gấu càng béo. Mắt dõi theo người đang tới lượt. Hũ trống thì gấu xỉn màu, mếu, than đói. Có tiền bỏ vào thì há miệng đớp xu "MĂM MĂM", mắt thành $. 200tr trở lên nấc cụt, kêu đòi thêm xu; 500tr trở lên đội vương miện, ngủ khò, phì bong bóng mũi, chảy dãi, tia vàng và xu bay quanh. Nổ hũ: núi rung, "BÙMMM!" nổ tung bắn châu báu về người trúng, gấu văng lên rơi bịch, khóc huhu, ngơ ngác "Ủa... núi vàng đâu?" rồi hồi lại.
- **🏦 Tòa Ngân hàng Sài Gòn** đứng sau mép bàn cờ: cột đá, mái vòm vàng, đồng xu xoay, đèn rọi trời. Trước hạn trả vay 1 vòng, xe ngân hàng chở nhân viên tới gõ cửa nhắc nợ (chỉ để vui). Đến hạn, xe tới thu tiền; thiếu tiền thì xe cẩu tới niêm phong ô, nhấc nhà (hoặc sổ đỏ nếu đất trống) chở về ngân hàng.
- **🧾 Giấy niêm phong siết nợ:** mỗi lần bị siết (ngân hàng hoặc bạn siết), cả bàn thấy giấy niêm phong ghi rõ ô nào, cấp nhà, giá trị, nợ cần trả, thối lại hay còn thiếu. Ô bị siết nháy đỏ, dán băng "SIẾT NỢ"; bạn siết thì sổ đỏ bay từ ô sang quân của chủ nợ.
- **Âm thanh** cho từng hành động, **nhạc nền** (nút 🎵, mặc định tắt), **pháo hoa** khi thắng, hiệu ứng tiền bay, **camera theo quân cờ** (nút 📷).
- **Đồng hồ lượt** và **thống kê cuối ván** (nút 📊): bảng số liệu và các danh hiệu vui.

### Luật chủ phòng bật/tắt ở phòng chờ

| Luật | Mặc định |
|---|---|
| Số xúc xắc (1 hoặc 2) | 2 |
| 🏆 Thắng nhanh | Bật |
| 🧧 Sự kiện mỗi vòng | Bật |
| 🔁 Mua lại đất (giá gấp đôi) | Bật |
| 🔨 Cho phép chủ đất đem đất ra đấu giá | Bật |
| 🏛️ Từ vòng 40: không mua đất trống thì ngân hàng đem đấu giá | Bật |
| 🌪️ Thẻ tấn công trong bộ Cơ hội: Cúp điện, Bão | Bật |
| 🏁 Dừng đúng ô Bắt đầu: tung thêm hoặc nâng 1 nhà miễn phí | Bật |
| ⏭️ Đi xong tự kết thúc lượt sau 3 giây | Bật |
| 🏘️ Giới hạn số nhà (kho chung của ngân hàng) | Tắt |
| Giới hạn ván: 10/15/20/30 vòng hoặc 30/45/60/90 phút | Không giới hạn |
| Thời gian mỗi lượt: 30/60/90/120 giây | 60 giây |

## Luật đã cài

- **Bảng mua đất / nâng cấp:** dừng ở ô mua được thì hiện một bảng gồm các thẻ cấp nhà có hình 3D. Chọn thẻ để xem tiền thuê, tổng tiền và tiền mặt còn lại rồi bấm một nút: mua đất kèm xây luôn (tối đa Nhà phố), mua lại đất người khác, hoặc nâng 1 cấp đất của mình. Cấp chưa chọn được thì mờ và ghi lý do. Nhấn giữ nút 👁 để nhìn bàn cờ phía sau.
- **Chọn bàn cờ** (ở đầu phòng chờ, chủ phòng chọn): vòng ngoài luôn là bàn 40 ô chuẩn. Bàn 60 ô thêm **vòng trong** hình vuông 20 ô (6 ô mỗi cạnh tính cả góc), đi theo chiều kim đồng hồ, 4 góc là Cơ hội, Khí vận, Du lịch (bay tới ô bất kỳ), Thuế. Mỗi cửa có cổng vòm vàng, thảm xanh là lối vào, thảm đỏ là lối ra. **Sông Sài Gòn** nằm trong lòng vòng này, có ghe chạy quanh cù lao nơi gấu trúc giữ hũ ngồi (chỉ là trang trí).

  | Bàn | Vòng trong | Nhóm màu | Công ty | Tiền khởi đầu | Qua Bắt đầu |
  |---|---|---|---|---|---|
  | 40 ô | không có | 8 | 3 | 1.500tr | 200tr |
  | 60 ô | 20 ô, 4 cửa ở 4 bến xe giữa cạnh | 12 | 5 | 1.700tr | 200tr |

  **Vào:** dừng đúng bến xe giữa cạnh thì lượt sau quân tự đi vào vòng trong; tung đôi mà đi ngang bến thì rẽ vào luôn (đôi đó chưa cho ra). **Ra:** đổ đôi khi đang ở trong thì ra ở cửa tới, chưa tới cửa thì giữ quyền ra cho lượt sau. Không đổ đôi thì đi đủ 20 ô rồi ra lại bến đã vào. Vừa ra mà dừng đúng bến thì không vào lại. Chơi 1 xúc xắc thì không có đôi nên luôn đi đủ vòng. Ô vòng trong có đất nhóm màu mới (Tím, Xanh ngọc, Đỏ đô, Tím than), công ty, thuế, Cơ hội, Khí vận.
  Thuê bến xe/công ty tính theo tỉ lệ số đang sở hữu trên tổng số của bàn. Thẻ "đi tới ô" trỏ tới ô cùng tên trên bàn đang chơi.
- Chủ phòng chọn chơi **2 xúc xắc** hoặc **1 xúc xắc** ở phòng chờ.
- 2 xúc xắc: tung đôi được đi tiếp, tung đôi 3 lần liên tiếp thì vào tù.
- 1 xúc xắc: tung ra 6 được đi tiếp, ra 6 ba lần liên tiếp thì vào tù. Ở tù tung ra 6 thì được ra tù và tung thêm.
- Mua đất hoặc bỏ qua. Dừng ở đất người khác thì trả tiền thuê. Đất đang thế chấp không thu tiền.
- **Đấu giá:** trong lượt của mình (trước khi tung hoặc sau khi xong việc, nếu đang nợ thì lúc nào trong lượt cũng được), chủ đất bấm vào ô của mình, đặt giá sàn (tối thiểu 10tr) rồi đem ra đấu giá. Những người khác trả giá trong 12 giây, mỗi lần trả giá đồng hồ còn ít nhất 7 giây. Người trả cao nhất nhận đất kèm công trình, tiền trả cho chủ đất. Không ai trả đủ giá sàn thì đất vẫn của chủ. Đất đang thế chấp không đem đấu giá được.
- **Ngân hàng đấu giá (từ vòng 40, bật/tắt được):** dừng ở ô trống mà không mua (bấm bỏ qua hoặc hết giờ) thì ngân hàng đấu giá ô đó, khởi điểm bằng giá đất. Ai cũng trả giá được, kể cả người vừa bỏ qua. Người trúng được xây ngay tới Biệt thự và tự trả tiền xây, có 15 giây để chọn; bến xe và công ty không có phần xây này. Người bỏ qua nhận 20% giá trúng, 80% vào hũ chung; tự trúng thì toàn bộ vào hũ. Không ai trả giá thì ô vẫn trống. Trước vòng 40, bỏ qua thì ô vẫn để trống như cũ.
- **Mua lại:** sau khi trả tiền thuê, có thể mua lại ô đó với giá gấp đôi (giá đất + công trình). Chủ đất buộc phải bán. Không áp dụng cho ô có Khách sạn.
- **Trao đổi:** trong lượt của mình (trước khi tung hoặc sau khi xong việc), gửi đề nghị đổi đất/tiền cho một người. Người kia Đồng ý hoặc Từ chối. Đề nghị bị huỷ khi hết lượt.
- **🃏 Ô Cơ hội / Khí vận:** dừng ở ô thì chọn **Bốc ngay** (làm theo thẻ liền) hoặc **Để dành** (cất 1 thẻ úp, không ai biết nội dung, kể cả mình). Giữ tối đa 2 thẻ. Thẻ để dành mở trong lượt mình, trước khi tung xúc xắc; làm theo thẻ xong vẫn được tung. Sau 5 lượt của mình chưa mở thì đầu lượt game tự mở (đang ở tù thì chờ ra tù). Phá sản thì thẻ trả về chồng.
- **🤲 Vay bạn bè:** bất cứ lúc nào, bấm 🤲, chọn người cho vay, số tiền, lãi (0–50%) và hạn (1–10 vòng). Người kia Cho vay hoặc Từ chối. Mỗi cặp chỉ một khoản nợ cùng lúc. Trả sớm được (một phần hoặc hết, lãi tính đủ ngay từ đầu). Đầu vòng đến hạn, người cho vay chọn **💵 Đòi tiền** (trừ tiền mặt người nợ; thiếu thì người nợ phải hạ nhà/thế chấp/vay hoặc phá sản như nợ tiền thuê) hoặc **🏚️ Siết đất**. Siết đất tính theo giá trị ô (giá đất, hoặc nửa giá nếu đang thế chấp, cộng tiền đã xây nhà): ô đáng giá hơn số nợ thì người cho vay phải thối lại phần dư; rẻ hơn thì trừ bớt nợ và chọn tiếp ô khác; người nợ hết đất thì đòi tiền phần còn lại. Quá 30 giây không chọn: người nợ đủ tiền mặt thì tự đòi tiền, không thì tự siết ô rẻ nhất đủ trừ hết nợ.
- **🧾 Thuê người đòi nợ:** trong hộp 🤲, người cho vay chọn 1 trong 4 nhân vật (👨‍🦲 Anh Ba Đầu Trọc, 🙎‍♀️ Cô Tư Bán Cá, 👵 Bà Sáu Cho Vay, 🧒 Bé Bi) và số vòng (1–5), trả trước 20tr mỗi vòng. Nhân vật 3D (Anh Ba trọc đầu đeo kính đen, dây chuyền vàng; Cô Tư búi tóc cầm loa và con cá; Bà Sáu đội nón lá xách giỏ; Bé Bi đội mũ lưỡi trai cầm kẹo mút) chạy theo quân của con nợ. Con nợ đứng yên thì nhân vật đi vòng quanh, xoay tròn dang tay, nhảy giơ tay, giơ nắm đấm, vừa đi vừa vẫy tờ giấy nợ; con nợ ở tù thì đi tới đi lui, dậm chân ngoài cổng tù. Cuối mỗi vòng tự thu 10% tổng nợ (tính lúc thuê) chuyển cho người cho vay; con nợ thiếu tiền thì bị âm tiền và phải tự xoay xở hoặc phá sản. Mỗi lần con nợ mua đất, xây nhà hoặc nhận tiền, biểu ngữ hiện một câu đòi nợ ngẫu nhiên (chỉ để vui). Con nợ bị bắt vào tù thì bị chửi giọng Bắc; trong lúc ở tù, nhân vật đứng ngoài cổng tù than vãn, vòng đó không tính vào số vòng thuê và không thu tiền. Hết vòng thuê hoặc hết nợ thì nhân vật đi về.
- **🎭 Cho người đòi nợ diễn:** trong lượt của mình, người cho vay đang thuê người đòi nợ được bấm nút 🎭 (mỗi lượt 1 lần) để chọn 1 trong 4 mức diễn: Lố 10tr, Rất lố 20tr, Siêu lố 50tr, Cực kỳ lố 80tr. Tiền bỏ vào hũ chung; nhân vật diễn liền 2 lần (khoảng 10 giây) trước quân con nợ. Chỉ để vui, không ảnh hưởng tiền nợ. Mỗi nhân vật có 4 màn riêng:
  - 👨‍🦲 Anh Ba: bẻ khớp tay · xé áo khoe xăm · gọi đàn em · xe độ vòng quanh bàn
  - 🙎‍♀️ Cô Tư: bắc loa la làng · ném cá · bày sạp cá trước cửa · livestream bóc phốt
  - 👵 Bà Sáu: bấm đốt ngón tay tính lãi · gõ dép tổ ong · đạp xe chở bàn tính · ăn vạ cùng hội hàng xóm
  - 🧒 Bé Bi: dậm chân phồng má · lăn đùng ra khóc · gọi mẹ tới · cả họ kéo tới
- **🌋 Động đất** (1 thẻ Cơ hội, 1 thẻ Khí vận): bàn cờ rung lắc, quân của mọi người (trừ người đang ở tù) trượt tới hoặc lùi ngẫu nhiên 1–3 ô. Ô mới tới không tính gì (không trả thuê, không mua, không nhận lương qua Bắt đầu).
- **🔌 Thẻ Cúp điện:** chọn 1 ô của đối thủ, ô đó không thu tiền thuê tới hết 3 vòng sau. **🌪️ Thẻ Bão:** 1 cạnh bàn ngẫu nhiên đang có nhà bị quét, mọi nhà trên cạnh đó hạ 1 cấp (kể cả nhà người rút), trừ Khách sạn.
- **🏁 Dừng đúng ô Bắt đầu:** chọn tung thêm 1 lần hoặc nâng miễn phí 1 cấp. Bay tới bằng Du lịch thì không có thưởng này.
- **✨ Tân trang:** thẻ sửa chữa (Cơ hội/Khí vận) lấy tiền thì nhà của người đó lên 1 bậc tân trang (tối đa 3): bệ viền vàng, dây đèn, hoa → thảm đỏ, sao vàng → vương miện. Chỉ là hình ảnh; bán hết nhà thì mất.
- **🌸 Mùa trên bàn:** cứ 5 vòng bàn cờ dời sang nơi khác: đường hoa Tết, bãi biển mùa nắng, miền Tây mùa mưa, phố cổ Trung thu, Sài Gòn Giáng sinh (mùa mở đầu ngẫu nhiên). Chỉ là hình ảnh.
- **🗺️ Danh sách ô đất:** menu ☰ có danh sách mọi ô (lọc được đất của bạn, đất chưa có chủ), bấm vào để xem, đấu giá, hạ cấp, thế chấp mà không cần bấm trên bàn 3D.
- **♿ Bàn phím và trình đọc màn hình:** chơi được bằng bàn phím (Tab, Enter, Esc để đóng); thông báo, lượt và nhật ký được đọc lên. Máy bật "giảm chuyển động" thì tắt rung, nhấp nháy, pháo hoa, và camera mặc định đứng yên.
- **🔆 Độ sáng:** menu ☰ có thanh chỉnh 60–140%, mỗi máy tự chỉnh và tự nhớ.
- **🎉 Thẻ Cơ hội "Đi dự Lễ hội":** đi tới ô Lễ hội (đi ngang Bắt đầu nhận lương) và được chọn trò ở đó.
- **🎲 Xúc xắc khổng lồ** (khi bật Sự kiện mỗi vòng): đầu mỗi vòng có 10% xúc xắc khổng lồ rơi xuống, lăn dọc một cạnh bàn (ưu tiên cạnh có người). Ai đứng ở ô thường trên cạnh đó bị đè bẹp dí và mất 1 lượt.
- **🎁 Tặng tiền:** bất cứ lúc nào (kể cả lượt người khác), bấm nút 🎁, chọn người và số tiền. Tiền chuyển ngay, người nhận không cần đồng ý. Chỉ tặng được tiền mặt đang có (đang nợ thì không tặng được). Tặng giúp người đang nợ thì họ hết nợ nếu đủ tiền.
- **🎉 Ô góc Lễ hội (ô 20):** dừng ở đây được chọn 1 trong 4 trò (hoặc bỏ qua):
  - **🎡 Vòng quay may mắn:** 8 ô đều nhau: +300tr · −200tr (vào hũ) · Xây miễn phí 1 cấp · Lấy 100tr của người giàu nhất · Bay tới ô bất kỳ · Vào tù · Thẻ ra tù · Nổ hũ. Bấm Dừng (hoặc tự dừng sau 5 giây), cả bàn cùng xem.
  - **💥 Nổ hũ:** hũ gom tiền thuế, phạt ra tù, thẻ phạt, sự kiện Thanh tra thuế và tiền thua cược. Nổ hũ thì đổ 2 xúc xắc, được nhận (tổng × 2,5%) số tiền trong hũ: thấp nhất 5% (1+1), cao nhất 30% (6+6). Phần còn lại vẫn để trong hũ.
  - **🃏 Xì dách:** người đứng ở ô mở sới, cược 50–500tr (không quá tiền mặt). Cả bàn được mời vào trong 10 giây, ai vào cũng cược bằng mức đó (phải đủ tiền mặt). Từ 2 người: solo, mỗi người 2 lá úp, tự rút tối đa 5 lá, dưới 16 điểm (non) phải rút; lật bài khi tất cả dằn xong. Hạng: Xì bàng (2 lá A) > Xì dách (A + 10/J/Q/K) > Ngũ linh (5 lá ≤21, ít điểm hơn thắng) > điểm cao; quắc (trên 21) thua. Người cao nhất ăn hết tiền cược trên bàn (không nhân hệ số), bằng nhau chia đều (phần lẻ vào hũ), tất cả quắc thì hoàn tiền. Không ai vào: đánh với Nhà cái (Nhà cái rút tới 17); Xì bàng ×3, Xì dách ×2, Ngũ linh ×2, thường ×1, thắng thì ngân hàng trả, thua thì tiền vào hũ chung. Mỗi lần bấm có 20 giây (hết giờ: dưới 16 tự rút, đủ thì tự dằn).
  - **🏔️ Đường lên đỉnh Olympia:** chọn gói 40, 60 hoặc 80; 3 câu trắc nghiệm 4 đáp án mức lớp 12, môn ngẫu nhiên mỗi câu (Toán, Lý, Hóa, Văn, Sử; 10 câu/môn/gói, gói cao khó hơn; chỉ hỏi lý thuyết và ứng dụng thực tế, không bắt tính toán), mỗi câu 10 giây. Cả bàn cùng xem.

    | Gói | Sai câu 1 | Đúng 1 rồi sai | Đúng 2 rồi sai | Đúng cả 3 |
    |---|---|---|---|---|
    | 40 | tù 2 lượt | +100tr | +200tr | +450tr, mỗi người mừng 100tr |
    | 60 | tù 3 lượt | +150tr | +300tr | +650tr, mỗi người mừng 200tr |
    | 80 | tù 4 lượt, mất 150tr | +200tr | +400tr | +700tr, mỗi người mừng 300tr |

    Tù Olympia phải ngồi đủ lượt: không nộp tiền, không dùng thẻ ra tù, tung đôi cũng không ra; đủ lượt thì ra miễn phí.
- **✈️ Bay (từ Vòng quay may mắn):** bay tới bất kỳ ô nào. Đi qua Bắt đầu vẫn nhận lương.
- **Sự kiện đầu mỗi vòng:** 🧧 Tết (mỗi người +100tr), 🌧️ Triều cường (thuê nhóm Hồng và Cam giảm 50%), 📈 Sốt đất (thuê 1 nhóm +50%), 🏦 Ngân hàng thắt chặt (lãi 20%), 🚌 Cao điểm về quê (thuê bến xe x2), 🧱 Vật liệu giảm giá (xây -50%), 🧾 Thanh tra thuế (mỗi người -50tr).
- **Thắng nhanh:** độc quyền 3 nhóm màu, hoặc sở hữu tất cả thành phố trên 1 cạnh bàn cờ.
- **Giới hạn ván:** hết số vòng hoặc hết giờ thì người có tổng tài sản cao nhất thắng.
- **Tự kết thúc lượt:** đi xong (không còn phải mua/chọn gì, không nợ) thì game đếm 3 giây rồi tự chuyển lượt. Mỗi thao tác mới (xây nhà, vay...) đếm lại từ đầu. Bấm "✋ Chờ đã", hoặc mở Trao đổi/Ngân hàng/ô đất của mình, thì dừng đếm cho tới khi tự bấm Kết thúc lượt.
- **Hết giờ lượt:** game tự làm thay (tung xúc xắc, bỏ qua, kết thúc lượt). Đang nợ mà hết giờ thì phá sản.
- **Xây dần từng cấp:** vừa mua đất xong được xây Nhà cấp 4 hoặc lên thẳng Nhà phố (trả đủ tiền 2 cấp). Mỗi lần sau dừng ở đất của mình được nâng thêm đúng 1 cấp (Nhà cấp 4 → Nhà phố → Biệt thự → Cao ốc → Khách sạn), mỗi cấp tốn bằng "giá xây" của ô. Không cần sở hữu cả nhóm màu.
- Sở hữu cả nhóm màu mà chưa xây: tiền thuê x2.
- **Ngân hàng:** vay tối đa 50% tài sản ròng, mỗi khoản có hạn trả gốc 5 vòng. Mỗi lần đi qua Bắt đầu tự trừ lãi 10% khoản vay. Đến hạn ngân hàng thu gốc từ tiền mặt; thiếu thì tự siết đất theo giá trị (ô rẻ nhất đủ trừ hết nợ, thừa thì thối lại; đất về ngân hàng thành đất trống), hết đất mà vẫn thiếu thì thành nợ phải xoay xở hoặc phá sản. Trả sớm thì trừ vào khoản đến hạn trước. Vay/trả trong lượt của mình (đang nợ thì vay lúc nào cũng được). Phá sản khi còn nợ vay thì đất về ngân hàng.
- **Cầm cố khi vay (từ vòng 80):** phải chọn đất cầm cố tổng giá trị ≥ số vay; đất cầm cố bị khoá (🔒 trên dải tên chủ) tới khi trả hết khoản đó, quá hạn ngân hàng siết đúng đất này trước. **Không đảo nợ:** đang nợ mà vay thêm thì khoản mới cùng hạn với khoản cũ sớm nhất.
- Bến xe: 25/50/100/200tr. Sở hữu từ 2 bến thì dừng ở bến mình được nâng cấp: Bến xe liên tỉnh (100tr, thuê x1.5) → Bến xe khách VIP (150tr, x2) → Trung tâm vận tải (200tr, x3), có mô hình 3D riêng. Công ty Điện lực/Cấp nước/Nhà máy Gas: 4× tổng xúc xắc (có 2 công ty: 10×, cả 3: 20×); sở hữu từ 2 công ty thì dừng ở công ty mình được nâng cấp: Nhà máy (100tr, thuê x2) → Tổng công ty (150tr, x4) → Tập đoàn (200tr, x8), có mô hình 3D riêng.
- Thuế thu nhập 200tr. Có 16 thẻ Cơ hội (14 nếu tắt thẻ tấn công) và 14 thẻ Khí vận.
- Tù: nộp 50tr, dùng thẻ ra tù, hoặc tung ra đôi (chế độ 1 xúc xắc: ra 6). Ở tù 3 lượt thì bắt buộc nộp 50tr.
- Thế chấp nhận nửa giá đất (phải hạ hết công trình trước). Chuộc lại mất nửa giá đất + 10%. Hạ 1 cấp công trình nhận nửa giá xây.
- Nợ tiền: phải hạ cấp nhà, thế chấp hoặc vay ngân hàng để trả. Không trả được thì phá sản, tài sản chuyển cho chủ nợ (hoặc về ngân hàng).
- **Giới hạn số nhà (tuỳ chọn):** ngân hàng có kho chung cố định theo cỡ bàn, không phụ thuộc số người chơi: bàn 40 ô có 32 nhà + 12 khách sạn (như luật gốc), bàn 60 ô có 48 nhà + 18 khách sạn. Nhà cấp 4 → Cao ốc mỗi cấp dùng 1 nhà; lên Khách sạn trả 4 nhà về kho, lấy 1 khách sạn. Kho hết thì không ai xây được cho tới khi có người bán nhà, bị siết hoặc phá sản. Bán khách sạn mà kho không đủ 4 nhà thì hạ thẳng xuống mức kho cho phép (nhận lại tiền các cấp bị hạ). Bến xe, công ty không tính. Số nhà/khách sạn còn trong kho hiện cạnh số vòng.
- Người cuối cùng còn trụ lại thắng. Chủ phòng có thể kết thúc sớm, khi đó người có tổng tài sản cao nhất thắng.
- Nếu một người mất kết nối đúng lượt của họ, người khác có thể bấm "Bỏ lượt" để ván không bị kẹt.

**Chưa có:** bot (máy chơi thay), lưu ván.

## Cấu trúc code

| File | Nội dung |
|---|---|
| `public/home3d.js` | Cảnh 3D màn đầu vào (dùng lại `board3d.js`) |
| `public/thumbs.js` | Ảnh thu nhỏ 3D của công trình và con giáp, chụp từ đúng mô hình trên bàn |
| `public/install.js`, `public/sw.js`, `public/manifest.webmanifest` | Cài như app, trang báo khi mất mạng |
| `youtube.js` | Đọc và kiểm tra link YouTube |
| `board.js` | Bàn 40 ô đường Sài Gòn và bộ sinh bàn 60 ô có vòng trong (`makeBoard`), giá, tiền thuê, thẻ Cơ hội/Khí vận, 12 con giáp, tên các cấp nhà |
| `quiz.js` | Câu hỏi Olympia & nâng tầng (Toán, Lý, Hóa, Văn, Sử lớp 12; gói 40/60/80) và bảng thưởng |
| `game.js` | Toàn bộ luật chơi. Server giữ trạng thái nên người chơi không gian lận được |
| `server.js` | Express và Socket.IO: phòng chơi, vào lại khi mất kết nối, chat |
| `public/board3d.js` | Bàn cờ 3D: mặt bàn, quân cờ, nhà theo cấp, xúc xắc, camera |
| `public/hotels.js` | Nhà/khách sạn 3D theo nhóm màu, tầng nâng thêm, bến xe và công ty Điện/Nước/Gas 3 cấp |
| `public/figures.js` | Tượng 3D 12 con giáp dùng làm quân cờ |
| `public/sound.js` | Âm thanh và nhạc nền tạo bằng Web Audio (không cần file nhạc) |
| `public/fx.js` | Pháo hoa khi thắng |
| `public/money.js` | Tiền giấy: mệnh giá 1 → 2000, màu và hình tờ tiền |
| `public/` | Giao diện: phòng chờ, nút hành động, ngân hàng, trao đổi, đấu giá, thống kê, nhật ký, chat |
| `public/reno.js` | Đồ trang hoàng cho nhà đã tân trang (3 bậc) |
| `public/season3d.js` | 5 mùa quanh bàn cờ: nền, ánh sáng, cây, đồ trang trí, cánh hoa/mưa/tuyết rơi |
| `public/places3d.js`, `public/city3d.js` | Nơi chốn theo mùa quanh bàn: đường hoa, bãi biển, chợ nổi, phố cổ, khu phố Sài Gòn |
| `test/rules.js` | Kiểm tra từng luật mới (ô Lễ hội, Olympia, du lịch, mua lại, đấu giá, trao đổi, thắng nhanh, hết giờ, giới hạn, sự kiện, thống kê) |
| `test/simulate.js` | Mô phỏng nhiều ván với lựa chọn ngẫu nhiên để kiểm tra logic (`npm test`) |
