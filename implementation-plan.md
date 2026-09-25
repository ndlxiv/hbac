# Implementation Plan — Phân quyền RBAC · Thông báo · Upload ảnh R2

> **Trạng thái:** ĐÃ HOÀN THÀNH (25/09/2026) — cả 3 giai đoạn đã merge vào `main`, kiểm thử bằng Playwright trên `wrangler dev`. Chưa deploy.

Ba tính năng, một plan, **ba giai đoạn giao riêng**. Mỗi giai đoạn test và deploy
được một mình, và giai đoạn sau dựa trên giai đoạn trước.

| # | Giai đoạn | Branch | Vì sao đứng ở vị trí này |
|---|---|---|---|
| 1 | Phân quyền RBAC | `feat/rbac` | Đổi cơ chế auth mà mọi action dựa vào. Hai giai đoạn sau đều cần tên quyền |
| 2 | Thông báo | `feat/notifications` | Cần RBAC để báo "những ai có quyền duyệt bill" |
| 3 | Upload ảnh R2 | `feat/r2-media` | Độc lập nhất. Chỉ cần quyền `posts.manage` |

**Git:** mỗi giai đoạn một branch mở từ `main`. Merge xong giai đoạn trước mới mở
branch sau, không xếp chồng branch. Phần sửa tài liệu đang dở (số action) được commit
riêng trên `docs/fix-action-counts` trước giai đoạn 1.

---

## Giai đoạn 1 — Phân quyền RBAC (vai trò tuỳ biến)

### Mô hình

```
permissions (danh mục cố định, khai báo trong code)
     ▲
role_permissions ── roles (admin tự tạo) ── member_roles ── members
```

- **Quyền là danh mục cố định trong code.** Admin không tạo được quyền mới, vì mỗi
  quyền phải có code kiểm tra nó. Admin chỉ **gộp quyền thành vai trò** rồi gán vai
  trò cho thành viên.
- **Một thành viên có thể mang nhiều vai trò.** Quyền thực tế là hợp của các vai trò.
  Ví dụ một người vừa là "Thủ quỹ" vừa là "Ban truyền thông". Mô hình này cũng khớp
  với cơ cấu ban theo khoá đã định hướng.
- **Thành viên không có vai trò nào vẫn làm được mọi việc hiện nay của `member`**:
  tạo bill, trả nợ, duyệt khoản mình ứng tiền. Những việc đó thuộc mức `session`,
  không cần quyền.

### Danh mục quyền (`shared/contract/src/permissions.ts`)

| Quyền | Thay cho các action đang là `admin` |
|---|---|
| `members.manage` | addMember, updateMemberInfo, setMemberActive, adminInviteReset, **gán vai trò** |
| `roles.manage` | CRUD vai trò (action mới) |
| `bills.approve` | getPendingBills, approveBill, rejectBill, getAllPendingPayments, triggerBillAction. Kèm theo: bill tự duyệt khi tạo, sửa và huỷ bill của người khác |
| `reports.view` | getDashboardData, getUnpaidDebtSummary |
| `posts.manage` | 6 action bài viết, cộng upload ảnh ở giai đoạn 3 |
| `settings.manage` | updateSettings, toggleReminderTrigger, toggleApprovalReport, getMailSettings, updateMailSettings, sendTestEmail |
| `logs.view` | getLogs |
| `notifications.send` | Gửi thông báo thủ công (giai đoạn 2) |

Không đổi: **duyệt thanh toán vẫn chỉ người ứng tiền làm được**, admin không duyệt
thay (xem STATUS.md). Luật này không phụ thuộc quyền nào.

### Database — `api/migrations/0005_rbac.sql`

```sql
CREATE TABLE roles (id, name UNIQUE, description, is_system 0/1, created_at);
CREATE TABLE role_permissions (role_id FK CASCADE, permission TEXT, PK(role_id, permission));
CREATE TABLE member_roles (member_id FK CASCADE, role_id FK CASCADE, PK(member_id, role_id));
```

Chuyển dữ liệu trong cùng migration:
- Tạo vai trò hệ thống **"Quản trị viên"** (`is_system = 1`) mang **mọi** quyền.
- Gán vai trò đó cho mọi member đang có `role = 'admin'`.
- **Cột `members.role` được giữ nhưng không còn đọc.** Xoá cột này cần dựng lại bảng
  `members`, và bảng này đang bị `bills` và `splits` tham chiếu, nên không đáng rủi ro.
  Sẽ xoá ở một migration sau khi RBAC đã chạy ổn.

### Chống tự khoá và leo thang quyền (phần quan trọng nhất)

1. **Vai trò hệ thống "Quản trị viên"** không xoá được, không bớt quyền được và luôn
   mang đủ mọi quyền, kể cả quyền thêm vào danh mục sau này. Quyền được tính động
   theo danh mục, không lưu thành từng dòng.
2. **Luôn còn ít nhất 1 thành viên đang hoạt động mang vai trò "Quản trị viên".**
   Luật này thay cho kiểm tra "admin cuối cùng" hiện có trong `members.ts`, và áp dụng
   khi gỡ vai trò, vô hiệu hoá thành viên hoặc xoá vai trò.
3. **Không cấp được thứ mình không có:** chỉ gán, sửa hoặc tạo được vai trò có tập
   quyền nằm trong tập quyền của chính mình. Không có luật này thì một người chỉ có
   `members.manage` có thể tự gán cho mình vai trò "Quản trị viên".
4. Mọi thao tác thay đổi vai trò hoặc quyền đều ghi `system_log`.

### Auth trên server

- `ActionSpec.auth` đổi từ `'public' | 'session' | 'admin'` thành
  `'public' | 'session' | Permission`. Router ở `api/src/index.ts:58` gọi
  `requirePermission(member, spec.auth)`.
- `requireSession` nạp quyền **mỗi request** (thêm 1 truy vấn JOIN). Đổi vai trò vì vậy
  **có hiệu lực ngay**, không cần tăng `token_version` hay bắt đăng xuất. Hiện nay đổi
  role phải tăng `token_version`, tức bắt người đó đăng nhập lại.
- Gỡ `role` khỏi `TokenPayload`. **Hệ quả khi deploy:** token cũ vẫn verify được (trường
  thừa bị bỏ qua), nên không ai bị đăng xuất.
- Thay 5 chỗ đang kiểm tra `role === 'admin'` trong handler: `bills.ts:62`,
  `bill-edit.ts:52/109/111`, `queries.ts:341` → `can(member, 'bills.approve')`.

### Contract

- `Member.role` → `Member.roles: { id, name }[]`. Profile của chính mình có thêm
  `permissions: Permission[]`.
- Bỏ `setMemberRole`. Thêm `listRoles`, `createRole`, `updateRole`, `deleteRole`
  (`roles.manage`) và `setMemberRoles(memberId, roleIds[])` (`members.manage` + luật 3).
- Test contract: mọi `auth` không phải `public`/`session` phải thuộc danh mục quyền.
  Danh sách 5 action public **không đổi**.

### Frontend

- `useAuth()`: bỏ `isAdmin`, thêm `can(permission)`. Khoảng 20 chỗ đang dùng `isAdmin`
  được đổi theo.
- `NavItem.adminOnly` → `permission?: Permission`. `RequireAdmin` → `RequirePermission`.
- **Cài đặt → Vai trò** (màn mới): danh sách vai trò kèm số người mang; tạo và sửa gồm
  tên, mô tả và checkbox quyền nhóm theo khu vực; xoá kèm xác nhận.
- **Cài đặt → Thành viên**: chip vai trò, và nút "Đặt làm Admin" đổi thành chọn nhiều
  vai trò.
- Nhãn "Admin/Thành viên" ở Portal và sidebar đổi thành tên vai trò.
- `mock-transport.ts` cập nhật theo.

### Công cụ di trú

`tools/migrate-sheets-to-d1.mjs` vẫn ghi `members.role`. Thêm câu SQL gán vai trò
"Quản trị viên" cho các dòng admin, kèm test.

---

## Giai đoạn 2 — Thông báo

Có hai nguồn, đổ về chung **một hộp thông báo cho từng người**:
(a) hệ thống tự sinh khi có sự kiện, (b) người có quyền `notifications.send` soạn và gửi.

### Database — `api/migrations/0006_notifications.sql`

```sql
CREATE TABLE announcements (id, title, body, audience_json, created_by FK, created_at);
CREATE TABLE notifications (
  id, member_id FK members ON DELETE CASCADE,
  kind TEXT,             -- BILL_NEW, PAYMENT_APPROVED, ANNOUNCEMENT, ...
  title, body, link,     -- link: đường dẫn nội bộ, vd /portal?bill=12
  announcement_id FK announcements ON DELETE CASCADE NULL,
  created_at, read_at NULL
);
CREATE INDEX idx_notif_member ON notifications (member_id, read_at, id DESC);
```

**Fan-out lúc gửi:** mỗi người nhận có một dòng riêng, ghi bằng `db.batch`. CLB chỉ
vài chục đến vài trăm người nên số dòng không đáng kể, và việc đọc, đánh dấu đã đọc
hay xoá của từng người chỉ là một câu truy vấn đơn giản. Đổi lại, người vào CLB sau
sẽ không thấy thông báo cũ.

### Sự kiện tự sinh

Gắn vào đúng những chỗ trong `notify.ts`, `approvals.ts` và `bill-edit.ts` đang gửi email:

| Sự kiện | Người nhận |
|---|---|
| Bill mới (đã OPEN) có phần của bạn | Người tham gia, trừ người ứng tiền |
| Bill chờ duyệt | Mọi người có `bills.approve` |
| Bill được duyệt / bị từ chối (kèm lý do) | Người tạo |
| Bill bị sửa số tiền / bị huỷ | Người tham gia |
| A báo đã chuyển tiền | Người ứng tiền |
| Thanh toán được xác nhận / bị từ chối | Người trả |
| Người ứng tiền tự đánh dấu đã thu | Người trả |
| Nhắc nợ quá hạn (cron 09:00) | Người nợ |

**Thông báo trong app được ghi kể cả khi email lỗi hoặc hết quota**, vì hai kênh độc
lập với nhau. Thông báo được ghi *sau* khi bill hoặc thanh toán đã commit. Ghi thông
báo lỗi thì ghi log WARN và **không làm hỏng thao tác chính**.

### API

| Action | Auth |
|---|---|
| `listMyNotifications({ before?, unreadOnly?, limit })` | session |
| `markNotificationsRead(ids \| 'all')` | session |
| `deleteMyNotification(id)` | session |
| `sendAnnouncement({ title, body, audience })` với audience = `all` · `members[]` · `roles[]` | `notifications.send` |
| `listAnnouncements()` · `deleteAnnouncement(id)` (xoá luôn khỏi hộp của người nhận) | `notifications.send` |

- Số chưa đọc được **gộp vào `getPendingCounts`**, vốn đã poll mỗi 60 giây, nên không
  sinh thêm request nào.
- Mọi truy vấn của hộp thông báo đều bind `member_id` của người gọi. Có test canh:
  mọi câu SQL trong `db/notifications.ts` phải chứa `member_id = ?`.
- `link` chỉ nhận đường dẫn bắt đầu bằng `/` và không phải `//`, để tránh open redirect.
- Dọn dẹp: cron 09:00 hằng ngày xoá thông báo **đã đọc** cũ hơn 90 ngày.

### Frontend

- **Icon chuông** ở header (sidebar desktop và thanh trên mobile) có badge số chưa đọc,
  bấm vào mở panel 10 thông báo mới nhất. Bấm một dòng thì đánh dấu đã đọc và điều
  hướng tới link của nó.
- Route mới **`/thong-bao`**:
  - Tab "Hộp thư": danh sách đầy đủ, lọc chưa đọc, đánh dấu tất cả đã đọc, xoá.
  - Tab "Đã gửi" (cần `notifications.send`): soạn thông báo, chọn người nhận (tất
    cả / theo vai trò / từng người), xem lịch sử, xoá.
- Không thêm slot ở bottom nav mobile vì đã đủ 5; truy cập qua icon chuông.

---

## Giai đoạn 3 — Upload ảnh lên R2

Nối tiếp commit `01d6613` (CSP + Drive). **Dán link ngoài và link Drive vẫn được giữ
nguyên**; upload là thêm một cách, không thay thế.

### Lưu trữ

- R2 bucket `hbac-media`, binding `MEDIA`. Tạo bằng `wrangler r2 bucket create` (cần
  bạn đồng ý lúc chạy vì đây là tài nguyên thật trên Cloudflare).
- **Key theo nội dung:** `img/<sha256 16 ký tự>.<ext>`. Cùng một ảnh upload hai lần
  chỉ lưu một bản.
- Bảng `media (id, key UNIQUE, content_type, size, uploaded_by FK, created_at)` phục vụ
  thư viện ảnh và xoá (migration `0007_media.sql`).

### Upload — đi qua contract như mọi action khác

- `uploadImage({ filename, dataBase64 })` với quyền `posts.manage`. Dùng JSON base64
  thay vì multipart để giữ nguyên luật "contract là nơi duy nhất khai báo API". Ảnh
  lớn hơn khoảng 33% khi mã hoá, nhưng đã nén ở client nên không đáng kể.
- **Client nén trước khi gửi:** canvas thu về cạnh dài tối đa 1600px, xuất WebP với
  chất lượng 0.85 (trình duyệt không hỗ trợ thì JPEG). Ảnh điện thoại 5MB còn khoảng
  200–400KB.
- **Server kiểm tra magic bytes**, không tin phần đuôi tên file hay header: chỉ nhận
  JPEG, PNG, WebP, GIF. **Từ chối SVG** vì SVG chạy được script. Giới hạn 5MB sau
  khi giải mã.
- `listMedia()` và `deleteMedia(id)` (`posts.manage`). Ảnh đang được bài viết dùng thì
  không cho xoá, và thông báo lỗi nêu tên bài.

### Phục vụ ảnh

- Route **`GET /api/public/media/:key`**, nằm dưới `/public/` đúng luật public-surface
  số 2. Route này **chỉ đọc R2, không chạm D1**. Test canh: module phục vụ ảnh không
  được nhắc tới `env.DB`.
- Header trả về: `Cache-Control: public, max-age=31536000, immutable` (key đã là hash
  nên không bao giờ đổi nội dung), `X-Content-Type-Options: nosniff` và
  `Content-Type` lấy từ metadata R2.
- Route này **không phải contract action** vì trả về bytes chứ không phải JSON, nên
  danh sách 5 action public không đổi. Nó được ghi vào
  `.claude/rules/public-surface.md` như một ngoại lệ có chủ đích.
- Ghi chú rủi ro: ảnh trong bài **nháp** vẫn xem được nếu biết key. Key là hash nên
  không đoán được, và mức này chấp nhận được với ảnh bài viết.

### Editor

- Ảnh bìa: nút **"Tải ảnh lên"** cạnh ô URL, có xem trước.
- Nội dung: nút **"Chèn ảnh"**, và dán hoặc kéo-thả ảnh vào ô Markdown. Ảnh được
  upload rồi chèn `![](…)` tại vị trí con trỏ.
- `seo.ts`: đổi `cover_url` tương đối thành URL tuyệt đối cho `og:image`, vì Facebook
  và Zalo cần URL đầy đủ.

---

## Test mới (tóm tắt)

- **RBAC:** mỗi action được bảo vệ bằng quyền trả 403 khi thiếu quyền; hợp quyền khi
  có nhiều vai trò; 3 luật chống tự khoá và leo thang (test từng đường từ chối);
  migration chuyển admin cũ sang đúng vai trò.
- **Thông báo:** mọi truy vấn đều scope theo `member_id`; ghi thông báo lỗi không làm
  hỏng thao tác chính; fan-out gửi đúng người nhận theo audience; `link` bị kiểm tra.
- **R2:** magic bytes (SVG, HTML đổi đuôi .png, file quá cỡ đều bị từ chối); không
  xoá được ảnh đang dùng; route phục vụ ảnh không chạm D1.
- Chạy `npm run typecheck` và `npm run test` sau mỗi giai đoạn, rồi kiểm tay trên
  `wrangler dev` trước khi merge.

## Tài liệu cập nhật cùng code

`docs/decisions.md` thêm 3 mục ghi ngày (RBAC, thông báo fan-out, R2 upload qua
contract) · `CLAUDE.md` (auth, số action) · `.claude/rules/api-contract.md` (auth
level) · `.claude/rules/public-surface.md` (route media) · `STATUS.md`.

## Ngoài phạm vi (làm sau nếu cần)

- Gửi kèm email khi admin gửi thông báo thủ công, vì tốn quota SMTP.
- Web Push (thông báo khi không mở app).
- Để user tự chọn loại email muốn nhận.
- Xoá cột `members.role`.
- Thu hẹp CSP `img-src` về `'self'` khi đã bỏ hẳn link ngoài.

## Cần bạn chốt

1. **Danh mục 8 quyền ở trên** đã đủ và đúng mức chi tiết chưa? Ví dụ có cần tách
   "xem báo cáo nợ" khỏi "xem dashboard" không?
2. **Deploy từng giai đoạn** (khuyến nghị), hay gom cả ba rồi deploy một lần?
