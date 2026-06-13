# Hướng dẫn deploy — Phân quyền, đăng nhập email & Tài khoản cá nhân

Tài liệu này tóm tắt những việc **người triển khai** cần làm để đưa tính năng mới lên production. Có 2 phần: **Backend (Google Apps Script + Sheet)** và **Frontend (Vercel)**.

> Tóm tắt thay đổi: thành viên giờ **đăng nhập bằng email + mật khẩu** (lần đầu/quên mật khẩu dùng **mã OTP gửi qua email**), có **phân quyền Admin/Thành viên**, và mỗi người có **trang Tài khoản cá nhân** chỉ xem/xác nhận khoản nợ của chính mình. Trang tra cứu công khai cũ đã bị bỏ.

---

## 1. Google Sheet — chạy migration (BẮT BUỘC, làm trước)

Mở Google Sheet → menu **HBAC Finance → Migrate: thêm cột Role/Password**.
- Sheet `Data`: thêm **`Role`** (cột 7) và **`PasswordHash`** (cột 8). Mặc định mọi thành viên = `member`. (`PasswordHash` trống = "chưa đặt mật khẩu" → đặt qua luồng "Quên mật khẩu").
- Sheet `Bill`: thêm **`CreatedBy`** (cột 9) — lưu người tạo bill (phục vụ duyệt bill).
- An toàn để chạy lại nhiều lần (idempotent).

Sau đó **gán quyền admin**: gõ `admin` vào cột `Role` cho (các) quản trị viên — hoặc làm sau trong app ở tab **Cài đặt → Thành viên & phân quyền**.

### Trạng thái mới cần biết
- **SPLIT.Status**: `UNPAID` → (thành viên bấm "đã chuyển") `PENDING` → (chủ bill/admin duyệt) `PAID`; từ chối → `UNPAID`.
- **BILL.Status**: thành viên tạo → `PENDING_APPROVAL` → (admin duyệt) `OPEN`; admin từ chối → `REJECTED`. Admin tạo bill → `OPEN` ngay. Bill `PENDING_APPROVAL`/`REJECTED` **không** tính vào công nợ/thống kê.

## 2. Apps Script — dán code & cấp quyền & deploy

1. Mở **Apps Script editor**, dán toàn bộ `Code.gs` mới.
2. **Cấp quyền scope mới**: chạy thử 1 hàm bất kỳ (vd `initSystemSheets`) một lần để Google xin cấp quyền **MailApp / PropertiesService / CacheService / LockService**. Bấm Authorize.
   - Lần đầu chạy auth sẽ tự sinh khóa bí mật `AUTH_SECRET` trong Script Properties (dùng để ký token phiên). Không cần tạo tay.
3. **Deploy → Manage deployments → Edit (✏️) → Version: New version → Deploy**.
   - URL `…/exec` **giữ nguyên** → **không cần** sửa `WEB_APP_URL` trong `index.html`.
   - Cài đặt web app vẫn là: Execute as **Me**, Who has access **Anyone**.

> ⚠️ Sửa `Code.gs` không có tác dụng cho tới khi deploy **New version**.

## 3. Tài khoản admin (bootstrap)

- **Bắt buộc đăng nhập bằng email + mật khẩu** — không còn màn "đăng nhập nhanh" bằng mật khẩu chung.
- Bootstrap admin đầu tiên: trong sheet `Data`, gõ `admin` vào cột `Role` cho người phụ trách (email của họ phải có trong cột EMAIL) → người đó vào màn đăng nhập bấm **Quên mật khẩu** → nhận mã qua email → đặt mật khẩu → đăng nhập với quyền admin. Sau đó có thể gán role cho người khác trong **Cài đặt → Thành viên & phân quyền**.
- (Mật khẩu chung `ADMIN_PASSWORD` trong `SystemConfig` vẫn được chấp nhận ở tầng backend như credential dự phòng cho script, nhưng **không còn lối đăng nhập trên giao diện**.)

## 4. Frontend (Vercel)

- Sau khi PR được merge vào `main`: deploy như cũ — `vercel --prod` (hoặc auto-deploy từ Git).
- **Không** thêm biến môi trường, **không** đổi `WEB_APP_URL`.

---

## 5. Smoke test sau deploy

1. **Quên mật khẩu / lần đầu**: màn đăng nhập bấm *Quên mật khẩu* → nhập email (khớp cột EMAIL trong `Data`) → nhận **mã 6 số qua email** → đặt mật khẩu → vào trang Tài khoản, chỉ thấy **nợ của chính mình**.
2. **Đăng nhập thường**: email + mật khẩu → vào được.
3. **Admin**: tài khoản `Role=admin` → thấy đủ tab gồm **Tạo bill / Duyệt / Cài đặt / Logs** + panel **Thành viên & phân quyền**. Thành viên thường chỉ thấy **Cá nhân + Tạo bill**.
4. **Thành viên tạo bill → admin duyệt**: thành viên vào **Tạo bill** → tạo (báo "chờ admin duyệt") → admin vào tab **Duyệt** → **Duyệt** → bill kích hoạt, **email được gửi**, các thành viên thấy khoản nợ. Admin **Từ chối** → người tạo thấy "Đã từ chối", không ai bị tính nợ.
5. **Duyệt thanh toán theo chủ bill**: thành viên A nợ bill của B → A bấm "Xác nhận đã chuyển khoản" → khoản chuyển **"Đang chờ chủ bill duyệt"**. B (chủ bill) vào Tài khoản thấy **"Khoản chờ bạn duyệt"** → **Duyệt** → khoản thành "đã trả". Admin có thể duyệt thay ở tab **Duyệt**.
6. **Bảo mật**: DevTools → Network, response `getData`/`getMyProfile` **không** chứa `PasswordHash`; xác nhận/duyệt lấy danh tính từ phiên (không tin client).

## Ghi chú kỹ thuật / giới hạn

- Mật khẩu được băm bằng **SHA-256 + salt, lặp nhiều vòng** (Apps Script không có bcrypt). Hash **không bao giờ** gửi về client. Đủ an toàn ở quy mô CLB; không phải chuẩn ngân hàng.
- Token phiên là chuỗi **HMAC ký bằng `AUTH_SECRET`**, hết hạn sau 12 giờ, lưu ở `localStorage('hbac-auth')`. Hết hạn → tự đăng xuất.
- Mã OTP lưu tạm trong **CacheService** (10 phút, có cooldown 60s & giới hạn số lần nhập sai). Không ghi mã ra log.
- `doPost` và object `api` trong `index.html` phải đồng bộ — đã cập nhật cùng nhau trong PR này.
