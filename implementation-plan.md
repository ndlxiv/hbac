# Implementation Plan — Repo `hbac`: landing page công khai + CMS bài viết

> **Trạng thái:** ĐÃ CHỐT QUYẾT ĐỊNH, bắt đầu thi công.

## Định hướng: ba trụ

| Trụ | Nội dung | Trạng thái |
|---|---|---|
| 1 | **Quản lý thành viên** + các tính năng đi kèm, mở rộng được | Nền đã có (thành viên, phân quyền, tài chính). Hồ sơ đầy đủ / điểm danh / cơ cấu ban theo khoá là **định hướng, chưa dev** |
| 2 | **Landing page CLB** | Làm ngay |
| 3 | **Landing page cuộc thi HBAAC** tại `/hbaac` | Làm ngay, **chỉ giới thiệu** (đăng ký trỏ Google Form) |

Trụ 1 đổi cách nhìn: quản lý thành viên là lõi, tài chính là **một module** chứ không phải toàn bộ hệ thống. Nên khi thêm tính năng thành viên về sau, chúng phải nằm cạnh module tài chính chứ không nhét vào trong nó.

## Quyết định đã chốt

| # | Vấn đề | Chốt |
|---|---|---|
| 1 | "Clone DB" | **Import từ Google Sheet cũ** bằng `tools/migrate-sheets-to-d1.mjs` |
| 2 | Deploy | **Bạn chạy `npx wrangler login`**, sau đó tôi tạo D1/KV và deploy |
| 3 | Lịch sử git | **Mang toàn bộ 138 commit** |
| 4 | Repo `hbac-finance` cũ | **Giữ nguyên, phát triển song song** |
| 5 | Ngôn ngữ | **Chỉ tiếng Việt** |
| 6 | Ảnh bài viết | **Dán URL**, chưa dùng R2 |
| 7 | Ban điều hành | **Bỏ hẳn khối này** khỏi landing page |
| 8 | Tên miền | **workers.dev** trước, domain riêng sau |
| 9 | Cuộc thi HBAAC | **Chỉ giới thiệu**, nút đăng ký trỏ Google Form |
| 10 | Đường dẫn cuộc thi | **`/hbaac`** trên cùng site, dùng chung CMS |
| 11 | Tính năng thành viên mở rộng | Định hướng, **chưa dev trong đợt này** |

### Hệ quả của quyết định 4 và 8, ghi lại để không quên

**Hai repo song song** nghĩa là mọi sửa lỗi ở `hbac-finance` phải tự tay mang sang `hbac` (và ngược lại). Không có cơ chế nào tự đồng bộ. Nếu về sau thấy phiền thì archive `hbac-finance` là xong.

**`workers.dev` không cấu hình được SPF/DKIM**, nên email nhắc nợ **dễ vào Spam**. Cấu hình mail vẫn chạy, chỉ là tỉ lệ vào hộp thư chính thấp. Khi có domain riêng thì đổi `PUBLIC_APP_URL` trong `system_config` và trỏ DNS là xong — không phải sửa code.

**Bỏ khối ban điều hành** cũng loại luôn rủi ro lớn nhất tôi nêu ở mục 7: không còn bất kỳ lý do nào để một endpoint công khai chạm vào bảng `members`.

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

## 1. Hai trang tham chiếu — lấy gì, bỏ gì

### `fintech.hust.edu.vn` — trang viện nghiên cứu
Nhiều trang, nav 7 mục (Home · Research · Application · Education · Get Involved · News · About), hero có CTA, logo đối tác, danh sách công bố, **News & Events dạng card có ảnh + ngày**, lưới sản phẩm, khoá học, footer liên hệ. Quy mô một viện — với CLB sinh viên là thừa.

### `banvannghethethao.vercel.app` — CLB sinh viên Bách khoa
Gần với HBAC hơn hẳn. Đã render thật bằng trình duyệt để xem (fetch thường chỉ nhận được cái title — xem mục 4):

**Cấu trúc: một trang, điều hướng bằng neo** (`#hero`, `#events`, `#organization`, `#recruitment`), 7 section, 24 ảnh:

1. Hero — tên ban, cỡ chữ lớn kiểu poster
2. **SỰ KIỆN NỔI BẬT** — 6 sự kiện định kỳ có tên riêng, mỗi cái một card "Xem chi tiết"
3. **CƠ CẤU** — 4 mảng chuyên môn (Tổ chức · Truyền thông · Media-Design · Đối ngoại) + 7 CLB trực thuộc
4. **TUYỂN THÀNH VIÊN 2026** — mốc thời gian theo ngày (01/09 · 16/09 · 19/09), có trạng thái "Cổng đăng ký đã đóng"
5. **TIN TỨC & SỰ KIỆN** — có bộ lọc danh mục: Thông báo · Tin tức · Sự kiện
6. CTA tuyển thành viên
7. Liên hệ → Facebook

Không có đăng nhập (`hasLogin: false`) — khác HBAC, vốn cần cổng vào phần tài chính.

### Lấy gì

| Lấy | Vì sao |
|---|---|
| **Một trang + neo** thay vì nhiều trang | Đúng quy mô CLB. Sửa plan: bỏ `/gioi-thieu` riêng |
| **Mốc tuyển thành viên** | HBAC cũng tuyển theo mùa — tôi đã bỏ sót khối này ở bản plan trước |
| **Bộ lọc danh mục tin** | Khớp sẵn với cột `category` trong bảng `posts` |
| **Sự kiện định kỳ có tên riêng** | Khác với tin tức: sự kiện lặp theo năm, tin tức thì không |
| **Cơ cấu tổ chức** | HBAC cũng có ban/mảng |

### Không lấy

**Bảng màu tối tím** (`#07040d`, nhấn `#d6b9ff`, chữ League Gothic). Đẹp và hợp với ban văn nghệ, nhưng HBAC đã có bản sắc riêng — palette `brand` (xanh trời) + `navy` lấy từ logo CLB. Lý do y hệt lúc tôi không lấy MUI từ ediploma: thay bản sắc là phá thứ đang đúng.

**Bài viết mở trong modal, không có URL riêng.** Đây là điểm quan trọng nhất. Tôi đã kiểm: mở bài thì URL vẫn là `/`, và mọi đường dẫn — kể cả `/khong-ton-tai-abc` — đều trả 200 vì là SPA fallback thuần. Hệ quả: **không gửi được link tới một bài cụ thể**, và máy tìm kiếm không thấy gì. Với một trang có mục đích đăng tin thì như vậy là tự vô hiệu hoá chính mục đích đó.

HBAC nên làm khác: `/tin-tuc/:slug` là URL thật, chia sẻ được, có thẻ preview.

### Cấu trúc landing đề xuất cho HBAC

| # | Khối | Nguồn |
|---|---|---|
| 1 | Hero — tên CLB, câu định vị, CTA "Tìm hiểu" / "Đăng nhập" | tĩnh |
| 2 | Về HBAC — giới thiệu, sứ mệnh, vài con số | tĩnh |
| 3 | Hoạt động & sự kiện thường niên | tĩnh |
| 4 | Cơ cấu — các ban/mảng | tĩnh |
| 5 | **Tin tức** — 3 bài mới nhất, lọc theo danh mục | **DB** |
| 6 | Tuyển thành viên — mốc thời gian + trạng thái | tĩnh (hoặc config) |
| 7 | Đối tác · Liên hệ · Footer | tĩnh |

Tài sản sẵn có: `ava.png`, `ava-white.png`, `cover.png`, `logo-text.png` + palette `brand`/`navy`. Đủ dựng, không cần thiết kế mới.

## 2. Kiến trúc: công khai vs nội bộ

Hiện **toàn bộ app nằm sau đăng nhập**. Phải tách đôi:

```
CÔNG KHAI (không cần đăng nhập)
  /                     landing (một trang, điều hướng bằng neo #ve-hbac, #tin-tuc…)
  /tin-tuc              danh sách bài viết đầy đủ, lọc theo danh mục
  /tin-tuc/:slug        chi tiết bài — URL THẬT, chia sẻ được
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

Landing page và bài viết **sẽ được chia sẻ lên Facebook/Zalo**. App hiện là SPA thuần: crawler nhận về HTML rỗng → **thẻ preview trắng trơn, không tiêu đề không ảnh**.

Không phải lo hão: `banvannghethethao.vercel.app` đang dính đúng lỗi này. Khi tôi fetch bằng công cụ đọc trang thông thường, thứ duy nhất lấy được là `<title>` — toàn bộ 6.000 ký tự nội dung chỉ xuất hiện sau khi JavaScript chạy. Facebook crawler cũng thấy đúng như vậy.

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
