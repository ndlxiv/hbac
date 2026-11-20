# Wording

The words the app uses on screens, in mail and in notifications. Plan BE extends this table
(status labels, money and dates); Plan BS started it (27/10/2026). A test holds the retired words
(`frontend/src/wording.test.ts`) and one holds how a toast reads (`frontend/src/toast-copy.test.ts`).

## Terms

| Meaning | Use | Not |
|---|---|---|
| What a member must pay | khoản cần thanh toán | khoản nợ, nợ |
| What others have not yet paid | khoản chưa thanh toán | người nợ, còn nợ |
| Reminding to pay | nhắc thanh toán | nhắc nợ |
| A shared payment or a club reimbursement (what the code calls a bill) | khoản (alone: "khoản thanh toán") | bill |
| The button and menu that make one | Thu/Chi (with "+" where it is a button); submit button "Tạo khoản" | Tạo bill |
| A share of one khoản (a person's part) | phần; in counts "N khoản" | |
| Work on the Công việc board (Plan BE) | việc, công việc ("Tạo việc", "Xoá việc", "Việc của tôi") | task |
| Taking attendance at an event | điểm danh ("Điểm danh hộ", "Quét mã để điểm danh") | check-in |
| An address to open | liên kết ("Thêm liên kết", "Sao chép liên kết") | link |
| An address to write to | email ("Email", "Chưa có email") | |
| What the system sends | mail ("Gửi mail", "mẫu mail") | |
| The built-in role | quản trị viên | admin |
| Money | "100.000 đ": dots between thousands, a space that never breaks, then đ (`formatMoney` in the contract) | 100.000đ, 100,000 |

Kept as people say them: form, file, CSV, QR, HTML.

## Status words

One source, `shared/contract/src/labels.ts`; screens colour them, never rename them.

| | Words |
|---|---|
| A shared khoản | Chờ duyệt, Đang thu, Đã thu đủ, Bị từ chối, Đã huỷ |
| A reimbursement | Chờ duyệt, Chờ hoàn ứng, Đã hoàn ứng, Bị từ chối, Đã huỷ |
| A share | Chưa thanh toán, Chờ xác nhận, Đã thanh toán |
| A member | Đang hoạt động, Cựu thành viên, Bị khoá |
| Attendance | Có mặt, Muộn, Vắng |
| A campaign | Nháp, Đang gửi, Tạm dừng, Đã gửi xong |
| A recipient | Chưa gửi, Chờ gửi, Đã gửi, Lỗi |

Tests hold it: `frontend/src/wording.test.ts` and `api/test/wording.test.ts` refuse the words in the "Not" column in
any Vietnamese string, money written without the space, and a number formatted with the browser's own locale.

"Khoản #12" names one. In the code and the address it is still `bill`: `/create-bill`,
`bills`, `?bill=12`, and every identifier stay.

## Toast

- One short line saying what happened. Success starts with "Đã" and a verb.
- No "Lỗi:" in front (an error toast is red already), no "!", no "Vui lòng".
- An error that needs a fix goes in the form, not in a toast.

## Screen subtitle

One line, about 60 characters, only when the title is not clear enough. No second sentence.
