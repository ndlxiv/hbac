# Quy trình Quản lý Dự án & Tài liệu (GitHub Workflow)

Tài liệu này tóm tắt toàn bộ cách thiết lập và vận hành mô hình quản lý dự án **Docs-as-Code + GitHub Wiki + Issue Forms + Projects** (tương đương OpenProject) cho repository **`ndlxiv/hbac`**.

> Có thể copy trực tiếp nội dung file này sang trang `Quy-Trinh-Lam-Viec` trên [GitHub Wiki](https://github.com/ndlxiv/hbac/wiki) để toàn team tra cứu.

---

## 1. Kiến trúc 3 lớp: Cái gì viết ở đâu?

| Lớp | Nơi lưu | Nội dung | Ai phụ trách | Cần biết Git? |
|---|---|---|---|---|
| **Nghiệp vụ & Sản phẩm** | **GitHub Wiki** | PRD, User Flow, Business Rules, link Figma, hướng dẫn BCN | BA / PM / BCN | **Không** (viết trên web) |
| **Đầu việc & Tiến độ** | **GitHub Issues + Projects** | WP Nghiệp vụ (Epic), Task kỹ thuật (Sub-issues), Bug Report, bảng Sprint | PM / Dev / QA | **Không** (điền form trên web) |
| **Tài liệu kỹ thuật** | **Thư mục `/docs` trong repo** | Kiến trúc (`architecture.md`), cài đặt local (`setup-local.md`), API (`api-specs.md`), quyết định đã chốt (`decisions.md`) | Dev / Tech Lead | **Có** (cập nhật cùng PR code) |

**Nguyên tắc ngắn gọn:**
- **Wiki** trả lời *"Làm cái gì & Tại sao?"* (What & Why).
- **`/docs`** trả lời *"Xây như thế nào & Chạy ra sao?"* (How) — luôn đi kèm Pull Request của code.
- **Issues / Projects** trả lời *"Ai làm & Đến đâu rồi?"* (Who & When) — không chép dài đặc tả vào Issue, chỉ tóm tắt phạm vi và gắn link Wiki.
- Khi các nguồn khác nhau, [`docs/decisions.md`](./decisions.md) luôn là nguồn quyết định ưu tiên cao nhất của HBAC.

---

## 2. Quy trình Setup (chỉ làm 1 lần)

### Đã thiết lập sẵn trong repo & GitHub
- **Issue Forms** (`.github/ISSUE_TEMPLATE/`):
  - `00-business-wp.yml` — WP Nghiệp vụ (`type:business-wp`)
  - `01-tech-task.yml` — Task Kỹ thuật (`type:task`)
  - `02-bug-report.yml` — Báo cáo Lỗi (`type:bug`)
  - `config.yml` — tắt blank issues, hiện link tra cứu nhanh tới Wiki và `/docs`
- **Pull Request Template** (`.github/pull_request_template.md`): có sẵn mục liên kết Issue (`Closes #<số_issue>`), kiểm thử và checklist đồng bộ `/docs` + Wiki.
- **Khung Docs-as-Code** (`docs/`): `README.md`, `architecture.md`, `setup-local.md`, `api-specs.md`, `workflow.md` và `wiki-templates/` (`_Sidebar.md`, `prd-template.md`).
- **Labels trên GitHub**: `type:business-wp`, `type:task`, `type:bug`.
- **GitHub Wiki**: đã bật (`has_wiki = true`).

### 3 bước hoàn tất trên giao diện web GitHub
1. **Đưa template lên nhánh mặc định (`main`):**
   - Merge PR setup vào `staging`, sau đó mở PR `staging` → `main` và merge.
   - *Lưu ý:* GitHub chỉ hiển thị các mẫu Issue Forms mới ở trang **New Issue** sau khi file `.github/ISSUE_TEMPLATE/` đã có trên nhánh `main`.
2. **Khởi tạo Wiki:**
   - Vào tab **Wiki** → bấm **Create the first page** để tạo trang `Home`.
   - Bấm **Add a custom sidebar** → dán nội dung từ [`docs/wiki-templates/_Sidebar.md`](./wiki-templates/_Sidebar.md) → lưu.
   - (Tuỳ chọn) Tạo trang `Quy-Trinh-Lam-Viec` và dán nội dung file này vào.
3. **Bật Auto-add trong GitHub Projects:**
   - Vào tab **Projects** → tạo hoặc mở Project theo dõi công việc của CLB.
   - Mở menu **`...` → Workflows → Auto-add to project** → bấm **Edit**.
   - Chọn repository **`ndlxiv/hbac`**, lọc `is:issue is:open` (hoặc `is:issue label:type:business-wp,type:task,type:bug`) → bấm **Save and turn on workflow**.

---

## 3. Quy trình Sử dụng hằng ngày (5 bước)

```text
1. Viết PRD trên Wiki  ──►  2. Tạo WP Nghiệp vụ  ──►  3. Chia Sub-issues (Task)
                                                               │
5. Nghiệm thu & Main  ◄──  4. Code + sửa /docs + PR vào staging ◄──┘
```

### Bước 1 — Viết đặc tả nghiệp vụ trên GitHub Wiki (BA / PM / BCN)
1. Vào tab **Wiki** → bấm **New Page**, đặt tên theo chuẩn (ví dụ `PRD-03-Diem-Danh-QR`).
2. Copy khung từ [`docs/wiki-templates/prd-template.md`](./wiki-templates/prd-template.md) và điền đủ 3 phần:
   - Mục tiêu bài toán
   - Luồng nghiệp vụ (User Flow — dán ảnh chụp hoặc sơ đồ Mermaid)
   - Quy tắc nghiệp vụ & ngoại lệ (Business Rules & Edge Cases)
3. Cập nhật link trang mới vào `_Sidebar` để cả team dễ tìm.

> **Mẹo cho người không quen Markdown:** Chỉ cần gõ chữ bình thường hoặc bấm các nút trên thanh công cụ (in đậm, tiêu đề, danh sách, chèn link), kéo thả ảnh trực tiếp vào khung viết và bấm tab **Preview** để xem trước. Chỉ cần nhớ 4 ký hiệu cơ bản: `## Tiêu đề`, `**in đậm**`, `- gạch đầu dòng`, `- [ ] ô tick`.

### Bước 2 — Tạo WP Nghiệp vụ từ trang Wiki (BA / PM)
1. Bấm nút **➕ Tạo WP Nghiệp vụ từ tài liệu này** ngay đầu trang Wiki (mở sẵn form `00-business-wp.yml`, tự gắn label `type:business-wp`).
2. Dán link trang Wiki, mô tả ngắn phạm vi trong Sprint và kiểm tra danh sách **Tiêu chí nghiệm thu (Acceptance Criteria)**.
3. Lấy mã `#<số_issue>` vừa tạo điền ngược lại vào đầu trang Wiki → hai chiều đã liên kết.
4. Issue tự động xuất hiện trên bảng **Projects** (nhờ Auto-add workflow).

### Bước 3 — Chia nhỏ thành Task Kỹ thuật (Dev / Tech Lead)
1. Trong WP Nghiệp vụ, tạo các **Sub-issues** bằng form **Task Kỹ thuật** (`01-tech-task.yml`, tự gắn label `type:task`).
2. Chọn mảng công việc (`Backend / API`, `Frontend / UI`, `Database`, `QA / Testing`, `DevOps / Infrastructure`), mô tả chi tiết cần làm và gán người thực hiện.
3. Với thay đổi lớn trong codebase HBAC, vẫn ghi kế hoạch kỹ thuật vào `implementation-plan.md` và chờ duyệt trước khi code.

### Bước 4 — Code & Cập nhật `/docs` cùng một Pull Request (Dev)
1. Tạo nhánh từ `staging` (`feat/...`, `fix/...`, `docs/...`).
2. Code theo Task và cập nhật đồng bộ tài liệu kỹ thuật trong cùng nhánh nếu có thay đổi:
   - Đổi kiến trúc / luồng dữ liệu / bảng DB → sửa [`docs/architecture.md`](./architecture.md).
   - Thêm hoặc đổi nhóm API → sửa `shared/contract/src/actions.ts` và cập nhật [`docs/api-specs.md`](./api-specs.md).
   - Đổi biến môi trường / lệnh chạy máy → sửa [`docs/setup-local.md`](./setup-local.md).
3. Chạy kiểm tra (`npx tsc -b`, `npm run lint`, `npm run test`, `npm run build && npm run e2e`).
4. Mở PR vào `staging`, điền `Closes #<số_task>` (bằng tiếng Anh theo quy ước `CONTRIBUTING.md`) và tick checklist `/docs` + báo BA/PM nếu có điều chỉnh nghiệp vụ.

### Bước 5 — Kiểm thử trên Staging, Báo lỗi & Nghiệm thu (QA / BA / Chủ repo)
1. Sau khi PR được merge vào `staging`, hệ thống tự deploy lên `https://staging.hbac.io.vn`.
2. Nếu phát hiện lỗi, tạo issue bằng form **Báo cáo Lỗi** (`02-bug-report.yml`, tự gắn label `type:bug`), đính kèm ảnh/video/log và gắn mức độ nghiêm trọng.
3. Khi toàn bộ Sub-issues đã đóng và QA/BA tick xong **Acceptance Criteria** trên WP:
   - Đóng WP Nghiệp vụ.
   - Đổi trạng thái đầu trang Wiki sang **Đã phát hành**.
   - Chủ repo mở PR `staging` → `main` để deploy lên `https://hbac.io.vn`.

---

## 4. Checklist nhanh theo vai trò

- **BA / PM / BCN:**
  - [ ] Mọi tính năng mới đều có trang PRD trên Wiki trước khi mở WP.
  - [ ] Đã gắn link trang Wiki vào `_Sidebar` và gắn mã `#WP` ngược lại lên trang Wiki.
  - [ ] Cập nhật lại Wiki ngay khi nghiệp vụ thay đổi trong quá trình dev.
- **Dev:**
  - [ ] Nhánh tạo từ `staging`, PR trỏ vào `staging` có `Closes #<số_issue>`.
  - [ ] Đã cập nhật `/docs` trong cùng PR nếu thay đổi API, DB hoặc cấu hình.
  - [ ] Báo BA/PM nếu cần chỉnh lại đặc tả trên Wiki.
- **QA / Tester:**
  - [ ] Báo lỗi bằng form Bug Report có đầy đủ bước tái hiện, môi trường và bằng chứng.
  - [ ] Nghiệm thu theo đúng danh sách **Acceptance Criteria** trên WP Nghiệp vụ.
