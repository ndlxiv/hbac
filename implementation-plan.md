# Implementation Plans

- **Plan A:** Đường dẫn tiếng Anh (ĐÃ HOÀN THÀNH 26/09/2026)
- **Plan B:** Nhúng video recap vào trang HBAAC (ĐÃ DUYỆT: YouTube + Facebook, một video)

---

# Plan A: Đường dẫn tiếng Anh, đầy đủ cho mọi trang

> **Trạng thái:** ĐÃ DUYỆT 26/09/2026. Branch `feat/english-paths`.
> Đã chốt: trang chủ giữ `/`; cuộc thi giữ `/hbaac`; đổi anchor sang tiếng Anh;
> bộ lọc tin tức lên URL bằng tên tiếng Anh.

## Đổi gì

| Trang | Hiện tại | Mới |
|---|---|---|
| Trang chủ | `/` | `/` (giữ) |
| Tin tức | `/tin-tuc` | `/news` |
| Bài viết | `/tin-tuc/:slug` | `/news/:slug` |
| Cuộc thi | `/hbaac` | `/hbaac` (giữ) |
| Đăng nhập | `/dang-nhap` | `/login` |
| Cá nhân | `/portal` | `/portal` (giữ) |
| Thống kê | `/dashboard` | `/dashboard` (giữ) |
| Tạo bill | `/create` | `/create-bill` |
| Duyệt | `/approvals` | `/approvals` (giữ) |
| Thông báo | `/thong-bao` | `/notifications` |
| Bài viết (quản trị) | `/bai-viet` | `/posts` |
| Nội dung trang | `/noi-dung` | `/site-content` |
| Cài đặt | `/settings` | `/settings` (giữ) |
| Nhật ký | `/logs` | `/logs` (giữ) |

API (`/api/...`) không đổi.

## Không làm hỏng link cũ

Link cũ đang nằm ở nhiều nơi không sửa được: bài đã chia sẻ lên Facebook/Zalo,
email nhắc nợ đã gửi, thông báo trong hộp thư, bookmark.

1. **Worker trả 301 từ đường dẫn cũ sang mới**, giữ nguyên query
   (`/tin-tuc/abc?x=1` → `/news/abc?x=1`). Dùng 301 để Google và Facebook cập
   nhật link đã lưu. Bảng đối chiếu cũ → mới nằm ở một chỗ duy nhất, có test.
2. **Link trong thông báo đã lưu ở D1** được đổi bằng migration `0009`
   (`/thong-bao` → `/notifications`); code mới chỉ tạo link mới.
3. **Email:** link trong mẫu email chuyển sang dạng mới (`/portal?bill=12`,
   `/approvals`). Link dạng cũ `#/portal?bill=12` trong email đã gửi vẫn chạy
   như hiện nay.
4. **SEO:** `seo.ts` nhận đường dẫn mới cho `<title>`, `og:` và `canonical`.
   Chuyển hướng 301 giúp preview link cũ trên Facebook vẫn đúng.

## Test

- **Unit:** bảng chuyển hướng (mọi đường dẫn cũ ra đúng đường dẫn mới, giữ
  query, không lặp vô hạn); `seo.ts` với đường dẫn mới; link trong thông báo và
  email dùng đường dẫn mới.
- **Playwright:** đi qua mọi trang bằng đường dẫn mới; mở từng đường dẫn cũ và
  kiểm tra được 301 tới đúng trang; bấm thông báo cũ trong hộp thư vẫn tới
  đúng chỗ; `og:url` trỏ đường dẫn mới.

## Cần bạn chốt

1. **Trang chủ:** `/home` là địa chỉ chính và `/` tự chuyển sang `/home`, đúng ý
   bạn chứ? (Thông thường trang chủ nằm ở `/`; để `/home` thì link gốc của site
   sẽ luôn nhảy thêm một bước.)
2. **Trang cuộc thi:** `/competition` hay giữ tên riêng `/hbaac`?
3. **Anchor trên trang chủ** (phần sau dấu `#` khi bấm menu): hiện là
   `#ve-hbac`, `#hoat-dong`, `#tin-tuc`, `#tuyen-thanh-vien`, `#lien-he`. Đổi
   luôn thành `#about`, `#activities`, `#news`, `#join`, `#contact` không?
4. **Bộ lọc tin tức:** `/news?category=tin-tuc` đổi thành
   `?category=news | announcements | events` không?

---

# Plan B: Nhúng video recap vào trang HBAAC

> **Trạng thái:** CHỜ DUYỆT. Chưa sửa dòng code nào.
> Branch: `feat/hbaac-recap-video` (mở khi plan được duyệt).

## Vấn đề

Trang `/hbaac` chưa có chỗ hiện video. Hiện tại cũng **không thể** nhúng video
vào đâu: CSP của site không khai báo `frame-src`, nên mọi iframe (YouTube,
Facebook…) đều bị trình duyệt chặn mà không báo lỗi. Đây chính là kiểu lỗi đã
từng làm ảnh bìa bài viết không hiện.

## Mục tiêu

Người có quyền `site.manage` dán link video recap ở tab **HBAAC** của màn Nội
dung trang, và trang `/hbaac` hiện video đó. Không cần sửa code hay deploy.

## Không tự lưu video

Video recap thường nặng vài trăm MB. Upload qua Worker bị giới hạn khoảng
100 MB mỗi request, còn stream video từ R2 thì tốn băng thông và không có
chất lượng tự điều chỉnh theo mạng. Vì vậy video để trên nền tảng video (YouTube,
Facebook…), trang chỉ **nhúng** lại.

## Thiết kế

### Dữ liệu

Thêm vào `CompetitionContent` một danh sách tối đa 6 mục (ví dụ recap từng mùa):

```ts
recapVideos: { title: string; url: string }[]   // "Recap HBAAC 2025", link dán vào
```

Mục mới có giá trị mặc định là danh sách rỗng, nên dữ liệu đã lưu không cần
migration. Danh sách rỗng thì mục video ẩn khỏi trang.

### Server: chỉ nhận link từ nền tảng đã khai báo

Hàm thuần `parseVideoUrl(url)` nhận các dạng link người ta hay copy, rồi chuẩn
hoá về `{ provider, id }`:

| Nền tảng | Dạng link nhận |
|---|---|
| YouTube | `youtube.com/watch?v=…`, `youtu.be/…`, `youtube.com/shorts/…`, `youtube.com/live/…` |
| Facebook | `facebook.com/<trang>/videos/…`, `facebook.com/watch?v=…`, `fb.watch/…` |

Link khác bị từ chối kèm lời giải thích. Trang **tự dựng URL nhúng** từ
`provider` và `id`, không bao giờ nhúng thẳng chuỗi người dùng dán vào, nên
không thể biến ô này thành đường nhúng một trang tuỳ ý.

### CSP

Thêm đúng các nguồn cần thiết vào `frontend/index.html`:

```
frame-src https://www.youtube-nocookie.com https://www.facebook.com
```

- YouTube dùng domain `youtube-nocookie.com`: không đặt cookie theo dõi khách
  cho tới khi họ bấm phát.
- Iframe chạy trong origin của YouTube hoặc Facebook, không đọc được gì của
  site, và `script-src` vẫn giữ nguyên.

### Hiển thị trên `/hbaac`

- Mục **"Nhìn lại các mùa"**, đặt giữa phần giải thưởng và FAQ.
- Video đầu tiên hiện lớn, các video sau xếp dạng lưới.
- **Chỉ nạp iframe khi khách bấm phát:** trước đó chỉ hiện ảnh thumbnail và
  nút ▶. Trang không phải tải trình phát nặng khoảng 1 MB của YouTube cho mỗi
  video, và không gọi sang nền tảng khác khi khách chưa bấm. Facebook không có
  thumbnail công khai nên dùng khung màu thương hiệu kèm tiêu đề.
- Tỷ lệ 16:9 (Shorts là 9:16), co giãn theo màn hình điện thoại.

### Editor (tab HBAAC)

- Danh sách "Video recap": mỗi dòng gồm tiêu đề và link, đổi được thứ tự và xoá
  được, giống các danh sách khác.
- Dán link xong hiện ngay thumbnail xem trước. Link không hợp lệ thì báo lỗi
  tại chỗ, trước khi bấm Lưu.

## Test

- **Unit:** `parseVideoUrl` với từng dạng link hợp lệ và các link phải bị từ
  chối (`javascript:`, domain khác, domain giả kiểu `youtube.com.evil.xyz`,
  `http`); validate `recapVideos` (tối đa 6, tiêu đề bắt buộc); CSP phải có
  đúng các nguồn `frame-src` trên.
- **Playwright:** dán link YouTube (một video thường và một Shorts) cùng một
  link Facebook; khách vãng lai thấy thumbnail; bấm ▶ thì iframe được nạp và
  không có vi phạm CSP trong console; link sai bị báo lỗi; xoá hết video thì mục
  biến mất. Kiểm tra cả giao diện mobile.

## Cần bạn chốt

1. **Nền tảng:** YouTube + Facebook như trên (khuyến nghị), hay thêm **TikTok**?
   TikTok nhúng được qua iframe, nhưng trình phát khá nặng và chỉ hợp với video
   dọc.
2. **Nhiều video** (tối đa 6, mỗi mùa một video; khuyến nghị) hay chỉ **một**
   video recap?
