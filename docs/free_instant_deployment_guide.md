# Hướng dẫn Triển khai Độc lập Miễn phí (Vercel / GitHub Pages + Apps Script API)

Chào bạn! Để đáp ứng yêu cầu **không tốn phí** và **có thể triển khai ngay lập tức**, giải pháp tốt nhất là:
1. **Frontend**: Deploy trang [index.html](file:///C:/Users/ndl/OneDrive/M%C3%A1y%20t%C3%ADnh/split.ver1/index.html) làm một trang web tĩnh lên **Vercel** (hoặc **GitHub Pages**) hoàn toàn miễn phí.
2. **Backend & Database**: Tiếp tục sử dụng **Google Apps Script** ([Code.gs](file:///C:/Users/ndl/OneDrive/M%C3%A1y%20t%C3%ADnh/split.ver1/Code.gs)) và **Google Sheets** của bạn nhưng cấu hình Apps Script như một **Web API Gateway** để xử lý dữ liệu.

Mình đã cập nhật sẵn mã nguồn trong file [Code.gs](file:///C:/Users/ndl/OneDrive/M%C3%A1y%20t%C3%ADnh/split.ver1/Code.gs) và [index.html](file:///C:/Users/ndl/OneDrive/M%C3%A1y%20t%C3%ADnh/split.ver1/index.html) để hỗ trợ sẵn cơ chế này. Dưới đây là các bước triển khai trực tiếp chỉ mất khoảng 5 phút:

---

## 🛠️ Các Bước Thực Hiện Chi Tiết

### Bước 1: Deploy Google Apps Script dưới dạng Web App API
1. Mở dự án Google Apps Script của bạn (gắn với Google Sheets hiện tại).
2. Sao chép và đè toàn bộ nội dung file [Code.gs](file:///C:/Users/ndl/OneDrive/M%C3%A1y%20t%C3%ADnh/split.ver1/Code.gs) (đã có hàm `doPost` vừa thêm) vào trình biên tập của Google Apps Script.
3. Click vào nút **Deploy** (Triển khai) ở góc trên bên phải -> Chọn **New deployment** (Triển khai mới).
4. Chọn loại triển khai là **Web app** (Ứng dụng web).
5. Cấu hình các mục như sau:
   *   **Description**: `HBAC API v1`
   *   **Execute as** (Thực thi dưới dạng): **Me** (Tôi - email của bạn, để code có quyền đọc/ghi Sheet và gửi Mail).
   *   **Who has access** (Ai có quyền truy cập): **Anyone** (Mọi người - bắt buộc để Vercel/trình duyệt có thể gọi API mà không bị chặn).
6. Click **Deploy**. Copy lại đường link **Web app URL** được tạo ra (có dạng `https://script.google.com/macros/s/.../exec`).

> [!IMPORTANT]
> Mỗi lần bạn sửa đổi code trong [Code.gs](file:///C:/Users/ndl/OneDrive/M%C3%A1y%20t%C3%ADnh/split.ver1/Code.gs) trên Apps Script, bạn **phải** chọn **Manage Deployments** -> **Edit** -> Chọn Version là **New Version** thì thay đổi mới có hiệu lực.

---

### Bước 2: Cấu hình URL Web App vào Frontend
1. Mở file [index.html](file:///C:/Users/ndl/OneDrive/M%C3%A1y%20t%C3%ADnh/split.ver1/index.html) tại máy tính của bạn.
2. Tìm đến dòng số **69**:
   ```javascript
   const WEB_APP_URL = ""; 
   ```
3. Dán URL Web App bạn vừa copy ở Bước 1 vào giữa hai dấu nháy kép, ví dụ:
   ```javascript
   const WEB_APP_URL = "https://script.google.com/macros/s/AKfycbz...ваш_id.../exec"; 
   ```
4. Lưu file lại.

---

### Bước 3: Deploy Frontend lên Vercel (Miễn phí 100% - Không cần Code)
Cách nhanh nhất và không cần cài đặt Git:
1. Truy cập trang **[Vercel và đăng nhập/đăng ký tài khoản miễn phí](https://vercel.com/)**.
2. Chuẩn bị thư mục dự án chứa file `index.html` (chính là thư mục hiện tại của bạn).
3. Sử dụng công cụ kéo thả trực tiếp của Vercel:
   *   Vào trang Dashboard của Vercel.
   *   Truy cập đường dẫn kéo thả dự án tĩnh: **[vercel.com/new/clone](https://vercel.com/new/clone)** hoặc kéo thả thư mục dự án của bạn vào phần import của Vercel.
   *   *Mẹo nhanh*: Hoặc bạn có thể cài đặt công cụ Vercel CLI trên máy tính và chạy lệnh `vercel` tại thư mục này để deploy ngay lập tức.
4. Sau khi deploy hoàn tất (chỉ mất khoảng 15 giây), Vercel sẽ cấp cho bạn một tên miền miễn phí dạng `hbac-finance.vercel.app` (bạn cũng có thể trỏ tên miền riêng tùy ý miễn phí).

---

### Bước 4: Kiểm tra hoạt động
*   Truy cập vào tên miền Vercel của bạn.
*   Trang web sẽ tự động gọi API fetch trực tiếp tới Google Apps Script của bạn để lấy dữ liệu danh sách thành viên, dư nợ và hiển thị lên UI.
*   Mọi chức năng: Tạo Bill, Gửi email nhắc nợ, Xác nhận thanh toán... đều chạy bình thường và cập nhật trực tiếp vào Google Sheets gốc.

---

### 📧 Vấn đề Gửi Email được giải quyết như thế nào?

Khi deploy frontend lên **Vercel** nhưng backend vẫn chạy trên **Google Apps Script** dưới dạng Web App API:
*   **Hoạt động tự động**: Mọi hành động gửi email (như gửi email bill mới, gửi nhắc nợ quá hạn tự động, hoặc test email) đều được thực hiện bởi hàm `MailApp.sendEmail` chạy trực tiếp trên máy chủ Google.
*   **Tài khoản gửi**: Email sẽ được gửi đi thông qua **tài khoản Gmail của chính bạn** (tài khoản dùng để deploy Web App API ở Bước 1).
*   **Chi phí**: Hoàn toàn **Miễn phí** (bạn không cần cấu hình các dịch vụ gửi email bên thứ ba như Resend hay SendGrid).
*   **Giới hạn (Quota)**: Google cho phép gửi miễn phí tối đa **100 email/ngày** đối với tài khoản Gmail cá nhân (hoặc **2000 email/ngày** nếu dùng Google Workspace). Dung lượng này cực kỳ thoải mái cho các hoạt động tài chính của một câu lạc bộ thông thường.

> [!WARNING]
> Khi bạn bấm **Deploy** Apps Script ở Bước 1 lần đầu tiên, Google sẽ hiển thị màn hình yêu cầu cấp quyền (**Authorization Required**). Bạn hãy bấm vào **Advanced** (Nâng cao) -> **Go to HBAC Finance (unsafe)** -> Bấm **Allow** (Cho phép) để cấp quyền cho phép script đọc/ghi Sheets và đại diện tài khoản của bạn để gửi email.

---

## 🏆 Tại sao giải pháp này tối ưu?
*   **0 đồng**: Vercel miễn phí hoàn toàn cho các dự án cá nhân/phi lợi nhuận. Google Apps Script cũng miễn phí.
*   **An toàn CORS**: Mã nguồn của mình đã cấu hình `Content-Type: text/plain` trên frontend giúp tránh lỗi CORS preflight của trình duyệt một cách triệt để.
*   **Tương thích kép**: Nếu sau này bạn vẫn chạy trang này trực tiếp bên trong Google Sheets bằng menu phụ (Extensions -> Apps Script -> Web App), code vẫn tự nhận biết và chạy qua cơ chế `google.script.run` gốc mà không bị lỗi.
