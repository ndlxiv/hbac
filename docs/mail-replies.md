# Nhận phản hồi đợt gửi trên web (Plan CG 7)

Người nhận một đợt gửi bấm Trả lời thì thư về địa chỉ của CLB (ví dụ `phanhoi@hbac.io.vn`). Cloudflare Email Routing chuyển thư đó vào Worker, hệ thống xếp nó vào đúng đợt gửi và người nhận, ban tổ chức đọc và trả lời ở **Gửi mail → Phản hồi**. Bản gốc vẫn được chuyển tiếp về một hộp Gmail nếu có khai.

Chưa bật thì không có gì thay đổi: mail đi như cũ, tab Phản hồi không hiện.

## Bật một lần (production)

1. Cloudflare dashboard → tên miền `hbac.io.vn` → **Email** → **Email Routing** → **Get started / Enable**. Cloudflare tự thêm bản ghi MX và SPF cho tên miền (hôm 26/11/2026 tên miền chưa có MX nào, nên không đụng mail đang dùng).
2. **Settings** → bật **Subaddressing** (cho phép địa chỉ dạng `phanhoi+...@hbac.io.vn` về cùng một quy tắc).
3. **Destination addresses** → thêm hộp Gmail muốn nhận bản sao (ví dụ Gmail của CLB) → mở mail xác minh Cloudflare gửi tới và bấm xác minh.
4. **Routing rules** → **Create address**: địa chỉ `phanhoi@hbac.io.vn`, hành động **Send to a Worker**, Worker `hbac`.
5. Trong web: **Cài đặt → Email → Tài khoản chính**: điền **Nhận phản hồi trên web** = `phanhoi@hbac.io.vn`, **Chuyển tiếp bản gốc tới** = địa chỉ đã xác minh ở bước 3, bấm Lưu.

Từ lúc lưu, mỗi mail của đợt gửi mang `Reply-To: phanhoi+<mã>@hbac.io.vn`. Đợt nào tự đặt "Trả lời tới" riêng thì giữ địa chỉ đó và không về web.

## Staging

Làm như trên với địa chỉ khác, ví dụ `phanhoi-staging@hbac.io.vn` gửi tới Worker `hbac-staging`, rồi điền địa chỉ đó trong Cài đặt → Email của staging. Mail đi từ staging vẫn bị đổi hướng về `MAIL_REDIRECT_TO`, nên muốn thử thì trả lời từ chính hộp thư đó.

## An toàn

- Chỉ thư gửi tới địa chỉ có mã do hệ thống ký (HMAC theo `AUTH_SECRET`) mới được lưu; còn lại chỉ chuyển tiếp.
- Thư mà SPF không đạt và DKIM cũng không đạt bị bỏ.
- Nội dung được làm sạch như mail gửi đi (không script, form, khung lạ); ảnh từ ngoài tắt sẵn, bấm Hiện ảnh mới tải.
- Tệp đính kèm (ảnh, PDF, Word, Excel, văn bản; tối đa 5 tệp, mỗi tệp 10 MB) lưu riêng tư trong R2 `inbox/`, chỉ người có quyền Gửi mail tải được.
- Hội thoại im lặng 90 ngày thì tự xoá cùng tệp.

## Tắt

Xoá ô **Nhận phản hồi trên web** trong Cài đặt → Email rồi Lưu. Có thể tắt luôn quy tắc trong Email Routing.
