# Quy ước giao diện

Giá trị nằm trong `:root` ở `public/style.css`. Viết CSS mới thì dùng token, không gõ mã màu hay số px mới.

## Màu theo vai trò

| Token | Dùng cho |
|---|---|
| `--bg`, `--brand` | Nền trang, đầu phòng chờ và hộp thoại chung |
| `--paper`, `--surface`, `--surface-soft`, `--surface-off` | Nền thẻ, nền trắng, nền phụ, nền mục bị khoá |
| `--picked` | Mục đang được chọn hoặc của người chơi này |
| `--ink`, `--ink-2`, `--ink-3` | Chữ chính, chữ phụ, chữ chú thích |
| `--on-dark`, `--gold-ink` | Chữ trên nền đậm, chữ trên nền vàng |
| `--line-soft`, `--line`, `--line-strong` | Vạch ngăn, viền khung, viền ô nhập (đủ 3:1) |
| `--disabled` | Nền nút bị khoá, đi cùng chữ `--ink-2` |
| `--accent`, `--gold` | Nút chính, nút phụ nổi bật |
| `--danger`, `--danger-ink` | Nền cảnh báo, chữ cảnh báo |
| `--info`, `--success` | Ngân hàng và trao đổi; nhận tiền và trạng thái bật |
| `--focus` | Viền focus bàn phím; nền đậm thì đổi sang vàng |

Chữ cần tương phản từ 4,5:1, viền ô nhập và viền focus từ 3:1.

Màn câu hỏi, Xì dách và biểu ngữ sự kiện có bảng màu riêng cho đúng không khí, nên vẫn còn mã màu riêng.

## Cỡ chữ, bo góc, đổ bóng, khoảng cách

- **Cỡ chữ:** `--fs-xs` 12, `sm` 13, `md` 14, `base` 16, `lg` 18, `xl` 20, `2xl` 26, `3xl` 32. Tựa game, biểu tượng và số lớn (từ 38px) được đặt riêng.
- **Bo góc:** `--r-sm` 8, `md` 12, `lg` 14, `xl` 18, `pill`.
- **Đổ bóng:** `--sh-1` nút và nhãn nổi, `--sh-2` bảng nhỏ, `--sh-3` hộp thoại.
- **Khoảng cách (`gap`):** `--sp-2`, `4`, `6`, `8`, `12`.

## Thành phần dùng chung

| Thành phần | Cách dùng |
|---|---|
| Nút | `button` kèm `primary`, `gold`, `ghost` hoặc `link`. Đang chờ máy chủ: `busy(nút, true, 'Đang…')` |
| Nút bật/tắt | Có `<em class="sw">` bên trong, đổi bằng `setSwitch(nút, bật)` |
| Hộp thoại | `openModal({ kind })`; đầu hộp dùng `mHead(tên, 'var(--token)')`. Focus, Esc và khoá nền đã có sẵn |
| Hỏi lại | `await ask('Câu hỏi?', 'Tên hành động')`, không dùng `confirm()` |
| Thông báo | `toast(chữ)` khi xong việc, `toastErr(chữ)` khi lỗi |
| Lỗi ô nhập | `fieldErr('idÔNhập', chữ)`, cần thẻ `<p id="idÔNhậpErr" class="fieldErr hidden">` |
| Đọc cho trình đọc màn hình | `say(chữ)` |

Các hàm này nằm trong `public/ui.js`. Vùng nào bị vẽ lại khi có trạng thái mới thì thêm id vào `ZONES` trong tệp đó để không mất focus.

## Đặt tên

- Tên mới viết đủ nghĩa, kiểu `lobbyCard`, `fieldErr`, `tileList`.
- Tên viết tắt cũ (`qz` câu hỏi, `xd`/`xc` Xì dách, `sz` siết nợ, `bp` bảng mua, `cr` vay bạn, `lb` phòng chờ) giữ nguyên, không đặt thêm.

## Câu chữ

- Luật chơi dùng "dừng ở ô", không dùng "đạp vô".
- Nút ghi rõ hành động: "Mua · 100tr", "Rời phòng".
