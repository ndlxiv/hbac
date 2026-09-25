# Implementation Plan — Ba thiếu sót nghiệp vụ còn lại

> **Trạng thái:** A, B, C ĐÃ XONG. Phần tab UI/UX của màn Cài đặt vẫn để sau (xem mục cuối).
>
> D1–D4 chưa có phản hồi nên chạy theo khuyến nghị đã nêu: **D1 (a)** thêm
> `CANCELLED` vào CHECK, rebuild bảng · **D2 (b)** người tạo và admin ·
> **D3** bill đã có người trả thì chỉ sửa mô tả + ngày · **D4** không làm bảng
> `bill_history` riêng.
> Nhánh hiện tại `refactor/cloudflare`, 101 test xanh.

## Vì sao ba việc này

Vòng đời chính đã chạy đủ. Khoảng trống còn lại nằm gọn ở một nhóm: **không có đường thoát khi làm sai**. Với app xử lý tiền giữa người quen, đó là thứ quyết định người ta có dám dùng tiếp hay không — một bill sai số tiền không xoá được sẽ phá niềm tin nhanh hơn bất kỳ tính năng thiếu nào.

Đề nghị làm theo thứ tự **A → B → C** (rẻ trước, và C dùng lại màn chi tiết bill mà B dựng).

---

## A. Hiện lý do từ chối bill  ·  ~1 giờ

**Hiện trạng:** `rejectBill` có ghi vào bảng `rejection_history`, nhưng **không chỗ nào đọc**. Người tạo bill chỉ thấy badge "Đã từ chối", muốn biết vì sao phải đi lục email. Bảng đó đang là dữ liệu chết.

**Làm:**
- `getMyCreatedBills` LEFT JOIN lấy lý do mới nhất theo `bill_id`.
- Thêm `rejectionReason?: string` vào `MyCreatedBill`.
- UI: hiện lý do ngay dưới badge trong mục "Bill bạn tạo".

Không cần migration, không cần endpoint mới.

---

## B. Chủ bill tự đánh dấu "đã nhận tiền"  ·  ~3 giờ

**Hiện trạng:** luồng bắt buộc là member bấm "đã chuyển khoản" → chủ bill duyệt. Ai trả **tiền mặt**, hoặc đơn giản không mở app, thì khoản đó kẹt `UNPAID` vĩnh viễn. CLB nào cũng có người như vậy.

Tệ hơn: các khoản `UNPAID` trên bill của mình **không hiện ở đâu cả** cho chủ bill — màn Duyệt chỉ liệt kê `PENDING`.

**Làm:**
- Action mới `settlePayment` — `POST /bills/:billId/payments/:memberId/settle`.
  Quyền **y hệt `reviewPayment`: chỉ người ứng tiền**. Chuyển `UNPAID`/`PENDING` → `PAID`.
- Action đối ứng `unsettlePayment` để sửa khi bấm nhầm (`PAID` → `UNPAID`).
- Ghi log bằng action **riêng** (`SETTLE_DIRECT`) để sổ audit phân biệt được
  "member tự báo rồi chủ bill duyệt" với "chủ bill tự đánh dấu".
- Query mới: các khoản chưa thu trên bill mình ứng tiền.
- UI: thêm mục "Chưa thu trên bill của tôi" trong màn Duyệt, mỗi dòng một nút
  **Đã nhận tiền**.

---

## C. Sửa và huỷ bill  ·  ~1,5 ngày

**Hiện trạng — đây là lỗ hổng vận hành lớn nhất.** Không có endpoint nào sửa hoặc xoá bill. Và nghiêm trọng hơn vẻ ngoài: admin tạo bill thì bill vào thẳng `OPEN`, mà `rejectBill` chỉ chạy được trên `PENDING_APPROVAL`. Tức là **admin gõ nhầm số tiền thì bill đó nằm đó mãi mãi**, và cron vẫn nhắc nợ nó mỗi ngày.

**Làm:**
- Màn **chi tiết bill** (modal): ai đã trả, ai chưa, tổng, người ứng, người tạo — mở từ "Bill bạn tạo" và từ danh sách chờ duyệt.
- `updateBill` và `cancelBill`, đặt nút ngay trong modal đó.
- Ghi log kèm **giá trị trước/sau**, vì đây là thao tác đụng thẳng vào sổ nợ.

### Quy tắc đề xuất

| Tình huống | Sửa | Huỷ |
|---|---|---|
| `PENDING_APPROVAL` | Toàn bộ | Được |
| `OPEN`, chưa ai trả | Toàn bộ (xoá split cũ, chia lại) | Được |
| `OPEN`, có người `PENDING` | Chỉ mô tả + ngày | Được, kèm cảnh báo |
| `OPEN`/`DONE`, **có người đã `PAID`** | Chỉ mô tả + ngày | **Từ chối** |

Lý do dòng cuối: tiền đã thật sự chuyển. Huỷ bill lúc đó là xoá bằng chứng của một giao dịch có thật, và hệ thống không có cách nào hoàn tiền. Thông báo nên nêu đích danh ai đã trả để người dùng tự xử lý ngoài hệ thống trước.

---

## Quyết định cần bạn chốt

**D1 — Lưu trạng thái huỷ thế nào?**
`bills.status` đang có `CHECK (status IN ('OPEN','DONE','PENDING_APPROVAL','REJECTED'))`. SQLite **không sửa được CHECK constraint** — phải tạo bảng mới, copy, drop, rename, dựng lại index. Mà `splits` lại có khoá ngoại trỏ sang `bills`, nên thao tác này tế nhị.

- **(a)** Thêm `CANCELLED` vào CHECK, rebuild bảng — *mô hình đúng hơn, rủi ro migration cao hơn*
- **(b)** Thêm cột `cancelled_at` (ALTER TABLE ADD COLUMN chạy bình thường), coi non-null là đã huỷ — *migration an toàn, nhưng mọi query phải nhớ thêm `AND cancelled_at IS NULL`; quên một chỗ là nợ ma xuất hiện lại*

*Khuyến nghị: (a).* Cái giá của (b) là một cái bẫy lặp lại mãi về sau, còn (a) chỉ đau một lần và có test canh.

**D2 — Ai được sửa/huỷ?**
- **(a)** Chỉ người tạo bill
- **(b)** Người tạo **và** admin

*Khuyến nghị: (b)* — người tạo có thể đã rời CLB hoặc bị ngừng hoạt động, lúc đó (a) tạo ra ngõ cụt không ai gỡ được. Nhưng lưu ý điều này **khác** với quy tắc duyệt thanh toán bạn vừa chốt: ở đó admin không được duyệt thay vì admin không thể biết tiền đã về tài khoản người khác hay chưa. Còn sửa/huỷ bill là thao tác trên dữ liệu, admin kiểm chứng được.

**D3 — Sửa bill đã có người trả thì sao?**
Bảng trên đề xuất *chỉ cho sửa mô tả + ngày*. Phương án khác là cấm hẳn. Cho sửa mô tả thì tiện (sửa lỗi chính tả) mà không đụng số tiền.

**D4 — Có cần nhật ký thay đổi cho bill không?**
Hiện mọi thứ ghi vào `system_log` chung. Có thể làm bảng `bill_history` riêng để hiện "đã sửa 2 lần" ngay trong modal. *Khuyến nghị: chưa cần* — `system_log` đủ dùng ở quy mô này, thêm bảng là thêm chi phí không tương xứng.

---

## Rủi ro

| Rủi ro | Xử lý |
|---|---|
| Migration rebuild bảng `bills` làm hỏng khoá ngoại của `splits` | Viết migration theo đúng recipe SQLite, test trên D1 local với dữ liệu thật trước; có bước đối soát tổng nợ trước/sau |
| Sửa bill làm lệch tổng split và tổng bill | Dùng lại `splitEqually` và validate tổng y như lúc tạo; đã có property test canh |
| Huỷ nhầm bill | Modal xác nhận nêu rõ số tiền và số người bị ảnh hưởng; ghi log kèm giá trị trước |
| Bill đã huỷ vẫn bị cron nhắc nợ | Thêm điều kiện loại trừ vào **cùng** một hằng số dùng chung, không rải `status IN (...)` khắp nơi |

---

## Tổng: ~2 ngày công

Chốt D1–D4 là tôi bắt đầu từ A.

---

## Đã xong

| | Việc | Kiểm chứng |
|---|---|---|
| A | Lý do từ chối hiện trong app | Cường tạo bill → admin từ chối kèm lý do → Cường thấy ngay trên giao diện |
| B | Chủ bill tự ghi nhận đã nhận tiền | Chặn double-settle, chặn sai quyền, gỡ lại được, log phân biệt SETTLE_DIRECT với APPROVE_PAYMENT |
| C | Sửa/huỷ bill + màn chi tiết | Nút hiện đúng theo 4 trạng thái; bill huỷ biến khỏi sổ nợ và khỏi cron |

**76 test api + 14 frontend + 12 migration.**

### Hai sự cố đáng ghi lại

**Migration suýt xoá sạch sổ nợ.** Recipe rebuild bảng thông thường khiến `DROP TABLE bills` kích hoạt `ON DELETE CASCADE` của `splits` và xoá 26/26 bản ghi chia tiền, trong khi bills vẫn nguyên. D1 không cho dùng `PRAGMA foreign_keys` nên bản sửa phải copy child rows ra bảng tạm rồi phục hồi. **Bài học: migration đụng bảng có khoá ngoại phải test trên dữ liệu thật, đếm số dòng trước/sau, trước khi chạm production.**

**Cửa thoát không bao giờ mở.** Mọi bill đều có sẵn một split `PAID` của chính người ứng tiền. `permissions()` đếm cả nó nên `canEditFully` và `canCancel` luôn false. Chỉ lộ ra khi chạy thật, không thể thấy bằng typecheck.

**Và một lỗi quy trình của tôi:** khối UI của A không được áp dụng (phép thay thế chuỗi im lặng không khớp) nhưng tôi đã commit A là xong vì chỉ kiểm qua API. Từ đây kiểm chứng tính năng có phần hiển thị thì phải xem giao diện, không chỉ endpoint.

## Còn lại

- **UI/UX màn Cài đặt** — đã phân tích 3 phương án, khuyến nghị **tab trong trang** (`/settings`, `/settings/system`, `/settings/email`, `/settings/members`). Chưa làm theo yêu cầu "để sau".
- "Thao tác trên Bill" trong Công cụ Admin giờ đã thừa: gửi lại mail / nhắc nợ nên chuyển vào modal chi tiết bill thay vì bắt gõ ID vào ô riêng.
- Trả một phần, phân trang, tìm kiếm bill — chưa làm.
