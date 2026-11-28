# Trạng thái dự án

Cập nhật: 26/11/2026. File này nói **hiện tại đang ở đâu** và **việc gì tiếp theo**.
Kiến trúc và quy ước nằm ở [AGENTS.md](AGENTS.md); lý do của các quyết định nằm ở
[docs/decisions.md](docs/decisions.md).

## Đang chạy

| | |
|---|---|
| Site | https://hbac.io.vn (địa chỉ workers.dev tắt từ 28/09/2026; bật lại `workers_dev` nếu tên miền gặp sự cố) |
| Repo | github.com/ndlxiv/hbac (private), `main` khớp production và `staging` từ 20/11/2026 (`0ce43ca`, cùng cây với `staging` `43a00b6`) |
| Worker | `hbac` |
| D1 | `hbac`, id `034adf7d-3b4d-4fc7-8c27-3167fcce6a86` (APAC), migration tới `0048` |
| KV | `CACHE`, id `f55b12e2bb5c4d93a40c42aa1ea41321` |
| R2 | `hbac-media` (ảnh bài viết) |
| Cron | `0 * * * *` mỗi giờ; mỗi tác vụ chạy theo giờ đặt ở Thông báo → Tự động (giờ VN). Nhắc hạn task bật 09:00; nhắc nợ và báo chờ duyệt đang tắt |
| Secret | `AUTH_SECRET`, `CONFIG_ENCRYPTION_KEY`, `TURNSTILE_SECRET`, đặt qua `wrangler secret`, không có trong repo |
| Staging | https://staging.hbac.io.vn, Worker `hbac-staging`, D1 `hbac-staging` (bản sao production, có tài khoản thử `t-admin`, `t-member`, `t-other` @hbac.test, khoá sẵn, mở bằng SQL khi cần thử), R2 `hbac-media-staging`, KV riêng. Cùng code, mọi mail về `MAIL_REDIRECT_TO` (đặt 28/09/2026 là hộp thư của tài khoản #1); SMTP Gmail đã chạy thật trên staging 19 và 20/11/2026. Secret: `AUTH_SECRET`, `CONFIG_ENCRYPTION_KEY`, `MAIL_REDIRECT_TO` |

**Staging 26/11/2026, chưa lên production** (anh duyệt Plan CF và CG ngày 26/11/2026): PR #30 (Plan CF, hover và menu nổi), #31 (CG1, quản trị viên xoá hẳn khoản), #32 (CG2, căn lề, xem trước đúng khổ, chữ gọn), #33 (CG3, tài khoản gửi dự phòng, hạn mức từng tài khoản, người gửi và chữ ký; migration 0049), #34 (CG4, đọc và trả lời phản hồi trên web; migration 0050). Staging đã chạy migration tới 0050; production vẫn là version `09aba890`, migration tới 0048. Kiểm: API 953 test, frontend 569, e2e 78 trên máy và CI; trên staging 6/6 nhóm (CF chạm và chuột, CG1 đến CG4) bằng tài khoản thử, đã khoá lại. Phản hồi trên web cần anh bật Email Routing theo `docs/mail-replies.md` mới chạy. Lên production là việc anh quyết: PR `staging` → `main`, Actions tự migrate 0049, 0050 rồi deploy.

**Lên production 20/11/2026, lần 2** (anh duyệt "Deploy prod ngay" và quyền Trưởng ban): Plan AR, BE, U phần 1 đến 3, LIVE,
version `159ecd22`, cùng code với staging (`2b72a292`, commit `43a00b6`), PR #24 merge vào `main` (`0ce43ca`). Migration 0047
(siết khoản) và 0048 (nền dữ liệu phân tích), chỉ thêm bảng và cột. Trước khi chạy: sao lưu
`D:/Repo/hbac-backups/prod-backup-20261120-before-0047.sql` (ngoài repo, có dữ liệu cá nhân), mốc Time Travel
`0000417d-00000000-00005129-d71bc82a8fbf93b8bc7134136c06b21a`; trước và sau số dòng như nhau: members 107, bills 22, splits 467,
events 2, tasks 11, check-in 49, thông báo 343, bài viết 4. Vai trò Trưởng ban (id 6, 3 người giữ) được thêm `bills.approve`, chỉ
quyền đó, không đổi người giữ hay Ban (sơ đồ tổ chức CSV không có trên máy nên không chạy cả `org-setup.mjs`; một dòng `ORG_SETUP`
trong nhật ký). Kiểm: API 932 test, frontend 557, e2e 69; trên staging 16/16 nhóm cũ và 7/7 nhóm U, LIVE; trên production không
đăng nhập: trang công khai, robots, sitemap 200, `/api/export` trả 401 khi không có khoá hoặc khoá sai. Quay lại bản trước: version
`405e3f8f` của Worker `hbac` trong dashboard, và Time Travel nếu cần dữ liệu.

**Lên production 20/11/2026** (anh duyệt "merge, deploy staging, test, deploy prod"): Plan CB, CC, CE, CD, BU, version
`405e3f8f`, cùng code với staging (`a73c8e7e`, commit `1a3c35f`). Migration 0044 (hàng đợi mail), 0045 (`member_gens`, điền dữ
liệu cũ: 107 người, 206 dòng), 0046 (`admin_guard`), chỉ thêm bảng và cột. Trước khi chạy: sao lưu
`D:/Repo/hbac-backups/prod-backup-20261120.sql` (ngoài repo, có dữ liệu cá nhân), mốc Time Travel
`000040fc-00000000-00005128-a65da217cf2d598f494500fb1995fb23`; sau khi chạy số dòng members 107, bills 22, splits 467 khớp bản sao,
2 quản trị viên hợp lệ. Gồm: đăng xuất khi phiên hết hạn nơi khác; Cá nhân gom theo người ứng, một QR và một "Đã chuyển" mỗi người,
ngày hạn rõ; Thu/Chi có "Tôi cần trả"; Gửi mail 5 bước mỗi bước một màn; Tài liệu viết trước, thông tin và quyền sau; nhãn mọi gen
đã ở (`Gen [5] [6]`); luôn còn quản trị viên đăng nhập được; ESLint, Thành viên tách file, `<dialog>`, xoá hẳn thành viên. Kiểm:
API 877 test, frontend 551, e2e 63 (có trình duyệt); trên staging 16/16 nhóm (mọi màn quản trị 2 cỡ, sáng và tối, axe; một khoản đi hết
luồng giữa 3 người, màn người khác tự cập nhật sau 0,03 đến 1,7 giây; Gửi mail gửi thật qua Gmail; tốc độ F5 1,2 đến 2,2 giây trên điện
thoại 4G); trên production không đăng nhập: trang công khai 200 ở 2 cỡ, không lỗi, `/portal` về đăng nhập. PR đã đóng hoặc merge:
#3, #8, #9, #10, #11, #13 (BU vào qua #18), #16, #17, #18, #19. Quay lại bản trước: version cũ của Worker `hbac` trong dashboard,
và Time Travel nếu cần dữ liệu.

**Plan BO đã xong hết** (AR, BE, U phần 1 đến 3, LIVE đều trên production 20/11/2026). Chờ anh: GitHub Pro nếu muốn luật bảo vệ nhánh.

**CI/CD chạy thật từ 20/11/2026** (anh bật billing và đặt 2 secret `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`): mỗi PR chạy
`check` (tsc, lint, test, build, ngân sách bundle, công cụ migrate) và `e2e` (cả app dưới `wrangler dev`, khoảng 8 phút); mỗi push vào
`staging` hay `main` chạy CI rồi migrate và deploy môi trường đó (`deploy.yml`). **Merge vào `main` là lên production ngay**: environment
`production` chưa có Required reviewers. Lần chạy đầu sửa: BOM viết thẳng trong `export.ts` (lint), một `any` của Plan U (vượt trần 31
cảnh báo), test trình soạn tài liệu gõ trước khi con trỏ đặt xong; e2e được chạy lại một lần trong CI vì `wrangler dev` trên máy của
GitHub thỉnh thoảng rớt kết nối. Staging đã deploy qua Actions (version `7305e58a`, commit `08e82f1`).

**Trước đó: Plan CC** (nhánh `refactor/modules-cc` từ `staging`, PR chờ anh duyệt, chưa lên staging, không
migration): ESLint (`npm run lint`, trong CI), Cài đặt → Thành viên tách file và form báo lỗi đúng lúc, hộp thoại dùng
`<dialog>` của trình duyệt (hộp xác nhận và 9 hộp thoại, còn lại chuyển dần), thanh công cụ Markdown chung cho bài viết
và tài liệu, **xoá hẳn thành viên** (chỉ quản trị viên, chỉ người chưa có lịch sử). Kiểm ở local: mọi test và 49 e2e.

**Trước đó: Plan CB** (nhánh `chore/platform-refactor`, gồm cả Plan CA và taste pass, không migration mới): dọn code
chết (5 endpoint, nhiều export, video 3D cũ), TypeScript chặn code thừa, CI/CD tự deploy `staging` và `main`, hướng dẫn
người mới, skill modern-web-guidance, trang tài liệu nhanh hơn và trình soạn mới, mail trên điện thoại. GitHub Actions chạy
được từ 20/11/2026.

**Trước đó: Plan CA, gửi mail** (nhánh `fix/mail-plan-ca`, đã lên staging 06/11/2026, version `a4557c26`, chưa lên production, cần migration 0044 chỉ thêm bảng và cột):
sửa lỗi hàng đợi và màn hình, form không mất câu trả lời vượt giới hạn, hẹn giờ gửi, bộ e2e trong repo (`npm run e2e`).
Kiểm ở local: 38 test e2e, mọi màn hình ở 390 và 1280 px cả sáng và tối. **Chưa kiểm:** SMTP thật, mail hiển thị
trên Gmail, Outlook và điện thoại, tốc độ gửi thật (phần 5 của kế hoạch, cần mật khẩu SMTP trên staging). Lỗi CRLF khi
build trên Windows đã sửa bằng `.gitattributes`.

**Lên production 05/11/2026, đợt Plan BZ** (anh duyệt): nhánh `fix/ui-qr`, code tới `714763a`, version `a3e73e0e`,
cùng bản build với staging (`index-DjzA9kOa.js`). Không migration. Gồm: trả tiền trên điện thoại (mở app ngân hàng qua
deeplink VietQR, lưu QR thành ảnh, sao chép từng thông tin), nút Chuyển tiền, Tạo khoản mở ở bước 2, dòng Duyệt gọn hơn,
Công việc trên điện thoại, Thống kê nói rõ phạm vi từng số nợ. Kiểm trên production không đăng nhập: trang công khai 200 ở
390 và 1280 px, không lỗi JavaScript, không tràn ngang, `/portal` về `/login`, API thành viên 401. **Chưa kiểm:** app ngân
hàng mở thật và tự điền, lưu ảnh trên iPhone và Android thật, QR `.png` trong mail (dịch vụ trả về SVG, có thể không hiện
trong Gmail). Quay lại bản trước: version `8b81ba96`.

Trước đó trong ngày, Plan BX và BY (`fix/page-bar` tới `7d137a1`, version `8b81ba96`); 04/11 có migration 0042, 0043.
Bundle khởi đầu đang đúng ngân sách (145,0/145 KB).

**Lên production 24/10/2026** (anh duyệt sau khi thử trên staging): nhánh `fix/bill-notice` tới `956c3fa`,
version `2b9b187c`, cùng bản build với staging (`index-tqUPvvdI.js`). Gồm: Plan BM (mail bill thành hàng
đợi, mỗi người một dòng, migration 0038 `bill_mails`; bấm gửi là đóng hộp và hiện tiến trình; tab đóng thì
việc 5 phút gửi nốt, lỗi thử lại 3 lần; bill hiện ai đã nhận, ai lỗi; nhắc N người nhắc đúng N; mọi thao
tác trên bill đồng bộ tức thì tới Cá nhân, Duyệt, chi tiết bill, Thống kê); tin tức trang chủ một hàng bài
mỗi cỡ màn và nút Xem thêm, ảnh bìa nhẹ hơn; thanh phân trang bỏ dòng đếm bên trái; ngân sách trang đầu 145
KB. Mốc Time Travel trước migration: `000020ef-00000000-0000510e-df4bd915ce57ad10ac357f2d1e0a8782`. Trước đó
(19/10/2026, version `9727004b`): Plan BL, ô Số dòng chỉ còn 10, 20, 50, 100. Việc còn lại: bấm "Gửi lại thông
báo" trên bill #18 (15 người chưa trả chưa nhận mail); Plan BN (chọn nhiều kiểu Claude) chờ duyệt; kế hoạch
trực quan hoá Thống kê chưa viết.

**Lên production 19/10/2026** (anh duyệt sau khi test toàn bộ trên staging): `main` tới `dd66815`, version
`c7dffcc8`, cùng code với staging. Gồm: thanh bên mở mượt; màn đăng nhập có nút dừng/phát cá heo và chữ mới
(HBAC, "Hệ thống nội bộ của câu lạc bộ.", © HBAC); Plan BH (không còn `·`, `—` trên UI, test chặn; dòng nhật ký
cũ hiện bằng dấu phẩy); Plan BJ (Cài đặt quản trị kiểu mới, thanh bên tự thu ở Cài đặt, các mục trải hết bề
ngang); các bản sửa trên điện thoại; Plan BK (phân trang, số dòng Tự động). Không migration; mốc Time Travel
trước khi deploy `00001982-00000000-00005108-e6b12d917360843ed379e8b0a8ab89a9`. Test trên staging trước đó:
87/87 mục (35 màn ở 390 và 1440 tối: không lỗi, không tràn ngang, không `·`, axe sạch; đăng nhập, hộp cài đặt
tài khoản, thanh bên, phân trang, cột mục cài đặt trên WebKit). Kiểm trên production: trang công khai 200,
video đăng nhập phát, chữ mới, không lỗi JavaScript. Chữ HBAAC trong `site_content` đã bỏ `·` trên cả hai nơi.

**Lên production 18/10/2026** (anh duyệt): `main` tới `ef113bf`, version `9b514798`, cùng code với staging.
Gồm Plan AZ (mail chỉ còn HTML, sửa nhanh trên mail), BD và BF (khu thành viên thiết kế lại theo canvas), BG (màn
đăng nhập có cá heo 3D dựng bằng Remotion), BI (Cài đặt tài khoản thành hộp bật lên, chế độ màu Theo máy) và bản sửa
ô Cloudflare. Migration 0036 (`mail_campaigns.template_id`) và 0037 (`splits.claimed_at`), chỉ thêm cột; số dòng
members 74, bills 16, splits 430, mail_campaigns 1, posts 4 khớp bản sao lưu
`.playwright-mcp/prod-backup-before-0036-0037-20261018.sql` (đã thử khôi phục bằng sqlite3); mốc Time Travel trước
migration `00001911-00000000-00005108-afd4ef4cb81ea29e458ba4540813f507`. Kiểm trên production: trang công khai và
ba file video 200, không lỗi JavaScript, video đăng nhập phát, ô Cloudflare thật hiện đủ.

**Lên production 17/10/2026** (anh duyệt): `main` tới `58166c2`, version `6dc5c574`, cùng code với staging
(`1dc18df1`). Gồm Plan AY (mail HTML tự do), Plan BA (soát và sửa UI/UX theo WCAG 2.2 AA, Cài đặt chia
nhóm) và việc tắt đợt tuyển đóng luôn `/join` (link cũ chỉ báo đợt tuyển đã đóng). Migration 0035 (thêm cột
`format`, mọi mẫu cũ giữ `markdown`; số dòng khớp bản sao lưu); sao lưu
`.playwright-mcp/prod-backup-before-0035-20261017.sql` (đã thử khôi phục), mốc Time Travel trước migration
`0000178d-00000000-00005107-ae43685ef696d7115630f2373f2a1f94`.

**Staging 17/10/2026**: nhánh `fix/turnstile-edge`, version `5a0c6a9f`: ô xác thực Cloudflare không còn vạch
sáng ở mép trên trong chế độ tối trên máy tính (chờ anh duyệt lên production). Plan AZ (gửi mail chỉ còn HTML,
sửa nhanh trên mail) chờ anh duyệt.

**Lên production 02/10/2026, đợt 2** (anh duyệt): `efd4c17`, version `10f5bdab`, cùng code với staging
(`2430ac25`). Chỉ đàn cá ở màn đầu trang chủ: hình cá logo như cũ; máy tính bơi như bản 01/10; điện thoại
là boids chậm hơn, mỗi con lượn vòng theo chiều cong của thân, lật khi đổi hướng, đầu xoay có quán tính
(không giật, không trượt ngang), không tương tác khi chạm, vẫn bơi khi cuộn; đổi cỡ cửa sổ không dồn cá.
Không migration. Kiểm trên production: trang công khai 200, không lỗi JavaScript, laptop 60 khung/giây,
điện thoại 30 khung/giây.

**Lên production 02/10/2026** (anh duyệt): `main` tới `f6bc65f`, version `6e0306d1`, cùng code với staging
(`ecdaff76`). Gồm Plan AS, AT, AU 1–3, AV, AW 1–8, AX và thanh chuyển trang tin tức về như cũ. Migration 0033
(thêm 0 dòng: chưa vai trò nào có `tasks.manage`) và 0034 (index); sao lưu trước đó
`.playwright-mcp/prod-backup-before-0033-20261002-0920.sql` (khôi phục thử, 37 bảng khớp số dòng), mốc Time Travel
`00000466-00000000-000050f8-44eb9d925bff8459f85b381bab6cfab2`. Sau đó `tools/org-setup.mjs production --apply`
(mốc trước khi chạy `00000466-0000000c-000050f8-1e53276e3a2ecfe831200ad8a0912d20`): 9 vai trò chuẩn, cấp 25, thu hồi 5,
Quản trị viên còn 2 (Nguyễn Đức Lâm, Nguyễn Văn Lê Đạt), 68 người được xếp Ban (71 người đang ở Ban), Ban Cố vấn chưa
có ai; Nguyễn Ngọc Duy, Nguyễn Thị Quỳnh Nga, Nguyễn Đức, Nguyễn Vũ Đạt không có trong sơ đồ nên giữ nguyên. Vai trò
"Gửi mail" cấp tay khi cần. Kiểm sau khi lên: trang công khai và API công khai 200, khu thành viên đòi đăng nhập,
không lỗi JavaScript (máy tính, điện thoại), một thành viên đặt mật khẩu qua OTP thành công ngay sau đó.

Trước đó, production: `main` tới commit `1e0e4ea` (deploy 30/09/2026, version `b300163f`): Plan Z, AA, AB, AD, AE, AF, AG, AI, AJ
(công việc thời gian thực, Durable Object `TaskHub`), AK (công việc mở tức thì), https/HSTS, sửa màn trình chiếu.
Migration 0022–0028 chạy 30/09/2026 (chỉ thêm cột, bảng, index); sao lưu trước đó
`.playwright-mcp/prod-backup-2026-09-30-before-0022.sql` (khôi phục thử đạt), mốc Time Travel
`0000011d-00000000-000050f5-fe468d3760a4b5a1483728d0bec3cdce`. Staging cùng code (version `1c39ca39`).
Tắt nhanh kênh công việc nếu có sự cố: `TASKS_LIVE_ENABLED = 'false'` trong `system_config` (xem `.agents/rules/deploy.md`).
Dữ liệu: **Gen 5 nhập từ Google Sheet ngày 28/09/2026**: 74 thành viên (7 Quản trị
viên, 2 cựu thành viên), 15 bill, 422 phần chia, còn nợ 2.232.144 đ của 12 người.
Bill chia đều được chia lại theo quy tắc mới, số lần nhắc nợ cũ không mang sang.
Mốc Time Travel trước khi nhập: `000000a6-00000000-000050f4-442c889c84828d681a076d253b9a65ff`.
Từ 28/09/2026: tạo bill cần đủ tài khoản ngân hàng (8 thành viên đang hoạt động chưa
khai đủ); ô xác minh chống bot luôn hiện trên nút Đăng nhập, Gửi mã, Đặt mật khẩu.

Bản sao lưu D1 trước mỗi lần chạy migration nằm ở `.playwright-mcp/prod-backup-*.sql`
(ngoài git). Quy tắc: sao lưu và khôi phục thử thành công rồi mới chạy migration.

```bash
npm ci
npm run build -w @hbac/contract
cp api/.dev.vars.example api/.dev.vars   # điền AUTH_SECRET và CONFIG_ENCRYPTION_KEY
npm run db:migrate:local
npm run build && npm run dev             # http://localhost:8787

npm run deploy                           # build + wrangler deploy
```

## Lên production 28/09/2026 (đợt 5)

- Minh chứng nhận mọi định dạng ảnh (HEIC trên Safari/iPhone), nút Chụp trên điện thoại; thanh nổi ở Tạo bill.
- Plan X: tác vụ tự động theo giờ, Nội dung trang vào Cài đặt, màn đăng bài có xem trước toàn bài,
  Thống kê 2 tab cho mọi người, bỏ trang Thành viên.
- Plan Y: Báo cáo nợ ở Thống kê → Quỹ, nhắc nợ trên bill (người ứng tiền 1 lần/ngày), tác vụ ở Thông báo → Tự động.
- Favicon 48/96px; menu trang chủ bỏ Hoạt động, Liên hệ. Không có migration.

## Lên production 28/09/2026 (đợt 4): staging, khoá Tạo bill, ô xác minh luôn hiện

- Staging `staging.hbac.io.vn`: cùng code, dữ liệu riêng (copy từ prod), mọi mail về `MAIL_REDIRECT_TO` (chưa đặt).
- Tạo bill và đứng tên ứng tiền cần đủ ngân hàng, số tài khoản, tên chủ tài khoản.
- Ô xác minh Cloudflare luôn hiện, nút chờ xác minh xong. Không có migration.

## Lên production 28/09/2026 (đợt 3): mọi thời gian theo giờ Việt Nam

Migration `0021` dựng lại 27 bảng, cộng 7 giờ vào mọi mốc UTC cũ; code mới trả giờ kèm `+07:00`. Trước khi chạy: sao lưu
`.playwright-mcp/prod-backup-before-0021-20260928-1202.sql` (đã khôi phục thử, chạy thử migration trên chính bản đó trong
một giao dịch) và mốc Time Travel `0000009d-00000001-000050f4-95a573e8bd8c22b881e338ef6dc10d8f`. Sau khi chạy: số dòng
30 bảng khớp bản sao lưu, bộ đếm ID giữ nguyên.

## Lên production 28/09/2026 (đợt 2)

Điểm danh QR hiện tên tức thì trên màn chiếu (plan T: Durable Object `EventLive`, WebSocket; tắt được bằng
`LIVE_CHECKIN_ENABLED = 'false'` trong `system_config`), và thanh dưới màn Tạo bill thành dock dính đáy.
Không có migration D1.

## Lên production 28/09/2026

Bộ style dùng chung và màn Tạo bill mới, sidebar tự thu gọn, hoàn ứng từ quỹ CLB kèm
minh chứng (`0018`), thống kê hoạt động và loại sự kiện (`0019`), trang Tài liệu
(`0020`), và 7 lỗi tìm ra khi kiểm thử đầu-cuối. Sao lưu trước migration:
`.playwright-mcp/prod-backup-before-0018-0020-20260928-0834.sql` (đã khôi phục thử, khớp số dòng).

## Việc tiếp theo, theo thứ tự

1. **Cấu hình email** (Cài đặt → Email: Gmail + App Password), bấm "Gửi thử cho tôi".
   Bắt buộc trước khi mời thành viên, vì họ đặt mật khẩu qua mã gửi email.
2. **Nội dung trang công khai** (`/site-content`, không cần deploy): thay chữ mẫu
   (số liệu, lịch và giải thưởng HBAAC, FAQ, link form); tắt đợt tuyển tháng 9;
   viết mô tả vòng 1 HBAAC; gắn video recap. Còn trong code: địa chỉ ở footer
   (`PublicFooter.tsx`) và đoạn "HBAC là gì?" (`About.tsx`).
3. **Google Search Console**: đã thêm property `hbac.io.vn` (Domain), xác minh DNS và gửi sitemap
   (27/09). Chỉ còn chờ Google index; kiểm lại trong Search Console sau vài ngày.
4. **Cloudflare → hbac.io.vn → Security**: tắt cả Bot Fight Mode lẫn
   JavaScript detections. Script của nó bị CSP chặn nên không có tác dụng, chỉ
   làm console báo lỗi; đăng nhập đã có Turnstile.
5. ~~Nhập dữ liệu từ Google Sheet cũ~~: xong 28/09/2026 (Gen 5, xem mục Đang chạy).
6. ~~CI GitHub Actions báo `startup_failure`~~: xong 20/11/2026, anh bật billing và đặt secret.

## Đã có (kiểm chứng bằng Playwright ở local, phần lớn cả trên production)

- **Trang công khai**: trang chủ, tin tức, HBAAC, tuyển thành viên; nội dung sửa
  trên web; link chia sẻ có preview; robots, sitemap, JSON-LD; khu thành viên
  và địa chỉ cũ gắn `noindex`.
- **Đăng nhập**: mật khẩu PBKDF2, mã OTP qua email, chống bot Turnstile, khoá
  tài khoản thu hồi phiên ngay.
- **Phân quyền (RBAC)**: vai trò tự tạo từ 12 quyền; không cấp, gỡ, sửa, khoá
  hay gửi mã cho người có quyền cao hơn mình; luôn còn ít nhất 1 admin; Logs chỉ
  admin xem. Email của người khác chỉ người quản lý thành viên thấy.
- **Tài chính**: tạo bill (chờ duyệt nếu không có quyền duyệt), chia tiền không
  lệch, QR chuyển khoản, người ứng tiền xác nhận; bill đã duyệt mà đổi số tiền
  phải duyệt lại; nhắc nợ; thống kê.
- **Gen và thành viên**: chuyển gen 5 bước (ghi chú bàn giao đã bỏ 27/10/2026), danh bạ, hồ sơ và
  lịch sử vai trò. Rời CLB là soft delete (cựu thành viên): mất mọi vai trò, rời
  mọi dự án và task chưa xong, vẫn đăng nhập để trả nợ. Quy trình rời diễn ra
  bên ngoài hệ thống.
- **Thông báo trong app**: sự kiện bill, thông báo tay theo vai trò hoặc người,
  yêu cầu xác nhận, gửi kèm email; chỉ người gửi và admin thu hồi.
- **Sự kiện và điểm danh QR** (mã chỉ sống khi màn trình chiếu mở).
- **Công việc (Kanban)**: dự án ban theo gen và sự kiện, thành viên dự án,
  kéo thả, nộp và duyệt, bình luận, nhắc hạn, lưu trữ dự án, "Thêm cả ban".

**Test**: 672 api · 276 frontend · 13 công cụ di trú (02/10/2026).

## Chưa làm

- Đăng ký dự thi HBAAC trên web (hiện trỏ Google Form)
- Web Push khi không mở app
- Trả một phần một khoản nợ; chuyển khoản nợ của người rời sang người khác
- Phân trang và tìm kiếm bill
- Xoá cột cũ `members.role` (không còn đọc, cần dựng lại bảng)
- Bộ test Playwright lưu trong repo (hiện chạy tay)
- Hồ sơ thành viên mở rộng: đã chốt là định hướng, chưa làm
