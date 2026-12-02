# Lịch sử thanh toán: cho ăn nhập với màn Thu/Chi (chờ duyệt)

Màn `/bills?payment=1&view=history` ("Lịch sử thanh toán", `MyPayments.tsx`) khác hẳn màn Thu/Chi mà nó được mở từ đó (`/bills`, `BillsPage.tsx`).
Đã chụp cả hai ở 1280 và 390 px trên dữ liệu mẫu.

## Chỗ không ăn nhập

| | Thu/Chi (`/bills`) | Lịch sử thanh toán |
|---|---|---|
| Tiêu đề trang | "Khoản của tôi" + nút xanh "Tạo khoản" | Không có tiêu đề; một nút xám nhỏ "Danh sách thu chi" nằm trong thẻ, trông như nút chứ không phải đường quay lại |
| Tóm tắt | `OwedCard`: "Tôi cần trả", từng người, nút Chuyển tiền | Thẻ hai dòng chữ trơn "Tôi cần trả 200.000 đ", "Đã báo chuyển ..." |
| Danh sách | Nhóm theo tháng, thanh chip lọc, tìm kiếm, Lọc, Chọn; mỗi dòng `#số: tên`, ngày, số tiền, chip trạng thái | Một bảng ba cột (Khoản, Trạng thái, Số tiền) trong thẻ có tab "Chưa xong / Đã xong" |
| Thẻ phải | Không có | "Chưa thanh toán cho bạn" (xếp cột phải từ xl, dưới danh sách trên điện thoại), liên kết sang `/approvals?tab=unsettled` là tên tab cũ phải đổi qua `legacyTabTarget` |
| Tên gọi | "Lịch sử thanh toán" (nút) | "Khoản cần trả" (tiêu đề thẻ), "Đã xong" (tab): ba tên cho một việc |
| Điện thoại | Danh sách cùng một khung | Thẻ rời từng khoản, tab nằm ngang với tiêu đề, khoảng trống lớn dưới cùng |

## Hướng sửa

Giữ nguyên dữ liệu và hành động (không đổi API, hợp đồng, D1): chỉ dựng lại phần hiển thị cho cùng một khung với `/bills`.

1. **Khung trang:** tiêu đề "Lịch sử thanh toán" cùng cỡ với "Khoản của tôi", mũi tên quay lại "Thu/Chi" (`ui.button` ghost, có nhãn truy cập), không còn nút xám trong thẻ. Nút "Tạo khoản" giữ bên phải như `/bills`.
2. **Tóm tắt:** dùng chính `OwedCard` như màn Thu/Chi (một nguồn dữ liệu, cùng nút Chuyển tiền) thay cho thẻ hai dòng chữ.
3. **Danh sách "Đã xong":** dùng lại hàng của danh sách khoản (nhóm theo tháng, ngày, số tiền, chip "Đã trả dd/mm/yyyy") thay cho `DataTable` ba cột; có tìm kiếm không dấu như `/bills`. Điện thoại và máy tính dùng cùng một hàng, không còn thẻ rời.
4. **Tab và tên gọi:** một tên "Đã xong" ở mọi nơi (nút mở, tiêu đề, tab); "Chưa xong" giữ cho danh sách còn nợ.
5. **"Chưa thanh toán cho bạn":** đưa vào dưới tóm tắt, cùng kiểu hàng với `OwedCard`; liên kết dùng đường mới (`/approvals?tab=todo`), không đi vòng qua tên tab cũ.
6. **Điện thoại:** không có khoảng trống lớn ở cuối; thanh tạo/điều hướng dưới giữ như các màn khác.

## Việc cần làm, mỗi mục một commit
1. Khung trang và tên gọi (mục 1, 4).
2. `OwedCard` làm phần tóm tắt, bỏ thẻ hai dòng (mục 2).
3. Hàng danh sách dùng chung cho "Đã xong", có nhóm tháng và tìm kiếm (mục 3).
4. "Chưa thanh toán cho bạn" và đường dẫn mới (mục 5).
5. e2e và axe ở 390 và 1280 px, sáng và tối (có sẵn trong `e2e/tests/` cho Thu/Chi; thêm màn này), chụp trước và sau để bạn so.

## Rủi ro
- `MyPayments.tsx` còn được dùng bởi nơi nào khác (hộp thoại Cá nhân, thông báo) cần kiểm; các test id `portal-*` đang có test giữ, đổi phải sửa test theo.
- Ngân sách bundle entry (149,5 / 150 KB): màn này là chunk riêng, không đụng.

## Cần bạn xác nhận
1. Danh sách trên là đúng những chỗ bạn thấy lỗi, hay còn chỗ khác (chụp màn hình giúp tôi nếu có)?
2. Giữ "Lịch sử thanh toán" là một màn riêng, hay gộp luôn thành tab "Đã xong" ngay trong `/bills` (bỏ màn này)?
