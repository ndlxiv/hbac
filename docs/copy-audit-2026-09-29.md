# Rà câu chữ giao diện (29/09/2026), chờ duyệt cùng Plan AH

Yêu cầu: câu chữ theo chuẩn trang trọng của các nền tảng web; bỏ các câu "bình luận" (giải thích thiết
kế, kể chuyện, biện minh quy tắc), ví dụ dòng dưới ảnh đại diện "Hiện cạnh tên bạn trong bill, công việc,
điểm danh và thống kê. Chỉ bạn đổi được."

Phạm vi: mọi chuỗi hiển thị trong `frontend/src` (khoảng 2.030 chuỗi; bỏ qua test, chú thích code, dữ
liệu giả). Chưa gồm chữ đến từ `shared/contract` (tên trạng thái, tên quyền) và câu lỗi của server; Plan
AH đợt 5 xử lý phần đó. Đề xuất theo nguyên tắc của Plan AH: không bình luận, không emoji; "Không thể…",
"Vui lòng…" thay cho "…nên không … được", "rồi", "nhờ", "cứ"; một câu nói việc đã xảy ra, thêm một câu
cách khắc phục khi cần.

## A. Khoảng 20 chỗ hay gặp nhất (sửa trước)

| File:dòng | Hiện tại | Vấn đề | Đề xuất |
|---|---|---|---|
| pages/settings/AccountSettings.tsx:82 | Hiện cạnh tên bạn trong bill, công việc, điểm danh và thống kê. Chỉ bạn đổi được. | bình luận | bỏ |
| pages/settings/AccountSettings.tsx:93 | Dùng để người khác chuyển khoản & tạo mã QR cho bạn. | bình luận | bỏ (hoặc "Dùng để nhận chuyển khoản qua mã QR.") |
| pages/auth/LoginScreen.tsx:277 | Nhập mật khẩu mới hai lần; xong là vào hệ thống luôn. | suồng sã | Nhập mật khẩu mới. |
| pages/auth/LoginScreen.tsx:110 | Đã gửi mã tới email (nếu email tồn tại). Kiểm tra hộp thư. | lủng củng | Nếu email đã đăng ký, mã xác nhận đã được gửi. Vui lòng kiểm tra hộp thư. |
| pages/auth/LoginScreen.tsx:135, 156 | Đặt mật khẩu thành công! / Đã đặt mật khẩu mới! | dấu "!", 2 kiểu | Đã đặt mật khẩu mới |
| contexts/confirm.tsx:105 | Hủy | chính tả (mọi hộp thoại) | Huỷ |
| pages/portal/Portal.tsx:194 | Bạn là cựu thành viên. Bạn vẫn trả được … nhưng không tạo hoặc tham gia bill mới. | dài, giải thích | Bạn là cựu thành viên. Bạn chỉ có thể thanh toán các khoản còn nợ. |
| pages/portal/Portal.tsx:208 | **Hoàn thiện hồ sơ:** thêm số tài khoản ngân hàng để mọi người chuyển trả tiền cho bạn khi bạn ứng trước. | bình luận | Cập nhật tài khoản ngân hàng |
| pages/portal/Portal.tsx:319 | Không có khoản nợ nào 🎉 | emoji | Không có khoản nợ nào |
| pages/portal/Portal.tsx:96, 97, 289 | Đã copy nội dung / Không copy được / Copy | tiếng Anh | Đã sao chép / Không thể sao chép / Sao chép |
| pages/portal/Portal.tsx:279 | NDCK: | viết tắt | Nội dung CK: |
| pages/bills/CreateBill.tsx:367 | Người ứng tiền đã chi cho CLB. Sau khi được duyệt, Thủ quỹ chuyển khoản hoàn lại toàn bộ số tiền từ quỹ CLB. Không chia cho thành viên. | bình luận, dài | Quỹ CLB hoàn toàn bộ số tiền cho người ứng sau khi được duyệt. |
| pages/bills/CreateBill.tsx:409 | Tích người ở danh sách dưới để thêm vào bill | suồng sã ("Tích") | Chưa chọn thành viên |
| pages/bills/CreateBill.tsx:514 | Mọi người chuyển tiền vào tài khoản của người ứng tiền qua mã QR. | bình luận | bỏ |
| pages/bills/BillReview.tsx:68 | Bill chỉ được tạo sau khi bạn xác nhận. | bình luận | bỏ |
| pages/settings/MemberBulkBar.tsx:227 | Cựu thành viên không giữ vai trò nên được bỏ qua. / Vai trò mà bạn không có đủ quyền để gỡ sẽ bị từ chối, từng người. | bình luận | bỏ cả hai |
| pages/settings/RoleAssignSheet.tsx:58 | Không chọn vai trò nào = thành viên thường: vẫn tạo bill, trả nợ và duyệt khoản mình ứng tiền. | bình luận, dấu "=" | bỏ |
| NotificationBell.tsx:72 và NotificationsPage.tsx:124 | Đọc hết / Đánh dấu đã đọc tất cả | không thống nhất | Đánh dấu tất cả đã đọc (cả hai) |
| pages/logs/Logs.tsx:22, 29, 44, 110, 121, 122 | Logs / Refresh / Tìm kiếm... / by: / Action / Level | tiếng Anh, "..." | Nhật ký hệ thống / Tải lại / Tìm trong nhật ký… / Bởi: / Thao tác / Mức |
| routes/paths.ts:89, 92 | Gửi mail / Logs (menu) | thuật ngữ | Gửi email / Nhật ký |

## B. Theo từng màn hình

**Đăng nhập** (`pages/auth/LoginScreen.tsx`)

| Dòng | Hiện tại | Vấn đề | Đề xuất |
|---|---|---|---|
| 306, 359 | Đặt mật khẩu & đăng nhập | "&" | Đặt mật khẩu và đăng nhập |
| 336, 367 | Gửi lại sau ${n}s / Gửi lại mã sau ${n}s | "s", 2 kiểu | Gửi lại mã sau ${n} giây |
| 346 và 286 | Mật khẩu mới (≥ 8 ký tự) / Tối thiểu 8 ký tự | không thống nhất | Tối thiểu 8 ký tự |
| 386 | ← Về trang chủ HBAC | ký tự mũi tên | Về trang chủ |
| 302 | Hai mật khẩu chưa khớp. | khác dòng 131 | Mật khẩu xác nhận không khớp. |

**Trang Cá nhân** (`pages/portal/Portal.tsx`)

| Dòng | Hiện tại | Vấn đề | Đề xuất |
|---|---|---|---|
| 80 | Xác nhận đã chuyển khoản Bill #X? Chủ bill sẽ duyệt để hoàn tất. | "Chủ bill" là thuật ngữ mới | Xác nhận đã chuyển khoản Bill #X? |
| 89 | 'Lỗi xử lý: ' + lỗi | tiền tố thừa | chỉ hiện lỗi |
| 219 và 143 | Chưa thanh toán / Chưa trả | 2 từ trên một màn | Chưa thanh toán |
| 275 | Quét QR bằng app ngân hàng để chuyển | "app" | Quét mã QR bằng ứng dụng ngân hàng |
| 307 | Đang xử lý... | "..." | Đang xử lý… |

**Tạo bill, chi tiết bill, minh chứng** (`pages/bills/`)

| File:dòng | Hiện tại | Vấn đề | Đề xuất |
|---|---|---|---|
| CreateBill.tsx:234 | Bill đã tạo nhưng chưa tải được minh chứng: …. Mở bill để thêm lại. | dài | Đã tạo bill, chưa tải được minh chứng. Vui lòng thêm lại trong bill. |
| CreateBill.tsx:472 + BillReview.tsx:156 | Chờ duyệt trước khi có hiệu lực / Bill sẽ chờ duyệt trước khi có hiệu lực. | lặp | giữ một, ở màn xem lại |
| CreateBill.tsx:284 | Nội dung chi: tiền sân, ăn uống… | lặp nhãn trong placeholder | Ví dụ: tiền sân, ăn uống |
| BillDetailModal.tsx:179, 225; BillReview.tsx:87 | Người ứng: / Người ứng tiền / Người ứng | 3 kiểu | Người ứng tiền |
| BillDetailModal.tsx:127 | Huỷ bill #X: … N người đang trong bill này. | "bill #" chữ thường; bình luận | Huỷ Bill #X? |
| BillDetailModal.tsx:134, Approvals.tsx:83 | VD: … / VD: … sai số tiền... | "VD", "..." | Ví dụ: … |
| BillDetailModal.tsx:370 | Huỷ sửa | không chuẩn | Huỷ |
| BillDetailModal.tsx:203, 207 | Nhãn "Nội dung chi", "Ngày" không gắn với ô nhập | trợ năng | thêm `htmlFor`/`id` |
| Receipts.tsx:102 | Chỉ nhận ảnh hoặc PDF | giọng | Chỉ hỗ trợ ảnh hoặc PDF |
| schema.ts:38 | Tổng chia (Xđ) khác tổng bill (Yđ) | khoảng cách "đ" | Tổng chia (X đ) khác tổng bill (Y đ) |

**Duyệt** (`pages/approvals/`)

| File:dòng | Hiện tại | Vấn đề | Đề xuất |
|---|---|---|---|
| Approvals.tsx:73 | Duyệt & kích hoạt Bill #X? Hệ thống sẽ chia tiền và gửi thông báo. | bình luận, "&" | Duyệt Bill #X? |
| Approvals.tsx:79 | Từ chối Bill #X? Người tạo sẽ nhận email kèm lý do, và bill sẽ bị xoá khỏi danh sách chờ. | dài | Từ chối Bill #X? Người tạo sẽ nhận email kèm lý do. |
| Approvals.tsx:94, 107 | Đã duyệt & gửi thông báo! / Đã duyệt thanh toán! | "!", "&" | Đã duyệt bill / Đã duyệt thanh toán |
| Approvals.tsx:96, 109, 127 | 'Lỗi: ' + lỗi | tiền tố thừa | chỉ hiện lỗi |
| Approvals.tsx:117 | …cho bill #X? | chữ thường | Bill #X |
| Approvals.tsx:215 | Dùng khi người ta trả tiền mặt hoặc không dùng app. Bạn tự xác nhận đã nhận được tiền. | bình luận, "người ta", "app" | bỏ (hoặc "Xác nhận các khoản đã nhận ngoài hệ thống.") |
| Approvals.tsx:261 | Chỉ để theo dõi. Tiền vào tài khoản của người ứng nên chỉ họ xác nhận được. | bình luận | bỏ |
| Approvals.tsx:212 và 373 | Chưa thu trên bill của tôi / Bill bạn tạo | lẫn ngôi | Bill của tôi chưa thu / Bill của tôi |
| ReimbursementsPanel.tsx:102 | Khoản của bạn, chờ người khác hoàn | suồng sã | Chờ hoàn tiền |

**Cài đặt: tài khoản, ảnh đại diện**

| File:dòng | Hiện tại | Vấn đề | Đề xuất |
|---|---|---|---|
| AccountSettings.tsx:41, 58 | Đã lưu thông tin ngân hàng! / Đã đổi mật khẩu! | "!" | bỏ "!" |
| AccountSettings.tsx:99, 118 | VD: … | viết tắt | Ví dụ: |
| AvatarEditor.tsx:134 | Bỏ ảnh đại diện? Mọi người sẽ thấy chữ cái đầu tên bạn. | bình luận | Xoá ảnh đại diện? |
| AvatarEditor.tsx:134, 137, 264 | Bỏ ảnh / Đã bỏ ảnh đại diện | "Bỏ" | Xoá ảnh / Đã xoá ảnh đại diện |
| AvatarEditor.tsx:234 | Kéo ảnh để chọn phần hiện trong khung tròn; thu phóng bằng thanh trượt hoặc hai ngón. | dài | Kéo để căn chỉnh, dùng thanh trượt để thu phóng. |
| AvatarEditor.tsx:234 | Chọn một ảnh, rồi cắt trong khung tròn. | "rồi" | Chọn ảnh để cắt. |
| AvatarEditor.tsx:34 | Trình duyệt không vẽ được ảnh. | suồng sã | Không thể xử lý ảnh. |
| lib/image-decode.ts:12 | Trình duyệt này chưa đọc được ảnh HEIC. Hãy đổi ảnh sang JPG, hoặc tải lên từ iPhone. | dài | Trình duyệt không hỗ trợ ảnh HEIC. Vui lòng chuyển sang JPG. |
| lib/image-upload.ts:85, image-decode.ts:37 | Không chuyển được ảnh X. / Không đọc được ảnh X. | mẫu "…được" | Không thể xử lý ảnh X. / Không thể đọc ảnh X. |

**Cài đặt: thành viên** (`MembersPanel`, `MemberBulkBar`, `ImportMembersDialog`, `member-csv`, `MemberBadges`)

| File:dòng | Hiện tại | Vấn đề | Đề xuất |
|---|---|---|---|
| MembersPanel.tsx:132 / MemberBulkBar.tsx:77 | Gửi mail đặt lại mật khẩu cho …? Họ nhận một link để đặt mật khẩu mới, dùng được một lần trong 15 phút. | dài; mail/link | Gửi email đặt lại mật khẩu cho …? Liên kết có hiệu lực 15 phút, dùng một lần. |
| MembersPanel.tsx:170 | Khoá tài khoản "X"? Họ không đăng nhập được nữa, kể cả để trả nợ. Nếu họ chỉ rời CLB, dùng "Chuyển thành cựu thành viên". | dài | Khoá tài khoản "X"? Thành viên này sẽ không thể đăng nhập. |
| MemberBulkBar.tsx:114 | Khoá N tài khoản? Họ không đăng nhập được nữa, kể cả để trả nợ. | như trên | Khoá N tài khoản? Các thành viên này sẽ không thể đăng nhập. |
| MemberBulkBar.tsx:103 | …Họ mất mọi vai trò, rời mọi dự án và task chưa xong; vẫn đăng nhập được để thanh toán khoản còn dở. | dài | Chuyển N người thành cựu thành viên? Họ sẽ mất mọi vai trò và rời mọi dự án. |
| MemberBulkBar.tsx:104, 114 | Bạn không nằm trong số này. | bình luận | bỏ |
| MemberBulkBar.tsx:146 | Chuyển thành cựu TV | viết tắt | Chuyển thành cựu thành viên |
| MemberBulkBar.tsx:108, 118 | Bạn (không tự chuyển mình) / Bạn (không tự khoá mình) | suồng sã | Không áp dụng cho tài khoản của bạn |
| MemberBulkBar.tsx:251 | Xong: x/y thành công, z không được. / Đang làm x/y… | suồng sã | Hoàn tất: x/y thành công, z thất bại. / Đang xử lý x/y… |
| MemberBulkBar.tsx:75 | Không ai trong số đã chọn nhận được mail (bị khoá hoặc chưa có mail). | câu | Không có thành viên nào nhận được email (đã khoá hoặc chưa có email). |
| MemberBulkBar.tsx:74 / MembersPanel.tsx:457 / MemberBadges.tsx:7 / member-table.ts:29 | đang bị khoá / Tài khoản đang bị khoá / Bị khoá / Đã khoá | 4 kiểu | Đã khoá |
| MembersPanel.tsx:212, 208 | X đã là thành viên trở lại / Kích hoạt lại "X" thành thành viên? | suồng sã | Đã kích hoạt lại X / Kích hoạt lại thành viên "X"? |
| MembersPanel.tsx:329, 330 | Đang xếp ngược, bấm để xếp xuôi / Xếp xuôi / Xếp ngược | thuật ngữ | Tăng dần / Giảm dần |
| MembersPanel.tsx:381, 423 | Không ai khớp bộ lọc | thuật ngữ | Không có kết quả phù hợp |
| MembersPanel.tsx:477 | Không tự khoá tài khoản của mình | suồng sã | Không thể khoá tài khoản của chính bạn |
| MembersPanel.tsx:253, 465 | Thành viên & phân quyền / Phân vai trò | "&", thuật ngữ | Thành viên và phân quyền / Gán vai trò |
| ImportMembersDialog.tsx:74 | . Người mới vào gen hiện tại, chưa có vai trò. Thêm xong, họ được chọn sẵn để bạn gửi mail đặt mật khẩu. | bình luận | bỏ; giữ "File gồm 2 cột, dòng đầu là tiêu đề: …" |
| ImportMembersDialog.tsx:37 | Chỉ nhận file .csv. Trong Excel hoặc Google Sheets: Tệp → Tải xuống / Lưu thành → CSV. | dài | Chỉ hỗ trợ file .csv. |
| member-csv.ts:97–103 | Thiếu mail / Mail không hợp lệ / Trùng mail trong file / Mail đã có thành viên dùng | "mail" | Thiếu email / Email không hợp lệ / Email trùng trong file / Email đã được sử dụng (tiêu đề cột "Mail" giữ nguyên) |

**Cài đặt: vai trò, ngân hàng, email, Google, tác vụ tự động**

| File:dòng | Hiện tại | Vấn đề | Đề xuất |
|---|---|---|---|
| RolesPanel.tsx:37, 86 | …N người đang mang vai trò này sẽ mất các quyền của nó ngay lập tức. / Số người đang mang | "mang", "nó" | …N người đang giữ vai trò này sẽ mất các quyền tương ứng. / Số người giữ vai trò |
| RolesPanel.tsx:201 | Vai trò hệ thống luôn có mọi quyền, kể cả quyền thêm vào sau này. Chỉ đổi được tên và mô tả. | bình luận | Vai trò hệ thống có mọi quyền. Chỉ sửa được tên và mô tả. |
| RolesPanel.tsx:212; DocEditor.tsx:37; role-grant.ts:16 | Bạn không có quyền này nên không cấp được / Bạn thiếu quyền… | "nên…được", giọng | Bạn không có quyền này / Bạn không có quyền… |
| RolesPanel.tsx:57 | Vai trò & quyền | "&" | Vai trò và quyền |
| BanksPanel.tsx:74 | Chưa có ngân hàng nào. Thành viên sẽ không chọn được ngân hàng cho tài khoản của mình. / Không có ngân hàng nào khớp. | bình luận, thuật ngữ | Chưa có ngân hàng nào / Không có kết quả phù hợp |
| BanksPanel.tsx:168, 110 | Mã không đổi được vì tài khoản của thành viên đang trỏ tới nó. / N thành viên đang dùng, không xoá được | bình luận, "…được" | Không thể sửa mã đang được sử dụng. / Không thể xoá: N thành viên đang sử dụng |
| MailSettingsPanel.tsx:86, 87 | Đã gửi tới X. Kiểm tra hộp thư (cả mục Spam). / Hết lượt gửi trong ngày: … | câu | Đã gửi tới X. Vui lòng kiểm tra hộp thư, kể cả thư mục Spam. / Đã hết hạn mức gửi trong ngày: … |
| MailSettingsPanel.tsx:416, 173, 102 | …(có dấu cách cũng được), bấm Lưu rồi Gửi thử. / Cổng 587 chưa ổn định trên Cloudflare Workers, nên dùng 465. / Gmail gửi | suồng sã, bình luận | Dán mã 16 ký tự vào ô trên, chọn Lưu rồi Gửi thử. / Khuyến nghị dùng cổng 465. / Tài khoản Gmail |
| GooglePanel.tsx:111 | Để Gửi mail đọc danh sách và câu trả lời Google Form từ Google Sheet. | bình luận | Đọc danh sách và câu trả lời Google Form từ Google Sheet. |
| GooglePanel.tsx:120, 137 | Hệ thống chưa có CONFIG_ENCRYPTION_KEY nên chưa lưu được khoá. / Đang dùng khoá cài bằng lệnh (secret của Worker)… | kỹ thuật | Không thể lưu khoá: hệ thống chưa được cấu hình mã hoá. / Đang dùng khoá cấu hình trên máy chủ. |
| GooglePanel.tsx:168, 94 | …không hiện lại ở đâu. Tải lên xong thì xoá file trên máy. / Form tự động và "Lấy từ Sheet" sẽ ngừng… | suồng sã, dài | Khoá được mã hoá khi lưu. Nên xoá file khoá sau khi tải lên. / Gỡ kết nối? Các tính năng đọc Google Sheet sẽ ngừng hoạt động. |
| GooglePanel.tsx:129, 130, 153; FormsPanel.tsx:41, 42 | Chép email / Đã chép email / cho project. | thuật ngữ | Sao chép email / Đã sao chép / cho dự án. |
| SchedulesPanel.tsx:114, 125, 135 | Giờ Việt Nam. Hệ thống kiểm tra mỗi giờ… / Gmail gửi tối đa khoảng 500 mail mỗi ngày… / Thông báo trong app… | bình luận, "app" | Theo giờ Việt Nam. Mỗi tác vụ chạy một lần mỗi ngày. / bỏ / Thông báo trong hệ thống… |
| SettingsTab.tsx:135 | Địa chỉ website (dùng cho link trong email) | "link" | Địa chỉ website (dùng cho liên kết trong email) |

**Chuyển gen** (`pages/generations/HandoverWizard.tsx`)

| Dòng | Hiện tại | Vấn đề | Đề xuất |
|---|---|---|---|
| 139 | X sẽ được lưu trữ. Thành viên của X vẫn giữ gen gia nhập của mình. | bình luận | bỏ câu thứ hai |
| 183, 187 | …Copy thẳng từ Google Sheets cũng được. / dòng chưa đọc được (còn lại trong ô trên để sửa). | suồng sã | Mỗi dòng một người: "Họ tên, email". / dòng không hợp lệ |
| 238, 256 | Chưa có ai. Có thể bỏ qua nếu gen này không tuyển. / Mặc định mọi người ở lại. Đánh dấu người rời CLB: … | suồng sã, dài | Chưa có thành viên mới. / Đánh dấu thành viên rời CLB. Người rời CLB trở thành cựu thành viên và mất mọi vai trò. |
| 389 | …Không hoàn tác bằng một nút được. | suồng sã | Thao tác này không thể hoàn tác. |

**Công việc** (`pages/tasks/`)

| File:dòng | Hiện tại | Vấn đề | Đề xuất |
|---|---|---|---|
| TasksPage.tsx:265 | …Lưu trữ để khỏi lẫn với việc đang làm. | bình luận | bỏ câu này |
| use-task-mover.ts:13, 14 | Bạn không thuộc dự án này nên chỉ xem được. / Dự án đã lưu trữ nên chỉ xem được. | "nên…được" | Bạn không thuộc dự án này. / Dự án đã được lưu trữ. (đồng bộ với server `tasks.ts`) |
| TaskDialog.tsx:131 | Không tìm thấy task. Có thể task đã bị xoá. | thừa | Không tìm thấy task. |
| ProjectEditor.tsx:31 | …Dự án chỉ còn xem được, task và bình luận vẫn giữ nguyên. Mở lại được khi cần. | dài | Lưu trữ "X"? Dự án sẽ chuyển sang chế độ chỉ xem. |
| TaskEditor.tsx:53, 161, 189; DocEditor.tsx:79, 169, 192; TaskDialog.tsx:289; TaskBits.tsx:31 | Link… / Thêm link / Link phải bắt đầu bằng https:// | "link" | Liên kết… / Thêm liên kết / Liên kết phải bắt đầu bằng https:// |

**Sự kiện** (`pages/events/`)

| File:dòng | Hiện tại | Vấn đề | Đề xuất |
|---|---|---|---|
| CheckInPage.tsx:38 | Bạn đã check-in rồi | "rồi" | Bạn đã điểm danh |
| PresentPage.tsx:60 | Đang kết nối lại, danh sách vẫn cập nhật mỗi 5 giây | bình luận | Đang kết nối lại… |
| EventEditor.tsx:85 … | (giờ VN) | viết tắt | (giờ Việt Nam) |
| EventDetailPage.tsx:203 | Không ai khớp tên này | thuật ngữ | Không có kết quả phù hợp |

**Thông báo** (`pages/notifications/`)

| File:dòng | Hiện tại | Vấn đề | Đề xuất |
|---|---|---|---|
| AnnouncementsPanel.tsx:47 | Gửi "X" tới Y trên HBAC Hub và gửi email tới từng người? | dài | Gửi "X" tới Y, kèm email? |
| AnnouncementsPanel.tsx:67 | …Thông báo sẽ biến mất khỏi hộp thư của mọi người nhận. | câu | Thu hồi "X"? Thông báo sẽ bị xoá khỏi hộp thư của người nhận. |
| ReceiptsDialog.tsx:95 | Không có ai khớp tên này | thuật ngữ | Không có kết quả phù hợp |
| EmailProgressDialog.tsx:89 | Dừng lại | | Dừng |

**Gửi mail và form** (`pages/mail/`)

| File:dòng | Hiện tại | Vấn đề | Đề xuất |
|---|---|---|---|
| CampaignPage.tsx:201, 55 | Gửi "X" tới N người? M mail đi ngay, phần còn lại tự gửi mỗi 5 phút. / · N người còn lại tự gửi mỗi 5 phút | bình luận | Gửi "X" tới N người? / · Còn N người chờ gửi |
| campaign-checks.ts:38, 44 | Nên gửi thử cho mình trước / Hạn mức 24 giờ còn N mail: M người sau tự gửi khi có hạn mức | "mình", dài | Chưa gửi thử / Vượt hạn mức 24 giờ: M email sẽ gửi sau |
| FormsPanel.tsx:29 | Chưa kết nối Google nên chưa đọc được Google Sheet. Nhờ quản trị viên cài ở Cài đặt → Google. | "nên", "Nhờ" | Chưa kết nối Google. Vui lòng liên hệ quản trị viên (Cài đặt → Google). |
| FormsPanel.tsx:80, 108, 159 | Đã thêm form: chỉ lượt điền mới được gửi mail / …(sẽ không gửi mail cho các câu này). / Báo ban tổ chức khi có lượt điền mới (email, cách nhau bằng dấu phẩy; để trống nếu không cần) | bình luận, nhãn dài | Đã thêm form / bỏ phần ngoặc / Nhãn "Email ban tổ chức", gợi ý "Cách nhau bằng dấu phẩy" |
| FormsPanel.tsx:95, MailPage.tsx:50 | (chỉ ban quản lý thấy) | bình luận | bỏ |
| CampaignRecipients.tsx:102, 171 | Link Google Sheet (đã chia sẻ cho hệ thống) / Không có ai. | bình luận, suồng sã | Liên kết Google Sheet / Không có người nhận |
| MailPage.tsx:118 | Không có đợt gửi nào khớp. | thuật ngữ | Không có kết quả phù hợp |
| CampaignPage.tsx:210, 241; FormsPanel.tsx:143; MailPage.tsx:55, 88, 97 | Tiêu đề mail / Mẫu mail / Gửi mail / Xem trước mail | "mail" | …email |

**Bài viết và thư viện ảnh** (`pages/posts/`)

| File:dòng | Hiện tại | Vấn đề | Đề xuất |
|---|---|---|---|
| PostEditorPage.tsx:190 | Bài có thay đổi chưa lưu lên hệ thống (vẫn còn bản lưu trên máy này). Rời trang? | dài | Bài viết có thay đổi chưa lưu. Rời trang? |
| PostEditorPage.tsx:244 | Ảnh trong nội dung dán không được giữ: hãy chèn lại bằng nút ảnh. | câu | Ảnh trong nội dung dán đã bị bỏ qua. Vui lòng chèn lại. |
| PostEditorPage.tsx:486, 474, 485 | Facebook và Zalo chỉ hiện khoảng N ký tự đầu. / …(link Google Drive được tự chuyển) / Một hai câu, hiện ở thẻ tin và khi chia sẻ link | bình luận | Nên dưới N ký tự. / Hoặc dán liên kết ảnh https://… / Tóm tắt ngắn |
| PostEditorPage.tsx:565, 629, 378 | Viết nội dung ở đây, hoặc dán từ Google Docs, Word… / Bài được lưu nháp rồi tự đăng… / Chưa lưu · đã giữ trên máy lúc … | dài, "rồi" | Nhập nội dung… / Bài viết sẽ tự động đăng vào giờ đã chọn (giờ Việt Nam). / Chưa lưu · bản tạm lúc … |
| PostPreview.tsx:149, 163 | Bài hiện thế này trong trang Tin tức và ở trang chủ. / Khung hiện ra khi dán link bài lên Facebook, Zalo… | bình luận | bỏ |
| PostsAdmin.tsx:94, MediaLibrary.tsx:104 | Chưa có bài viết nào. Bấm "Viết bài mới" để bắt đầu. / Chưa có ảnh nào. Bấm "Tải ảnh lên". | bình luận | Chưa có bài viết nào / Chưa có ảnh nào |
| MediaLibrary.tsx:137, 138, 147 | Copy link ảnh / Copy link / Đang được dùng, gỡ khỏi bài trước | tiếng Anh, suồng sã | Sao chép liên kết / Không thể xoá ảnh đang được sử dụng |
| MediaLibrary.tsx:37, PostsAdmin.tsx:47, DocEditor.tsx:94 | Không khôi phục được. | "…được" | Thao tác này không thể hoàn tác. |
| DocEditor.tsx:247, DocsPage.tsx:101, DocPage.tsx:66, 97 | …hoặc bạn không được sửa tài liệu này. / Không có tài liệu nào khớp "q" / Sao chép link | câu, thuật ngữ | …hoặc bạn không có quyền sửa. / Không có kết quả phù hợp / Sao chép liên kết |

**Nội dung trang** (`pages/site-content/`)

| File:dòng | Hiện tại | Vấn đề | Đề xuất |
|---|---|---|---|
| content-helpers.ts:45 | …đã đóng đơn từ X. Hết mùa thì nên tắt. | bình luận | bỏ "Hết mùa thì nên tắt." |
| SiteContentPage.tsx:202, 94 | Đã bật đợt tuyển: trang /join và mục trên menu đã hiện / Đã lưu, trang công khai đã cập nhật | bình luận, thừa | Đã bật đợt tuyển / Đã lưu |
| SiteContentPage.tsx:417 | Chưa nhận ra link này. Dùng link YouTube (youtube.com, youtu.be) hoặc link video Facebook. | dài | Liên kết không hợp lệ. Hỗ trợ YouTube hoặc video Facebook. |
| SiteContentPage.tsx:147, 398, 408 | Icon thẻ N / Video recap / Recap HBAAC 2025 | tiếng Anh | Biểu tượng thẻ N / Video tổng kết / Tổng kết HBAAC 2025 |
| SiteContentPage.tsx:236, 334, 401, 237 | Link form… / Link đăng ký… / Link YouTube… / (giờ VN) | "link", viết tắt | Liên kết… / (giờ Việt Nam) |

**Thống kê, hồ sơ**

| File:dòng | Hiện tại | Vấn đề | Đề xuất |
|---|---|---|---|
| Dashboard.tsx:208, DebtReportModal.tsx:41, TopDebtorsChart.tsx:27 | …🎉 | emoji | bỏ emoji |
| TopDebtorsChart.tsx:25, 35 | Top nợ | tiếng Anh | Nợ nhiều nhất |
| MonthlyTrendChart.tsx:28 | Khoảng cách giữa hai cột là phần chưa thu được của tháng đó | bình luận | bỏ |
| Dashboard.tsx:107 và 132; 201; 215 | Đã thu (Tháng này) / Đã hoàn (tháng này); Nhắc bill #X; Đã tải file báo cáo (.csv) | viết hoa, chữ thường | (tháng này); Nhắc Bill #X; Đã xuất CSV |
| DebtReportModal.tsx:74 | Tải về CSV | thuật ngữ | Xuất CSV |
| ActivityPanel.tsx:150; 80, 130; ClubActivity.tsx:24 | . Chỉ bạn và ban quản lý xem được. / Task xong / task đã xong | bình luận, suồng sã | bỏ / Task hoàn thành |
| MemberProfilePage.tsx:225 | Việc đang dở, tài khoản và tài liệu của vai trò này để ở đâu, liên hệ quan trọng… | placeholder suồng sã | Công việc dang dở, tài khoản, tài liệu, liên hệ… |
| debt-csv.ts:11, EventDetailPage.tsx:112 | Ma thanh vien / Ho ten / Trang thai / TONG CONG | không dấu | Mã thành viên / Họ tên / Trạng thái / Tổng cộng (kiểm test có ghim chuỗi này) |

**Dùng chung, bố cục, trang công khai**

| File:dòng | Hiện tại | Vấn đề | Đề xuất |
|---|---|---|---|
| components/ErrorBoundary.tsx:31, 33 | Mục này gặp lỗi hiển thị / Bạn có thể chuyển sang mục khác, hoặc tải lại trang. | suồng sã | Đã xảy ra lỗi / Vui lòng tải lại trang. |
| routes/paths.ts:90, EventsPage.tsx:20 | Gen & bàn giao / Sự kiện & điểm danh | "&" | "và" (hoặc chỉ giữ "&" trong tiêu đề menu) |
| public/CompetitionPage.tsx:205, JoinPage.tsx:179–180 | …Fanpage | tiếng Anh | trang Facebook (giữ giọng quảng bá của trang công khai theo Plan AH) |

**Dấu câu chung.** Không có dấu chấm cuối ở thông báo ngắn, nhãn, trạng thái rỗng; có dấu chấm ở câu
đầy đủ. Hiện đang lẫn ("Đã từ chối bill." và "Đã huỷ bill"). Ba chỗ còn dùng "..." (Approvals.tsx:83,
Logs.tsx:44, Portal.tsx:307): đổi thành "…".

## C. Thuật ngữ anh cần chốt

1. **"bill" hay "hoá đơn"**: đề xuất giữ **bill**, luôn viết "Bill #N" (khoảng 4 chỗ đang viết "bill #").
2. **"mail" hay "email"**: Plan AH đề xuất **email**, đổi menu thành "Gửi email".
3. **"link" hay "liên kết"**: Plan AH đề xuất **liên kết** (khoảng 25 chỗ).
4. **"task" hay "công việc"**: menu ghi "Công việc", bên trong ghi "task". Chọn một cho mỗi cấp và ghi lại.
5. **"check-in" hay "điểm danh"**: hai từ cùng xuất hiện trên một màn.
6. **Người duyệt khoản trả**: "Người ứng tiền", "Người ứng", "Chủ bill", "Thủ quỹ". Đề xuất "Người ứng tiền".
7. **"Chưa trả" hay "Chưa thanh toán"**, "Đã trả" hay "Đã thanh toán".
8. **Ngôi xưng**: "bạn" cho người dùng, "của tôi" trong nhãn (như Google). Chỉ "mình" (campaign-checks.ts:38, HandoverWizard.tsx:139) và "người ta" (Approvals.tsx:215) lệch.
9. **Tài khoản bị khoá**: Bị khoá / Đã khoá / đang bị khoá. Plan AH đề xuất "Đã khoá".
10. **Sao chép**: Copy / Chép / Sao chép. Plan AH đề xuất "Sao chép".
11. **"&" hay "và"** trong tiêu đề và nút.
12. **Viết tắt**: VD / Ví dụ, giờ VN / giờ Việt Nam, NDCK, cựu TV, "s" cho giây.
13. **"Bỏ", "Xoá" hay "Gỡ"**: đề xuất "Xoá" cho xoá dữ liệu, "Gỡ" cho bỏ gán hoặc gỡ đăng, "Bỏ chọn" chỉ cho lựa chọn.
14. **Tên chức danh trên màn quản trị**: "ban quản lý", "ban tổ chức", "Thủ quỹ" có phải tên vai trò cố định không.
