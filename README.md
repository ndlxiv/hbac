# HBAC Hub

Website và hệ thống nội bộ của CLB HBAC: trang giới thiệu, tin tức, trang cuộc
thi HBAAC (công khai) và khu thành viên khi đăng nhập. Khu thành viên gồm quản
lý thành viên, gen và bàn giao, vai trò, thông báo, và module tài chính (tạo
bill, chia tiền, mã QR VietQR, nhắc nợ, xác nhận thanh toán).

Chạy hoàn toàn trên **Cloudflare**.

## Kiến trúc

```
Một Worker duy nhất:
  [assets]     → frontend/dist   (SPA)
  /api/*       → Hono            (API)
  scheduled()  → Cron Triggers   (nhắc nợ, digest duyệt)
       ├── D1   dữ liệu
       ├── KV   OTP, chống brute-force
       └── SMTP qua cloudflare:sockets, cổng 465
```

| Workspace | Vai trò |
|---|---|
| `frontend/` | React 18 + Vite + TS + Tailwind, React Query + react-router |
| `api/` | Cloudflare Worker: Hono + D1 + KV + Cron |
| `shared/contract/` | Hợp đồng API: mọi action (method, path, args, auth) |
| `e2e/` | Playwright chạy app thật ở máy (Worker, D1, KV), không cần tài khoản mail |
| `tools/` | Công cụ di trú Sheets → D1 |

Sơ đồ đầy đủ: [`docs/architecture.md`](docs/architecture.md).

**Vì sao Cloudflare khả thi:** điểm chặn duy nhất là gửi mail. Apps Script không
mở được TCP socket — đó là lý do kiến trúc cũ phải có một service Node riêng chỉ
để nói SMTP. Workers thì mở được, nên SMTP nói thẳng và service đó bị xoá.

**Người mới vào repo:** đọc [CONTRIBUTING.md](CONTRIBUTING.md) (quyền, chạy ở máy, nhánh `staging` và `main`, CI/CD).

## Bắt đầu

```bash
npm ci
npm run build -w @hbac/contract

cp api/.dev.vars.example api/.dev.vars   # điền AUTH_SECRET (>= 32 ký tự)
npm run db:migrate:local
npm run build
npm run dev                              # http://127.0.0.1:8787 — SPA + API

VITE_USE_MOCK=1 npm run dev:frontend     # chỉ UI, dữ liệu giả, không cần DB
```

## Lệnh hay dùng

```bash
npm run typecheck        # tsc -b toàn repo
npm run test             # test mọi workspace
npm run deploy           # build + wrangler deploy (một lệnh, một Worker)

npm run db:migrate:local
npm run db:migrate:remote
```

## Email

Chọn nhà cung cấp bằng `MAIL_PROVIDER` trong bảng `system_config` (`smtp` hoặc
`resend`) — đổi là có hiệu lực ngay, không cần redeploy.

Hai ràng buộc của SMTP trên Workers: **cổng 25 bị chặn**, và **dùng 465
(implicit TLS)** chứ không phải 587 vì `startTls` trên workerd có bug.

## Chuyển dữ liệu từ Google Sheets

Xem [`docs/migration.md`](docs/migration.md). Tóm tắt: Sheet **không bị sửa**,
công cụ **từ chối thay vì đoán**, và tổng nợ nó in ra phải khớp với app cũ
trước khi import và với D1 sau khi import.

## Tài liệu

| File | Nội dung |
|---|---|
| [`docs/decisions.md`](docs/decisions.md) | Quyết định đã chốt — **ưu tiên cao nhất** |
| [`docs/architecture.md`](docs/architecture.md) | Sơ đồ, các seam, mô hình dữ liệu, auth |
| [`docs/migration.md`](docs/migration.md) | Quy trình cutover từ Sheets |
| [`CLAUDE.md`](CLAUDE.md) | Hướng dẫn cho Claude Code |
