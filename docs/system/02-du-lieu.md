# 02. Dữ liệu

Toàn bộ dữ liệu nằm trong một cơ sở dữ liệu D1 (SQLite), trừ ảnh (R2) và dữ liệu
tạm (KV). Migration nằm ở `api/migrations/`; code SQL chỉ nằm trong
`api/src/db/` và `api/src/domain/`.

## 1. Sơ đồ ER

Bảng `generations`, `role_history`, `handover_notes` và các cột `gen_id`,
`status`, `left_at`, `left_reason` của `members` đến từ migration
`0010_generations.sql`. Cột chỉ ghi những cột quan trọng, không đủ mọi cột.

```mermaid
erDiagram
    generations ||--o{ members : "gen gia nhập"
    generations ||--o{ role_history : "ở gen"
    generations ||--o{ handover_notes : "của gen"

    members ||--o{ member_roles : "đang giữ"
    roles ||--o{ member_roles : "được giữ bởi"
    roles ||--o{ role_permissions : "gồm quyền"
    members ||--o{ role_history : "đã giữ"
    roles ||--o{ role_history : "lịch sử (không FK)"
    roles ||--o{ handover_notes : "ghi chú bàn giao"
    members ||--o{ handover_notes : "người viết"

    members ||--o{ bills : "người ứng tiền"
    members ||--o{ bills : "người tạo"
    bills ||--o{ splits : "chia thành"
    members ||--o{ splits : "phần phải trả"
    bills ||--o{ rejection_history : "lý do từ chối"
    members ||--o{ rejection_history : "người từ chối"
    banks ||--o{ members : "ngân hàng (logic, không FK)"

    members ||--o{ notifications : "hộp thư"
    announcements ||--o{ notifications : "phát tới"
    members ||--o{ announcements : "người gửi"

    members ||--o{ posts : "tác giả"
    members ||--o{ media : "người tải"
    members |o--o{ site_content : "người sửa cuối"

    generations {
        INTEGER id PK
        TEXT name UK "không phân biệt hoa thường"
        TEXT term "nhiệm kỳ, ví dụ 2026-2027"
        TEXT started_at "ngày bắt đầu"
        TEXT ended_at
        TEXT status "current hoặc archived, đúng một current"
    }
    members {
        INTEGER id PK
        TEXT full_name
        TEXT email UK "không phân biệt hoa thường"
        TEXT bank_code "mã ngân hàng VietQR"
        TEXT bank_number
        TEXT bank_owner
        INTEGER active "1 hoặc 0, 0 là bị khoá"
        TEXT status "active hoặc alumni"
        INTEGER gen_id FK "gen gia nhập"
        TEXT left_at "lúc rời CLB"
        TEXT left_reason "lý do rời, có thể rỗng"
        TEXT password_hash "PBKDF2, NULL khi chưa đặt"
        INTEGER token_version "tăng để thu hồi token"
        TEXT role "cột cũ, không còn đọc"
    }
    roles {
        INTEGER id PK
        TEXT name UK
        TEXT description
        INTEGER is_system "1 là Quản trị viên, tối đa một"
    }
    role_permissions {
        INTEGER role_id PK, FK
        TEXT permission PK "tên trong danh mục"
    }
    member_roles {
        INTEGER member_id PK, FK
        INTEGER role_id PK, FK
    }
    role_history {
        INTEGER id PK
        INTEGER member_id FK
        INTEGER role_id "không FK"
        TEXT role_name "chụp tên lúc ghi"
        INTEGER gen_id FK
        TEXT action "grant, keep, revoke"
        INTEGER by_member_id FK "người thực hiện"
        TEXT at
    }
    handover_notes {
        INTEGER id PK
        INTEGER role_id FK "xoá theo vai trò"
        INTEGER gen_id FK
        TEXT content
        INTEGER updated_by FK
        TEXT updated_at
    }
    bills {
        INTEGER id PK
        TEXT description
        INTEGER total_amount "lớn hơn 0"
        INTEGER paid_by_member_id FK
        INTEGER split_type "1 chia đều, 2 tuỳ chỉnh"
        TEXT bill_date
        TEXT status "PENDING_APPROVAL, OPEN, DONE, REJECTED, CANCELLED"
        TEXT reminder_sent_at
        INTEGER created_by FK
        TEXT cancelled_at
        INTEGER cancelled_by FK
        TEXT cancel_reason
    }
    splits {
        INTEGER bill_id PK, FK "xoá theo bill"
        INTEGER member_id PK, FK
        INTEGER amount "không âm"
        TEXT transfer_content "nội dung chuyển khoản"
        TEXT paid_status "UNPAID, PENDING, PAID"
        TEXT paid_date
        INTEGER reminder_count
    }
    rejection_history {
        INTEGER id PK
        INTEGER bill_id "không có FK"
        TEXT reason
        INTEGER rejected_by FK
        TEXT rejected_at
    }
    banks {
        TEXT code PK
        TEXT name
        TEXT vietqr_id
    }
    notifications {
        INTEGER id PK
        INTEGER member_id FK "người nhận"
        TEXT kind
        TEXT title
        TEXT body
        TEXT link "chỉ đường dẫn trong app"
        INTEGER announcement_id FK
        TEXT created_at
        TEXT read_at
    }
    announcements {
        INTEGER id PK
        TEXT title
        TEXT body
        TEXT audience "JSON: all, members, roles"
        INTEGER recipient_count
        INTEGER created_by FK
    }
    posts {
        INTEGER id PK
        TEXT slug UK
        TEXT title
        TEXT excerpt
        TEXT body "Markdown, tắt HTML thô"
        TEXT cover_url
        TEXT category "tin-tuc, thong-bao, su-kien"
        TEXT status "DRAFT hoặc PUBLISHED"
        TEXT published_at
        INTEGER author_id FK
    }
    media {
        INTEGER id PK
        TEXT key UK "img/hash.ext"
        TEXT content_type "jpeg, png, gif, webp"
        INTEGER size
        TEXT original_name
        INTEGER uploaded_by FK
    }
    site_content {
        TEXT section PK "about, activities, recruitment, competition"
        TEXT data "JSON đã kiểm tra"
        INTEGER updated_by FK
        TEXT updated_at
    }
    system_config {
        TEXT key PK
        TEXT value
    }
    system_log {
        INTEGER id PK
        TEXT ts
        TEXT level "INFO, WARN, ERROR"
        TEXT action
        TEXT details
        TEXT actor "tên người, không phải FK"
    }
```

Những điểm thiết kế
đáng chú ý:

- `generations` có chỉ số duy nhất một phần trên `status = 'current'`, nên
  **luôn có tối đa một** gen hiện tại; migration tạo sẵn "Gen hiện tại" và gán
  mọi thành viên đang có vào đó.
- `members.status` là `active` hoặc `alumni`, mặc định `active`, độc lập với
  `members.active` (0 là bị khoá).
- `role_history` là **nhật ký sự kiện**, không phải khoảng thời gian: mỗi dòng là
  `grant` (nhận vai trò), `keep` (giữ vai trò sang gen mới) hoặc `revoke` (thôi
  giữ). `role_id` không có khoá ngoại và có `role_name` chụp lại, nên đổi tên hay
  xoá vai trò không làm mất lịch sử.
- `handover_notes` có `UNIQUE(role_id, gen_id)`: mỗi vai trò một ghi chú cho mỗi
  gen. Xoá vai trò thì ghi chú của nó bị xoá theo (`ON DELETE CASCADE`).

## 2. Giải thích từng bảng

Cột "Ai đọc được" nói dữ liệu có thể đi tới đâu qua API. **Công khai** nghĩa là
khách vãng lai không đăng nhập đọc được.

| Bảng | Một dòng là gì | Ai đọc được |
|---|---|---|
| `generations` | Một gen (khoá) của CLB. Luôn có đúng một gen hiện tại, các gen trước được lưu trữ | Thành viên (tên gen hiện trong danh bạ, hồ sơ). Sửa: `generations.manage` |
| `members` | Một người có tài khoản: họ tên, email, tài khoản ngân hàng, trạng thái, gen gia nhập, mật khẩu băm | Thành viên và cựu thành viên đã đăng nhập, **trừ tài khoản ngân hàng** (mỗi người chỉ nhận của chính mình). **Không bao giờ công khai**. `password_hash` không bao giờ rời server. Tên tác giả bài viết là phần duy nhất đi ra trang công khai |
| `roles` | Một vai trò (Quản trị viên, Thủ quỹ, Ban truyền thông, hoặc vai trò CLB tự tạo) | Thành viên (tên vai trò không bí mật). Sửa: `roles.manage` |
| `role_permissions` | Một quyền thuộc một vai trò. Vai trò hệ thống không có dòng ở đây: nó luôn có mọi quyền | Thành viên. Sửa: `roles.manage` |
| `member_roles` | Người X **đang** giữ vai trò Y | Thành viên. Sửa: `members.manage` hoặc wizard chuyển gen |
| `role_history` | Người X đã giữ vai trò Y ở gen Z, cấp lúc nào, thu lúc nào | Thành viên (hồ sơ hiện "vai trò qua các gen"). Chỉ server ghi |
| `handover_notes` | Ghi chú bàn giao của vai trò Y ở gen Z: việc đang dở, tài khoản CLB để ở đâu | **Hạn chế**: người đang giữ vai trò Y, và người có `generations.manage` (xem mục 3) |
| `bills` | Một khoản chi do một người ứng tiền trước, cần chia cho nhiều người | Người trong bill, người ứng, người tạo, người có `bills.approve` |
| `splits` | Phần một người phải trả trên một bill, và trạng thái trả | Như `bills`. Người ứng thấy mọi phần của bill mình |
| `rejection_history` | Lý do một bill chờ duyệt bị từ chối | Người tạo bill (hiện lý do), người có `bills.approve` |
| `banks` | Danh sách ngân hàng hỗ trợ VietQR | Thành viên (chọn ngân hàng khi khai tài khoản) |
| `notifications` | Một thông báo trong hộp thư của một người | Chỉ chính người nhận. Mọi truy vấn lọc theo `member_id` của người gọi |
| `announcements` | Một thông báo viết tay, và nhóm người nhận | Người có `notifications.send` |
| `posts` | Một bài viết cho trang tin tức | **Công khai khi `PUBLISHED`**: slug, tiêu đề, tóm tắt, ảnh bìa, chuyên mục, ngày, tên tác giả, nội dung. Bản nháp chỉ `posts.manage` thấy |
| `media` | Chỉ mục một ảnh đã tải lên R2 | Danh sách ảnh: `posts.manage`. **Byte ảnh công khai** qua `/api/public/media/*` (đọc R2, không đọc bảng này) |
| `site_content` | Nội dung một mục của trang công khai (JSON) | **Công khai phần `data`**. Người sửa cuối và thời điểm sửa chỉ `site.manage` thấy |
| `system_config` | Một khoá cấu hình | Chỉ các khoá trong danh sách an toàn (`CLUB_NAME`, ngưỡng nhắc, `PUBLIC_APP_URL`…) đi tới thành viên. Cấu hình email chỉ `settings.manage` thấy, mật khẩu không bao giờ trả về |
| `system_log` | Một dòng nhật ký: ai làm gì, lúc nào, kể cả các lần bị từ chối | `logs.view` |

## 3. Dữ liệu nào công khai, dữ liệu nào chỉ thành viên thấy

```mermaid
flowchart LR
    subgraph PUBLIC["Công khai: khách vãng lai đọc được"]
        P1["posts đã xuất bản<br/>và tên tác giả"]
        P2["site_content.data<br/>số liệu, hoạt động, tuyển thành viên,<br/>HBAAC, video recap"]
        P3["Byte ảnh trong R2"]
    end
    subgraph MEMBER["Chỉ người đã đăng nhập"]
        M1["members: tên, email, gen, trạng thái, vai trò"]
        M2["roles, role_history, generations"]
        M3["bills, splits của bill mình liên quan"]
        M4["notifications của chính mình"]
    end
    subgraph RESTRICTED["Theo quyền hoặc theo người"]
        R1["Số tài khoản ngân hàng: chỉ chủ tài khoản thấy,<br/>server dùng để dựng QR cho người trả"]
        R2N["handover_notes"]
        R3["Mọi bill, báo cáo nợ: bills.approve, reports.view"]
        R4["Cấu hình email: settings.manage"]
        R5["system_log: logs.view"]
    end
    SECRET["Không bao giờ rời server:<br/>password_hash, token_version,<br/>SMTP_PASSWORD_ENC, RESEND_API_KEY_ENC"]
```

Một số điểm cần chú ý:

- **Số tài khoản ngân hàng.** Mã QR chuyển khoản được dựng ở server từ tài khoản
  của người ứng tiền, nên người trả nợ không cần tự đọc số tài khoản. Danh bạ
  và hồ sơ **không hiện số tài khoản**, và không API nào trả số tài khoản của
  người khác: `getMemberProfile` không có trường này, còn `getData` (nguồn của
  danh bạ và màn Tạo bill) xoá trắng `bankCode`, `bankNumber`, `bankOwner` của
  mọi người trừ chính người gọi (`withoutOthersBank` trong
  `api/src/domain/members.ts`).
- **Ghi chú bàn giao** có thể chứa nơi để mật khẩu tài khoản CLB. Không gửi
  qua email, không hiện trong danh bạ, không đưa vào thông báo.

**Quyền với ghi chú bàn giao** (theo `api/src/domain/generations.ts`): người
**đang giữ vai trò Y**, hoặc người có `generations.manage`, đọc được mọi ghi chú
của Y (mọi gen) và sửa được ghi chú của Y ở gen hiện tại. Người đã thôi giữ vai
trò thì không đọc được nữa (trừ khi có `generations.manage`). Vì Quản trị viên có
mọi quyền, Quản trị viên đọc và sửa được ghi chú của mọi vai trò; ban chủ nhiệm
nên biết điều này khi quyết định ghi gì vào ghi chú.

## 4. Ràng buộc quan trọng trong schema

| Ràng buộc | Chặn được gì |
|---|---|
| `members.email UNIQUE COLLATE NOCASE` | Hai tài khoản cùng email, kể cả khác hoa thường, kể cả email của cựu thành viên |
| `bills.total_amount > 0`, `splits.amount >= 0` | Bill âm hoặc bằng 0 |
| `splits PRIMARY KEY (bill_id, member_id)` và `ON DELETE CASCADE` | Một người hai phần trên cùng bill; phần nợ mồ côi |
| `bills.status CHECK (...)` | Trạng thái lạ |
| `roles.name UNIQUE`, chỉ số một phần `is_system = 1` | Hai vai trò trùng tên; hai vai trò hệ thống |
| `site_content.section CHECK (...)` | Mục nội dung không có trên trang |
| `media.key UNIQUE`, `content_type CHECK (...)` | Lưu một ảnh hai lần; lưu SVG hoặc file không phải ảnh |
| `posts.slug UNIQUE`, `status CHECK (...)` | Hai bài cùng địa chỉ |

Các ràng buộc sau là **luật trong code** (không biểu diễn được bằng `CHECK`) và
có unit test:

- Sau mọi thay đổi, còn ít nhất một người **đang hoạt động, không phải cựu
  thành viên** giữ vai trò Quản trị viên.
- Cựu thành viên không giữ vai trò nào.
- Tổng các phần của một bill luôn bằng tổng bill (phần dư khi chia đều cộng
  cho người đầu danh sách).
- Tên gen không trùng; email thành viên mới không trùng người đã có.

## 5. Dữ liệu ngoài D1

| Nơi | Khoá | Nội dung | Thời hạn |
|---|---|---|---|
| KV | `otp:<email>` | Mã OTP và số lần nhập sai | 10 phút |
| KV | `otpcd:<email>` | Chặn gửi lại mã quá nhanh | 60 giây |
| KV | `otpglobal:<giờ>` | Số mã OTP đã phát trong giờ (trần 30) | 1 giờ |
| KV | `login:<email>` | Số lần đăng nhập sai (trần 5) | 15 phút |
| R2 | `img/<32 ký tự hash>.<đuôi>` | Byte ảnh | Đến khi xoá; không xoá được khi còn bài dùng |
