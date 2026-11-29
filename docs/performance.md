# Hiệu năng

Số đo và các quy tắc giữ cho trang nhanh. Đo bằng Playwright trên `wrangler dev`,
giả lập máy yếu: CPU chậm 4 lần, mạng 1.6 Mbps, độ trễ 150 ms, màn 390 px.
Script đo: `.playwright-mcp/vitals.js` (trang công khai) và `member.js` (khu thành
viên), không commit vì chỉ chạy được trong Playwright MCP.

## Trước và sau (Plan E, 26/09/2026)

| Trang | Chỉ số | Trước | Sau | Mục tiêu |
|---|---|---|---|---|
| `/` | LCP | 2.2 s | 1.7 s | < 2.5 s |
| `/` | Ảnh tải về | 823 KB | 29 KB | < 200 KB |
| `/news` | CLS | 0.37 | 0.014 | < 0.1 |
| `/hbaac` | CLS | 0.75 | 0 | < 0.1 |
| Mọi trang công khai | JS tải về (gzip) | 159 KB | 114 KB | giảm mạnh |
| Bundle chính | `index-*.js` | 411 KB (107 KB gz) | 198 KB (62 KB gz) | |

Khu thành viên, sau khi đăng nhập: chuyển trang 35 đến 320 ms, không có long task,
không có lỗi console.

`/news` có LCP 4.1 s trên dữ liệu test vì ảnh bìa bài đầu là một ảnh gradient nhiễu
414 KB, trường hợp xấu nhất của WebP. Ảnh chụp thật qua cùng đường upload (thu về
1600 px, WebP) nhỏ hơn nhiều. Bài đầu tiên được tải ngay với `fetchpriority=high`,
các bài sau tải lười.

## Đã làm gì

- **Ảnh logo đúng kích thước hiển thị.** `ava.png` 2917 px (224 KB) được hiển thị ở
  36 đến 56 px. Giờ là `ava.webp` 192 px (3 KB). `cover.png` 8159 px (510 KB) giờ là
  `cover.webp` 1200 px (11 KB). Favicon là bộ PNG riêng 32/48/96/192 px (`logo/icon-*.png`, 29/09/2026) và
  apple-touch-icon 180 px ở gốc trang. Ảnh chia sẻ mạng xã hội (`og:image`) là `og-cover.jpg` 1200x630, đúng tỷ lệ
  Facebook và Zalo cắt. Các file `.png` cũ vẫn giữ tên (đã thu nhỏ) cho link bên ngoài.
- **Mọi `<img>` có `width`/`height`**, nên trình duyệt giữ chỗ trước khi ảnh về.
  Ảnh dưới màn hình đầu có `loading="lazy"`.
- **CLS do footer.** Khi dữ liệu chưa về, trang ngắn nên footer nằm trong màn hình,
  rồi bị đẩy xuống khi bài viết hiện ra. `main` ở `PublicLayout` giờ cao ít nhất một
  màn hình (`min-h-[100svh]`), footer luôn bắt đầu dưới màn hình đầu.
- **Tách khu thành viên khỏi bundle công khai.** Mọi màn khu thành viên, `AppLayout`
  và `LoginScreen` tải theo nhu cầu (`frontend/src/routes/lazy-pages.ts`). Khách xem
  trang chủ không tải code của bill hay cài đặt.
- **Tải trước khi rảnh.** Người đã đăng nhập: khi trình duyệt rảnh, tải trước các màn
  hay dùng (`prefetchMemberArea`), nên bấm menu không phải chờ. Rê chuột vào nút
  "Đăng nhập" thì tải trước màn đăng nhập. Dashboard (kèm thư viện biểu đồ 103 KB gz)
  chỉ tải khi mở.
- **Cache dài cho file có hash.** `/assets/*` có hash nội dung trong tên, nên trả
  `Cache-Control: public, max-age=31536000, immutable`. `/logo/*` không có hash, cache
  1 ngày. Quy tắc ở `api/src/cache.ts`.
- **Đổi giao diện sáng/tối** chuyển mọi phần tử trong cùng một khung hình, mờ dần cả
  trang bằng View Transitions API. Trình duyệt không hỗ trợ, hoặc người dùng bật giảm
  chuyển động, thì đổi ngay.

## Ngân sách kích thước

`npm run budget` (chạy tự động trong `npm run deploy`) đọc `frontend/dist` và dừng
deploy nếu vượt:

| | Giới hạn |
|---|---|
| JS + CSS trang đầu (gzip) | 144 KB |
| Mỗi chunk tải lười (gzip) | 40 KB |
| Chunk `charts` / `markdown` | 115 / 40 KB |
| Mỗi file trong `public/logo` | 120 KB |

Nếu vượt, xem file nào vừa bị kéo vào bundle chính. Thường là một màn khu thành viên
bị import tĩnh thay vì qua `lazy-pages.ts`, hoặc một thư viện mới.

29/09/2026: nâng từ 135 lên 137 KB. Phần tăng là bảng action của contract (client gọi API
sinh từ bảng này nên nó nằm ở trang đầu): khoảng 20 action mới (hẹn giờ đăng, nháp trên hệ
thống, gửi mail), mỗi action chừng 100 byte, cộng icon menu mới. Code các tính năng vẫn tải
lười; đã kiểm bundle chính không chứa mẫu mail, bộ đọc danh sách hay trình dựng mail.

30/09/2026: nâng từ 137 lên 138 KB (Plan AO). Đo từng commit: header trang CLB cùng cỡ với
HBAAC không đổi gì; mục HBAAC nổi bật trên menu (viên gradient, cả menu điện thoại) thêm
0,2 KB JS và 0,2 KB CSS; phần HBAAC trên trang chủ thêm khoảng 0,2 KB (chỗ tải lười và class
Tailwind, vì CSS của cả app nằm chung một file). Code, font Michroma và hiệu ứng của phần
HBAAC nằm trong chunk riêng (khoảng 1,7 KB gz), không vào trang đầu.

01/10/2026: nâng từ 138 lên 139 KB (Plan AS, AQ 1b). Trước đó trang đầu đã ở 137,9 KB. Đo
từng commit: quyền `projects.create` (tên và mô tả trong danh mục quyền, nằm ở trang đầu)
thêm 0,1 KB; bố cục màn rộng của Công việc (hộp task cao theo màn, hai cột cho hộp sửa
task và dự án) thêm 0,16 KB CSS, JS không đổi, vì class Tailwind của cả app nằm chung một
file CSS.

17/10/2026: nâng từ 139 lên 141 KB (Plan BA, soát UI/UX theo WCAG 2.2 AA). Trước đó trang
đầu ở 138,8 KB, sau là 140,4 KB. JS thêm 1,25 KB: bộ giữ focus cho mọi hộp thoại
(`useModal`, dùng ngay ở hộp xác nhận và menu điện thoại của khung app), tên màn trên tab
trình duyệt, link bỏ qua menu, vùng thông báo đọc được. CSS thêm 0,4 KB: chữ phụ và nút
đổi sang màu đậm hơn để đủ tương phản (thêm biến thể `dark:` riêng), vòng focus đặc.

17/10/2026: nâng từ 141 lên 143 KB (Plan BD, thiết kế lại khu thành viên theo canvas). Đợt 1
(khung, Cá nhân, Duyệt, Tạo bill, Đăng nhập) đưa trang đầu lên 141,1 KB: các màn đều tải
sau, nhưng class Tailwind của bố cục mới (lưới hai cột, thanh bước, dải tóm tắt) vào chung file
CSS mà mọi trang đều tải, cùng nút xác nhận thông báo và số đếm ở thanh bên. Còn ba đợt màn
nữa, nên chừa 2 KB thay vì nâng từng lần; đợt nào vượt thì xem lại class trước khi nâng tiếp.

18/10/2026: nâng từ 143 lên 144 KB (Plan BI, Cài đặt tài khoản thành hộp bật lên). Trang đầu từ
142,7 lên 143,3 KB: chế độ màu "Theo máy" (nhớ lựa chọn, theo máy đổi sáng tối) và việc mở hộp từ
menu ảnh đại diện ở mọi màn. Chính hộp là một phần tải riêng (6,3 KB), chỉ tải khi mở. Trước đó đã
bỏ bảng mục cài đặt khỏi trang đầu (bảng đường dẫn chỉ giữ danh sách quyền).

24/10/2026: nâng từ 144 lên 145 KB (Plan BM và trang chủ). Trang đầu 144,2 KB: kênh trực tiếp nhận
tín hiệu bill và đọc lại số liệu tiền khi quay về tab, thông báo nổi có thanh tiến trình (gửi mail
bill), thẻ bài viết mới (ảnh mờ dần, ảnh dự phòng). Phần tính tiến trình gửi mail và phần Mail trên
bill tải riêng, chỉ khi dùng.

## Quy tắc khi thêm tính năng

- Màn mới của khu thành viên: thêm loader vào `lazy-pages.ts`, không import tĩnh
  trong `router.tsx`.
- Ảnh mới trong `public/`: xuất đúng kích thước hiển thị (gấp 2 cho màn retina),
  WebP, kèm `width`/`height`.
- Nội dung tải bất đồng bộ: skeleton cao gần bằng nội dung thật, để trang không nhảy.

20/11/2026: nâng từ 145 lên 146 KB (Plan CE, AR, BE). Trang đầu 145,0 KB: đăng xuất khi phiên hết hạn ở nơi khác
(`lib/session-lost.ts` trong bộ đệm truy vấn), cách viết tiền chung `formatMoney` và nhãn trạng thái một nguồn trong contract.

29/11/2026: nâng từ 146 lên 147 KB (Plan CY 2). Trang đầu 146,1 KB: mọi dialog là `Modal` gốc, giờ tự lo Esc và việc
đóng trước khi rời trang, và bottom sheet cũng thành `Modal`.
