# Thanh toán của tôi: dựng lại cho cùng khung với Thu/Chi (chờ duyệt)

## 1. Nguồn gốc và phạm vi

`/bills?payment=1` (`pages/bills/MyPayments.tsx`, 407 dòng) vào cùng PR #128 (commit `96f1053`, 02/12/2026), chuyển gần nguyên mã từ màn Cá nhân cũ (`Portal.tsx`)
mà không dựng lại theo khung của `/bills` (`BillsList`). Màn này là **hai chế độ trong một**, nên phạm vi phải nói rõ:

| Chế độ | Địa chỉ | Làm gì |
|---|---|---|
| **Chưa xong** (mặc định) | `?payment=1` | Cần trả theo người ứng: QR một lần cho nhiều khoản, "Đã chuyển", mở khoản. **Nhiều nơi trỏ vào:** `OwedCard` (hai chỗ), Trang chủ (`Portal.tsx:151`), `my-actions.ts:73`, thông báo và mail (`?bill=`), e2e `home-hub`, `money`, `link-gone`. |
| **Đã xong** | `?payment=1&view=history` | Lịch sử các phần đã trả (`paidHistory`, 200 gần nhất). Chỉ nút "Lịch sử thanh toán" ở `BillsPage.tsx:220` trỏ vào. |

Quyết định (khuyến nghị, đổi được trước khi làm): **giữ địa chỉ và hai chế độ**, không gộp vào `/bills`. Lý do: luồng trả tiền có QR, "Đã chuyển", mở khoản
từ mail; gộp vào danh sách khoản đã tạo sẽ trộn hai thứ khác nhau (khoản tôi tạo / phần tôi phải trả) và đổi mọi liên kết đã gửi. Cái cần sửa là **khung và chi tiết**, không phải số màn.

Không đổi: hợp đồng API, D1, quyền, hành động (`confirmPayment`, QR, `useBillLink`), địa chỉ và tham số (`?bill=`, `?view=`, `?debtPage`).

## 2. Lỗi (đối chiếu ảnh dữ liệu thật và dữ liệu mẫu, 1280 và 390 px)

| # | Lỗi | Vị trí | Nguyên nhân |
|---|---|---|---|
| L1 | Nút "Lịch sử thanh toán" dính sát nhóm tab "Của tôi / Toàn CLB", trông như tab thứ ba | `BillsPage.tsx:218-221` | `Link` đặt ngay dưới `OwedCard`; khi có `Tabs` phạm vi thì hai khối chồng sát nhau, cùng màu nền `ui.button.secondarySm` |
| L2 | Không có tiêu đề trang; nút "Danh sách thu chi" bé trong thẻ, không rõ là quay lại | `MyPayments.tsx` đầu return | thẻ `ui.card` chứa `Link secondarySm` |
| L3 | Thẻ tóm tắt hai dòng chữ trơn, "Tôi cần trả 0 đ" gần như trống | cùng chỗ | khác `OwedCard`; luôn hiện kể cả khi không nợ |
| L4 | Ngày trả ISO `Đã trả 2026-11-05`, chỗ khác `31/10/2026`; khoản cũ chỉ "Đã trả" (không có `paid_date`) | `stateChip` | `paidDate` là `YYYY-MM-DD` thô, in nguyên |
| L5 | Thứ tự theo số khoản, không theo ngày trả | `queries.ts` `getMyDebts` | `ORDER BY s.bill_id DESC LIMIT 200` |
| L6 | Bố cục lệch: thẻ tóm tắt rộng hết khung, danh sách 3/5, 2/5 phải trống khi không ai nợ mình | grid `xl:grid-cols-[3fr_2fr]` | thẻ "Chưa thanh toán cho bạn" ẩn khi rỗng nhưng cột vẫn giữ |
| L7 | Ba tên cho một việc: "Lịch sử thanh toán" / "Khoản cần trả" / "Đã xong"; tab "Chưa xong" / "Đã xong" nằm trong thẻ | cả màn | đặt tên theo từng nơi |
| L8 | Bảng ba cột (`DataTable`) khác danh sách khoản (`BillRow`, nhóm theo tháng, ngày, số tiền, chip) | `MyPayments.tsx` | mã chuyển nguyên |
| L9 | Điện thoại: thẻ rời từng khoản, tab ngang với tiêu đề, khoảng trống dài ở cuối | cả màn | hai nhánh bố cục riêng (`lg:hidden` / `hidden lg:block`) |
| L10 | "Chưa thanh toán cho bạn" trỏ `/approvals?tab=unsettled` (tên tab cũ, đi qua `legacyTabTarget`) | cuối `MyPayments.tsx` | chưa đổi sang đường mới (`?tab=todo`) |

## 3. Thiết kế

### 3.1 Khung chung (L2, L7, L9)
- `PageHeader` như `BillsList` (`hidden md:flex`, cùng cỡ chữ): tiêu đề **"Thanh toán của tôi"**, bên phải nút "Tạo khoản" (ẩn với alumni, như `BillsList`). Trên điện thoại tiêu đề đã nằm ở thanh trên ("Thu/Chi"), nên không lặp.
- Quay lại: `Link` "Thu/Chi" với mũi tên trái, kiểu ghost (như các màn con khác trong repo), đặt trên tiêu đề; bỏ nút xám trong thẻ.
- Một cỡ trang `ui.page.manage` + `ui.stack`, một cột (bỏ grid 3fr/2fr: L6).

### 3.2 Tóm tắt (L3)
- Dùng chính `OwedCard` (một nguồn dữ liệu, cùng nút "Chuyển tiền" và danh sách theo người). Ở chế độ "Chưa xong" nó **là** phần tóm tắt và dẫn xuống danh sách chi tiết `PayGroups`; ở "Đã xong" nó giữ nguyên nếu còn nợ, ẩn nếu không (hành vi sẵn có của `OwedCard`).
- Bỏ thẻ hai dòng chữ; test id `portal-to-pay` và `portal-reported` chuyển sang `OwedCard` (giữ nguyên tên để e2e `money` không đổi, chỉ đổi chỗ).
- "Chưa thanh toán cho bạn" (tiền người khác nợ mình) thành thẻ **cùng kiểu** `OwedCard` (tiêu đề, chip "N người", hàng avatar + tên + số tiền), nằm dưới tóm tắt khi có, không còn cột phải (L6). Đường dẫn `?tab=todo` (L10).

### 3.3 Tab và danh sách (L7, L8)
- Hai chế độ là `ViewTabs` như `BillsList` ("Chưa xong", "Đã xong", có số đếm) trong đầu thẻ danh sách; địa chỉ `?view=` giữ.
- **Đã xong** dùng cùng khung thẻ với `/bills`: đầu thẻ có tab, ô tìm kiếm không dấu (tìm theo tên khoản, người ứng, số khoản; `foldText` có sẵn), dưới là danh sách **nhóm theo tháng của ngày trả** (`withMonthHeaders` tổng quát hoá nhận trường ngày), mỗi hàng:
  `#số: tên khoản`, "Người ứng X, dd/mm/yyyy", số tiền bên phải, chip "Đã trả dd/mm/yyyy". Một hàng cho mọi cỡ màn hình (bỏ `DataTable` và thẻ rời), `PageBar` như hiện nay (`usePaged`, `rowEstimate` một giá trị).
  Cuối thẻ: dòng tổng "N khoản, tổng X đ" như `bills-summary`.
- Hàng mở khoản như cũ (`setOpenBill`), `id="portal-bill-<id>"` giữ để cuộn và nháy khung (`?bill=`), chỉ còn một phần tử mỗi khoản nên bỏ phép tìm `portal-bill-m-` (đơn giản hoá `useEffect` deep link, giữ hành vi).
- **Chưa xong**: giữ `PayGroups` (một QR, "Đã chuyển") nhưng đặt trong khung thẻ cùng kiểu; chữ giải thích "Mỗi người ứng một lần chuyển..." thành một dòng dưới tab.

### 3.4 Ngày và thứ tự (L4, L5)
- Giao diện: `dayVN(paidDate)` (`dd/mm/yyyy`); không có `paidDate`: chip chỉ "Đã trả" (không còn lúc có lúc không trong cùng cột vì cả chip và hàng đã đổi bố cục), chữ nhạt hơn một bậc và xuống cuối nhóm.
- Máy chủ: `getMyDebts` sắp `ORDER BY s.paid_date IS NULL, s.paid_date DESC, s.bill_id DESC LIMIT 200` cho phần đã trả. Chỉ đổi thứ tự và tập 200 hàng: không đổi kiểu trả về. Rows read: cùng truy vấn, đã có chỉ mục theo `member_id`; đo rows_read trước và sau trên staging (200 hàng).
- Nhóm tháng theo ngày trả; hàng không có ngày vào nhóm "Chưa ghi ngày trả" cuối danh sách.

### 3.5 Lối vào "Đã xong" (L1), theo ảnh bạn gửi
Đặt **trong hàng chip của danh sách `/bills`** (cùng hàng "Tất cả", "Đang xử lý", "Đã xong", "Đã đóng", `ViewTabs`), tên ngắn: **"Tôi đã trả"**.
- Là chip cuối hàng, tách khỏi các chip lọc bằng một đường kẻ dọc mảnh, **không có chấm trạng thái và không có số đếm** (nó không lọc danh sách mà mở màn khác), là `Link` tới `?payment=1&view=history` (không phải `button`), có mũi tên nhỏ `ArrowUpRight` để báo là sang màn khác; truy cập: tên đầy đủ "Tôi đã trả, mở lịch sử thanh toán".
- Bỏ nút "Lịch sử thanh toán" riêng ở `BillsPage.tsx:218-221` (hết lỗi dính sát tab phạm vi). Chỉ hiện ở phạm vi "Của tôi" như nút cũ.
- Điện thoại: hàng chip ẩn (`hidden sm:flex`, các chip thành "Lọc"); lối vào nằm trong `FilterPopover` ở đầu, mục "Tôi đã trả" bằng một `Link` đầu popover, thêm liên kết ở chân `OwedCard`.
- Nhãn trong màn đích đồng bộ: nút vào "Tôi đã trả", tiêu đề trang "Thanh toán của tôi", tab "Chưa xong" / "Đã xong" (không còn "Lịch sử thanh toán" ở đâu nữa).

## 4. Việc cần làm, mỗi mục một commit (đều giữ test xanh)

1. **Ngày trả và thứ tự (L4, L5)**: `dayVN` cho chip; `getMyDebts` sắp theo ngày trả; test `api/test/` cho thứ tự (có ngày giảm dần, không ngày cuối, hoà theo số khoản) và `frontend` cho hàm định dạng chip.
2. **Khung trang (L2, L7, L9 phần khung)**: `PageHeader`, quay lại, `ui.stack`, bỏ thẻ hai dòng; chuyển `portal-to-pay`/`portal-reported` sang `OwedCard`; test e2e `money` chỉnh chỗ.
3. **Tab, danh sách "Đã xong" (L8, L9)**: `ViewTabs`, hàng chung, nhóm theo tháng, tìm kiếm, tổng; xoá `DataTable` và nhánh thẻ rời khỏi `MyPayments`; rút gọn deep link; test thuần cho nhóm tháng theo ngày trả và tìm kiếm.
4. **"Chưa xong" trong khung mới (L6, L10)**: `PayGroups` trong thẻ cùng kiểu, "Chưa thanh toán cho bạn" dạng `OwedCard`, `?tab=todo`.
5. **Lối vào "Đã xong" (L1)**: chip "Tôi đã trả" trong `ViewTabs` của `/bills`, mục trong `FilterPopover` trên điện thoại, bỏ nút cũ ở `BillsPage`; test hàng chip và axe.
6. **e2e và chụp**: spec mới `payment-history.spec.ts` (đúng thứ tự theo ngày trả, ngày `dd/mm/yyyy`, tìm kiếm không dấu, nhóm tháng, mở khoản, `?bill=` cuộn đúng hàng, khoản không ngày), axe, tràn ngang, 390 và 1280 px, sáng và tối; chụp **trước và sau** cho từng chế độ để bạn so (lưu cạnh `e2e/test-results`).

## 5. Rủi ro và kiểm tra

- Nhiều liên kết vào `?payment=1`: không đổi địa chỉ nên không vỡ; kiểm `home-hub`, `money`, `link-gone` và mọi `?bill=` (mail, thông báo).
- `MyPayments` có `useEffect` deep link phức tạp (chuyển chế độ, sang trang, cuộn, nháy): đơn giản hoá chỉ ở mục 3, có e2e giữ (`money`/`link-gone`) và thêm ca `?bill=` cho hàng ở trang 2 của "Đã xong".
- Thứ tự mới thay đổi **tập 200 hàng** khi có hơn 200 phần đã trả (lấy 200 gần nhất theo ngày trả thay vì theo số khoản): chấp nhận được, nêu trong PR.
- Bundle entry 149,5 / 150 KB: màn là chunk riêng; kiểm `tools/perf-budget.mjs`. Quy tắc giao diện: không dùng `·` hay `—`, chữ nhỏ `text-slate-600` trở lên để đạt tương phản, kit `Modal`/`DataTable`/`Select` (bỏ `DataTable` khỏi màn này **phải** sửa `one-table.test.ts` nếu nó liệt kê màn; kiểm trước).
- Triển khai: PR vào `staging`, thử ở https://staging.hbac.io.vn trên dữ liệu bản sao production; chỉ lên `main` khi bạn đồng ý.

## 6. Cần bạn quyết (có khuyến nghị)

1. **Giữ hai chế độ ở một địa chỉ** (khuyến nghị) hay gộp "Đã xong" vào `/bills` thành tab?
2. Tên trang **"Thanh toán của tôi"**: đồng ý, hay muốn tên khác (ví dụ "Tôi cần trả")?
3. Nhóm theo tháng **của ngày trả** (khuyến nghị) hay của ngày khoản?
4. Tên chip lối vào: **"Tôi đã trả"** (khuyến nghị) hay "Đã chuyển" / "Thanh toán"? "Đã xong" đã là chip của khoản tôi tạo, nên tránh tên gần nghĩa.
5. Hàng không có ngày trả: nhóm "Chưa ghi ngày trả" cuối danh sách (khuyến nghị) hay xen theo ngày khoản?
