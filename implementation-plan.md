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

## Thêm từ ảnh chụp dữ liệu thật của bạn

- **Nút "Lịch sử thanh toán" dính sát nhóm tab "Của tôi / Toàn CLB"** trên `/bills`: hai khối cùng màu nền, không có khoảng cách, nên trông như tab thứ ba của nhóm nhưng lại là một liên kết sang màn khác.
- **Ngày trả sai định dạng:** chip ghi `Đã trả 2026-11-05` (ISO) trong khi mọi chỗ khác là `31/10/2026`. Khoản cũ không có ngày nên chỉ ghi "Đã trả", cùng cột mà lúc có lúc không.
- **Bố cục lệch:** thẻ tóm tắt rộng hết khung, thẻ danh sách chỉ chiếm 3/5, 2/5 bên phải trống khi không ai nợ mình (thẻ "Chưa thanh toán cho bạn" ẩn đi); thẻ "Tôi cần trả 0 đ" gần như trống.
- **Thứ tự:** sắp theo ngày của khoản, không theo ngày trả, nên "Đã trả 2026-11-05" đứng trên "Đã trả 2026-10-19".

## Hướng sửa

Giữ nguyên dữ liệu và hành động (không đổi API, hợp đồng, D1): chỉ dựng lại phần hiển thị cho cùng một khung với `/bills`.

0. **Nút vào màn này:** đặt cách nhóm tab một khoảng và đổi kiểu thành liên kết rõ ràng (chữ + mũi tên, `ui.button.secondarySm` đứng riêng bên phải hàng tab), hoặc bỏ hẳn nếu chọn gộp vào `/bills` (câu hỏi 2).
1. **Khung trang:** tiêu đề "Lịch sử thanh toán" cùng cỡ với "Khoản của tôi", mũi tên quay lại "Thu/Chi" (`ui.button` ghost, có nhãn truy cập), không còn nút xám trong thẻ. Nút "Tạo khoản" giữ bên phải như `/bills`.
2. **Tóm tắt:** dùng chính `OwedCard` như màn Thu/Chi (một nguồn dữ liệu, cùng nút Chuyển tiền) thay cho thẻ hai dòng chữ.
3. **Ngày trả:** `dd/mm/yyyy` bằng `dayVN` như mọi nơi (không còn ISO); khoản không ghi ngày trả thì chỉ ghi "Đã trả" ở cùng vị trí và chữ nhạt hơn một bậc, sắp theo ngày trả mới nhất trước, khoản không có ngày xuống cuối.
   **Danh sách "Đã xong":** dùng lại hàng của danh sách khoản (nhóm theo tháng, ngày, số tiền, chip "Đã trả dd/mm/yyyy") thay cho `DataTable` ba cột; có tìm kiếm không dấu như `/bills`. Điện thoại và máy tính dùng cùng một hàng, không còn thẻ rời.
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
1. ~~Danh sách chỗ lỗi~~: đã thêm từ ảnh của bạn (nút dính tab, ngày ISO, bố cục lệch, thứ tự). Còn chỗ nào khác không?
2. Giữ "Lịch sử thanh toán" là một màn riêng, hay gộp luôn thành tab "Đã xong" ngay trong `/bills` (bỏ màn này)?
