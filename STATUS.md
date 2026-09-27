# Trạng thái dự án

Cập nhật: 28/09/2026. File này nói **hiện tại đang ở đâu** và **việc gì tiếp theo**.
Kiến trúc và quy ước nằm ở [CLAUDE.md](CLAUDE.md); lý do của các quyết định nằm ở
[docs/decisions.md](docs/decisions.md).

## Đang chạy

| | |
|---|---|
| Site | https://hbac.io.vn (địa chỉ cũ https://hbac.ndlxiv.workers.dev vẫn chạy, không chuyển hướng) |
| Repo | github.com/ndlxiv/hbac (private), deploy từ `main` |
| Worker | `hbac` |
| D1 | `hbac`, id `034adf7d-3b4d-4fc7-8c27-3167fcce6a86` (APAC), migration tới `0017` |
| KV | `CACHE`, id `f55b12e2bb5c4d93a40c42aa1ea41321` |
| R2 | `hbac-media` (ảnh bài viết) |
| Cron | `0 2 * * *` nhắc nợ và nhắc hạn task · `0 13 * * *` digest duyệt (UTC, tức 09:00 và 20:00 giờ VN) |
| Secret | `AUTH_SECRET`, `CONFIG_ENCRYPTION_KEY`, `TURNSTILE_SECRET`, đặt qua `wrangler secret`, không có trong repo |

Production: `main` tới commit `072d878` (deploy 27/09/2026, version `510492b8`).
Dữ liệu: 1 tài khoản admin, 1 bài viết. **Chưa có dữ liệu tài chính thật.**

Bản sao lưu D1 trước mỗi lần chạy migration nằm ở `.playwright-mcp/prod-backup-*.sql`
(ngoài git). Quy tắc: sao lưu và khôi phục thử thành công rồi mới chạy migration.

```bash
npm ci
npm run build -w @hbac/contract
cp api/.dev.vars.example api/.dev.vars   # điền AUTH_SECRET và CONFIG_ENCRYPTION_KEY
npm run db:migrate:local
npm run build && npm run dev             # http://localhost:8787

npm run deploy                           # build + wrangler deploy
```

## Đã làm, chưa lên production

Nối tiếp nhau trên các nhánh, chưa merge `main`, chưa deploy (cần anh duyệt, sao lưu D1 trước):

| Nhánh | Nội dung | Migration |
|---|---|---|
| `feat/ui-kit` | Bộ style dùng chung, checkbox vẽ lại, màn Tạo bill mới | |
| `feat/sidebar-auto` | Sidebar tự thu gọn theo độ rộng màn hình | |
| `feat/reimburse` | Hoàn ứng từ quỹ CLB, minh chứng, gắn bill với sự kiện/dự án | `0018` |
| `feat/member-stats` | Thống kê hoạt động thành viên, loại sự kiện (họp/sự kiện/khác) | `0019` |
| `feat/docs` | Trang Tài liệu: quy trình, biểu mẫu, hướng dẫn; vai trò được sửa, giới hạn người đọc | `0020` |
| `fix/e2e-findings` | Lỗi tìm ra khi kiểm thử đầu-cuối: ngày bill và số tài khoản không được kiểm tra, ngày theo UTC thay vì giờ VN, tên vai trò/dự án trùng khi khác hoa thường có dấu, cron nhắc trùng khi chạy lại | |

## Việc tiếp theo, theo thứ tự

1. **Cấu hình email** (Cài đặt → Email: Gmail + App Password), bấm "Gửi thử cho tôi".
   Bắt buộc trước khi mời thành viên, vì họ đặt mật khẩu qua mã gửi email.
2. **Nội dung trang công khai** (`/site-content`, không cần deploy): thay chữ mẫu
   (số liệu, lịch và giải thưởng HBAAC, FAQ, link form); tắt đợt tuyển tháng 9;
   viết mô tả vòng 1 HBAAC; gắn video recap. Còn trong code: địa chỉ ở footer
   (`PublicFooter.tsx`) và đoạn "HBAC là gì?" (`About.tsx`).
3. **Google Search Console**: thêm property `hbac.io.vn` (Domain), xác minh bằng
   bản ghi DNS TXT trên Cloudflare, gửi `https://hbac.io.vn/sitemap.xml`. Đến
   27/09 Google chưa index trang nào; trang đã sẵn sàng (200, không noindex,
   có title, description, canonical, sitemap).
4. **Cloudflare → hbac.io.vn → Security**: tắt cả Bot Fight Mode lẫn
   JavaScript detections. Script của nó bị CSP chặn nên không có tác dụng, chỉ
   làm console báo lỗi; đăng nhập đã có Turnstile.
5. **Nhập dữ liệu từ Google Sheet cũ**: xem [docs/migration.md](docs/migration.md).
   Sheet không bị sửa; công cụ từ chối thay vì đoán; phải đối soát tổng nợ trước
   và sau khi nhập.
6. **CI GitHub Actions** báo `startup_failure`, gần như chắc chắn do hết phút
   Actions của repo private (github.com/settings/billing). Không ảnh hưởng site.

## Đã có (kiểm chứng bằng Playwright ở local, phần lớn cả trên production)

- **Trang công khai**: trang chủ, tin tức, HBAAC, tuyển thành viên; nội dung sửa
  trên web; link chia sẻ có preview; robots, sitemap, JSON-LD; khu thành viên
  và địa chỉ cũ gắn `noindex`.
- **Đăng nhập**: mật khẩu PBKDF2, mã OTP qua email, chống bot Turnstile, khoá
  tài khoản thu hồi phiên ngay.
- **Phân quyền (RBAC)**: vai trò tự tạo từ 12 quyền; không cấp, gỡ, sửa, khoá
  hay gửi mã cho người có quyền cao hơn mình; luôn còn ít nhất 1 admin; Logs chỉ
  admin xem. Email của người khác chỉ người quản lý thành viên thấy.
- **Tài chính**: tạo bill (chờ duyệt nếu không có quyền duyệt), chia tiền không
  lệch, QR chuyển khoản, người ứng tiền xác nhận; bill đã duyệt mà đổi số tiền
  phải duyệt lại; nhắc nợ; thống kê.
- **Gen và thành viên**: chuyển gen 5 bước, ghi chú bàn giao, danh bạ, hồ sơ và
  lịch sử vai trò. Rời CLB là soft delete (cựu thành viên): mất mọi vai trò, rời
  mọi dự án và task chưa xong, vẫn đăng nhập để trả nợ. Quy trình rời diễn ra
  bên ngoài hệ thống.
- **Thông báo trong app**: sự kiện bill, thông báo tay theo vai trò hoặc người,
  yêu cầu xác nhận, gửi kèm email; chỉ người gửi và admin thu hồi.
- **Sự kiện và điểm danh QR** (mã chỉ sống khi màn trình chiếu mở).
- **Công việc (Kanban)**: dự án ban theo gen và sự kiện, thành viên dự án,
  kéo thả, nộp và duyệt, bình luận, nhắc hạn, lưu trữ dự án, "Thêm cả ban".

**Test**: 455 api · 75 frontend · 13 công cụ di trú.

## Chưa làm

- Đăng ký dự thi HBAAC trên web (hiện trỏ Google Form)
- Web Push khi không mở app
- Trả một phần một khoản nợ; chuyển khoản nợ của người rời sang người khác
- Phân trang và tìm kiếm bill
- Xoá cột cũ `members.role` (không còn đọc, cần dựng lại bảng)
- Bộ test Playwright lưu trong repo (hiện chạy tay)
- Hồ sơ thành viên mở rộng: đã chốt là định hướng, chưa làm
