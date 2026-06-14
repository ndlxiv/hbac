# Tier 2 — Quản trị thành viên trong app (design spec)

- **Ngày:** 2026-06-14
- **Trạng thái:** Đã duyệt thiết kế, chờ viết plan triển khai
- **Phạm vi:** Backend `Code.gs` + Frontend `index.html` (Sheet-as-DB, Google Apps Script)

## 1. Bối cảnh & vấn đề

Thành viên đang được quản lý **thủ công trong sheet `Data`**. `MemberID` là **khóa ngoại bất biến** — được tham chiếu bởi `SplitDetail.MemberID` (ai nợ), `Bill.PaidBy` (chủ bill), `Bill.CreatedBy` (người tạo), và **nhúng trong token đăng nhập**. Một sự cố thật đã xảy ra: xoá 1 dòng trong `Data` làm `MemberID` (vốn phụ thuộc vị trí dòng) **lệch hết** → các dòng split cũ trỏ sang người khác → **gửi mail nhắc nợ sai người + dashboard hiển thị sai tên** (QR vẫn đúng vì đóng băng lúc tạo).

**Mục tiêu Tier 2:** đưa quản trị thành viên vào app để `MemberID` do hệ thống sinh — **ổn định, không tái dùng, không phụ thuộc vị trí** — và thành viên rời nhóm được **soft-delete** (không bao giờ xoá dòng), loại bỏ tận gốc lớp lỗi sửa-sheet-tay.

## 2. Quyết định (từ brainstorming)

- **Sinh ID:** counter `NEXT_MEMBER_ID` trong `SystemConfig`, tăng dần, khởi tạo = (max MemberID số hiện có) + 1, không bao giờ cấp lại.
- **Thao tác:** Thêm thành viên · Ngừng/Kích hoạt (soft-delete qua cột `Status`) · Sửa tên/email. **Không** xóa cứng; **không** cho admin sửa bank (member tự sửa); role giữ ở `setMemberRole` sẵn có.
- **Inactive:** **chặn đăng nhập**; ẩn khỏi danh sách chọn khi tạo bill; **vẫn resolve được** cho dashboard/bill cũ.

## 3. Mô hình dữ liệu

- Sheet `Data` **cột 9 = `Status`** (`active` | `inactive`; trống ⇒ coi như `active`).
  - Thêm `CONFIG.COLS.DATA.STATUS = 9`.
  - Thêm `'Status'` vào `SHEET_HEADERS.Data`.
- `SystemConfig` key mới **`NEXT_MEMBER_ID`**.
- `ensureDataSchema_` (idempotent): đảm bảo cột 9 + header `Status`; nâng guard số cột `8 → 9`; default các dòng có `Status` trống ⇒ `active`; seed `NEXT_MEMBER_ID` nếu chưa có = max(MemberID số) + 1 (fallback 1).

## 4. Backend (`Code.gs`)

### 4.1 Sửa `getAllMembers()`
- Đọc cột 1–7 như hiện tại **+ đọc riêng cột 9 (`Status`)** — **tuyệt đối không đọc cột 8 (PasswordHash)** (giữ nguyên invariant chống lộ hash). Dùng 2 lần `getRange` (1..7 và cột 9) hoặc đọc 1..7 rồi đọc cột Status.
- Thêm field `active: String(status).trim().toLowerCase() !== 'inactive'` (và `status`) vào mỗi member. **Inactive vẫn được trả về** (chỉ gắn cờ) → `getMemberMap_`/dashboard/nhắc nợ vẫn resolve đúng tên.

### 4.2 Helper mới `nextMemberId_()`
- Đọc `NEXT_MEMBER_ID` (lazy-init = max id số + 1 nếu thiếu); nếu id sinh ra trùng id đang tồn tại thì **tự nhảy tiếp** tới khi trống; ghi lại giá trị +1 qua `setConfigValue_`; trả về id (string). Gọi **bên trong script lock** của `addMember` để 2 lần thêm đồng thời không tạo id trùng.

### 4.3 Endpoint mới (admin-only, qua `requireAdminToken_`)
- **`addMember(token, info)`** — validate: `fullName` trim khác rỗng; `email` đúng định dạng + **duy nhất** (so `normalizeEmail_` với mọi member kể cả inactive); bank fields tùy chọn. Trong lock: `id = nextMemberId_()`; append `[id, fullName, email, bankCode, bankNumber, bankOwner, 'member', '', 'active']` (password trống → người mới dùng "Quên mật khẩu"). `invalidateCache_('members')` + `logEvent`. Trả profile client-safe.
- **`setMemberActive(token, memberId, active)`** — set cột `Status` = `active`/`inactive`. **Guard: không cho tự ngừng tài khoản chính mình** (`s.memberId === memberId && !active` ⇒ throw). `invalidateCache_('members')` + `logEvent`.
- **`updateMemberInfo(token, memberId, fullName, email)`** — sửa `FullName` + `Email` (KHÔNG đụng MemberID/role/bank/status); validate tên khác rỗng, email hợp lệ + duy nhất (trừ chính member này). `invalidateCache_('members')` + `logEvent`.

### 4.4 Chặn đăng nhập inactive
- `getMemberAuthByEmail_`: đọc thêm cột `Status` → kèm `active`.
- `login(...)`: nếu `!member.active` ⇒ `throw 'ACCOUNT_INACTIVE: tài khoản đã ngừng hoạt động.'`
- `requestPasswordCode(...)`: chặn tương tự (không cho đặt lại mật khẩu cho tài khoản inactive).

### 4.5 Chặn chọn inactive khi tạo bill
- `createBillFromFormImproved`: sau bước validate member tồn tại, **từ chối nếu payer hoặc bất kỳ `selectedMembers` nào là inactive** ⇒ `throw 'Thành viên đã ngừng hoạt động, không thể thêm vào bill.'` (defense; frontend đã ẩn sẵn).

### 4.6 `doPost`
- Thêm 3 case: `addMember`, `setMemberActive`, `updateMemberInfo` — **đồng bộ với object `api`** ở frontend.

## 5. Frontend (`index.html`)

- **`api`** thêm: `addMember(token, info)`, `setMemberActive(token, memberId, active)`, `updateMemberInfo(token, memberId, fullName, email)`.
- **Cài đặt → "Thành viên & phân quyền"** (card hiện có):
  - **Form Thêm thành viên**: họ tên, email, ngân hàng (dropdown từ `banks`), số TK, chủ TK → `api.addMember` → reload danh sách.
  - **Mỗi dòng**: badge `active`/`inactive`; nút **Ngừng/Kích hoạt** (`setMemberActive`, dùng `useConfirm`); nút **Sửa** tên/email (inline hoặc modal nhỏ); giữ dropdown role + nút mời sẵn có. Busy state **theo từng hành động**.
- **CreateBill**: lọc `members` chỉ còn `active` cho checkbox chọn + dropdown payer.
- Thêm `CODE_MESSAGES.ACCOUNT_INACTIVE = 'Tài khoản đã ngừng hoạt động, vui lòng liên hệ admin.'`

## 6. Migration / khởi tạo
- `setupEverything` gọi `ensureDataSchema_` (đã có) → tạo/đảm bảo cột `Status` + default `active` + seed `NEXT_MEMBER_ID`. Idempotent, không đụng dữ liệu sẵn có.

## 7. Edge cases & guard
- Đồng thời thêm 2 member → lock quanh `nextMemberId_` + append (không trùng id).
- Email duy nhất, không phân biệt hoa/thường, xét cả active + inactive.
- Không cho admin tự ngừng tài khoản của chính mình.
- Counter trùng id hiện có ⇒ tự nhảy tiếp.
- Inactive vẫn nằm trong `getMemberMap_` ⇒ dashboard/nhắc nợ/bill cũ vẫn đúng tên.

## 8. Kiểm thử (harness local `test/`)
- **Backend** (`test/backend.test.js` thêm scenario):
  - `addMember`: id lấy từ counter & tăng dần; email trùng → throw; append đúng dòng `active`.
  - `setMemberActive`: deactivate → ẩn khỏi danh sách chọn (active flag) + chặn login + không cho tự ngừng.
  - `updateMemberInfo`: email trùng → throw; sửa tên/email OK, MemberID không đổi.
  - `createBill` từ chối khi chọn member inactive.
  - `getAllMembers` trả `active` và **không bao giờ** chứa PasswordHash.
  - `login`/`requestPasswordCode` chặn member inactive (`ACCOUNT_INACTIVE`).
- **FE↔BE** (`test/local-server.js` + Playwright, tùy chọn): thêm thành viên qua form → xuất hiện; deactivate → biến mất khỏi danh sách chọn bill.

## 9. Ngoài phạm vi (YAGNI)
- Xóa cứng thành viên; admin sửa bank hộ; import hàng loạt; phân trang danh sách.
