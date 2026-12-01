# Hướng dẫn Setup GitHub, Viết Docs và Quy trình Thay thế OpenProject

Tài liệu này tổng hợp đầy đủ cách thiết lập GitHub cho repository **`ndlxiv/hbac`** để viết tài liệu theo mô hình mới và vận hành quy trình quản lý công việc thay thế OpenProject.

---

## 1. Đối chiếu mô hình OpenProject sang GitHub

| Trên OpenProject | Thay thế trên GitHub | Truy cập tại đâu |
|---|---|---|
| **Work Package cha** | **Issue** dùng mẫu **WP Nghiệp vụ** (`type:business-wp`) | Tab **Issues** -> **New issue** -> **WP Nghiệp vụ** |
| **Work Package con / Task** | **Sub-issue** gắn dưới WP cha, dùng mẫu **Task Kỹ thuật** (`type:task`) | Mở WP cha -> mục **Sub-issues** -> **Create sub-issue** |
| **Bug** | **Issue** dùng mẫu **Báo cáo Lỗi** (`type:bug`) | Tab **Issues** -> **New issue** -> **Báo cáo Lỗi** |
| **Danh sách WP / Board / Sprint / Gantt** | **GitHub Projects** mẫu **Team planning** (Table, Board, Roadmap) | Tab **Projects** |
| **Wiki / đặc tả nghiệp vụ** | **GitHub Wiki** | Tab **Wiki** |
| **Tài liệu kỹ thuật gắn với code** | Thư mục **`/docs`** trong repository | Tab **Code** -> thư mục `/docs` |

---

## 2. Phân tách 3 lớp: Cái gì viết ở đâu?

| Lớp | Nơi lưu | Nội dung | Ai phụ trách | Cần biết Git? |
|---|---|---|---|---|
| **Nghiệp vụ** | **GitHub Wiki** | Đặc tả tính năng, luồng nghiệp vụ, quy tắc nghiệp vụ, link design UI/UX | BA / PM / BCN | **Không** (viết trực tiếp trên web) |
| **Đầu việc & Tiến độ** | **GitHub Issues + Projects** | WP Nghiệp vụ, Task kỹ thuật, Báo cáo lỗi, Sprint, mức độ ưu tiên | PM / Dev / QA | **Không** (điền form và kéo thả trên web) |
| **Tài liệu kỹ thuật** | **Thư mục `/docs` trong repo** | Kiến trúc (`architecture.md`), cài đặt local (`setup-local.md`), đặc tả API (`api-specs.md`), quyết định đã chốt (`decisions.md`) | Dev / Tech Lead | **Có** (cập nhật cùng PR code) |

**Nguyên tắc ngắn gọn:**
- **Wiki** trả lời *"Làm cái gì và tại sao?"*.
- **`/docs`** trả lời *"Xây như thế nào và chạy ra sao?"* — luôn cập nhật đồng bộ trong cùng Pull Request với code.
- **Issues / Projects** trả lời *"Ai làm và đến đâu rồi?"* — không chép dài toàn bộ đặc tả vào Issue, chỉ tóm tắt phạm vi và gắn link Wiki.
- Khi các tài liệu khác nhau, [`docs/decisions.md`](./decisions.md) luôn là nguồn quyết định ưu tiên cao nhất của HBAC.

---

## 3. Hướng dẫn Setup GitHub từ đầu

### Phần A: Cấu trúc file cần có trong repository

```text
.github/
├── ISSUE_TEMPLATE/
│   ├── 00-business-wp.yml      # Mẫu tạo WP Nghiệp vụ, tự gắn label type:business-wp
│   ├── 01-tech-task.yml        # Mẫu tạo Task Kỹ thuật, tự gắn label type:task
│   ├── 02-bug-report.yml       # Mẫu Báo cáo Lỗi, tự gắn label type:bug
│   └── config.yml              # Tắt blank issue, hiện link tra cứu nhanh Wiki và /docs
└── pull_request_template.md    # Mẫu PR gắn Closes #<số_issue> và checklist /docs + Wiki

docs/
├── README.md                   # Mục lục tài liệu kỹ thuật
├── workflow.md                 # File hướng dẫn này
├── architecture.md             # Kiến trúc hệ thống và cơ sở dữ liệu
├── setup-local.md              # Hướng dẫn cài đặt và chạy môi trường local
├── api-specs.md                # Đặc tả API và quy trình thêm/sửa endpoint
└── wiki-templates/
    ├── _Sidebar.md             # Mẫu thanh điều hướng cho GitHub Wiki
    └── prd-template.md         # Mẫu trang đặc tả nghiệp vụ cho GitHub Wiki
```

> Lưu ý: GitHub chỉ hiển thị các mẫu trong `.github/ISSUE_TEMPLATE/` tại trang **New issue** sau khi file đã được merge vào nhánh mặc định (`main`).

### Phần B: Tạo Labels chuẩn phân loại đầu việc

Tạo 3 nhãn với màu phân biệt trong tab **Issues -> Labels**:

| Tên label | Màu đề xuất | Ý nghĩa |
|---|---|---|
| `type:business-wp` | `#5319E7` | WP Nghiệp vụ |
| `type:task` | `#1D76DB` | Task Kỹ thuật |
| `type:bug` | `#D93F0B` | Báo cáo Lỗi |

### Phần C: Bật và khởi tạo GitHub Wiki

1. Vào **Settings -> General -> Features** -> bật mục **Wikis**.
2. Vào tab **Wiki** -> bấm **Create the first page**, lưu trang `Home` để GitHub khởi tạo kho Wiki.
3. Bấm **Add a custom sidebar** ở cột phải, dán nội dung từ [`docs/wiki-templates/_Sidebar.md`](./wiki-templates/_Sidebar.md) rồi lưu.
4. Tạo các trang nền tảng khớp với thanh điều hướng:
   - `Home` — trang chủ và các link hành động nhanh
   - `Quy-Trinh-Lam-Viec` — quy trình vận hành
   - `PRD-01-Auth`, `PRD-02-Core` — các trang đặc tả nghiệp vụ mẫu
   - `Design-Figma` — bảng tổng hợp **Link design UI/UX**
   - `Business-Rules` — **Quy tắc nghiệp vụ chung**

### Phần D: Setup GitHub Projects thay thế bảng OpenProject

1. Vào tab **Projects** của repository -> chọn **Link a project -> New project**.
2. Chọn mẫu **`Team planning`** (có sẵn đủ 3 góc nhìn: **Table** xem danh sách WP cha/con, **Board** kéo thả trạng thái, **Roadmap** theo dõi lộ trình, kèm trường **Iteration / Sprint** và **Priority**).
   - Nếu team chỉ làm cuốn chiếu không chia Sprint cố định, có thể chọn **`Kanban`**.
3. Liên kết Project vừa tạo với repository **`ndlxiv/hbac`**.
4. Bật tự động đưa Issue vào bảng:
   - Trong trang Project, bấm **`...` -> Workflows -> Auto-add to project -> Edit**.
   - Chọn repository **`ndlxiv/hbac`**.
   - Nhập bộ lọc `is:issue is:open` (hoặc `is:issue label:type:business-wp,type:task,type:bug`).
   - Bấm **Save and turn on workflow**.
5. Trong cùng mục **Workflows**, bật thêm 2 quy tắc mặc định:
   - **Item closed** -> tự chuyển trạng thái sang **Done**.
   - **Item reopened** -> tự chuyển trạng thái về **Todo / In Progress**.

---

## 4. Cách viết tài liệu mới

### Cách viết tài liệu Nghiệp vụ trên GitHub Wiki (không cần biết Git)

1. Vào tab **Wiki** -> bấm **New Page**, đặt tên trang theo quy ước `PRD-<số>-<Ten-Tinh-Nang>` (ví dụ `PRD-03-Diem-Danh-QR`).
2. Copy khung từ [`docs/wiki-templates/prd-template.md`](./wiki-templates/prd-template.md) và điền 3 mục:
   - **Mục tiêu bài toán:** vấn đề cần giải quyết và đối tượng sử dụng.
   - **Luồng nghiệp vụ:** dán ảnh chụp màn hình hoặc sơ đồ luồng xử lý.
   - **Quy tắc nghiệp vụ & Ngoại lệ:** liệt kê các điều kiện bắt buộc và trường hợp biên.
3. Gắn link trang mới vào `_Sidebar` để cả team tra cứu nhanh.

**Mẹo cho người không quen Markdown:**
- Không cần thuộc cú pháp: cứ gõ chữ bình thường, dùng thanh công cụ có sẵn phía trên ô viết, kéo thả ảnh trực tiếp vào khung soạn thảo và bấm tab **Preview** để xem trước.
- Chỉ cần nhớ 4 ký hiệu cơ bản: `## Tiêu đề`, `**chữ đậm**`, `- gạch đầu dòng`, `- [ ] ô tick`.

### Cách viết và cập nhật Tài liệu Kỹ thuật trong `/docs`

- Mọi thay đổi kỹ thuật được cập nhật **ngay trong cùng nhánh và Pull Request với code**:
  - Đổi kiến trúc, luồng dữ liệu hoặc thêm bảng cơ sở dữ liệu -> sửa [`docs/architecture.md`](./architecture.md).
  - Thêm/sửa nhóm API -> cập nhật `shared/contract/src/actions.ts` và [`docs/api-specs.md`](./api-specs.md).
  - Đổi biến môi trường hoặc lệnh chạy local -> sửa [`docs/setup-local.md`](./setup-local.md).
  - Chốt quyết định lớn về sản phẩm hoặc kiến trúc -> ghi vào [`docs/decisions.md`](./decisions.md).
- Nếu cần sửa nhanh một file văn bản trong `/docs` mà không dùng Git trên máy, có thể bấm biểu tượng **Edit** (hình cây bút) trực tiếp trên giao diện web GitHub và chọn **Propose changes** để tạo PR.

---

## 5. Quy trình làm việc hằng ngày thay thế OpenProject

```text
1. Viết nghiệp vụ trên Wiki --> 2. Tạo WP Nghiệp vụ --> 3. Tách Sub-issues (Task)
                                                               |
5. Nghiệm thu & Main        <-- 4. Code + sửa /docs + PR vào staging <--+
```

### Bước 1: Viết đặc tả nghiệp vụ trên Wiki
- BA / PM / BCN tạo trang mới trên Wiki theo mục 4, đính kèm link design UI/UX và cập nhật `_Sidebar`.

### Bước 2: Tạo WP Nghiệp vụ (thay Work Package cha trên OP)
1. Bấm link **Tạo WP Nghiệp vụ từ tài liệu này** ở đầu trang Wiki, hoặc vào **Issues -> New issue -> WP Nghiệp vụ**.
2. Điền tiêu đề `[WP] ...`, dán link trang Wiki, tóm tắt phạm vi trong đợt này và kiểm tra các dòng **Tiêu chí nghiệm thu**.
3. Gán người phụ trách chính rồi bấm **Create**. Issue tự gắn label `type:business-wp` và tự nhảy vào bảng **Projects**.
4. Copy mã `#<số_issue>` vừa tạo điền ngược lại vào đầu trang Wiki để liên kết hai chiều.

### Bước 3: Chia đầu việc con và xếp Sprint (thay Child WP trên OP)
1. Mở trang WP Nghiệp vụ vừa tạo, kéo xuống mục **Sub-issues -> Create sub-issue** (hoặc tạo bằng mẫu **Task Kỹ thuật** rồi gắn vào WP cha).
2. Chọn mảng công việc (`Backend / API`, `Frontend / UI`, `Database`, `QA / Testing`, `DevOps / Infrastructure`), mô tả chi tiết cần làm và gán người thực hiện.
3. Trên bảng **Projects**, đặt **Status**, **Priority** và **Iteration / Sprint** cho WP và các task con.
4. Với thay đổi lớn trong codebase HBAC, vẫn ghi kế hoạch kỹ thuật vào `implementation-plan.md` và chờ duyệt trước khi code.

### Bước 4: Code, cập nhật `/docs` và mở Pull Request
1. Tạo nhánh từ `staging` (`feat/...`, `fix/...`, `docs/...`).
2. Code theo Task và cập nhật file liên quan trong `/docs` ngay trên nhánh đó.
3. Chạy kiểm tra ở máy (`npx tsc -b`, `npm run lint`, `npm run test`, `npm run build && npm run e2e`).
4. Mở PR vào `staging`, điền `Closes #<số_task>` (tiêu đề và mô tả tiếng Anh theo [`CONTRIBUTING.md`](../CONTRIBUTING.md)) và tick checklist `/docs` + báo BA/PM nếu có thay đổi nghiệp vụ.
5. Khi PR merge vào `staging`, task con tự đóng và tỷ lệ hoàn thành của WP cha tự tăng.

### Bước 5: Kiểm thử trên Staging, Báo lỗi và Nghiệm thu
1. Code sau khi merge vào `staging` tự động deploy lên https://staging.hbac.io.vn.
2. Nếu phát hiện lỗi, tạo issue bằng mẫu **Báo cáo Lỗi** (`type:bug`), điền môi trường, các bước tái hiện, kết quả thực tế/mong đợi và đính kèm ảnh/video/log.
3. Khi toàn bộ task con đã đóng và QA/BA tick xong **Tiêu chí nghiệm thu** trên WP cha:
   - Đóng WP Nghiệp vụ.
   - Đổi trạng thái đầu trang Wiki sang **Đã phát hành**.
   - Chủ repo mở PR `staging -> main` để deploy lên https://hbac.io.vn.

---

## 6. Checklist nhanh theo vai trò

- **BA / PM / BCN:**
  - [ ] Mọi tính năng mới đều có trang đặc tả trên Wiki trước khi mở WP.
  - [ ] Đã gắn link trang Wiki vào `_Sidebar` và gắn mã `#WP` ngược lại lên đầu trang Wiki.
  - [ ] Cập nhật lại Wiki ngay khi nghiệp vụ thay đổi trong quá trình phát triển.
- **Dev:**
  - [ ] Nhánh tạo từ `staging`, PR vào `staging` có `Closes #<số_issue>`.
  - [ ] Đã cập nhật `/docs` trong cùng PR nếu thay đổi API, cơ sở dữ liệu hoặc cấu hình.
  - [ ] Báo BA/PM nếu cần điều chỉnh đặc tả trên Wiki.
- **QA / Tester:**
  - [ ] Báo lỗi bằng mẫu **Báo cáo Lỗi** có đủ bước tái hiện, môi trường và bằng chứng.
  - [ ] Nghiệm thu theo đúng danh sách **Tiêu chí nghiệm thu** trên WP Nghiệp vụ.
