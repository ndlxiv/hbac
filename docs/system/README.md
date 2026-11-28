# Tài liệu hệ thống HBAC

Bộ tài liệu này mô tả hệ thống web của CLB HBAC ở mức nghiệp vụ và kiến trúc:
hệ thống làm gì, ai dùng, dữ liệu nằm ở đâu, các luồng chạy thế nào và mỗi tính
năng được chấp nhận theo tiêu chí gì.

Người đọc chính:

- **Ban chủ nhiệm**: người duyệt tính năng và vận hành hệ thống hằng ngày (thêm
  thành viên, chuyển gen, cấu hình email, sửa nội dung trang).
- **Sinh viên phát triển các khoá sau**: người sửa code. Tên hàm, tên bảng, tên
  action giữ nguyên tiếng Anh trong dấu backtick để tìm thẳng trong repo.

## Hệ thống là gì

Một ứng dụng web duy nhất, chạy trên **một Cloudflare Worker** tại
https://hbac.ndlxiv.workers.dev, gồm ba phần:

| # | Phần | Ai vào được |
|---|---|---|
| 1 | **Quản lý thành viên** và các chức năng quanh nó: gen, vai trò, bàn giao, danh bạ, hồ sơ, thông báo, và **tài chính** (bill, chia tiền, duyệt, nhắc nợ). Tài chính là một mô-đun, không phải toàn bộ hệ thống | Phải đăng nhập |
| 2 | **Trang giới thiệu CLB** (landing page) và **tin tức** | Công khai |
| 3 | **Trang cuộc thi HBAAC**: lịch thi, giải thưởng, FAQ, video recap, nút đăng ký trỏ sang Google Form | Công khai |

Phần 1 và phần 2, 3 dùng chung một cơ sở dữ liệu, nhưng tách nhau bằng một ranh
giới cứng: trang công khai chỉ được đọc bài viết, nội dung trang và ảnh; không
bao giờ đọc thông tin thành viên hay tiền nợ (xem
[`.agents/rules/public-surface.md`](../../.agents/rules/public-surface.md)).

## Tác nhân

| Tác nhân | Là ai | Làm được gì (tóm tắt) |
|---|---|---|
| **Khách vãng lai** | Bất kỳ ai trên internet, không có tài khoản | Đọc trang chủ, tin tức, trang HBAAC, xem video recap, bấm link đăng ký (Google Form) |
| **Thành viên** (`status = active`) | Người thuộc gen hiện tại hoặc gen trước còn sinh hoạt | Tạo bill, trả nợ, xác nhận tiền nhận được, nhận thông báo, xem danh bạ và hồ sơ |
| **Cựu thành viên** (`status = alumni`) | Người đã rời CLB | Vẫn đăng nhập để **tất toán**: trả nợ cũ, xác nhận tiền đã nhận trên bill mình từng ứng. Không tạo bill, không giữ vai trò, không nhận thông báo "cả CLB" |
| **Người có vai trò** | Thành viên được gán một hoặc nhiều vai trò, ví dụ **Thủ quỹ** (duyệt bill, xem thống kê), **Biên tập trang công khai** (bài viết, nội dung trang, gửi thông báo) | Thêm các quyền của vai trò đó |
| **Quản trị viên** | Người giữ vai trò hệ thống "Quản trị viên" (có mọi quyền) | Toàn quyền, kể cả chuyển gen, phân quyền, cấu hình email |
| **Hệ thống** (Cron) | Tác vụ định kỳ của Cloudflare | Nhắc nợ 09:00, báo cáo chờ duyệt 20:00 (giờ Việt Nam), dọn thông báo cũ |

Một tài khoản **bị khoá** (`active = 0`) không đăng nhập được, bất kể là thành
viên hay cựu thành viên. Khoá khác với rời CLB: xem
[03-luong-nghiep-vu.md](03-luong-nghiep-vu.md#3-vòng-đời-thành-viên).

## Mục lục

| File | Nội dung |
|---|---|
| [01-kien-truc.md](01-kien-truc.md) | Sơ đồ ngữ cảnh, sơ đồ triển khai, đường đi của một request (xác thực, phân quyền, ranh giới công khai), danh mục quyền và API |
| [02-du-lieu.md](02-du-lieu.md) | Sơ đồ ER toàn bộ bảng, giải thích từng bảng, dữ liệu nào công khai, dữ liệu nào chỉ thành viên thấy |
| [03-luong-nghiep-vu.md](03-luong-nghiep-vu.md) | Sơ đồ trạng thái (bill, khoản nợ, thành viên, gen) và sơ đồ tuần tự cho các luồng chính |
| [04-user-stories.md](04-user-stories.md) | User Story theo Epic, kèm tiêu chí chấp nhận dạng Gherkin |
| [05-use-cases.md](05-use-cases.md) | Sơ đồ tổng quan use case và đặc tả chi tiết các use case quan trọng |

## Nguồn gốc các phần

Tài liệu mô tả code trên branch `feat/generations-handover`. Ba kế hoạch trong
[`implementation-plan.md`](../../implementation-plan.md) đã được làm xong trên
branch này; bảng dưới chỉ để biết phần nào đến từ đâu.

| Kế hoạch | Nội dung | Commit |
|---|---|---|
| Plan D | Gen, chuyển gen (wizard 5 bước), cựu thành viên, lịch sử vai trò, ghi chú bàn giao, danh bạ, hồ sơ, 5 loại thông báo mới | `11de73c` (server), `71383ee` (giao diện) |
| Plan C | Màn Cài đặt chia tab, cấu hình Gmail + App Password, kiểm tra giá trị cấu hình, sửa `PUBLIC_APP_URL` trên giao diện | `795badc` |
| Plan B | Một video recap trên trang HBAAC (YouTube hoặc Facebook), iframe chỉ nạp khi bấm phát | `795badc` |

Tên action, tên cột, mã lỗi, loại thông báo và câu chữ trên giao diện lấy thẳng từ
code. Chỗ nào code chưa nói rõ được ghi thành **Giả định** ngay tại chỗ; chỗ code
lệch với kế hoạch được ghi là **Lưu ý hiện trạng**.

## Thứ tự ưu tiên khi các nguồn mâu thuẫn

```
1. docs/decisions.md       những gì đã chốt
2. .agents/rules/*.md      luật cho từng loại thay đổi
3. AGENTS.md               định hướng chung
4. docs/system/ (bộ này)   mô tả nghiệp vụ, tổng hợp từ 1 đến 3 và code
5. Code                    hiện trạng
```

## Quy ước viết

- Thuật ngữ nghiệp vụ dùng đúng chữ trên giao diện: bill, thành viên, cựu thành
  viên, gen, vai trò, duyệt, nhắc nợ, người ứng tiền.
- Giờ luôn là **giờ Việt Nam (UTC+7)**, trừ khi ghi rõ UTC.
- Số tiền là số nguyên đồng (VND), không có phần lẻ.
