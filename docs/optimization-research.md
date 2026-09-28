# Nghiên cứu tối ưu HBAC, từng tính năng (29/09/2026)

Hai nguồn: **khảo sát code** (đo bản build, đọc từng đường truy vấn) và **repo mã nguồn mở của các
dự án lớn** có cùng bài toán. Mỗi đề xuất ghi rõ học từ đâu, áp vào chỗ nào, tốn bao nhiêu công.
Công sức: XS dưới 1 giờ, S nửa ngày, M 1–2 ngày, L hơn thế.

Giới hạn gói Free của Cloudflare định hướng mọi lựa chọn dưới đây:
- **Workers**: 10 ms CPU mỗi lượt, 50 subrequest.
- **D1**: 50 truy vấn mỗi lượt, 5 triệu dòng đọc/ngày; số dòng đọc tính theo dòng bị quét, nên có index là tiết kiệm được.
- **KV**: 1.000 lượt ghi/ngày.
- **Nguồn**: [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [D1 limits](https://developers.cloudflare.com/d1/platform/limits/), [KV limits](https://developers.cloudflare.com/kv/platform/limits/).

## 1. Đã làm: Gửi mail (Plan AD, trên staging)

| | Trước | Sau | Học từ |
|---|---|---|---|
| Kết nối SMTP | mở mới cho **mỗi** mail (TLS + đăng nhập, khoảng 1 giây) | **một** kết nối cho cả loạt, rớt thì mở lại 1 lần | [listmonk smtppool](https://github.com/knadh/smtppool) |
| Đọc cấu hình mail | 2 truy vấn + giải mã mật khẩu mỗi mail | 1 lần mỗi loạt | |
| Dựng Markdown | mỗi người nhận 1 lần | mỗi đợt 1 lần, mỗi người chỉ điền giá trị | Ghost render newsletter 1 lần mỗi batch |
| Bấm Gửi | chờ 15 mail xong mới trả lời | trả lời ngay (khoảng 0,3–0,5 s), gửi chạy nền | [Documenso jobs](https://github.com/documenso/documenso/blob/main/ARCHITECTURE.md) |
| 300 người | khoảng 75 phút (20 mail/5 phút) | khoảng 40 phút (20 ngay + 40 mail/5 phút) | |
| Gửi trùng khi bấm và cron chạy cùng lúc | có thể | không: mỗi lượt "nhận" dòng bằng `UPDATE … RETURNING` | hàng đợi `SKIP LOCKED` của listmonk |
| Vượt hạn mức Gmail | chờ Gmail từ chối | tự đếm 24 giờ, dừng ở 450 (`MAIL_DAILY_BUDGET`) | [listmonk sliding window](https://github.com/knadh/listmonk/blob/master/internal/manager/manager.go), [useSend #455](https://github.com/usesend/useSend/issues/455) |
| Cấu hình hỏng | đốt cả danh sách thành "lỗi" | 5 lỗi liên tiếp thì tự tạm dừng | listmonk `MaxSendErrors` |
| Chống vào Spam | chỉ HTML | HTML + bản chữ thường | [Ghost #30776](https://github.com/TryGhost/Ghost/pull/30776) |

Cùng lượt: thông báo gửi kèm email, nhắc nợ, bản tổng hợp duyệt và thư mời gen mới cũng dùng chung một
kết nối cho cả loạt.

## 2. Đề xuất theo từng tính năng

### Trang công khai (landing, tin tức, bài viết)
Đây là chỗ người ngoài thấy đầu tiên và Google chấm điểm.

1. **Lưu tạm ở biên cho các GET công khai** (`/api/public/*`, trang có meta tag, ảnh `/api/public/media/*`).
   - **Hiện tại:** không có `Cache-Control`. Mỗi lượt xem trang chủ tốn 3 truy vấn D1; mỗi lượt xem bài, `seo.ts` lại tra slug.
   - **Cách làm:** dùng Cache API (`caches.default`, middleware [`cache()` của Hono](https://hono.dev/docs/middleware/builtin/cache)), 60 giây cho dữ liệu, mãi mãi cho ảnh (khoá theo nội dung).
   - Không đọc thêm bảng nào, nên vẫn đúng rule public-surface. **Công: S. Tác động: cao.**
2. **Gửi kèm dữ liệu đầu trang vào HTML.**
   - **Hiện tại:** thứ tự tải là HTML, rồi 139 KB JS, rồi mới gọi API, rồi mới vẽ trang.
   - **Cách làm:** `seo.ts` vốn đã truy vấn `posts`, nên gắn luôn JSON (bài viết, trang tin đầu) vào `<script type="application/json">` và nạp sẵn cho React Query. Cách này giống Next.js / Remix.
   - **Công: M. Tác động: cao** (LCP ở `docs/performance.md` là 4,1 s).
3. **Ảnh bìa đúng cỡ.**
   - **Hiện tại:** thẻ tin hiện 640×360 nhưng tải ảnh 1600 px (ví dụ ảnh 414 KB).
   - **Cách làm:** lúc tải lên, trình duyệt làm thêm bản 640 px; thẻ tin dùng `srcset`.
   - Có thể dùng [Image transformations](https://developers.cloudflare.com/images/pricing/) (5.000 ảnh/tháng miễn phí) nhưng không cần. **Công: S. Tác động: cao** trên `/news`.
4. **Tự host font.**
   - **Hiện tại:** Plus Jakarta Sans 5 độ đậm từ Google Fonts, thêm 2 lần DNS/TLS trước khi vẽ.
   - **Cách làm:** chép file woff2 (subset latin + vietnamese) vào `/assets` và bỏ bớt độ đậm không dùng. **Công: S.**
5. **Bỏ gói `icons` chung.**
   - **Hiện tại:** `vite.config.ts:30` gom cả lucide vào một chunk (11,2 KB gz) mà trang công khai nào cũng tải trước.
   - **Cách làm:** bỏ luật đó để icon đi theo trang dùng nó, tiết kiệm khoảng 7–8 KB gz ở lần vào đầu.
   - Việc này cũng gỡ áp lực cho ngân sách entry (đang 136,2/137 KB). **Công: XS.**

### Đăng nhập và mọi lời gọi API
6. **Gộp 2 truy vấn xác thực làm 1 lượt.**
   - **Hiện tại:** `requireSession` (`api/src/domain/auth.ts:52`) đọc member rồi mới đọc vai trò và quyền: 2 lượt đi về D1, lặp ở **mọi** request, kể cả các lượt hỏi định kỳ (poll).
   - **Cách làm:** gộp vào một `db.batch` (đã có memberId trong token) và chỉ lấy đúng cột cần. **Công: S. Tác động: trung bình–cao.**

### Thông báo và các lượt hỏi định kỳ (poll)
7. **Hỏi "có gì mới không" trước khi tải cả gói.**
   - **Hiện tại:** `getPendingCounts` 60 giây một lần, mỗi lần 3 lượt đi về D1.
   - **Cách làm:** thêm tham số `since` (id thông báo mới nhất). Nếu không có gì mới, server trả một dòng, giống `task_board.rev` đang làm cho bảng công việc.
   - Học từ [Discourse MessageBus](https://github.com/discourse/message_bus) (backlog theo id tăng dần, tab nền chuyển sang 60 giây). **Công: S–M.**
8. **Lệch nhịp ngẫu nhiên ±20%** cho các lượt poll 15 và 60 giây, để nhiều tab không cùng dồn vào Worker.
   - Học từ [Mastodon streaming.js](https://github.com/mastodon/mastodon/blob/main/app/javascript/mastodon/actions/streaming.js) (`20000 + random(20000)`). **Công: XS.**
9. Tính năng đã tốt, **giữ nguyên**: React Query đã tự dừng poll khi tab ẩn, và đã tắt tải lại khi quay lại tab.

### Công việc (Kanban)
10. **Thẻ trên bảng không mang phần mô tả.**
    - **Hiện tại:** mỗi lần bảng đổi (`rev` là chung cho mọi dự án), cả bảng tải lại gồm mô tả, link và số bình luận của tới 1.000 việc, kể cả dự án đã lưu trữ (`api/src/db/tasks.ts:61`).
    - **Cách làm:** bỏ mô tả khỏi thẻ (`getTask` đã có), bỏ dự án lưu trữ trừ khi mở, và cho `useTask` dùng chung `rev`. **Công: S.**
    - [Plane](https://github.com/makeplane/plane/pull/5859) chép cả SQLite xuống trình duyệt, nhưng vì họ có 10.000 việc. Ở quy mô CLB, **không cần**.

### Sự kiện và điểm danh QR
11. **Trang chi tiết sự kiện nghe kênh trực tiếp thay vì poll.**
    - **Hiện tại:** `getEvent` 5 giây một lần, 5 truy vấn và dựng lại cả danh sách thành viên.
    - **Cách làm:** trang này dùng luôn Durable Object `EventLive` đã có (màn chiếu đang dùng), poll chỉ để dự phòng. **Công: M.**
12. **Màn chiếu không ghi D1 mỗi nhịp.**
    - **Hiện tại:** `presentEvent` ghi "lần cuối thấy" 5–15 giây một lần suốt buổi.
    - **Cách làm:** giữ thông tin đó trong Durable Object, hoặc chỉ ghi khi mã sắp hết 30 giây. **Công: S.**

### Tạo bill
13. **Bỏ zod.**
    - **Hiện tại:** khoảng 75% chunk `CreateBill` (17,6 KB gz) là zod, chỉ để kiểm 5 trường; chunk này lại được tải sẵn cho mọi thành viên.
    - **Cách làm:** thay bằng một hàm kiểm tra thuần. `react-hook-form` và `@hookform/resolvers` không còn dùng, xoá luôn. **Công: S.**
14. **Chọn người gọn hơn** (Plan AC, đang chờ duyệt).
    - Ở 75 người không cần thư viện tìm mờ: `foldText` (bỏ dấu, có xử lý "đ") và khớp theo đầu từ là đủ.
    - Nếu muốn chịu gõ sai một chữ thì dùng [uFuzzy](https://github.com/leeoniya/uFuzzy) (7,5 KB).

### Thống kê
15. **Chạy song song các truy vấn điểm danh.**
    - **Hiện tại:** `eventsSince` (`api/src/domain/activity.ts:111`) chờ từng tệp khán giả rồi từng nhóm 90 id, lần lượt.
    - **Cách làm:** gom vào một `db.batch`. **Công: S.**
16. Thêm index `bills(paid_by_member_id, status)`: cột này có trong 7 điều kiện WHERE. **Công: XS.**

### Bài viết
17. **Xem trước không vẽ lại mỗi phím gõ.**
    - **Hiện tại:** `PostEditorPage` dựng lại cả Markdown mỗi phím, kể cả khi tab xem trước đang ẩn trên điện thoại.
    - **Cách làm:** dùng `useDeferredValue` và không gắn khung xem trước khi đang ở tab Soạn. **Công: XS.**
18. Danh sách bài ở trang quản lý không gửi `body` (200 bài): `getPostForEdit` đã có riêng. **Công: XS.**

### Gửi mail (phần còn lại)
19. **Form tự động chỉ đọc dòng mới.**
    - **Hiện tại:** mỗi 5 phút tải lại cả Sheet.
    - **Cách làm:** đọc dòng tiêu đề và các dòng từ `last_row + 1`. **Công: S.**
20. **`emailAnnouncement` đọc đúng 1 thông báo.**
    - **Hiện tại:** mỗi vòng 15 mail đọc 100 thông báo kèm 4 phép đếm để tìm 1 cái.
    - **Công: XS.**
21. **Nút hủy đăng ký một chạm** (`List-Unsubscribe`, [RFC 8058](https://postmarkapp.com/blog/list-unsubscribe-header)).
    - Gmail và Yahoo đòi với người gửi số lượng lớn.
    - Cần một endpoint POST công khai, tức là **mở thêm một đường ghi không cần đăng nhập**, trái rule public-surface số 7.
    - **Cần anh quyết**; ở quy mô dưới 300 mail một đợt thì chưa bắt buộc.

## 3. Đã cân nhắc và **không nên làm** lúc này

| Ý tưởng | Vì sao không |
|---|---|
| Tìm kiếm FTS5 cho Tài liệu | D1 có FTS5, nhưng bảng ảo làm **`wrangler d1 export` hỏng** ([workers-sdk#9519](https://github.com/cloudflare/workers-sdk/issues/9519)). Quy trình sao lưu trước migration dựa vào export. Với vài chục tài liệu, `LIKE` trên `search_text` đủ nhanh. |
| Workers Cache (ra 07/2026) | Bật lên thì cả file tĩnh cũng tính vào 100k request/ngày của gói Free. Dùng Cache API (mục 1) thay thế. |
| SSE cho thông báo | Durable Object giữ SSE **không ngủ được**, nên bị tính phí theo thời gian. Nếu cần đẩy tức thì, dùng WebSocket ngủ đông như `EventLive`. |
| Cloudflare Queues cho mail | Chỉ giữ tin 24 giờ, ngắn hơn một lần Gmail tạm khoá. Hàng đợi D1 hiện tại hợp hơn. |
| Ảo hoá danh sách dài (TanStack Virtual) | Danh sách lớn nhất khoảng 200 dòng. Plane dùng vì họ có 10.000 việc. |
| Read replication D1 | Miễn phí nhưng mọi request phải mang bookmark. Lợi ích tuỳ vị trí primary, nên đo độ trễ từ Việt Nam trước. |

## 4. Thứ tự đề xuất (Plan AE, chờ duyệt)

1. **Nhanh, rủi ro thấp (XS–S):**
   - bỏ gói `icons` (5), lệch nhịp poll (8), xem trước bài viết (17), `body` ngoài danh sách bài (18);
   - `emailAnnouncement` (20), index bills (16), bỏ zod (13).
2. **Tác động lớn cho người ngoài (S–M):** Cache API cho trang công khai (1), ảnh bìa đúng cỡ (3), tự host font (4).
3. **Server nhẹ hơn cho mọi thành viên (S):**
   - gộp truy vấn xác thực (6), `since` cho thông báo (7);
   - thẻ Kanban (10), màn chiếu không ghi D1 (12), Thống kê chạy song song (15), Sheet chỉ đọc dòng mới (19).
4. **Lớn hơn (M), sau cùng:** dữ liệu đầu trang trong HTML (2), trang sự kiện nghe kênh trực tiếp (11).

Mỗi bước: đo trước và sau bằng `npm run budget` và `docs/performance.md`, lên staging, rồi anh quyết lên production.
