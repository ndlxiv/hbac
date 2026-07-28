# HBAC Finance Hub

Ứng dụng quản lý tài chính / chia tiền cho câu lạc bộ: tạo bill, chia tiền theo thành viên, sinh mã QR chuyển khoản (VietQR), gửi email thông báo & nhắc nợ, xác nhận thanh toán.

> **Live:** https://hbac-finance.vercel.app/

## Kiến trúc

- **Frontend** — một file `index.html` tĩnh, deploy trên **Vercel**.
- **Backend + Database** — **Google Apps Script** (`Code.gs`) chạy như Web App API, dùng **Google Sheets** làm cơ sở dữ liệu.
- **Email** — gửi qua `MailApp` bằng tài khoản Gmail đã deploy Apps Script (miễn phí, ≤100 email/ngày với Gmail thường, ≤2000 với Google Workspace).

## Cấu trúc dự án

| File | Vai trò | Có deploy lên Vercel? |
|------|---------|:---:|
| `index.html` | Toàn bộ frontend (React qua CDN + Babel chạy thẳng trong trình duyệt, Tailwind, lucide) | ✅ |
| `logo/` | Asset thương hiệu (`ava.png`, `ava-white.png`, `cover.png`, `logo-text.png`) | ✅ |
| `Code.gs` | Backend Apps Script (API, email, Sheets) | ❌ (bị `.vercelignore` chặn) |
| `.vercelignore` | Giữ backend & docs khỏi CDN public | — |
| `CLAUDE.md` | Hướng dẫn cho Claude Code | ❌ |
| `free_instant_deployment_guide.md` | Hướng dẫn deploy gốc (tiếng Việt) | ❌ |
| `README.md` | File này | ❌ |

> Không có bước build / `package.json`. `index.html` là một file tự chứa — JSX được Babel biên dịch ngay trong trình duyệt. Để chạy thử cục bộ: `python -m http.server 8000` rồi mở `index.html`. Vì JSX biên dịch lúc chạy, **lỗi cú pháp làm trang trắng** (chỉ thấy trong console) — kiểm tra kỹ trước khi deploy.

---

