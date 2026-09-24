# Implementation Plan — Chuyển sang Cloudflare, bỏ Sheets + Apps Script

> **Trạng thái:** ĐÃ THI CÔNG XONG trên branch `refactor/cloudflare`. Phase A–H hoàn tất.
> Chưa deploy lên Cloudflare (chưa có tài khoản/tài nguyên) — xem mục 7.
> **Tham chiếu:** `BKCLab/ediploma-v5` — pattern gửi mail đa provider và cách tổ chức UI/UX.

## 1. Cloudflare có khả thi không? — Có, và khả thi trọn vẹn

Câu hỏi chặn duy nhất là **gửi mail**. Đây là nghịch lý thú vị: lý do trước đây phải đẻ ra service `mailer/` riêng là *Apps Script không mở được TCP socket*. **Cloudflare Workers thì mở được** (`cloudflare:sockets`), nên SMTP nói thẳng từ Worker — service mail riêng biến mất.

| Nhu cầu | Apps Script (cũ) | Cloudflare (mới) |
|---|---|---|
| Database | Google Sheets | **D1** (SQLite) — có transaction, index, SQL thật |
| API | `doPost` + `switch` | **Workers + Hono** — REST thật, status code thật |
| Frontend | Vercel (deploy riêng) | **Workers Static Assets** — cùng 1 Worker, **hết CORS** |
| Cache OTP / rate-limit | `CacheService` | **KV** (có TTL gốc) |
| Cron | Apps Script triggers | **Cron Triggers** |
| Secrets | `PropertiesService` | `wrangler secret` |
| SMTP | **không thể** → phải có service Node riêng | **`cloudflare:sockets`** → gửi thẳng, xoá `mailer/` |

**3 deploy target → 1.** Frontend và API vào chung một Worker: `assets` phục vụ SPA, Hono xử lý `/api/*`. Cùng origin nên **bỏ luôn được cái hack `Content-Type: text/plain`** dùng để né CORS preflight.

### Cảnh báo về SMTP trên Workers

- **Cổng 25 bị chặn.** Chỉ 587/465.
- **`startTls()` có bug đã biết** ([workerd#2712](https://github.com/cloudflare/workerd/issues/2712)) → **dùng cổng 465 (implicit TLS)**, không dùng 587/STARTTLS.
- Cloudflare Email Service có sẵn `smtp.mx.cloudflare.net:465`, đúng dạng implicit TLS. Nhưng nó là dịch vụ mới, nên **thiết kế theo interface đa provider** (đúng pattern ediploma) để không bị khoá vào một nhà cung cấp.

## 2. Học được gì từ `ediploma-v5`

### Mail (`infrastructure/email/`)

| Pattern | Áp dụng vào đây |
|---|---|
| `SendingEmailService` + nhiều impl (`smtp`/`aws`/`gmailoauth`), `SendingEmailCoordinator` định tuyến theo `provider` | `MailProvider` interface + `CloudflareSmtp` / `GenericSmtp` / `ResendHttp`, coordinator chọn theo config |
| Credential SMTP **mã hoá AES trong DB**, không để env | Secret ở `wrangler secret`; nếu sau này cho mỗi CLB tự cấu hình SMTP thì mã hoá bằng Web Crypto trước khi ghi D1 |
| `EmailQuotaDetector` dò vượt quota qua chuỗi lỗi (`5.4.5`, `daily sending quota exceeded`…) rồi ném exception riêng | Port nguyên sang TS — nhận diện quota để báo đúng thay vì "gửi lỗi" chung chung |
| Timeout kết nối/đọc/ghi tường minh | Bắt buộc trên Workers: socket treo sẽ ăn hết CPU time |

### UI/UX (`frontend/src/`)

Lấy: **react-query** (thay useEffect+useState+cache tự chế), **react-router-dom** (thay hash router tự viết), **react-hook-form + zod** (thay validate thủ công trong `CreateBill`), bố cục `pages/ routes/ services/ hooks/ store/`.

**Không lấy MUI.** HBAC đã có bản sắc riêng (palette `brand`/`navy`, Tailwind). Thay design system là phá thứ đang đúng, không liên quan gì tới mục tiêu.

## 3. Cấu trúc đích

```
frontend/          React 18 + Vite + TS + Tailwind
  src/
    pages/         màn hình (đổi tên từ features/)
    routes/        react-router config + guard theo role
    services/      react-query hooks bọc api client
    components/ hooks/ lib/ store/
api/               Cloudflare Worker  ← backend/ và mailer/ gộp vào đây
  src/
    index.ts       Hono app: assets SPA + /api/*, export scheduled()
    routes/        đăng ký route sinh từ contract
    domain/        auth, members, bills, approvals, queries  (port từ Code.gs)
    db/            D1 query, migrations/
    mail/          provider strategy + template + quota detector
    lib/           crypto (PBKDF2, HMAC), errors
  migrations/      0001_init.sql …
  wrangler.toml
shared/contract/   v2: thêm method + path, auth qua Bearer header
tools/             migrate-sheets-to-d1.mjs
```

`backend/` và `mailer/` bị xoá.

## 4. Những thay đổi có ý nghĩa, không chỉ là đổi hạ tầng

1. **Token sang `Authorization: Bearer`.** Hết chuyện `tokenArg` khi thì đầu, khi thì cuối, khi thì lồng trong payload. Contract sạch hẳn.
2. **Transaction thật.** `createBill` ghi bill + n split: trên Sheets phải dùng `LockService` và vẫn có thể để lại "bill mồ côi" (ROADMAP P1). D1 có `batch()` atomic → lỗi giữa chừng không để lại rác.
3. **Hết đọc cả sheet.** `getDataRange().getValues()` + quét tuyến tính (ROADMAP P2) → `WHERE` + index.
4. **Ràng buộc ở tầng DB.** `UNIQUE(email)`, `FOREIGN KEY`, `CHECK(amount > 0)` — thay vì chỉ validate trong code.
5. **PBKDF2** (Web Crypto, 100k vòng) thay vòng lặp digest tự chế của Apps Script.
6. **Hết trần 100 mail/ngày** của Gmail.

## 5. Lộ trình

| Phase | Nội dung |
|---|---|
| A | Workspace `api/`: wrangler + Hono + D1 schema + migrations |
| B | Port domain: auth, members, bills, queries, approvals sang TS |
| C | Mail: provider strategy + SMTP qua `cloudflare:sockets` + quota detector |
| D | Cron Triggers: nhắc nợ, digest duyệt |
| E | Contract v2 (method + path + Bearer), sinh route Hono |
| F | Frontend: HttpTransport, react-query, react-router, react-hook-form |
| G | `tools/migrate-sheets-to-d1.mjs`: xuất CSV từ Sheet → SQL seed |
| H | Test, CI, docs, xoá `backend/` + `mailer/` |

## 6. Rủi ro

| Rủi ro | Cách xử lý |
|---|---|
| **Di trú dữ liệu tài chính thật** từ Sheets sang D1 | Script có bước đối soát: so tổng nợ từng thành viên trước/sau, lệch là dừng |
| `startTls` lỗi trên Workers | Dùng cổng 465 implicit TLS; có đường lùi sang provider HTTP |
| Cloudflare Email Service còn mới | Interface đa provider, đổi nhà cung cấp là đổi config |
| Giới hạn CPU time của Worker | D1 batch thay vì n+1 query; gửi mail hàng loạt qua `waitUntil` |
| Mất lịch sử đang có trên Sheet | Sheet **giữ nguyên, chỉ đọc**, không xoá gì cho tới khi đối soát xong |

---

## 7. Đã làm và chưa làm

### Đã xong — Phase A–H

| Phase | Kết quả |
|---|---|
| A | `api/`: wrangler + Hono + D1 schema (7 bảng, ràng buộc ở tầng DB) |
| B | Port toàn bộ domain sang TS: auth, members, bills, queries, approvals |
| C | Mail đa provider + SMTP qua `cloudflare:sockets` cổng 465 + quota detector |
| D | Cron Triggers: nhắc nợ 09:00, digest duyệt 20:00 (giờ VN) |
| E | Contract v2: method + path + Bearer; sinh route Hono; test bất biến |
| F | Frontend: HttpTransport, React Query, react-router, zod |
| G | `tools/migrate-sheets-to-d1.mjs` + 12 test |
| H | Test, CI, docs; xoá `backend/` và `mailer/` |

**75 test xanh**: 49 api + 14 frontend + 12 migration.

### Đã kiểm chứng bằng cách chạy thật

Trên `workerd` + D1 local, không phải chỉ typecheck:

- Đăng nhập, 6 trang render, guard chặn member vào `/dashboard`
- Tạo bill chia đều 100.000/3 → 33.334 + 33.333 + 33.333, **tổng khớp**
- Member xác nhận đã chuyển → **không tự duyệt được khoản của mình**
  (`AUTH_FORBIDDEN`), chủ bill duyệt thì được
- Xác nhận hai lần bị chặn
- Di trú: 200.000đ trước import = 200.000đ sau import, id counter nhảy đúng
- Deep link `/portal?bill=1` sống sót refresh

### Chưa làm — và vì sao

- **Chưa deploy.** Chưa có tài khoản Cloudflare được kết nối, nên `d1 create`,
  `kv namespace create` và `wrangler deploy` chưa chạy. `wrangler.toml` còn
  placeholder cho `database_id` và KV `id`. Quy trình đầy đủ ở
  `.claude/rules/deploy.md`.
- **Chưa chọn nhà cung cấp SMTP** và chưa cấu hình domain + SPF/DKIM. Không có
  domain riêng thì mail dễ vào spam — mất phần lớn lợi ích của việc bỏ MailApp.
- **Chưa di trú dữ liệu thật.** Công cụ đã test kỹ nhưng mới chạy trên CSV giả
  lập. Bước này cần người có quyền xuất Sheet thật.
- **Chưa có e2e Playwright commit được.** Đã kiểm chứng thủ công qua trình
  duyệt; biến thành suite trong CI kéo theo ~400 MB browser, nên đáng là một
  quyết định riêng.
- **Chưa có i18n.** UI vẫn cứng tiếng Việt. Repo tham chiếu dùng i18next; chưa
  áp vì không nằm trong mục tiêu lần này.
- **Chưa dùng `@cloudflare/vitest-pool-workers`.** Test hiện chạy trên Node với
  Web Crypto — đủ cho crypto và logic thuần, nhưng chưa test được D1/KV binding
  trong runtime thật. Phần đó hiện chỉ được phủ bằng smoke test thủ công.
