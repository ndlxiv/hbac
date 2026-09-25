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

## ⚠️ Nội dung trên trang công khai hiện là chữ mẫu

Số thành viên, năm thành lập, lịch trình cuộc thi, giải thưởng, FAQ — **toàn bộ do
Claude bịa ra để dựng khung**. Phải sửa cho đúng trước khi công bố. Đều là hằng số ở
đầu file:

| File | Hằng số |
|---|---|
| `frontend/src/public/sections/About.tsx` | `STATS` |
| `frontend/src/public/sections/Activities.tsx` | `ACTIVITIES` |
| `frontend/src/public/sections/Recruitment.tsx` | `SEASON`, `OPEN`, `APPLY_URL`, `STEPS` |
| `frontend/src/public/CompetitionPage.tsx` | `HBAAC`, `TIMELINE`, `PRIZES`, `FAQ` |
| `frontend/src/public/components/PublicFooter.tsx` | `CLUB` (email, địa chỉ, Facebook) |

## Việc tiếp theo, theo thứ tự

1. **Đổi mật khẩu admin.** Mật khẩu tạm sinh lúc deploy, nằm ở `/tmp/adminpw.txt`
   trên máy đã deploy. Đăng nhập rồi đổi ở Cài đặt.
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

**105 test**: 79 api · 14 frontend · 12 công cụ di trú.

## Chưa làm

- Tính năng thành viên mở rộng (hồ sơ đầy đủ, điểm danh, cơ cấu ban theo khoá) —
  đã chốt là **định hướng, chưa dev**
- Đăng ký dự thi HBAAC trên web (hiện trỏ Google Form)
- Upload ảnh lên R2 (hiện dán URL)
- Tab cho màn Cài đặt (đã phân tích, khuyến nghị tab trong trang — xem lịch sử
  `implementation-plan.md`)
- Trả một phần, phân trang bill, tìm kiếm bill
- e2e Playwright commit được
