# HBAC Hub

Website và hệ thống nội bộ của CLB HBAC, chạy hoàn toàn trên **Cloudflare** trong một Worker duy nhất.

| | Ai dùng | Địa chỉ |
|---|---|---|
| Trang giới thiệu CLB, tin tức, đăng ký tham gia | Công khai | `/`, `/news`, `/join` |
| Trang cuộc thi HBAAC | Công khai | `/hbaac` |
| Khu thành viên | Đăng nhập | `/portal` và các màn bên dưới |

**Production:** https://hbac.io.vn · **Staging:** https://staging.hbac.io.vn (cùng code, dữ liệu riêng, mọi mail về một hộp thư) · **Trạng thái và việc tiếp theo:** [STATUS.md](STATUS.md)

## Khu thành viên làm được gì

| Nhóm | Màn hình |
|---|---|
| Cá nhân | Cá nhân (khoản cần trả, việc sắp tới), Thông báo, hồ sơ và Cài đặt tài khoản |
| Thu chi | Thu/Chi, Tạo khoản (chia cho thành viên hoặc quỹ CLB hoàn), Duyệt, mã QR VietQR, nhắc thanh toán, Thống kê |
| Hoạt động | Sự kiện và điểm danh bằng QR trực tiếp, Công việc (bảng Kanban theo dự án) |
| Nội dung | Tài liệu (quy trình, biểu mẫu), Bài viết cho trang tin, Gửi mail (đợt gửi, hẹn giờ, mẫu mail, form Google tự động) |
| Quản trị | Thành viên, Ban, vai trò và quyền, Gen và bàn giao, nội dung trang công khai, Nhật ký |

Quyền theo vai trò (RBAC): quản trị viên ghép quyền thành vai trò rồi gán cho thành viên, có hiệu lực ngay.

## Kiến trúc

```
Một Worker:
  [assets]     → frontend/dist      SPA (React)
  /api/*       → Hono               API, khai báo một lần trong shared/contract
  scheduled()  → Cron Triggers      hàng đợi mail mỗi 5 phút, việc theo giờ
       ├── D1               dữ liệu
       ├── KV               mã OTP, chống dò mật khẩu, khoá tạm hàng đợi
       ├── R2               ảnh bài viết, ảnh đại diện, minh chứng khoản
       ├── Durable Objects  kênh trực tiếp (công việc, thông báo, điểm danh)
       └── SMTP qua cloudflare:sockets, cổng 465
```

| Workspace | Vai trò |
|---|---|
| `frontend/` | React 18, Vite, TypeScript, Tailwind, React Query, react-router |
| `api/` | Cloudflare Worker: Hono, D1, KV, R2, Durable Objects, Cron |
| `shared/contract/` | Hợp đồng API: mọi action (method, path, args, quyền), sinh ra cả client lẫn route |
| `e2e/` | Playwright chạy app thật ở máy (Worker, D1, KV), không cần tài khoản mail |
| `tools/` | Ngân sách bundle, làm mới staging, công cụ di trú Sheets → D1 |

Chi tiết: [CLAUDE.md](CLAUDE.md) (quy ước và lý do của từng phần), [`docs/architecture.md`](docs/architecture.md) (sơ đồ).

## Bắt đầu

**Người mới vào repo:** đọc [CONTRIBUTING.md](CONTRIBUTING.md) trước (quyền, nhánh, quy tắc).

Cần Node 22 (`.nvmrc`).

```bash
npm ci
npm run build -w @hbac/contract

cp api/.dev.vars.example api/.dev.vars   # điền AUTH_SECRET (>= 32 ký tự)
npm run db:migrate:local
npm run build
npm run dev                              # http://localhost:8787, SPA và API cùng lúc

VITE_USE_MOCK=1 npm run dev:frontend     # chỉ giao diện, dữ liệu giả, không cần Worker
```

## Lệnh hay dùng

```bash
npm run typecheck        # tsc -b toàn repo; biến, import, tham số không dùng cũng là lỗi
npm run test             # test mọi workspace
npm run build && npm run e2e   # app thật ở máy; E2E_CHANNEL=chrome dùng Chrome đã cài
npm run budget           # ngân sách bundle (chạy sau build)

npm run db:migrate:local
npm run db:migrate:staging
npm run db:migrate:remote
```

## Nhánh và deploy

```
nhánh của bạn ──PR──► staging ──deploy──► staging.hbac.io.vn
                         └──PR──► main ──deploy──► hbac.io.vn
```

- `.github/workflows/deploy.yml` migrate rồi deploy khi có push vào `staging` hoặc `main`. `main` bị từ chối nếu khác `staging`, nên production chỉ chạy code đã chạy ở staging.
- Cần hai secret của repo: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.
- **GitHub Actions hiện chưa chạy được trên repo này** (lỗi tài khoản), nên đang deploy bằng tay: `npm run deploy:staging`, rồi `npm run deploy` khi quyết lên production.
- Chi tiết, secret, migration nguy hiểm, tên miền: [`.claude/rules/deploy.md`](.claude/rules/deploy.md).

## Email

Nhà cung cấp chọn bằng `MAIL_PROVIDER` trong bảng `system_config` (`smtp` hoặc `resend`), đổi là có hiệu lực ngay. SMTP trên Workers: **cổng 25 bị chặn**, và **dùng 465 (implicit TLS)** chứ không phải 587 vì `startTls` trên workerd có lỗi. Ở máy, `MAIL_PROVIDER = 'log'` ghi mail vào nhật ký thay vì gửi.

## Tài liệu

| File | Nội dung |
|---|---|
| [`docs/decisions.md`](docs/decisions.md) | Quyết định đã chốt, **ưu tiên cao nhất** |
| [CLAUDE.md](CLAUDE.md) | Kiến trúc, quy ước, lý do của từng phần (cho cả người và Claude Code) |
| [`.claude/rules/`](.claude/rules) | Quy tắc theo loại thay đổi: phần công khai, hợp đồng API, deploy, giao diện |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Cách làm cùng repo |
| [STATUS.md](STATUS.md) | Đang ở đâu, việc tiếp theo |
| [`implementation-plan.md`](implementation-plan.md) | Kế hoạch từng đợt (Plan A … CB) |
| [`docs/architecture.md`](docs/architecture.md) | Sơ đồ, các seam, mô hình dữ liệu, xác thực |
| [`docs/migration.md`](docs/migration.md) | Chuyển dữ liệu từ Google Sheets (đã xong, giữ để tham khảo) |
| [`docs/google-sheets.md`](docs/google-sheets.md) | Kết nối Google Sheets cho Gửi mail |
