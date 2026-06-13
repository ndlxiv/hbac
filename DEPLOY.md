# Hướng dẫn deploy — Phân quyền, đăng nhập email & Tài khoản cá nhân

Tài liệu này tóm tắt những việc **người triển khai** cần làm để đưa tính năng mới lên production. Có 2 phần: **Backend (Google Apps Script + Sheet)** và **Frontend (Vercel)**.

> Tóm tắt thay đổi: thành viên giờ **đăng nhập bằng email + mật khẩu** (lần đầu/quên mật khẩu dùng **mã OTP gửi qua email**), có **phân quyền Admin/Thành viên**, và mỗi người có **trang Tài khoản cá nhân** chỉ xem/xác nhận khoản nợ của chính mình. Trang tra cứu công khai cũ đã bị bỏ.

---

## 1. Google Sheet — khởi tạo bằng 1 nút (BẮT BUỘC, làm trước)

Mở Google Sheet → menu **HBAC Finance → 🔧 Khởi tạo / Kiểm tra hệ thống**. Một nút duy nhất, **idempotent** (kiểm tra-trước-khi-tạo, không ghi đè dữ liệu sẵn có):
- Tạo mọi sheet còn thiếu với header đúng: `Bill`, `SplitDetail`, `Data`, `Bank`, `SystemConfig`, `SystemLog`.
- Thêm cột migration: `Role` + `PasswordHash` (sheet `Data`), `CreatedBy` (sheet `Bill`); mặc định thành viên = `member`.
- Seed các khóa cấu hình mặc định + sheet log.
- **Nạp danh sách ngân hàng**: nếu sheet `Bank` trống, tự lấy **toàn bộ ngân hàng hỗ trợ VietQR** từ `api.vietqr.io` (mỗi dòng: `BankCode`=BIN, `BankName`, `VietQRID`=BIN). Nếu không gọi được mạng → dùng danh sách dự phòng (~32 ngân hàng lớn). Đã có dữ liệu thì giữ nguyên.
- Báo cáo tóm tắt (đã tạo / đã có / số ngân hàng đã nạp) kèm **cảnh báo**: chưa có ai `Role=admin`, `Data` chưa có thành viên.

Sau đó nhập dữ liệu thành viên vào `Data`, rồi **gán quyền admin**: gõ `admin` vào cột `Role` cho (các) quản trị viên — hoặc làm sau ở tab **Cài đặt → Thành viên & phân quyền**. (Thành viên tự chọn ngân hàng của mình trong tab **Cài đặt** từ danh sách đã nạp.)

### Trạng thái mới cần biết
- **SPLIT.Status**: `UNPAID` → (thành viên bấm "đã chuyển") `PENDING` → (chủ bill/admin duyệt) `PAID`; từ chối → `UNPAID`.
- **BILL.Status**: thành viên tạo → `PENDING_APPROVAL` → (admin duyệt) `OPEN`; admin từ chối → `REJECTED`. Admin tạo bill → `OPEN` ngay. Bill `PENDING_APPROVAL`/`REJECTED` **không** tính vào công nợ/thống kê.

## 2. Apps Script — dán code & cấp quyền & deploy

1. Mở **Apps Script editor**, dán toàn bộ `Code.gs` mới.
2. **Cấp quyền scope mới**: chạy menu **🔧 Khởi tạo / Kiểm tra hệ thống** một lần để Google xin cấp quyền **MailApp / PropertiesService / CacheService / LockService / UrlFetch / Drive+Spreadsheets** (UrlFetch để lấy danh sách ngân hàng VietQR; Drive/Spreadsheets để xuất "Báo cáo nợ" ra Google Sheet công khai). Bấm Authorize. (Lần đầu admin bấm "Tạo Google Sheet" cũng có thể được hỏi cấp quyền Drive.)
   - Lần đầu chạy auth sẽ tự sinh khóa bí mật `AUTH_SECRET` trong Script Properties (dùng để ký token phiên). Không cần tạo tay.
3. **Deploy → Manage deployments → Edit (✏️) → Version: New version → Deploy**.
   - URL `…/exec` **giữ nguyên** → **không cần** sửa `WEB_APP_URL` trong `index.html`.
   - Cài đặt web app vẫn là: Execute as **Me**, Who has access **Anyone**.

> ⚠️ Sửa `Code.gs` không có tác dụng cho tới khi deploy **New version**.

## 3. Tài khoản admin (bootstrap)

- **Bắt buộc đăng nhập bằng email + mật khẩu**; quyền admin **chỉ** đến từ `Role=admin`. Lối "mật khẩu admin chung" đã bị **gỡ bỏ hoàn toàn** (cả UI lẫn backend).
- Bootstrap admin đầu tiên: trong sheet `Data`, gõ `admin` vào cột `Role` cho người phụ trách (email phải có trong cột EMAIL) → người đó vào màn đăng nhập bấm **Quên mật khẩu** → nhận mã qua email → đặt mật khẩu → đăng nhập với quyền admin. Sau đó gán role cho người khác trong **Cài đặt → Thành viên & phân quyền**.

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

- Mật khẩu được băm bằng **SHA-256 + salt, lặp 1.000 vòng** (Apps Script không có bcrypt; số vòng nhúng trong hash `salt:iters:hash`). Hash **không bao giờ** gửi về client. Đủ an toàn ở quy mô CLB; không phải chuẩn ngân hàng.
- **Lưu ý nâng cấp**: bản trước băm 50.000 vòng làm **đăng nhập rất chậm** (hàng chục giây) → đã hạ còn 1.000 vòng (đăng nhập ~dưới 1s). Ai đã đặt mật khẩu ở bản cũ sẽ được **tự động điều hướng sang "Quên mật khẩu"** để đặt lại 1 lần (mã qua email) — đăng nhập sau đó sẽ nhanh.
- Token phiên là chuỗi **HMAC ký bằng `AUTH_SECRET`**, hết hạn sau 12 giờ, lưu ở `localStorage('hbac-auth')`. Hết hạn → tự đăng xuất.
- Mã OTP lưu tạm trong **CacheService** (10 phút, có cooldown 60s & giới hạn số lần nhập sai). Không ghi mã ra log.
- `doPost` và object `api` trong `index.html` phải đồng bộ — đã cập nhật cùng nhau trong PR này.
