# Trạng thái dự án

Cập nhật: 25/09/2026. File này nói **hiện tại đang ở đâu** và **việc gì tiếp theo**.
Kiến trúc và quy ước nằm ở [CLAUDE.md](CLAUDE.md); lý do của các quyết định nằm ở
[docs/decisions.md](docs/decisions.md).

## Đang chạy

| | |
|---|---|
| Site | https://hbac.ndlxiv.workers.dev |
| Repo | github.com/ndlxiv/hbac (private) |
| Worker | `hbac` |
| D1 | `hbac` — id `034adf7d-3b4d-4fc7-8c27-3167fcce6a86` (APAC) |
| KV | `CACHE` — id `f55b12e2bb5c4d93a40c42aa1ea41321` |
| Cron | `0 2 * * *` nhắc nợ · `0 13 * * *` digest duyệt (UTC = 09:00/20:00 giờ VN) |
| Secret | `AUTH_SECRET`, `CONFIG_ENCRYPTION_KEY` — đặt qua `wrangler secret`, không có trong repo |

Dữ liệu hiện có: 1 tài khoản admin, 16 ngân hàng, 1 bài viết mẫu, 8 khoá cấu hình.
**Chưa có dữ liệu tài chính thật.**

```bash
npm ci
npm run build -w @hbac/contract
cp api/.dev.vars.example api/.dev.vars   # điền AUTH_SECRET và CONFIG_ENCRYPTION_KEY
npm run db:migrate:local
npm run build && npm run dev             # http://127.0.0.1:8787

npm run deploy                           # build + wrangler deploy
```

## Bản đang chạy

Production chạy `main` tới commit đường dẫn tiếng Anh (deploy 26/09/2026,
version `66c3b688`, migration tới `0009`).

⚠️ **Branch `feat/generations-handover` chưa push, chưa deploy** (gen, cựu thành
viên, chuyển gen, danh bạ, màn Cài đặt theo tab, email Gmail, video recap). Khi
quyết định deploy:

```bash
git switch main && git merge --ff-only feat/generations-handover
npm run db:migrate:remote        # migration 0010_generations
npm run deploy
```

Sau đó: vào Cài đặt → Hệ thống sửa **Địa chỉ website** thành
`https://hbac.ndlxiv.workers.dev` (production đang là `hbac-finance.pages.dev`,
link trong email sẽ sai); Gen & bàn giao → đổi tên "Gen hiện tại" thành tên
thật; Cài đặt → Email nhập App Password.

Trước đó (25/09): Đã kiểm tra trên production: trang công khai, ranh giới 401 của API
thành viên, admin đăng nhập được với vai trò Quản trị viên sau khi chuyển sang
RBAC. Bản sao lưu D1 trước khi chạy `0008` nằm ngoài repo, không commit.

## Nội dung trang công khai: sửa trên web

Số liệu, hoạt động, đợt tuyển thành viên và toàn bộ thông tin HBAAC sửa tại
**Nội dung trang** (`/site-content`), cho người có quyền `site.manage` (Quản trị
viên, Ban truyền thông). Không cần deploy.

- **Đợt tuyển có công tắc bật/tắt.** Đến mùa thì nhập ngày mở/đóng đơn và các
  mốc, rồi bật; hết mùa thì tắt. Nút "Đăng ký ngay" và trạng thái các mốc tự
  chạy theo giờ Việt Nam.
- ⚠️ Nội dung đang seed vẫn là **chữ mẫu** do Claude dựng khung (số thành viên,
  năm thành lập, lịch và giải thưởng HBAAC, FAQ, link form `https://forms.gle/`).
  Sửa lại trên web trước khi công bố.
- Còn trong code: địa chỉ ở footer (`PublicFooter.tsx`, `CLUB.address`) và
  đoạn văn "HBAC là gì?" (`About.tsx`). Email và link mạng xã hội là thông tin
  thật (`SocialLinks.tsx`).

## Việc tiếp theo, theo thứ tự

1. ~~Đổi mật khẩu admin~~: đã đổi (25/09 12:57 UTC). `/tmp/adminpw.txt` không
   còn đúng, nên xoá file đó.
2. **Cấu hình email** (Cài đặt → Cấu hình email), bấm "Gửi thử cho tôi" để xác
   nhận. **Bắt buộc trước khi mời thành viên** — họ đặt mật khẩu qua OTP.
   Lưu ý: `workers.dev` không cấu hình được SPF/DKIM nên thư dễ vào Spam.
3. **Sửa nội dung mẫu** ở bảng trên.
4. **Import dữ liệu từ Google Sheet cũ** — xem [docs/migration.md](docs/migration.md).
   Sheet **không bị sửa**; công cụ từ chối thay vì đoán; **phải đối soát tổng nợ
   trước và sau khi import**.
5. **Tên miền riêng** — đổi `PUBLIC_APP_URL` trong bảng `system_config`, không
   phải sửa code. Cần cho SPF/DKIM.
6. **CI GitHub Actions** đang `startup_failure`. Workflow hợp lệ và GitHub đã nhận
   diện; nguyên nhân gần như chắc chắn là phút Actions cho repo private. Kiểm tra
   ở github.com/settings/billing. **Không ảnh hưởng site đang chạy.**

## Đã làm, đã kiểm chứng

- Ranh giới công khai: `/api/public/*` mở, `/api/app-data|dashboard|logs|posts`
  trả 401. Bài nháp trả 404. Response công khai không chứa email hay số tài khoản.
- Thẻ `og:` lấy đúng tiêu đề/mô tả từ D1 — link chia sẻ có preview thật.
- Chia tiền: phần dư chia cho người đầu, tổng split luôn bằng tổng bill.
- Duyệt thanh toán: **chỉ người ứng tiền**, admin không duyệt thay được.
- Sửa/huỷ bill theo trạng thái; bill đã có người trả thì không huỷ được.
- Mọi lỗi (401/403/429/5xx) đều vào `system_log` kèm tên người gây ra.
- Mật khẩu SMTP mã hoá AES-256-GCM trong D1.
- **Phân quyền RBAC** (local, Playwright): ma trận quyền từng action đúng theo vai
  trò; không tự cấp được vai trò Quản trị viên, không gỡ được vai trò mạnh hơn
  mình; không bỏ/ngừng được Quản trị viên cuối cùng; đổi vai trò có hiệu lực
  ngay trong tab đang mở, không cần đăng nhập lại.
- **Thông báo** (local, Playwright): đủ 12 loại sự kiện đến đúng người; thông
  báo theo vai trò chỉ tới đúng vai trò; thu hồi xoá khỏi hộp thư người nhận;
  không xoá/đánh dấu được thông báo của người khác; nhắc nợ vẫn vào hộp thư khi
  email lỗi; cron dọn thông báo đã đọc > 90 ngày.
- **Ảnh R2** (local, Playwright): ảnh 8,8 MB được thu về WebP 1600px rồi tải lên;
  HTML đổi đuôi .png và SVG bị từ chối; ảnh trùng không lưu hai lần; khách vãng
  lai xem được ảnh bìa và ảnh trong bài; `og:image` là URL tuyệt đối; ảnh đang
  dùng không xoá được; chặn path traversal.

- **Nội dung trang** (local, Playwright): Ban truyền thông sửa số liệu, thêm thẻ
  hoạt động, sửa HBAAC; khách vãng lai thấy ngay. Công tắc tuyển gen ẩn/hiện cả
  mục lẫn link trên menu. Nút đăng ký đi đúng ba trạng thái (chưa mở / đang mở /
  đã đóng) theo ngày; mốc "đang diễn ra" đúng. Link `http` bị từ chối; thành
  viên thường bị 403; endpoint công khai không lộ tên người sửa.

- **Gen & chuyển gen** (local, Playwright, branch chưa deploy): Thủ quỹ viết ghi
  chú bàn giao; admin chạy wizard (dán danh sách người mới có dòng lỗi, 2 người
  rời trong đó 1 người còn được nợ, chuyển Thủ quỹ cho người mới); người mới
  nhận vai trò, thấy menu theo quyền, đọc được ghi chú; người rời thành cựu
  thành viên: vẫn thu tiền được, không có Tạo bill, bị từ chối nếu cố tạo; danh
  bạ lọc gen/cựu, tìm không dấu; lịch sử vai trò đúng; không tự khoá được quyền
  quản trị.
- **Cài đặt theo tab, email Gmail, video recap** (local, Playwright): quyền từng
  tab, giá trị sai bị từ chối, App Password sai được giải thích; video chỉ nạp
  iframe khi bấm phát, không vi phạm CSP.

- **Kanban giao việc** (27/09/2026, local, Playwright, branch `feat/kanban`, chưa
  deploy, cần migration `0014_tasks`): tạo task giao 2 người kèm link Sheet/Drive;
  người được giao kéo sang Đang làm, kéo sang Hoàn thành bị từ chối, nộp kèm ghi
  chú, bình luận; người giao mở từ thông báo, trả lại (bắt buộc ghi chú), duyệt;
  hộp thư đủ các loại thông báo; nhắc hạn ngày mai qua cron 9h; cựu thành viên
  không thấy mục và bị chuyển về Cá nhân; iPhone không tràn ngang; sidebar 13 mục
  vừa màn 1366x768.

**404 test**: 340 api · 51 frontend · 13 công cụ di trú.

## Chưa làm

- Tính năng thành viên mở rộng (hồ sơ đầy đủ, điểm danh, cơ cấu ban theo khoá) —
  đã chốt là **định hướng, chưa dev**
- Đăng ký dự thi HBAAC trên web (hiện trỏ Google Form)
- Gửi kèm email cho thông báo thủ công; Web Push khi không mở app
- Xoá cột cũ `members.role` (không còn đọc, cần dựng lại bảng)
- Trả một phần một khoản nợ; chuyển khoản nợ của người rời sang người khác
- Thành viên tự bấm "xin rời CLB" (hiện admin làm thay)
- Trả một phần, phân trang bill, tìm kiếm bill
- e2e Playwright commit được
