# HBAC Finance Hub

Ứng dụng quản lý tài chính / chia tiền cho câu lạc bộ: tạo bill, chia tiền theo
thành viên, sinh mã QR chuyển khoản (VietQR), gửi email thông báo & nhắc nợ,
xác nhận thanh toán.

> **Live:** https://hbac-finance.vercel.app/

## Kiến trúc

| Workspace | Vai trò | Deploy |
|---|---|---|
| `frontend/` | React 18 + Vite + TypeScript, Tailwind v3 | Vercel |
| `backend/` | Google Apps Script — API + Google Sheets làm database | `clasp` |
| `mailer/` | Service SMTP (Node + nodemailer) | Vercel (project riêng) |
| `shared/contract/` | Hợp đồng API: 30 action, domain types, mã lỗi | — |

Sơ đồ đầy đủ: [`docs/architecture.md`](docs/architecture.md).

**Hai điểm nối quan trọng:**

- `shared/contract` là nguồn sự thật duy nhất. Client frontend và bảng dispatch
  backend đều **sinh ra** từ đó; CI fail nếu lệch. Thêm endpoint = sửa một file.
- `Transport` tách UI khỏi Apps Script. Không màn hình nào biết backend là gì;
  đổi sang REST/Supabase sau này là viết một transport mới và sửa một dòng.

## Bắt đầu

```bash
npm ci
npm run build -w @hbac/contract

npm run dev                      # chạy với backend thật
VITE_USE_MOCK=1 npm run dev      # chạy offline hoàn toàn, dữ liệu giả
```

## Lệnh hay dùng

```bash
npm run build            # contract -> frontend
npm run typecheck        # tsc -b toàn repo
npm run test             # 56 test trên 3 workspace
npm run check:contract   # bắt lệch giữa contract và backend

npm run deploy:backend   # clasp push && clasp deploy
npm run deploy:mailer    # vercel --prod
vercel --prod            # frontend (từ thư mục gốc)
```

## Email

Mặc định gửi bằng `MailApp` của Apps Script (trần 100 mail/ngày với Gmail
thường). Bật SMTP thật bằng cách đổi `MAIL_TRANSPORT` thành `smtp` trong sheet
`SystemConfig` — có hiệu lực ngay, không cần redeploy, và lùi lại cũng vậy.

Chi tiết: [`mailer/README.md`](mailer/README.md).

## Tài liệu

| File | Nội dung |
|---|---|
| [`docs/decisions.md`](docs/decisions.md) | Quyết định đã chốt — **ưu tiên cao nhất** khi có mâu thuẫn |
| [`docs/architecture.md`](docs/architecture.md) | Sơ đồ, các điểm nối, mô hình dữ liệu, auth |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | Việc còn lại theo P0–P3 |
| [`docs/DEPLOY.md`](docs/DEPLOY.md) | Hướng dẫn deploy chi tiết |
| [`CLAUDE.md`](CLAUDE.md) | Hướng dẫn cho Claude Code |
