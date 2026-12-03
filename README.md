# HBAC

[![CI](https://github.com/ndlxiv/hbac/actions/workflows/ci.yml/badge.svg)](https://github.com/ndlxiv/hbac/actions/workflows/ci.yml)
[![Deploy](https://github.com/ndlxiv/hbac/actions/workflows/deploy.yml/badge.svg)](https://github.com/ndlxiv/hbac/actions/workflows/deploy.yml)
![Node](https://img.shields.io/badge/node-22-339933?logo=node.js&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)
![License](https://img.shields.io/badge/license-proprietary-lightgrey)

Website và hệ thống nội bộ của CLB HBAC (HUST Business Analytics Club): trang giới thiệu, tin tức, trang cuộc thi
HBAAC và khu thành viên (thu chi, sự kiện, công việc, tài liệu, gửi mail). Toàn bộ chạy trên **Cloudflare** trong
**một Worker**: một lần deploy, không có CORS. React + Vite ở frontend, Hono + D1 + KV + R2 + Durable Objects ở API.

| Môi trường | Địa chỉ | Nhánh |
|---|---|---|
| Production | https://hbac.io.vn | `main` |
| Staging | https://staging.hbac.io.vn (cùng code, dữ liệu riêng, mọi mail về một hộp thư) | `staging` |

Đang ở đâu và việc tiếp theo: [STATUS.md](STATUS.md).

## Bắt đầu

Cần Node.js 22 (`.nvmrc`; tối thiểu 20) và Git. Không cần tài khoản Cloudflare hay mail để chạy ở máy.

```bash
git clone https://github.com/ndlxiv/hbac.git && cd hbac
npm ci
npm run build -w @hbac/contract && npm run build -w @hbac/article   # các package khác đọc kiểu từ đây
cp api/.dev.vars.example api/.dev.vars   # rồi điền AUTH_SECRET (tối thiểu 32 ký tự)
npm run db:migrate:local && npm run build && npm run dev   # http://localhost:8787
```

Chỉ làm giao diện, không cần Worker hay cơ sở dữ liệu: `VITE_USE_MOCK=1 npm run dev:frontend`.

## Lệnh hay dùng

| Lệnh | Việc |
|---|---|
| `npm run dev` | Chạy Worker ở máy (`wrangler dev`, cổng 8787) |
| `npm run build` | Build hợp đồng rồi frontend |
| `npm run typecheck` | `tsc -b` toàn repo |
| `npm run lint` | ESLint, số cảnh báo chỉ được giảm |
| `npm run test` | Test của mọi workspace |
| `npm run e2e` | Playwright trên app thật ở máy (chạy `npm run build` trước) |
| `npm run db:migrate:local` | Áp migration vào D1 ở máy |
| `npm run deploy:staging` | Deploy tay lên staging |

## Làm việc và triển khai

```
nhánh tính năng ──PR──► staging ──Actions──► staging.hbac.io.vn
                           └──PR──► main ──Actions──► hbac.io.vn
```

- Tạo nhánh từ `staging`, mở PR vào `staging`; mỗi PR chạy CI đầy đủ. Production chỉ nhận code đã chạy ở staging.
- Commit theo [Conventional Commits](https://www.conventionalcommits.org/). Người mới đọc [CONTRIBUTING.md](CONTRIBUTING.md).
- Cùng một cơ sở dữ liệu chứa tin tức công khai và tài khoản ngân hàng của thành viên: đọc
  [`.agents/rules/public-surface.md`](.agents/rules/public-surface.md) trước khi chạm phần xem được khi chưa đăng nhập.
- Không commit secret. Phát hiện lỗ hổng: báo riêng cho người giữ repo (`@ndlxiv`), không mở issue công khai.

## Tài liệu

| Tài liệu | Nội dung |
|---|---|
| [`docs/decisions.md`](docs/decisions.md) | Các quyết định đã chốt; **ưu tiên cao nhất** khi các nguồn khác nhau |
| [`docs/README.md`](docs/README.md) | Mục lục tài liệu kỹ thuật, cài đặt local, đặc tả API và mẫu Wiki |
| [`docs/workflow.md`](docs/workflow.md) | Quy trình quản lý dự án trên GitHub: Wiki, mẫu đầu việc, bảng tiến độ và PR |
| [GitHub Wiki](https://github.com/ndlxiv/hbac/wiki) | Tài liệu nghiệp vụ, luồng xử lý, link design UI/UX và quy tắc nghiệp vụ chung |
| [AGENTS.md](AGENTS.md) | Kiến trúc, cấu trúc thư mục, quy ước và lý do của từng phần |
| [`docs/architecture.md`](docs/architecture.md) | Sơ đồ, các điểm nối, mô hình dữ liệu, xác thực |
| [`.agents/rules/`](.agents/rules) | Quy tắc theo loại thay đổi: phần công khai, hợp đồng API, deploy, giao diện |
| [`.agents/rules/deploy.md`](.agents/rules/deploy.md) | Secret, migration, tên miền, quay lại bản trước |
| [STATUS.md](STATUS.md) | Trạng thái hiện tại và việc tiếp theo |
| [`docs/google-sheets.md`](docs/google-sheets.md) | Kết nối Google Sheets cho gửi mail |
| [`docs/mail-replies.md`](docs/mail-replies.md) | Nhận và trả lời phản hồi mail trên web |

## Giấy phép

Mã nguồn đóng, giữ mọi quyền: xem [LICENSE](LICENSE). Tên, logo, ảnh và nội dung của HBAC và HBAAC không thuộc phạm vi
này; thư viện và font bên thứ ba giữ giấy phép riêng của chúng.
