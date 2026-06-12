# HBAC Finance Hub

Ứng dụng quản lý tài chính / chia tiền cho câu lạc bộ: tạo bill, chia tiền theo thành viên, sinh mã QR chuyển khoản (VietQR), gửi email thông báo & nhắc nợ, xác nhận thanh toán — toàn bộ dữ liệu lưu trên **Google Sheets**.

> **Live:** https://hbac-finance.vercel.app/

## ✨ Giao diện & tính năng

- **Responsive** cho cả điện thoại & laptop: sidebar trên desktop (từ breakpoint `md`), thanh nav dưới trên mobile.
- **Dark mode** (sáng/tối) đồng nhất toàn app, tự nhớ lựa chọn (`localStorage`), theo `prefers-color-scheme` lần đầu.
- **Branding HBAC**: logo/cover trong `logo/`, bảng màu navy + sky-blue, font Plus Jakarta Sans, tagline *"Data speak, we listen"*.
- **Toast + modal xác nhận** trong app (thay popup `alert`/`confirm` của trình duyệt).
- 5 màn: **Cá nhân** (tra cứu dư nợ + QR), **Thống kê**, **Tạo bill**, **Cài đặt**, **Logs**. Các màn quản trị có cổng mật khẩu (xác thực phía server).

---

## 🏗️ Kiến trúc

```
┌─────────────────────┐      HTTPS (fetch)      ┌──────────────────────┐
│  Frontend (tĩnh)    │ ───────────────────────▶│  Google Apps Script  │
│  index.html         │   POST text/plain       │  Code.gs (doPost)    │
│  Hosting: Vercel    │ ◀───────────────────────│  Web App API         │
└─────────────────────┘        JSON             └──────────┬───────────┘
   hbac-finance.vercel.app                                 │ đọc/ghi
                                                           ▼
                                              ┌──────────────────────┐
                                              │   Google Sheets (DB)  │
                                              │   + MailApp (email)   │
                                              └──────────────────────┘
```

- **Frontend** — một file `index.html` tĩnh, deploy trên **Vercel** (miễn phí, repo private).
- **Backend + Database** — **Google Apps Script** (`Code.gs`) chạy như Web App API, dùng **Google Sheets** làm cơ sở dữ liệu.
- **Email** — gửi qua `MailApp` bằng tài khoản Gmail đã deploy Apps Script (miễn phí, ≤100 email/ngày với Gmail thường, ≤2000 với Google Workspace).
- **Chi phí: 0đ.**

### Tương thích kép
`index.html` tự nhận biết môi trường:
- Khi mở trên **Vercel** → gọi backend qua `fetch(WEB_APP_URL)` với `Content-Type: text/plain` (tránh CORS preflight).
- Khi mở **trực tiếp trong Apps Script** (`doGet`) → tự dùng `google.script.run` gốc.
- Khi `WEB_APP_URL` trống → chạy **Mock API** (dữ liệu giả, để dev/preview).

---

## 📁 Cấu trúc dự án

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

## 🚀 Triển khai từ đầu

### 1. Backend — Google Apps Script

1. Mở dự án Apps Script gắn với Google Sheets của bạn.
2. Dán toàn bộ nội dung `Code.gs` vào, và tạo file HTML tên `index` dán nội dung `index.html` (cho phép chạy trực tiếp trong Sheet — tùy chọn).
3. **Deploy → New deployment → Web app**:
   - **Execute as:** `Me` (để có quyền đọc/ghi Sheet & gửi mail)
   - **Who has access:** `Anyone` (để frontend gọi được API)
4. Cấp quyền khi Google hỏi: **Advanced → Go to … (unsafe) → Allow**.
5. Copy **Web app URL** dạng `https://script.google.com/macros/s/.../exec`.

> ⚠️ Mỗi lần sửa `Code.gs`, phải **Manage Deployments → Edit → Version: New Version** thì thay đổi mới có hiệu lực.

### 2. Frontend — cấu hình URL backend

Trong `index.html` (dòng ~69):
```javascript
const WEB_APP_URL = "https://script.google.com/macros/s/.../exec";
```

### 3. Frontend — deploy lên Vercel

```bash
npm install -g vercel
vercel login                 # chọn "Continue with GitHub"
vercel --prod                # deploy production
```
Lần đầu trả lời các câu hỏi setup (chọn mặc định, framework = **Other**). Vercel cấp domain dạng `hbac-finance.vercel.app`.

**Auto-deploy (khuyên dùng):** Dashboard Vercel → Project → Settings → Git → Connect repo. Sau đó mỗi `git push` Vercel tự build lại.

---

## ⚙️ Cấu hình (sheet `Config`)

Các key đọc từ Sheet config (có default trong `Code.gs → CONFIG.DEFAULT_CONFIG`):

| Key | Mặc định | Ý nghĩa |
|-----|----------|---------|
| `CLUB_NAME` | `HBAC` | Tên CLB hiển thị trong email |
| `ADMIN_EMAIL` | `admin@example.com` | Email nhận báo cáo admin |
| `ADMIN_PASSWORD` | `1234` | **⚠️ Đổi ngay!** Mật khẩu admin |
| `PUBLIC_APP_URL` | `https://hbac-finance.vercel.app/` | **Link đính trong email** gửi thành viên |
| `REMINDER_DAYS_THRESHOLD` | `2` | Số ngày quá hạn mới nhắc nợ |
| `AUTO_REMINDER_TIME` | `9` | Giờ chạy nhắc nợ tự động |
| `ADMIN_REPORT_TIME` | `20` | Giờ gửi báo cáo admin |
| `INCLUDE_PAYER_IN_SPLIT` | `true` | Người trả có bị tính vào phần chia không |

> 🔗 **Link trong email** dùng `PUBLIC_APP_URL` (trỏ về Vercel), **không** dùng link Apps Script. Nếu đổi domain, chỉ cần sửa key này trong Sheet.

---

## 🔄 Quy trình cập nhật về sau

| Sửa gì | Làm gì |
|--------|--------|
| `index.html` (frontend) | `git push` → Vercel auto build (hoặc chạy `vercel --prod`) |
| `Code.gs` (backend) | Dán lại lên Apps Script → **Manage Deployments → Edit → New Version** |

---

## 🔒 Bảo mật

- Repo **private**; `Code.gs` bị `.vercelignore` chặn nên **không** lộ trên CDN Vercel (kiểm chứng: `https://hbac-finance.vercel.app/Code.gs` → 404).
- **Đổi `ADMIN_PASSWORD`** khỏi giá trị mặc định `1234` trong Sheet config.
- Mật khẩu admin được xác thực **phía server** (Apps Script), không bao giờ gửi về trình duyệt.

---

## 🩺 Khắc phục sự cố

| Hiện tượng | Nguyên nhân / cách xử lý |
|-----------|--------------------------|
| App hiện dữ liệu giả | `WEB_APP_URL` còn trống trong `index.html` |
| Gọi API lỗi / CORS | Apps Script chưa deploy với *Who has access: Anyone*, hoặc chưa New Version |
| Sửa `Code.gs` không ăn | Chưa **New Version** khi redeploy |
| Lần đầu gọi API chậm | Cold start của Apps Script — bình thường |
| Email không gửi | Vượt quota ngày, hoặc chưa cấp quyền `MailApp` khi deploy |
| Link trong email sai | Sửa `PUBLIC_APP_URL` trong Sheet config |

---

*Frontend: Vercel · Backend & DB: Google Apps Script + Google Sheets · Chi phí: miễn phí.*
