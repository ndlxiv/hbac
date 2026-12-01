# Hướng dẫn cài đặt môi trường Local

## 1. Tổng quan

Hệ thống HBAC là monorepo (npm workspaces) chạy trên **một Cloudflare Worker** phục vụ đồng thời SPA (`frontend/dist`) và Hono API (`api/`), sử dụng D1 (SQLite) và KV ở môi trường local thông qua Wrangler. Không cần tài khoản Cloudflare hay mật khẩu SMTP để phát triển trên máy cá nhân (`MAIL_PROVIDER = 'log'`).

Xem thêm hướng dẫn cộng tác đầy đủ tại [`CONTRIBUTING.md`](../CONTRIBUTING.md).

## 2. Yêu cầu môi trường

- **Node.js:** 22 (theo [`.nvmrc`](../.nvmrc), tối thiểu Node 20)
- **npm:** đi kèm Node 22
- **Git:** trên Windows, clone với `git clone -c core.symlinks=true` để giữ symlink `.claude/skills -> .agents/skills`

## 3. Cấu trúc cài đặt nhanh

```bash
git clone https://github.com/ndlxiv/hbac.git
cd hbac
npm ci

# Build các package contract và article dùng chung
npm run build -w @hbac/contract && npm run build -w @hbac/article

# Tạo file biến môi trường local cho Worker
cp api/.dev.vars.example api/.dev.vars
# Mở api/.dev.vars và điền AUTH_SECRET (>= 32 ký tự), giữ ENVIRONMENT=development

# Chạy migration D1 local
npm run db:migrate:local

# Build frontend (Worker phục vụ frontend/dist) và khởi chạy
npm run build
npm run dev
```

Sau khi chạy `npm run dev`, truy cập ứng dụng (cả SPA và API) tại `http://localhost:8787`.

### Chế độ chỉ giao diện với dữ liệu giả

Nếu chỉ chỉnh sửa UI mà không cần chạy Worker hoặc D1:

```bash
VITE_USE_MOCK=1 npm run dev:frontend
```

## 4. Chi tiết biến môi trường & Cơ sở dữ liệu

| Thành phần | Vị trí / Lệnh | Ghi chú |
|---|---|---|
| Biến môi trường local | `api/.dev.vars` | Bị gitignore; mẫu ở `api/.dev.vars.example` |
| Áp migration local | `npm run db:migrate:local` | Áp dụng các file trong `api/migrations/` vào D1 local |
| Truy vấn D1 local | `npx wrangler d1 execute hbac --local --command "SELECT ..."` | Kiểm tra dữ liệu trực tiếp ở máy |
| Tài khoản quản trị local | Tham khảo `e2e/server.mjs` | Seed dòng `members` và vai trò hệ thống "Quản trị viên" |

## 5. Các lệnh kiểm tra trước khi mở PR

```bash
npx tsc -b                     # Typecheck toàn repo (báo lỗi biến/import thừa)
npm run lint                   # ESLint (React hooks + typescript-eslint)
npm run test                   # Unit tests tất cả workspaces
npm run build && npm run e2e   # End-to-end Playwright trên Worker + D1 + KV thật ở máy
```
