# 01. Kiến trúc

Tài liệu này trả lời ba câu hỏi: hệ thống nói chuyện với ai (ngữ cảnh), chạy ở
đâu (triển khai), và một request đi qua những bước kiểm tra nào (pipeline).
Chi tiết kỹ thuật sâu hơn nằm ở [`docs/architecture.md`](../architecture.md) và
[`AGENTS.md`](../../AGENTS.md).

## 1. Sơ đồ ngữ cảnh

```mermaid
flowchart LR
    subgraph Nguoi["Người dùng"]
        direction TB
        KVL(["Khách vãng lai"])
        TV(["Thành viên"])
        CTV(["Cựu thành viên"])
        VT(["Người có vai trò<br/>Thủ quỹ, Biên tập trang công khai"])
        QTV(["Quản trị viên"])
    end

    HBAC["Hệ thống HBAC<br/>hbac.ndlxiv.workers.dev"]

    subgraph NgoaiVi["Dịch vụ bên ngoài"]
        direction TB
        SMTP["Gmail SMTP :465<br/>hoặc Resend"]
        CRON["Cloudflare Cron Triggers"]
        VIDEO["YouTube, Facebook<br/>trình phát nhúng"]
        FORM["Google Forms<br/>đơn tuyển, đăng ký HBAAC"]
        VIETQR["VietQR<br/>ảnh mã QR chuyển khoản"]
    end

    KVL -- "đọc trang chủ, tin tức, HBAAC" --> HBAC
    TV -- "bill, trả nợ, thông báo, danh bạ" --> HBAC
    CTV -- "chỉ tất toán nợ cũ" --> HBAC
    VT -- "duyệt bill, viết bài, sửa nội dung trang" --> HBAC
    QTV -- "thành viên, vai trò, chuyển gen, cấu hình" --> HBAC

    HBAC -- "OTP, báo bill, nhắc nợ, báo cáo" --> SMTP
    CRON -- "09:00 và 20:00 giờ VN" --> HBAC
    KVL -. "bấm phát video" .-> VIDEO
    KVL -. "bấm Đăng ký" .-> FORM
    TV -. "ảnh QR trong app và email" .-> VIETQR
```

Điểm cần nhớ:

- **Không có thao tác ghi nào từ phía công khai.** Đăng ký tuyển thành viên và
  đăng ký HBAAC đi sang Google Forms, nên hệ thống không phải chống spam cho
  một đường ghi không cần đăng nhập.
- **Email là kênh phụ, thông báo trong app là kênh chính.** Nhắc nợ vẫn vào hộp
  thư trong app khi email lỗi hoặc hết hạn mức.
- **Video không đi qua server.** Trang HBAAC chỉ nhúng trình phát của YouTube
  hoặc Facebook, và chỉ nạp khi khách bấm phát. CSP của site
  (`frontend/index.html`) có `frame-src` đúng hai nguồn:
  `https://www.youtube-nocookie.com` và `https://www.facebook.com`; mọi iframe
  khác bị trình duyệt chặn.

## 2. Sơ đồ triển khai và thành phần

```mermaid
flowchart TB
    Browser["Trình duyệt<br/>SPA React + Vite"]

    subgraph CF["Cloudflare"]
        subgraph W["Worker hbac (một Worker duy nhất)"]
            direction TB
            ENTRY["fetch()<br/>api/src/index.ts"]
            ASSETS["[assets]<br/>frontend/dist"]
            SEO["seo.ts<br/>ghi title và og: cho trang công khai"]
            LEGACY["Chuyển hướng 301<br/>đường dẫn tiếng Việt cũ"]
            HONO["Hono router<br/>sinh từ shared/contract"]
            HANDLERS["routes/handlers.ts"]
            DOMAIN["domain/<br/>auth, rbac, bills, approvals,<br/>generations, notify, posts..."]
            MEDIASRV["media-serve.ts<br/>chỉ đọc R2"]
            MAIL["mail/send.ts<br/>smtp hoặc resend"]
            SCHED["scheduled()<br/>scheduled.ts"]
        end
        D1[("D1 hbac<br/>dữ liệu chính")]
        KV[("KV CACHE<br/>OTP, chống dò mật khẩu")]
        R2[("R2 hbac-media<br/>ảnh bài viết")]
        CRON["Cron Triggers<br/>02:00 và 13:00 UTC"]
    end

    SMTPX["Máy chủ SMTP :465 / Resend API"]

    Browser -- "HTTPS, cùng origin" --> ENTRY
    ENTRY -- "trang HTML, JS, CSS" --> LEGACY --> SEO --> ASSETS
    ENTRY -- "/api/*" --> HONO --> HANDLERS --> DOMAIN
    ENTRY -- "/api/public/media/*" --> MEDIASRV --> R2
    DOMAIN --> D1
    DOMAIN --> KV
    DOMAIN --> R2
    DOMAIN --> MAIL --> SMTPX
    CRON --> SCHED --> DOMAIN
```

| Thành phần | Vai trò | Ghi chú vận hành |
|---|---|---|
| Worker `hbac` | Phục vụ SPA, API và tác vụ định kỳ | Một lệnh `npm run deploy`. Không có CORS vì cùng origin |
| `[assets]` | File tĩnh đã build của frontend | Bắt buộc `html_handling = "none"` và `not_found_handling = "none"`, nếu không `seo.ts` không chạy và link chia sẻ lên Facebook/Zalo bị trắng |
| D1 `hbac` | Toàn bộ dữ liệu: thành viên, gen, vai trò, bill, thông báo, bài viết, nội dung trang, cấu hình, nhật ký | Ràng buộc nằm trong schema (`UNIQUE`, `CHECK`, `FOREIGN KEY`). Ghi liên quan tới tiền dùng `db.batch()` |
| KV `CACHE` | Mã OTP (10 phút), đếm đăng nhập sai (khoá 15 phút), chờ 60 giây giữa hai mã của cùng email | Dữ liệu tự hết hạn (TTL) |
| R2 `hbac-media` | Ảnh bìa và ảnh trong bài viết | Khoá theo hash nội dung, cache 1 năm, không nhận SVG |
| Cron | `0 2 * * *` (09:00 VN): dọn thông báo đã đọc hơn 90 ngày, rồi nhắc nợ. `0 13 * * *` (20:00 VN): báo cáo khoản chờ xác nhận cho người ứng tiền | Cả hai bật/tắt bằng cờ trong `system_config`, không cần deploy |
| Secret | `AUTH_SECRET` (ký token), `CONFIG_ENCRYPTION_KEY` (mã hoá mật khẩu SMTP trong D1) | Đặt bằng `wrangler secret put`. Đổi `AUTH_SECRET` là đăng xuất tất cả mọi người |

## 3. Đường đi của một request

```mermaid
flowchart TD
    REQ["Request tới Worker"] --> ISAPI{"Đường dẫn bắt đầu<br/>bằng /api/ ?"}

    ISAPI -- "Không" --> OLD{"Là đường dẫn cũ<br/>/tin-tuc, /dang-nhap...?"}
    OLD -- "Có" --> R301["301 sang đường dẫn tiếng Anh"]
    OLD -- "Không" --> META{"Trang công khai<br/>cần thẻ og:?"}
    META -- "Có" --> SEOW["seo.ts đọc posts / site_content<br/>ghi title, og:, canonical"]
    META -- "Không" --> SPA["Trả file tĩnh hoặc index.html"]

    ISAPI -- "Có" --> MEDIA{"/api/public/media/* ?"}
    MEDIA -- "Có" --> R2READ["Đọc R2, không đụng D1"]
    MEDIA -- "Không" --> ROUTE{"Có trong contract?"}
    ROUTE -- "Không" --> E404["404 Không tìm thấy endpoint"]
    ROUTE -- "Có" --> PUB{"auth = public ?"}

    PUB -- "Có" --> PUBH["Handler công khai<br/>chỉ đọc posts, site_content<br/>hoặc luồng đăng nhập/OTP"]

    PUB -- "Không" --> BEARER{"Có Bearer token<br/>chữ ký đúng, chưa hết hạn?"}
    BEARER -- "Không" --> E401["401 AUTH_INVALID / AUTH_EXPIRED"]
    BEARER -- "Có" --> VER{"token_version khớp D1<br/>và active = 1 ?"}
    VER -- "Không" --> E401B["401 AUTH_EXPIRED / ACCOUNT_INACTIVE"]
    VER -- "Có" --> LOAD["loadMe: nạp vai trò và quyền<br/>từ D1 ở MỖI request"]
    LOAD --> LVL{"auth = session<br/>hay tên một quyền?"}
    LVL -- "session" --> H["Handler"]
    LVL -- "quyền X" --> HAS{"permissions chứa X ?"}
    HAS -- "Không" --> E403["403 AUTH_FORBIDDEN"]
    HAS -- "Có" --> H
    H --> RULES{"Luật nghiệp vụ trong domain<br/>chủ bill, chống leo thang quyền,<br/>luật cựu thành viên, Quản trị viên cuối"}
    RULES -- "Vi phạm" --> E4XX["400 / 403 kèm lý do"]
    RULES -- "Hợp lệ" --> DB[("D1, KV, R2")]
    DB --> OK["200 success: true, data"]

    E401 --> LOG["system_log REQUEST_REJECTED<br/>ghi tên người gây ra nếu biết"]
    E401B --> LOG
    E403 --> LOG
    E4XX --> LOG
```

### Ba lớp kiểm tra quyền

| Lớp | Nằm ở đâu | Kiểm tra gì |
|---|---|---|
| 1. Phiên | `requireSession` trong `domain/auth.ts` | Token hợp lệ, `token_version` khớp (đổi mật khẩu hoặc khoá tài khoản làm token cũ mất hiệu lực), `active = 1` |
| 2. Quyền theo action | Router trong `api/src/index.ts`, đọc `auth` của action trong `shared/contract/src/actions.ts` | Người gọi có quyền đó qua ít nhất một vai trò. Quyền được **đọc lại từ D1 mỗi request**, nên đổi vai trò có hiệu lực ngay, không cần đăng nhập lại |
| 3. Luật nghiệp vụ | `domain/*.ts` | Chỉ người ứng tiền xác nhận khoản đã nhận; chỉ người tạo hoặc người có `bills.approve` sửa/huỷ bill; `assertCanGrant` chống leo thang quyền; luôn còn Quản trị viên; cựu thành viên không tạo bill |

Giao diện ẩn nút và menu theo `permissions` trong hồ sơ (`Me`), nhưng đó chỉ là
hiển thị. **Server luôn kiểm tra lại**; giao diện ẩn nút không thay thế được lớp
2 và 3.

### Ranh giới công khai

- Mọi action công khai đọc dữ liệu đều nằm dưới `/api/public/`. Hiện có 6 action
  `public`: `login`, `requestPasswordCode`, `setPasswordWithCode`,
  `listPublishedPosts`, `getPublishedPost`, `getSiteContent`. Test
  `api/test/contract.test.ts` liệt kê đủ danh sách này; thêm action công khai
  mới sẽ làm test đỏ.
- Handler công khai chỉ đọc `posts` (kèm tên hiển thị của tác giả),
  `site_content` và R2. Không đọc `members`, `bills`, `splits`, không trả email,
  số tài khoản, mật khẩu băm.
- Bài nháp trả **404**, không phải 403.
- Số liệu trên trang chủ (số thành viên, năm thành lập) là chữ gõ tay trong
  `site_content`, không đếm từ bảng `members`.
- Danh bạ, hồ sơ, gen và ghi chú bàn giao đều không có action công khai; chỉ
  người đã đăng nhập mới thấy.

## 4. Danh mục quyền

Quyền cố định trong code (`shared/contract/src/permissions.ts`). Quản trị viên
tự ghép quyền thành vai trò và gán vai trò cho người.

| Quyền | Tên hiển thị | Cho phép | Quản trị viên | Thủ quỹ | Biên tập trang công khai |
|---|---|---|---|---|---|
| `members.manage` | Quản lý thành viên | Thêm, sửa, mời, khoá/mở khoá, chuyển thành cựu thành viên hoặc kích hoạt lại, gán vai trò | Có | | |
| `roles.manage` | Quản lý vai trò | Tạo, sửa, xoá vai trò | Có | | |
| `generations.manage` | Quản lý gen & bàn giao | Sửa gen, chạy wizard chuyển gen, đọc và viết ghi chú bàn giao của mọi vai trò | Có | | |
| `bills.approve` | Duyệt bill | Duyệt/từ chối bill chờ duyệt, xem mọi khoản chờ xác nhận, sửa/huỷ bill của người khác, gửi lại mail hoặc nhắc nợ theo bill. Bill do người có quyền này tạo được mở ngay | Có | Có | |
| `reports.view` | Xem thống kê | Thống kê, báo cáo nợ toàn CLB | Có | Có | |
| `posts.manage` | Quản lý bài viết | Viết, xuất bản, gỡ, xoá bài; tải và xoá ảnh | Có | | Có |
| `site.manage` | Sửa nội dung trang | Nội dung landing page và HBAAC, công tắc tuyển thành viên, video recap | Có | | Có |
| `notifications.send` | Gửi thông báo | Soạn thông báo gửi cả CLB, theo vai trò hoặc từng người | Có | | Có |
| `settings.manage` | Cấu hình hệ thống | Cấu hình chung, bật/tắt tác vụ tự động, cấu hình email | Có | | |
| `logs.view` | Xem nhật ký | Xem nhật ký hệ thống. **Chỉ Quản trị viên**: không gán được cho vai trò khác (từ 27/09/2026) | Có | | |

Vai trò "Quản trị viên" là **vai trò hệ thống**: luôn có toàn bộ danh mục (kể cả
quyền thêm sau này), không xoá được, không bớt quyền được. Thủ quỹ và Ban truyền
thông là vai trò thường, được tạo sẵn và sửa được.

Migration `0010_generations.sql` không gán `generations.manage` cho vai trò nào,
nên mặc định chỉ Quản trị viên có (qua vai trò hệ thống).

Những việc **không cần quyền nào** (mức `session`): tạo bill, xem bill mình liên
quan, báo đã chuyển tiền, xác nhận hoặc tự ghi nhận khoản trên bill mình ứng,
hộp thư thông báo, đổi mật khẩu, sửa tài khoản ngân hàng, xem danh bạ và hồ sơ,
đọc/viết ghi chú bàn giao của vai trò mình giữ.

## 5. Danh mục API

API được khai báo **một lần** trong `shared/contract/src/actions.ts`; router của
Worker và client của frontend đều sinh ra từ đó. Có **85 action**, trong đó **6
action công khai**. Nhóm theo mức xác thực:

| Nhóm | Action (mức xác thực) |
|---|---|
| Đăng nhập (công khai) | `login`, `requestPasswordCode`, `setPasswordWithCode` |
| Trang công khai | `listPublishedPosts`, `getPublishedPost`, `getSiteContent` |
| Ngân hàng (`settings.manage`) | `listBanksAdmin`, `createBank`, `updateBank`, `deleteBank`. Danh sách cho thành viên chọn đi kèm `getData` |
| Tài khoản của tôi (`session`) | `getData`, `getMyProfile`, `getMyDebts`, `changePassword`, `updateMyBank`, `getMyCreatedBills` |
| Gen, cựu thành viên, bàn giao | Xem bảng dưới |
| Bill (`session`, kiểm tra thêm trong handler) | `createBill`, `getBillDetail`, `updateBill`, `cancelBill` |
| Thanh toán (`session`, chỉ người trong bill hoặc người ứng) | `confirmMyPayment`, `getPendingPaymentsForOwner`, `reviewPayment`, `getUnsettledShares`, `settlePayment`, `getPendingCounts` |
| Duyệt (`bills.approve`) | `getPendingBills`, `approveBill`, `rejectBill`, `triggerBillAction`; `getClubBills` (`bills.viewAll`) |
| Thành viên (`members.manage`) | `addMember`, `updateMemberInfo`, `setMemberActive`, `adminInviteReset`, `setMemberRoles` |
| Vai trò | `listRoles` (`session`), `createRole`, `updateRole`, `deleteRole` (`roles.manage`) |
| Hộp thư (`session`) | `listMyNotifications`, `markNotificationsRead`, `deleteMyNotification` |
| Thông báo thủ công (`notifications.send`) | `listAnnouncements`, `sendAnnouncement`, `deleteAnnouncement` |
| Bài viết và ảnh (`posts.manage`) | `listAllPosts`, `getPostForEdit`, `createPost`, `updatePost`, `setPostStatus`, `deletePost`, `uploadImage`, `listMedia`, `deleteMedia` |
| Nội dung trang (`site.manage`) | `getSiteContentForEdit`, `updateSiteContent` |
| Vận hành | `getDashboardData`, `getUnpaidDebtSummary` (`reports.view`); `updateSettings`, `toggleReminderTrigger`, `toggleApprovalReport`, `getMailSettings`, `updateMailSettings`, `sendTestEmail` (`settings.manage`); `getLogs` (`logs.view`) |

Ảnh được phục vụ ở `GET /api/public/media/*`: không phải action vì trả về byte,
không phải JSON, và chỉ đọc R2.

### Gen, vòng đời thành viên, danh bạ, bàn giao

| Action | Method, path | Mức xác thực | Việc |
|---|---|---|---|
| `listGenerations` | `GET /generations` | `session` | Danh sách gen và số thành viên mỗi gen (danh bạ cần để lọc) |
| `updateGeneration` | `PATCH /generations/:genId` | `generations.manage` | Sửa tên, nhiệm kỳ |
| `getHandoverContext` | `GET /generations/handover/context` | `generations.manage` | Mọi thứ wizard cần trong một lần đọc: gen, thành viên, vai trò, công nợ từng người |
| `previewHandover` | `POST /generations/handover/preview` | `generations.manage` | Chạy toàn bộ kiểm tra của bước thực thi, trả `errors` và `warnings`, **không ghi gì** |
| `startNewGeneration` | `POST /generations/handover` | `generations.manage` | Kiểm tra lại và thực thi trong một `db.batch`, rồi gửi lời mời |
| `setMemberStatus` | `PATCH /members/:memberId/status` | `members.manage` | Chuyển thành cựu thành viên (lý do tuỳ chọn, tối đa 200 ký tự) hoặc kích hoạt lại |
| `getMemberStanding` | `GET /members/:memberId/standing` | `members.manage` | Số tiền còn nợ và còn được nợ, hiện trước khi xác nhận cho rời |
| `getMemberProfile` | `GET /members/:memberId/profile` | `session` | Hồ sơ: gen gia nhập, trạng thái, vai trò hiện tại, lịch sử vai trò. Không có số tài khoản |
| `getHandoverNotes` | `GET /roles/:roleId/handover-notes` | `session`, handler kiểm tra đang giữ vai trò hoặc có `generations.manage` | Ghi chú bàn giao của một vai trò, mọi gen, mới nhất trước |
| `saveHandoverNote` | `PATCH /roles/:roleId/handover-notes` | như trên | Viết ghi chú của vai trò đó cho gen hiện tại |

Danh bạ (`/members`) không có action riêng: màn danh bạ lọc danh sách thành viên
từ `getData` ở trình duyệt. `getData` (`getAppData(env, callerId)` trong
`api/src/domain/members.ts`) xoá trắng `bankCode`, `bankNumber`, `bankOwner` của
mọi người **trừ chính người gọi** (`withoutOthersBank`), nên số tài khoản của
người khác không rời server.

Một số action có luật riêng:

- `updateSettings` (`api/src/domain/settings.ts`, `sanitizeSettings`) chỉ nhận
  4 khoá: `CLUB_NAME`, `REMINDER_DAYS_THRESHOLD`, `MAX_REMINDERS`,
  `PUBLIC_APP_URL`. Khoá khác (kể cả khoá email và cờ tác vụ tự động) bị từ chối
  cả request. Cờ tác vụ tự động đi qua `toggleReminderTrigger` và
  `toggleApprovalReport`; cấu hình email chỉ qua `updateMailSettings`.
- Video recap HBAAC là hai trường `recapVideoUrl` và `recapTitle` trong mục
  `competition` của `updateSiteContent`, không phải action riêng.

## 6. Cấu hình chạy (bảng `system_config`)

Đổi hành vi ở bảng này, không sửa code.

| Khoá | Mặc định | Ý nghĩa | Sửa ở đâu |
|---|---|---|---|
| `CLUB_NAME` | `HBAC` | Tên CLB trong email và nội dung chuyển khoản | Cài đặt → Hệ thống (1 đến 50 ký tự) |
| `REMINDER_DAYS_THRESHOLD` | `2` | Bill quá bao nhiêu ngày thì bắt đầu nhắc | Cài đặt → Hệ thống (số nguyên 0 đến 60) |
| `MAX_REMINDERS` | `3` | Số lần nhắc tối đa mỗi khoản, `0` là không giới hạn | Cài đặt → Hệ thống (số nguyên 0 đến 20) |
| `PUBLIC_APP_URL` | `https://hbac-finance.pages.dev/` (địa chỉ cũ) | Gốc của mọi link trong email | Cài đặt → Hệ thống (bắt buộc `https://`, lưu dạng gốc, vd. `https://hbac.ndlxiv.workers.dev`). **Cần đặt lại trên production**, vì mặc định vẫn là địa chỉ cũ |
| `AUTO_REMINDER_ENABLED` | `false` | Bật nhắc nợ tự động 09:00 | Công tắc ở Cài đặt → Hệ thống |
| `ADMIN_REPORT_ENABLED` | `false` | Bật báo cáo chờ xác nhận 20:00 | Công tắc ở Cài đặt → Hệ thống |
| `MAIL_PROVIDER`, `MAIL_FROM_ADDRESS`, `MAIL_FROM_NAME`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD_ENC`, `RESEND_API_KEY_ENC` | | Cấu hình gửi email; mật khẩu và API key mã hoá AES-256-GCM | Chỉ qua Cài đặt → Email |
| `AUTO_REMINDER_TIME` | `9` | Còn trong bảng và vẫn gửi xuống trình duyệt, nhưng **không có tác dụng**: giờ chạy cố định trong `wrangler.toml` | Không có ô sửa trên giao diện, `updateSettings` từ chối |

## 7. Bản đồ màn hình

Menu thành viên (`frontend/src/routes/paths.ts`). Mục có quyền bị ẩn khỏi menu
**và** bị chặn ở router: mở thẳng đường dẫn khi thiếu quyền thì bị đưa về
`/portal`. Server vẫn kiểm tra lại mọi action.

| Menu | Đường dẫn | Ai thấy |
|---|---|---|
| Cá nhân | `/portal` | Mọi người đã đăng nhập |
| Thống kê | `/dashboard` | `reports.view` |
| Tạo bill | `/create-bill` | Thành viên; **ẩn với cựu thành viên**, mở thẳng thì bị đưa về `/portal` |
| Duyệt | `/approvals` | Mọi người đã đăng nhập |
| Thông báo | `/notifications` | Mọi người đã đăng nhập |
| Thành viên (danh bạ) | `/members`, hồ sơ ở `/members/:memberId` | Mọi người đã đăng nhập |
| Bài viết | `/posts` | `posts.manage` |
| Nội dung trang | `/site-content` | `site.manage` |
| Gen & bàn giao | `/generations`, wizard ở `/generations/new` | `generations.manage` |
| Cài đặt | `/settings?tab=...` | Mọi người; các tab theo quyền (bảng dưới) |
| Logs | `/logs` | `logs.view` |

Các tab của Cài đặt (`frontend/src/pages/settings/SettingsTab.tsx`). Tab đang mở
nằm trên URL, ví dụ `/settings?tab=email`; tab không được phép thì mở tab Tài
khoản. Người chỉ thấy tab Tài khoản thì không có thanh tab.

| Tab | `tab=` | Nội dung | Ai thấy |
|---|---|---|---|
| Tài khoản | (không có) | Tài khoản ngân hàng, đổi mật khẩu | Mọi người |
| Hệ thống | `system` | Công tắc nhắc nợ tự động và báo thanh toán chờ duyệt; tên CLB, ngưỡng nhắc nợ, số lần nhắc tối đa, địa chỉ website | `settings.manage` |
| Email | `email` | Gmail gửi, App Password, tên người gửi, Gửi thử cho tôi; mục "Nâng cao" (SMTP khác, Resend) | `settings.manage` |
| Ngân hàng | `banks` | Danh sách ngân hàng cho thành viên chọn: thêm, sửa tên và BIN, xoá (chặn khi còn người dùng), tìm kiếm | `settings.manage` |
| Công cụ | `tools` | Báo cáo nợ (`reports.view`); gửi lại email hoặc nhắc nợ theo mã bill (`bills.approve`) | `reports.view` hoặc `bills.approve` |
| Thành viên | `members` | Tìm kiếm, thêm, sửa, mời, gán vai trò, chuyển thành cựu thành viên hoặc kích hoạt lại, khoá hoặc mở khoá tài khoản | `members.manage` |
| Vai trò | `roles` | Tạo, sửa, xoá vai trò | `roles.manage` |
