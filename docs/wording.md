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

"Khoản #12" names one. In the code and the address it is still `bill`: `/create-bill`,
`bills`, `?bill=12`, and every identifier stay.

## Toast

- One short line saying what happened. Success starts with "Đã" and a verb.
- No "Lỗi:" in front (an error toast is red already), no "!", no "Vui lòng".
- An error that needs a fix goes in the form, not in a toast.

## Screen subtitle

One line, about 60 characters, only when the title is not clear enough. No second sentence.
