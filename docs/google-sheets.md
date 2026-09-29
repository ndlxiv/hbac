# Kết nối Google Sheets (Plan AB, Plan AF)

Trang **Gửi mail** đọc Google Sheet để lấy danh sách người nhận và để gửi mail tự động khi
có người điền Google Form. Hệ thống đọc Sheet bằng một **service account**: một tài khoản
Google dành cho máy, chỉ đọc được những Sheet được chia sẻ cho nó.

Cài **một lần** (quản trị viên, khoảng 20 phút), cho prod và staging. Sau đó mỗi form mới
chỉ cần chia sẻ Sheet cho email của service account.

## 1. Tạo service account

1. Vào <https://console.cloud.google.com>, đăng nhập bằng tài khoản Google của CLB.
2. Chọn dự án ở thanh trên cùng → **Dự án mới**, đặt tên `hbac-mail` → Tạo.
3. **APIs & Services → Library**, tìm **Google Sheets API** → **Enable**. Đừng bỏ bước này,
   kể cả khi dùng một dự án có sẵn: dự án do Google AI Studio tự tạo (tên `gen-lang-client-…`)
   **không bật** Sheets API. Khi API tắt, hệ thống từ chối lưu khoá và đưa link để bật
   (trước 29/09/2026 lỗi này bị báo nhầm thành "Sheet chưa được chia sẻ").
4. **IAM & Admin → Service Accounts → Create service account**:
   - Tên: `hbac-sheets`. Bỏ qua bước cấp vai trò (không cần vai trò nào) → **Done**.
5. Bấm vào service account vừa tạo → tab **Keys → Add key → Create new key → JSON**.
   Trình duyệt tải về một file `.json`: đó là khoá, **giữ kín**.

## 2. Đưa khoá vào hệ thống (trên web)

**Cài đặt → Google** (người có quyền Cài đặt), trên từng bản (prod và staging là hai hệ thống riêng):

1. Kéo thả file `.json` vào ô tải lên. Hệ thống kiểm tra với Google, rồi mới lưu (mã hoá như mật
   khẩu email); khoá riêng không hiện lại ở đâu, kể cả với người vừa tải lên.
2. Chép email của tài khoản hiện ra để chia sẻ Sheet (bước 3).
3. Dán một link Sheet đã chia sẻ vào **Đọc thử** để chắc là đọc được.

Xong thì **xoá file khoá** khỏi máy. **Thay khoá** khi tạo khoá mới; **Gỡ kết nối** xoá khoá trên web.

Đường dự phòng, không cần đăng nhập web: `node tools/google-key.mjs <file.json> [staging]` nạp khoá
vào secret của Worker. Khoá cài trên web luôn được ưu tiên; gỡ khoá trên web thì secret được dùng lại.

## 3. Mỗi form mới

1. Trong Google Form → **Câu trả lời → Liên kết với Trang tính** để câu trả lời chảy vào một Sheet.
2. Mở Sheet đó → **Chia sẻ** → thêm email của service account (hiện ở trang Gửi mail → Form tự
   động), quyền **Người xem**, bỏ tick "Thông báo".
3. Trang Gửi mail → Form tự động → **Thêm form** → dán link Sheet → **Kiểm tra** → chọn cột email,
   soạn mail xác nhận và/hoặc điền email ban tổ chức → **Thêm form**.

Các câu trả lời có sẵn lúc thêm form không được gửi mail; chỉ lượt điền mới. Hệ thống kiểm tra
mỗi 5 phút ("Kiểm tra ngay" để không phải chờ).

## Khi có lỗi

| Thẻ form báo | Cách sửa |
|---|---|
| Sheet chưa được chia sẻ cho … | Chia sẻ lại Sheet cho email đó (quyền Xem) |
| Không tìm thấy Sheet | Link sai hoặc Sheet đã bị xoá |
| Google từ chối đăng nhập | Khoá bị xoá hoặc hết hiệu lực: tạo khoá mới (bước 1.5), rồi Cài đặt → Google → Thay khoá |
| Không giải mã được khoá Google | Khoá mã hoá của hệ thống (`CONFIG_ENCRYPTION_KEY`) đã đổi: tải khoá lên lại |

## Chạy trên máy

`api/.dev.vars` có thể trỏ `GOOGLE_API_BASE` tới một máy giả lập Google để thử không cần
Google thật; địa chỉ này chỉ có tác dụng khi `ENVIRONMENT=development`.
