# 04. User Stories

User Story nhóm theo Epic. Mỗi story có mã `US-<epic>-<số>`, câu story, độ ưu
tiên và tiêu chí chấp nhận viết dạng Gherkin (từ khoá tiếng Việt: **Kịch bản,
Cho trước, Khi, Thì, Và**).

Độ ưu tiên (MoSCoW):

- **Must**: thiếu thì hệ thống không dùng được hoặc sai tiền, sai quyền.
- **Should**: quan trọng, có cách làm tạm nếu chưa có.
- **Could**: tiện hơn, làm khi có thời gian.

Story đánh dấu (Plan D), (Plan C), (Plan B) thuộc các kế hoạch đang làm trên
branch `feat/generations-handover`.

## Danh sách Epic

| Mã | Epic | Số story |
|---|---|---|
| E01 | Xác thực & tài khoản | 6 |
| E02 | Bill & chia tiền | 7 |
| E03 | Thanh toán & duyệt | 6 |
| E04 | Thông báo | 5 |
| E05 | Phân quyền & vai trò | 5 |
| E06 | Gen, thành viên mới/rời đi & bàn giao | 9 |
| E07 | Danh bạ & hồ sơ | 4 |
| E08 | Trang công khai & tin tức | 5 |
| E09 | Nội dung trang & HBAAC | 5 |
| E10 | Cấu hình hệ thống & email | 5 |
| E11 | Báo cáo & nhật ký | 4 |

---

## E01. Xác thực & tài khoản

### US-01-01. Đặt mật khẩu lần đầu bằng mã OTP

**Là** thành viên mới được thêm vào hệ thống, **tôi muốn** tự đặt mật khẩu bằng
mã gửi qua email, **để** không ai khác phải biết mật khẩu của tôi.
Ưu tiên: **Must**

```gherkin
Kịch bản: Đặt mật khẩu thành công
  Cho trước email "an@hust.edu.vn" thuộc một thành viên chưa có mật khẩu
  Khi tôi chọn "Lần đầu / Quên mật khẩu" và nhập email đó
  Thì tôi nhận được email chứa mã 6 số, có hạn 10 phút
  Khi tôi nhập đúng mã và mật khẩu mới dài ít nhất 8 ký tự
  Thì tôi được đăng nhập ngay và vào trang Cá nhân

Kịch bản: Email không có trong hệ thống
  Khi tôi yêu cầu mã cho một email không tồn tại
  Thì màn hình vẫn báo đã gửi mã
  Và không có email nào được gửi
  # Không tiết lộ email nào là thành viên

Kịch bản: Nhập sai mã quá 5 lần
  Cho trước tôi đã nhập sai mã 5 lần
  Khi tôi nhập mã lần thứ 6
  Thì mã bị huỷ và tôi thấy "Nhập sai quá nhiều lần, vui lòng yêu cầu mã mới."

Kịch bản: Yêu cầu mã liên tục
  Cho trước tôi vừa yêu cầu mã chưa đầy 60 giây
  Khi tôi yêu cầu mã lần nữa
  Thì tôi thấy "Vui lòng đợi một chút trước khi gửi lại mã."

Kịch bản: Mật khẩu quá ngắn
  Khi tôi đặt mật khẩu 6 ký tự
  Thì tôi thấy "Mật khẩu cần tối thiểu 8 ký tự."
```

### US-01-02. Đăng nhập

**Là** thành viên, **tôi muốn** đăng nhập bằng email và mật khẩu, **để** dùng các
chức năng của CLB.
Ưu tiên: **Must**

```gherkin
Kịch bản: Đăng nhập đúng
  Cho trước tôi là thành viên đang hoạt động đã đặt mật khẩu
  Khi tôi nhập đúng email và mật khẩu
  Thì tôi vào trang Cá nhân
  Và menu chỉ hiện các mục tôi có quyền

Kịch bản: Quay lại trang đang định mở
  Cho trước tôi chưa đăng nhập và mở link "/approvals" từ email
  Thì tôi được chuyển tới "/login"
  Khi tôi đăng nhập thành công
  Thì tôi được đưa thẳng tới "/approvals"

Kịch bản: Sai mật khẩu 5 lần
  Cho trước tôi đã nhập sai mật khẩu 5 lần trong 15 phút
  Khi tôi thử lần thứ 6, kể cả với mật khẩu đúng
  Thì tôi thấy thông báo đăng nhập sai quá nhiều lần và gợi ý dùng "Lần đầu / Quên mật khẩu"

Kịch bản: Tài khoản bị khoá
  Cho trước tài khoản của tôi bị khoá (active = 0)
  Khi tôi nhập đúng email và mật khẩu
  Thì tôi thấy "Tài khoản đã ngừng hoạt động, vui lòng liên hệ admin."

Kịch bản: Cựu thành viên vẫn đăng nhập được (Plan D)
  Cho trước tôi đã được chuyển thành cựu thành viên và còn nợ 150.000đ
  Khi tôi đăng nhập
  Thì tôi vào được trang Cá nhân
  Và thấy banner "Bạn là cựu thành viên" cùng các khoản còn nợ
```

### US-01-03. Đổi mật khẩu

**Là** thành viên, **tôi muốn** đổi mật khẩu khi biết mật khẩu cũ, **để** giữ an
toàn tài khoản.
Ưu tiên: **Must**

```gherkin
Kịch bản: Đổi thành công
  Cho trước tôi đang đăng nhập trên điện thoại và máy tính
  Khi tôi đổi mật khẩu trên máy tính với mật khẩu cũ đúng
  Thì máy tính vẫn giữ phiên đăng nhập
  Và phiên trên điện thoại bị đăng xuất ở request tiếp theo

Kịch bản: Mật khẩu cũ sai
  Khi tôi nhập sai mật khẩu hiện tại
  Thì tôi thấy "Mật khẩu hiện tại không đúng." và mật khẩu không đổi
```

### US-01-04. Khai tài khoản ngân hàng

**Là** thành viên, **tôi muốn** khai ngân hàng, số tài khoản và tên chủ tài
khoản, **để** người khác quét QR trả tiền cho tôi khi tôi ứng tiền.
Ưu tiên: **Must**

```gherkin
Kịch bản: Lưu tài khoản ngân hàng
  Khi tôi chọn ngân hàng trong danh sách VietQR, nhập số và tên chủ tài khoản rồi lưu
  Thì mã QR trên mọi khoản người khác nợ tôi dùng tài khoản mới
  # QR dựng lúc đọc, không lưu sẵn, nên sửa số tài khoản không để lại QR cũ sai

Kịch bản: Thành viên mới chưa khai (Plan D)
  Cho trước tôi là thành viên mới, chưa có số tài khoản
  Khi tôi mở trang Cá nhân
  Thì tôi thấy thẻ "Hoàn thiện hồ sơ" dẫn tới phần khai ngân hàng
  Và thẻ biến mất sau khi tôi lưu số tài khoản
```

### US-01-05. Đăng xuất khi phiên hết hiệu lực

**Là** thành viên, **tôi muốn** được đưa về màn đăng nhập khi phiên hết hạn hoặc
bị thu hồi, **để** không bị kẹt ở màn hình báo lỗi.
Ưu tiên: **Should**

```gherkin
Kịch bản: Phiên bị thu hồi
  Cho trước quản trị viên vừa khoá tài khoản của tôi
  Khi tôi bấm bất kỳ nút nào
  Thì tôi bị đăng xuất và thấy lý do
```

### US-01-06. Quản trị viên gửi lại lời mời đặt mật khẩu

**Là** người có `members.manage`, **tôi muốn** gửi lại email đặt mật khẩu cho
một thành viên, **để** họ vào được khi quên hoặc chưa từng đặt.
Ưu tiên: **Should**

```gherkin
Kịch bản: Gửi lời mời
  Cho trước email đã được cấu hình
  Khi tôi bấm "Mời / đặt lại mật khẩu" ở dòng của thành viên B
  Thì B nhận email hướng dẫn đặt mật khẩu
  Và nhật ký ghi INVITE_RESET kèm tên tôi

Kịch bản: Chưa cấu hình email
  Cho trước email chưa cấu hình hoặc cấu hình sai
  Khi tôi gửi lời mời
  Thì tôi thấy "Không gửi được email. Vui lòng thử lại hoặc báo admin."
```

---

## E02. Bill & chia tiền

### US-02-01. Tạo bill chia đều

**Là** thành viên vừa ứng tiền cho một hoạt động, **tôi muốn** tạo bill và chia
đều cho những người tham gia, **để** mọi người biết mình nợ bao nhiêu và trả cho
ai.
Ưu tiên: **Must**

```gherkin
Kịch bản: Chia đều có phần dư
  Cho trước tôi là thành viên không có quyền "bills.approve"
  Khi tôi tạo bill 100.000đ, người ứng là tôi, chia đều cho tôi, B và C
  Thì bill ở trạng thái "Chờ duyệt"
  Và các phần là 33.334đ, 33.333đ, 33.333đ theo thứ tự danh sách, tổng đúng 100.000đ
  Và phần của tôi đã được đánh dấu "Đã trả"
  Và B, C chưa nhận thông báo cho tới khi bill được duyệt

Kịch bản: Người có quyền duyệt tạo bill
  Cho trước tôi là Thủ quỹ
  Khi tôi tạo bill
  Thì bill mở ngay (OPEN) và người nợ nhận thông báo "Khoản cần trả"

Kịch bản: Thiếu dữ liệu
  Khi tôi tạo bill với số tiền 0, hoặc không chọn ai, hoặc không chọn người ứng
  Thì bill không được tạo và tôi thấy lý do cụ thể
```

### US-02-02. Tạo bill chia tuỳ chỉnh

**Là** người tạo bill, **tôi muốn** nhập số tiền riêng cho từng người, **để** chia
đúng khi mỗi người dùng một phần khác nhau.
Ưu tiên: **Must**

```gherkin
Kịch bản: Tổng không khớp
  Khi tôi tạo bill 200.000đ và nhập các phần cộng lại 190.000đ
  Thì server từ chối với "Tổng chia (190.000đ) khác tổng bill (200.000đ)."

Kịch bản: Số âm
  Khi một phần là -10.000đ
  Thì server từ chối "Số tiền chia không được âm."
```

### US-02-03. Chọn người vào bill mới (Plan D)

**Là** người tạo bill, **tôi muốn** chỉ thấy thành viên đang sinh hoạt trong danh
sách chọn, **để** không chia tiền nhầm cho người đã rời CLB.
Ưu tiên: **Must**

```gherkin
Kịch bản: Danh sách chọn
  Cho trước CLB có 10 thành viên, 3 cựu thành viên và 1 tài khoản bị khoá
  Khi tôi mở màn Tạo bill
  Thì danh sách người tham gia và danh sách người ứng chỉ có 10 thành viên

Kịch bản: Gọi API thẳng với cựu thành viên
  Cho trước D là cựu thành viên
  Khi một request createBill có D trong danh sách người tham gia hoặc là người ứng
  Thì server trả 400 và không tạo bill
```

### US-02-04. Cựu thành viên không tạo bill (Plan D)

**Là** ban chủ nhiệm, **tôi muốn** cựu thành viên không tạo được bill mới, **để**
người đã rời không phát sinh thêm nợ cho CLB.
Ưu tiên: **Must**

```gherkin
Kịch bản: Menu
  Cho trước tôi là cựu thành viên
  Khi tôi đăng nhập
  Thì menu không có mục "Tạo bill"

Kịch bản: Mở thẳng đường dẫn
  Cho trước tôi là cựu thành viên
  Khi tôi mở "/create-bill"
  Thì tôi thấy thông báo cựu thành viên không tạo bill được

Kịch bản: Gọi API thẳng
  Cho trước tôi là cựu thành viên
  Khi tôi gửi request createBill
  Thì server trả 403 và nhật ký ghi REQUEST_REJECTED kèm tên tôi
```

### US-02-05. Xem chi tiết bill

**Là** người có tên trong bill, **tôi muốn** xem toàn bộ bill và ai đã trả,
**để** biết bill đã thu tới đâu.
Ưu tiên: **Should**

```gherkin
Kịch bản: Người trong bill
  Cho trước tôi có một phần trong bill 12
  Khi tôi mở chi tiết bill 12
  Thì tôi thấy tổng, người ứng, người tạo, từng phần và trạng thái trả

Kịch bản: Người ngoài bill
  Cho trước tôi không liên quan tới bill 12 và không có "bills.approve"
  Khi tôi mở chi tiết bill 12
  Thì server trả 403
```

### US-02-06. Sửa bill

**Là** người tạo bill (hoặc người có `bills.approve`), **tôi muốn** sửa bill nhập
sai, **để** không ai bị nhắc nợ một số tiền sai.
Ưu tiên: **Must**

```gherkin
Kịch bản: Chưa ai trả
  Cho trước bill 12 chưa ai báo chuyển hay đã trả
  Khi tôi sửa tổng từ 500.000đ thành 50.000đ
  Thì các phần được chia lại và người tham gia nhận thông báo "Bill đã được sửa"

Kịch bản: Đã có người báo chuyển
  Cho trước B đã báo chuyển khoản (PENDING) trên bill 12
  Khi tôi đổi số tiền
  Thì server từ chối và giải thích có người đang chờ duyệt
  Nhưng tôi vẫn sửa được nội dung và ngày

Kịch bản: Người khác sửa
  Cho trước tôi không phải người tạo và không có "bills.approve"
  Khi tôi sửa bill 12
  Thì server trả 403
```

### US-02-07. Huỷ bill

**Là** người tạo bill (hoặc người có `bills.approve`), **tôi muốn** huỷ bill tạo
nhầm kèm lý do, **để** khoản đó biến khỏi sổ nợ.
Ưu tiên: **Must**

```gherkin
Kịch bản: Huỷ bill chưa ai trả
  Khi tôi huỷ bill 12 với lý do "Tạo trùng"
  Thì bill thành "Đã huỷ", không còn trong nợ của ai, không còn bị nhắc
  Và người tham gia nhận thông báo kèm lý do

Kịch bản: Đã có người trả
  Cho trước B đã được xác nhận trả trên bill 12
  Khi tôi huỷ bill 12
  Thì server từ chối và yêu cầu hoàn tiền, bỏ ghi nhận cho B trước

Kịch bản: Thiếu lý do
  Khi tôi huỷ mà không nhập lý do
  Thì server từ chối "Cần nêu lý do huỷ."
```

---

## E03. Thanh toán & duyệt

### US-03-01. Xem nợ và trả bằng QR

**Là** thành viên (hoặc cựu thành viên), **tôi muốn** thấy mình đang nợ ai bao
nhiêu và có sẵn mã QR, **để** chuyển khoản nhanh và đúng nội dung.
Ưu tiên: **Must**

```gherkin
Kịch bản: Trang Cá nhân
  Cho trước tôi nợ 2 khoản trên 2 bill đang mở
  Khi tôi mở trang Cá nhân
  Thì tôi thấy tổng nợ, từng khoản, người ứng, số ngày quá hạn
  Và mỗi khoản có mã QR chứa đúng số tiền và nội dung chuyển khoản

Kịch bản: Cựu thành viên còn nợ vẫn trả được (Plan D)
  Cho trước tôi là cựu thành viên còn nợ bill 5
  Khi tôi đăng nhập và mở khoản đó
  Thì tôi thấy QR và bấm được "Tôi đã chuyển"
```

### US-03-02. Báo đã chuyển tiền

**Là** người nợ, **tôi muốn** báo cho người ứng rằng tôi đã chuyển, **để** họ
kiểm tra và xác nhận.
Ưu tiên: **Must**

```gherkin
Kịch bản: Báo đã chuyển
  Cho trước phần của tôi trên bill 12 đang "Chưa trả" và bill đang mở
  Khi tôi bấm "Tôi đã chuyển"
  Thì phần của tôi thành "Chờ xác nhận"
  Và người ứng nhận thông báo "<tên tôi> báo đã chuyển tiền"

Kịch bản: Bấm hai lần
  Cho trước phần của tôi đã "Chờ xác nhận"
  Khi tôi bấm lại
  Thì server báo khoản đang chờ duyệt, không đổi gì
```

### US-03-03. Người ứng xác nhận đã nhận tiền

**Là** người ứng tiền, **tôi muốn** xác nhận hoặc từ chối từng khoản người khác
báo đã chuyển, **để** sổ nợ chỉ ghi những khoản tôi thực sự nhận được.
Ưu tiên: **Must**

```gherkin
Kịch bản: Đồng ý
  Cho trước B báo đã chuyển 50.000đ cho bill 12 do tôi ứng
  Khi tôi bấm "Đã nhận" trong màn Duyệt
  Thì phần của B thành "Đã trả" và B nhận thông báo xác nhận
  Và nếu mọi phần đã trả thì bill 12 thành "Hoàn tất"

Kịch bản: Chưa thấy tiền
  Khi tôi bấm "Chưa nhận được"
  Thì phần của B về "Chưa trả" và B được báo kiểm tra lại giao dịch

Kịch bản: Quản trị viên không xác nhận thay
  Cho trước tôi là Quản trị viên nhưng không phải người ứng bill 12
  Khi tôi gửi reviewPayment cho bill 12
  Thì server trả 403

Kịch bản: Người ứng đã là cựu thành viên (Plan D)
  Cho trước tôi đã rời CLB và còn người nợ tôi trên bill 12
  Khi tôi đăng nhập
  Thì tôi vẫn thấy và xác nhận được các khoản chờ trên bill 12
```

### US-03-04. Người ứng tự ghi nhận tiền mặt

**Là** người ứng tiền, **tôi muốn** tự đánh dấu một khoản đã trả khi nhận tiền
mặt, **để** không phải chờ người nợ mở app.
Ưu tiên: **Must**

```gherkin
Kịch bản: Ghi nhận
  Cho trước C chưa báo gì trên bill 12 do tôi ứng
  Khi tôi mở "Khoản chưa thu" và bấm "Đã nhận" ở dòng của C
  Thì phần của C thành "Đã trả", nhật ký ghi SETTLE_DIRECT
  Và C nhận thông báo "Đã ghi nhận bạn trả"

Kịch bản: Bỏ ghi nhận do bấm nhầm
  Khi tôi bỏ ghi nhận phần của C
  Thì phần đó về "Chưa trả", bill nếu đã hoàn tất thì mở lại, C được báo
```

### US-03-05. Duyệt bill chờ duyệt

**Là** Thủ quỹ, **tôi muốn** duyệt hoặc từ chối bill do thành viên tạo, **để**
chỉ những khoản chi hợp lệ mới thành nợ.
Ưu tiên: **Must**

```gherkin
Kịch bản: Duyệt
  Cho trước có bill 20 đang chờ duyệt do B tạo
  Khi tôi duyệt bill 20
  Thì bill mở, người nợ nhận thông báo và email kèm QR, B được báo đã duyệt

Kịch bản: Từ chối
  Khi tôi từ chối bill 20 với lý do "Thiếu hoá đơn"
  Thì bill thành "Bị từ chối", B thấy lý do ở danh sách bill của mình và nhận email

Kịch bản: Từ chối không có lý do
  Khi tôi từ chối mà để trống lý do
  Thì server từ chối "Cần nêu lý do từ chối."

Kịch bản: Không có quyền
  Cho trước tôi là thành viên thường
  Khi tôi gọi approveBill
  Thì server trả 403
```

### US-03-06. Theo dõi số việc chờ

**Là** thành viên, **tôi muốn** thấy chấm đỏ trên mục Duyệt và Thông báo, **để**
biết có việc cần làm mà không phải mở từng màn.
Ưu tiên: **Should**

```gherkin
Kịch bản: Chấm đỏ
  Cho trước có 2 khoản chờ tôi xác nhận và 3 thông báo chưa đọc
  Khi tôi ở bất kỳ màn nào
  Thì trong vòng 60 giây mục Duyệt hiện 2 và chuông hiện 3
```

---

## E04. Thông báo

### US-04-01. Hộp thư thông báo

**Là** thành viên, **tôi muốn** một hộp thư gom mọi sự kiện liên quan tới mình,
**để** không bỏ sót khoản cần trả hay cần xác nhận.
Ưu tiên: **Must**

```gherkin
Kịch bản: Mở thông báo
  Cho trước tôi có thông báo "Khoản cần trả: Liên hoan"
  Khi tôi bấm vào thông báo
  Thì nó được đánh dấu đã đọc và tôi tới đúng khoản đó ở trang Cá nhân

Kịch bản: Đánh dấu tất cả đã đọc, xoá
  Khi tôi bấm "Đánh dấu tất cả đã đọc"
  Thì số chưa đọc về 0
  Khi tôi xoá một thông báo
  Thì chỉ hộp thư của tôi mất thông báo đó

Kịch bản: Không đụng được hộp thư người khác
  Khi tôi gửi request xoá id thông báo của người khác
  Thì server trả 404
```

### US-04-02. Gửi thông báo thủ công

**Là** Ban truyền thông, **tôi muốn** gửi thông báo cho cả CLB, theo vai trò hoặc
từng người, **để** truyền tin nội bộ không phụ thuộc nhóm chat.
Ưu tiên: **Should**

```gherkin
Kịch bản: Gửi cả CLB
  Khi tôi gửi thông báo tiêu đề "Họp toàn CLB" tới "Cả CLB"
  Thì mọi thành viên đang hoạt động nhận được
  Và tôi thấy số người nhận và số người đã đọc

Kịch bản: Cả CLB không gồm cựu thành viên (Plan D)
  Cho trước có 3 cựu thành viên
  Khi tôi gửi tới "Cả CLB"
  Thì 3 người đó không nhận

Kịch bản: Thu hồi
  Khi tôi xoá một thông báo đã gửi
  Thì nó biến khỏi hộp thư của mọi người nhận

Kịch bản: Thiếu tiêu đề hoặc nhóm nhận rỗng
  Khi tôi gửi thiếu tiêu đề, hoặc tới một vai trò không còn ai đang hoạt động
  Thì server từ chối kèm lý do
```

### US-04-03. Thông báo khi vai trò thay đổi (Plan D)

**Là** thành viên, **tôi muốn** được báo khi tôi được cấp hoặc bị thu một vai
trò, **để** biết mình vừa có hoặc mất quyền gì.
Ưu tiên: **Must**

```gherkin
Kịch bản: Được cấp vai trò
  Khi Quản trị viên gán cho tôi vai trò "Thủ quỹ"
  Thì tôi nhận thông báo "Bạn được giao vai trò Thủ quỹ" dẫn tới Hồ sơ, Vai trò của tôi
  Và menu của tôi có thêm mục Thống kê trong vòng 5 phút mà không cần đăng nhập lại

Kịch bản: Bị thu vai trò
  Khi vai trò "Thủ quỹ" của tôi bị thu
  Thì tôi nhận thông báo vai trò đã được thu
```

### US-04-04. Thông báo chào gen mới và chuyển thành cựu (Plan D)

**Là** ban chủ nhiệm, **tôi muốn** hệ thống tự báo khi chuyển gen, **để** mọi
người biết mà không phải nhắn từng người.
Ưu tiên: **Should**

```gherkin
Kịch bản: Chào mừng gen mới
  Khi chuyển gen hoàn tất với lời chào đã soạn ở bước 5
  Thì mọi thành viên đang hoạt động (kể cả người mới) nhận lời chào

Kịch bản: Bị chuyển thành cựu và còn nợ
  Cho trước E còn nợ 80.000đ
  Khi E được chuyển thành cựu thành viên
  Thì E nhận thông báo kèm lời nhắc tất toán 80.000đ
```

### US-04-05. Nhắc nợ vẫn tới khi email hỏng

**Là** người ứng tiền, **tôi muốn** người nợ vẫn thấy lời nhắc trong app khi
email lỗi, **để** việc thu tiền không phụ thuộc hạn mức gửi mail.
Ưu tiên: **Must**

```gherkin
Kịch bản: Email hết hạn mức
  Cho trước nhà cung cấp email báo hết hạn mức giữa lượt nhắc
  Khi cron nhắc nợ chạy
  Thì mọi người đến hạn của bill đang xử lý vẫn nhận "Nhắc nợ" trong app
  Và lượt nhắc dừng, nhật ký ghi CRON_REMINDERS_HALTED
```

---

## E05. Phân quyền & vai trò

### US-05-01. Tạo và sửa vai trò

**Là** Quản trị viên, **tôi muốn** tự ghép quyền thành vai trò như "Ban sự kiện",
**để** mô hình ban bệ của CLB không phụ thuộc lập trình viên.
Ưu tiên: **Must**

```gherkin
Kịch bản: Tạo vai trò
  Khi tôi tạo vai trò "Ban sự kiện" với quyền "posts.manage" và "notifications.send"
  Thì vai trò xuất hiện trong danh sách với 0 người giữ

Kịch bản: Trùng tên
  Khi tôi tạo vai trò "thủ quỹ" trong khi đã có "Thủ quỹ"
  Thì server từ chối "Đã có vai trò trùng tên."

Kịch bản: Vai trò hệ thống
  Khi tôi xoá hoặc bớt quyền của "Quản trị viên"
  Thì server từ chối, chỉ đổi được tên và mô tả
```

### US-05-02. Không leo thang quyền

**Là** ban chủ nhiệm, **tôi muốn** không ai tự cấp cho mình quyền mình chưa có,
**để** một người chỉ có "Quản lý thành viên" không tự biến thành Quản trị viên.
Ưu tiên: **Must**

```gherkin
Kịch bản: Tự gán Quản trị viên
  Cho trước tôi chỉ có "members.manage"
  Khi tôi gán vai trò "Quản trị viên" cho chính mình
  Thì server trả 403 và nêu các quyền tôi còn thiếu

Kịch bản: Gỡ vai trò mạnh hơn mình
  Cho trước tôi chỉ có "members.manage"
  Khi tôi gỡ vai trò "Quản trị viên" của người khác
  Thì server trả 403

Kịch bản: Thêm quyền vào vai trò mình đang giữ
  Cho trước tôi có "roles.manage" nhưng không có "settings.manage"
  Khi tôi thêm "settings.manage" vào một vai trò
  Thì server trả 403
```

### US-05-03. Gán vai trò cho thành viên

**Là** người có `members.manage`, **tôi muốn** gán một hoặc nhiều vai trò cho một
thành viên, **để** họ làm được việc của ban mình.
Ưu tiên: **Must**

```gherkin
Kịch bản: Gán vai trò
  Khi tôi gán "Thủ quỹ" cho B
  Thì B có ngay các quyền của Thủ quỹ ở request tiếp theo
  Và role_history ghi B giữ Thủ quỹ ở gen hiện tại từ hôm nay (Plan D)

Kịch bản: Gán vai trò cho cựu thành viên (Plan D)
  Cho trước D là cựu thành viên
  Khi tôi gán bất kỳ vai trò nào cho D
  Thì server từ chối: cựu thành viên không giữ vai trò
```

### US-05-04. Luôn còn Quản trị viên

**Là** ban chủ nhiệm, **tôi muốn** hệ thống không bao giờ để mất người quản trị
cuối cùng, **để** CLB không bị khoá ngoài chính hệ thống của mình.
Ưu tiên: **Must**

```gherkin
Kịch bản: Gỡ vai trò của Quản trị viên cuối
  Cho trước A là người duy nhất đang hoạt động giữ "Quản trị viên"
  Khi ai đó gỡ vai trò đó của A
  Thì server từ chối "Không thể bỏ vai trò Quản trị viên của người cuối cùng đang giữ nó."

Kịch bản: Khoá Quản trị viên cuối
  Khi ai đó khoá tài khoản của A
  Thì server từ chối "Không thể ngừng hoạt động Quản trị viên cuối cùng."

Kịch bản: Chuyển Quản trị viên cuối thành cựu (Plan D)
  Khi ai đó chuyển A thành cựu thành viên, lẻ hoặc trong wizard
  Thì server từ chối vì sau đó không còn Quản trị viên đang hoạt động
```

### US-05-05. Menu theo quyền

**Là** thành viên, **tôi muốn** chỉ thấy những mục mình dùng được, **để** giao
diện gọn và không bấm vào chỗ báo lỗi quyền.
Ưu tiên: **Should**

```gherkin
Kịch bản: Thành viên thường
  Cho trước tôi không có vai trò nào
  Thì menu có Cá nhân, Tạo bill, Duyệt, Thông báo, Danh bạ, Cài đặt
  Và không có Thống kê, Bài viết, Nội dung trang, Logs, Gen & bàn giao

Kịch bản: Mở thẳng trang không có quyền
  Khi tôi mở "/logs"
  Thì tôi thấy thông báo không có quyền, không thấy dữ liệu
```

---

## E06. Gen, thành viên mới/rời đi & bàn giao (Plan D)

### US-06-01. Xem và sửa danh sách gen

**Là** Quản trị viên, **tôi muốn** xem các gen và số thành viên mỗi gen, sửa tên
và nhiệm kỳ, **để** lịch sử CLB có tên đúng.
Ưu tiên: **Must**

```gherkin
Kịch bản: Lần đầu sau khi cập nhật
  Cho trước hệ thống vừa chạy migration Plan D
  Khi tôi mở "/generations"
  Thì có đúng một gen "Gen hiện tại" chứa mọi thành viên đang có
  Khi tôi đổi tên thành "Gen 7" với nhiệm kỳ "2025-2026"
  Thì danh bạ và hồ sơ hiện "Gen 7"

Kịch bản: Tên trùng
  Khi tôi đổi tên một gen thành tên của gen khác
  Thì server từ chối

Kịch bản: Không có quyền
  Cho trước tôi không có "generations.manage"
  Khi tôi mở "/generations"
  Thì tôi thấy thông báo không có quyền
```

### US-06-02. Chuyển gen bằng wizard

**Là** Quản trị viên, **tôi muốn** chuyển sang gen mới qua 5 bước và xác nhận một
lần, **để** không phải làm vài chục thao tác tay dễ sót.
Ưu tiên: **Must**

```gherkin
Kịch bản: Chuyển gen trọn vẹn
  Cho trước gen 1 có Quản trị viên A, Thủ quỹ T, thành viên B, C, D
  Khi tôi tạo "Gen 2", thêm 2 người mới, đánh dấu C và D rời, giao Thủ quỹ cho người mới N
  Và xác nhận ở bước 5
  Thì gen 2 là gen hiện tại, gen 1 được lưu trữ
  Và N và người mới còn lại là thành viên gen 2
  Và C, D là cựu thành viên, không còn vai trò
  Và T không còn giữ Thủ quỹ, N giữ Thủ quỹ
  Và role_history, thông báo và nhật ký phản ánh đủ các thay đổi trên

Kịch bản: Toàn bộ hoặc không gì cả
  Cho trước một lệnh ghi trong lần chuyển gen bị lỗi
  Khi tôi xác nhận
  Thì không có thay đổi nào được lưu: gen cũ vẫn là hiện tại, không ai thành cựu
```

### US-06-03. Thêm thành viên mới bằng cách dán danh sách

**Là** Quản trị viên, **tôi muốn** dán danh sách "Họ tên, email" mỗi dòng một
người, **để** thêm cả gen mới trong một lần.
Ưu tiên: **Must**

```gherkin
Kịch bản: Dán danh sách
  Khi tôi dán 3 dòng "Nguyễn Văn An, an@hust.edu.vn"
  Thì wizard hiện 3 người mới, bỏ khoảng trắng thừa

Kịch bản: Email sai hoặc trùng
  Khi danh sách có một dòng email "an@", hai dòng cùng một email, và một email của cựu thành viên
  Thì ngay khi dán, cả ba dòng được đánh dấu lỗi kèm lý do
  Và nút đi tiếp bị khoá tới khi sửa xong
  Và với email của cựu thành viên, wizard gợi ý "Kích hoạt lại" thay vì thêm mới
```

### US-06-04. Đánh dấu người rời và thấy công nợ của họ

**Là** Quản trị viên, **tôi muốn** thấy số tiền người rời còn nợ và còn được nợ
trước khi xác nhận, **để** nhắc họ tất toán và không ai bị quên.
Ưu tiên: **Must**

```gherkin
Kịch bản: Người rời còn nợ
  Cho trước C còn nợ 120.000đ và còn được người khác nợ 60.000đ
  Khi tôi đánh dấu C rời, lý do "Tốt nghiệp"
  Thì wizard hiện "Còn nợ 120.000đ, còn được nợ 60.000đ"
  Và cảnh báo "vẫn đăng nhập được với tư cách cựu thành viên để tất toán"
  Và cảnh báo không chặn việc xác nhận

Kịch bản: Mặc định ở lại
  Khi tôi tới bước 3
  Thì mọi người đang là thành viên đều ở trạng thái "Ở lại"
```

### US-06-05. Chuyển giao vai trò trong wizard

**Là** Quản trị viên, **tôi muốn** chọn người giữ từng vai trò ở gen mới, **để**
ban chủ nhiệm mới có quyền ngay khi gen bắt đầu.
Ưu tiên: **Must**

```gherkin
Kịch bản: Mặc định giữ người cũ
  Cho trước T giữ Thủ quỹ và ở lại
  Khi tôi tới bước 4
  Thì Thủ quỹ mặc định vẫn là T

Kịch bản: Không còn Quản trị viên
  Khi kế hoạch làm không còn ai đang hoạt động giữ "Quản trị viên"
  Thì bước 4 báo lỗi và không cho xác nhận
  Và server cũng từ chối nếu kế hoạch được gửi thẳng

Kịch bản: Vai trò vượt quyền mình
  Cho trước tôi có "generations.manage" nhưng không có "settings.manage"
  Khi tôi giao một vai trò có "settings.manage"
  Thì kế hoạch bị báo lỗi leo thang quyền

Kịch bản: Giao vai trò cho người rời
  Khi tôi giao vai trò cho người đang được đánh dấu rời
  Thì kế hoạch bị báo lỗi
```

### US-06-06. Xem trước khớp với thực thi

**Là** Quản trị viên, **tôi muốn** bước 5 báo đúng những lỗi mà server sẽ kiểm
tra khi thực thi, **để** không bấm xác nhận rồi mới biết thất bại.
Ưu tiên: **Must**

```gherkin
Kịch bản: Xem trước
  Khi tôi tới bước 5
  Thì hệ thống gọi API xem trước và hiện danh sách lỗi và cảnh báo
  Và không có dữ liệu nào bị ghi

Kịch bản: Dữ liệu đổi giữa xem trước và xác nhận
  Cho trước sau khi tôi xem trước, một người khác đã thêm thành viên có email trùng người mới của tôi
  Khi tôi xác nhận
  Thì server kiểm tra lại, báo lỗi trùng email và không ghi gì
```

### US-06-07. Chuyển một người thành cựu thành viên bất kỳ lúc nào

**Là** người có `members.manage`, **tôi muốn** cho một người rời CLB giữa kỳ,
**để** không phải đợi tới lần chuyển gen.
Ưu tiên: **Must**

```gherkin
Kịch bản: Chuyển thành cựu
  Cho trước E còn nợ 80.000đ và đang giữ "Ban truyền thông"
  Khi tôi chọn "Chuyển thành cựu thành viên" ở dòng của E
  Thì tôi thấy E còn nợ 80.000đ trước khi xác nhận
  Khi tôi nhập lý do và xác nhận
  Thì E là cựu thành viên, mất vai trò "Ban truyền thông", role_history ghi thời điểm thu
  Và E vẫn đăng nhập được để trả 80.000đ

Kịch bản: Thiếu lý do
  Khi tôi xác nhận mà không nhập lý do
  Thì server từ chối
```

### US-06-08. Kích hoạt lại cựu thành viên

**Là** người có `members.manage`, **tôi muốn** đưa một cựu thành viên trở lại,
**để** người quay lại CLB không phải tạo tài khoản mới.
Ưu tiên: **Should**

```gherkin
Kịch bản: Kích hoạt lại
  Cho trước D là cựu thành viên gen 1
  Khi tôi bấm "Kích hoạt lại"
  Thì D là thành viên, được chọn vào bill mới, nhận thông báo cả CLB
  Và D không tự có lại vai trò cũ
  Và gen gia nhập của D vẫn là gen 1
```

### US-06-09. Ghi chú bàn giao

**Là** người đang giữ một vai trò, **tôi muốn** viết ghi chú bàn giao và đọc ghi
chú của các gen trước, **để** người sau không phải hỏi lại việc đang dở và tài
khoản CLB để ở đâu.
Ưu tiên: **Must**

```gherkin
Kịch bản: Viết ghi chú
  Cho trước tôi đang giữ "Thủ quỹ"
  Khi tôi mở Hồ sơ, Vai trò của tôi và lưu ghi chú cho "Thủ quỹ"
  Thì ghi chú được lưu cho "Thủ quỹ" ở gen hiện tại

Kịch bản: Người kế nhiệm đọc
  Cho trước N vừa nhận "Thủ quỹ" ở gen 2
  Khi N mở Vai trò của tôi
  Thì N thấy ghi chú "Thủ quỹ" của gen 1 và các gen trước, chỉ đọc
  Và N viết được ghi chú cho gen 2

Kịch bản: Không giữ vai trò
  Cho trước tôi không giữ "Thủ quỹ"
  Khi tôi gửi request lưu ghi chú cho "Thủ quỹ"
  Thì server trả 403

Kịch bản: Người cũ hết quyền đọc
  Cho trước T đã bàn giao "Thủ quỹ" cho N
  Khi T mở Vai trò của tôi
  Thì T không còn thấy ghi chú của "Thủ quỹ"
```

---

## E07. Danh bạ & hồ sơ (Plan D)

### US-07-01. Danh bạ thành viên

**Là** thành viên, **tôi muốn** tìm một người theo tên và lọc theo gen, **để**
biết ai đang giữ vai trò gì và liên lạc bằng email.
Ưu tiên: **Must**

```gherkin
Kịch bản: Tìm và lọc
  Khi tôi mở "/members", gõ "an" và lọc "Gen 7", "Thành viên"
  Thì tôi thấy những người tên chứa "an", thuộc gen 7, đang là thành viên
  Và mỗi dòng có gen, vai trò, email

Kịch bản: Không lộ số tài khoản
  Khi tôi xem danh bạ
  Thì không có số tài khoản ngân hàng nào hiện ra, kể cả trong dữ liệu trả về của API danh bạ

Kịch bản: Khách vãng lai
  Cho trước tôi chưa đăng nhập
  Khi tôi mở "/members"
  Thì tôi được chuyển tới trang đăng nhập
```

### US-07-02. Hồ sơ một thành viên

**Là** thành viên, **tôi muốn** xem hồ sơ của một người, **để** biết họ vào gen
nào và đã giữ vai trò gì qua các gen.
Ưu tiên: **Should**

```gherkin
Kịch bản: Lịch sử vai trò
  Cho trước T giữ "Thủ quỹ" ở gen 1 rồi bàn giao ở gen 2
  Khi tôi mở hồ sơ của T
  Thì tôi thấy gen gia nhập, trạng thái
  Và dòng "Thủ quỹ, Gen 1, từ ngày X tới ngày Y"
```

### US-07-03. Portal hiện gen và banner cựu thành viên

**Là** cựu thành viên, **tôi muốn** thấy rõ mình đang ở trạng thái cựu và còn nợ
gì, **để** biết mình vào hệ thống để làm gì.
Ưu tiên: **Should**

```gherkin
Kịch bản: Banner
  Cho trước tôi là cựu thành viên còn nợ 2 khoản
  Khi tôi mở trang Cá nhân
  Thì tôi thấy banner cựu thành viên, gen của tôi, và 2 khoản cần tất toán

Kịch bản: Đã tất toán
  Cho trước tôi là cựu thành viên không còn nợ và không còn ai nợ tôi
  Thì banner báo tôi đã tất toán xong
```

### US-07-04. Vai trò của tôi

**Là** người giữ vai trò, **tôi muốn** một chỗ xem mình đang giữ vai trò nào, có
quyền gì, **để** biết trách nhiệm của mình.
Ưu tiên: **Should**

```gherkin
Kịch bản: Xem vai trò
  Cho trước tôi giữ "Thủ quỹ" và "Ban truyền thông"
  Khi tôi mở Hồ sơ, Vai trò của tôi
  Thì mỗi vai trò có danh sách quyền và ghi chú bàn giao của vai trò đó
```

---

## E08. Trang công khai & tin tức

### US-08-01. Trang chủ CLB

**Là** khách vãng lai, **tôi muốn** đọc giới thiệu CLB, hoạt động và tin mới,
**để** biết HBAC là gì mà không cần tài khoản.
Ưu tiên: **Must**

```gherkin
Kịch bản: Mở trang chủ
  Khi tôi mở "/"
  Thì tôi thấy giới thiệu, số liệu, hoạt động, tin mới nhất và liên hệ
  Và không có màn đăng nhập nào chặn

Kịch bản: Link cũ
  Khi tôi mở "/#ve-hbac"
  Thì trang cuộn tới mục "Về HBAC"
```

### US-08-02. Đọc tin tức

**Là** khách vãng lai, **tôi muốn** xem danh sách bài và lọc theo chuyên mục,
**để** tìm tin mình quan tâm.
Ưu tiên: **Must**

```gherkin
Kịch bản: Lọc
  Khi tôi mở "/news?category=events"
  Thì tôi chỉ thấy bài chuyên mục Sự kiện đã xuất bản, mới nhất trước

Kịch bản: Bài nháp
  Cho trước bài "ke-hoach-2027" đang là nháp
  Khi tôi mở "/news/ke-hoach-2027"
  Thì tôi thấy trang không tìm thấy (404), giống hệt bài không tồn tại

Kịch bản: Link tiếng Việt cũ
  Khi tôi mở "/tin-tuc/abc?x=1"
  Thì tôi được chuyển hướng 301 tới "/news/abc?x=1"
```

### US-08-03. Link chia sẻ có ảnh xem trước

**Là** Ban truyền thông, **tôi muốn** link bài viết chia sẻ lên Facebook, Zalo hiện
đúng tiêu đề, mô tả và ảnh bìa, **để** bài được bấm vào nhiều hơn.
Ưu tiên: **Must**

```gherkin
Kịch bản: Crawler đọc link
  Khi Facebook tải "/news/hbaac-2026"
  Thì HTML trả về có title, og:title, og:description, og:image là URL tuyệt đối, og:url là đường dẫn mới
```

### US-08-04. Viết và xuất bản bài

**Là** Ban truyền thông, **tôi muốn** viết bài bằng Markdown, lưu nháp và xuất
bản khi xong, **để** đăng tin mà không cần lập trình viên.
Ưu tiên: **Must**

```gherkin
Kịch bản: Xuất bản
  Khi tôi tạo bài, lưu nháp, rồi bấm Xuất bản
  Thì bài hiện trên "/news" với ngày xuất bản là ngày bấm xuất bản

Kịch bản: Gỡ bài
  Khi tôi gỡ một bài đã xuất bản
  Thì khách mở link bài đó thấy 404

Kịch bản: HTML trong nội dung
  Khi nội dung bài có thẻ "<script>"
  Thì trang công khai hiển thị nó như chữ, không chạy
```

### US-08-05. Tải ảnh cho bài viết

**Là** Ban truyền thông, **tôi muốn** tải ảnh từ máy lên thay vì dán link Drive,
**để** ảnh không bị lỗi khi bài đông người đọc.
Ưu tiên: **Must**

```gherkin
Kịch bản: Ảnh lớn
  Khi tôi chọn ảnh 8,8 MB
  Thì ảnh được thu về WebP cạnh dài 1600px trong trình duyệt rồi mới tải lên
  Và tôi chèn được vào bài hoặc đặt làm ảnh bìa

Kịch bản: File giả ảnh
  Khi tôi tải một file HTML đổi đuôi thành .png, hoặc một file SVG
  Thì server từ chối "Chỉ nhận ảnh JPEG, PNG, WebP hoặc GIF."

Kịch bản: Xoá ảnh đang dùng
  Cho trước ảnh X đang là ảnh bìa của bài "HBAAC 2026"
  Khi tôi xoá ảnh X
  Thì server từ chối và nêu tên bài đang dùng
```

---

## E09. Nội dung trang & HBAAC

### US-09-01. Sửa nội dung trang chủ

**Là** Ban truyền thông, **tôi muốn** sửa số liệu và thẻ hoạt động trên web,
**để** không phải nhờ lập trình viên deploy.
Ưu tiên: **Must**

```gherkin
Kịch bản: Sửa số liệu
  Khi tôi đổi "120+ Thành viên" thành "150+" và lưu mục Giới thiệu
  Thì khách vãng lai thấy "150+" ở lần tải trang tiếp theo

Kịch bản: Link không an toàn
  Khi tôi nhập link "http://..." hoặc "javascript:..."
  Thì server từ chối, chỉ nhận "https://"

Kịch bản: Thành viên thường
  Cho trước tôi không có "site.manage"
  Khi tôi gọi updateSiteContent
  Thì server trả 403
```

### US-09-02. Bật/tắt đợt tuyển thành viên

**Là** Ban truyền thông, **tôi muốn** bật mục tuyển thành viên khi vào mùa và tắt
khi hết, **để** trang không quảng cáo một đợt tuyển đã qua.
Ưu tiên: **Must**

```gherkin
Kịch bản: Bật
  Cho trước tôi đã nhập ngày mở đơn, hạn nộp và các mốc
  Khi tôi bật công tắc tuyển thành viên
  Thì mục "Tuyển thành viên" và link trên menu hiện ra
  Và phần tôi đang sửa dở ở mục khác không bị lưu theo

Kịch bản: Nút đăng ký tự đổi theo ngày
  Cho trước hạn nộp là 16/09 23:59 giờ Việt Nam
  Khi khách mở trang lúc 17/09 00:01 giờ Việt Nam, ở bất kỳ múi giờ nào
  Thì nút hiện "Đã đóng đơn"

Kịch bản: Tắt
  Khi tôi tắt công tắc
  Thì mục và link trên menu biến mất
```

### US-09-03. Sửa trang HBAAC

**Là** Ban truyền thông, **tôi muốn** sửa mùa thi, lịch, giải thưởng, FAQ và link
đăng ký, **để** trang cuộc thi luôn đúng.
Ưu tiên: **Must**

```gherkin
Kịch bản: Mốc đang diễn ra
  Cho trước lịch có Vòng loại 20/10 và Bán kết 05/11
  Khi khách mở "/hbaac" ngày 25/10
  Thì Vòng loại hiện "đang diễn ra", Bán kết hiện "sắp tới"

Kịch bản: Ngày không tồn tại
  Khi tôi nhập mốc "2026-02-31T08:00"
  Thì server từ chối ngày không hợp lệ

Kịch bản: Đăng ký dự thi
  Khi khách bấm "Đăng ký" trong thời gian mở đơn
  Thì họ được đưa sang Google Form, hệ thống không lưu gì
```

### US-09-04. Nhúng video recap HBAAC (Plan B)

**Là** Ban truyền thông, **tôi muốn** dán một link video recap YouTube hoặc
Facebook, **để** khách xem lại mùa trước ngay trên trang HBAAC.
Ưu tiên: **Should**

```gherkin
Kịch bản: Dán link YouTube
  Khi tôi dán "https://youtu.be/abc123XYZ00" vào ô Video recap
  Thì tôi thấy ngay thumbnail xem trước
  Khi tôi lưu
  Thì "/hbaac" có mục video giữa phần giải thưởng và FAQ

Kịch bản: Các dạng link được nhận
  Khi tôi dán link dạng youtube.com/watch, youtu.be, youtube.com/shorts, youtube.com/live, facebook.com/.../videos/..., facebook.com/watch, fb.watch
  Thì link được chấp nhận và chuẩn hoá

Kịch bản: Link bị từ chối
  Khi tôi dán "javascript:alert(1)", "http://youtube.com/...", "https://youtube.com.evil.xyz/watch?v=1" hoặc link Vimeo
  Thì editor báo lỗi tại chỗ trước khi lưu
  Và server cũng từ chối nếu request được gửi thẳng

Kịch bản: Xoá video
  Khi tôi xoá link và lưu
  Thì mục video biến mất khỏi "/hbaac"
```

### US-09-05. Video chỉ nạp khi khách bấm phát (Plan B)

**Là** khách vãng lai, **tôi muốn** trang HBAAC tải nhanh và không gọi sang nền
tảng khác khi tôi chưa bấm xem, **để** tiết kiệm dữ liệu và riêng tư.
Ưu tiên: **Should**

```gherkin
Kịch bản: Trước khi bấm
  Khi tôi mở "/hbaac"
  Thì chỉ có thumbnail (YouTube) hoặc khung màu CLB kèm tiêu đề (Facebook) và nút phát
  Và chưa có iframe nào được tạo

Kịch bản: Bấm phát
  Khi tôi bấm nút phát
  Thì iframe từ "www.youtube-nocookie.com" hoặc "www.facebook.com" được nạp
  Và console không có lỗi vi phạm CSP
  Và khung giữ tỷ lệ 16:9 (Shorts 9:16) trên điện thoại
```

---

## E10. Cấu hình hệ thống & email

### US-10-01. Màn Cài đặt chia tab (Plan C)

**Là** người vận hành, **tôi muốn** màn Cài đặt chia thành các tab theo việc,
**để** không phải cuộn một trang dài để tìm một ô.
Ưu tiên: **Should**

```gherkin
Kịch bản: Thành viên thường
  Cho trước tôi không có quyền quản lý nào
  Khi tôi mở "/settings"
  Thì tôi chỉ thấy nội dung tab Tài khoản, không có thanh tab

Kịch bản: Tab theo quyền
  Cho trước tôi là Thủ quỹ
  Khi tôi mở "/settings"
  Thì tôi thấy tab Tài khoản và Công cụ, không thấy Hệ thống, Email, Thành viên, Vai trò

Kịch bản: Link thẳng tới tab
  Khi tôi mở "/settings?tab=email" và tải lại trang
  Thì tab Email vẫn đang mở
  Và dữ liệu vai trò không bị tải khi tôi chỉ mở tab Tài khoản
```

### US-10-02. Cấu hình Gmail bằng App Password (Plan C)

**Là** Quản trị viên, **tôi muốn** chỉ nhập Gmail, App Password và tên người gửi,
**để** bật email mà không cần biết máy chủ và cổng SMTP.
Ưu tiên: **Must**

```gherkin
Kịch bản: Lưu và gửi thử
  Khi tôi nhập "hustbusinessanalyticsclub@gmail.com", App Password "abcd efgh ijkl mnop" và tên "HBAC"
  Và bấm Lưu rồi "Gửi thử cho tôi"
  Thì máy chủ smtp.gmail.com cổng 465 và tài khoản đăng nhập được điền tự động
  Và dấu cách trong App Password được bỏ
  Và tôi nhận email thử ở chính địa chỉ của tôi

Kịch bản: App Password sai độ dài
  Khi tôi nhập App Password 12 ký tự
  Thì form báo App Password cần đủ 16 ký tự

Kịch bản: Gmail từ chối
  Cho trước App Password đã bị thu hồi
  Khi tôi gửi thử
  Thì tôi thấy "Gmail từ chối App Password", không thấy mã lỗi "535 5.7.8"

Kịch bản: Mật khẩu không bao giờ trả về
  Khi tôi mở lại tab Email
  Thì ô App Password hiện "đã lưu", không hiện giá trị

Kịch bản: Nâng cao
  Khi tôi mở mục "Nâng cao" (mặc định thu gọn)
  Thì tôi chọn được SMTP khác hoặc Resend
```

### US-10-03. Cấu hình hệ thống được kiểm tra (Plan C)

**Là** Quản trị viên, **tôi muốn** server từ chối giá trị cấu hình sai, **để**
một lần gõ nhầm không làm hỏng nhắc nợ hay link trong email.
Ưu tiên: **Must**

```gherkin
Kịch bản: Giá trị ngoài khoảng
  Khi tôi lưu ngưỡng nhắc nợ "-5", hoặc số lần nhắc tối đa "50", hoặc tên CLB 60 ký tự
  Thì server từ chối và nêu khoảng hợp lệ (0 đến 60 ngày, 0 đến 20 lần, 1 đến 50 ký tự)

Kịch bản: Khoá lạ hoặc khoá email
  Khi request updateSettings có khoá "MAIL_PROVIDER" hoặc "SMTP_PASSWORD_ENC" hoặc một khoá không tồn tại
  Thì server từ chối cả request

Kịch bản: Địa chỉ website
  Khi tôi đặt PUBLIC_APP_URL là "http://hbac.ndlxiv.workers.dev"
  Thì server từ chối, bắt buộc "https://"
  Khi tôi đặt "https://hbac.ndlxiv.workers.dev"
  Thì mọi link trong email mới trỏ về địa chỉ này

Kịch bản: Màn khác thấy giá trị mới
  Khi tôi lưu tên CLB mới
  Thì các màn khác thấy tên mới mà không cần tải lại trang
```

### US-10-04. Bật/tắt tác vụ tự động

**Là** Quản trị viên, **tôi muốn** bật/tắt nhắc nợ 09:00 và báo cáo 20:00,
**để** kiểm soát lượng email mà không cần deploy.
Ưu tiên: **Must**

```gherkin
Kịch bản: Tắt nhắc nợ
  Khi tôi tắt "Nhắc nợ tự động"
  Thì 09:00 hôm sau cron chạy nhưng không gửi nhắc nào
  Và việc dọn thông báo cũ vẫn chạy

Kịch bản: Giới hạn số lần nhắc
  Cho trước MAX_REMINDERS là 3 và B đã được nhắc 3 lần cho bill 12
  Khi cron chạy
  Thì B không bị nhắc bill 12 nữa
```

### US-10-05. Quản lý danh sách thành viên

**Là** người có `members.manage`, **tôi muốn** thêm, sửa, tìm, khoá thành viên
trong một bảng, **để** giữ danh sách đúng người.
Ưu tiên: **Must**

```gherkin
Kịch bản: Thêm một người
  Khi tôi thêm "Trần Bình, binh@hust.edu.vn"
  Thì Bình là thành viên của gen hiện tại, không có vai trò nào

Kịch bản: Email trùng
  Khi tôi thêm người có email trùng một người đã có, kể cả khác hoa thường
  Thì server từ chối "Email đã được dùng bởi thành viên khác."

Kịch bản: Tìm kiếm (Plan C)
  Khi tôi gõ "bình" vào ô tìm kiếm
  Thì bảng chỉ còn những dòng khớp, bảng không có thanh cuộn lồng

Kịch bản: Khoá tài khoản
  Khi tôi khoá tài khoản của F
  Thì F bị đăng xuất ở request tiếp theo và không đăng nhập lại được
```

---

## E11. Báo cáo & nhật ký

### US-11-01. Thống kê công nợ

**Là** Thủ quỹ, **tôi muốn** xem tổng nợ, nợ quá hạn theo độ tuổi và theo người,
**để** biết CLB đang có vấn đề mới hay kéo dài.
Ưu tiên: **Must**

```gherkin
Kịch bản: Mở Thống kê
  Cho trước tôi có "reports.view"
  Khi tôi mở "/dashboard"
  Thì tôi thấy tổng nợ, số khoản quá hạn, đã thu
  Và nợ theo nhóm: chưa quá hạn, 1 đến 7 ngày, 8 đến 30 ngày, trên 30 ngày
  Và biểu đồ phát sinh và đã thu 6 tháng gần nhất

Kịch bản: Bill đã huỷ
  Cho trước bill 12 đã huỷ
  Thì các phần của bill 12 không nằm trong số liệu nào
```

### US-11-02. Xuất báo cáo nợ

**Là** Thủ quỹ, **tôi muốn** xuất danh sách nợ theo người ra CSV, **để** đối
soát hoặc gửi ban chủ nhiệm.
Ưu tiên: **Should**

```gherkin
Kịch bản: Xuất CSV
  Khi tôi mở Báo cáo nợ và bấm xuất CSV
  Thì file có tên người và tổng nợ

Kịch bản: Tên độc hại
  Cho trước một thành viên tên "=HYPERLINK(...)"
  Khi tôi xuất CSV
  Thì ô đó được vô hiệu hoá công thức khi mở bằng Excel
```

### US-11-03. Nhắc nợ và gửi lại email theo bill

**Là** Thủ quỹ, **tôi muốn** bấm gửi lại email hoặc nhắc nợ cho một bill,
**để** xử lý trường hợp riêng không chờ cron.
Ưu tiên: **Should**

```gherkin
Kịch bản: Nhắc tay
  Cho trước bill 12 đang mở, còn 2 người chưa trả
  Khi tôi chọn "Nhắc nợ" cho bill 12
  Thì 2 người nhận email và thông báo trong app, kể cả khi đã vượt MAX_REMINDERS

Kịch bản: Bill không mở
  Khi tôi nhắc nợ một bill chờ duyệt hoặc đã huỷ
  Thì hệ thống báo bill không ở trạng thái OPEN, không gửi gì
```

### US-11-04. Xem nhật ký hệ thống

**Là** Quản trị viên, **tôi muốn** xem ai đã làm gì, kể cả các lần bị từ chối,
**để** điều tra khi có sai sót về tiền hoặc quyền.
Ưu tiên: **Must**

```gherkin
Kịch bản: Lọc nhật ký
  Khi tôi mở "/logs", lọc mức WARN và tìm "CANCEL_BILL"
  Thì tôi thấy các lần huỷ bill kèm người huỷ, số tiền, lý do

Kịch bản: Lần bị từ chối có tên người
  Cho trước B (thành viên thường) vừa gọi approveBill
  Thì nhật ký có dòng WARN REQUEST_REJECTED ghi tên B và quyền còn thiếu

Kịch bản: Chuyển gen được ghi lại (Plan D)
  Khi một lần chuyển gen hoàn tất
  Thì nhật ký có dòng ghi tên gen mới, số người mới, số người rời và các vai trò đã chuyển
```
