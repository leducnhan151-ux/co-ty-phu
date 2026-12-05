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

## Tính năng

- **Bàn cờ 3D** (Three.js): kéo để xoay, cuộn/chụm để phóng to, nút 🎥 để về góc nhìn ban đầu. Quân cờ nhảy từng ô, xúc xắc 3D lăn thật, nhà mọc lên theo cấp.
- **12 con giáp:** mỗi người chọn 1 con ở phòng chờ, không ai trùng nhau.
- **Xây theo cấp:** Nhà cấp 4 → Nhà phố → Biệt thự → Cao ốc → Khách sạn.
- **Ngân hàng cho vay** (nút 🏦 trên màn hình chơi).

## Luật đã cài

- Tiền khởi đầu 1.500tr. Đi qua Xuất phát nhận 200tr.
- Chủ phòng chọn chơi **2 xúc xắc** hoặc **1 xúc xắc** ở phòng chờ.
- 2 xúc xắc: tung đôi được đi tiếp, tung đôi 3 lần liên tiếp thì vào tù.
- 1 xúc xắc: tung ra 6 được đi tiếp, ra 6 ba lần liên tiếp thì vào tù. Ở tù tung ra 6 thì được ra tù và tung thêm.
- Mua đất hoặc bỏ qua (không có đấu giá). Dừng ở đất người khác thì trả tiền thuê. Đất đang thế chấp không thu tiền.
- **Xây theo cấp:** khi vừa mua đất hoặc dừng ở đất của mình, chọn xây thẳng lên cấp mong muốn và trả một lần (mỗi cấp tốn bằng "giá xây" của ô). Không cần sở hữu cả nhóm màu. Mỗi lần dừng được xây một lần.
- Sở hữu cả nhóm màu mà chưa xây: tiền thuê x2.
- **Ngân hàng:** vay tối đa 50% tài sản ròng. Mỗi lần đi qua Xuất phát tự trừ lãi 10% khoản vay. Vay/trả trong lượt của mình (đang nợ thì vay lúc nào cũng được). Phá sản khi còn nợ vay thì đất về ngân hàng.
- Sân bay: 25/50/100/200tr. Nhà máy điện/nước: 4× hoặc 10× tổng xúc xắc.
- Thuế thu nhập 200tr, thuế xa xỉ 100tr. Có 13 thẻ Cơ hội và 13 thẻ Khí vận.
- Tù: nộp 50tr, dùng thẻ ra tù, hoặc tung ra đôi (chế độ 1 xúc xắc: ra 6). Ở tù 3 lượt thì bắt buộc nộp 50tr.
- Thế chấp nhận nửa giá đất (phải hạ hết công trình trước). Chuộc lại mất nửa giá đất + 10%. Hạ 1 cấp công trình nhận nửa giá xây.
- Nợ tiền: phải hạ cấp nhà, thế chấp hoặc vay ngân hàng để trả. Không trả được thì phá sản, tài sản chuyển cho chủ nợ (hoặc về ngân hàng).
- Người cuối cùng còn trụ lại thắng. Chủ phòng có thể kết thúc sớm, khi đó người có tổng tài sản cao nhất thắng.
- Nếu một người mất kết nối đúng lượt của họ, người khác có thể bấm "Bỏ lượt" để ván không bị kẹt.

**Chưa có:** trao đổi hoặc mua bán đất giữa người chơi, đấu giá đất, giới hạn số nhà của ngân hàng.

## Cấu trúc code

| File | Nội dung |
|---|---|
| `board.js` | 40 ô bản đồ Việt Nam, giá, tiền thuê, thẻ Cơ hội/Khí vận, 12 con giáp, tên các cấp nhà |
| `game.js` | Toàn bộ luật chơi. Server giữ trạng thái nên người chơi không gian lận được |
| `server.js` | Express và Socket.IO: phòng chơi, vào lại khi mất kết nối, chat |
| `public/board3d.js` | Bàn cờ 3D: mặt bàn, quân cờ, nhà theo cấp, xúc xắc, camera |
| `public/` | Giao diện: phòng chờ, nút hành động, ngân hàng, nhật ký, chat |
| `test/simulate.js` | Mô phỏng nhiều ván với bot ngẫu nhiên để kiểm tra logic (`npm test`) |
