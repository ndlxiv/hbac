# Redesign desktop full-width — Cá nhân / Tạo bill / Thống kê (design spec)

- **Ngày:** 2026-06-15
- **Trạng thái:** Layout đã được người dùng duyệt qua visual companion; chờ viết plan triển khai
- **Phạm vi:** **Chỉ frontend `index.html`** — UI-only, **không đụng `Code.gs`/backend**, **không thêm endpoint**
- **Nguyên tắc tối thượng:** không để role nào nhìn thấy thông tin ngoài quyền → **giữ nguyên 100% cơ chế phân quyền hiện có**

## 1. Bối cảnh & mục tiêu

Trên desktop, 3 màn bị giới hạn hẹp (`max-w-4xl`/`max-w-5xl`) nằm trong shell `max-w-6xl` cạnh sidebar → dư nhiều khoảng trắng hai bên, bố cục lệch. Yêu cầu: **desktop tràn full bề ngang, sắp xếp lại vị trí cho cân đối**; **mobile giữ nguyên** (bottom nav, 1 cột).

## 2. Ma trận phân quyền hiển thị (bất biến — KHÔNG được phá)

| Màn (Tab) | Thành viên | Admin | Ghi chú dữ liệu |
|---|---|---|---|
| Cá nhân (`PORTAL`) | ✅ | ✅ | Chỉ nợ của chính mình (`getMyDebts`) |
| Tạo bill (`CREATE`) | ✅ | ✅ | Danh sách thành viên (tên, để chia) + "Bill bạn tạo" = của chính mình (`getMyCreatedBills`); ô "Gửi email" **chỉ admin** |
| Thống kê (`DASHBOARD`) | ❌ | ✅ | Số liệu toàn quỹ + tên/nợ mọi người → **admin-only** |
| Duyệt (`APPROVALS`) | ✅ (chỉ thanh toán cho bill **của mình**) | ✅ (bill mới + **mọi** thanh toán) | Thành viên: `getPendingPaymentsForOwner` (chỉ bill mình làm chủ). Admin: `getPendingBills` + `getAllPendingPayments`. |
| Cài đặt (`SETTINGS`) | ✅ | ✅ | Hồ sơ cá nhân cho cả 2; mục cấu hình/thành viên đã gate theo `isAdmin` |
| Logs (`LOGS`) | ❌ | ✅ | **admin-only** |

**Cập nhật quyết định (chủ bill duyệt thanh toán):** chủ bill là người duy nhất xác nhận được tiền đã về tài khoản, nên phải duyệt được thanh toán cho bill của mình. → Thêm `APPROVALS` vào `MEMBER_TABS` và làm component `Approvals` **role-aware**: thành viên chỉ thấy "Thanh toán chờ bạn duyệt" cho bill mình làm chủ, ẩn phần duyệt bill mới, **không** gọi `getPendingBills`/`getAllPendingPayments` (admin-only) → không lộ bill người khác. `reviewPayment` vẫn khoá theo chủ bill ở server.

**Lớp chặn phải giữ nguyên:** `renderContent` redirect non-admin truy cập tab cấm (Thống kê/Logs) về `PORTAL`; mọi `isAdmin` guard nội bộ. Thống kê chỉ admin render được nên hiển thị tên/nợ người khác trong đó là **hợp lệ**.

## 3. Thống kê (`Dashboard`) — admin-only, full-width

- Khung: `max-w-5xl` → **full-width** (bỏ giới hạn; dùng padding của shell, ví dụ `w-full`).
- **Hàng số liệu: 4 thẻ** trên 1 hàng (desktop `xl:grid-cols-4`, mobile giữ `grid-cols-2`):
  1. Tổng nợ — `data.stats.totalDebt`
  2. Quá hạn — `data.stats.overdueCount`
  3. Đã thu (tháng) — `data.stats.paidAmount`
  4. **Người còn nợ (MỚI)** — `topDebtors.length` (suy từ `data.byMember`, **không cần backend**)
- **Khu dưới (full-width, 2 cột tỉ lệ ~7:5, `lg:grid-cols-...`):**
  - **Top nợ → biểu đồ thanh ngang**: mỗi dòng = tên + thanh tỉ lệ (`width = totalDebt / max(totalDebt) * 100%`) + số tiền. Dữ liệu `topDebtors` (đã có). Thanh dùng gradient `brand`.
  - **Cần nhắc nhở**: danh sách `data.overdueDebts` như hiện tại; để trong **box cao cố định, cuộn bên trong** nếu dài.
- Header (tiêu đề + nút refresh) giữ nguyên, trải full.

## 4. Tạo bill (`CreateBill`) — full-width 3 cột

- Khung: `max-w-4xl` → **full-width**.
- Note "chờ admin duyệt" (chỉ thành viên) giữ nguyên, trải full phía trên.
- **Lưới 3 cột trên desktop** (`lg:grid-cols-3` hoặc tỉ lệ; mobile xếp dọc theo thứ tự A→B→C):
  - **Cột A — Thông tin bill:** Nội dung · (Số tiền | Ngày) · Người ứng tiền · (admin) ô "Gửi email" — **giữ `{isAdmin && …}`**.
  - **Cột B — Thành viên & chia tiền:** toggle Chia đều/Tùy chỉnh · ô tìm · Chọn tất cả · **danh sách trong box cao cố định, cuộn bên trong** (giữ `overflow-y-auto`, set chiều cao cố định trên desktop).
  - **Cột C — Rail phải (sticky trên desktop):** ô preview "Mỗi người trả / Đã chia" · nút **"Xác nhận tạo Bill"** · danh sách **"Bill bạn tạo"** (chuyển từ dưới form lên cột phải; dữ liệu `getMyCreatedBills` = của chính mình).
- Mobile: 1 cột, thứ tự Thông tin → Thành viên → (preview + nút) → Bill bạn tạo. Nút tạo full-width trên mobile.

## 5. Cá nhân (`Portal`) — full-width, bỏ duyệt thanh toán

- Khung: `max-w-4xl` → **full-width**.
- **BỎ panel "Khoản chờ bạn duyệt" khỏi màn Cá nhân**: gỡ state `ownerPending`, lời gọi `api.getPendingPaymentsForOwner`, `handleReview`, `reviewingKey`, và JSX panel tương ứng khỏi `Portal`. → `loadDebts` chỉ còn `api.getMyDebts(token)`.
  - **Chức năng KHÔNG mất:** việc chủ bill duyệt thanh toán **chuyển sang Tab Duyệt** (xem mục cập nhật ở §2). Thành viên-chủ-bill duyệt ở đó qua `getPendingPaymentsForOwner` + `reviewPayment`. Giữ màn Cá nhân gọn theo yêu cầu.
- **Bỏ chấm báo nav Cá nhân:** `badgeFor(PORTAL)` trả `0` (xoá nhánh `ownerPending`). Dot của Tab Duyệt (admin) giữ nguyên.
- **Tối ưu phụ (UI-only):** chỉ fetch `getPendingCounts` khi `isAdmin` (vì chỉ dot Duyệt dùng đến) — giảm call thừa cho thành viên, siết tách bạch role. Không bắt buộc nhưng nên làm.
- **Hero → banner ngang full-width:** hồ sơ (lời chào, tên, chip role + email) bên trái; **3 số liệu** bên phải: Tổng nợ · Chưa trả · **Quá hạn (MỚI)** (đếm client-side: số `debts` có `daysOverdue > overdueThreshold`). Mobile: hero xếp dọc như cũ.
- Tabs Chưa thanh toán / Lịch sử: giữ nguyên.
- **Lưới nợ:** full-width, `lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4` (tối đa 4 cột màn rất rộng). Mỗi thẻ nợ giữ nguyên nội dung (QR + NDCK + nút xác nhận).

## 6. Bất biến / không làm (YAGNI)

- **Không** sửa backend `Code.gs`, không thêm/sửa endpoint, không đổi schema.
- **Không** đổi `MEMBER_TABS`, `visibleNav`, `renderContent`, các `isAdmin` guard, hay `PasswordGate`.
- **Không** đụng Tab Duyệt, Cài đặt, Logs, Login (ngoài phạm vi).
- **Mobile giữ nguyên** ở cả 3 màn (chỉ thêm breakpoint desktop).
- Giữ convention: theme sáng/tối (mọi surface có `dark:`), palette `brand`/`navy`, `useToast`/`useConfirm`, loading **theo từng hành động**.

## 7. Kiểm thử (local, theo CLAUDE.md)

1. **Babel transform** inline `<script type="text/babel">` bằng `@babel/standalone` → không lỗi cú pháp (tránh blank page).
2. **Playwright** trên local server (`test/local-server.js`):
   - Chụp **390 / 820 / 1440 px**, **cả 2 theme**, cho 3 màn.
   - **Đăng nhập THÀNH VIÊN:** xác nhận **không** thấy tab Thống kê/Duyệt/Logs trên sidebar & mobile nav; truy cập thẳng (nếu có cách) bị redirect về Cá nhân; Cá nhân **không** còn "Khoản chờ bạn duyệt" và **không** có chấm báo; Tạo bill 3 cột, "Bill bạn tạo" ở cột phải.
   - **Đăng nhập ADMIN:** Thống kê full-width 4 thẻ + biểu đồ thanh Top nợ; Tab Duyệt vẫn duyệt được thanh toán; dot Duyệt còn hoạt động.
   - 0 console error.
3. Diff chỉ ở `index.html`.

## 8. Triển khai

- Frontend-only → sau khi merge: `vercel --prod`. Không cần redeploy Apps Script.
