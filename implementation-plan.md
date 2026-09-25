# Implementation Plan — Repo `hbac`: landing page công khai + CMS bài viết

> **Trạng thái:** chờ duyệt. Chưa viết dòng code nào, chưa tạo repo nào.

## Tóm tắt yêu cầu

1. Repo mới tên `hbac`, lấy dự án này làm nền
2. Deploy một bản hoàn toàn mới, clone DB
3. Landing page công khai giới thiệu CLB (tham chiếu `fintech.hust.edu.vn`)
4. Trang đăng nhập dẫn vào phần chức năng nội bộ
5. Đăng bài / cập nhật tin tức dạng bài viết

---

## 0. Ba điều đã kiểm, cần nói trước

**① Tôi deploy được không? — KHÔNG.** `wrangler whoami` báo chưa đăng nhập. Deploy cần `wrangler login` mở trình duyệt, việc đó phải là bạn. Tôi chuẩn bị sẵn toàn bộ và đưa lệnh chính xác; hoặc bạn login trước rồi tôi chạy tiếp.

**② "Clone DB" — không có nguồn để clone.** `database_id` trong `wrangler.toml` vẫn là placeholder: **dự án này chưa từng deploy lần nào**, nên không tồn tại D1 remote. Hai thứ đang tồn tại là:
- D1 **local** của tôi — toàn dữ liệu test, không đáng mang lên production
- **Google Sheet cũ** — nơi dữ liệu thật đang nằm, hệ thống Apps Script vẫn đang chạy

Nên "clone DB" thực chất là: tạo D1 mới → chạy migration → **import từ Sheet bằng `tools/migrate-sheets-to-d1.mjs`** (công cụ đã có, 12 test, có bước đối soát tổng nợ). Xem [`docs/migration.md`](docs/migration.md). Nếu ý bạn là thứ khác, nói tôi rõ.

**③ Repo `hbac` tạo được.** Token GitHub có scope `repo`.

---

## 1. Landing page — tham chiếu nói gì

`fintech.hust.edu.vn` có cấu trúc: nav (Home · Research · Application · Education · Get Involved · News · About) → hero có CTA → logo đối tác → danh sách nghiên cứu → **News & Events dạng card có ảnh + ngày** → lưới sản phẩm → khoá học → footer liên hệ.

Bản cho CLB sinh viên nên gọn hơn:

| Khối | Nội dung | Nguồn dữ liệu |
|---|---|---|
| Hero | Tên CLB, một câu định vị, CTA "Tìm hiểu" / "Đăng nhập" | tĩnh |
| Về HBAC | Giới thiệu, sứ mệnh, con số (số thành viên, năm thành lập, số hoạt động) | tĩnh + đếm từ DB |
| Hoạt động | 3–4 mảng hoạt động chính | tĩnh |
| **Tin tức & sự kiện** | 3 bài mới nhất, card có ảnh + ngày + danh mục | **DB (bảng posts)** |
| Ban điều hành | Ảnh + tên + vai trò | tĩnh (hoặc từ bảng members, xem D4) |
| Đối tác | Logo | tĩnh |
| Liên hệ + Footer | Email, địa chỉ, mạng xã hội | tĩnh |

Tài sản có sẵn: `ava.png`, `ava-white.png`, `cover.png`, `logo-text.png`, palette `brand`/`navy` — đủ để dựng mà không cần thiết kế mới.

---

## 2. Kiến trúc: công khai vs nội bộ

Hiện **toàn bộ app nằm sau đăng nhập**. Phải tách đôi:

```
CÔNG KHAI (không cần đăng nhập)
  /                     landing
  /tin-tuc              danh sách bài viết
  /tin-tuc/:slug        chi tiết bài
  /gioi-thieu           về CLB
  /dang-nhap            đăng nhập

NỘI BỘ (cần đăng nhập)  — giữ nguyên như hiện tại
  /portal /dashboard /create /approvals /settings /logs
  /quan-ly-bai-viet     ← CMS mới
```

Việc này kéo theo hai thay đổi ở tầng dưới:

- **`AppLayout` hiện tại tự render `LoginScreen` khi chưa có token.** Phải đổi: chưa đăng nhập mà vào route nội bộ thì chuyển hướng sang `/dang-nhap`, còn route công khai thì hiển thị bình thường.
- **Contract phải có nhóm action `public`** cho việc đọc bài viết — hiện chỉ có 3 action public, đều thuộc auth.

---

## 3. CMS bài viết

### Schema (migration 0004)

```sql
CREATE TABLE posts (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  slug          TEXT NOT NULL UNIQUE,
  title         TEXT NOT NULL,
  excerpt       TEXT NOT NULL DEFAULT '',
  body          TEXT NOT NULL,              -- Markdown
  cover_url     TEXT,
  category      TEXT NOT NULL DEFAULT 'tin-tuc',
  status        TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PUBLISHED')),
  published_at  TEXT,
  author_id     INTEGER NOT NULL REFERENCES members (id),
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
```

`slug` `UNIQUE` vì nó là URL công khai. `DRAFT/PUBLISHED` để soạn trước rồi mới đăng.

### Action

| Action | Auth | Ghi chú |
|---|---|---|
| `listPublishedPosts` | **public** | Có phân trang; chỉ trả `PUBLISHED` |
| `getPostBySlug` | **public** | Chỉ trả `PUBLISHED` |
| `listAllPosts` | admin | Gồm cả nháp |
| `createPost` / `updatePost` | admin | |
| `publishPost` / `unpublishPost` | admin | Tách riêng để đăng/gỡ không cần sửa nội dung |
| `deletePost` | admin | |

### Soạn thảo

Markdown + xem trước, **không** dùng rich-text editor. Lý do: rich text đưa HTML người dùng nhập thẳng vào trang công khai — phải khử XSS cho HTML tuỳ ý, việc đó khó làm đúng. Markdown thì chỉ cần render an toàn với một thư viện nhỏ và cấm HTML thô.

---

## 4. SEO và chia sẻ link — quyết định đáng cân nhắc nhất

Landing page và bài viết **sẽ được chia sẻ lên Facebook/Zalo**. App hiện là SPA thuần: crawler nhận về HTML rỗng → **thẻ preview trắng trơn, không tiêu đề không ảnh**. Với một trang tin CLB thì đó là mất mát thật.

| | Cách làm | Công | SEO / preview |
|---|---|---|---|
| **(a)** | Giữ SPA thuần | 0 | Preview trắng |
| **(b)** | Worker chèn `<meta og:*>` vào `index.html` theo slug, phần còn lại vẫn SPA | ~0,5 ngày | Preview đúng; SEO khá |
| **(c)** | SSR hẳn các trang công khai bằng Hono | ~1,5 ngày | Tốt nhất |

**Khuyến nghị (b).** Worker đã đứng trước mọi request rồi, nên tra bài viết trong D1 rồi thay mấy thẻ meta là việc nhỏ. (c) tốt hơn nhưng phải duy trì hai đường render cho cùng một nội dung — chi phí dài hạn không tương xứng ở quy mô này.

---

## 5. Lộ trình

| Bước | Việc | Công |
|---|---|---|
| 1 | Tạo repo `hbac`, chuyển code, đổi tên, dựng CI | 1h |
| 2 | Tách route công khai / nội bộ, `/dang-nhap` | 0,5 ngày |
| 3 | Migration 0004 + API bài viết + CMS admin | 1,5 ngày |
| 4 | Landing page (các khối ở mục 1) | 1,5 ngày |
| 5 | Trang tin tức + chi tiết bài + meta OG | 0,5 ngày |
| 6 | Tạo D1/KV mới, chạy migration, import từ Sheet | 0,5 ngày ⚠️ cần bạn |
| 7 | Deploy | ⚠️ **cần bạn `wrangler login`** |

**~4,5 ngày công**, chưa kể chờ quyền truy cập.

---

## 6. Quyết định cần bạn chốt

**D1 — Lịch sử git.** Repo `hbac` nên (a) **mang theo toàn bộ 138 commit** *(khuyến nghị)* hay (b) bắt đầu lại từ commit đầu tiên? (a) giữ được lý do của mọi quyết định kiến trúc — kể cả hai sự cố migration và bài học từ chúng. `.git` chỉ 4,4 MB.

**D2 — Số phận repo `hbac-finance` cũ.** Lưu trữ (archive), hay vẫn phát triển song song? Duy trì hai bản là tự chuốc lấy việc merge về sau.

**D3 — Ảnh bài viết.** (a) Dán URL ảnh có sẵn *(khuyến nghị cho bản đầu)* hay (b) upload lên **Cloudflare R2**? (b) tiện hơn cho người dùng nhưng thêm một binding, thêm quản lý dung lượng — nên làm sau khi CMS đã chạy.

**D4 — Trang "Ban điều hành".** Lấy từ bảng `members` (tự cập nhật, nhưng **lộ danh sách thành viên ra công khai**) hay khai báo tĩnh (an toàn, phải sửa tay)? *Khuyến nghị: tĩnh.* Bảng `members` chứa email và số tài khoản; không nên để bất kỳ đường nào từ nó ra trang công khai.

**D5 — Ngôn ngữ.** Chỉ tiếng Việt *(khuyến nghị)* hay song ngữ như trang tham chiếu? Song ngữ kéo theo i18n cho cả CMS (mỗi bài hai bản dịch) — chi phí gấp đôi cho nội dung.

**D6 — Tên miền.** Có domain riêng chưa? Ảnh hưởng tới `PUBLIC_APP_URL`, link trong email, và cấu hình SPF/DKIM cho mail.

---

## 7. Rủi ro

| Rủi ro | Xử lý |
|---|---|
| **Trang công khai rò rỉ dữ liệu nội bộ** | Action public **chỉ** đọc bảng `posts`. Thêm test canh: không action public nào chạm `members`/`bills`/`splits` |
| XSS qua nội dung bài viết | Markdown, cấm HTML thô, render bằng thư viện có khử |
| Import dữ liệu thật từ Sheet | Dùng công cụ đã có; đối soát tổng nợ trước/sau; Sheet giữ nguyên chỉ-đọc |
| Bot quét trang công khai làm tốn quota D1 | Cache HTTP cho danh sách/chi tiết bài; phân trang bắt buộc |
| Hệ thống cũ vẫn chạy song song | Chỉ tắt trigger Apps Script **sau khi** đối soát xong, tránh gửi nhắc nợ hai lần |

---

Chốt D1–D6 là tôi bắt đầu từ bước 1.
