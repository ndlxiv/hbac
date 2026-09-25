# Implementation Plan — Nội dung trang công khai sửa được trên web

> **Trạng thái:** ĐÃ HOÀN THÀNH (25/09/2026) trên branch `feat/site-content`, kiểm thử bằng Playwright trên `wrangler dev`. Chưa deploy.
> Đã chốt: gán `site.manage` cho Ban truyền thông; seed đợt tuyển ở trạng thái tắt.

## Vấn đề

Mọi thông tin trên landing page và trang HBAAC đều là hằng số trong code
(`STATS`, `ACTIVITIES`, `SEASON`, `OPEN`, `STEPS`, `HBAAC`, `TIMELINE`,
`PRIZES`, `FAQ`), nên đổi một chữ cũng phải sửa code và deploy.

Tiến độ tuyển gen phụ thuộc hai cờ `done` và `OPEN` do người sửa code bật tay.
Ngày lại không kèm năm, nên trang không tự biết hôm nay đang ở bước nào. Quá
hạn mà chưa ai deploy lại thì trang vẫn báo đang nhận đơn.

## Mục tiêu

1. **Sửa nội dung ngay trên web**, không cần deploy, dành cho người có quyền mới `site.manage`.
2. **Tiến độ chạy theo thời gian thực** (giờ Việt Nam): trang tự biết mốc nào
   đã qua, mốc nào đang diễn ra, và tự mở hoặc đóng nút đăng ký theo ngày.
3. **Công tắc bật/tắt đợt tuyển gen.** Mỗi năm chỉ có một đợt. Ngoài mùa tuyển,
   tắt công tắc thì mục "Tuyển thành viên" và link của nó trên menu biến mất khỏi
   landing page, thay vì hiện một lịch đã cũ.

## Phạm vi nội dung sửa được

| Mục | Trường |
|---|---|
| **Giới thiệu** | 3 con số, mỗi số gồm giá trị và nhãn (vd "120+ Thành viên") |
| **Hoạt động** | Danh sách thẻ: tiêu đề, mô tả, icon chọn từ bộ có sẵn |
| **Tuyển thành viên** | **Bật/tắt**, mùa (năm), đoạn giới thiệu, link form, thời điểm mở và đóng đơn, danh sách mốc (tên và ngày giờ) |
| **HBAAC** | Mùa, khẩu hiệu, link đăng ký, thời điểm mở và đóng đăng ký, lịch trình (tên, mô tả, ngày), giải thưởng (hạng và giá trị), FAQ (câu hỏi và trả lời) |

Những thứ sau vẫn nằm trong code:
- Bố cục và màu sắc.
- Đoạn văn "HBAC là gì?".
- Link mạng xã hội và email, vì vừa chốt xong và hiếm khi đổi.
- Số hạng giải thưởng tối đa là 3, vì mỗi hạng có màu riêng.

## Thiết kế

### Dữ liệu — `api/migrations/0008_site_content.sql`

```sql
CREATE TABLE site_content (
  section     TEXT PRIMARY KEY CHECK (section IN ('about', 'activities', 'recruitment', 'competition')),
  data        TEXT NOT NULL,        -- JSON, đã validate trước khi ghi
  updated_by  INTEGER REFERENCES members (id),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
```

Migration **seed đúng nội dung đang hiển thị**, nên sau khi deploy trang trông y
như cũ. Riêng đợt tuyển được seed ở trạng thái **tắt**, vì theo lịch hiện tại
đợt 2026 đã kết thúc.

Thêm quyền `site.manage` vào danh mục. Vai trò Quản trị viên tự động có quyền
này. Migration gán luôn cho **Ban truyền thông**, vì họ đang quản lý bài viết;
điểm này cần bạn xác nhận (xem cuối file).

### Tiến độ theo thời gian thực

Mỗi mốc lưu ngày giờ đầy đủ theo giờ Việt Nam, ví dụ `2026-09-16T23:59`. Một
hàm thuần `timelineState(steps, now)` gắn cho mỗi mốc một trạng thái: đã xong,
đang diễn ra hoặc sắp tới. Mốc "đang diễn ra" là mốc gần nhất đã tới mà mốc kế
tiếp chưa tới.

Trạng thái nút đăng ký tính từ `opensAt` và `closesAt`:

| Lúc khách mở trang | Hiển thị |
|---|---|
| Trước `opensAt` | "Mở đơn từ 01/09" (nút tắt) |
| Trong khoảng | **"Đăng ký ngay"** → link form |
| Sau `closesAt` | "Cổng đăng ký đã đóng" |

Trạng thái được tính trong trình duyệt ngay khi khách mở trang, và tính lại mỗi
phút nếu khách để trang mở. Hàm luôn quy về giờ Việt Nam nên không lệch theo múi
giờ trên máy khách. Có test riêng cho ranh giới nửa đêm và cho máy đặt múi giờ
khác.

Khi công tắc đợt tuyển **tắt**, toàn bộ mục và anchor "Tuyển thành viên" trên
header bị ẩn. Khi **bật**, mục hiện ra và trạng thái tính theo ngày như trên.

### API

| Action | Auth | Ghi chú |
|---|---|---|
| `getSiteContent` — `GET /public/site-content` | **public** | Trả cả 4 mục trong một lần gọi |
| `updateSiteContent(section, data)` — `PATCH /site-content/:section` | `site.manage` | Validate đầy đủ, ghi log ai sửa gì |

**Thay đổi có chủ đích ở ranh giới công khai:** số action public tăng từ 5 lên
6. Test đang khẳng định đầy đủ danh sách action public sẽ được sửa theo, và
`.claude/rules/public-surface.md` được cập nhật. Các biện pháp giữ ranh giới:

- Endpoint công khai chỉ đọc bảng `site_content`, trong một file riêng
  `domain/site-content.ts`.
- Test mới: file đó không được nhắc tới `members`, `bills`, `splits`, `email`
  hay cột ngân hàng. Tên người sửa lần cuối chỉ trả qua endpoint quản trị, không
  bao giờ qua endpoint công khai.
- Server validate:
  - độ dài từng trường;
  - số dòng tối đa (vd FAQ ≤ 20);
  - link bắt buộc là `https://`;
  - ngày hợp lệ, `closesAt` phải sau `opensAt`;
  - icon phải thuộc bộ có sẵn.

  Nội dung là text thuần và luôn render như text, không bao giờ như HTML.

### Frontend

- **Trang công khai:** các section đọc nội dung qua `usePublicSiteContent()`,
  đặt trong `public-queries.ts` nên không cần đăng nhập.
  - Lúc đang tải thì hiện khung xương (skeleton).
  - Nếu API lỗi thì dùng nội dung mặc định đóng gói sẵn, để trang không bao giờ
    trống.
- **Màn quản trị mới "Nội dung trang"** (`/noi-dung`; mục menu chỉ hiện với
  người có quyền `site.manage`):
  - 4 tab ứng với 4 mục, mỗi tab một form. Có thể thêm, xoá, đổi thứ tự dòng;
    ngày giờ chọn bằng ô `datetime-local`.
  - Tab Tuyển thành viên có **công tắc bật/tắt ở đầu tab** kèm dòng trạng thái
    hiện tại, ví dụ "Đang nhận đơn · còn 3 ngày".
  - Nút "Xem trang" mở landing page ở tab mới.
- Các hằng số trong code không bị xoá mà chuyển thành **giá trị mặc định** dùng
  chung ở contract.

## Test

- **Unit:**
  - `timelineState` và trạng thái nút theo ngày: trước, trong, sau, đúng ranh
    giới, múi giờ khác.
  - Validate từng mục, test mọi trường hợp bị từ chối.
  - Contract có đúng 6 action public.
  - `site-content.ts` không chạm bảng thành viên hay tài chính.
- **Playwright trên `wrangler dev`:**
  - Tài khoản có `site.manage` sửa số liệu, hoạt động và FAQ; khách vãng lai
    thấy thay đổi ngay mà không cần deploy.
  - Tắt đợt tuyển thì mục và anchor biến mất; bật lại thì hiện ra.
  - Chỉnh `opensAt`/`closesAt` quanh thời điểm hiện tại để thấy nút đi qua đủ ba
    trạng thái.
  - Thành viên không có quyền không thấy menu, gọi API bị trả 403.
  - Kiểm tra giao diện mobile và chế độ tối.

## Tài liệu

- `docs/decisions.md`: thêm mục "Nội dung trang công khai lưu trong D1".
- `public-surface.md`: ghi action public thứ 6.
- `STATUS.md`: bỏ bảng "chữ mẫu", thay bằng hướng dẫn sửa nội dung trên web.
- `CLAUDE.md`: cập nhật số action.

## Cần bạn chốt

1. **Gán `site.manage` cho Ban truyền thông luôn** (khuyến nghị), hay chỉ để
   Quản trị viên có quyền này rồi bạn tự gán sau?
2. **Seed đợt tuyển ở trạng thái tắt** (khuyến nghị, vì theo lịch hiện tại đợt
   2026 đã kết thúc), hay bật?
