# 05. Use Case

Phần 1 là sơ đồ tổng quan: tác nhân nào dùng những use case nào. Phần 2 là đặc
tả chi tiết các use case quan trọng. Mỗi use case liên kết ngược tới User Story ở
[04-user-stories.md](04-user-stories.md).

## 1. Sơ đồ tổng quan

Mermaid không có loại sơ đồ use case riêng, nên dùng flowchart: hình tròn dẹt là
tác nhân, hình chữ nhật bo góc là use case, khung là ranh giới hệ thống.

```mermaid
flowchart LR
    KVL(["Khách vãng lai"])
    TV(["Thành viên"])
    CTV(["Cựu thành viên"])
    TQ(["Thủ quỹ<br/>bills.approve, reports.view"])
    TT(["Ban truyền thông<br/>posts, site, notifications"])
    QTV(["Quản trị viên"])
    CRON(["Hệ thống: Cron"])

    subgraph PUB["Trang công khai"]
        UC_P1("Xem trang chủ, tin tức")
        UC_P2("Xem trang HBAAC, video recap")
        UC_P3("Bấm đăng ký sang Google Form")
    end

    subgraph ACC["Tài khoản"]
        UC01("UC-01 Đăng nhập, đặt mật khẩu OTP")
        UC_A2("Khai tài khoản ngân hàng")
        UC_A3("Xem danh bạ, hồ sơ")
        UC_A4("Đọc hộp thư thông báo")
    end

    subgraph FIN["Tài chính"]
        UC02("UC-02 Tạo bill")
        UC03("UC-03 Duyệt bill")
        UC04("UC-04 Báo đã chuyển và xác nhận")
        UC05("UC-05 Tự ghi nhận tiền mặt")
        UC06("UC-06 Sửa, huỷ bill")
        UC16("UC-16 Nhắc nợ tự động")
        UC_F7("Xem thống kê, báo cáo nợ")
    end

    subgraph ORG["Tổ chức CLB"]
        UC07("UC-07 Gửi thông báo")
        UC08("UC-08 Quản lý vai trò")
        UC09("UC-09 Gán vai trò")
        UC10("UC-10 Chuyển gen")
        UC11("UC-11 Chuyển thành cựu, kích hoạt lại")
        UC12("UC-12 Ghi chú bàn giao")
    end

    subgraph CMS["Nội dung"]
        UC13("UC-13 Sửa nội dung trang, bật tắt tuyển")
        UC14("UC-14 Viết bài, tải ảnh")
    end

    subgraph SYS["Vận hành"]
        UC15("UC-15 Cấu hình email Gmail")
        UC_S2("Cấu hình hệ thống, tác vụ tự động")
        UC_S3("Xem nhật ký")
    end

    KVL --- UC_P1
    KVL --- UC_P2
    KVL --- UC_P3

    TV --- UC01
    TV --- UC_A2
    TV --- UC_A3
    TV --- UC_A4
    TV --- UC02
    TV --- UC04
    TV --- UC05
    TV --- UC06

    CTV --- UC01
    CTV --- UC04
    CTV --- UC05
    CTV --- UC_A4

    TQ --- UC03
    TQ --- UC06
    TQ --- UC_F7

    TT --- UC07
    TT --- UC13
    TT --- UC14

    TV --- UC12

    QTV --- UC08
    QTV --- UC09
    QTV --- UC10
    QTV --- UC11
    QTV --- UC15
    QTV --- UC_S2
    QTV --- UC_S3

    CRON --- UC16
```

Ghi chú về kế thừa tác nhân: Thủ quỹ, Ban truyền thông và Quản trị viên đều là
**thành viên**, nên làm được mọi use case của thành viên. Quản trị viên có mọi
quyền nên làm được mọi use case của Thủ quỹ và Ban truyền thông. Cựu thành viên
chỉ còn các use case tất toán: đăng nhập, xem và trả nợ, xác nhận tiền đã nhận,
đọc hộp thư.

## 2. Đặc tả chi tiết

Mẫu chung của mỗi use case: mã, tên, tác nhân, mục tiêu, tiền điều kiện, kích
hoạt, luồng chính, luồng thay thế và ngoại lệ, hậu điều kiện, quy tắc nghiệp vụ,
User Story liên quan.

---

### UC-01. Đăng nhập, đặt mật khẩu bằng OTP

| | |
|---|---|
| **Tác nhân** | Thành viên, cựu thành viên (chính); máy chủ email (phụ) |
| **Mục tiêu** | Vào hệ thống với phiên đăng nhập hợp lệ |
| **Tiền điều kiện** | Email đã có trong `members`, `active = 1`. Để đặt mật khẩu: email hệ thống đã cấu hình |
| **Kích hoạt** | Người dùng mở `/login`, hoặc bị chuyển tới đó khi mở một trang thành viên |

**Luồng chính (đã có mật khẩu)**

1. Người dùng nhập email và mật khẩu.
2. Hệ thống kiểm tra số lần sai của email trong KV.
3. Hệ thống đọc thành viên theo email và so mật khẩu PBKDF2.
4. Hệ thống kiểm tra `active = 1`.
5. Hệ thống xoá bộ đếm sai, ký token (hạn 30 ngày), nạp vai trò và quyền.
6. Hệ thống trả token, hồ sơ và dữ liệu khởi động; SPA chuyển tới trang người
   dùng định mở, mặc định `/portal`.

**Luồng thay thế A1: lần đầu hoặc quên mật khẩu**

1. Người dùng bấm "Lần đầu / Quên mật khẩu", nhập email.
2. Hệ thống kiểm tra chờ 60 giây giữa hai lần và trần 30 mã mỗi giờ toàn hệ
   thống.
3. Nếu email hợp lệ và đang hoạt động, hệ thống lưu mã 6 số (10 phút) và gửi
   email. Dù email có tồn tại hay không, màn hình đều báo đã gửi.
4. Người dùng nhập mã và mật khẩu mới (tối thiểu 8 ký tự).
5. Hệ thống kiểm tra mã, lưu mật khẩu băm, tăng `token_version`, đăng nhập luôn.

**Ngoại lệ**

| Mã | Tình huống | Kết quả |
|---|---|---|
| E1 | Sai mật khẩu | `LOGIN_FAILED`, tăng bộ đếm |
| E2 | Sai 5 lần trong 15 phút | `LOGIN_LOCKED`, gợi ý dùng OTP |
| E3 | Chưa đặt mật khẩu | `NO_PASSWORD_SET`, chuyển sang A1 |
| E4 | Tài khoản bị khoá | `ACCOUNT_INACTIVE` |
| E5 | Mã OTP sai, hết hạn, sai quá 5 lần | `OTP_INVALID`, `OTP_EXPIRED`, `OTP_LOCKED` |
| E6 | Gửi email thất bại | `MAIL_SEND_FAILED` |

**Hậu điều kiện**: SPA giữ token; mọi request sau mang `Authorization: Bearer`.
Nhật ký ghi `LOGIN` hoặc `PASSWORD_SET`.

**Quy tắc nghiệp vụ**: quyền không nằm trong token, được nạp lại từ D1 ở mỗi
request. Cựu thành viên đăng nhập bình thường (Plan D). Đổi mật khẩu hoặc khoá
tài khoản thu hồi mọi token cũ.

**User Story**: US-01-01, US-01-02, US-01-03, US-01-05.

---

### UC-02. Tạo bill

| | |
|---|---|
| **Tác nhân** | Thành viên (không phải cựu thành viên) |
| **Mục tiêu** | Ghi một khoản đã ứng và chia cho người tham gia |
| **Tiền điều kiện** | Đã đăng nhập; `status = active` (Plan D). Người ứng nên đã khai tài khoản ngân hàng để QR đúng |
| **Kích hoạt** | Mở `/create-bill` |

**Luồng chính**

1. Người tạo nhập nội dung, tổng tiền, ngày, chọn người ứng tiền.
2. Người tạo chọn người tham gia từ danh sách thành viên đang hoạt động (không có
   cựu thành viên, không có tài khoản bị khoá).
3. Người tạo chọn chia đều hoặc tuỳ chỉnh; với tuỳ chỉnh, nhập số tiền từng
   người.
4. Người tạo chọn có gửi email hay không, rồi bấm Tạo.
5. Hệ thống kiểm tra: nội dung có, tổng lớn hơn 0, có ít nhất một người, có người
   ứng; chia tuỳ chỉnh thì tổng các phần bằng tổng bill và không phần nào âm.
6. Hệ thống kiểm tra (Plan D): người tạo không phải cựu thành viên; người ứng và
   mọi người tham gia là thành viên đang hoạt động.
7. Hệ thống chia đều (phần dư cộng cho người đầu danh sách) nếu cần.
8. Hệ thống ghi bill và mọi phần trong một batch; phần của người ứng ghi `PAID`.
9. Người tạo không có `bills.approve`: bill `PENDING_APPROVAL`, người có quyền
   duyệt nhận thông báo `BILL_PENDING_APPROVAL`. Kết thúc; tiếp tục ở UC-03.
10. Người tạo có `bills.approve`: bill `OPEN`, người nợ nhận thông báo
    `BILL_NEW`; nếu chọn gửi email thì gửi email kèm QR.

**Luồng thay thế**

- A1. Người ứng không phải người tạo (tạo hộ): hợp lệ; tiền chuyển về tài khoản
  của người ứng.
- A2. Người tạo không có trong bill: hợp lệ; người tạo vẫn sửa, huỷ được bill.

**Ngoại lệ**

| Mã | Tình huống | Kết quả |
|---|---|---|
| E1 | Dữ liệu thiếu hoặc sai (bước 5) | 400 kèm lý do cụ thể |
| E2 | Người tạo là cựu thành viên (Plan D) | 403 |
| E3 | Có cựu thành viên hoặc người bị khoá trong danh sách hoặc làm người ứng (Plan D) | 400 |
| E4 | Có id thành viên không tồn tại | 400 "Có thành viên không tồn tại." |

**Hậu điều kiện**: một bill và đủ số phần, tổng các phần bằng tổng bill. Nhật ký
`CREATE_BILL`.

**Quy tắc nghiệp vụ**: tiền là số nguyên đồng; phần của người ứng luôn `PAID`;
tạo bill không cần quyền nào; bill do người có `bills.approve` tạo bỏ qua bước
duyệt.

**User Story**: US-02-01, US-02-02, US-02-03, US-02-04.

---

### UC-03. Duyệt bill

| | |
|---|---|
| **Tác nhân** | Người có `bills.approve` (Thủ quỹ, Quản trị viên) |
| **Mục tiêu** | Mở hoặc từ chối một bill do thành viên tạo |
| **Tiền điều kiện** | Bill ở `PENDING_APPROVAL` |
| **Kích hoạt** | Thông báo `BILL_PENDING_APPROVAL`, hoặc chấm đỏ ở mục Duyệt |

**Luồng chính (duyệt)**

1. Người duyệt mở `/approvals`, xem danh sách bill chờ: nội dung, tổng, người
   ứng, người tạo, từng phần.
2. Người duyệt bấm Duyệt.
3. Hệ thống đổi `PENDING_APPROVAL` thành `OPEN` (chỉ khi bill còn đang chờ).
4. Hệ thống báo `BILL_APPROVED` cho người tạo, `BILL_NEW` cho từng người nợ, và
   gửi email kèm QR cho người nợ.

**Luồng thay thế A1: từ chối**

1. Người duyệt bấm Từ chối và nhập lý do.
2. Hệ thống đổi sang `REJECTED` và ghi lý do vào `rejection_history` trong một
   batch.
3. Người tạo nhận thông báo `BILL_REJECTED` và email; lý do hiện ở danh sách bill
   của họ.

**Ngoại lệ**

| Mã | Tình huống | Kết quả |
|---|---|---|
| E1 | Bill không còn ở trạng thái chờ (người khác đã xử lý) | 400 |
| E2 | Từ chối không có lý do | 400 |
| E3 | Người gọi không có `bills.approve` | 403, ghi nhật ký |

**Hậu điều kiện**: bill `OPEN` và phát sinh nợ, hoặc `REJECTED` kèm lý do.

**Quy tắc nghiệp vụ**: không có thao tác "gửi lại" bill bị từ chối; người tạo
tạo bill mới. Người duyệt cũng có thể sửa bill trước khi duyệt (UC-06).

**User Story**: US-03-05.

---

### UC-04. Báo đã chuyển và người ứng xác nhận

| | |
|---|---|
| **Tác nhân** | Người nợ (thành viên hoặc cựu thành viên); người ứng tiền (thành viên hoặc cựu thành viên) |
| **Mục tiêu** | Khoản nợ được ghi là đã trả sau khi chính người nhận tiền xác nhận |
| **Tiền điều kiện** | Bill `OPEN`; phần của người nợ `UNPAID` |
| **Kích hoạt** | Người nợ mở khoản nợ từ thông báo, email hoặc trang Cá nhân |

**Luồng chính**

1. Người nợ xem khoản nợ: số tiền, người ứng, mã QR, nội dung chuyển khoản.
2. Người nợ chuyển khoản bằng app ngân hàng.
3. Người nợ bấm "Tôi đã chuyển".
4. Hệ thống đổi phần đó sang `PENDING` (chỉ phần của chính người gọi, đang
   `UNPAID`, trên bill `OPEN`) và báo `PAYMENT_CLAIMED` cho người ứng.
5. Người ứng kiểm tra tài khoản, mở `/approvals`, bấm "Đã nhận".
6. Hệ thống kiểm tra người gọi đúng là người ứng của bill, đổi `PENDING` thành
   `PAID`, ghi ngày trả.
7. Nếu mọi phần của bill đã `PAID`, bill thành `DONE`.
8. Người nợ nhận `PAYMENT_APPROVED`.

**Luồng thay thế A1: người ứng chưa thấy tiền**

5a. Người ứng bấm "Chưa nhận được". Hệ thống đưa phần về `UNPAID`, báo
`PAYMENT_REJECTED` cho người nợ. Quay lại bước 1.

**Luồng thay thế A2: báo cáo buổi tối**

Nếu bật báo cáo 20:00, người ứng nhận một email liệt kê mọi khoản `PENDING` đang
chờ họ.

**Ngoại lệ**

| Mã | Tình huống | Kết quả |
|---|---|---|
| E1 | Người nợ bấm lại khi đã `PENDING` hoặc `PAID`, hoặc bill không `OPEN` | 400, không đổi gì |
| E2 | Người khác người ứng (kể cả Quản trị viên) gọi xác nhận | 403 |
| E3 | Khoản không còn `PENDING` khi người ứng bấm | 400 |

**Hậu điều kiện**: phần `PAID` có ngày trả; bill có thể `DONE`.

**Quy tắc nghiệp vụ**: chỉ người ứng xác nhận được. Trạng thái cựu thành viên
không làm mất quyền này của cả hai phía (Plan D).

**User Story**: US-03-01, US-03-02, US-03-03.

---

### UC-05. Tự ghi nhận thu tiền mặt

| | |
|---|---|
| **Tác nhân** | Người ứng tiền |
| **Mục tiêu** | Ghi một khoản đã trả khi không có lời báo chuyển (tiền mặt, người nợ không dùng app) |
| **Tiền điều kiện** | Phần của người nợ `UNPAID` hoặc `PENDING` |
| **Kích hoạt** | Mở "Khoản chưa thu" trong `/approvals` |

**Luồng chính**

1. Người ứng xem danh sách phần chưa thu trên các bill mình ứng, kèm số ngày quá
   hạn.
2. Người ứng bấm "Đã nhận" ở một dòng.
3. Hệ thống kiểm tra người gọi là người ứng, đổi phần sang `PAID`, ghi nhật ký
   `SETTLE_DIRECT`.
4. Hệ thống cập nhật bill sang `DONE` nếu đủ.
5. Người nợ nhận `PAYMENT_SETTLED`.

**Luồng thay thế A1: bỏ ghi nhận do nhầm**

1. Người ứng bỏ ghi nhận một phần `PAID`.
2. Hệ thống đưa về `UNPAID`, bill `DONE` mở lại thành `OPEN`, nhật ký
   `UNSETTLE_DIRECT`, người nợ nhận `PAYMENT_UNSETTLED`.

**Ngoại lệ**: người gọi không phải người ứng (403); phần đã ở trạng thái đích
(400, chặn bấm hai lần).

**Hậu điều kiện**: sổ nợ khớp với tiền người ứng thực nhận.

**Quy tắc nghiệp vụ**: ghi nhận một phía được ghi nhật ký khác với xác nhận có
lời báo (`SETTLE_DIRECT` và `APPROVE_PAYMENT`), để đối soát phân biệt được.

**User Story**: US-03-04.

---

### UC-06. Sửa, huỷ bill

| | |
|---|---|
| **Tác nhân** | Người tạo bill; người có `bills.approve` |
| **Mục tiêu** | Sửa bill nhập sai hoặc huỷ bill không còn đúng |
| **Tiền điều kiện** | Bill không ở `REJECTED` hay `CANCELLED` |
| **Kích hoạt** | Mở chi tiết bill, bấm Sửa hoặc Huỷ |

**Luồng chính (sửa)**

1. Hệ thống trả chi tiết bill kèm cờ `canEditFully`, `canEditBasics`,
   `canCancel` và lý do bị khoá (nếu có). Giao diện chỉ hiện nút theo các cờ này.
2. Người dùng sửa.
3. Hệ thống kiểm tra người gọi là người tạo hoặc có `bills.approve`.
4. Nếu chỉ đổi nội dung và ngày: cập nhật.
5. Nếu đổi số tiền, người tham gia, người ứng hoặc cách chia: chỉ khi chưa ai
   khác `PENDING` hay `PAID`; hệ thống kiểm tra lại như lúc tạo, rồi xoá và tạo
   lại mọi phần trong một batch.
6. Nếu bill đang `OPEN` hoặc `DONE`, người tham gia nhận `BILL_CHANGED`.

**Luồng thay thế A1: huỷ**

1. Người dùng bấm Huỷ và nhập lý do.
2. Hệ thống kiểm tra chưa ai khác `PAID`.
3. Hệ thống đổi sang `CANCELLED`, ghi người huỷ, lúc huỷ, lý do; giữ nguyên các
   phần để đọc lịch sử.
4. Người tham gia (bill đã mở) hoặc người tạo (bill đang chờ) nhận
   `BILL_CANCELLED` kèm lý do. Nhật ký mức WARN.

**Ngoại lệ**

| Mã | Tình huống | Kết quả |
|---|---|---|
| E1 | Người gọi không phải người tạo, không có `bills.approve` | 403 |
| E2 | Đổi số tiền khi đã có người `PENDING` hoặc `PAID` | 400 kèm tên người đã trả |
| E3 | Huỷ khi đã có người `PAID` | 400: hoàn tiền và bỏ ghi nhận trước |
| E4 | Thiếu lý do huỷ | 400 |

> **Giả định (Plan D):** khi sửa toàn bộ, luật "không chọn cựu thành viên hoặc
> người bị khoá" áp dụng cho người **mới thêm** vào bill; người đã có trong bill
> từ trước mà nay thành cựu thì được giữ nguyên. Một cựu thành viên là người tạo
> bill vẫn sửa, huỷ được bill đó theo đúng các luật trên.

**Hậu điều kiện**: tổng các phần luôn bằng tổng bill; bill huỷ ra khỏi sổ nợ và
khỏi nhắc nợ.

**User Story**: US-02-05, US-02-06, US-02-07.

---

### UC-07. Gửi thông báo

| | |
|---|---|
| **Tác nhân** | Người có `notifications.send` (Ban truyền thông, Quản trị viên) |
| **Mục tiêu** | Đưa một thông báo tới hộp thư của một nhóm thành viên |
| **Tiền điều kiện** | Có ít nhất một người nhận đang hoạt động |
| **Kích hoạt** | Mở `/notifications`, phần soạn thông báo |

**Luồng chính**

1. Người gửi nhập tiêu đề (tối đa 120 ký tự) và nội dung (tối đa 2000 ký tự).
2. Người gửi chọn người nhận: cả CLB, theo vai trò, hoặc từng người (tối đa 90).
3. Hệ thống quy nhóm nhận ra danh sách người: chỉ tài khoản `active = 1`; với
   "cả CLB", chỉ thành viên, không gồm cựu thành viên (Plan D).
4. Hệ thống lưu thông báo và tạo một dòng trong hộp thư mỗi người nhận.
5. Người gửi thấy thông báo trong danh sách đã gửi, kèm số người nhận và số đã
   đọc.

**Luồng thay thế A1: thu hồi**: người gửi xoá thông báo; nó biến khỏi mọi hộp
thư.

**Ngoại lệ**: thiếu tiêu đề, quá dài, nhóm nhận rỗng (400); tạo dòng hộp thư lỗi
thì xoá luôn bản ghi thông báo và báo lỗi.

**Hậu điều kiện**: người nhận thấy chấm đỏ trên chuông trong vòng 60 giây.

**Quy tắc nghiệp vụ**: thông báo thủ công chỉ trong app, không gửi email, để dành
hạn mức email cho nhắc nợ. Người gia nhập sau không thấy thông báo cũ.

> **Giả định (Plan D):** gửi theo vai trò hoặc từng người vẫn có thể chọn cựu
> thành viên nếu chọn đích danh; chỉ "cả CLB" loại cựu thành viên. Cựu thành
> viên không giữ vai trò nên gửi theo vai trò tự nhiên không tới họ.

**User Story**: US-04-02.

---

### UC-08. Quản lý vai trò

| | |
|---|---|
| **Tác nhân** | Người có `roles.manage` (Quản trị viên) |
| **Mục tiêu** | Tạo, sửa, xoá vai trò là gói quyền |
| **Tiền điều kiện** | Đã đăng nhập |
| **Kích hoạt** | Cài đặt, tab Vai trò |

**Luồng chính (tạo)**

1. Người dùng nhập tên (tối đa 50 ký tự), mô tả (tối đa 200), chọn quyền từ danh
   mục.
2. Hệ thống kiểm tra quyền tồn tại và người dùng đang có **mọi** quyền được chọn.
3. Hệ thống lưu vai trò và quyền.

**Luồng thay thế**

- A1. Sửa: người dùng phải có mọi quyền của vai trò cả trước lẫn sau khi sửa.
  Vai trò hệ thống chỉ đổi được tên và mô tả.
- A2. Xoá: người dùng phải có mọi quyền của vai trò; mọi người đang giữ vai trò
  mất nó ngay.

**Ngoại lệ**: tên trùng (400); quyền không tồn tại (400); vượt quyền mình (403);
xoá vai trò hệ thống (400).

**Hậu điều kiện**: quyền của người giữ vai trò đổi ngay ở request tiếp theo.

> **Giả định (Plan D):** xoá vai trò đóng các dòng `role_history` đang mở của
> vai trò đó (ghi `revoked_at`) và giữ lịch sử bằng `role_name`; ghi chú bàn
> giao của vai trò bị xoá theo. Cần chốt có giữ ghi chú hay không.

**User Story**: US-05-01, US-05-02.

---

### UC-09. Gán vai trò

| | |
|---|---|
| **Tác nhân** | Người có `members.manage` |
| **Mục tiêu** | Cho một thành viên giữ đúng tập vai trò |
| **Tiền điều kiện** | Người được gán là thành viên (không phải cựu, Plan D) |
| **Kích hoạt** | Cài đặt, tab Thành viên, bấm vào chip vai trò của một người |

**Luồng chính**

1. Người dùng chọn tập vai trò mới cho người được gán.
2. Hệ thống tính các vai trò thay đổi (thêm và bớt).
3. Với mỗi vai trò thay đổi, hệ thống kiểm tra người dùng có mọi quyền của nó.
4. Nếu người được gán mất vai trò Quản trị viên, hệ thống kiểm tra còn Quản trị
   viên khác đang hoạt động, không phải cựu.
5. Hệ thống thay tập vai trò trong một batch; ghi `role_history` (đóng dòng của
   vai trò bị thu, mở dòng của vai trò được cấp, ở gen hiện tại) (Plan D).
6. Người được gán nhận thông báo vai trò được cấp hoặc bị thu (Plan D).

**Ngoại lệ**: vai trò không tồn tại (400); vượt quyền (403); gỡ Quản trị viên cuối
(400); người được gán là cựu thành viên (400, Plan D).

**Hậu điều kiện**: quyền đổi ngay; menu của người được gán cập nhật trong vòng 5
phút mà không cần đăng nhập lại.

**User Story**: US-05-03, US-05-04, US-04-03.

---

### UC-10. Chuyển gen (Plan D)

| | |
|---|---|
| **Tác nhân** | Quản trị viên (`generations.manage`); thành viên và cựu thành viên nhận thông báo |
| **Mục tiêu** | Bắt đầu gen mới trong một lần xác nhận: thêm người mới, cho người rời, bàn giao vai trò |
| **Tiền điều kiện** | Có đúng một gen hiện tại; email đã cấu hình nếu muốn gửi lời mời |
| **Kích hoạt** | `/generations`, bấm "Chuyển gen" |

**Luồng chính**

1. **Bước 1, gen mới**: nhập tên, nhiệm kỳ, ngày bắt đầu. Hệ thống báo ngay nếu
   tên trống hoặc trùng.
2. **Bước 2, thành viên mới**: dán danh sách "Họ tên, email" hoặc thêm từng
   người. Hệ thống chuẩn hoá (bỏ khoảng trắng, bỏ dòng trống) và đánh dấu dòng
   lỗi: email sai, trùng trong danh sách, trùng người đã có kể cả cựu thành viên.
3. **Bước 3, ở lại hay rời đi**: mọi thành viên mặc định ở lại. Người dùng đánh
   dấu người rời kèm lý do. Hệ thống hiện số tiền còn nợ và còn được nợ của mỗi
   người rời, kèm cảnh báo "vẫn đăng nhập được với tư cách cựu thành viên để tất
   toán".
4. **Bước 4, chuyển giao vai trò**: với mỗi vai trò, chọn người giữ ở gen mới
   (từ người ở lại và người mới). Mặc định giữ người cũ nếu họ ở lại. Chỉ thao
   tác được vai trò mình đủ quyền.
5. **Bước 5, xem lại và xác nhận**: tóm tắt thay đổi, chọn có gửi lời mời cho
   người mới, soạn lời chào gửi cả CLB. Hệ thống gọi xem trước và hiện lỗi, cảnh
   báo.
6. Người dùng bấm Xác nhận.
7. Hệ thống kiểm tra lại toàn bộ trên dữ liệu hiện tại.
8. Hệ thống thực hiện một `db.batch`: tạo gen mới `current`, gen cũ `archived`;
   thêm người mới vào gen mới; người rời thành `alumni`, ghi lý do, thu mọi vai
   trò; gán vai trò theo bước 4; ghi `role_history`; tạo thông báo (vai trò được
   cấp, bị thu, bị chuyển thành cựu kèm nhắc tất toán nếu còn nợ, lời chào gen
   mới cho thành viên đang hoạt động); ghi nhật ký.
9. Sau khi batch thành công, nếu đã chọn, hệ thống gửi email mời người mới.
10. Hệ thống hiện kết quả.

**Luồng thay thế**

- A1. Người dùng quay lại bước trước: dữ liệu các bước đã nhập được giữ.
- A2. Không có người mới hoặc không ai rời: hợp lệ.
- A3. Gửi email mời thất bại cho một số người: chuyển gen vẫn giữ; kết quả liệt
  kê người chưa nhận được, Quản trị viên gửi lại bằng "Mời / đặt lại mật khẩu".

**Ngoại lệ**

| Mã | Tình huống | Kết quả |
|---|---|---|
| E1 | Tên gen trống hoặc trùng | Lỗi, chặn xác nhận |
| E2 | Email người mới sai, trùng trong danh sách, trùng người đã có | Lỗi, chặn |
| E3 | Sau khi chuyển không còn Quản trị viên đang hoạt động, không phải cựu | Lỗi, chặn |
| E4 | Cấp hoặc thu vai trò vượt quyền người thực hiện | Lỗi, chặn |
| E5 | Giao vai trò cho người đang được đánh dấu rời | Lỗi, chặn |
| E6 | Dữ liệu đổi giữa xem trước và xác nhận làm phát sinh lỗi | 400 kèm danh sách, không ghi gì |
| E7 | Một lệnh trong batch lỗi | Không có thay đổi nào được lưu |

Cảnh báo (không chặn): người rời còn nợ hoặc còn được nợ; vai trò thường không
còn ai giữ; người thực hiện tự thu vai trò của chính mình.

**Hậu điều kiện**: đúng một gen hiện tại; cựu thành viên không còn vai trò; luôn
còn Quản trị viên; `role_history` phản ánh đủ; không bao giờ có trạng thái nửa
vời.

**Quy tắc nghiệp vụ**: Luật an toàn 1 đến 5 của Plan D. Xem trước và thực thi dùng
chung một hàm kiểm tra. Nợ của người rời **không** chuyển sang ai và **không**
được xoá.

> **Giả định:** lời mời gửi người mới là email hướng dẫn vào `/login` và dùng
> "Lần đầu / Quên mật khẩu", không phát OTP ngay (xem
> [03-luong-nghiep-vu.md, mục 9](03-luong-nghiep-vu.md#9-chuyển-gen-wizard-5-bước-plan-d)).

**User Story**: US-06-01 đến US-06-06, US-04-04.

---

### UC-11. Chuyển một người thành cựu thành viên, kích hoạt lại (Plan D)

| | |
|---|---|
| **Tác nhân** | Người có `members.manage` |
| **Mục tiêu** | Cho một người rời CLB giữa kỳ, hoặc đưa cựu thành viên trở lại |
| **Tiền điều kiện** | Người đó `active = 1` |
| **Kích hoạt** | Cài đặt, tab Thành viên, menu của một dòng |

**Luồng chính (chuyển thành cựu)**

1. Người dùng chọn "Chuyển thành cựu thành viên".
2. Hệ thống hiện số tiền người đó còn nợ và còn được nợ, cùng các vai trò sẽ bị
   thu.
3. Người dùng nhập lý do và xác nhận.
4. Hệ thống kiểm tra: sau khi thu vai trò vẫn còn Quản trị viên đang hoạt động;
   người dùng đủ quyền thu từng vai trò (`assertCanGrant`).
5. Hệ thống trong một batch: `status = alumni`, ghi lý do và thời điểm, thu mọi
   vai trò, đóng dòng `role_history`, tạo thông báo cho người đó (kèm nhắc tất
   toán nếu còn nợ), ghi nhật ký.

**Luồng thay thế A1: kích hoạt lại**

1. Người dùng chọn "Kích hoạt lại" ở một cựu thành viên.
2. Hệ thống đặt `status = active`, giữ `gen_id`, không trả lại vai trò.
3. Người đó lại được chọn vào bill mới và nhận thông báo cả CLB.

**Ngoại lệ**: người đó là Quản trị viên cuối (400); vượt quyền thu vai trò (403);
thiếu lý do (400); người đó đã ở trạng thái đích (400).

**Hậu điều kiện**: cựu thành viên vẫn đăng nhập, trả nợ, xác nhận tiền đã nhận;
không tạo bill, không giữ vai trò.

**Quy tắc nghiệp vụ**: khác với khoá tài khoản (`setMemberActive`), là thao tác
riêng chặn đăng nhập.

**User Story**: US-06-07, US-06-08, US-05-04.

---

### UC-12. Viết và đọc ghi chú bàn giao (Plan D)

| | |
|---|---|
| **Tác nhân** | Người đang giữ một vai trò |
| **Mục tiêu** | Truyền lại việc đang dở và thông tin vận hành cho người kế nhiệm |
| **Tiền điều kiện** | Người dùng đang giữ ít nhất một vai trò |
| **Kích hoạt** | Hồ sơ, Vai trò của tôi; hoặc thông báo vừa được cấp vai trò |

**Luồng chính**

1. Hệ thống liệt kê các vai trò người dùng đang giữ, với mỗi vai trò: quyền, ghi
   chú của gen hiện tại (sửa được) và ghi chú các gen trước (chỉ đọc), mới nhất
   trước.
2. Người dùng viết hoặc sửa ghi chú của gen hiện tại và lưu.
3. Hệ thống kiểm tra người dùng đang giữ vai trò đó, lưu (một ghi chú mỗi vai
   trò mỗi gen), ghi người sửa và thời điểm.

**Luồng thay thế A1: người kế nhiệm**: sau khi được giao vai trò (UC-09 hoặc
UC-10), người kế nhiệm mở Vai trò của tôi và đọc ngay ghi chú các gen trước.

**Ngoại lệ**: không giữ vai trò (403); sửa ghi chú của gen đã lưu trữ (400).

**Hậu điều kiện**: ghi chú gắn với vai trò và gen, không gắn với người, nên không
mất khi người viết rời CLB.

**Quy tắc nghiệp vụ**: ghi chú không đi vào email, thông báo hay danh bạ. Không
nên ghi mật khẩu thật, chỉ ghi nơi để mật khẩu.

> **Giả định:** quyền đọc như ở [02-du-lieu.md, mục 3](02-du-lieu.md#3-dữ-liệu-nào-công-khai-dữ-liệu-nào-chỉ-thành-viên-thấy):
> chỉ người đang giữ vai trò.

**User Story**: US-06-09, US-07-04.

---

### UC-13. Sửa nội dung trang và bật/tắt tuyển thành viên

| | |
|---|---|
| **Tác nhân** | Người có `site.manage` (Ban truyền thông, Quản trị viên); khách vãng lai xem kết quả |
| **Mục tiêu** | Cập nhật landing page và trang HBAAC không cần deploy |
| **Tiền điều kiện** | Đã đăng nhập, có quyền |
| **Kích hoạt** | Mở `/site-content` |

**Luồng chính**

1. Hệ thống trả nội dung 4 mục (Giới thiệu, Hoạt động, Tuyển thành viên, HBAAC)
   kèm người sửa cuối.
2. Người dùng chọn tab, sửa, bấm Lưu mục đó.
3. Hệ thống kiểm tra mục đó: số mục đúng giới hạn (vd. đúng 3 số liệu, 1 đến 3
   giải), chữ không trống và không quá dài, link chỉ `https://`, ngày giờ đúng
   dạng giờ Việt Nam và tồn tại, biểu tượng thuộc danh sách cho phép.
4. Với HBAAC (Plan B): link video recap được chuẩn hoá về nền tảng và mã video;
   chỉ nhận YouTube hoặc Facebook.
5. Hệ thống lưu mục đó, ghi người sửa, ghi nhật ký.
6. Khách vãng lai thấy nội dung mới ở lần tải trang sau.

**Luồng thay thế A1: bật/tắt tuyển thành viên**

1. Người dùng bật hoặc tắt công tắc ở tab Tuyển thành viên.
2. Hệ thống chỉ lưu trạng thái công tắc cùng nội dung **đã lưu** của mục đó,
   không kèm phần đang sửa dở.
3. Mục tuyển thành viên và link trên menu hiện hoặc ẩn.

**Ngoại lệ**: dữ liệu không hợp lệ (400, chỉ rõ trường); không có quyền (403);
link video không thuộc nền tảng cho phép (400).

**Hậu điều kiện**: trang công khai đọc `site_content` và không gì khác; tên người
sửa không bao giờ ra trang công khai.

**Quy tắc nghiệp vụ**: trạng thái nút đăng ký và các mốc tính lúc xem theo giờ
Việt Nam, không ai bật tay "đã mở" hay "đã xong". Trang chỉ nhúng URL tự dựng từ
nền tảng và mã video, không nhúng nguyên chuỗi người dùng dán. Iframe chỉ nạp khi
khách bấm phát.

> **Giả định (Plan B):** theo mục D9 của Plan D, HBAAC có **một** video
> (`recapVideoUrl`), không phải danh sách tối đa 6 như bản Plan B gốc. Để trống
> là ẩn mục video.

**User Story**: US-09-01 đến US-09-05.

---

### UC-14. Viết bài và tải ảnh

| | |
|---|---|
| **Tác nhân** | Người có `posts.manage` |
| **Mục tiêu** | Đăng tin lên trang công khai, có ảnh lưu trên hạ tầng của CLB |
| **Tiền điều kiện** | Đã đăng nhập, có quyền |
| **Kích hoạt** | Mở `/posts` |

**Luồng chính**

1. Người viết tạo bài: tiêu đề, slug (tự sinh, sửa được), tóm tắt, chuyên mục,
   nội dung Markdown.
2. Người viết chọn ảnh từ máy; trình duyệt thu nhỏ về WebP cạnh dài 1600px.
3. Hệ thống nhận ảnh, kiểm tra tối đa 5 MB và loại file theo byte đầu (JPEG, PNG,
   WebP, GIF), tính khoá theo hash, lưu R2 và chỉ mục `media` (ảnh trùng trả bản
   đã có).
4. Người viết chèn ảnh vào nội dung hoặc đặt làm ảnh bìa, lưu nháp.
5. Người viết bấm Xuất bản; hệ thống ghi ngày xuất bản lần đầu.
6. Bài hiện ở `/news` và `/news/<slug>`, link chia sẻ có ảnh xem trước.

**Luồng thay thế**

- A1. Dán link ảnh `https://` bên ngoài thay vì tải lên: vẫn được.
- A2. Gỡ bài: bài về nháp, link công khai trả 404.
- A3. Xoá ảnh trong thư viện: chỉ khi không bài nào dùng.

**Ngoại lệ**: file không phải ảnh hoặc SVG (400); quá 5 MB (400); slug trùng (400);
xoá ảnh đang dùng (400 kèm tên bài).

**Hậu điều kiện**: ảnh phục vụ từ `/api/public/media/*`, cache 1 năm, không đọc
D1.

**Quy tắc nghiệp vụ**: Markdown tắt HTML thô; bài nháp là 404 với khách.

**User Story**: US-08-02 đến US-08-05.

---

### UC-15. Cấu hình email Gmail bằng App Password (Plan C)

| | |
|---|---|
| **Tác nhân** | Người có `settings.manage` (Quản trị viên); Gmail (phụ) |
| **Mục tiêu** | Hệ thống gửi được email OTP, báo bill, nhắc nợ |
| **Tiền điều kiện** | Có một tài khoản Gmail của CLB đã bật xác minh 2 bước |
| **Kích hoạt** | Cài đặt, tab Email (`/settings?tab=email`) |

**Luồng chính**

1. Người dùng mở hướng dẫn "Lấy App Password ở đâu?" (3 bước, link
   `myaccount.google.com/apppasswords`) và tạo App Password trên Google.
2. Người dùng nhập Gmail gửi, App Password (dán nguyên, có dấu cách cũng được),
   tên người gửi; bấm Lưu.
3. Hệ thống bỏ dấu cách, kiểm tra đủ 16 ký tự, tự điền máy chủ
   `smtp.gmail.com`, cổng 465, tài khoản đăng nhập bằng Gmail gửi.
4. Hệ thống mã hoá App Password (AES-256-GCM) và lưu vào `system_config`.
5. Người dùng bấm "Gửi thử cho tôi".
6. Hệ thống gửi một email thật tới chính địa chỉ của người dùng và báo kết quả.

**Luồng thay thế A1: Nâng cao**: người dùng mở mục "Nâng cao" (mặc định thu gọn)
để dùng máy chủ SMTP khác hoặc Resend (API key cũng được mã hoá).

**Ngoại lệ**

| Mã | Tình huống | Kết quả |
|---|---|---|
| E1 | App Password không đủ 16 ký tự | Form báo lỗi, không lưu |
| E2 | Gmail từ chối đăng nhập | "Gmail từ chối App Password", không hiện mã `535 5.7.8` |
| E3 | Hết hạn mức gửi | Báo rõ là hết hạn mức, khác lỗi thông thường |
| E4 | Người gọi không có `settings.manage` | 403 |

**Hậu điều kiện**: các khoá email chỉ sửa được qua màn này (`updateSettings` từ
chối chúng); mật khẩu không bao giờ trả về giao diện, chỉ hiện "đã lưu".

**Quy tắc nghiệp vụ**: cổng 465 (TLS ngay từ đầu), không dùng 587 vì `startTls()`
không ổn định trên Workers; cổng 25 bị chặn. Email từ `workers.dev` dễ vào Spam vì
không có SPF/DKIM cho tên miền này.

> **Giả định:** chế độ Gmail lưu `MAIL_PROVIDER = smtp` với các giá trị tự điền,
> không thêm giá trị provider mới `gmail`. Banner "Đang dùng cấu hình từ biến môi
> trường" bị bỏ, nhưng cơ chế dự phòng về secret vẫn giữ.

**User Story**: US-10-02, US-10-01.

---

### UC-16. Nhắc nợ tự động

| | |
|---|---|
| **Tác nhân** | Hệ thống (Cron 09:00 giờ Việt Nam); người nợ nhận nhắc |
| **Mục tiêu** | Nhắc người nợ quá hạn mà không ai phải làm tay |
| **Tiền điều kiện** | `AUTO_REMINDER_ENABLED = true` |
| **Kích hoạt** | Cron `0 2 * * *` UTC |

**Luồng chính**

1. Hệ thống dọn thông báo đã đọc hơn 90 ngày (lỗi ở bước này không chặn bước
   sau).
2. Hệ thống lấy các bill `OPEN` còn phần `UNPAID`.
3. Với mỗi bill, lấy người nợ `UNPAID`, có email, `active = 1` (gồm cả cựu thành
   viên).
4. Lọc người quá `REMINDER_DAYS_THRESHOLD` ngày và chưa bị nhắc
   `MAX_REMINDERS` lần (`0` là không giới hạn).
5. Gửi email nhắc kèm QR; tạo thông báo `DEBT_REMINDER` trong app cho mọi người
   đến hạn, bất kể email thành công hay không.
6. Tăng `reminder_count` cho người đã được thử gửi.
7. Ghi nhật ký tổng kết.

**Ngoại lệ E1: hết hạn mức email**: dừng cả lượt ngay, ghi `ERROR
CRON_REMINDERS_HALTED`; người đã đến hạn của bill đang xử lý vẫn có thông báo
trong app.

**Hậu điều kiện**: không ai bị nhắc quá số lần cho phép; tài khoản bị khoá không
bị nhắc.

**User Story**: US-04-05, US-10-04.
