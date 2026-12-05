# 🇻🇳 Cờ Tỷ Phú Việt Nam (chơi online)

Game cờ tỷ phú với bản đồ Việt Nam, chơi qua trình duyệt cho 2–4 người (thiết kế cho 3 người).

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

## Cách chơi

1. Một người bấm **Tạo phòng** rồi bấm **Sao chép link mời** và gửi cho 2 người còn lại.
2. Hai người kia mở link, nhập tên, bấm **Vào phòng**.
3. Chủ phòng (👑) bấm **Bắt đầu ván**. Thứ tự đi được chọn ngẫu nhiên.
4. Bấm vào một ô bất kỳ trên bàn cờ để xem chi tiết, xây nhà, bán nhà hoặc thế chấp.
5. Nếu lỡ tải lại trang hay mất mạng, chỉ cần mở lại link là vào lại đúng ván.

## Luật đã cài

- Tiền khởi đầu 1.500tr. Đi qua Xuất phát nhận 200tr.
- Chủ phòng chọn chơi **2 xúc xắc** hoặc **1 xúc xắc** ở phòng chờ.
- 2 xúc xắc: tung đôi được đi tiếp, tung đôi 3 lần liên tiếp thì vào tù.
- 1 xúc xắc: tung ra 6 được đi tiếp, ra 6 ba lần liên tiếp thì vào tù. Ở tù tung ra 6 thì được ra tù và tung thêm.
- Mua đất hoặc bỏ qua (không có đấu giá). Dừng ở đất người khác thì trả tiền thuê. Đất đang thế chấp không thu tiền.
- Sở hữu cả nhóm màu: tiền thuê x2 khi chưa xây và được xây nhà. Phải xây và bán đều trong nhóm, tối đa 4 nhà rồi lên khách sạn.
- Sân bay: 25/50/100/200tr. Nhà máy điện/nước: 4× hoặc 10× tổng xúc xắc.
- Thuế thu nhập 200tr, thuế xa xỉ 100tr. Có 13 thẻ Cơ hội và 13 thẻ Khí vận.
- Tù: nộp 50tr, dùng thẻ ra tù, hoặc tung ra đôi (chế độ 1 xúc xắc: ra 6). Ở tù 3 lượt thì bắt buộc nộp 50tr.
- Thế chấp nhận nửa giá đất. Chuộc lại mất nửa giá đất + 10%. Bán nhà nhận nửa giá xây.
- Nợ tiền: phải bán nhà hoặc thế chấp để trả. Không trả được thì phá sản, tài sản chuyển cho chủ nợ (hoặc về ngân hàng).
- Người cuối cùng còn trụ lại thắng. Chủ phòng có thể kết thúc sớm, khi đó người có tổng tài sản cao nhất thắng.
- Nếu một người mất kết nối đúng lượt của họ, người khác có thể bấm "Bỏ lượt" để ván không bị kẹt.

**Chưa có:** trao đổi hoặc mua bán đất giữa người chơi, đấu giá đất, giới hạn số nhà của ngân hàng.

## Cấu trúc code

| File | Nội dung |
|---|---|
| `board.js` | 40 ô bản đồ Việt Nam, giá, tiền thuê, thẻ Cơ hội/Khí vận |
| `game.js` | Toàn bộ luật chơi. Server giữ trạng thái nên người chơi không gian lận được |
| `server.js` | Express và Socket.IO: phòng chơi, vào lại khi mất kết nối, chat |
| `public/` | Giao diện: bàn cờ, nút hành động, nhật ký, chat |
| `test/simulate.js` | Mô phỏng nhiều ván với bot ngẫu nhiên để kiểm tra logic (`npm test`) |
