# Mail: kiến trúc theo C4

Module mail của HBAC Hub vẽ theo mô hình C4 (Simon Brown): **Context** (hệ thống và những ai, những gì quanh nó),
**Container** (các khối chạy và nơi lưu), **Component** (các phần bên trong Worker). Mức thứ tư, **Code**, là chính mã
nguồn, tên file ghi trong từng thành phần.

Mức Component có hai bản: **hiện trạng** (27/11/2026) và **đích đến** sau Plan CL, khi mail hệ thống gom về một hộp
thư đi chung `mail_outbox` (phương án A, chốt 27/11/2026).

## Mức 1: Context

```mermaid
C4Context
  title HBAC Hub: mail (mức Context)

  Person(member, "Thành viên", "Nhận mail khoản, nhắc nợ, thông báo; trả lời đợt gửi")
  Person(approver, "Người duyệt", "Có bills.approve; nhận mail khoản chờ duyệt")
  Person(sender, "Người soạn đợt gửi", "Có mail.campaigns; soạn, gửi thử, gửi đợt")
  Person(admin, "Quản trị", "Cài tài khoản gửi, giờ tác vụ tự động")
  Person_Ext(outsider, "Người nhận ngoài CLB", "Đối tác, ứng viên: nhận đợt gửi, trả lời")

  System(hub, "HBAC Hub", "Một Cloudflare Worker: web, API, cron, nhận mail")

  System_Ext(gmail, "Gmail SMTP", "Tài khoản chính và dự phòng, cổng 465, khoảng 500 mail mỗi ngày mỗi tài khoản")
  System_Ext(routing, "Cloudflare Email Routing", "Chuyển mail gửi tới hòm của CLB vào Worker")
  System_Ext(google, "Google Sheets / Forms", "Danh sách người nhận, câu trả lời form")

  Rel(sender, hub, "Soạn và gửi đợt", "HTTPS")
  Rel(admin, hub, "Cài tài khoản gửi, hạn mức", "HTTPS")
  Rel(hub, gmail, "Gửi mọi mail", "SMTP 465")
  Rel(gmail, member, "Mail khoản, nhắc nợ, thông báo")
  Rel(gmail, approver, "Mail khoản chờ duyệt")
  Rel(gmail, outsider, "Mail đợt gửi")
  Rel(outsider, routing, "Trả lời", "SMTP")
  Rel(routing, hub, "email()", "Email Worker")
  Rel(hub, google, "Đọc Sheet", "HTTPS, tài khoản dịch vụ")
```

## Mức 2: Container

```mermaid
C4Container
  title HBAC Hub: mail (mức Container)

  Person(user, "Người dùng", "Thành viên, người duyệt, người soạn, quản trị")
  System_Ext(gmail, "Gmail SMTP", "2 tài khoản")
  System_Ext(routing, "Cloudflare Email Routing")

  System_Boundary(hub, "HBAC Hub") {
    Container(spa, "SPA", "React, Vite", "Màn Gửi mail, hộp khoản, Thông báo, Cài đặt → Email")
    Container(worker, "Worker", "Hono trên Cloudflare Workers", "API, cron mỗi phút và mỗi giờ, email(), gửi nền qua env.defer")
    Container(hub_do, "TaskHub", "Durable Object", "Đẩy trạng thái mail mới tới màn đang mở")
    ContainerDb(d1, "D1", "SQLite", "Hàng đợi, đợt gửi, mẫu, hòm thư, đếm lượt gửi theo giờ, cấu hình")
    ContainerDb(kv, "KV", "Cloudflare KV", "Giữ hàng đợi khi chạm hạn mức (mail:paused-until), tài khoản nghỉ một giờ")
    ContainerDb(r2, "R2", "Cloudflare R2", "Tệp đính kèm của mail đến (inbox/)")
  }

  Rel(user, spa, "Dùng", "HTTPS")
  Rel(spa, worker, "Gọi API, xin gửi lượt tiếp", "JSON, Bearer")
  Rel(worker, d1, "Đọc, ghi hàng đợi", "D1 binding")
  Rel(worker, kv, "Giữ, đọc trạng thái nghỉ", "KV binding")
  Rel(worker, r2, "Lưu tệp mail đến", "R2 binding")
  Rel(worker, hub_do, "Báo màn đọc lại", "fetch")
  Rel(hub_do, spa, "Đẩy", "WebSocket")
  Rel(worker, gmail, "Gửi", "SMTP 465, cloudflare:sockets")
  Rel(routing, worker, "Mail đến", "email()")
```

## Mức 3: Component, hiện trạng (27/11/2026)

Mọi mail **đi ra** qua một cửa (`openMailSession`), nhưng có **ba hàng đợi**, mỗi cái tự viết lại cách lấy hàng, thử
lại và dừng khi chạm hạn mức, và chúng chạy khác nhau.

```mermaid
C4Component
  title Worker: mail, hiện trạng

  Container(spa, "SPA")
  System_Ext(gmail, "Gmail SMTP")
  System_Ext(routing, "Email Routing")
  ContainerDb(d1, "D1")

  Container_Boundary(w, "Worker") {
    Component(bills, "Khoản", "domain/bill-mail.ts", "Thông báo khoản, nhắc nợ: hàng đợi bill_mails, màn gửi từng lượt 8, cron dọn, thử lại 3 lần")
    Component(announce, "Thông báo CLB", "domain/inbox.ts", "Gửi kèm email: cột notifications.email_status, trình duyệt gửi từng lượt 15, KHÔNG tự thử lại")
    Component(campaigns, "Đợt gửi và Form", "domain/campaigns.ts, mail-forms.ts", "Hàng đợi mail_recipients: lượt 200 hoặc 22 giây, dừng đợt sau 5 lỗi, hạn mức ngày")
    Component(direct, "Gửi thẳng", "auth, password-reset.ts, notify.ts, scheduled.ts", "Mã đăng nhập, thư mời, đặt lại mật khẩu, mail tổng hợp: không qua hàng đợi")
    Component(replies, "Hòm thư", "domain/mail-replies.ts", "email(): lưu phản hồi có mã ký vào mail_threads, mail_messages")
    Component(session, "openMailSession", "mail/send.ts", "Một cửa: chọn tài khoản, đếm lượt, nhận biết hạn mức, chuyển mail staging về một địa chỉ")
    Component(providers, "Nhà cung cấp", "mail/smtp.ts, resend.ts, quota.ts", "SMTP qua cloudflare:sockets; phân biệt lỗi hạn mức và lỗi thường")
    Component(templates, "Mẫu mail", "mail/templates.ts, render-*.ts", "Mẫu hệ thống; HTML và Markdown của đợt gửi, lọc an toàn")
  }

  Rel(spa, bills, "Gửi lượt tiếp")
  Rel(spa, announce, "Gửi lượt tiếp")
  Rel(spa, campaigns, "Gửi lượt tiếp")
  Rel(bills, d1, "bill_mails")
  Rel(announce, d1, "notifications.email_status")
  Rel(campaigns, d1, "mail_recipients")
  Rel(bills, session, "send")
  Rel(announce, session, "send")
  Rel(campaigns, session, "send")
  Rel(direct, session, "send")
  Rel(replies, session, "trả lời")
  Rel(session, providers, "")
  Rel(providers, gmail, "SMTP 465")
  Rel(routing, replies, "email()")
```

| Hàng đợi | Lấy hàng | Thử lại | Gặp hạn mức | Ai đẩy lượt |
|---|---|---|---|---|
| `bill_mails` | `UPDATE … RETURNING` | 3 lần, sau 5 phút | giữ mọi hàng đợi 1 giờ | màn hình, cron mỗi phút |
| `notifications.email_status` | theo lượt của người gửi | **không** | dừng, chờ bấm "Gửi tiếp email" | chỉ trình duyệt |
| `mail_recipients` | `UPDATE … RETURNING` | bấm "Gửi lại người lỗi" | tạm dừng đợt, tự gửi tiếp | màn hình, cron mỗi phút |

## Mức 3: Component, đích đến (Plan CL, phương án A)

Mail **hệ thống** (khoản, nhắc nợ, thông báo CLB, thông báo trong app có bản mail) gom về **một** hộp thư đi
`mail_outbox` với **một** bộ gửi. Đợt gửi giữ hàng đợi riêng vì có luật riêng (dừng cả đợt, chia lượt theo hạn mức ngày,
bảng người nhận). Mã đăng nhập và đặt lại mật khẩu vẫn gửi thẳng: chúng phải đi ngay khi người dùng đang chờ, và có hạn
dùng 10 đến 15 phút, thử lại muộn không có ích.

```mermaid
C4Component
  title Worker: mail, đích đến

  Container(spa, "SPA")
  System_Ext(gmail, "Gmail SMTP")
  ContainerDb(d1, "D1")
  ContainerDb(kv, "KV")

  Container_Boundary(w, "Worker") {
    Component(producers, "Nơi tạo mail hệ thống", "events.ts, inbox.ts, bill-mail.ts", "Khoản chờ duyệt, thông báo khoản, nhắc nợ, thông báo CLB, thông báo trong app")
    Component(outbox, "mail_outbox", "domain/outbox.ts", "enqueue(kind, ref, người nhận) trong cùng lô ghi; sendNow qua env.defer; drain cho cron; một cách lấy hàng, thử lại 3 lần, giữ khi chạm hạn mức")
    Component(composers, "Soạn theo loại", "domain/outbox-kinds.ts", "Mỗi loại: đọc bản ghi lúc gửi, quyết bỏ qua (đã trả, đã rời CLB), dựng tiêu đề và nội dung")
    Component(campaigns, "Đợt gửi và Form", "domain/campaigns.ts", "Giữ mail_recipients và luật riêng")
    Component(direct, "Gửi thẳng", "auth, password-reset.ts", "Mã đăng nhập, đặt lại mật khẩu")
    Component(session, "openMailSession", "mail/send.ts", "Một cửa như cũ: tài khoản, lượt, hạn mức, staging")
  }

  Rel(producers, outbox, "enqueue, rồi sendNow")
  Rel(outbox, composers, "soạn từng hàng")
  Rel(outbox, d1, "mail_outbox")
  Rel(outbox, kv, "giữ khi chạm hạn mức")
  Rel(outbox, session, "send")
  Rel(campaigns, session, "send")
  Rel(direct, session, "send")
  Rel(session, gmail, "SMTP 465")
  Rel(spa, outbox, "trạng thái mail của một khoản, một thông báo")
```

### Luật chung của `mail_outbox`

| | |
|---|---|
| Một hàng | một người nhận, một loại (`kind`), một bản ghi liên quan (`ref`: khoản, thông báo). Không trùng hàng cùng người, loại, bản ghi chưa gửi |
| Gửi ngay | thao tác ghi xong thì gửi ở nền (`env.defer`): không chờ cron, không làm chậm hay hỏng thao tác |
| Lấy hàng | một `UPDATE … RETURNING`; hàng giữ quá 3 phút (bị cắt giữa chừng) được lấy lại; không ai nhận hai lần |
| Thử lại | lỗi thường: sau 5 phút, tối đa 3 lần; lần cuối hỏng thì báo trong app cho người liên quan |
| Hạn mức | trả lời hạn mức thì trả hàng về và giữ mọi hàng đợi 1 giờ (KV); mail hệ thống không bị chặn bởi hạn mức ngày, như mail khoản hiện nay |
| Soạn lúc gửi | nội dung dựng lúc gửi từ bản ghi, nên một khoản đã trả trước lượt gửi thì bỏ qua (`skipped`) |
| Hiện trên màn | hộp khoản, Thông báo đã gửi đọc trạng thái từ `mail_outbox` (đã gửi, đang gửi, lỗi kèm lý do, bỏ qua) |

### Thứ tự chuyển sang

1. `BILL_PENDING_APPROVAL` (mail cho người duyệt khoản) dùng `mail_outbox` đầu tiên.
2. `bill_mails` (thông báo khoản, nhắc nợ) chuyển sang; dữ liệu cũ chép sang, rồi bỏ bảng cũ ở một migration sau.
3. Mail của Thông báo CLB chuyển sang: có thêm tự thử lại và không phụ thuộc tab của người gửi.
4. Các loại thông báo còn lại đã chốt (giao việc, việc sắp hạn, việc bị trả lại, thêm vào dự án, vai trò, thanh toán, hoàn tiền).
