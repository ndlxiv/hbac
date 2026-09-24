# Implementation Plan — Tái cấu trúc HBAC Finance thành monorepo

> **Trạng thái:** ĐÃ THI CÔNG. Phase 1–7 xong trên branch `refactor/monorepo` (tag lùi: `pre-monorepo`).
> Phần chưa làm và lý do: xem mục 9 ở cuối.
> **Nguồn tham chiếu layout & kỷ luật tài liệu:** CLAUDE.md của dự án eDiploma (backend/frontend phẳng, `.claude/rules/`, `docs/decisions.md`, `implementation-plan.md`).

## Quyết định đã chốt

| # | Hạng mục | Chọn |
|---|---|---|
| 1 | Frontend | **Vite + React + TypeScript** — bỏ Babel-in-browser, bỏ `vendor/` |
| 2 | Backend | **clasp + tách module** — `Code.gs` 2476 dòng → nhiều file theo domain |
| 3 | Tooling | **npm workspaces** + script thường (Node 26 / npm 11 đã có sẵn) |
| 4 | Mục tiêu mở rộng | **Thêm app mới** + **thay DB/backend sau này** |
| 5 | Email | **SMTP thật** qua service Node riêng (`mailer/`) — xem mục 7 |

---

## 1. Hiện trạng (đo được)

| Thành phần | Kích thước | Vấn đề |
|---|---|---|
| `index.html` | 2446 dòng / 157 KB | 1 file: 20 component + 4 context + API client + router hash + CSS |
| `Code.gs` | 2476 dòng / 116 KB | 1 file: config + repo Sheet + auth + bill + email + trigger + router |
| `vendor/` | 3.8 MB | React/ReactDOM/Babel/Tailwind/lucide self-host thủ công, pin bằng tay |
| Contract | 31 action | `api` object (frontend) và `switch(action)` (backend) khớp **thủ công** |
| Test / CI | không có | `test/` đang bị `.gitignore` chặn |

Điểm neo cho việc mở rộng: **31 action** phải được nâng lên thành một nguồn sự thật duy nhất. Đây là nút thắt mà ROADMAP P2 đã gọi tên ("hợp đồng API mong manh") và cũng là thứ quyết định việc **đổi backend sau này** có khả thi hay không.

**Đã kiểm chứng (giảm rủi ro migrate Tailwind):** 43 `className={\`...\`}` trong `index.html` đều ghép từ đoạn literal tĩnh, **không có** dạng `bg-${color}-500`. Tailwind JIT build sẽ quét đủ class → không cần safelist, không sợ mất style lúc build.

---

## 2. Layout đích

```
hbac-finance/
├── CLAUDE.md                  # viết lại theo cấu trúc eDiploma
├── implementation-plan.md     # file này
├── package.json               # npm workspaces: frontend, backend, shared/*, e2e
├── tsconfig.base.json
├── vercel.json                # buildCommand + outputDirectory (thay .vercelignore)
├── .github/workflows/ci.yml
│
├── .claude/
│   ├── rules/
│   │   ├── api-contract.md    # thêm endpoint = sửa shared/contract, không sửa tay 2 nơi
│   │   ├── deploy.md          # Vercel + Apps Script New Version, thứ tự deploy
│   │   └── ui-conventions.md  # brand/navy, dark:, useToast/useConfirm, per-action loading
│   └── tools/
│       └── gen-router.mjs     # sinh backend/src/98_actions.generated.js từ contract
│
├── docs/
│   ├── decisions.md           # nguồn ưu tiên cao nhất — quyết định nghiệp vụ đã chốt
│   ├── ROADMAP.md             # chuyển từ root vào
│   ├── DEPLOY.md              # chuyển từ root vào
│   ├── architecture.md        # sơ đồ tầng + transport abstraction
│   └── superpowers/           # giữ nguyên
│
├── shared/
│   └── contract/              # @hbac/contract — NGUỒN SỰ THẬT DUY NHẤT
│       └── src/
│           ├── actions.ts     # 31 action: tên, thứ tự tham số, mức auth
│           ├── types.ts       # Member, Bill, SplitDetail, Settings, LogEntry, Debt…
│           └── errors.ts      # CODE_MESSAGES (đang nằm trong index.html)
│
├── frontend/                  # @hbac/frontend — Vite + React + TS → Vercel
│   ├── index.html             # shell mỏng (CSP, preconnect font, theme pre-paint)
│   ├── vite.config.ts
│   ├── tailwind.config.ts     # brand + navy scale, darkMode: 'class'
│   ├── public/logo/
│   └── src/
│       ├── main.tsx, App.tsx
│       ├── api/
│       │   ├── transport.ts        # interface Transport — điểm tráo backend
│       │   ├── gas-transport.ts    # google.script.run | fetch text/plain
│       │   ├── mock-transport.ts   # Mock API hiện tại, tách ra tử tế
│       │   └── client.ts           # client có type, sinh từ contract
│       ├── contexts/               # theme, toast, confirm, auth
│       ├── components/ui/          # Input, Modal, Badge, Toggle, OtpInput…
│       ├── features/
│       │   ├── auth/ bills/ portal/ dashboard/ approvals/ settings/ logs/
│       ├── hooks/
│       └── lib/                    # format, hash-router, session cache
│
├── backend/                   # @hbac/backend — Apps Script qua clasp
│   ├── appsscript.json
│   ├── .clasp.json.example    # .clasp.json thật bị gitignore (chứa scriptId)
│   ├── test/                  # test Node với mock SpreadsheetApp/MailApp
│   └── src/
│       ├── 00_config.js       # CONFIG, AUTH, SHEET_HEADERS, DEFAULT_BANKS
│       ├── 10_sheets.js       # tầng repository: đọc/ghi Sheet, cache trong request
│       ├── 20_auth.js         # hash password, HMAC token, OTP, requireSession_
│       ├── 30_members.js
│       ├── 40_bills.js        # createBill, split, triggerBillAction
│       ├── 50_approvals.js    # duyệt bill + duyệt thanh toán
│       ├── 60_email.js        # MailApp, template mail, QR
│       ├── 70_triggers.js     # reminder, digest
│       ├── 80_menu.js         # onOpen + menu trong Sheet
│       ├── 90_util.js
│       ├── 98_actions.generated.js   # SINH RA — không sửa tay
│       └── 99_router.js       # doGet + doPost dispatch generic
│
└── e2e/                       # Playwright (phase 6)
```

**Vì sao phẳng (`frontend/`, `backend/`) chứ không phải `apps/` + `packages/`:** khớp với repo eDiploma bạn đang làm, ít một tầng thư mục, và npm workspaces vẫn khai báo được `["frontend", "backend", "shared/*", "e2e"]`. Thêm app sau này chỉ là thêm một thư mục cùng cấp (`admin/`, `mobile/`) vào mảng workspaces.

---

## 3. Hai trục mở rộng — thiết kế cụ thể

### 3.1 `shared/contract` — trị dứt điểm contract mong manh

```ts
// shared/contract/src/actions.ts
export const ACTIONS = {
  login:            { args: ['email', 'password'],        auth: 'public'  },
  getData:          { args: ['token'],                    auth: 'session' },
  getDashboardData: { args: ['token'],                    auth: 'admin'   },
  reviewPayment:    { args: ['token','billId','memberId','approve'], auth: 'session' },
  // … đủ 31 action
} as const;
```

Từ một chỗ này chảy ra ba hướng:

1. **Frontend** — `client.ts` sinh object `api` có type; gọi sai tên action hoặc sai số/thứ tự tham số là **lỗi lúc compile**, không còn là lỗi runtime ở production.
2. **Backend** — `.claude/tools/gen-router.mjs` sinh `98_actions.generated.js` (map `action → {argc, auth}`); `99_router.js` dispatch generic thay cho `switch` 120 dòng. Mức `auth` từ khai báo chuyển thành **bắt buộc**, không còn là dòng `requireAdminToken_` nhớ thì viết.
3. **CI** — chạy `gen-router` rồi `git diff --exit-code`: contract lệch với file sinh ra thì PR đỏ.

### 3.2 `Transport` — để đổi backend mà không viết lại UI

```ts
// frontend/src/api/transport.ts
export interface Transport {
  call<A extends ActionName>(action: A, args: ArgsOf<A>): Promise<ResultOf<A>>;
}
```

`gas-transport.ts` bọc logic `run()` hiện tại (`google.script.run` nếu có, nếu không thì `fetch` với `Content-Type: text/plain` để né preflight). Component **không bao giờ** import transport — chỉ import `client`. Khi chuyển sang Supabase/REST sau này, viết `rest-transport.ts` và đổi một dòng ở `main.tsx`; toàn bộ `features/` không đổi.

`mock-transport.ts` gom Mock API đang nằm lẫn trong `index.html` ra — đồng thời sửa được cái bẫy "WEB_APP_URL rỗng thì app im lặng chạy mock": mock chỉ bật khi `VITE_USE_MOCK=1`, thiếu URL thật thì báo lỗi rõ ràng.

---

## 4. Lộ trình — 6 phase, mỗi phase deploy được và revert được

### Phase 0 — Lưới an toàn (0.5 ngày) ⚠️ chặn các phase sau
- Tag `pre-monorepo`, branch `refactor/monorepo`.
- **Cần một Sheet + Apps Script deployment staging riêng.** Refactor 2476 dòng backend rồi test thẳng trên Sheet đang chạy thật là rủi ro không chấp nhận được. Xem Quyết định cần chốt **D1**.
- Viết smoke test Playwright chạy trên **bản hiện tại** (login → tạo bill → portal → duyệt) để làm mốc so sánh trước/sau.

### Phase 1 — Dựng khung, không đổi hành vi (0.5 ngày)
- Root `package.json` (workspaces), `tsconfig.base.json`, `.github/workflows/ci.yml` rỗng.
- Di chuyển file: `index.html` + `logo/` + `vendor/` → `frontend/`; `Code.gs` → `backend/src/`; `ROADMAP.md`/`DEPLOY.md`/guide → `docs/`.
- `vercel.json`: thêm `buildCommand` + `outputDirectory`; **xóa `.vercelignore`** — chỉ `dist/` được deploy nên `Code.gs` không còn đường lọt lên CDN (đây là siết bảo mật, không chỉ dọn dẹp).
- Dùng `git mv` để giữ lịch sử file.
- ✅ Nghiệm thu: site live không đổi gì; smoke test Phase 0 vẫn xanh.

### Phase 2 — Đổi toolchain frontend (1 ngày)
- Cài React 18, Vite, TS, Tailwind v4, lucide-react thành dependency thật → **xóa `vendor/` 3.8 MB**.
- Chuyển nguyên khối script hiện tại thành `src/App.tsx` (**chưa tách component**), `allowJs` + `strict: false` để qua được bước đầu.
- `tailwind.config.ts` giữ nguyên scale `brand` + `navy`, `darkMode: 'class'`.
- **Siết CSP:** bỏ Babel runtime → bỏ được `'unsafe-eval'`; Tailwind build sẵn → bỏ được `'unsafe-inline'` cho style; script theme pre-paint dùng CSP hash.
- ✅ Nghiệm thu: chụp 390/820/1440 px × light/dark, so pixel với bản trước Phase 2.

### Phase 3 — Tách frontend (2–3 ngày, phần nặng nhất)
Thứ tự tách (lá trước, gốc sau, mỗi bước một commit):
1. `lib/` — format, hash router, session cache (thuần, không phụ thuộc React)
2. `contexts/` — Theme, Toast, Confirm, Auth
3. `components/ui/` — Input, OtpInput, NavIcon, ThemeToggle, Modal, Badge, Toggle
4. `features/` — LoginScreen, CreateBill, Portal, Dashboard, Approvals, SettingsTab, Logs
5. `App.tsx` còn lại: shell + nav + ErrorBoundary + routing

Bật dần `strict: true` khi từng file đã có type.
- ✅ Nghiệm thu: không file nào > ~300 dòng; smoke test xanh.

### Phase 4 — `shared/contract` + client có type (1 ngày)
- Viết `actions.ts` / `types.ts` / `errors.ts`.
- Frontend đổi sang `client.ts` sinh từ contract; xóa `api` object viết tay.
- Backend: thêm `98_actions.generated.js` + `99_router.js` dispatch generic, xóa `switch`.
- Thêm kiểm tra parity vào CI.
- ✅ Nghiệm thu: sửa tên một action trong contract → build frontend đỏ + CI parity đỏ (test ngược để chứng minh lưới có tác dụng).

### Phase 5 — Tách backend + clasp (1.5 ngày)
- `npm i -D @google/clasp`, `appsscript.json`, `.clasp.json` (gitignore) + `.clasp.json.example`.
- Cắt `Code.gs` theo bảng module ở mục 2. Apps Script nối file theo thứ tự → dùng tiền tố số + `filePushOrder` trong `.clasp.json` cho tất định.
- Deploy chuyển thành `npm run deploy:backend` (`clasp push && clasp deploy`) — **hết copy-paste thủ công**, đây là nguồn sai sót lớn nhất hiện tại.
- Đem `test/backend.test.js` (đang bị gitignore) vào `backend/test/`, commit hẳn.
- ✅ Nghiệm thu: deploy lên **staging** trước, chạy đủ smoke test, rồi mới lên bản thật.

### Phase 6 — CI, docs, kỷ luật (1 ngày)
- CI: typecheck + lint + Vitest + contract parity + build. Chạy mọi PR.
- Viết lại `CLAUDE.md` theo cấu trúc eDiploma: Monorepo Layout → Dev Onboarding → Commands → Architecture (layer rules) → Testing → Deployment, trỏ sang `.claude/rules/`.
- Lập `docs/decisions.md` làm nguồn ưu tiên cao nhất.
- Đưa kỷ luật `implementation-plan.md` (viết plan → dừng → chờ duyệt) vào `CLAUDE.md`.

**Tổng: ~7–8 ngày công.**

---

## 5. Rủi ro

| Rủi ro | Mức | Cách chặn |
|---|---|---|
| Refactor backend làm hỏng dữ liệu tài chính thật | **Cao** | Sheet staging riêng (D1); Phase 5 deploy staging trước; tag `pre-monorepo` để revert |
| Apps Script `doGet` không serve nổi bundle có hash asset | Trung bình | Xem D2 — khuyến nghị bỏ chế độ này, `doGet` redirect sang `PUBLIC_APP_URL` |
| Tailwind JIT thiếu class so với Play CDN | **Thấp** | Đã kiểm: không có class dựng động; thêm đối chiếu ảnh chụp ở Phase 2 |
| Phase 3 lỡ đổi hành vi khi tách component | Trung bình | Mỗi component một commit; smoke test sau từng bước |
| clasp ghi đè thay đổi ai đó sửa trực tiếp trên web editor | Trung bình | Sau Phase 5, **cấm sửa trong web editor**; ghi vào `.claude/rules/deploy.md` |

---

## 6. Quyết định cần bạn chốt trước khi bắt tay

**D1 — Sheet + deployment staging.** Có tạo một bản sao Google Sheet + Apps Script deployment riêng để test không? *Khuyến nghị: có.* Nếu không thì Phase 5 phải chạy thẳng trên hệ thống thật và tôi không có cách nào đảm bảo an toàn.

**D2 — Chế độ Apps Script `doGet` serve UI.** Hiện `doGet` trả `index.html` qua `HtmlService`, nhưng email lại trỏ về `PUBLIC_APP_URL` (Vercel) → chế độ này gần như không dùng. *Khuyến nghị: bỏ, đổi `doGet` thành redirect sang Vercel.* Nếu muốn giữ, cần thêm `vite-plugin-singlefile` và một bước build thứ hai.

**D3 — `WEB_APP_URL` đang hard-code trong source.** Chuyển sang biến môi trường Vite (`VITE_WEB_APP_URL`) hay giữ hard-code? *Khuyến nghị: env var*, để tách được staging và production.

**D4 — Có làm `e2e/` (Playwright) ngay ở Phase 0 không?** Đây là thứ duy nhất chứng minh được "refactor không đổi hành vi". Bỏ qua thì tiết kiệm ~0.5 ngày nhưng mọi phase sau đều nghiệm thu bằng mắt.

---

---

## 7. Chuyển email sang SMTP (bổ sung theo yêu cầu)

### Ràng buộc kỹ thuật phải biết trước

**Apps Script không nói được SMTP.** Runtime chỉ có `UrlFetchApp` (HTTP/HTTPS), không có raw TCP socket, nên không thể mở kết nối tới cổng 587/465. Mọi phương án "SMTP trong Apps Script" đều là giả — thực chất là gọi HTTP API của một nhà cung cấp.

Muốn **SMTP thật** thì phải có một Node runtime. Đó là lý do plan thêm một workspace mới.

### Thiết kế

```
mailer/                       # @hbac/mailer — Node, nodemailer, SMTP thật
├── api/send.ts               # Vercel Serverless Function: POST /api/mail/send
├── src/
│   ├── smtp.ts               # nodemailer transport, pool: true
│   ├── templates/            # 5 mẫu mail, chuyển từ Code.gs sang
│   │   ├── otp.ts  bill-notice.ts  reminder.ts  rejection.ts  approval-digest.ts
│   ├── render.ts             # layout chung + escape HTML
│   └── auth.ts               # xác thực HMAC request đến từ GAS
└── test/
```

**Luồng:** Apps Script → `UrlFetchApp.fetch(MAILER_URL, {HMAC-signed})` → Vercel Function → nodemailer → SMTP provider → hộp thư người nhận.

**Seam trong backend.** Hiện có 5 chỗ gọi `MailApp.sendEmail` rải rác (`Code.gs` dòng 1296 OTP, 1931 thông báo bill, 2067 nhắc nợ, 2112 từ chối bill, 2305 digest duyệt). Cả 5 sẽ đi qua **một** hàm duy nhất trong `backend/src/60_email.js`:

```js
function sendMail_(to, subject, templateId, vars) {
  if (getConfigValue('MAIL_TRANSPORT', 'smtp') === 'smtp') {
    try { return sendViaMailer_(to, subject, templateId, vars); }
    catch (e) { logEvent('WARN', 'MAIL_FALLBACK', e.message); }  // SMTP chết → không mất mail
  }
  return MailApp.sendEmail({ to, subject, htmlBody: renderLocal_(templateId, vars) });
}
```

Tráo transport bằng một ô config trong sheet `SystemConfig`, **không cần redeploy** — rollback được tức thì nếu SMTP có sự cố.

### Vì sao đáng làm (không chỉ là đổi giao thức)

| | `MailApp` hiện tại | SMTP qua `mailer/` |
|---|---|---|
| Hạn mức | 100 mail/ngày (Gmail thường) | Theo gói provider — Brevo 300/ngày miễn phí, Resend 3000/tháng |
| Địa chỉ gửi | Cố định là Gmail đã deploy script | Domain riêng + SPF/DKIM → đỡ vào spam |
| Mẫu mail | Chuỗi HTML nhúng trong `Code.gs` | File riêng, test được, xem trước được |
| Lỗi gửi | Nuốt lỗi, log INFO "đã xử lý" (ROADMAP P1) | Có mã lỗi SMTP từng địa chỉ, ghi log đúng |
| Quota cạn | Gửi hụt âm thầm | Đổi provider bằng env var |

Bảng này cũng khép luôn hai mục ROADMAP: quota Gmail (P3) và "nuốt lỗi & báo nhầm thành công" (P1).

### Bí mật cần cấu hình (Vercel env)

`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `MAILER_SHARED_SECRET`.
Phía GAS: `MAILER_URL` + `MAILER_SHARED_SECRET` lưu trong `PropertiesService` (**không** để trong sheet `SystemConfig` — sheet có người xem được).

### Phase 7 — SMTP (1.5 ngày, chạy sau Phase 5)
1. Dựng `mailer/` + nodemailer + HMAC + 1 template (OTP) → deploy, test thật.
2. Chuyển 4 template còn lại, xóa HTML khỏi `Code.gs`.
3. Thêm `sendMail_()` seam + config `MAIL_TRANSPORT` + đường lùi về `MailApp`.
4. Bật SMTP trên staging, theo dõi, rồi bật production.

**Tổng cả dự án: ~9 ngày công.**

---

## 8. Giả định đang chạy theo (do bắt đầu thi công ngay)

Chưa có câu trả lời cho D1–D4 nên tôi chọn phương án an toàn nhất và ghi lại ở đây để bạn bác nếu sai:

- **D1 (staging):** tôi **không** đụng vào Sheet hay deployment đang chạy thật. Mọi bước deploy được để lại thành việc thủ công có hướng dẫn trong `docs/DEPLOY.md`; code refactor xong nằm trên branch `refactor/monorepo`.
- **D2 (`doGet`):** giữ `doGet` nhưng đổi thành redirect sang `PUBLIC_APP_URL`. Bỏ hẳn chế độ serve UI trong Sheet.
- **D3 (`WEB_APP_URL`):** chuyển sang `VITE_WEB_APP_URL`, **giữ URL hiện tại làm giá trị mặc định** để không thiếu env là hỏng build.
- **D4 (e2e):** làm smoke test chạy với `mock-transport` — chạy được trong CI không cần mạng, không đụng dữ liệu thật.

*Cập nhật: đã bắt đầu thi công trên branch `refactor/monorepo`, tag lùi `pre-monorepo`.*

---

## 9. Đã làm và chưa làm

### Đã xong

| Phase | Kết quả |
|---|---|
| 1 — Khung | npm workspaces `frontend/ backend/ mailer/ shared/contract/`; `vercel.json` build từ monorepo; bỏ `.vercelignore` |
| 2+3 — Frontend | `index.html` 2446 dòng → 40 file TS/TSX, không file nào quá ~340 dòng. Bundle 262 KB (75 KB gzip) thay cho `vendor/` 3.8 MB |
| 4 — Contract | 30 action, arity + mức auth + vị trí token; codegen + check parity trong CI |
| 5 — Backend | `Code.gs` 2476 dòng → 13 module, 109 hàm; `switch` 128 dòng → dispatch generic; clasp thay copy-paste |
| 6 — CI/docs | CI (contract parity, typecheck, test, build); `CLAUDE.md`, `docs/decisions.md`, `docs/architecture.md`, `.claude/rules/` |
| 7 — SMTP | Workspace `mailer/` (nodemailer + HMAC); seam `sendMail_()`; `MAIL_TRANSPORT` đổi kênh từ sheet |

**56 test** trên 3 workspace, trong đó `signature-compat` ký bằng code Apps Script thật và verify bằng code mailer thật.

### Chưa làm — và vì sao

- **Chưa deploy gì cả.** Toàn bộ nằm trên branch. Không có Sheet/deployment staging (quyết định **D1** chưa chốt) nên tôi không đụng vào hệ thống đang chạy thật. Lần deploy backend đầu tiên vẫn sẽ là lần test đầu tiên — đây là rủi ro còn lại lớn nhất.
- **Chưa có workspace `e2e/` Playwright.** Tôi đã kiểm chứng thủ công bằng Playwright (6 tab render, light + dark, không lỗi CSP/JS) nhưng chưa biến thành test commit được: nó kéo theo ~400 MB browser trong CI, nên đáng là một quyết định riêng chứ không nên nhét kèm.
- **Chưa gỡ `doGet` serve UI.** Đã ghi vào `docs/decisions.md` là sẽ đổi thành redirect, nhưng chưa sửa code — việc này nên đi cùng lần deploy backend đầu tiên để xác minh được ngay.
- **Chưa chuyển 5 template HTML sang `mailer/`.** Hiện vẫn nằm trong `60_email.js` và đi qua seam. Tách ra là bước 2 của Phase 7, làm sau khi SMTP đã chạy ổn trên thực tế.
- **Chưa đụng tới các mục P0/P1 trong ROADMAP** (LockService cho `confirmPayment`, validate custom split phía server, kẹp `getLogs.limit`). Đây là sửa lỗi nghiệp vụ, cố ý để tách khỏi lần tái cấu trúc này cho dễ review.
