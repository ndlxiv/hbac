# 03. Luồng nghiệp vụ

Phần A là các sơ đồ trạng thái: một bill, một khoản nợ, một thành viên, một gen
đi qua những trạng thái nào và cái gì làm nó chuyển. Phần B là các sơ đồ tuần
tự cho những luồng quan trọng nhất.

Tên action (`createBill`, `approveBill`, `startNewGeneration`…) khớp với
`shared/contract/src/actions.ts`; danh sách ở
[01-kien-truc.md, mục 5](01-kien-truc.md#5-danh-mục-api).

---

## Phần A. Sơ đồ trạng thái

### 1. Trạng thái bill (`bills.status`)

```mermaid
stateDiagram-v2
    [*] --> PENDING_APPROVAL : createBill, người tạo không có bills.approve
    [*] --> OPEN : createBill, người tạo có bills.approve

    PENDING_APPROVAL --> OPEN : approveBill (bills.approve)
    PENDING_APPROVAL --> REJECTED : rejectBill, bắt buộc lý do
    PENDING_APPROVAL --> CANCELLED : cancelBill (người tạo hoặc bills.approve)
    PENDING_APPROVAL --> PENDING_APPROVAL : updateBill, sửa được toàn bộ

    OPEN --> DONE : mọi phần đều PAID
    DONE --> OPEN : người ứng bỏ ghi nhận một phần
    OPEN --> CANCELLED : cancelBill, chưa ai khác PAID
    OPEN --> OPEN : updateBill

    REJECTED --> [*]
    CANCELLED --> [*]
    DONE --> [*]

    note right of PENDING_APPROVAL
        Người tham gia chưa được báo,
        chưa phát sinh nợ.
    end note
    note right of CANCELLED
        Huỷ mềm: splits giữ lại để đọc lịch sử,
        nhưng mọi truy vấn nợ chỉ lấy OPEN và DONE.
    end note
```

| Trạng thái | Nghĩa | Ai thấy nợ | Nhắc nợ |
|---|---|---|---|
| `PENDING_APPROVAL` | Chờ người có `bills.approve` duyệt | Chưa ai | Không |
| `OPEN` | Đang thu tiền | Người tham gia | Có (nếu bật) |
| `DONE` | Mọi phần đã trả | Hiện trong lịch sử đã trả | Không |
| `REJECTED` | Bị từ chối trước khi mở. Người tạo thấy lý do. Không có thao tác "gửi lại": muốn thì tạo bill mới | Không | Không |
| `CANCELLED` | Bị huỷ sau khi mở hoặc lúc đang chờ duyệt, kèm lý do | Không | Không |

Sửa bill phụ thuộc tiền đã đi tới đâu (không tính phần của chính người ứng, vì
phần đó luôn là `PAID` từ đầu):

| Tình trạng các phần của người khác | Sửa toàn bộ (số tiền, người, cách chia) | Sửa nội dung và ngày | Huỷ |
|---|---|---|---|
| Chưa ai `PENDING` hay `PAID` | Được | Được | Được |
| Có người `PENDING`, chưa ai `PAID` | Không | Được | Được |
| Có người `PAID` | Không | Được | **Không**: phải hoàn tiền cho họ và bỏ ghi nhận trước |
| Bill `REJECTED` hoặc `CANCELLED` | Không | Không | Không |

### 2. Trạng thái một khoản nợ (`splits.paid_status`)

```mermaid
stateDiagram-v2
    [*] --> UNPAID : bill được tạo, phần của người khác
    [*] --> PAID : phần của chính người ứng tiền

    UNPAID --> PENDING : confirmMyPayment, người nợ báo đã chuyển (bill OPEN)
    PENDING --> PAID : reviewPayment đồng ý, chỉ người ứng tiền
    PENDING --> UNPAID : reviewPayment từ chối, chưa thấy tiền
    UNPAID --> PAID : settlePayment, người ứng tự ghi nhận (tiền mặt)
    PENDING --> PAID : settlePayment
    PAID --> UNPAID : settlePayment bỏ ghi nhận
```

Quy tắc cốt lõi: **chỉ người ứng tiền** được xác nhận một khoản đã nhận, kể cả
Quản trị viên cũng không duyệt thay. Tiền chuyển vào tài khoản của người ứng, nên
chỉ họ biết tiền đã tới hay chưa. Người có `bills.approve` chỉ **xem** được mọi
khoản đang chờ.

Luật này giữ nguyên khi người ứng đã thành cựu thành viên: họ vẫn đăng
nhập để xác nhận.

### 3. Vòng đời thành viên

Hai thuộc tính độc lập: `status` (thành viên hay cựu thành viên) và
`active` (được đăng nhập hay bị khoá).

```mermaid
stateDiagram-v2
    state "Thành viên (status active, active 1)" as TV
    state "Cựu thành viên (status alumni, active 1)" as CTV
    state "Bị khoá, đang là thành viên (active 0)" as KHOA_TV
    state "Bị khoá, đang là cựu (active 0)" as KHOA_CTV

    [*] --> TV : addMember hoặc wizard chuyển gen bước 2

    TV --> CTV : chuyển thành cựu (setMemberStatus) hoặc wizard bước 3, thu mọi vai trò
    CTV --> TV : kích hoạt lại (setMemberStatus)

    TV --> KHOA_TV : khoá tài khoản (setMemberActive false)
    KHOA_TV --> TV : mở khoá
    CTV --> KHOA_CTV : khoá tài khoản
    KHOA_CTV --> CTV : mở khoá
```

| Trạng thái | Đăng nhập | Được chọn vào bill mới | Tạo bill | Giữ vai trò | Nhận thông báo "cả CLB" | Trả nợ cũ, xác nhận tiền đã nhận | Nhận nhắc nợ |
|---|---|---|---|---|---|---|---|
| **Thành viên** | Có | Có | Có | Có | Có | Có | Có |
| **Cựu thành viên** | Có | **Không** | **Không** | **Không** | Không | **Có** | Có |
| **Bị khoá** | Không | Không | Không | Không | Không | Không | Không |

Ghi chú:

- **Rời CLB khác khoá tài khoản.** Người rời mà còn nợ hoặc còn được nợ vẫn phải
  vào được hệ thống để tất toán. Khoá dành cho trường hợp tài khoản không được
  dùng nữa (nhập nhầm, lạm dụng).
- **Khoá tài khoản thu hồi mọi phiên đang mở ngay lập tức** (tăng
  `token_version`).
- Không khoá được, không chuyển thành cựu được Quản trị viên cuối cùng đang hoạt
  động.
- Kích hoạt lại **không** trả lại vai trò cũ. Muốn có vai trò thì gán lại.
- Thành viên quay lại **không** được thêm như người mới trong wizard: email đã tồn
  tại (kể cả của cựu thành viên) bị từ chối với lời gợi ý "Kích hoạt lại người
  đó thay vì thêm mới".
- "Kích hoạt lại" (`setMemberStatus` với `active`) chỉ đổi `status` về `active`,
  xoá `left_at` và lý do, giữ nguyên `gen_id` (gen gia nhập ban đầu). Nó là thao
  tác riêng với "Mở khoá" (`setMemberActive`).
- Lý do rời là **tuỳ chọn** (tối đa 200 ký tự).
- Người được thêm, dù từng người ở Cài đặt, tab Thành viên (`addMember`) hay cả
  loạt qua wizard chuyển gen, đều thuộc gen hiện tại lúc được thêm.

### 4. Vòng đời gen (`generations.status`)

```mermaid
stateDiagram-v2
    state "current (gen hiện tại)" as CUR
    state "archived (đã lưu trữ)" as ARC

    [*] --> CUR : migration tạo Gen hiện tại, hoặc wizard tạo gen mới
    CUR --> ARC : wizard chuyển gen thực thi thành công
    CUR --> CUR : updateGeneration, sửa tên hoặc nhiệm kỳ
    ARC --> ARC : updateGeneration, sửa tên hoặc nhiệm kỳ
```

Luôn có **đúng một** gen `current`. Chuyển gen là thao tác duy nhất đổi gen hiện
tại, và nó tạo gen mới cùng lúc lưu trữ gen cũ trong một `db.batch`.

> **Giả định:** không có thao tác đưa một gen đã lưu trữ về lại hiện tại, và
> không xoá gen. Nếu chuyển gen nhầm, sửa bằng thao tác từng người (kích hoạt
> lại, gán vai trò) chứ không "hoàn tác" cả lần chuyển.

---

## Phần B. Sơ đồ tuần tự

### 5. Đăng nhập và nạp quyền ở mỗi request

```mermaid
sequenceDiagram
    autonumber
    actor U as Thành viên
    participant S as SPA
    participant W as Worker
    participant KV as KV CACHE
    participant DB as D1

    U->>S: Nhập email, mật khẩu
    S->>W: POST /api/auth/login
    W->>KV: Đọc số lần sai của email
    alt Đã sai 5 lần trong 15 phút
        W-->>S: 429 LOGIN_LOCKED
    else Còn được thử
        W->>DB: Đọc members theo email
        W->>W: Kiểm tra PBKDF2 (email lạ vẫn tốn cùng thời gian)
        alt Sai mật khẩu hoặc chưa đặt mật khẩu
            W->>KV: Tăng số lần sai
            W-->>S: 401 LOGIN_FAILED hoặc NO_PASSWORD_SET
        else Đúng nhưng active = 0
            W-->>S: 401 ACCOUNT_INACTIVE
        else Đúng
            W->>KV: Xoá bộ đếm sai
            W->>DB: Nạp vai trò và quyền (member_roles, role_permissions)
            W->>W: Ký token HMAC (memberId, token_version, hạn 30 ngày)
            W-->>S: token, hồ sơ kèm permissions, appData
        end
    end

    Note over S,W: Mọi request sau đó
    S->>W: GET /api/... với Authorization Bearer token
    W->>W: Kiểm tra chữ ký và hạn
    W->>DB: Đọc members theo id
    W->>W: So token_version, kiểm tra active = 1
    W->>DB: Nạp lại vai trò và quyền (không lấy từ token)
    alt Action cần quyền mà người gọi không có
        W->>DB: Ghi system_log REQUEST_REJECTED
        W-->>S: 403 AUTH_FORBIDDEN
    else Đủ quyền
        W->>DB: Chạy handler
        W-->>S: 200 success
    end
    Note over S: SPA tải lại hồ sơ mỗi 5 phút để ẩn/hiện menu theo quyền mới
```

Lần đầu vào hệ thống, hoặc quên mật khẩu:

```mermaid
sequenceDiagram
    autonumber
    actor U as Người dùng
    participant S as SPA
    participant W as Worker
    participant KV as KV CACHE
    participant M as Máy chủ email

    U->>S: Bấm "Quên mật khẩu?", nhập email
    S->>W: POST /api/auth/request-code
    W->>KV: Kiểm tra chờ 60 giây và trần 30 mã mỗi giờ
    alt Email không tồn tại hoặc bị khoá
        W-->>S: success (không tiết lộ email có tồn tại hay không)
    else Hợp lệ
        W->>KV: Lưu mã 6 số, hạn 10 phút
        W->>M: Gửi email chứa mã
        W-->>S: success
    end
    U->>S: Nhập mã và mật khẩu mới (tối thiểu 8 ký tự)
    S->>W: POST /api/auth/set-password
    alt Mã sai
        W->>KV: Tăng số lần sai, quá 5 lần thì huỷ mã
        W-->>S: 400 OTP_INVALID hoặc 429 OTP_LOCKED
    else Mã đúng
        W->>W: Băm PBKDF2, tăng token_version (thu hồi phiên cũ)
        W-->>S: Đăng nhập luôn: token và hồ sơ
    end
```

### 6. Tạo bill, duyệt, chia tiền, thông báo

```mermaid
sequenceDiagram
    autonumber
    actor A as Người tạo (thành viên)
    actor T as Thủ quỹ (bills.approve)
    actor P as Người tham gia
    participant W as Worker
    participant DB as D1
    participant M as Email

    A->>W: createBill (nội dung, tổng, ngày, người ứng, danh sách, cách chia)
    W->>W: Kiểm tra: tổng lớn hơn 0, có người, chia tuỳ chỉnh phải khớp tổng
    W->>DB: Người tạo không phải cựu, người ứng và người tham gia đều là thành viên đang hoạt động
    alt Vi phạm
        W-->>A: 400 kèm lý do
    else Hợp lệ
        W->>W: Chia đều, phần dư cộng cho người đầu
        W->>DB: batch: bills + mọi splits (phần người ứng = PAID)
        alt Người tạo không có bills.approve
            W->>DB: status = PENDING_APPROVAL
            W->>DB: Thông báo BILL_PENDING_APPROVAL cho mọi người có bills.approve
            W-->>A: billId, PENDING_APPROVAL
            T->>W: approveBill
            W->>DB: PENDING_APPROVAL thành OPEN
            W->>DB: BILL_APPROVED cho người tạo, BILL_NEW cho từng người nợ
            W->>M: Email báo bill kèm QR cho người nợ
        else Người tạo có bills.approve
            W->>DB: status = OPEN
            W->>DB: BILL_NEW cho từng người nợ
            opt Người tạo chọn gửi email
                W->>M: Email báo bill kèm QR
            end
            W-->>A: billId, OPEN
        end
    end
    P->>W: Mở thông báo, vào /portal?bill=id
    W-->>P: Số tiền, mã QR VietQR tới tài khoản người ứng, nội dung chuyển khoản
```

Nhánh từ chối: `rejectBill` bắt buộc có lý do; trạng thái và lý do ghi trong một
batch; người tạo nhận thông báo `BILL_REJECTED` và email, và thấy lý do ngay ở
danh sách bill của mình.

Lưu ý hiện trạng: khi duyệt một bill chờ duyệt, email báo bill **luôn** được gửi,
không phụ thuộc lựa chọn "gửi email" lúc tạo.

### 7. Thành viên báo đã chuyển, người ứng xác nhận

```mermaid
sequenceDiagram
    autonumber
    actor D as Người nợ
    actor O as Người ứng tiền
    participant W as Worker
    participant DB as D1
    participant NH as App ngân hàng

    D->>NH: Quét QR, chuyển khoản đúng nội dung
    D->>W: confirmMyPayment(billId)
    W->>DB: UPDATE splits SET PENDING WHERE của chính mình, đang UNPAID, bill OPEN
    alt Không có dòng nào đổi
        W-->>D: 400 Khoản này không tồn tại, đã trả hoặc đang chờ
    else Đổi được
        W->>DB: Thông báo PAYMENT_CLAIMED cho người ứng
        W-->>D: success
    end

    O->>NH: Kiểm tra tài khoản
    O->>W: reviewPayment(billId, memberId, approve)
    W->>W: Người gọi có phải người ứng của bill? Không thì 403
    alt Đã nhận tiền
        W->>DB: PENDING thành PAID, ghi ngày trả
        W->>DB: Nếu mọi phần PAID thì bill thành DONE
        W->>DB: PAYMENT_APPROVED cho người nợ
    else Chưa thấy tiền
        W->>DB: PENDING về UNPAID
        W->>DB: PAYMENT_REJECTED cho người nợ
    end

    Note over O,W: Tiền mặt hoặc người nợ không dùng app
    O->>W: settlePayment(billId, memberId, true)
    W->>DB: UNPAID hoặc PENDING thành PAID, log SETTLE_DIRECT
    W->>DB: PAYMENT_SETTLED cho người nợ
```

Mỗi tối 20:00 (nếu bật `ADMIN_REPORT_ENABLED`), cron gửi mỗi người ứng tiền một
email tóm tắt các khoản đang `PENDING` chờ họ xác nhận.

### 8. Nhắc nợ tự động (cron 09:00 giờ Việt Nam)

```mermaid
sequenceDiagram
    autonumber
    participant C as Cron 02h UTC
    participant W as Worker scheduled()
    participant DB as D1
    participant M as Email

    C->>W: Kích hoạt
    W->>DB: Xoá thông báo đã đọc hơn 90 ngày
    W->>DB: Đọc AUTO_REMINDER_ENABLED
    alt Tắt
        W-->>C: Dừng
    else Bật
        W->>DB: Các bill OPEN còn phần UNPAID
        loop Mỗi bill
            W->>DB: Người nợ UNPAID, có email, active = 1 (gồm cả cựu thành viên)
            W->>W: Lọc: quá REMINDER_DAYS_THRESHOLD ngày và chưa quá MAX_REMINDERS lần
            W->>M: Gửi email nhắc kèm QR
            W->>DB: Thông báo DEBT_REMINDER trong app cho mọi người đến hạn, kể cả khi email lỗi
            W->>DB: Tăng reminder_count cho người đã thử gửi
            opt Nhà cung cấp email báo hết hạn mức
                W->>DB: Log ERROR CRON_REMINDERS_HALTED
                W-->>C: Dừng cả lượt, không thử bill tiếp theo
            end
        end
        W->>DB: Log CRON_REMINDERS (số bill, đã gửi, lỗi)
    end
```

Nhắc tay: người có `bills.approve` bấm "Nhắc nợ" trên một bill (`triggerBillAction`
với `REMIND_UNPAID`). Nhắc tay bỏ qua `MAX_REMINDERS` nhưng vẫn tăng bộ đếm.

### 9. Chuyển gen: wizard 5 bước

```mermaid
sequenceDiagram
    autonumber
    actor Q as Quản trị viên (generations.manage)
    participant S as SPA /generations
    participant W as Worker
    participant DB as D1
    participant M as Email

    Q->>S: Mở /generations/new
    S->>W: getHandoverContext
    W-->>S: Gen hiện tại, các gen, thành viên kèm vai trò và công nợ từng người
    Note over Q,S: Bước 1. Tên gen mới, nhiệm kỳ, ngày bắt đầu
    Note over Q,S: Bước 2. Dán "Họ tên, email" mỗi dòng (parseMemberList). Dòng không đọc được bị đánh dấu ngay
    Note over Q,S: Bước 3. Mặc định mọi người ở lại. Đánh dấu người rời, lý do tuỳ chọn. Hiện nợ và được nợ
    Note over Q,S: Bước 4. Mỗi người ở gen mới giữ tập vai trò nào. Mặc định giữ nguyên
    Note over Q,S: Bước 5. Xem lại, chọn gửi lời mời cho người mới, soạn lời chào cả CLB
    S->>W: previewHandover(plan)
    W->>DB: Chỉ đọc: kiểm tra mọi luật
    W-->>S: errors[] và warnings[] kèm mã, tóm tắt số người mới, ở lại, rời, số thay đổi vai trò
    alt Còn lỗi
        S-->>Q: Hiện lỗi, nút Xác nhận bị khoá
    else Không lỗi (có thể có cảnh báo)
        Q->>S: Xác nhận
        S->>W: startNewGeneration(plan)
        W->>DB: Kiểm tra lại toàn bộ bằng cùng hàm (không tin kết quả xem trước)
        alt Dữ liệu đã đổi và giờ có lỗi
            W-->>S: 400 kèm lỗi đầu tiên, không ghi gì
        else Hợp lệ
            W->>DB: MỘT db.batch
            Note over W,DB: gen cũ archived, tạo gen mới current<br/>thêm thành viên mới vào gen mới<br/>người rời: status alumni, thu mọi vai trò<br/>gán vai trò theo bước 4<br/>role_history: grant, keep, revoke<br/>thông báo ROLE_GRANTED, ROLE_REVOKED, MEMBER_LEFT, GEN_STARTED<br/>system_log
            W-->>S: Gen mới, số người thêm, số người rời, số thay đổi vai trò
            opt Chọn gửi lời mời
                W->>M: Email chào mừng cho từng người mới (ngoài batch, không kèm mã)
                W-->>S: invitesSent, invitesFailed
            end
        end
    end
```

Những gì server kiểm tra (`api/src/domain/membership.ts`, dùng chung cho xem
trước và thực thi):

| Loại | Mã | Điều kiện |
|---|---|---|
| Lỗi (chặn) | `GEN_NAME_REQUIRED`, `GEN_NAME_TOO_LONG`, `GEN_NAME_TAKEN`, `GEN_TERM_TOO_LONG`, `GEN_DATE_INVALID` | Tên gen trống, quá 40 ký tự hoặc trùng; nhiệm kỳ quá 40 ký tự; ngày bắt đầu sai |
| Lỗi | `TOO_MANY_NEW` | Quá 200 người mới một lần |
| Lỗi | `NEW_NAME_REQUIRED`, `NEW_NAME_TOO_LONG`, `NEW_EMAIL_INVALID`, `NEW_EMAIL_DUPLICATE`, `NEW_EMAIL_EXISTS` | Người mới thiếu tên, tên quá 80 ký tự, email sai, trùng trong danh sách, trùng người đã có (với cựu thành viên thì gợi ý kích hoạt lại) |
| Lỗi | `LEAVER_UNKNOWN`, `LEAVER_ALREADY_ALUMNI`, `LEAVER_REASON_TOO_LONG` | Người rời không tồn tại, đã là cựu, lý do quá 200 ký tự |
| Lỗi | `ROLE_UNKNOWN`, `ROLE_TARGET_UNKNOWN`, `ROLE_TARGET_DUPLICATE`, `ROLE_FOR_ALUMNI` | Vai trò không tồn tại; gán cho người không có; gán hai lần; gán cho người rời hoặc cựu thành viên |
| Lỗi | `ROLE_ESCALATION` | Người thực hiện cấp hoặc thu một vai trò có quyền mà họ không có (`assertCanGrant`) |
| Lỗi | `NO_ADMIN_LEFT` | Sau khi chuyển, không còn thành viên **cũ**, ở lại, không bị khoá, giữ Quản trị viên. **Thành viên mới không được tính** vì họ chưa đặt mật khẩu |
| Lỗi | `WELCOME_TOO_LONG` | Lời chào quá 1000 ký tự |
| Cảnh báo | `LEAVER_OWES`, `LEAVER_OWED` | Người rời còn nợ hoặc còn được nợ: vẫn đăng nhập được với tư cách cựu thành viên để tất toán |
| Cảnh báo | `SELF_LEAVING` | Người thực hiện tự chuyển mình thành cựu và sẽ mất mọi vai trò |
| Cảnh báo | `ROLE_EMPTY` | Một vai trò đang có người giữ sẽ không còn ai ở gen mới |
| Cảnh báo | `NOTE_MISSING` | Vai trò đổi người nhưng chưa có ghi chú bàn giao cho gen hiện tại |

Hệ quả của `NO_ADMIN_LEFT`: muốn giao Quản trị viên cho người của gen mới, hãy
chuyển gen trước (giữ Quản trị viên cũ), đợi người mới đặt mật khẩu, rồi mới gán
và gỡ vai trò lẻ.

**Email mời** (`sendInviteEmails` trong `api/src/mail/send.ts`, mẫu
`templates.invite`) là email chào mừng **không kèm mã**: nó báo người mới đã được
thêm vào gen nào, có nút tới `/login` và hướng dẫn bấm "Quên mật khẩu?" để nhận mã
rồi đặt mật khẩu. Vì không phát mã lúc mời, lời mời không bị hạn 10 phút của OTP
hay trần 30 mã mỗi giờ; `invitesFailed` chỉ đếm email gửi không được (kể cả khi
nhà cung cấp báo hết hạn mức giữa chừng). Mời lỗi thì chuyển gen vẫn giữ nguyên.

### 10. Bàn giao vai trò và ghi chú bàn giao

```mermaid
sequenceDiagram
    autonumber
    actor C as Người giữ cũ (vd. Thủ quỹ gen 1)
    actor Q as Quản trị viên
    actor N as Người kế nhiệm
    participant W as Worker
    participant DB as D1

    C->>W: getHandoverNotes(Thủ quỹ)
    W->>DB: Người gọi đang giữ Thủ quỹ hoặc có generations.manage? Không thì 403
    W-->>C: Ghi chú Thủ quỹ mọi gen, canEdit = true
    C->>W: saveHandoverNote(Thủ quỹ, nội dung)
    W->>DB: Upsert handover_notes (Thủ quỹ, gen hiện tại)

    alt Bàn giao trong wizard chuyển gen
        Q->>W: startNewGeneration (bước 4: Thủ quỹ chuyển cho N)
    else Bàn giao lẻ, bất kỳ lúc nào
        Q->>W: setMemberRoles(C, bỏ Thủ quỹ) và setMemberRoles(N, thêm Thủ quỹ)
    end
    W->>W: assertCanGrant, kiểm tra còn Quản trị viên
    W->>DB: member_roles, role_history (revoke cho C, grant cho N)
    W->>DB: ROLE_REVOKED cho C, ROLE_GRANTED cho N

    N->>W: Mở thông báo, vào hồ sơ của mình, phần vai trò
    N->>W: getHandoverNotes(Thủ quỹ)
    W-->>N: Ghi chú Thủ quỹ của gen 1 và các gen trước
    N->>W: saveHandoverNote(Thủ quỹ, ghi chú cho gen hiện tại)
    Note over C,W: C không còn đọc được ghi chú Thủ quỹ, trừ khi C có generations.manage
```

### 11. Sửa nội dung trang công khai

```mermaid
sequenceDiagram
    autonumber
    actor E as Ban truyền thông (site.manage)
    actor K as Khách vãng lai
    participant S as SPA /site-content
    participant W as Worker
    participant DB as D1

    E->>S: Mở tab HBAAC
    S->>W: getSiteContentForEdit
    W-->>S: Nội dung 4 mục, ai sửa cuối, lúc nào
    E->>S: Sửa lịch thi, giải thưởng, dán link video recap
    S->>S: Kiểm tra tại chỗ: link video hợp lệ thì hiện thumbnail xem trước
    E->>S: Lưu mục HBAAC
    S->>W: updateSiteContent("competition", data)
    W->>W: Kiểm tra: link chỉ https, số mục đúng giới hạn, ngày giờ hợp lệ
    W->>W: parseVideoUrl: chỉ nhận link https của YouTube hoặc Facebook, tiêu đề video tối đa 120 ký tự
    alt Không hợp lệ
        W-->>S: 400 kèm vị trí lỗi
    else Hợp lệ
        W->>DB: Upsert site_content (competition), updated_by
        W->>DB: Log UPDATE_SITE_CONTENT
        W-->>S: Nội dung đã chuẩn hoá
    end

    K->>W: GET /hbaac
    W->>DB: seo.ts đọc site_content để ghi title và og:
    K->>W: GET /api/public/site-content
    W->>DB: Chỉ đọc site_content, kiểm tra lại từng mục
    W-->>K: Nội dung (không có tên người sửa)
    K->>K: Nút Đăng ký và trạng thái các mốc tính theo giờ Việt Nam
    K->>K: Mục "Nhìn lại mùa trước" (trước FAQ): ảnh xem trước từ i.ytimg.com (YouTube) hoặc khung màu CLB (Facebook), kèm nút phát
    K->>K: Bấm phát: trang tự dựng URL nhúng từ mã video rồi mới nạp iframe youtube-nocookie.com hoặc facebook.com
```

Mỗi mục lưu riêng, nên hai người sửa hai tab khác nhau không ghi đè nhau. Công
tắc tuyển thành viên lưu riêng ngay khi bật/tắt, không kéo theo phần đang sửa dở.

### 12. Tải ảnh cho bài viết

```mermaid
sequenceDiagram
    autonumber
    actor E as Người viết (posts.manage)
    participant S as SPA /posts
    participant W as Worker
    participant R2 as R2 hbac-media
    participant DB as D1
    actor K as Khách vãng lai

    E->>S: Chọn ảnh (vd. 8 MB)
    S->>S: Thu nhỏ trong trình duyệt: WebP, cạnh dài tối đa 1600px
    S->>W: uploadImage(tên file, base64)
    W->>W: Giải mã, tối đa 5 MB, nhận dạng theo byte đầu file
    alt Không phải JPEG, PNG, WebP, GIF (vd. SVG, HTML đổi đuôi)
        W-->>S: 400 Chỉ nhận ảnh JPEG, PNG, WebP hoặc GIF
    else Là ảnh
        W->>W: Khoá = img/ + sha256 + đuôi
        W->>DB: Đã có khoá này?
        alt Đã có
            W-->>S: Trả ảnh cũ, không lưu lần hai
        else Chưa có
            W->>R2: put (cache 1 năm, immutable)
            W->>DB: INSERT media
            W-->>S: url /api/public/media/img/...
        end
    end
    S->>S: Chèn vào Markdown hoặc đặt làm ảnh bìa
    E->>W: createPost / updatePost, rồi setPostStatus xuất bản
    K->>W: GET /api/public/media/img/...
    W->>R2: Đọc byte (không đụng D1)
    W-->>K: Ảnh, nosniff, CSP sandbox
```

Xoá ảnh (`deleteMedia`) bị từ chối khi còn bài viết dùng ảnh đó, và thông báo
nêu tên bài.
