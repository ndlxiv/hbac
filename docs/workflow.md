# Quy trình Quản lý Dự án & Tài liệu

Tài liệu này tóm tắt cách thiết lập và vận hành mô hình quản lý dự án trên GitHub cho repository **`ndlxiv/hbac`**.

> Nội dung vận hành đã được đồng bộ lên trang [`Quy-Trinh-Lam-Viec`](https://github.com/ndlxiv/hbac/wiki/Quy-Trinh-Lam-Viec) trên [GitHub Wiki](https://github.com/ndlxiv/hbac/wiki).

---

## 1. Kiến trúc 3 lớp: Cái gì viết ở đâu?

| Lớp | Nơi lưu | Nội dung | Ai phụ trách | Cần biết Git? |
|---|---|---|---|---|
| **Nghiệp vụ** | **GitHub Wiki** | Đặc tả nghiệp vụ, luồng xử lý, quy tắc nghiệp vụ, link design UI/UX | BA / PM / BCN | **Không** (viết trên web) |
| **Đầu việc & Tiến độ** | **GitHub Issues + Projects** | WP Nghiệp vụ, Task kỹ thuật, Báo cáo lỗi, bảng Sprint | PM / Dev / QA | **Không** (điền form trên web) |
| **Tài liệu kỹ thuật** | **Thư mục `/docs` trong repo** | Kiến trúc (`architecture.md`), cài đặt local (`setup-local.md`), đặc tả API (`api-specs.md`), quyết định đã chốt (`decisions.md`) | Dev / Tech Lead | **Có** (cập nhật cùng PR code) |

**Nguyên tắc ngắn gọn:**
- **Wiki** trả lời *"Làm cái gì và tại sao?"*.
- **`/docs`** trả lời *"Xây như thế nào và chạy ra sao?"* — luôn đi kèm Pull Request của code.
- **Issues / Projects** trả lời *"Ai làm và đến đâu rồi?"* — không chép dài đặc tả vào Issue, chỉ tóm tắt phạm vi và gắn link Wiki.
- Khi các nguồn khác nhau, [`docs/decisions.md`](./decisions.md) luôn là nguồn quyết định ưu tiên cao nhất của HBAC.

---

## 2. Quy trình Setup 1 lần

### Đã thiết lập sẵn trong repo & GitHub
- **Issue Forms** (`.github/ISSUE_TEMPLATE/`): `00-business-wp.yml` (`type:business-wp`), `01-tech-task.yml` (`type:task`), `02-bug-report.yml` (`type:bug`), `config.yml`.
- **Pull Request Template** (`.github/pull_request_template.md`): có sẵn mục liên kết Issue (`Closes #<số_issue>`), kiểm thử và checklist đồng bộ `/docs` + Wiki.
- **Tài liệu kỹ thuật** (`docs/`): `README.md`, `architecture.md`, `setup-local.md`, `api-specs.md`, `workflow.md` và `wiki-templates/`.
- **Labels trên GitHub**: `type:business-wp`, `type:task`, `type:bug`.
- **GitHub Wiki**: đã bật và khởi tạo sẵn `Home`, `_Sidebar`, `Quy-Trinh-Lam-Viec`, `PRD-01-Auth`, `PRD-02-Core`, `Design-Figma`, `Business-Rules`.

### Bước hoàn tất trên GitHub Projects
- Vào tab **Projects**, tạo hoặc mở Project theo dõi công việc của CLB.
- Mở menu **`...` -> Workflows -> Auto-add to project -> Edit**.
- Chọn repository **`ndlxiv/hbac`**, lọc `is:issue is:open` (hoặc `is:issue label:type:business-wp,type:task,type:bug`) rồi bấm **Save and turn on workflow**.

---

## 3. Quy trình Sử dụng hằng ngày

```text
1. Viết nghiệp vụ trên Wiki --> 2. Tạo WP Nghiệp vụ --> 3. Chia Task kỹ thuật
                                                               |
5. Nghiệm thu & Main        <-- 4. Code + sửa /docs + PR vào staging <--+
```

### Bước 1: Viết đặc tả nghiệp vụ trên GitHub Wiki
1. Vào tab **Wiki**, bấm **New Page**, đặt tên theo chuẩn (ví dụ `PRD-03-Diem-Danh-QR`).
2. Copy khung từ [`docs/wiki-templates/prd-template.md`](./wiki-templates/prd-template.md) và điền đủ 3 phần:
   - Mục tiêu bài toán
   - Luồng nghiệp vụ (dán ảnh chụp hoặc sơ đồ Mermaid)
   - Quy tắc nghiệp vụ và các trường hợp ngoại lệ
3. Cập nhật link trang mới vào `_Sidebar` để cả team dễ tìm.

### Bước 2: Tạo WP Nghiệp vụ từ trang Wiki
1. Bấm nút **Tạo WP Nghiệp vụ từ tài liệu này** ngay đầu trang Wiki (mở sẵn form `00-business-wp.yml`, tự gắn label `type:business-wp`).
2. Dán link trang Wiki, mô tả ngắn phạm vi trong Sprint và kiểm tra danh sách **Tiêu chí nghiệm thu**.
3. Lấy mã `#<số_issue>` vừa tạo điền ngược lại vào đầu trang Wiki để hai chiều liên kết nhau.
4. Issue tự động xuất hiện trên bảng **Projects** qua Auto-add workflow.

### Bước 3: Chia nhỏ thành Task Kỹ thuật
1. Trong WP Nghiệp vụ, tạo các đầu việc con bằng form **Task Kỹ thuật** (`01-tech-task.yml`, tự gắn label `type:task`).
2. Chọn mảng công việc, mô tả chi tiết cần làm và gán người thực hiện.
3. Với thay đổi lớn trong codebase HBAC, vẫn ghi kế hoạch kỹ thuật vào `implementation-plan.md` và chờ duyệt trước khi code.

### Bước 4: Code và cập nhật `/docs` cùng một Pull Request
1. Tạo nhánh từ `staging` (`feat/...`, `fix/...`, `docs/...`).
2. Code theo Task và cập nhật đồng bộ tài liệu kỹ thuật trong cùng nhánh nếu có thay đổi:
   - Đổi kiến trúc / luồng dữ liệu / bảng cơ sở dữ liệu -> sửa [`docs/architecture.md`](./architecture.md).
   - Thêm hoặc đổi nhóm API -> sửa `shared/contract/src/actions.ts` và cập nhật [`docs/api-specs.md`](./api-specs.md).
   - Đổi biến môi trường / lệnh chạy máy -> sửa [`docs/setup-local.md`](./setup-local.md).
3. Chạy kiểm tra (`npx tsc -b`, `npm run lint`, `npm run test`, `npm run build && npm run e2e`).
4. Mở PR vào `staging`, điền `Closes #<số_task>` (bằng tiếng Anh theo quy ước `CONTRIBUTING.md`) và tick checklist `/docs` + báo BA/PM nếu có điều chỉnh nghiệp vụ.

### Bước 5: Kiểm thử trên Staging, Báo lỗi và Nghiệm thu
1. Sau khi PR được merge vào `staging`, hệ thống tự deploy lên https://staging.hbac.io.vn.
2. Nếu phát hiện lỗi, tạo issue bằng form **Báo cáo Lỗi** (`02-bug-report.yml`, tự gắn label `type:bug`), đính kèm ảnh/video/log và chọn mức độ nghiêm trọng.
3. Khi toàn bộ đầu việc con đã đóng và QA/BA tick xong **Tiêu chí nghiệm thu** trên WP:
   - Đóng WP Nghiệp vụ.
   - Đổi trạng thái đầu trang Wiki sang **Đã phát hành**.
   - Chủ repo mở PR `staging` -> `main` để deploy lên https://hbac.io.vn.

---

## 4. Checklist nhanh theo vai trò

- **BA / PM / BCN:**
  - [ ] Mọi tính năng mới đều có trang đặc tả trên Wiki trước khi mở WP.
  - [ ] Đã gắn link trang Wiki vào `_Sidebar` và gắn mã `#WP` ngược lại lên trang Wiki.
  - [ ] Cập nhật lại Wiki ngay khi nghiệp vụ thay đổi trong quá trình phát triển.
- **Dev:**
  - [ ] Nhánh tạo từ `staging`, PR trỏ vào `staging` có `Closes #<số_issue>`.
  - [ ] Đã cập nhật `/docs` trong cùng PR nếu thay đổi API, cơ sở dữ liệu hoặc cấu hình.
  - [ ] Báo BA/PM nếu cần chỉnh lại đặc tả trên Wiki.
- **QA / Tester:**
  - [ ] Báo lỗi bằng form Báo cáo Lỗi có đầy đủ bước tái hiện, môi trường và bằng chứng.
  - [ ] Nghiệm thu theo đúng danh sách **Tiêu chí nghiệm thu** trên WP Nghiệp vụ.
