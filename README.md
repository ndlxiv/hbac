# HBAC Hub

[![CI](https://github.com/ndlxiv/hbac/actions/workflows/ci.yml/badge.svg)](https://github.com/ndlxiv/hbac/actions/workflows/ci.yml)
[![Deploy](https://github.com/ndlxiv/hbac/actions/workflows/deploy.yml/badge.svg)](https://github.com/ndlxiv/hbac/actions/workflows/deploy.yml)
![Node](https://img.shields.io/badge/node-22-339933?logo=node.js&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)
![License](https://img.shields.io/badge/license-proprietary-lightgrey)

Website và hệ thống nội bộ của CLB HBAC (HUST Business Analytics Club): trang giới thiệu, tin tức, trang cuộc thi
HBAAC và khu thành viên (thu chi, sự kiện, công việc, tài liệu, gửi mail). Toàn bộ chạy trên **Cloudflare** trong
**một Worker**: một lần deploy, không có CORS.

| Môi trường | Địa chỉ | Nhánh |
|---|---|---|
| Production | https://hbac.io.vn | `main` |
| Staging | https://staging.hbac.io.vn (cùng code, dữ liệu riêng, mọi mail về một hộp thư) | `staging` |

Đang ở đâu và việc tiếp theo: [STATUS.md](STATUS.md).

## Mục lục

- [Tính năng](#tính-năng)
- [Công nghệ](#công-nghệ)
- [Kiến trúc](#kiến-trúc)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Bắt đầu](#bắt-đầu)
- [Lệnh](#lệnh)
- [Kiểm thử](#kiểm-thử)
- [CI/CD và triển khai](#cicd-và-triển-khai)
- [Bảo mật](#bảo-mật)
- [Đóng góp](#đóng-góp)
- [Tài liệu](#tài-liệu)
- [Giấy phép](#giấy-phép)

## Tính năng

**Công khai** (không cần đăng nhập)

- Trang chủ CLB và tin tức theo chuyên mục (`/`, `/news`)
- Trang cuộc thi HBAAC (`/hbaac`); chữ và ảnh của các trang công khai cố định trong code
  (`shared/contract/src/site-content-data.ts`), đổi bằng một lần deploy
- SEO cho trang một trang: thẻ meta và JSON-LD viết từ server, `robots.txt`, `sitemap.xml`, xem trước khi chia sẻ link

**Khu thành viên** (đăng nhập, phân quyền theo vai trò)

| Nhóm | Chức năng |
|---|---|
| Cá nhân | Khoản cần trả, việc sắp tới, thông báo trong app (đẩy trực tiếp), hồ sơ, cài đặt tài khoản |
| Thu chi | Tạo khoản (chia cho thành viên hoặc quỹ CLB hoàn), duyệt, mã VietQR, nhắc thanh toán, minh chứng, thống kê |
| Hoạt động | Sự kiện và điểm danh bằng QR trực tiếp, công việc theo dự án (Kanban, cập nhật thời gian thực) |
| Nội dung | Tài liệu nội bộ, bài viết cho trang tin, gửi mail hàng loạt (mẫu, hẹn giờ, duyệt, Google Sheets, form tự động, đọc và trả lời phản hồi trên web) |
| Quản trị | Thành viên, Ban, vai trò và quyền, cấp tạm (đăng 1 bài, gửi 1 đợt mail), chuyển gen, dữ liệu phân tích, nhật ký |

Quyền theo vai trò (RBAC): quản trị viên ghép quyền thành vai trò rồi gán cho thành viên; thay đổi có hiệu lực ngay,
không cần đăng nhập lại. Ban chỉ để nhóm người; một vai trò có thể thêm quyền cho người giữ nó khi họ ở một Ban nhất
định (ví dụ Trưởng ban Truyền thông cấp tạm đăng bài).

## Công nghệ

| Lớp | Công nghệ |
|---|---|
| Giao diện | React 18, TypeScript, Vite, Tailwind CSS 3, TanStack React Query, React Router |
| API | Cloudflare Workers, Hono |
| Dữ liệu | D1 (SQLite), KV, R2, Durable Objects |
| Mail | SMTP qua `cloudflare:sockets` (cổng 465), Cloudflare Email Service hoặc Resend; tài khoản chính và dự phòng |
| Chống bot | Cloudflare Turnstile |
| Kiểm thử | Vitest, Playwright, axe |
| CI/CD | GitHub Actions, Wrangler |

## Kiến trúc

```mermaid
flowchart LR
  Browser["Trình duyệt"] --> Worker
  subgraph Worker["Cloudflare Worker (hbac)"]
    Assets["[assets]: SPA React"]
    API["/api/*: Hono, route sinh từ hợp đồng"]
    Cron["scheduled(): mỗi giờ và mỗi phút"]
  end
  API --> D1[("D1")]
  API --> KV[("KV")]
  API --> R2[("R2")]
  API --> DO["Durable Objects: kênh trực tiếp"]
  API --> SMTP["SMTP 465"]
  Cron --> D1
```

- **Hợp đồng API là trung tâm.** `shared/contract/src/actions.ts` khai báo mỗi action một lần (method, path, tham số,
  quyền). Client của frontend và route của Worker đều sinh từ đó; test chặn mọi chỗ lệch.
- **Công khai và thành viên tách hẳn.** Phía công khai chỉ đọc `posts` (chữ các trang nằm trong code), không bao giờ chạm dữ liệu
  thành viên hay tiền (xem [`.agents/rules/public-surface.md`](.agents/rules/public-surface.md)).
- **Giờ Việt Nam ở mọi nơi.** Thời điểm lưu theo giờ VN; mọi chuyển đổi nằm trong `shared/contract/src/time.ts`.

Chi tiết: [`docs/architecture.md`](docs/architecture.md) và [AGENTS.md](AGENTS.md).

## Cấu trúc thư mục

```
.
├── frontend/            React SPA, Worker phục vụ bản build
│   └── src/
│       ├── public/      trang công khai (không có đăng nhập)
│       ├── pages/       màn hình khu thành viên
│       ├── services/    React Query hooks, nơi duy nhất gọi API
│       └── components/  thành phần dùng chung
├── api/                 Cloudflare Worker
│   ├── src/
│   │   ├── routes/      handler cho từng action
│   │   ├── domain/      luật nghiệp vụ
│   │   ├── db/          truy cập D1, nơi duy nhất có SQL
│   │   └── mail/        gửi mail, mẫu, hạn mức
│   ├── migrations/      migration D1
│   └── wrangler.toml
├── shared/contract/     hợp đồng API, kiểu dữ liệu, mã lỗi
├── e2e/                 Playwright chạy app thật ở máy
├── tools/               ngân sách bundle, làm mới staging, dựng vai trò CLB
└── docs/                quyết định, kiến trúc, hướng dẫn
```

## Bắt đầu

### Yêu cầu

- Node.js 22 (`.nvmrc`; tối thiểu 20) và npm
- Git
- Không cần tài khoản Cloudflare hay mail để chạy ở máy

### Cài đặt và chạy

```bash
git clone https://github.com/ndlxiv/hbac.git
cd hbac
npm ci
npm run build -w @hbac/contract          # các package khác đọc kiểu từ đây

cp api/.dev.vars.example api/.dev.vars   # rồi điền AUTH_SECRET
npm run db:migrate:local
npm run build                            # Worker phục vụ frontend/dist
npm run dev                              # http://localhost:8787, SPA và API cùng lúc
```

Chỉ làm giao diện, không cần Worker hay cơ sở dữ liệu:

```bash
VITE_USE_MOCK=1 npm run dev:frontend
```

### Biến môi trường

Ở máy, các biến nằm trong `api/.dev.vars` (bị Git bỏ qua). Trên Cloudflare, chúng là secret đặt bằng
`npx wrangler secret put <TÊN> --config api/wrangler.toml` (thêm `--env staging` cho staging).

| Biến | Bắt buộc | Ý nghĩa |
|---|---|---|
| `AUTH_SECRET` | Có | Khoá ký phiên đăng nhập, tối thiểu 32 ký tự (`openssl rand -hex 32`) |
| `CONFIG_ENCRYPTION_KEY` | Có | Mã hoá mật khẩu mail và khoá Google lưu trong cơ sở dữ liệu |
| `ENVIRONMENT` | Ở máy | `development`: tắt chuyển hướng tên miền, cho phép gửi mail vào nhật ký |
| `TURNSTILE_SECRET` | Không | Bật kiểm tra chống bot; để trống là tắt |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Không | Gửi mail thật; ở máy để trống và dùng `MAIL_PROVIDER = 'log'` |
| `MAIL_REDIRECT_TO` | Staging | Mọi mail của staging về một địa chỉ này |

Hành vi lúc chạy (nhà cung cấp mail, lịch nhắc, công tắc kênh trực tiếp) đọc từ bảng `system_config`, đổi là có hiệu
lực ngay, không cần deploy.

## Lệnh

| Lệnh | Việc |
|---|---|
| `npm run dev` | Chạy Worker ở máy (`wrangler dev`, cổng 8787) |
| `npm run build` | Build hợp đồng rồi frontend |
| `npm run typecheck` | `tsc -b` toàn repo |
| `npm run lint` | ESLint, tối đa 31 cảnh báo |
| `npm run test` | Test của mọi workspace |
| `npm run e2e` | Playwright trên app thật ở máy (chạy `npm run build` trước) |
| `npm run budget` | Kiểm tra ngân sách kích thước bundle |
| `npm run db:migrate:local` | Áp migration vào D1 ở máy |
| `npm run db:migrate:staging` | Áp migration lên staging |
| `npm run deploy:staging` | Deploy tay lên staging |
| `npm run staging:refresh` | Chép dữ liệu production sang staging (chỉ khi được yêu cầu) |

## Kiểm thử

| Bộ | Công cụ | Phạm vi |
|---|---|---|
| `api/test` | Vitest | Luật nghiệp vụ, phân quyền, hợp đồng API, ranh giới công khai, chia tiền, hàng đợi mail |
| `frontend/src` | Vitest | Logic thuần của màn hình, chữ trên giao diện |
| `e2e/tests` | Playwright, axe | Luồng thật trên Worker, D1 và KV ở máy; quét giao diện điện thoại và máy tính, sáng và tối |
| `tools/*.test.mjs` | `node:test` | Ngân sách bundle, thứ tự nạp dữ liệu khi làm mới staging, bảng vai trò CLB |

```bash
npm run test
npm run build && E2E_CHANNEL=chrome npm run e2e   # dùng Chrome đã cài thay vì tải trình duyệt
```

## CI/CD và triển khai

```
nhánh tính năng ──PR──► staging ──Actions──► staging.hbac.io.vn
                           └──PR──► main ──Actions──► hbac.io.vn
```

- **Mỗi PR** chạy `ci.yml`: typecheck, lint, test, build, ngân sách bundle và e2e.
- **Mỗi push vào `staging` hoặc `main`** chạy `deploy.yml`: CI, rồi migrate D1, rồi deploy môi trường đó.
- **Production chỉ nhận code đã chạy ở staging**: `deploy.yml` từ chối `main` nếu khác `staging`.
- **Merge vào `main` là lên production ngay.** Muốn duyệt tay từng lần, đặt Required reviewers cho environment
  `production` trong Settings → Environments.
- Repo cần hai secret: `CLOUDFLARE_API_TOKEN` (mẫu "Edit Cloudflare Workers" thêm D1 Edit) và `CLOUDFLARE_ACCOUNT_ID`.
- Migration dựng lại bảng, tên miền, TLS, Turnstile và cách quay lại bản trước:
  [`.agents/rules/deploy.md`](.agents/rules/deploy.md).

## Bảo mật

- Cùng một cơ sở dữ liệu chứa tin tức công khai và tài khoản ngân hàng của thành viên. Mọi thay đổi chạm phần xem
  được khi chưa đăng nhập phải đọc [`.agents/rules/public-surface.md`](.agents/rules/public-surface.md); test chặn
  việc thêm action công khai mà không có quyết định rõ ràng.
- Mật khẩu băm PBKDF2-SHA256; phiên là token HMAC, thu hồi được theo từng người; đăng nhập có Turnstile và giới hạn
  số lần thử.
- Không commit secret. Dữ liệu cá nhân của production không bao giờ nằm trong repo.
- Phát hiện lỗ hổng: báo riêng cho người giữ repo (`@ndlxiv`), không mở issue công khai.

## Đóng góp

Người mới đọc [CONTRIBUTING.md](CONTRIBUTING.md) trước: quyền, nhánh, cách thử trên staging.

- Tạo nhánh từ `staging`, mở PR vào `staging` theo [mẫu PR](.github/pull_request_template.md).
- Commit theo [Conventional Commits](https://www.conventionalcommits.org/): `feat(scope): ...`, `fix: ...`,
  `docs: ...`, `refactor: ...`, `test: ...`, `chore: ...`.
- Trước khi làm việc lớn, viết kế hoạch vào [`implementation-plan.md`](implementation-plan.md) và chờ duyệt.
- Chữ trên giao diện không dùng dấu chấm giữa và gạch dài
  (xem [`.agents/rules/ui-conventions.md`](.agents/rules/ui-conventions.md)).

## Tài liệu

| Tài liệu | Nội dung |
|---|---|
| [`docs/decisions.md`](docs/decisions.md) | Các quyết định đã chốt; **ưu tiên cao nhất** khi các nguồn khác nhau |
| [`.agents/rules/`](.agents/rules) | Quy tắc theo loại thay đổi: phần công khai, hợp đồng API, deploy, giao diện |
| [AGENTS.md](AGENTS.md) | Kiến trúc, quy ước và lý do của từng phần |
| [`docs/architecture.md`](docs/architecture.md) | Sơ đồ, các điểm nối, mô hình dữ liệu, xác thực |
| [STATUS.md](STATUS.md) | Trạng thái hiện tại và việc tiếp theo |
| [`implementation-plan.md`](implementation-plan.md) | Kế hoạch từng đợt |
| [`docs/google-sheets.md`](docs/google-sheets.md) | Kết nối Google Sheets cho gửi mail |
| [`docs/mail-replies.md`](docs/mail-replies.md) | Nhận và trả lời phản hồi mail trên web (Email Routing) |
| [`docs/performance.md`](docs/performance.md) | Ngân sách kích thước và tốc độ |

## Giấy phép

Mã nguồn đóng, giữ mọi quyền: xem [LICENSE](LICENSE). Bản quyền thuộc người viết code (`ndlxiv`); CLB HBAC được dùng
để vận hành hệ thống của mình. Không ai khác được sao chép, sửa, công bố hay phân phối khi chưa có sự đồng ý bằng
văn bản. Tên, logo, ảnh và nội dung của HBAC và HBAAC không thuộc phạm vi này; thư viện và font bên thứ ba giữ giấy
phép riêng của chúng.
