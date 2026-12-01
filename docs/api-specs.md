# Đặc tả API (API Specs)

## 1. Tổng quan

Toàn bộ API của hệ thống HBAC được định nghĩa tập trung theo mô hình **Contract-First** tại [`shared/contract/src/actions.ts`](../shared/contract/src/actions.ts). Cả client phía frontend và bảng route phía Cloudflare Worker (Hono) đều được sinh tự động từ file hợp đồng này — không duy trì bảng route thủ công ở hai nơi.

Quy tắc bắt buộc khi thay đổi API: xem [`.agents/rules/api-contract.md`](../.agents/rules/api-contract.md) và [`.agents/rules/public-surface.md`](../.agents/rules/public-surface.md).

## 2. Cấu trúc hợp đồng & Kiến trúc tầng

```text
shared/contract/src/
├── actions.ts          # Khai báo toàn bộ actions: method, path, args, auth + ApiSignatures
├── permissions.ts      # Danh mục quyền RBAC cố định
├── errors.ts           # Mã lỗi chuẩn giữa API và Frontend
├── time.ts             # Chuẩn hoá thời gian giờ Việt Nam (UTC+7)
└── types/              # Domain types dùng chung

api/src/
├── index.ts            # Đăng ký route từ ACTIONS, middleware xác thực & error boundary
├── routes/handlers.ts  # Handler tương ứng từng action (được test khớp 1-1 với ACTIONS)
├── domain/             # Nghiệp vụ thuần (rbac, bills, members, events, tasks, docs, mail...)
└── db/                 # Tầng truy vấn D1 (nơi duy nhất chứa SQL)
```

## 3. Xác thực & Phân quyền (Auth & RBAC)

- **Token:** Stateless HMAC-SHA256 gửi qua header `Authorization: Bearer <token>` (không truyền token trong body hay query).
- **Mức truy cập (`auth`):**
  - `'public'`: Chỉ đúng 6 action công khai (4 action xác thực + 2 action đọc bài viết đã xuất bản). Test sẽ fail nếu tự ý thêm action public mới.
  - `'session'`: Yêu cầu đã đăng nhập; handler nhận sẵn đối tượng `member` đã nạp vai trò và quyền mới nhất từ D1.
  - `<permission>`: Quyền cụ thể từ `shared/contract/src/permissions.ts` (ví dụ `bills.approve`, `members.manage`, `posts.manage`). Router tự động trả `403` nếu thiếu quyền.
- **Phạm vi theo bản ghi:** Quyền phụ thuộc từng bản ghi (ví dụ chỉ người ứng tiền mới xác nhận nhận tiền, quyền sửa tài liệu/dự án) được kiểm tra trực tiếp trong handler và trả danh sách hành động hợp lệ từ server.

## 4. Nhóm Endpoint chính

Danh sách chi tiết từng endpoint (method, path, kiểu input/output) nằm trực tiếp trong [`shared/contract/src/actions.ts`](../shared/contract/src/actions.ts), tổ chức theo các nhóm:

| Nhóm | Mô tả chính | Mức truy cập tiêu biểu |
|---|---|---|
| **Auth & Public** | Đăng nhập, OTP/đặt lại mật khẩu, đọc bài viết công khai | `public` |
| **Account & Session** | Hồ sơ cá nhân, đổi mật khẩu, ảnh đại diện, ngân hàng nhận tiền | `session` |
| **Bills & Approvals** | Tạo/sửa/duyệt/huỷ/xoá khoản thu chi, xác nhận thanh toán, hoàn quỹ, hoá đơn, hàng đợi mail | `session` / `bills.approve` / `fund.pay` / `bills.delete` |
| **Members, Gen & Roles** | Quản lý thành viên, nhập CSV, chuyển gen, cựu thành viên, phân quyền RBAC, Ban (Teams) | `session` / `members.manage` / `roles.manage` / `teams.manage` |
| **Notifications & Announcements** | Hộp thư thông báo cá nhân, gửi thông báo nội bộ | `session` / quyền thông báo |
| **Events & Check-in** | Sự kiện, điểm danh QR, thống kê tham dự | `session` / quyền sự kiện |
| **Projects & Tasks** | Bảng Kanban dự án, công việc, bình luận | `session` (phân quyền theo dự án) |
| **Documents** | Kho tài liệu nội bộ thành viên (không công khai) | `session` (kiểm tra `docAccess`) |
| **Articles (CMS)** | Quản lý bài viết tin tức công khai | `posts.manage` |
| **Mail Campaigns & Operations** | Gửi mail theo danh sách, mẫu mail, báo cáo, cài đặt hệ thống, nhật ký | `mail.campaigns` / `reports.view` / `logs.view` (admin-only) |

## 5. Chi tiết quy trình thêm hoặc sửa Endpoint

1. Khai báo action mới (`method`, `path`, `args`, `auth`) trong `ACTIONS` tại `shared/contract/src/actions.ts`.
   - Tham số đường dẫn (`:id`, `:slug`, ...) **bắt buộc** đứng đầu mảng `args` theo đúng thứ tự.
   - Không được trùng cặp `(method, path)` với action đã có.
2. Thêm chữ ký kiểu tương ứng trong `ApiSignatures`.
3. Cài đặt handler tại `api/src/routes/handlers.ts`.
4. Chạy `npm run build -w @hbac/contract`, `npx tsc -b`, và `npm run test` để xác nhận `api/test/contract.test.ts` vượt qua kiểm tra khớp 1-1.
5. Cập nhật tài liệu này và thông báo cập nhật Wiki nếu thay đổi luồng nghiệp vụ.
