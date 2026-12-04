# Implementation Plans

# Plan EB: sửa ô chọn bị cắt chữ và màn viết bài trên điện thoại (sửa lỗi, 04/12/2026)

Người dùng báo. Nhánh `fix/select-and-post-phone` từ `staging`.

1. `ui.field`, `ui.fieldBox` mang `py-2.5`, đứng sau `py-0` trong CSS nên ô cao 32 đến 36px cắt chữ. Mọi chỗ ghi đè dùng `!py-0`.
2. Viết bài dưới 768px: thanh tiêu đề một hàng; Lưu nháp, Hẹn giờ, Đăng bài và trạng thái lưu ở thanh đáy; ẩn menu đáy
   (như Tài liệu và Gửi mail); thanh định dạng dính ngay dưới thanh tiêu đề.
3. Test: `e2e/tests/phone-editor-select.spec.ts`.

# Plan EA: Thu/Chi gọn đầu trang, chấm báo việc ở góc tab (ĐÃ DUYỆT 04/12/2026)

Người dùng chọn phương án 1 từ bản vẽ và đặt quy tắc chấm cho toàn app. Nhánh riêng từ `staging`, trước Plan DZ.

1. Thu/Chi: nút "Tạo khoản" cùng hàng với tab Khoản, Thanh toán, Xử lý. "Của tôi / Toàn CLB" thành ô chọn ở đầu khung danh sách
   (vẫn có khi danh sách trống, đang tải hay lỗi).
2. Không tab nào còn chấm màu trạng thái (Thu/Chi, Cài đặt → Thành viên, cột Công việc trên điện thoại).
3. Tab còn việc (Xử lý, Cần xử lý, Hộp thư) chỉ có một chấm đỏ ở góc trên bên phải, không số; hết việc thì không có gì.
   Trình đọc màn hình vẫn đọc số.
4. Sửa chữ bị cắt ở thanh trạng thái (Thu/Chi và Thành viên) do `-ml-2.5` cùng `max-w-full`.

# Plan DY: Nâng cấp frontend lên React 19, Tailwind 4, thêm Base UI (ĐÃ DUYỆT 04/12/2026)

Chọn 04/12/2026 ("Nâng cấp như Kaneo"). Làm sau khi Plan DX vào `staging`, trên nhánh riêng, trước Plan DZ.
Chỉ nâng nền tảng: giao diện không đổi.

## Đã quyết

1. **Máy cũ (chấp nhận).** Tailwind 4 cần Safari 16.4, Chrome 111, Firefox 128 trở lên. Thấp hơn thì trang vỡ giao diện, kể cả trang công khai.
2. **Ngân sách tải: được nới** (duyệt 04/12/2026). Gói đầu đang 149,3 trên trần 150 KB gzip. Sau khi nâng, đo và đặt trần
   mới sát số đo (thừa vài KB), ghi số cũ và mới vào `tools/perf-budget.mjs`.
3. `docs/decisions.md` và ghi chú trong `tailwind.config.ts` ("v4 không có kế hoạch") được cập nhật theo quyết định này.

## Các bước, mỗi bước một PR vào `staging`

1. **React 19** ở `frontend`, `shared/article`, `api` (SSR bài viết) cùng `@types/*`, thư viện kèm theo. Giữ khớp HTML
   SSR và trình duyệt (`article-ssr.test.ts`).
2. **Tailwind 4:** bảng màu và font sang `@theme`, chạy công cụ nâng cấp chính thức rồi soát tay: `outline-none`, dấu `!`,
   `space-y-*`, viền và ring mặc định, `dark:` theo class, `hover:` trên màn cảm ứng.
3. **Base UI:** chỉ thêm khi Plan DZ cần (popover, menu), nằm trong chunk lazy.

## Nghiệm thu

Chụp mọi màn và hộp thoại chính trước và sau (390 và 1280 px, sáng và tối) rồi so ảnh; typecheck, lint, unit, build,
budget, toàn bộ e2e; thử trên điện thoại thật ở staging trước khi lên `main`.

# Plan DZ: Bộ lọc và ô tìm kiểu Kaneo cho mọi danh sách có lọc (ĐÃ DUYỆT 04/12/2026, sau Plan DY)

- Thanh chung: ô tìm (phím `/` để nhảy vào, Esc để xoá), nút "Lọc" mở menu nhiều tầng (tiêu chí rồi giá trị), nút
  "Hiển thị" ở màn có tuỳ chọn hiển thị, hàng chip đang lọc có nút xoá từng cái và xoá hết.
- Một bộ component dùng chung thay `FilterBar`, `FilterPills`, `PhoneFilter`; bộ lọc vẫn nằm trong địa chỉ, link cũ giữ nguyên.
- Màn áp dụng: Công việc, Thành viên, Thu/Chi, Duyệt, Sự kiện, Thông báo, Tài liệu, Bài viết, Gửi mail, Thống kê, Nhật ký.
  Làm Công việc trước để bạn xem, rồi mới trải ra.
- Điện thoại: menu Lọc là tấm trượt từ dưới như hiện nay.
- Không thêm API, không thêm tìm kiếm toàn app.

---

# Plan DX: Sửa lỗi đẩy thông báo sau khi đối chiếu Kaneo, thêm hướng dẫn từng bước và logo (ĐÃ DUYỆT 04/12/2026)

Đối chiếu với Kaneo tại commit `654267a92` (`D:\Repo\kaneo`, MIT): `apps/api/src/plugins/{discord,telegram,generic-webhook}`,
`notification-preferences/delivery.ts` (ntfy), `utils/outbound-request.ts`, `apps/web/src/components/project/integrations/`,
`apps/docs/core/integrations/*.mdx`.

## Đã đối chiếu, giữ nguyên cách của HBAC

| Điểm | Kaneo | HBAC |
|---|---|---|
| ntfy tiếng Việt | header `Title`, mã hoá RFC 2047 | JSON publish, không cần mã hoá |
| Chặn mention Discord | chèn ký tự ẩn vào chữ | `allowed_mentions: { parse: [] }` |
| Telegram trả lỗi | kiểm tra thêm trường `ok` | theo mã HTTP, API chính thức trả mã lỗi khi `ok` sai |
| Gửi lỗi | ghi log, không thử lại | hàng đợi, thử lại, tự tắt kênh hỏng |
| Chuyển hướng, thời gian chờ | `redirect: manual`, 10 đến 15 giây | `redirect: manual`, 5 giây |

## Lỗi cần sửa

1. **Token ntfy đã lưu có thể bị gửi sang máy chủ khác.** Sửa hoặc gửi thử kênh ntfy với địa chỉ máy chủ mới mà để trống ô
   token thì token cũ được gửi tới máy chủ mới (`saveWebhookChannel`, `draftConfig`). Chỉ người có `settings.manage` làm được,
   nhưng người đó vốn không đọc được token. Kaneo bắt nhập lại token khi đổi máy chủ Telegram.
   Sửa: đổi máy chủ ntfy thì không dùng lại token đã lưu: gửi không token, hoặc nhập token mới (ô token báo rõ).
2. **Lọc dữ liệu cá nhân xoá nhầm năm và ngày.** Mẫu số điện thoại bắt mọi chuỗi từ 7 chữ số có gạch ngang:
   "Tuyển Gen 2026-2027" ra "Tuyển Gen …" (đã chạy thử). "2026-12-05" cũng vậy. Sửa: chỉ lọc chuỗi giống số điện thoại
   (bắt đầu bằng `0` hoặc `+`, 9 đến 12 chữ số), và số dài từ 7 chữ số viết liền hoặc phân nhóm bằng dấu chấm như số tiền.
   Bổ sung (duyệt 04/12/2026): dãy số viết cách nhau bằng dấu cách, tổng từ 10 chữ số (số tài khoản `1903 1234 5678`), cũng bị lọc.
3. **Thu hồi thông báo không huỷ tin đang chờ.** Tin chờ thử lại vẫn ra kênh sau khi thông báo đã thu hồi.
   Sửa: `deleteAnnouncement` xoá các dòng `webhook_outbox` đang chờ có `event_key = a:<id>`.
4. **Nhắc sự kiện có thể ra kênh hai lần.** Khoá chống trùng là mã dòng thông báo, nên người được mời thêm trong cùng mốc
   nhắc tạo ra một tin thứ hai. Sửa: khoá `ev:<id sự kiện>:<mốc>:<giờ bắt đầu>`.
5. **Hướng dẫn Telegram còn thiếu.** "Tìm nhóm" thấy được nhóm khi bot vừa được thêm vào (`my_chat_member`), nhưng Telegram
   chỉ giữ cập nhật 24 giờ, và bot bật privacy mode nên không nhận tin nhắn thường. Hướng dẫn hiện tại ("nhắn một tin trong
   nhóm") vì vậy có thể không có tác dụng. Sửa: hướng dẫn nhắn `/start@tên_bot`.
6. **Lỗi Telegram khó hiểu.** `409` (bot đang bật webhook), `400 chat not found`, nhóm đã đổi thành supergroup
   (`migrate_to_chat_id`) hiện chỉ là câu chung kèm nguyên văn tiếng Anh của Telegram. Sửa: mỗi trường hợp một câu tiếng Việt
   nói việc cần làm. `getUpdates` dùng `offset=-100` để lấy 100 cập nhật mới nhất khi hàng chờ dài hơn 100.
7. **Nhỏ:** thêm header `User-Agent: HBAC-Webhook/1.0`; gửi thử thành công với kênh đã lưu thì xoá "Lỗi gần nhất".

## Giao diện kết nối, theo kiểu Kaneo

- **Logo:** Discord và Telegram lấy hình từ `apps/web/src/components/icons` của Kaneo; ntfy và Google Sheets từ gói
  Simple Icons (CC0), chép nguyên đường dẫn SVG, không vẽ lại. Email và Webhook giữ icon lucide. Màu hãng chỉ ở logo.
  SVG nằm trong chunk Kết nối, không tải gì từ ngoài.
- **Trang mỗi dịch vụ:** đầu trang có logo, tên, nhãn trạng thái. Khi chưa có kênh, hiện luôn **các bước đánh số** ngay trên
  trang (như `IntegrationSteps`): bước làm ở app kia, ô cần dán, bước chọn loại tin, nút Gửi thử, nút Kết nối.
  Dấu tick khi bước đã đủ. Khi đã có kênh: danh sách kênh như hiện nay, hướng dẫn gập trong "Cách kết nối".
- **Ghi chú theo nền tảng**, viết từ tài liệu Kaneo và các điểm riêng của HBAC:
  - Discord: Cài đặt kênh, Tích hợp, Webhook, chép URL; cách lấy mã thread; kênh dạng forum bắt buộc có thread.
  - Telegram: @BotFather, `/newbot`; thêm bot vào nhóm hoặc làm quản trị kênh; `/start@tên_bot`; Tìm nhóm; chủ đề.
  - ntfy: cài app, đăng ký topic; nhập máy chủ không kèm topic; topic trên `ntfy.sh` không token là công khai.
  - Webhook: mẫu payload, các header, đoạn mã kiểm chữ ký. Chữ ký tính trên `<timestamp>.<body>`
    (khác Kaneo chỉ ký body), nên phải ghi rõ.
  - Chung: cảnh báo "token như mật khẩu", loại tin nào ra kênh, cách xoay khoá và ngắt kết nối.
- Mỗi chỗ có nút chép cho mẫu lệnh. Chữ theo `docs/wording.md`, không dùng `·` và `—`.

Không đổi: nhiều kênh mỗi nền tảng, quyền `settings.manage`, schema D1, các action.

## Commit và nghiệm thu

1. Lỗi 1 đến 4, mỗi lỗi có test thất bại trước rồi mới sửa.
2. Lỗi 5 đến 7.
3. Logo và trang kết nối có các bước.
4. e2e (`webhooks`, `settings-merge`), axe, 390 và 1280 px, sáng và tối; `AGENTS.md`.

Typecheck, lint, unit, build, budget, e2e xanh. Sonnet code, phiên chính review, PR vào `staging`.

## Chưa xác minh, cần thử trên staging

- Gửi thật tới ntfy, Discord, Telegram. Discord có thể trả `429` cho IP dùng chung của Cloudflare Workers.
- Số truy vấn D1 mỗi lần chạy trên gói Free khi `mailTick` gửi 10 tin cùng lúc với hàng đợi mail.

## Phần 5: Đầu trang và mục con kiểu Kaneo (ĐÃ DUYỆT 04/12/2026, làm sau phần 1 đến 4)

Đã chọn 04/12/2026: **giữ hộp nổi** (Plan BY không đổi), đầu trang kiểu Kaneo, **tab thành mục con ở thanh bên**.

- **Thanh đường dẫn mỏng** (khoảng 48 px) ở đầu khung phải: "Câu lạc bộ › Thành viên › Ban" và nút đóng. Ở trang một kết nối:
  "Hệ thống › Kết nối › Discord", bấm "Kết nối" là quay về (thay nút quay lại hiện có, vẫn hỏi nếu chưa lưu).
- **Tiêu đề trang** nằm trong vùng cuộn: tiêu đề, một dòng mô tả, nút của mục ở bên phải. Một cột căn giữa, rộng vừa phải;
  mục có bảng (Thành viên, Dữ liệu phân tích) dùng hết bề ngang.
- **Mục con** thụt vào dưới "Thành viên" (Danh sách, Ban) và "Vai trò và quyền" (Vai trò, Cấp tạm), luôn mở. Bỏ hàng tab.
  Người chỉ có quyền một phần thì chỉ thấy mục cha như hiện nay. Địa chỉ (`stab`) và các link cũ không đổi.
- **Điện thoại:** giữ thanh đầu có nút quay lại. Danh sách mục hiện các mục con thành dòng thụt vào.
- **Kết nối:** đổi lưới thẻ thành danh sách dòng như Kaneo (logo, tên, trạng thái, một dòng mô tả, nút), hai nhóm
  "Gửi mail và dữ liệu" (Email, Google Sheets) và "Chat và webhook" (ntfy, Discord, Telegram, Webhook).
- Ghi quyết định vào `docs/decisions.md`; sửa e2e đang bấm tab; axe, 390 và 1280 px, sáng và tối.

---

# Plan DW: Gộp Cài đặt, Kết nối dạng thẻ như Kaneo (ĐÃ DUYỆT 03/12/2026)

## Hiện trạng

Hộp Cài đặt (Plan BY) có 5 mục cá nhân và 11 mục của CLB. Nhiều mục chỉ có một thẻ, cùng một việc lại nằm ở nhiều nơi:

- **Kết nối rải ở 3 mục:** Email (SMTP hoặc Resend, nhận phản hồi), Google Sheets và Kênh ngoài (Plan DV). Cả ba đều là "nối HBAC với dịch vụ ngoài", nhưng mỗi mục một kiểu: Google có thẻ "Tình trạng kết nối", Email có thẻ "Tình trạng gửi mail", Kênh ngoài là một bảng.
- **Người và quyền rải ở 4 mục:** Thành viên, Ban, Vai trò và quyền, Cấp tạm. Cấp tạm chỉ là một thẻ.
- **Mục chỉ có một thẻ:** Thông tin chung có 2 ô (Tên CLB, website). Ngân hàng cho mã QR là một danh mục. Phía cá nhân, Mật khẩu và đăng nhập tách khỏi Hồ sơ.

## Cấu trúc mới: 11 + 5 mục thành 6 + 4

| Nhóm | Mục mới | Gồm | Quyền để thấy |
|---|---|---|---|
| Của bạn | **Hồ sơ và đăng nhập** (`profile`) | Hồ sơ, Mật khẩu, Phiên đăng nhập | mọi người |
| | Ngân hàng nhận tiền (`bank`) | như cũ | mọi người |
| | Thông báo qua mail (`notifications`) | như cũ | mọi người |
| | Giao diện (`appearance`) | như cũ | mọi người |
| Câu lạc bộ | **Thông tin CLB** (`system`) | Tên CLB, website; thẻ Ngân hàng cho mã QR (BanksPanel) | `settings.manage` |
| | **Thành viên** (`members`) | tab Danh sách, tab Ban | `members.manage` hoặc `teams.manage`, mỗi tab theo quyền của nó |
| | **Vai trò và quyền** (`roles`) | tab Vai trò, tab Cấp tạm | `roles.manage` hoặc `grants.*`, mỗi tab theo quyền của nó |
| Hệ thống | Thông báo tự động (`automation`) | như cũ | `settings.manage` |
| | **Kết nối** (`connections`) | lưới thẻ: Email gửi đi, Google Sheets, ntfy, Discord, Telegram, Webhook | `settings.manage` |
| | Dữ liệu phân tích (`analytics`) | như cũ | `analytics.manage` |

- **Tab trong một mục** dùng kit `Tabs` hiện có (kiểu chung của Plan DT). Tab nằm trong địa chỉ (`&tab=teams`, `&tab=grants`). Tab đầu là tab đầu tiên người xem có quyền. Người chỉ có quyền của một tab thì không thấy hàng tab.
- **Không đổi API, dữ liệu, quyền hay migration.** Chỉ dời panel và thêm lưới Kết nối. Các panel giữ nguyên test id để test cũ còn chạy.

## Kết nối, dạng thẻ như Kaneo Integrations

- **Lưới thẻ:** 2 cột từ `sm`, 3 cột từ `lg`, 1 cột trên điện thoại. Mỗi thẻ có:
  - Biểu tượng (icon lucide sẵn có: `Mail`, `Sheet`, `Bell`, `MessageCircle`, `Send`, `Webhook`; không tải logo hãng từ ngoài).
  - Tên và một dòng mô tả việc nó làm cho CLB.
  - Trạng thái bằng chữ kèm chấm màu: "Đã kết nối", "Chưa kết nối", "2 kênh", "Có lỗi".
  - Một nút: "Kết nối" khi chưa có, "Cấu hình" khi đã có.
- **Trạng thái lấy từ dữ liệu sẵn có:** cấu hình mail (đã có tài khoản gửi), trạng thái Google (`connected`), danh sách kênh ngoài đếm theo `provider`, cờ `disabledReason`/`lastError`. Không thêm action.
- **Bấm thẻ mở trang chi tiết trong cùng mục**, giữ trong địa chỉ (`?settings=connections&connect=discord`): Back quay về lưới, link mở thẳng được. Đầu trang có nút quay về "Kết nối" và tên dịch vụ.
  - Email: `MailSettingsPanel` như cũ.
  - Google Sheets: `GooglePanel` như cũ.
  - ntfy, Discord, Telegram, Webhook: danh sách kênh **của đúng nền tảng đó** (lọc theo `provider`) và nút "Thêm kênh". Form thêm/sửa không còn ô chọn nền tảng, vì đã biết từ thẻ. Thẻ của một nền tảng chưa có kênh thì nút "Kết nối" mở thẳng form thêm kênh.
- Công tắc tổng `WEBHOOKS_ENABLED` và cảnh báo thiếu `CONFIG_ENCRYPTION_KEY` hiện một lần ở đầu lưới, không lặp trong từng thẻ.

## Địa chỉ cũ vẫn mở đúng chỗ

Mở rộng `account-dialog.ts`: một bảng thuần, có test, đổi địa chỉ cũ sang địa chỉ mới bằng `replace`.

| Cũ | Mới |
|---|---|
| `settings=password` | `settings=profile` |
| `settings=banks` | `settings=system` (cuộn tới thẻ Ngân hàng) |
| `settings=teams` | `settings=members&tab=teams` |
| `settings=grants` | `settings=roles&tab=grants` |
| `settings=email`, `google`, `webhooks` | `settings=connections&connect=email`, `google`; `webhooks` về lưới |

`settingsFromOldAddress` (`/settings?tab=…`) đi qua cùng bảng. Mail và thông báo đã gửi chứa các địa chỉ cũ, nên bảng này không được bỏ dòng.

## Commit và nghiệm thu

1. **Bảng mục và địa chỉ:** `settings-sections.ts`, `account-dialog.ts`, bảng địa chỉ cũ sang mới. Unit test cho mục thấy được theo quyền, tab đầu theo quyền, mọi địa chỉ cũ.
2. **Gộp mục:** Thông tin CLB thêm thẻ Ngân hàng; Thành viên có tab Ban; Vai trò có tab Cấp tạm; Hồ sơ gồm Mật khẩu và Phiên đăng nhập.
3. **Kết nối:** `ConnectionsPanel.tsx` (lưới, trang chi tiết), `WebhooksPanel` nhận `provider` để lọc và bỏ ô chọn nền tảng. Chunk lazy như hiện nay, ngân sách entry không đổi.
4. **e2e và tài liệu:** sửa các spec đang dùng `settings=teams|grants|email|google|webhooks|banks|system|password`. Thêm `settings-merge.spec.ts`: lưới Kết nối và trạng thái, mở chi tiết rồi Back, địa chỉ cũ, tab theo quyền. axe, 390 và 1280 px, sáng và tối. Cập nhật `AGENTS.md` (Cài đặt, one dialog) và `.agents/rules/ui-conventions.md` nếu có quy ước mới cho lưới thẻ.

Typecheck, lint, unit, build, budget, e2e xanh trước mỗi commit. Đọc `modern-web-guidance` trước khi làm giao diện. Code và commit tiếng Anh, giao diện tiếng Việt theo `docs/wording.md`.

---

# Plan DV: Đẩy thông báo của CLB ra ntfy, Discord, Telegram và Webhook chung (ĐÃ DUYỆT 03/12/2026, mặc định ở mục 9)

## Mục tiêu và ranh giới

Một số thông báo của CLB được gửi thêm vào kênh chat chung, ví dụ `#thong-bao-clb` hoặc `#tai-chinh`, để mọi người thấy ngay mà không phải mở app. Mỗi sự kiện chỉ gửi **một tin cho một kênh**, không nhân theo số người nhận. Plan này **chỉ gửi đi**, không thêm đường nhận nào vào Worker.

- **Không mở cửa công khai mới.** Vẫn đúng 6 public action, không có route nhận webhook. `public-surface.md` không đổi.
- **Không trái quyết định 20/11/2026 (Plan LIVE).** Quyết định đó chọn WebSocket cho việc cập nhật màn hình trong app thay cho HTTP webhook, và vẫn giữ nguyên. Plan này là kênh gửi ra ngoài app, giống mail, nên khi duyệt sẽ ghi thêm một mục vào `docs/decisions.md`.
- **Đi qua hàng đợi như mail.** Hàng đợi là bảng D1, lấy việc bằng `UPDATE … RETURNING`, gửi ở nền qua `env.defer` và job mỗi phút `mailTick` làm phần còn lại. Không thêm dịch vụ, binding hay gói trả phí. Lỗi khi gửi ra kênh ngoài không bao giờ làm hỏng thao tác chính.
- **Kênh chung không chứa dữ liệu cá nhân.** Không có số tài khoản, QR, email, số điện thoại, số tiền của từng người. Tin chỉ có tiêu đề và link về HBAC; người đọc mở app để xem tiếp, và app tự kiểm quyền.
- **Ngoài phạm vi đợt này:** kênh cá nhân cho từng thành viên (Giai đoạn 2, plan riêng, xem mục 7), lọc theo Ban, Slack và Mattermost.

## 1. Dữ liệu (`api/migrations/0077_webhooks.sql`, chỉ thêm bảng)

**`webhook_channels`**, mỗi dòng một kênh:

| Cột | Ý nghĩa |
|---|---|
| `id`, `name` (tối đa 80 ký tự) | |
| `provider` | `CHECK IN ('ntfy', 'discord', 'telegram', 'generic')` |
| `target_json` | Phần không bí mật: ntfy `origin`, `topic`; Telegram `chatId`, `threadId`; Discord `threadId`; generic `url` |
| `secret_enc` | Mã hoá bằng `encryptSecret` (`lib/config-secrets.ts`, `CONFIG_ENCRYPTION_KEY`), cùng cách lưu mật khẩu SMTP và khoá Google. Chứa URL webhook Discord, token bot Telegram, token ntfy hoặc khoá ký của webhook chung |
| `kinds` | Các loại thông báo kênh nhận, nối bằng dấu phẩy, lấy trong `CLUB_WEBHOOK_KINDS` |
| `enabled`, `failures`, `disabled_reason`, `last_sent_at`, `last_error` | Trạng thái để hiện trên màn hình |
| `created_by` | `REFERENCES members(id) ON DELETE SET NULL`, để không chặn việc xoá hẳn thành viên |
| `created_at`, `updated_at` | Mặc định `datetime('now', '+7 hours')` |

**`webhook_outbox`**: `id`, `channel_id` (`ON DELETE CASCADE`), `event_key`, `payload_json` (`{ title, body, link }`), `status` (`pending`, `sent`, `failed`), `attempts`, `next_at`, `claimed_at`, `sent_at`, `error`, `created_at`. Có `UNIQUE(channel_id, event_key)` và index `(status, next_at)`.

- `event_key` là `n:<id thông báo đầu tiên của nhóm>`, hoặc `a:<id thông báo CLB>` với thông báo do người gửi. Một lần gọi `deliver` ghi nhiều dòng thông báo nhưng chỉ ra một khoá, nên gửi một lượt cho nhiều người vẫn chỉ thành một tin.
- Công tắc tổng `WEBHOOKS_ENABLED` nằm trong `system_config`, mặc định `'true'`. Tắt được mà không cần deploy, theo cùng cách với `TASKS_LIVE_ENABLED`.
- Job hằng giờ xoá các dòng outbox đã xong quá 14 ngày.

## 2. Loại thông báo được gửi ra kênh chung (`shared/contract/src/webhooks.ts`)

`CLUB_WEBHOOK_KINDS` là bảng cố định trong contract, có test giữ. Mỗi loại ghi nhóm và cho biết có kèm nội dung hay không:

| Nhóm | Loại | Tin gửi |
|---|---|---|
| Tin CLB | `ANNOUNCEMENT`, `EVENT_NEW`, `EVENT_CHANGED`, `EVENT_CANCELLED`, `EVENT_REMINDER`, `DOC_UPDATED` | Tiêu đề, nội dung cắt còn 300 ký tự, link |
| Việc chờ xử lý | `BILL_PENDING_APPROVAL`, `REIMBURSE_TO_PAY`, `TASK_SUBMITTED`, `CAMPAIGN_PENDING` | Chỉ tiêu đề và link, không kèm nội dung (nội dung có số tiền và tên người) |

- Thông báo và sự kiện chỉ ra kênh chung khi **người nhận là cả CLB** (`audience.kind === 'all'`). Thông báo gửi cho một vai trò, một Ban hay vài người thì không gửi ra, vì kênh chung có thể có người ngoài nhóm đó.
- Loại gửi cho từng người (thanh toán, vai trò, giao việc…) không có trong bảng, nên không bao giờ ra kênh chung.
- Tiêu đề và nội dung lấy từ thông báo trong app, đã viết theo `docs/wording.md`. Không thêm chữ mới ngoài nhãn nút "Mở trên HBAC" và tiền tố `[Staging]`.

## 3. Gửi theo từng nền tảng (`api/src/webhooks/`)

Tổ chức như `api/src/mail/`. Phần dựng nội dung là hàm thuần, có test; phần gửi là một `fetch` có `redirect: 'manual'` và `AbortSignal.timeout(5000)`.

- **`ntfy.ts`:** `POST <origin>/` với JSON `{ topic, title, message, click, tags }` (JSON API, nên tiếng Việt có dấu không bị hỏng trong header). Gửi kèm `Authorization: Bearer` khi kênh có token.
- **`discord.ts`:** `POST <webhook URL>?wait=true`, thêm `&thread_id=` khi có thread. Gửi một embed (tiêu đề gắn link, mô tả, footer tên CLB) kèm **`allowed_mentions: { parse: [] }`**, để chữ trong khoản hay thông báo không thể gọi `@everyone`.
- **`telegram.ts`:** `POST https://api.telegram.org/bot<token>/sendMessage`, `parse_mode: 'HTML'` có escape `& < >`, tuỳ chọn `message_thread_id`, nút inline "Mở trên HBAC". Có thêm `findTelegramChats`, gọi `getUpdates` ở server để admin chọn nhóm vừa nhắn cho bot mà không phải tự tìm Chat ID.
- **`generic.ts`:** `POST` JSON `{ id, kind, title, body, url, occurredAt, club }`, kèm `X-HBAC-Event` và `X-HBAC-Timestamp`. Khi kênh có khoá ký, gửi thêm `X-HBAC-Signature: sha256=<hex>`, là HMAC-SHA256 trên `<timestamp>.<body>`; có timestamp thì bên nhận chống được việc gửi lại tin cũ.
- Mỗi lần gửi trả về `ok`, `retry` (kèm số giây chờ nếu có) hoặc `dead` (cấu hình hỏng).

## 4. An toàn

- **Kiểm địa chỉ khi lưu và trước mỗi lần gửi (`webhooks/safety.ts`):**
  - Discord: host `discord.com` hoặc `discordapp.com`, đường dẫn `/api/webhooks/<id>/<token>`.
  - Telegram: không nhận URL, luôn gọi `api.telegram.org`.
  - ntfy và generic: chỉ `https`, không cho host là IP, `localhost`, `*.local` hay `*.internal`, không có `user:pass@`, không trỏ về `hbac.io.vn` hoặc `staging.hbac.io.vn`.
  - Worker vốn không gọi được vào mạng nội bộ, nên lớp chặn chính là danh sách host cho phép và `redirect: 'manual'`. Không có bước kiểm DNS.
  - ntfy: topic phải khớp `^[A-Za-z0-9_-]{1,64}$`. Màn hình cảnh báo khi dùng `ntfy.sh` mà không có token: topic công khai, ai biết tên là đọc được.
- **Bí mật không quay về trình duyệt.** API chỉ trả `hasSecret` và 4 ký tự cuối. Khi sửa, để trống ô bí mật nghĩa là giữ khoá cũ. `cleanWebhookError()` xoá token và URL khỏi lỗi trước khi ghi vào `last_error`, outbox và nhật ký.
- **Staging:** tiêu đề mọi tin có tiền tố `[Staging]`. Staging có dữ liệu riêng (`staging:refresh` chỉ nạp dữ liệu giả), nên kênh chỉ tồn tại khi có người tạo trên staging. Có test giữ việc `staging-refresh` không chép `webhook_channels`.
- **Development:** `WEBHOOK_TEST_ORIGIN` cho phép `http://127.0.0.1` để e2e bắn vào sink local. Biến này chỉ có tác dụng khi `ENVIRONMENT` là `development`, cùng cách với `GOOGLE_API_BASE`.

## 5. Hàng đợi, giới hạn Workers Free, thử lại

- **Điểm nối duy nhất là `domain/inbox.ts`.** Sau khi ghi thông báo, `deliver`, `deliverEach` và `sendAnnouncement` gọi `queueWebhooks(env, rows)` trong `try/catch`. Hàm này lọc loại theo `CLUB_WEBHOOK_KINDS` và người nhận, gom nhóm theo `(kind, link, title)`, rồi `INSERT OR IGNORE` một dòng cho mỗi kênh khớp. Mọi việc chạy trong `env.defer`, nên không làm chậm câu trả lời.
- **Gửi:** `drainWebhooks(env, limit)` lấy hàng bằng `UPDATE … RETURNING` (lượt lấy cũ quá 3 phút thì được lấy lại).
  - Gọi qua `env.defer` ngay sau khi ghi, tối đa 5 tin.
  - Gọi trong `mailTick`, tối đa 10 tin, cho phần dư và lượt thử lại.
  - Mức 5 và 10 giữ tổng `fetch` mỗi lần chạy dưới trần 50 subrequest của gói Free, chừa chỗ cho mail. Thời gian chờ mạng không tính vào CPU.
- **Thử lại:**
  - `429`: chờ theo `Retry-After` hoặc `retry_after` (tối đa 1 giờ), không tính là một lần thử.
  - `5xx`, timeout, lỗi mạng: thử lại sau 1, 5, rồi 15 phút, sau đó `failed`.
  - `401`, `403`, `404`, `410` (webhook bị xoá hoặc token thu hồi): **tắt kênh ngay**, ghi `disabled_reason`, ghi `WARN` vào nhật ký.
  - `400` lặp 5 lần liên tiếp: cũng tắt kênh. Gửi thành công thì đặt `failures` về 0.

## 6. API, quyền và giao diện

**Action** (`settings.manage`, khai trong `actions.ts`, handler trong `routes/handlers.ts`, thêm vào `mock-transport.ts`):

| Action | Hiệu ứng live (`live/effects.ts`) |
|---|---|
| `listWebhookChannels`: kênh kèm trạng thái, lần gửi gần nhất, lỗi gần nhất | đọc |
| `saveWebhookChannel`: tạo hoặc sửa | topic `settings` |
| `deleteWebhookChannel` | topic `settings` |
| `testWebhookChannel`: gửi một tin thử, trả lỗi bằng tiếng Việt | `none` (không ghi gì) |
| `findTelegramChats` | `none` (chỉ đọc) |

Mỗi lần tạo, sửa hay xoá kênh ghi một dòng nhật ký (`WEBHOOK_SAVE`, `WEBHOOK_DELETE`), không chứa bí mật.

**Giao diện:** Cài đặt, nhóm Hệ thống, mục **Kênh ngoài** (`?settings=webhooks`, chunk của `ClubSection`). Dùng `settings-ui.tsx`, `Modal size="form"`, `Select`, `Switch`, `MoreMenu`, `useConfirm`, `useToast`, chế độ tối, không dùng `·` và `—`. Đọc `modern-web-guidance` trước khi làm.

- **Danh sách:** tên, nền tảng, công tắc bật, số loại đang nhận, lần gửi gần nhất. Kênh lỗi hoặc tự tắt hiện lý do bằng chữ. Nút ⋯ có Sửa, Gửi thử, Xoá.
- **Form:**
  - Chọn nền tảng, rồi hiện đúng các ô của nền tảng đó kèm một dòng hướng dẫn (Discord: Cài đặt kênh → Tích hợp → Webhook; Telegram: @BotFather, rồi nút "Tìm nhóm"; ntfy: máy chủ và topic).
  - Chọn loại thông báo theo hai nhóm của mục 2.
  - Nút Gửi thử báo lỗi ngay trong form.

## 7. Giai đoạn 2 (plan riêng, chỉ ghi ràng buộc)

Mỗi thành viên tự gắn tối đa 2 kênh riêng (ntfy, Telegram, Discord) trong Cài đặt → Thông báo, theo 4 nhóm `MAIL_GROUPS`, áp dụng quy tắc `memberSkip`. Bắt buộc:

- Kênh ntfy cá nhân phải có token hoặc topic ngẫu nhiên do server tạo.
- Tin cá nhân chỉ có tiêu đề và link.
- Bản đồ dữ liệu cá nhân ghi rõ đây là dữ liệu gửi sang bên thứ ba.

Phần này sẽ thêm cột `member_id` vào `webhook_channels`.

## 8. Commit và nghiệm thu

1. **Nền:** migration 0077, contract (`webhooks.ts`, `CLUB_WEBHOOK_KINDS`), `safety.ts`, bốn adapter. Unit test cho payload từng nền tảng, escape HTML, `allowed_mentions`, chữ ký HMAC, danh sách host cho phép, xoá bí mật khỏi lỗi.
2. **Hàng đợi:** `queueWebhooks` trong `inbox.ts`, `drainWebhooks`, `mailTick`, dọn hằng giờ, các action, `effects.ts`. Test D1: một tin cho mỗi kênh khi gửi cho nhiều người, bỏ qua người nhận không phải cả CLB, lấy hàng không trùng, thử lại, tắt kênh khi 401/404, công tắc tổng. Phải xanh `contract.test`, `live-effects.test`, `no-separators.test` và test giờ Việt Nam trong SQL.
3. **Giao diện và e2e:** `e2e/tests/webhooks.spec.ts` chạy qua Worker và D1 thật, bắn vào sink trong `e2e/server.mjs`. Kiểm tạo, sửa, tắt, gửi thử, xoá; thông báo cả CLB đến được sink, còn thông báo cho một vai trò thì không; thành viên thường bị `403`. Kiểm axe, 390 và 1280 px, sáng và tối. Ngân sách entry không đổi vì mục này nằm trong chunk của Cài đặt.
4. **Tài liệu:** `AGENTS.md` (mục Notifications), mục mới trong `docs/decisions.md`, một dòng trong bảng bằng chứng rà soát dữ liệu cá nhân.

Mỗi bước là một PR vào `staging`, CI xanh rồi mới merge. Thử trên staging với ntfy, Discord và Telegram thật, rồi xin duyệt riêng trước khi lên `main`.

## 9. Mặc định đã chọn (đổi được khi duyệt)

- **Chỉ làm Giai đoạn 1.** Giai đoạn 2 cần quyết định về dữ liệu cá nhân trước.
- **4 nền tảng: ntfy, Discord, Telegram, Webhook chung.** Slack và Mattermost cần payload riêng, để sau.
- **Telegram: mỗi kênh một token bot**, không cần cấu hình bot chung. Một CLB vẫn có thể dùng một bot cho mọi kênh, chỉ cần dán cùng token.

---

# Plan DT: Chuẩn hóa kiểu tab trên toàn bộ màn hình (đã duyệt triển khai)

## Kiểu hiển thị

Đưa các hàng tab và hàng chọn chế độ một lựa chọn về **một thanh chung, dáng chữ nhật bo góc nhẹ**. Dùng kiểu thanh `Tabs` hiện có làm chuẩn: nền chung, các mục nằm sát trong thanh, mục đang chọn có nền nổi, nhãn và số đếm đọc rõ. Ảnh Sự kiện anh gửi là mẫu hiện trạng cần đổi: **Tất cả 3 / Sắp tới 0 / Đã qua 3** đang là ba nút bo tròn rời, mỗi nút có viền riêng. Sau khi đổi, cả ba nằm trong cùng một khung chữ nhật bo nhẹ; nền nổi đánh dấu mục đang chọn và số đếm vẫn nằm cạnh nhãn. Dùng cùng kiểu cho **Khoản / Thanh toán / Xử lý** trong plan Thu/Chi.

## Phạm vi và cách làm

1. **Rà toàn bộ màn hình**: lập danh sách các chỗ dùng `Tabs`, `ViewTabs`, `FilterPills`, `HubNav` và hàng tab tự dựng, gồm màn chính, màn con, dialog và trang công khai có hàng tab. Ghi vị trí, vai trò của điều khiển, bố cục trên điện thoại và ngoại lệ dựa trên hành vi. Một hàng chọn đúng một chế độ hiển thị dùng kiểu thanh chung. Ô lọc nhiều lựa chọn, chip trạng thái, thẻ số liệu và nút hành động giữ vai trò hiện tại.
2. **Tái sử dụng kiểu giao diện chung**: dùng số đo, màu sáng/tối và trạng thái focus của UI kit. Tab đổi nội dung giữ ngữ nghĩa tab; bộ lọc một lựa chọn như Sự kiện giữ ngữ nghĩa bộ lọc, số đếm và URL; liên kết giữa các trang vẫn dùng link. Chia sẻ kiểu dáng ở component chung, không viết lại từng hàng ở từng màn. Giữ các bộ lọc trên điện thoại đang mở qua nút Lọc theo Plan DM; áp dụng kiểu thanh chung ở chỗ hàng lựa chọn được hiển thị.
3. **Áp dụng toàn hệ thống**: sửa Sự kiện làm ca đối chiếu đầu tiên, sau đó rà từng nhóm màn qua component chung và chuyển các hàng tự dựng cần đổi. Kiểm trạng thái đang chọn, hover, focus, dấu báo và số đếm. Tại màn hẹp, hàng ngắn vừa chiều ngang; hàng dài cuộn trong chính thanh và đưa mục đang chọn vào tầm nhìn. Giữ thứ tự, nhãn, quyền, hành vi bấm và các điều khiển sắp xếp hiện có.
4. **Nghiệm thu**: đối chiếu ảnh trước/sau ở 360, 390, 768 và 1280 px, sáng/tối. Kiểm bàn phím theo từng loại điều khiển, axe, tràn ngang, nhãn dài và link mở thẳng vào mục cuối. Test hồi quy phải xác nhận Sự kiện lọc và đặt lại trang đúng, các màn nhiều tiêu chí vẫn mở được Lọc trên điện thoại và Thu/Chi giữ phân trang theo từng mục.
5. **Quy tắc repo**: sau khi duyệt, cập nhật quy tắc giao diện về `FilterPills` và `ViewTabs` để hình thức mới thành chuẩn. Trước triển khai UI đọc modern-web-guidance. Code, comment và commit bằng tiếng Anh; UI tiếng Việt. PR vào staging, CI xanh trước khi merge, kiểm lại staging sau deploy.

---

# Plan DU: Thu/Chi hợp nhất Khoản, Thanh toán và Xử lý (đã duyệt triển khai)

## Mục tiêu và căn cứ

Đưa Duyệt vào Thu/Chi và sắp lại luồng để thành viên tìm được khoản, trả tiền hoặc xử lý việc đang chờ ngay trong một mục điều hướng. Đối chiếu code staging tại commit 434839d, đã có phân trang toàn bộ lịch sử thanh toán của PR #132. Hiện Thu/Chi có phạm vi Của tôi/Toàn CLB, Thanh toán mở bằng URL riêng trong /bills, còn Duyệt có mục menu riêng và hai chế độ Cần xử lý/Đã xử lý.

Đề xuất này thay vị trí điều hướng của Plan BV. Giữ cách tính Cần xử lý, phạm vi Đã xử lý, quyền theo từng khoản, xác nhận từ người ứng, chi quỹ và xử lý trong hộp chi tiết như các quyết định hiện hành. Giữ quy tắc Plan BX cho danh sách xử lý và phân trang hiện tại cho danh sách khoản, lịch sử thanh toán. Không có migration hay thay đổi API tài chính dự kiến.

## 1. Bố cục đề xuất

Một khung Thu/Chi, một nút Tạo khoản theo quyền hiện có, một hàng điều hướng cấp màn. Trên máy tính đặt điều hướng dưới tiêu đề và hành động tạo ở góc phải. Trên điện thoại dùng tiêu đề khung app, ba mục ngắn trên một hàng, nút tạo đi theo vị trí hiện hành của app. Bộ lọc và tìm kiếm nằm trong nội dung từng mục; dùng kit hiện có, không xếp nhiều thanh dính.

| Mục ở Thu/Chi | Nội dung | Điều khiển |
|---|---|---|
| **Khoản** | Khoản mình tạo hoặc ứng tiền; người có `bills.viewAll` xem được Toàn CLB | Của tôi mặc định, Toàn CLB theo quyền. Giữ lọc theo trạng thái, loại, còn người chưa trả, tìm kiếm, phân trang, nhắc theo khoản và nhắc hàng loạt. Dòng bản nháp chỉ hiện ở Của tôi. |
| **Thanh toán** | Phần mình cần trả và toàn bộ phần mình đã trả | Chưa xong giữ nhóm theo người ứng, QR và nút Đã chuyển. Đã xong giữ tìm không dấu, nhóm tháng theo ngày trả, tổng kết quả lọc và phân trang từ máy chủ của #132. |
| **Xử lý** | Việc tài chính đang chờ mình và những khoản mình đã xử lý | Cần xử lý mặc định, Đã xử lý giữ bộ lọc theo hành động. Mỗi khoản một dòng. Chọn nhiều theo cùng loại, thao tác cá nhân trong hộp chi tiết. |

- Khi mở Thu/Chi từ menu, mặc định vào Khoản → Của tôi. Người mới trống danh sách vẫn thấy đủ ba mục và nút Tạo khoản nếu đủ điều kiện; đề xuất bỏ tự chuyển sang form để họ có thể vào Xử lý và Thanh toán. Thay mặc định mở form của Plan BT. Luồng Tạo khoản trực tiếp vẫn mở đúng form, bản nháp và bước đang làm.
- Trong Khoản → Của tôi giữ một dòng tóm tắt số cần trả/đã báo chuyển nếu có, dẫn qua Thanh toán → Chưa xong; phần tóm tắt theo từng người nằm ở Thanh toán. Dùng mục Thanh toán làm lối vào ổn định cho cả người không có khoản tự tạo. Bỏ chip dẫn trùng “Tôi đã trả”. Mọi mail mới dùng URL chuẩn; các liên kết đã gửi vẫn mở được trong thời gian chuyển tiếp.
- Trong Thanh toán, nếu người khác báo đã chuyển cho mình, có lối sang Xử lý → Cần xử lý. Khoản còn chờ người khác trả tiếp tục nằm ở Khoản → Của tôi với bộ lọc tương ứng. Kiểm hai tình huống này riêng để nhãn dẫn đúng việc.
- Chuyển chấm đỏ của mục Duyệt sang Thu/Chi trên menu ngang/dọc và thiết bị nào đang có dấu tương ứng. Mục Xử lý chỉ hiện số khoản đang chờ mình, kể cả khi đang xem Đã xử lý; dùng số khoản duy nhất theo dữ liệu máy chủ, không cộng ba số đếm nếu một khoản xuất hiện ở nhiều loại việc. Số chính xác trên mục chỉ dùng dữ liệu sẵn có hoặc truy vấn nhẹ khi cần, không tải cả danh sách. Bỏ mục Duyệt độc lập khỏi điều hướng sau khi các lối vào mới hoạt động.

## 2. Điều hướng và liên kết đã gửi

Dùng URL làm nguồn trạng thái. Chọn `section` cho cấp màn để giữ ngữ nghĩa các tham số lọc hiện có.

| Đích | URL đề xuất |
|---|---|
| Khoản của tôi / Toàn CLB | `/bills` / `/bills?scope=club` |
| Thanh toán chưa xong / đã xong | `/bills?section=payments` / `/bills?section=payments&view=history` |
| Cần xử lý / Đã xử lý | `/bills?section=work` / `/bills?section=work&tab=done` |

- Giữ /approvals như địa chỉ tương thích có xác thực, điều hướng replace sang đích mới, tránh thêm một bước Back. Giữ `bill`, `q` và bộ lọc cùng nghĩa. `todo`/rỗng/giá trị lạ và `payments`, `bills`, `refunds` vào Cần xử lý; `done` giữ `chip` và tìm kiếm; `unsettled`/ `track` sang Khoản còn người chưa trả, `others` sang Toàn CLB, `mine` sang Của tôi. Tiếp tục nhận đường dẫn tiếng Việt đã gửi từ bảng legacyPath. Người thiếu `bills.viewAll` mở URL phạm vi CLB sẽ về phạm vi của mình, kể cả khi quyền bị thu hồi giữa phiên; không tái sử dụng dữ liệu cache của Toàn CLB để vẽ mục này.
- `?payment=1` và `?payment=1&view=history` tiếp tục mở đúng chế độ, giữ `debtPage`, `debtSize`, tìm kiếm, mã khoản và hash trỏ nhóm người ứng. Link `/bills?bill=...` không chỉ định mục vẫn mở chi tiết từ Khoản; link từ Xử lý giữ ngữ cảnh Xử lý. Giữ xử lý UUID và ID số cũ, link không hở sự tồn tại của khoản ngoài quyền, lỗi mạng có Thử lại.
- Dùng cùng bộ dựng link và quy tắc chuẩn hóa giữa router, prefetch, mail/thông báo mới, Việc của bạn, Thống kê và đường quay lại sau chuyển qua app ngân hàng. Chính sách Back/Forward: chuyển mục và chế độ tạo bước điều hướng, gõ tìm kiếm cập nhật bằng replace, bộ lọc từng mục không áp chéo; Back khôi phục mục, tìm kiếm và trang trước đó. Đóng hộp chi tiết giữ bộ lọc và trang gốc. Liên kết cũ tiếp tục hoạt động khi trình duyệt tải lại hoặc sau đăng nhập.

## 3. Phân quyền, tải dữ liệu và thao tác

- Một khung chung, ba phần nội dung tái sử dụng từ BillsList, MyPayments và Approvals. Chỉ phần đang xem truy vấn danh sách của nó. Cập nhật route preload/prefetch theo `section`, tránh dựng hoặc tải cả ba danh sách ngay khi vào Thu/Chi. Giữ invalidation và kênh live hiện có của tiền; thử cập nhật đồng thời hai tab sau duyệt, báo chuyển, xác nhận và hoàn ứng.
- Xử lý là mục cho thành viên có phiên, bao gồm cựu thành viên còn xử lý khoản cũ theo quyền hiện hành. Phần người ứng xác nhận đúng khoản của họ; `bills.approve` duyệt khoản; `fund.pay` chi quỹ; `bills.viewAll` cho phạm vi Toàn CLB theo rule hiện hành. Máy chủ vẫn quyết định từng dòng và hành động; nút chỉ đọc dữ liệu hành động hiện có. Giữ phân loại nhóm, điều kiện lựa chọn hàng loạt, xác nhận, lý do và minh chứng. Đã xử lý chỉ gồm thao tác của chính người xem.
- Giữ giới hạn và cảnh báo của Xử lý theo Plan BX. Khi có trên 100 khoản ở nhóm đang xem, hiện chỉ dẫn tìm kiếm toàn bộ trên máy chủ. Lịch sử thanh toán giữ đầy đủ phân trang, kiểm 10/20/50/100 trên desktop, 10 trên điện thoại, số dư trang cuối và các khoản sau dòng 200; danh sách đủ một trang giữ cách ẩn thanh phân trang hiện hành.

## 4. Các commit và nghiệm thu

1. **Điều hướng và liên kết**: hàm chuẩn hóa và kiểm thử bảng URL cũ/mới, lối vào từ mail, thông báo, Việc của bạn, ngân hàng và các màn khác; giữ xác thực, noindex và tương thích route.
2. **Khung Thu/Chi**: điều hướng cấp màn, trình bày responsive của Khoản/Thanh toán/Xử lý, trạng thái rỗng và quyền. Chuyển dấu báo và bỏ mục Duyệt cũ khi đã có lối vào tương đương. Cập nhật prefetch, preload và điều hướng sau Tạo khoản.
3. **Kiểm thử luồng**: mở một khoản từ link cũ khi còn quyền và sau khi bị thu hồi quyền, thành viên thường xác nhận phần mình ứng, người có quyền duyệt/hoàn quỹ, người chỉ có quyền xem CLB, cựu thành viên, quyền thay đổi giữa phiên. Chạy luồng Chọn nhiều, xác nhận huỷ hoặc lỗi một phần, thao tác hai tab, Back/Forward xuyên các mục, danh sách trống, lịch sử sau dòng 200, tải lại qua link có trang và bộ lọc. Đối chiếu e2e liên quan Thu/Chi, Duyệt, home, link cũ và lịch sử thanh toán.
4. **So giao diện và tải dữ liệu**: 360, 390, 768 và 1280 px, sáng/tối. Kiểm axe, bàn phím, focus khi đổi mục/đóng hộp, dấu báo, không tràn ngang, không lặp tiêu đề và không tăng bundle entry quá ngân sách. Kiểm network khi mở từng mục, không tải đồng thời các danh sách.
5. **Quy tắc repo**: đọc quyết định và các rule theo phạm vi trước khi sửa; chạy modern-web-guidance trước triển khai UI. Tiếng Việt cho UI; code, comment và commit tiếng Anh. Commit theo mẫu loại và Plan của CONTRIBUTING.md sau khi chốt mã plan. Chạy typecheck cả e2e, lint, unit, build, budget và CI e2e trên PR từ nhánh tách ở staging. Nếu GitHub không tạo check, chẩn đoán CI trước khi merge. Sau duyệt và merge, theo dõi deploy staging, chạy smoke test với các tài khoản theo quyền và ghi kết quả. Chỉ lên main khi được duyệt riêng.

**Đã chốt triển khai**: ba mục chính Khoản/Thanh toán/Xử lý. Ưu tiên URL chuẩn và cập nhật toàn bộ nguồn sinh liên kết mới. Giữ Plan BX cho Xử lý.

---

# Thanh toán của tôi — phân trang toàn bộ lịch sử (chờ duyệt)

## Mục tiêu và phạm vi

Giữ hai chế độ “Chưa xong” và “Đã xong” trong “Thanh toán của tôi”, cùng khung với Thu/Chi. Giữ đường dẫn /bills?payment=1 và /bills?payment=1&view=history, cùng các liên kết ?bill= đã gửi. “Đã xong” xem và tìm được toàn bộ phần đã trả của chính mình, kể cả sau 200 dòng. “Chưa xong” vẫn hiển thị đầy đủ theo người ứng để một lượt chuyển bao trọn các khoản đang cần trả cho người đó. Giữ QR, thao tác “Đã chuyển”, xác nhận của người ứng và quyền mở chi tiết khoản hiện hành.

Hiện getMyDebts trả toàn bộ phần chưa xong và tối đa 200 phần đã trả theo mã khoản. MyPayments cắt trang trên tập này. BillsPage chỉ có thanh lọc khi danh sách khoản đã tạo/ứng tiền có dữ liệu và có thể đưa thành viên sang Tạo khoản khi hết nợ. OwedCard ẩn khi hết nợ và các nút của thẻ đều trỏ tới màn thanh toán.

## 1. API và dữ liệu

- Thêm action session getMyPaymentHistory với đầu vào page, pageSize, q, focusBillId tùy chọn. Trả items, page thực tế, pageSize, totalCount, totalAmount, focusFound. Mỗi hàng chỉ gồm mã và UUID khoản, mô tả, ngày khoản, ngày trả, tên người ứng và số tiền phần của mình. Truy vấn luôn lấy member_id từ phiên, chỉ lấy split PAID của khoản OPEN/DONE. Riêng tra vị trí focus cũng giữ cùng điều kiện; kết quả giống nhau với khoản không tồn tại hoặc không thuộc tập của thành viên.
- Thêm action session getMyOutstandingPayments dùng chung truy vấn phần chưa xong và ngưỡng nhắc từ getMyDebts, trả debts, totalDebt và hasPaidHistory qua EXISTS cùng điều kiện lịch sử. Chuyển tất cả nơi đọc phần chưa xong sang hook này, gồm OwedCard và điều kiện tự chuyển sang Tạo khoản. Giữ nguyên getMyDebts cũ cho client đang mở khi deploy. Đồng bộ kiểu, action, handler, mock và fixture. Các query mới tham gia cùng cơ chế invalidation của Thu/Chi sau thao tác và tín hiệu live.
- Phân trang phía D1 theo trang đánh số, LIMIT/OFFSET sau khi áp dụng cùng điều kiện cho hàng, COUNT, SUM và tra vị trí. Dùng batch đọc để các kết quả của một phản hồi cùng ảnh chụp dữ liệu. Thứ tự ngày trả có giá trị trước, ngày trả giảm dần, mã khoản giảm dần; NULL và chuỗi rỗng cùng ở cuối. Giới hạn cỡ trang 10/20/50/100, mặc định 20; số trang dương an toàn được kẹp về trang cuối trước khi tính offset. Tập rỗng trả trang 1, tổng 0. Kiểm thử sắp thứ tự khi trùng ngày và xử lý cả dữ liệu cũ thiếu ngày.
- Tìm không dấu theo mô tả và tên hiện tại của người ứng, cùng số khoản (hỗ trợ #123). Chuẩn hóa tiếng Việt giống foldText, kể cả Đ/đ và Unicode tổ hợp. Spike trước PR API để chọn cách tìm SQL có kiểm thử tương đương foldText trên D1; nếu cần cột chuẩn hóa thì ghi rõ migration, backfill, đường cập nhật khi sửa mô tả hoặc đổi tên và cách kiểm tính nhất quán trước khi triển khai. Bind tham số, coi % và _ nhập vào là ký tự nguyên văn, giới hạn độ dài q. Tìm trước phân trang và tổng hợp; không tải toàn bộ lịch sử xuống trình duyệt.
- Đo EXPLAIN QUERY PLAN, rows_read và độ trễ trên staging cho trang đầu/cuối, tìm kiếm và liên kết sâu. Dùng dữ liệu thử từ 1.000 phần đã trả trở lên, có nhiều thành viên. Đánh giá chỉ mục theo member_id, paid_status và thứ tự ngày/mã; bổ sung migration nếu kế hoạch truy vấn hoặc số đo cho thấy cần. COUNT/SUM và tìm theo chuỗi con có thể đọc qua lịch sử của chính thành viên; ghi số đo thực tế trong PR.

## 2. Điều hướng và trình bày

- Thu/Chi, phạm vi “Của tôi”: chip “Tôi đã trả” là Link cuối hàng desktop, nằm cạnh nhóm lọc, có mũi tên, không chấm trạng thái hay số đếm. Trên điện thoại có mục trong bộ lọc khi thanh lọc hiện. Khi danh sách khoản đã tạo/ứng tiền rỗng, đặt link trực tiếp trong trạng thái rỗng ở cả hai cỡ màn. Khi hasPaidHistory là true, giữ người dùng ở Thu/Chi dù không còn nợ, không có khoản đã tạo và không có bản nháp. Khi đang tải hoặc chưa đọc được trạng thái có lịch sử, tránh chuyển trang sớm; cho thử lại khi lỗi. Giữ hành vi Tạo khoản hiện tại cho người đủ điều kiện đã xác định chưa có lịch sử.
- “Thanh toán của tôi” dùng PageHeader, lối quay về Thu/Chi và khung một cột. Hai chế độ đồng bộ với URL; Back/Forward, tải lại và mở link trực tiếp khôi phục đúng chế độ. Giữ điều kiện hiện nút Tạo khoản của Thu/Chi.
- Tái sử dụng phần trình bày OwedCard. Trong “Chưa xong”, nút Chuyển tiền dẫn tới PayGroups và mỗi hàng dẫn tới nhóm người ứng tương ứng; vẫn hiện số đã báo chuyển nếu đã báo hết. “Chưa thanh toán cho bạn” giữ nguồn và điều kiện truy cập hiện tại, đổi link sang /approvals?tab=todo. Giữ thao tác theo nhóm và các trạng thái chờ xác nhận.
- “Đã xong” dùng một danh sách responsive. Mỗi hàng hiện mã, mô tả, người ứng, ngày khoản, tiền và ngày trả dd/mm/yyyy; mở chi tiết từ hàng bằng điều khiển có bàn phím. Nhóm theo tháng trả trong từng trang, lặp tiêu đề nếu một tháng kéo qua ranh giới trang. Thiếu ngày vào “Chưa ghi ngày trả”. Chân danh sách ghi khoảng đang xem và tổng số khoản, tổng tiền trên toàn bộ kết quả của bộ lọc hiện tại.
- Dùng PageBar và quy ước phân trang của repo: trước/sau, trang hiện tại, chọn trang và cỡ trang trên desktop, điều khiển gọn trên điện thoại. URL giữ debtPage, tham số cỡ trang hiện hành do pagingKeys('debt') xác định và q; dùng mặc định khi tham số sai. Tìm kiếm có ô nhập phản hồi ngay và cập nhật URL sau khoảng chờ ngắn; đổi q hoặc cỡ trang về trang 1, lật trang ghi lịch sử trình duyệt. Chuẩn hóa URL bằng replace khi vượt trang cuối sau cập nhật dữ liệu. Giữ chiều cao hợp lý khi chuyển trang, báo đang tải, lỗi có Thử lại và phân biệt lịch sử rỗng với không tìm thấy.
- Liên kết ?bill=: tiếp tục resolve bằng useBillLink. Nếu khoản còn cần trả hoặc chờ xác nhận, chuyển đúng chế độ và cuộn tới hàng. Nếu đã trả, tra vị trí theo toàn bộ lịch sử của mình với cùng cỡ trang và cùng thứ tự SQL. Khi bộ lọc che khoản, xóa q để đưa người dùng tới hàng; chỉ cuộn và nháy sau khi trang đích đã render. Nếu khoản được phép mở nhưng không thuộc một trong hai danh sách, mở chi tiết như hiện tại. Giữ xử lý link hỏng, lỗi tạm và giảm chuyển động. Mỗi lần nhận liên kết mới xử lý một lần, sau đó người dùng có thể lọc và lật trang bình thường.

## 3. Triển khai và nghiệm thu

1. API, hợp đồng, mock, truy vấn và kiểm thử D1. Kiểm quyền giữa hai thành viên, tập trên 200 dòng, ngày trùng/thiếu, tìm tiếng Việt, tổng tiền theo bộ lọc, cỡ trang sai, trang cuối và vị trí khoản sau dòng 200. Chốt spike tìm kiếm và số đo trước khi nối UI.
2. Nối hook, invalidation và điều hướng Thu/Chi. Kiểm người chỉ từng trả tiền, alumni, người mới, danh sách rỗng và lỗi tải. Kiểm mọi lối vào trên điện thoại và desktop.
3. Dựng lại danh sách hai chế độ, PageBar, URL và liên kết sâu. E2E qua các trang 1/2/cuối, đổi cỡ 10/20/50/100, tải lại, Back/Forward, tổng có/không lọc, hết kết quả và tự kẹp trang sau thay đổi trạng thái. Kiểm liên kết từ thông báo tới khoản sau dòng 200 khi đang tìm một từ khác, cùng ca khoản đang nợ, khoản không nằm trong hai tập và link cũ/hỏng.
4. Chạy typecheck, lint, unit, build và e2e qua Worker/D1; giữ xanh money, link-gone, home-hub và Thu/Chi. Rà bộ quy ước UI và dùng modern-web-guidance trước khi triển khai HTML/CSS/client-side JS. Chụp trước/sau ở 360, 390, 768 và 1280 px, sáng/tối; kiểm axe, bàn phím, focus và tràn ngang. Thử trên staging, ghi kết quả và số đo trong PR. Production cần duyệt riêng.

Plan này đề xuất giữ nguyên hai chế độ, dùng nhãn “Tôi đã trả”, nhóm theo ngày trả và phân trang toàn bộ ở máy chủ. PR plan vào staging để duyệt trước khi triển khai code.

---

## Rà soát và nâng mức bảo vệ dữ liệu cá nhân của HBAC (02/12/2026, đã duyệt, đang thực hiện)

Thứ tự thực hiện: **P0** cô lập ngay khi có bằng chứng lộ dữ liệu hoặc truy cập trái phép đang diễn ra. **P1** sửa lỗi có thể ảnh hưởng nhiều thành viên, ưu tiên thu hồi và đặt lại mật khẩu, cách ly dữ liệu giữa các phiên, luồng production sang staging và phụ thuộc chạy trên website. **P2** giảm dữ liệu gửi ra ngoài, củng cố vận hành và điều chỉnh giới hạn lưu lượng sau khi có số liệu. Phát hiện mới được nâng ưu tiên theo phạm vi ảnh hưởng thực tế.

Ngày 02/12, API Cloudflare xác nhận zone dùng **Free Website**. Phiên Wrangler hiện tại nhận HTTP 403 khi đọc managed rules, rate limiting, TLS tối thiểu và Always Use HTTPS. Chỉ chủ zone hoặc tài khoản có quyền đọc tương ứng mới xác nhận được trạng thái các mục đó. GitHub báo cả hai nhánh `main` và `staging` có `protected=false` tại thời điểm kiểm tra.

**Mục tiêu nghiệm thu.** Với mỗi loại dữ liệu cá nhân (PII), HBAC phải chỉ ra được mục đích sử dụng, ai được đọc hoặc sửa, dữ liệu đi đâu, bản sao tồn tại bao lâu và bằng chứng các giới hạn đó hoạt động. Phạm vi gồm khách, thành viên, cựu thành viên, người quản trị, tác vụ nền, dịch vụ bên ngoài và người vận hành hạ tầng. Đối chiếu quyết định nghiệp vụ trong `docs/decisions.md` và dùng lại kết quả Plan CO sau khi xác nhận chúng còn đúng ở phiên bản hiện tại.

### 1. Lập bản đồ dữ liệu và xác định phạm vi tiếp cận

Đi từ schema D1, binding KV/R2/Durable Objects, hợp đồng API và các route đăng ký tay tới nơi nhận cuối cùng. Ghi một dòng cho mỗi luồng dữ liệu, kể cả khi khách chỉ đọc trang HTML hoặc crawler lấy ảnh xem trước. Phân nhóm thông tin liên hệ, ảnh và lịch sử thành viên, điểm danh, tài khoản ngân hàng, khoản nợ, chứng từ, nội dung thư và tệp đính kèm. Kiểm kê riêng mật khẩu băm, mã khôi phục, token và khóa dịch vụ.

Mỗi dòng ghi nguồn, trường thực sự cần, mục đích, người chịu trách nhiệm, quyền đọc/ghi, nơi lưu và bản sao, bên nhận, thời hạn giữ hoặc lý do lưu lâu, cách sửa hoặc xóa theo quyết định của CLB. Đánh dấu nơi chưa biết để người phụ trách xác minh. Đối chiếu vòng đời khi một người đổi vai trò, rời CLB hoặc bị khóa, kể cả nghĩa vụ tài chính còn mở và chứng từ phải giữ.

**Ba điểm ưu tiên đã thấy trong mã nguồn.** Đây là các luồng cần đánh giá. Tình trạng dữ liệu và quyền truy cập thực tế trên Cloudflare vẫn cần xác minh.

- `tools/staging-refresh.mjs` có thể xuất toàn bộ D1 production vào tệp tạm và nạp sang staging. Kiểm tra người có quyền chạy, quyền đọc staging, dữ liệu và thông tin xác thực được mang theo, xử lý tệp tạm khi job gián đoạn. Dùng bộ dữ liệu tổng hợp cho đợt rà soát. Nếu mục đích QA chỉ cần quan hệ giữa thành viên, khoản thu/chi và chứng từ, ưu tiên fixture giữ các quan hệ đó.
- `frontend/src/lib/app-data-cache.ts` ghi AppData vào sessionStorage và `contexts/auth.tsx` lưu trạng thái đăng nhập trong localStorage. Kiểm kê đến từng trường, kiểm tra thu hồi quyền khi tab đang mở, đăng xuất và đổi tài khoản trên cùng thiết bị. Thu hẹp phần ghi xuống trình duyệt theo nhu cầu từng màn.
- `api/src/lib/qr.ts` đưa số tài khoản vào địa chỉ ảnh VietQR. `frontend/src/lib/bank-apps.ts` tạo liên kết mở ứng dụng ngân hàng. Phân biệt dữ liệu gửi khi tải ảnh với dữ liệu gửi khi người dùng chủ động mở ứng dụng. Đánh giá tạo ảnh QR tại chỗ nếu giúp giảm chia sẻ, đồng thời xác nhận QR vẫn cho đúng người nhận và số tiền bằng dữ liệu thử.

### 2. Đối chiếu quyền và các lớp bảo vệ

| Phạm vi | Việc cần kiểm tra và bằng chứng cần giao |
|---|---|
| API, dữ liệu và phân quyền | Lập ma trận action × vai trò × quan hệ với bản ghi × trường trả về. Bao phủ cả danh sách, chi tiết, tìm kiếm, thao tác hàng loạt, export, quyền tạm và kênh live. Đánh dấu theo từng endpoint chỗ kiểm tra ở Worker và test tương ứng. Kiểm tra cả đọc lẫn ghi, đặc biệt là cập nhật tài khoản nhận tiền, duyệt và hoàn ứng. |
| Xác thực và thu hồi | Theo dõi từ đăng nhập, OTP, liên kết đặt lại mật khẩu đến hết phiên, đổi mật khẩu, khóa người dùng và gỡ quyền. Kiểm tra hiệu lực trên phiên thứ hai, WebSocket đang mở, cache và tác vụ đang chờ. Đối chiếu quyền quản trị, MFA và quy trình bàn giao của tài khoản hạ tầng. |
| Web công khai, nội dung và tệp | Rà HTML dựng ở Worker, dữ liệu nhúng, API public, CDN, CSP, Markdown, HTML email, luồng nhập CSV và upload. Đối chiếu kiểm tra đầu vào, kích thước, định dạng, truy vấn có tham số và cách xử lý lỗi. Kiểm tra ảnh công khai, chứng từ, mail đính kèm và export có đúng quyền cả khi truy cập trực tiếp. |
| Dữ liệu lưu trữ và tích hợp | Đối chiếu quyền truy cập, bảo vệ khi truyền/lưu, khóa và quy trình xoay khóa cho D1, KV, R2, bản sao lưu, SMTP, Email Routing, Sheets, VietQR và các nhà cung cấp đang bật. Rà nội dung thông báo, danh sách người nhận, hàng đợi, tác vụ cron và liên kết tải tệp. Kiểm tra bản sao sau khi thu hồi quyền hoặc hết thời hạn sử dụng. |
| Hạ tầng và chuỗi cung ứng | Kiểm tra cấu hình thực của hai môi trường ở chế độ chỉ đọc, gồm host, TLS, WAF, quyền Cloudflare/GitHub, phạm vi token CI, quyền triển khai, tách bí mật và bảo vệ nhánh. Rà phụ thuộc và GitHub Actions theo phiên bản đang dùng, xác định thành phần nào chạy khi build hoặc phục vụ người dùng. Tài khoản chưa đủ quyền xác minh phần nào thì ghi rõ phần đó. |
| Nhật ký, giám sát và phục hồi | Kiểm tra quyền đọc và nội dung của Worker logs, audit log, analytics, URL, báo lỗi, mail, CI artifacts, export và backup. Dùng dấu nhận biết giả để kiểm tra rò trường. Xác định người nhận cảnh báo khi đổi quyền quản trị, xuất dữ liệu bất thường hoặc đăng nhập bị chặn hàng loạt. Thử phục hồi bản sao bằng dữ liệu tổng hợp trong môi trường cô lập. |

### 3. Ưu tiên khắc phục và kiểm chứng

1. Người phụ trách kỹ thuật ghi từng phát hiện trong danh sách hạn chế truy cập. Mỗi mục có luồng bị ảnh hưởng, nhóm người hoặc trường dữ liệu liên quan, bằng chứng đã che thông tin, phạm vi đã xác minh, mức độ, người xử lý và thời hạn. Dùng dữ liệu giả làm bằng chứng trong repo, PR, ảnh chụp và CI.
2. Ưu tiên cô lập ngay nếu xác nhận khách hoặc tài khoản sai quyền đọc được PII, sửa được thông tin nhận tiền, hoặc có bí mật đang hoạt động bị lộ. Người vận hành khoanh vùng tính năng hoặc khóa bị ảnh hưởng, bảo toàn nhật ký cần thiết và báo người phụ trách CLB đánh giá phạm vi, người bị ảnh hưởng và việc thông báo. Đối với các phát hiện còn lại, xếp thứ tự theo độ nhạy, số người liên quan, khả năng xảy ra và khả năng khôi phục.
3. Sửa theo nguyên nhân chung. Ví dụ, thu hẹp trường ở truy vấn hoặc DTO dùng chung, đặt kiểm tra theo bản ghi ở Worker, tách quyền đọc tệp, hoặc bỏ trường khỏi log/cache. Với mỗi lỗi, thêm kiểm thử hồi quy dùng hai thành viên giả và vai trò liên quan. Kiểm tra đồng thời người có quyền hoàn thành nghiệp vụ, người khác bị từ chối và trường riêng tư vắng mặt trong dữ liệu trả về.
4. Đưa từng nhóm sửa qua PR vào staging. Chạy bộ kiểm tra hợp đồng, phân quyền, public surface, cache, export, mail và e2e tương ứng. Kiểm chứng đổi người dùng trên cùng trình duyệt, gỡ quyền khi phiên đang mở, QR/hoàn ứng và truy cập web công khai. Ghi cách quay lui trước khi đưa đúng bản đã thử lên production. Với thay đổi quyền, khóa hoặc dữ liệu, cách quay lui phải duy trì biện pháp cô lập đã áp dụng.
5. Bàn giao bản đồ PII, ma trận quyền có liên kết test, danh sách phát hiện và trạng thái sửa, bằng chứng kiểm lại sau triển khai, người phụ trách sự cố và lịch kiểm tra lại. Chỉ đóng phát hiện khi bản sửa qua kiểm thử và được xác nhận ở môi trường đích. Tách rõ mục chưa xác minh, rủi ro còn lại và quyết định cần chủ hệ thống. Rà lại quyền quản trị, token dịch vụ và bản sao dữ liệu hàng quý, cập nhật bản đồ khi thêm tích hợp hoặc trường PII.

### 4. Cấu hình tường lửa ứng dụng cho HBAC

HBAC phục vụ cả trang công khai và nghiệp vụ thành viên qua một Cloudflare Worker. Đặt lớp lọc HTTP tại Cloudflare trước Worker. Worker tiếp tục xác thực phiên, kiểm tra quyền theo vai trò và quyền trên từng khoản thu/chi. Cấu hình Wrangler đã tắt cả địa chỉ workers.dev lẫn URL preview ở hai môi trường. Trạng thái WAF thực tế của zone cần được đọc từ Cloudflare.

1. **Xác minh cấu hình đang chạy.** Đọc gói dịch vụ, bộ quy tắc đang áp dụng, ngoại lệ, hạn mức quy tắc còn trống và Security Events của zone. Trên gói Free, Cloudflare triển khai Free Managed Ruleset mặc định. Đối chiếu trạng thái thực tế trước khi đề xuất thay đổi. Ghi cấu hình ban đầu để có thể hoàn tác, chỉ lưu ID quy tắc và thông số vận hành cần thiết. [Cloudflare WAF](https://developers.cloudflare.com/waf/get-started/)
2. **Giới hạn lưu lượng xác thực.** Dùng bốn đường dẫn chính xác từ hợp đồng dưới `/api/auth/` gồm `login`, `request-code`, `set-password` và `reset-password`. Chọn ngưỡng dựa trên lượt hợp lệ lúc nhiều thành viên đăng nhập bằng cùng Wi-Fi. Duy trì Turnstile và bộ đếm trên tài khoản hiện có. Khi bị giới hạn, ứng dụng cần nhận diện HTTP 429 kể cả khi Cloudflare trả HTML và báo bằng tiếng Việt khi nào có thể thử lại. [Cloudflare Rate Limiting](https://developers.cloudflare.com/waf/rate-limiting-rules/)
3. **Thử riêng trên staging.** Hai hostname dùng chung zone Free. Quy tắc rate limiting duy nhất của zone có thể lọc theo đường dẫn, đếm theo IP và dùng cửa sổ 10 giây. Điều kiện hostname nằm ngoài khả năng của quy tắc này. Đo bằng dữ liệu thử trên Worker staging trước khi chọn ngưỡng cho zone. Kiểm tra quy tắc hiện hữu và phạm vi ảnh hưởng trước khi dùng hạn mức chung. Giữ Bot Fight Mode tắt theo quyết định của HBAC và giữ cấu hình Turnstile hiện tại của từng môi trường.
4. **Nghiệm thu và đưa lên production.** Trên staging, dùng tài khoản thử và ngưỡng thử thấp để xác nhận đăng nhập, xin mã, đặt lại mật khẩu, phản hồi 429 và đăng nhập lại sau khi hết thời gian chặn. Kiểm tra nhiều thành viên chung IP ở ngưỡng dự kiến. Trong lúc một IP bị giới hạn xác thực, cùng IP đó vẫn phải mở được tin tức, ảnh, và dùng một phiên hợp lệ để xem khoản thu/chi và nhận thông báo trực tiếp. Đối chiếu sự kiện bằng thời điểm, đường dẫn và mã trạng thái, tránh ghi email, token hoặc nội dung yêu cầu. Chỉ mở sang production khi đạt các kiểm tra trên. Nếu chặn nhầm, tắt đúng quy tắc mới hoặc binding qua cờ cấu hình đã chuẩn bị, rồi xác nhận lại luồng đăng nhập.

### Bằng chứng rà soát local ngày 02/12/2026

| Luồng và mục đích | Người đọc, người sửa và bản sao | Vòng đời, bằng chứng và việc còn mở |
|---|---|---|
| Danh bạ, gen, Ban, lịch sử vai trò (D1) | Thành viên đăng nhập xem hồ sơ. Chính chủ, người quản lý thành viên hoặc gen thấy email. Đổi vai trò và sửa người khác qua kiểm tra quyền cấp dưới. | Hồ sơ giữ lịch sử khi rời CLB. Đã bỏ đọc lý do rời trong truy vấn hồ sơ. Quyền xem email và tài khoản trong danh sách có test ở `api/test/access-guards.test.ts`. |
| Ảnh đại diện, bài và ảnh tin (D1/R2 → người đọc, crawler, cache) | Người có URL ảnh đại diện có thể mở ảnh. Tin công khai chỉ trả bài đã xuất bản. Đường ảnh chỉ đọc đúng prefix R2. | Cache trình duyệt ảnh đại diện 1 ngày, ảnh bài bất biến 1 năm. Gỡ ảnh tại nguồn không thu lại được bản người nhận đã lưu. Xem `api/src/media-serve.ts`, `api/test/avatars.test.ts` và `api/test/article-ssr.test.ts`. |
| Khoản, tài khoản nhận và chứng từ (D1/R2 → người liên quan) | `updateMyBank` dùng ID người gọi. `getBillAttachment` kiểm tra quyền xem khoản và cặp ID khoản/tệp trước khi đọc R2. Hoàn ứng cần `fund.pay`. Cựu thành viên vẫn giải quyết nghĩa vụ cũ. | P1 đã sửa local. Lịch sử phần đã trả từng chứa URL ảnh QR mang tài khoản hiện tại của người ứng, kể cả khi màn hình chỉ cần hiện lịch sử. Kiểm thử SQLite xác nhận khoản chưa trả còn QR, khoản đã trả thiếu ngày vẫn bỏ cả QR lẫn tài khoản. Xem `api/test/bill-link-access.test.ts`, `api/test/reimburse.test.ts`. Chủ CLB chốt thời hạn giữ chứng từ. |
| VietQR và ứng dụng ngân hàng | Tải ảnh từ màn thanh toán hoặc ứng dụng đọc thư có thể gửi ngân hàng, số tài khoản, tên chủ, số tiền và nội dung đến dịch vụ ảnh. Riêng ảnh xem trước khi sửa tài khoản chỉ có ngân hàng và số tài khoản. Đường mở app chỉ truyền khi người dùng bấm, có thêm đường quay về. | Thời gian giữ ở bên nhận chưa xác minh. Tạo QR tại chỗ có thể bỏ lượt tải ảnh ngoài; cần kiểm tra BIN, tài khoản bí danh, số tiền, nội dung, ảnh lưu và khả năng đọc QR trong email bằng dữ liệu giả trước khi thay thế. Xem `api/src/lib/qr.ts`, `frontend/src/lib/bank-apps.test.ts`. |
| Điểm danh, thông báo và live (D1, Durable Objects → máy chiếu hoặc người nhận) | Sửa điểm danh cần `events.manage`, thành viên đọc lịch sử của mình. TaskHub gửi thông báo riêng theo ID người nhận; khóa, xóa hoặc rời CLB gọi đóng socket. Vé máy chiếu gắn với sự kiện; projector đã mở chưa có bằng chứng bị đóng khi người mở mất quyền. | Thông báo giữ theo quyết định của CLB. Chủ sự kiện và kỹ thuật cần nghiệm thu vòng đời máy chiếu đang mở và thời hạn lưu điểm danh. Xem `api/test/live.test.ts`, `api/test/task-live.test.ts`, `api/test/notifications.test.ts`. |
| Kênh ngoài (D1 → ntfy, Discord, Telegram hoặc HTTPS do CLB cấu hình) | `settings.manage` cấu hình điểm nhận. Tin CLB chỉ gửi cho đối tượng cả CLB. Tin chờ duyệt dùng tiêu đề cố định và link. Trích đoạn tin CLB bỏ mẫu email, URL và chuỗi số dài; người soạn cần giữ dữ liệu cá nhân ngoài phần văn bản tự do. | Khoá mã hoá trong D1. Hàng đã xử lý được dọn sau 14 ngày. Bản tin đã gửi tuân theo thời hạn lưu tại nơi nhận. Xem `api/test/webhooks-queue.test.ts`, `api/test/webhooks-adapters.test.ts` và `e2e/tests/webhooks.spec.ts`. |
| Thư, người nhận và tệp (D1/R2 → SMTP, Email Routing, hộp thư đích) | Đọc tệp trả lời cần `mail.campaigns`, đúng thread/message/index và prefix inbox. Mail đến có bản sao ở nhà cung cấp và người nhận. | Đã bỏ địa chỉ người gửi/nhận và lỗi nhà cung cấp thô khỏi log xử lý thư đến; ca thử SPF kiểm tra log chỉ giữ lý do. Hội thoại yên 90 ngày được dọn, tệp dùng chung còn giữ. Chủ mail xác minh lưu giữ tại nhà cung cấp. Xem `api/test/mail-replies.test.ts`. |
| Kênh ngoài (Plan DV: D1 `webhook_outbox` → ntfy, Discord, Telegram, webhook chung) | Cấu hình kênh cần `settings.manage`; khoá, URL webhook và token mã hoá bằng `CONFIG_ENCRYPTION_KEY`, màn hình chỉ thấy 4 ký tự cuối. Bên nhận là nền tảng chat và mọi người trong kênh đó. | Chỉ tin cho cả CLB (đoạn trích đã bỏ link, email, số điện thoại) và việc chờ xử lý với tiêu đề cố định, không tên người hay số tiền. Hàng đợi xoá sau 14 ngày; bản đã gửi nằm ở nền tảng theo chính sách của họ, HBAC không thu hồi được. Chủ CLB chọn kênh nào được nhận. Xem `api/test/webhooks-queue.test.ts`, `e2e/tests/webhooks.spec.ts`. |
| CSV phân tích (D1 → R2 → Sheets), nhật ký | Quản lý khóa cần `analytics.manage`; mỗi lần tải xét hạn, thu hồi, trạng thái và quyền hiện tại của chủ khóa. Đọc audit log cần admin. | Khóa xuất có hạn một năm; thu hồi chặn lần tải tiếp theo. Chủ Sheet và quản trị viên phải xác nhận chia sẻ, lịch xóa bản tải, người đọc Worker logs và thời hạn giữ bản sao. Xem `api/test/export.test.ts`, `api/src/domain/analytics.ts`. |
| Phụ thuộc trình duyệt và CI | Lock đã chọn React Router/DOM 7.18.7. Hai lần chạy npm audit trên cùng lock, có và không tính devDependencies. | Kết quả local: 0 mục trong cây production, 14 mục khi tính công cụ phát triển/build (3 critical, 7 high, 4 moderate, gồm cả phụ thuộc bắc cầu). Người phụ trách CI cần thử nâng các nhóm Vite/Vitest/Wrangler tương thích trước PR. Kết quả audit phản ánh advisory tại thời điểm chạy. |

**Quyền theo vai trò và bản ghi đã đối chiếu thêm.**

| Action | Quyền và điều kiện tại Worker | Chứng cứ trong repo |
|---|---|---|
| `getMemberActivity` | Chính chủ; `members.manage` hoặc `reports.view` cho thành viên khác; `reports.team` chỉ đọc người cùng Ban. | `domain/activity.ts`, `api/test/teams.test.ts` |
| `getBillDetail`, `canReadBill` | Người liên quan đến khoản, người duyệt hoặc người xem toàn bộ; `fund.pay` chỉ mở quyền trên hoàn ứng. | `api/test/bill-link-access.test.ts` so sánh cả hai đường đọc |
| `getAnnouncementReceipts`, `deleteAnnouncement`, `emailAnnouncement` | Có quyền gửi và là người gửi hoặc quản trị viên. | `api/test/access-guards.test.ts` |
| `getPostForEdit`, `sendCampaign`, `sendCampaignRound` | Người có quyền thường trực, hoặc lượt cấp tạm đúng người, loại và bản ghi theo từng thao tác. P1 sửa vòng đời: khi rời CLB, qua từng người hoặc bàn giao gen, thu lượt chưa dùng trong cùng batch. Khi trở lại, thu cả lượt cũ bị sót; Worker kiểm tra trạng thái hiện tại trước khi dùng lượt, cả khi gửi vòng tiếp theo. | `api/src/domain/temp-grants.ts`, `api/src/routes/handlers.ts`, `api/test/admin-guard.test.ts`, `e2e/tests/temp-grants.spec.ts` |
| `getLogs`, `getMailThreadFile`, `getBillAttachment`, CSV | Admin đọc log. Quyền đọc hộp thư kết hợp thread/message/index; quyền theo khoản kết hợp ID tệp; CSV kiểm tra khóa độc lập. | `api/test/rbac.test.ts`, `api/test/mail-replies.test.ts`, `api/test/export.test.ts`, `api/src/domain/reimburse.ts` |

Bộ kiểm tra chọn theo luồng hồ sơ, khoản, ảnh đại diện, mail và export đã qua 54/54. Đây là bằng chứng local. Ma trận theo từng action, quyền tạm, khôi phục backup, quyền người vận hành, cấu hình ngoài Worker và thời hạn lưu bản sao còn cần xác minh. Chủ hệ thống chỉ định người xử lý sự cố và người kiểm tra lại hàng quý; trước khi triển khai, xác minh bằng tài khoản giả trên staging và lưu kết quả đã che dữ liệu.

Kiểm tra tích hợp local: 1.072 bài API, 646 bài frontend và ba kịch bản E2E phiên đăng nhập đã qua. Test fixture xác nhận nạp được dữ liệu giả và chạy lại giữ chỉnh sửa QA. Typecheck và kiểm tra diff đã qua. Các kết quả này cần được đối chiếu sau khi triển khai qua staging.


## Danh mục tính năng production — đã duyệt và hoàn thành 28/11/2026

- Xác định phiên bản đang phục vụ `hbac.io.vn` và rà các trang, tính năng, quyền theo đúng phiên bản đó.
- Đọc tên vai trò và quyền được gán từ D1 production bằng truy vấn `SELECT`. Chỉ lấy dữ liệu cấu hình phân quyền. Ghi thời điểm đối chiếu và nêu rõ phần nào chưa xác minh được nếu thiếu quyền truy cập.
- Viết `docs/production-features.md` bằng tiếng Việt. Mỗi tính năng có mô tả ngắn, link production và quyền hoặc điều kiện truy cập. Thêm bảng vai trò production để tra các mã quyền, kèm phạm vi theo dữ liệu như ban, dự án hoặc tài liệu khi có.
- Kiểm tra độ phủ theo bảng route và danh mục quyền của bản đã deploy. Với trang chi tiết cần ID hoặc slug, dùng link đến trang danh sách.

> 26/11/2026: staging chạy Plan CF và CG (phần 1 đến 4, migration 0049, 0050), chưa lên production. Production vẫn như 20/11/2026 (Plan AR, BE, U phần 1 đến 3, LIVE; migration tới 0048).

- **Plan DM:** Gọn bộ lọc ở các màn hình nhiều tiêu chí lọc (Thành viên, Công việc, Thu/Chi, Bài viết, Gửi mail, Thống kê): một khung popover/sheet dùng chung, hàng chip hiển thị và gỡ nhanh từng bộ lọc đang bật, không xếp chồng nhiều hàng thanh dính (yêu cầu 30/11/2026, CHỜ DUYỆT; chi tiết ở mục "Plan DM" ngay dưới)
- **Plan DG:** Sắp lại vai trò để mỗi quyền nằm ở một vai trò: cốt lõi, chức vụ, công việc; Biên tập trang công khai thành Đăng bài; vai trò Thành viên và quyền mail tách đôi; bài viết và mail đã gửi mọi thành viên xem; Trưởng ban cấp tạm đăng 1 bài, gửi 1 đợt mail (yêu cầu 29/11/2026, ĐÃ DUYỆT 29/11/2026, làm theo 3 PR A, B, C; chi tiết ở mục "Plan DG" ngay dưới)
- **Plan DF:** Bỏ trang Tuyển thành viên (yêu cầu 29/11/2026, CHỜ DUYỆT; vai trò Biên tập chuyển sang Plan DG; chi tiết ở mục "Plan DF" ngay dưới)
- **Plan DE:** Ba phần gộp làm một: việc chưa giao cho ai và nhận việc (A), sửa trong 5 phút và xoá bình luận của mình (B), bớt nút lọc và không nút nào bị che (C) (yêu cầu 29/11/2026, ĐÃ DUYỆT 29/11/2026; chi tiết ở mục "Plan DE" ngay dưới)
- **Plan DA:** Màn Tạo khoản gọn lại: ô và thẻ cùng cỡ, bố cục một kiểu trên máy tính và điện thoại, bỏ các dòng ghi chú thừa; thông tin khoản trên điện thoại không còn bị cắt chữ (yêu cầu 29/11/2026, ĐÃ DUYỆT 29/11/2026; chi tiết ở mục "Plan DA" ngay dưới)
- **Plan CZ:** Mọi menu chọn (`<select>`) về một component chung, danh sách xổ xuống vẽ theo giao diện HBAC thay vì của Windows (yêu cầu 29/11/2026, ĐÃ DUYỆT 29/11/2026, cách 1; chi tiết ở mục "Plan CZ" ngay dưới)
- **Plan CY:** Học từ eoffice và ediploma: nút thao tác do server quyết, một khung dialog và một khung bảng dùng chung, quy tắc dùng component có sẵn, e2e chạy song song (yêu cầu 29/11/2026, ĐÃ DUYỆT 29/11/2026 mục 2, 1, 3; mục 4, 5 chưa làm; chi tiết ở mục "Plan CY" ngay dưới)
- **Plan CX:** Bấm ảnh để xem phóng to, bấm tên ở công việc, khoản, thông báo để mở hồ sơ người đó (yêu cầu 29/11/2026, ĐÃ DUYỆT 29/11/2026; chi tiết ở mục "Plan CX" ngay dưới)
- **Plan CW:** Mỗi dialog một cỡ hợp với nội dung, nội dung giống nhau thì cùng cỡ (yêu cầu 28/11/2026, ĐÃ DUYỆT 28/11/2026; chi tiết ở mục "Plan CW" ngay dưới)
- **Plan CV:** Gửi mail nhanh hơn: Cloudflare Email Service thành một loại tài khoản gửi, gửi song song (yêu cầu 28/11/2026, ĐÃ DUYỆT 28/11/2026; chi tiết ở mục "Plan CV" ngay dưới)
- **Plan CU:** Màn Thông báo theo khung hub như các màn trong Nội dung (Tài liệu, Bài viết, Gửi mail) (yêu cầu 28/11/2026, ĐÃ DUYỆT 28/11/2026; chi tiết ở mục "Plan CU" ngay dưới)
- **Plan CT:** Xem trước theo khung màn thật: máy tính 16:9, điện thoại 9:16, và xem toàn màn hình, ở soạn bài, phóng to bài và xem trước mail (yêu cầu 28/11/2026, ĐÃ DUYỆT 28/11/2026; chi tiết ở mục "Plan CT" ngay dưới)
- **Plan CS:** Mail theo phong cách thư của chương trình MT: khung mới cho 10 loại mail hệ thống, thêm 6 mẫu (sự kiện, đối tác) vào Mẫu mail (yêu cầu 28/11/2026, ĐÃ DUYỆT 28/11/2026; chi tiết ở mục "Plan CS" ngay dưới)
- **Plan CR:** Gửi mail theo khung hub như Tài liệu và Bài viết (yêu cầu 28/11/2026, ĐÃ DUYỆT 28/11/2026; chi tiết ở mục "Plan CR" ngay dưới)
- **Plan CQ:** CI gọn hơn, trang Bài viết theo khung của Tài liệu, cuộn mượt khi soạn bài (yêu cầu 28/11/2026, ĐÃ DUYỆT 28/11/2026; chi tiết ở mục "Plan CQ" ngay dưới)
- **Plan CP:** Giao diện tinh tế hơn: chi tiết khoản (chia cột, lịch sử dễ đọc, tên dài thành "xem thêm", lời nhắc ngắn), thanh dính và thanh nổi, thanh cuộn không đè góc (yêu cầu 28/11/2026, CHỜ DUYỆT; chi tiết ở mục "Plan CP" ngay dưới)
- **Plan CO:** Rà soát kỹ toàn hệ thống: từng chi tiết giao diện, hiệu năng, bảo mật (yêu cầu 28/11/2026, CHỜ DUYỆT phần 2; phần 1 đã làm trên nhánh feat/plans-cl-cm-cn; chi tiết ở mục "Plan CO" ngay dưới)
- **Plan CN:** Mỗi màn hình dẫn người dùng: "Việc của bạn" gom mọi việc chờ mình, thông báo đủ cho mọi thao tác chạm tới người khác, lỗi chỉ đúng ô, hộp thoại và màn hình đủ khổ (yêu cầu 27/11/2026, ĐÃ DUYỆT 27/11/2026, ĐÃ LÀM 28/11/2026 trên nhánh feat/plans-cl-cm-cn (chưa lên staging); chi tiết ở mục "Plan CN" ngay dưới)
- **Plan CL:** Mail cho HBAC: danh sách nhiều tài khoản gửi tự chuyển khi hết hạn mức, chọn tài khoản bằng dropdown, thông báo qua mail, hòm thư trên web, duyệt đợt gửi trước khi gửi (yêu cầu 27/11/2026, ĐÃ DUYỆT 27/11/2026, ĐÃ LÀM 28/11/2026 trên nhánh feat/plans-cl-cm-cn (chưa lên staging); chi tiết ở mục "Plan CL" ngay dưới)
- **Plan CM:** Bộ lọc thời gian tuỳ chỉnh (7 ngày, 30 ngày, Tuỳ chọn, Nhóm theo) và trang Tài liệu kiểu trang docs (yêu cầu 27/11/2026, ĐÃ DUYỆT 27/11/2026, ĐÃ LÀM 28/11/2026 trên nhánh feat/plans-cl-cm-cn (chưa lên staging); chi tiết ở mục "Plan CM" ngay dưới)
- **Plan CK:** Hoàn thiện PR #44 (link UUID): link tới khoản hay việc đã xoá vẫn báo rõ, mở việc từ bảng không phải chờ server (yêu cầu 27/11/2026, ĐÃ DUYỆT và ĐÃ LÀM 27/11/2026, lên staging 27/11/2026; chi tiết ở mục "Plan CK" ngay dưới)
- **Plan CJ:** Bỏ Cài đặt → Nội dung trang và quyền site.manage; nội dung trang công khai viết cố định trong mã, bảng site_content xoá (yêu cầu 27/11/2026, ĐÃ DUYỆT và ĐÃ LÀM 27/11/2026; chi tiết ở mục "Plan CJ" ngay dưới)
- **Plan CI:** Gửi mail nhanh hơn: màn hình đang mở thì gửi liên tục, cron 1 phút thay vì 5 (yêu cầu 27/11/2026, ĐÃ DUYỆT và ĐÃ LÀM 27/11/2026; chi tiết ở mục "Plan CI" ngay dưới)
- **Plan CH:** Hạn mức mail còn lại đúng số thật (mặc định 500 như Gmail, chỉ đếm mail gửi từ web) và hiện tổng hai tài khoản; xoá đợt gửi chưa đến ai (yêu cầu 27/11/2026, ĐÃ DUYỆT và ĐÃ LÀM 27/11/2026; chi tiết ở mục "Plan CH" ngay dưới)
- **Plan CG:** Quản trị viên xoá hẳn một khoản; Gửi mail: chữ gọn lại, hạn mức rõ, tài khoản gửi thứ hai tự chuyển khi hết hạn mức, chọn người gửi, chữ ký và dòng lý do tuỳ chỉnh, căn lề trong trình sửa, xem trước đúng khổ máy tính (yêu cầu 26/11/2026, ĐÃ DUYỆT và ĐÃ LÀM 26/11/2026, lên staging PR #31 đến #34; chi tiết ở mục "Plan CG" ngay dưới)
- **Plan CF:** Hover và menu nổi đúng chuẩn: thanh bên thu gọn không tự bung khi chạm trên iPad, hover không dính trên điện thoại, popup và menu đóng, mở đúng cách với bàn phím (yêu cầu 21/11/2026, ĐÃ DUYỆT và ĐÃ LÀM 26/11/2026, lên staging PR #30; chi tiết ở mục "Plan CF" ngay dưới)
- **Plan BU:** Luôn có ít nhất 1 quản trị viên đăng nhập được: một định nghĩa, chốt chặn trong chính lô ghi (yêu cầu 27/10/2026, ĐÃ LÀM, đưa vào 20/11/2026, migration 0046; chi tiết ở mục "Plan BU" ngay dưới)
- **Plan CE:** UI/UX theo người dùng: biết mình nợ gì, Gửi mail và Tài liệu theo từng bước, lỗi phiên hết hạn, đo tốc độ staging (yêu cầu 19/11/2026, ĐÃ DUYỆT và ĐÃ LÀM 20/11/2026; chi tiết ở mục "Plan CE" ngay dưới)
- **Plan CD:** Nhãn Gen theo từng gen đã ở: vào Gen 5, ở lại Gen 6 thì mang cả 5 và 6 (yêu cầu 19/11/2026, ĐÃ DUYỆT và ĐÃ LÀM 20/11/2026, migration 0045; chi tiết ở mục "Plan CD" ngay dưới)
- **Plan CC:** Refactor các module chưa hoàn thiện theo modern-web-guidance: ESLint, Thành viên, hộp thoại `<dialog>` có sẵn, Gửi mail và Bài viết (yêu cầu 19/11/2026 qua /goal "lên plan và hoàn thiện đi", ĐÃ LÀM 19/11/2026, lên production 20/11/2026; chi tiết ở mục "Plan CC" ngay dưới)
- **Plan CB:** Dọn codebase, chuẩn hoá nhánh `main`/`staging` và CI/CD tự deploy, hướng dẫn người mới, cài skill modern-web-guidance, chỉnh UI/UX và hiệu năng (Thành viên, Tài liệu, Gửi mail) (yêu cầu 16/11/2026 qua /goal, XONG phần code, lên production 20/11/2026; chờ anh: secret Cloudflare, billing GitHub Actions, PR `staging` → `main`; chi tiết ở mục "Plan CB" ngay dưới)
- **Plan CA:** Hoàn thiện gửi mail: sửa lỗi hàng đợi và màn hình, thêm e2e, hẹn giờ gửi, thử thật trên staging, chỉnh UI (yêu cầu 05/11/2026, XONG, phần 5 thử SMTP thật trên staging 19 và 20/11/2026, lên production 20/11/2026; chi tiết ở mục "Plan CA" ngay dưới)
- **Plan BZ:** Trả tiền trên điện thoại (mở app ngân hàng, lưu QR) và các sửa UI từ phân tích (yêu cầu 05/11/2026, XONG, lên production 05/11/2026; chi tiết ở mục "Plan BZ" ngay dưới)
- **Plan BY:** Một popup cho toàn bộ Cài đặt, bottom sheet và nút Lọc trên điện thoại, nút "+" mở Tạo mới, thanh trên cùng gọn lại, tiêu đề bảng cố định (yêu cầu 05/11/2026, XONG, lên production 05/11/2026; chi tiết ở mục "Plan BY" ngay dưới)
- **Plan BX:** Phân trang gọn lại: thanh tự ẩn khi chỉ có một trang, điện thoại chỉ còn `‹ 2/6 ›`, bỏ phân trang ở Duyệt, Tài liệu, Điểm danh, Thông báo đã gửi (yêu cầu 04/11/2026, ĐÃ DUYỆT 05/11/2026, XONG, lên production 05/11/2026; chi tiết ở mục "Plan BX" ngay dưới)
- **Plan BM:** Mail báo bill mới không còn phụ thuộc vào tab của người tạo, và màn Cá nhân, Duyệt tự đọc lại khoản tiền khi điện thoại thức dậy (lỗi báo 24/10/2026 ở bill #18, ĐÃ DUYỆT 24/10 kèm: gửi đủ đúng mọi người, bấm gửi là đóng hộp và hiện tiến trình, bill hiện kết quả gửi, mọi thao tác trên bill đồng bộ tức thì không cần F5; nhánh `fix/bill-notice`; ĐÃ LÀM, lên production 24/10/2026)
- **Plan BN:** Chọn nhiều kiểu Claude (quản lý đoạn chat): bấm Chọn, tick từng dòng, thanh thao tác hiện khi đã chọn (yêu cầu 24/10/2026, mở rộng 27/10/2026: thay nút "Xác nhận cả N phần" và áp cho mọi danh sách có thao tác nhiều dòng; ĐÃ LÀM theo Plan BW, lên production; chi tiết ở mục "Plan BN" ngay dưới)
- **Plan BO:** Kế hoạch tổng thể hoàn thiện hệ thống, một plan duy nhất (yêu cầu 27/10/2026): ĐÓNG Plan P, Plan AU mục 4–5, Plan F; DUYỆT VÀ LÀM Plan AR, Plan BE, Plan U phần 1–3, lần lượt AR, BE, U (ĐÃ LÀM CẢ BỐN, kể cả LIVE, 20/11/2026; chi tiết ở mục "Plan BO" ngay dưới)
- **Plan BP:** Màn đăng nhập bơi đúng đàn cá của trang chủ thay cho video 3D (yêu cầu 27/10/2026, ĐÃ LÀM, không có nút dừng, nhánh `fix/login-school`, chồng lên `feat/bill-draft`)
- **Plan BQ:** Thử làm nước và vẽ chuyển động bằng three.js trên màn đăng nhập, kể cả mô hình cá heo Quaternius CC0 (yêu cầu 27/10/2026, ĐÃ THỬ, KHÔNG DÙNG: người dùng chốt cá canvas của Plan BP và bỏ nút dừng; nhánh `feat/login-water-3d` và `feat/login-dolphin-model` không merge)
- **Plan BR:** Ba việc nhỏ anh giao 27/10/2026, ĐÃ LÀM, nhánh `fix/small-copy-nav`: nút "Về trang chủ" trên mọi trang công khai đi từ trang chủ (tin tức, bài viết, tuyển thành viên, HBAAC), nhãn "Tỷ lệ điểm danh" ở Cá nhân, ba tab Hộp thư, Gửi thông báo, Tự động cùng độ rộng
- **Plan BV:** Duyệt chỉ còn 2 tab "Cần xử lý" và "Đã xử lý", mỗi dòng là một khoản; mọi thao tác (duyệt khoản, xác nhận thanh toán người khác báo, hoàn tiền) làm trong hộp chi tiết và huy hiệu trạng thái cập nhật tại chỗ (yêu cầu 27/10/2026, DUYỆT 27/10/2026, ĐÃ CODE trên nhánh feat/approvals-tabs, chưa lên staging; thay phần tab của Plan BT; chi tiết ở mục "Plan BV" ngay dưới)
- **Plan BW:** Thiết kế lại hộp khoản và chế độ Chọn kiểu Claude (yêu cầu 27/10/2026, ĐÃ LÀM 28/10/2026, lên production): soát hiện trạng có ảnh chụp (12 vấn đề), thanh ngữ cảnh dính đầu danh sách thay thanh nổi, ô tick thay avatar, hộp khoản bỏ chân hộp, Sửa và Nhắc vào menu ba chấm.
- **Plan BT:** Màn Duyệt gọn từ 6 tab còn 2 (Chờ tôi, Đang thu); lịch sử khoản đã tạo nằm ở màn Thu/Chi (có khoản thì hiện danh sách, nút tạo ở góc); Quỹ cần hoàn thành một loại khoản hiển thị khác chứ không phải một tab riêng (yêu cầu 27/10/2026, ĐÃ LÀM, trên staging chờ thử; chi tiết ở mục "Plan BT" ngay dưới)
- **Plan BS:** Chuẩn hoá thông báo, phụ đề và chữ hiển thị (ngắn, chính xác, theo nghiên cứu các hệ thống khác), kèm bảng thuật ngữ mới: bỏ "nợ" dùng "khoản cần thanh toán" và "khoản chưa thanh toán", "Tạo bill" đổi thành tên ngắn hơn (yêu cầu 27/10/2026, ĐÃ DUYỆT 27/10 theo đề xuất: nút "Thu/Chi", "khoản" thay "bill", "Chưa thanh toán cho bạn"; ĐÃ LÀM nhánh `feat/wording-bs`; chi tiết ở mục "Plan BS" ngay dưới)
- **Plan BL:** Bỏ lựa chọn "Tự động" ở ô Số dòng của mọi danh sách có phân trang; chỉ còn 10, 20, 50, 100 (yêu cầu 19/10/2026, ĐÃ LÀM theo bảng đề xuất, nhánh `feat/drop-auto-rows`; chi tiết ở mục "Plan BL" ngay dưới)
- **Plan BK:** Phân trang và chọn số dòng mỗi trang, một kiểu cho mọi danh sách dài; mỗi trang giữ nguyên chiều cao để màn hình đứng yên khi lật trang, trên mọi khổ màn (yêu cầu 18/10/2026, ĐÃ DUYỆT: số dòng mặc định Tự động, hộp thư giữ Xem thêm; ĐÃ LÀM, nhánh `feat/pagination`, lên staging)
- **Plan BJ:** Thiết kế lại màn Cài đặt của quản trị theo cùng ngôn ngữ với hộp Cài đặt tài khoản: cột mục có biểu tượng, mỗi mục một tiêu đề và một dòng mô tả, các cài đặt là dòng nhãn bên trái và ô bên phải trong thẻ, thanh lưu ở chân thẻ; bảng Thành viên và danh sách Vai trò gọn hơn; vào Cài đặt thì thanh bên tự thu lại (yêu cầu 18/10/2026, ĐÃ DUYỆT, ĐÃ LÀM, nhánh `feat/admin-settings`, lên staging)
- **Plan BI:** Cài đặt tài khoản thành hộp bật lên kiểu Cài đặt của Claude: cột mục (Hồ sơ, Ngân hàng nhận tiền, Mật khẩu và đăng nhập, Giao diện) bên trái, mỗi dòng nhãn và mô tả bên trái, điều khiển bên phải; điện thoại là danh sách rồi từng mục (yêu cầu 18/10/2026, ĐÃ DUYỆT cả mục Giao diện có Theo máy, ĐÃ LÀM cả 3 mục, nhánh `feat/account-dialog`, lên staging)
- **Plan BH:** Bỏ dấu chấm giữa (·) và gạch dài (—) trên toàn bộ UI, mail và nhật ký; thêm test chặn (yêu cầu 18/10/2026, luật đã ghi vào `ui-conventions.md`, ĐÃ DUYỆT tiêu đề tab "Duyệt | HBAC Hub", ĐÃ LÀM, nhánh `feat/no-middot`, lên staging)
- **Plan BG:** Màn đăng nhập chuyên nghiệp hơn: nửa trái là cá heo 3D dựng từ hình logo CLB bơi dưới nước, một con lớn vọt lên vòng cung, dựng bằng Remotion và xuất video vòng lặp; form gọn, rõ trạng thái; điện thoại có dải đầu riêng (yêu cầu 18/10/2026, ĐÃ DUYỆT "code y hệt design", ĐÃ LÀM cả 3 mục, nhánh `feat/login-motion`, lên staging)
- **Plan BF:** Khu thành viên y hệt canvas: soát 38 khung canvas đặt cạnh màn thật cùng khổ, sửa mọi chỗ lệch (khung, hộp xác nhận, từng màn, chữ trên màn), thêm phần dữ liệu canvas cần (yêu cầu 17/10/2026, ĐÃ LÀM, lên staging)
- **Plan BE:** Chuẩn hoá cách dùng từ trên nút và màn hình: bảng thuật ngữ, nhãn trạng thái một nguồn, tiền và ngày một kiểu, nút gọi đúng việc, lỗi nói lý do, test chặn từ cũ; thay Plan AH (yêu cầu 17/10/2026, 27/10/2026 anh DUYỆT VÀ LÀM cả 6 đề xuất, làm theo Plan BM)
- **Plan BD:** Thiết kế lại toàn bộ khu thành viên theo hệ thiết kế của bản tham khảo anh gửi (canvas "eDiploma: Thiết kế lại giao diện") và các phong cách quản trị chuyên nghiệp: một bộ màu, chữ, khoảng cách, thành phần dùng chung; khung app; từng màn; các trạng thái đăng nhập, đang tải, lỗi, rỗng; gộp Plan BC và BB (yêu cầu 17/10/2026, ĐÃ LÀM cả 4 đợt theo canvas đã duyệt, nhánh `feat/bd-redesign`, lên staging; chờ anh duyệt production)
- **Plan BC:** Thiết kế lại UI/UX khu thành viên theo kiểu trang quản trị Cloudflare (yêu cầu 17/10/2026, GỘP VÀO Plan BD; phần thanh bên, menu tài khoản, font Inter đã làm)
- **Plan BB:** Tạo bill theo từng bước ở mọi màn hình (cả máy tính): làm xong bước này mới hiện bước sau, thay vì mọi thứ trên một màn (yêu cầu 17/10/2026, GỘP VÀO Plan BC, mục 8)
- **Plan BA:** Soát và sửa UI/UX mọi màn theo chuẩn hiện hành (WCAG 2.2 AA, các design system lớn); Cài đặt chia nhóm, menu dọc trên máy tính, danh sách từng mục trên điện thoại (yêu cầu 17/10/2026 qua /goal, ĐÃ LÀM 19 mục, mỗi mục một commit, nhánh `feat/ux-audit`, lên staging; axe không còn lỗi, không tràn ngang, không vùng chạm hỏng, CLS dưới 0,1 trên 39 màn thành viên ở 5 khổ)
- **Plan AZ:** Gửi mail chỉ còn HTML, đợt gửi đi từ mẫu đã dựng, sửa nhanh ngay trên mail khi soạn (yêu cầu 17/10/2026, anh duyệt cả hai đề xuất, ĐÃ LÀM cả 4 mục, mỗi mục một commit, nhánh `feat/mail-html-only`, migration 0036)
- **Plan AY:** Mẫu mail và đợt gửi soạn bằng HTML tự do, không bị gò vào khung Markdown hiện tại (yêu cầu 16/10/2026, HTML là mặc định ở màn Gửi mail; anh duyệt, ĐÃ LÀM, nhánh `feat/mail-html`, migration 0035)
- **Plan AX:** Thiết kế lại màn Tạo bill: đẹp và dễ dùng hơn, trên điện thoại làm từng bước (yêu cầu 02/10/2026; làm theo cả 3 đề xuất trong mục tiêu anh giao (/goal), ĐÃ LÀM, lên staging)
- **Plan AW 7–8** (yêu cầu 02/10/2026, làm luôn theo bố cục AW): Bài viết xem và quản lý theo loại (tab loại, chip trạng thái, tìm không dấu, đổi loại trong menu ⋯); màn Duyệt chia tab ngang, tab dùng nhiều nhất đứng đầu (đếm trên production: 422 phần chia cần duyệt so với 15 bill, chưa có khoản hoàn ứng)
- **Plan AW:** Bố cục chung cho khu thành viên (3 cỡ chiều rộng theo loại màn, tiêu đề, tab, thẻ thống nhất, vừa với 16:9, 16:10 và điện thoại) và làm lại chức năng Gửi mail cho dễ dùng (yêu cầu 01/10/2026, anh giao làm hết theo đề xuất của em (/goal 01/10), ĐÃ LÀM cả 6 mục, mỗi mục một commit, nhánh `feat/task-roles`, đã kiểm trên staging)
- **Plan AV:** Bảng Công việc không phình theo thời gian: chỉ tải việc đang chạy (chưa xong, hoặc xong trong 30 ngày), việc cũ xem khi cần; bớt dòng D1 đọc mỗi lần tải bảng (yêu cầu 01/10/2026, ĐÃ DUYỆT phương án A ("chỉ load 1 phần, bấm mới load tiếp"), ĐÃ LÀM; ngưỡng 30 ngày là hằng số chung trong contract thay vì system_config, để server và trang không lệch; bảng không kèm số việc cũ từng dự án vì đếm cũng phải đọc chúng)
- **Plan AU:** Bớt request và lượt gọi D1 cho thao tác hằng ngày của thành viên: đăng nhập, chạy ngầm khi để yên, sau mỗi thao tác, trang Duyệt (yêu cầu 01/10/2026, ĐÃ DUYỆT mục 1–3, ĐÃ LÀM, mỗi mục một commit, lên staging 01/10; mục 4–5 ĐÃ ĐÓNG 27/10/2026, không làm, theo Plan BM)
- **Plan AT:** Hộp chi tiết task dễ dùng hơn: bố cục theo kiểu Jira, Linear, OpenProject (nội dung và hoạt động bên trái, thuộc tính bên phải), sửa tại chỗ thay vì mở hộp thứ hai, hoạt động gọn hơn, điện thoại có tab (yêu cầu 01/10/2026, ĐÃ DUYỆT, ĐÃ LÀM cả 4 mục, mỗi mục một commit, nhánh `feat/task-roles`, chưa lên staging; chưa thêm lọc Bình luận / Lịch sử, Plan P vẫn tạm dừng)
- **Plan AS:** Vai trò chuẩn theo sơ đồ tổ chức 2026, ai tạo dự án, ai thêm task, quyền chi quỹ (yêu cầu 01/10/2026, ĐÃ DUYỆT: thêm task phương án A, quyền `projects.create`, vai trò Gửi mail cấp tạm; ĐÃ LÀM mục 1, 2, nhánh `feat/task-roles`, migration 0033, lên staging 01/10 và đã chạy `tools/org-setup.mjs` trên staging; `fund.pay` theo Plan AR)
- **Plan AR:** Siết chặt hoá đơn: không tự mở, tự duyệt khoản có lợi cho mình; sổ nợ không lệch khi huỷ, hoàn tác; giới hạn ngày, số tiền; gỡ kẹt khi người ứng bị khoá (yêu cầu 01/10/2026, ĐANG BÀN: đã chốt phương án (c) và tách quyền chi quỹ; chia vai trò ở Plan AS; 27/10/2026 anh DUYỆT VÀ LÀM, làm theo Plan BM)
- **Plan AQ:** Hoàn thiện Công việc: bảng rộng hết màn, dự án gắn Ban, lọc theo Ban, người làm, hạn, ưu tiên (yêu cầu 01/10/2026, ĐÃ DUYỆT 01/10: Dự án ban bắt buộc thuộc một Ban, chọn Ban chỉ gợi ý thành viên; nhánh `feat/tasks-complete`)
- **Plan AP:** Đàn cá heo HBAC bơi thành đàn, tương tác với chuột ở màn đầu trang chủ CLB, theo kiểu chimai.io (yêu cầu 30/09/2026, ĐÃ DUYỆT 30/09: cá heo đặc xanh nhạt, đàn né chuột; ĐÃ LÀM, lên staging)
- **Plan AO:** Trang chủ CLB cùng khung và kích cỡ với trang HBAAC, chuyển trang mượt, thêm phần giới thiệu HBAAC có nút sang trang cuộc thi, mục HBAAC trên menu nổi bật hơn (yêu cầu 30/09/2026, ĐÃ DUYỆT 30/09: phần HBAAC giữa Hoạt động và Tin tức, header 76 px mọi trang công khai; ĐÃ LÀM cả 5 mục, mỗi mục một commit, lên staging; HBAC giữ màu xanh, chỉ phần của HBAAC mang màu HBAAC)
- **Plan AN:** Làm lại trang HBAAC theo mock trên Claude Design, nội dung sửa được trên web (yêu cầu 30/09/2026, ĐÃ DUYỆT, ĐÃ LÀM cả 5 mục, mỗi mục một commit, nhánh `feat/landing-redesign`, ĐÃ LÊN PRODUCTION 30/09 kèm nội dung HBAAC 2026; trang chủ và Tuyển thành viên để sau)
- **Plan AM:** Thông báo đẩy tức thì (popup góc trên phải) cho mọi tính năng, đăng bài nhanh hơn (tải ảnh, hộp sau khi đăng, trang bài rộng hơn), ảnh của bài không phụ thuộc thư viện, mẫu mail cấu hình được (yêu cầu 30/09/2026 qua /goal, ĐÃ LÀM cả 7 mục, nhánh `feat/live-notify`, migration 0031–0032, ĐÃ LÊN PRODUCTION 30/09)
- **Plan AL:** Ban (nhóm) tách khỏi vai trò: vai trò mang quyền, Ban chỉ để phân loại và lọc nhanh thành viên (yêu cầu 30/09/2026, ĐÃ DUYỆT, ĐÃ LÀM, nhánh `feat/groups`, migration 0029–0030, ĐÃ LÊN PRODUCTION 30/09)
- **Plan AK:** Công việc mở tức thì: nhớ bảng và các việc vừa xem trên trình duyệt, tải trước khi di chuột hoặc chạm (yêu cầu 29/09/2026, ĐÃ DUYỆT mục 1 và 2, ĐÃ LÀM, nhánh `feat/tasks-cache`, lên staging, ĐÃ LÊN PRODUCTION 30/09)
- **Plan AJ:** Công việc thời gian thực, không cần F5: thao tác và bình luận hiện ngay, người khác thấy dưới 1 giây, máy chủ ghi nhanh (yêu cầu 29/09/2026, ĐÃ DUYỆT, ĐÃ LÀM đợt 1–3, mỗi mục một commit, nhánh `feat/tasks-realtime`, lên staging 29/09 (migration 0028 đã áp trên staging); đợt 4 chưa cần, ĐÃ LÊN PRODUCTION 30/09)
- **Plan AI:** Tạo bill gọn trong một màn hình, người đã chọn lên đầu, xác nhận trước khi tạo (yêu cầu 29/09/2026, ĐÃ LÀM, lên staging (kiểm 29/09), ĐÃ LÊN PRODUCTION 30/09)
- **Plan AH:** Rà toàn bộ nội dung chữ (màn hình, thông báo, lỗi) cho trang trọng, ngắn gọn, thống nhất thuật ngữ (yêu cầu 29/09/2026, THAY BẰNG Plan BE)
- **Plan AG:** Thành viên trong Cài đặt: lọc, sắp xếp, cột Trạng thái, chọn nhiều người, gửi mail đặt lại mật khẩu bằng link, nhập danh sách từ CSV (yêu cầu 29/09/2026, ĐÃ LÀM, lên staging (kiểm 29/09), ĐÃ LÊN PRODUCTION 30/09)
- **Plan AF:** Kết nối Google Sheet ngay trên web, không cần chạy lệnh (yêu cầu 29/09/2026, ĐÃ LÀM, lên staging, ĐÃ LÊN PRODUCTION 30/09)
- **Plan AE:** Tối ưu toàn web theo từng tính năng, từ nghiên cứu `docs/optimization-research.md` (yêu cầu 29/09/2026 qua /goal, ĐÃ LÀM cả 4 đợt, mỗi mục một commit, lên staging; 2.2 chạy từ khi bật Image transformations (29/09), ĐÃ LÊN PRODUCTION 30/09)
- **Plan AD:** Gửi mail: hoàn thiện UX theo luồng người dùng và tối ưu hiệu năng gửi (yêu cầu 29/09/2026 qua /goal, ĐÃ LÀM, lên staging, ĐÃ LÊN PRODUCTION 30/09)
- **Plan AC:** Chọn người trong Tạo bill gọn hơn, không hiện cả danh sách (yêu cầu 29/09/2026, GỘP VÀO Plan AI)
- **Plan AB:** Gửi mail HTML theo danh sách, và tự gửi mail khi có người điền Google Form (yêu cầu 29/09/2026, ĐÃ LÀM cả 2 phần, lên staging, ĐÃ LÊN PRODUCTION 30/09)
- **Plan AA:** Ảnh đại diện cho từng thành viên (yêu cầu 29/09/2026, ĐÃ LÀM, lên staging, migration 0027 đã áp trên staging (kiểm 29/09), ĐÃ LÊN PRODUCTION 30/09)
- **Plan Z:** Soạn bài: căn lề, dán từ Google Docs, bảng, hẹn giờ đăng, sửa Ctrl+Z (yêu cầu 28/09/2026, ĐÃ LÀM cả 7 cải tiến, lên staging, ĐÃ LÊN PRODUCTION 30/09)
- **Plan Y:** Đưa Công cụ và Tác vụ tự động ra khỏi Cài đặt, về đúng chỗ theo RBAC (yêu cầu 28/09/2026, ĐÃ LÊN PRODUCTION 28/09)
- **Plan X:** Cấu hình tác vụ theo giờ, Thống kê 2 tab theo quyền và ban, trang Thành viên, Nội dung trang vào Cài đặt, làm lại màn đăng bài (yêu cầu 28/09/2026, ĐÃ DUYỆT; X1 X2-theo-quyền X4 X5 và bỏ trang Thành viên đã lên staging, phần theo ban chờ Plan U phần 1)
- **Plan W:** Minh chứng nhận mọi định dạng ảnh phổ biến, chụp thẳng từ camera (yêu cầu 28/09/2026, ĐÃ LÊN PRODUCTION 28/09)
- **Plan V:** Bản staging cho thành viên thử (mọi mail về một địa chỉ), và khoá Tạo bill khi chưa khai đủ tài khoản ngân hàng (yêu cầu 28/09/2026, ĐÃ LÊN PRODUCTION)
- **Plan U:** Dữ liệu cho phân tích BI (Looker Studio, Power BI): sửa nền dữ liệu, tách ban, kỳ thời gian tự khai báo, xuất dữ liệu giờ VN (yêu cầu 28/09/2026, ĐÃ DUYỆT; phần 0 đã lên production, phần 1–3 ĐÃ LÀM 20/11/2026, migration 0048, Cài đặt → Dữ liệu phân tích)
- **Plan T:** Điểm danh QR hiện tên tức thì trên màn chiếu (WebSocket qua Durable Object) (yêu cầu 28/09/2026, ĐÃ LÊN PRODUCTION)
- **Plan S:** Trang Tài liệu: quy trình, biểu mẫu, hướng dẫn nội bộ; thêm, sửa, xoá, phân quyền sửa (yêu cầu 28/09/2026, ĐÃ LÊN PRODUCTION)
- **Plan R:** Hoàn ứng cho CLB kèm minh chứng, và thống kê hoạt động của thành viên (yêu cầu 28/09/2026, ĐÃ LÊN PRODUCTION (cả 2 phần))
- **Plan Q:** Đồng nhất UI (ô nhập, nút, checkbox, dropdown, cỡ chữ) và làm lại màn Tạo bill (yêu cầu 28/09/2026, ĐÃ LÊN PRODUCTION)
- **Plan P:** Bình luận task: tách tab Bình luận / Lịch sử, gộp tin liên tiếp, nhắc tên @ (yêu cầu 27/09/2026, ĐÃ ĐÓNG 27/10/2026, không làm, theo Plan BM; trước đó TẠM DỪNG)
- **Plan O:** Nhiều dự án: dự án ban theo năm, sự kiện liên ban, lưu trữ (yêu cầu 27/09/2026, ĐÃ LÊN PRODUCTION)
- **Plan N:** Hiện trên Google (index) và xác thực chống bot khi đăng nhập (yêu cầu 27/09/2026, ĐÃ LÊN PRODUCTION)
- **Plan M:** Dự án cho bảng công việc: thành viên cùng dự án thấy task của nhau, như OpenProject (yêu cầu 27/09/2026, ĐÃ LÊN PRODUCTION)
- **Plan L:** Giao việc kiểu Kanban, đợt 1 (yêu cầu 27/09/2026, ĐÃ LÊN PRODUCTION)
- **Plan K:** Gửi thông báo kèm email (yêu cầu 27/09/2026, ĐÃ LÊN PRODUCTION)
- **Plan I:** Thông báo biết ai đã đọc (ĐÃ LÊN PRODUCTION)
- **Plan J:** Check-in sự kiện bằng QR (ĐÃ LÊN PRODUCTION)
- **Plan H:** Thiết kế lại trang HBAAC và trang Tuyển thành viên riêng `/join` (ĐÃ LÊN PRODUCTION)
- **Plan G:** Trang Tuyển thành viên riêng `/join` (GỘP VÀO PLAN H)
- **Plan F:** Nội dung thật cho trang HBAAC mùa 2026 (ĐÃ LÊN PRODUCTION 26/09/2026; phần còn chờ mô tả Vòng 1 và video recap thật ĐÃ ĐÓNG 27/10/2026, bỏ, theo Plan BM)
- **Plan E:** Tối ưu hiệu năng và độ mượt (ĐÃ LÊN PRODUCTION)
- **Plan D:** Hoàn thiện hệ thống, vòng đời thành viên qua các gen (ĐÃ LÊN PRODUCTION)
- **Plan C:** Màn Cài đặt (ĐÃ CODE trong D)
- **Plan B:** Video recap HBAAC (ĐÃ CODE trong D)
- **Plan A:** Đường dẫn tiếng Anh (ĐÃ HOÀN THÀNH, đã deploy)

---

# Plan DM: Chuẩn hoá UI bộ lọc theo kiến trúc 3 tầng (yêu cầu 30/11/2026, ĐÃ DUYỆT 01/12/2026)

Anh: lên plan chỉnh lại UI các màn hình nhiều filter, tham khảo `Tunhoclaptrinh/Code-n-Cash` và các sản phẩm thương mại (Stripe, Shopify Polaris, Linear); hiện tại đang chia nhiều quá và hiển thị chưa tối ưu (kèm ảnh Thu/Chi).

## Chẩn đoán từ hiện trạng và đối chiếu với chuẩn thương mại

1. **Chia trạng thái quá vụn và chồng chéo (thấy rõ ở ảnh Thu/Chi):**
   - `bill-stage.ts` đang có tới **8 nút lọc** trộn lẫn 2 loại khái niệm khác nhau: 5 trạng thái vòng đời (`Chờ duyệt`, `Đang thu/chờ hoàn`, `Đã xong`, `Từ chối`, `Đã huỷ`) và 2 điều kiện con chồng chéo (`Còn người chưa thanh toán`, `Chờ xác nhận`). Vì chồng chéo nên số đếm không cộng ra tổng (`Tất cả 22`, nhưng `8 + 8 + 2 + 13 + 1 = 32`).
   - 6–8 viên thuốc có viền xếp ngang chung hàng với ô tìm kiếm chiếm 70–100% bề rộng thanh đầu thẻ, rớt 2 dòng ở laptop 1280–1440 px và đang đặt `sticky`, chiếm > 18% chiều cao khung nhìn.
2. **Dàn trải nhiều `<Select>` hoặc menu tự viết ở các màn nhiều chiều lọc:**
   - **Cài đặt → Thành viên (`MemberFilters.tsx`):** 4 pill + ô tìm + 3 `<Select>` (`Ban`, `Vai trò`, `Gen`) + `Sắp xếp` nằm trong hộp thoại `52–60 rem`; trên điện thoại bung lưới inline đẩy danh sách xuống.
   - **Công việc (`TasksPage.tsx`):** `FilterMenu` tự viết (`absolute` + listener thủ công), đóng menu chỉ thấy `Lọc (2)` mà không biết đang lọc gì.
   - **Bài viết (`PostsAdmin.tsx`) và Gửi mail (`MailPage.tsx`) ở màn `< lg`:** xếp chồng 3 tầng (`HUB_BAR` + `Tabs` + `FilterPills`).
   - **Thống kê (`StatsPage.tsx`, `ClubActivity.tsx`):** không có chip hiển thị/gỡ nhanh khi đang lọc Ban.
3. **Cách `Code-n-Cash` và các sản phẩm thương mại (Stripe, Shopify Polaris, Linear) giải quyết:**
   - **`Code-n-Cash` (`@codecash/ui` `DataTable` + `FilterBuilder`):** tách dứt khoát phần đầu danh sách thành **2 lớp sạch**: (1) **Tab gạch chân** cho các nhóm trạng thái chính (không chồng chéo, ẩn mục = 0) nằm sát viền dưới đầu thẻ; (2) **Thanh công cụ 1 dòng duy nhất** gồm nút thao tác ở trái, ô tìm kiếm + **1 nút `Bộ lọc` có badge số lượng `(N)`** ở phải; mọi tiêu chí phụ/nhiều chiều mở trong bảng lọc theo yêu cầu (on-demand).
   - **Stripe Dashboard / Shopify Polaris (`IndexFilters`) / Linear:** tối đa **4–5 view/tab chính** loại trừ nhau 100% (tổng các tab = `Tất cả`); không bao giờ xếp 6–8 pill viền chung hàng với ô tìm kiếm; mọi lọc phụ (loại, ban, vai trò, gen, chờ xác nhận, quá hạn…) mở từ 1 nút `Lọc` và khi bật sẽ hiện **1 hàng chip gọn** (`Ban: Truyền thông ×`, `Chờ xác nhận ×`, `Xoá hết`) ngay dưới thanh tìm kiếm — **ẩn hoàn toàn** khi không lọc phụ.

## Kiến trúc 3 tầng thống nhất cho HBAC (`components/ui/FilterBar.tsx`)

Dựng một bộ widget gọn dùng chung (giữ đúng bảng màu `brand`/`navy`, `dark:`, WCAG 2.2 AA, `Select` và `BottomSheet` có sẵn):

1. **Tầng 1 — `ViewTabs` (tab gạch chân cho trạng thái chính, tối đa 4–5 mục không chồng chéo):**
   - Kiểu tab gạch chân mảnh (underline tab, có số đếm `tabular-nums`, ẩn mục = 0 nếu bật `hideEmpty`), tách riêng phía trên thanh tìm kiếm thay vì viên thuốc viền nặng đứng chen với ô tìm.
   - Chỉ chứa các nhóm **loại trừ nhau 100%** (cộng lại đúng bằng `Tất cả`). Trên điện thoại cuộn ngang nhẹ có mờ mép (`useScrollFade`), hoặc gộp vào `BottomSheet` khi cần.
2. **Tầng 2 — Thanh công cụ 1 dòng duy nhất (Search + nút `FilterPopover` + nút thao tác):**
   - Ô tìm kiếm giãn vừa phải + **1 nút `Lọc`** (`Lọc (N)` tô nhẹ `brand-50` khi có lọc phụ) + nút hành động (`Chọn`, `Xuất CSV`, `Thêm việc`…).
   - **Trên máy tính (`sm+`):** `FilterPopover` dùng Native Popover API (`popover="auto"`) neo vào nút bằng CSS Anchor Positioning (`position-area: block-end span-inline-start`, `position-try-fallbacks: flip-block, flip-inline`, có fallback định vị JS trong `@supports not (position-area: block-end)`). Tự đóng khi bấm ngoài hoặc `Esc`, trả focus về nút.
   - **Trên điện thoại (`< sm`):** cùng nút `Lọc` mở `BottomSheet` có tiêu đề, nút Đóng và nút `Xoá bộ lọc`.
3. **Tầng 3 — `ActiveFilters` (hàng chip bộ lọc phụ đang bật):**
   - Chỉ render khi có ít nhất 1 tiêu chí lọc phụ đang bật (0 px chiều cao khi không lọc).
   - Hiện trên **cả máy tính và điện thoại**: mỗi chip dạng `Tiêu chí: Giá trị ×` gỡ bằng 1 bấm, và nút `Xoá hết` khi có từ 2 chip trở lên.

## Áp dụng cụ thể theo từng màn hình

1. **Thu/Chi (`pages/bills/BillsPage.tsx`, `bill-stage.ts`) — ưu tiên cao nhất:**
   - **Tầng 1 (`ViewTabs` — 4 nhóm không chồng chéo, tổng = `Tất cả`):**
     - `Tất cả` · `Đang xử lý` *(gồm Chờ duyệt + Đang thu/chờ hoàn)* · `Đã xong` · `Đã đóng` *(gồm Từ chối + Đã huỷ; ẩn nếu = 0)* *(không dùng dấu `·` trong UI, chỉ ngăn bằng khoảng trống).*
   - **Tầng 2 (1 dòng duy nhất, không `sticky` khối lọc nhiều tầng — chỉ `sticky` `SelectionHeader` khi đang chọn):**
     - Ô tìm kiếm + nút `Lọc` (chứa các tiêu chí chi tiết: **Loại khoản** `Thu từ thành viên / Chi từ quỹ`, **Trạng thái chi tiết** `Chờ duyệt / Đang thu / Bị từ chối / Đã huỷ`, và **Cần chú ý** `Còn người chưa thanh toán`, `Chờ xác nhận` ở Toàn CLB) + nút `Chọn`.
   - **Tầng 3 (`ActiveFilters`):** hiện chip cho mọi lọc phụ đang bật (ví dụ `Cần chú ý: Chờ xác nhận ×`, `Loại: Chi từ quỹ ×`).
   - Giữ tương thích URL `?stage=` cũ (map link cũ như `?stage=reported` hay `?stage=unpaid` sang bộ lọc tương ứng để link đã gửi trong mail không hỏng).
2. **Cài đặt → Thành viên (`pages/settings/MemberFilters.tsx`, `member-bits.tsx`):**
   - **Tầng 1 (`ViewTabs`):** 4 trạng thái loại trừ nhau (`Tất cả`, `Hoạt động`, `Cựu`, `Khoá`).
   - **Tầng 2 (1 dòng duy nhất):** ô tìm kiếm + nút `Lọc` gom **Ban**, **Vai trò**, **Gen** (và trên `< xl` gom **Sắp xếp** + chiều tăng/giảm). Bỏ 3 `<Select>` xếp chen chúc trên desktop, bỏ lưới bung inline trên điện thoại, bỏ hằng `FILTER` cục bộ.
   - **Tầng 3 (`ActiveFilters`):** hiện chip cho Ban / Vai trò / Gen đang chọn.
3. **Công việc (`pages/tasks/TasksPage.tsx`):**
   - Thay `FilterMenu` tự viết bằng `FilterPopover` dùng chung (popover neo nút trên `sm+`, `BottomSheet` trên `< sm`).
   - Thêm hàng `ActiveFilters` ngay dưới thanh công cụ để thấy rõ và gỡ nhanh từng tiêu chí đang bật (`Việc giao cho tôi`, `Chưa giao cho ai`, `Ưu tiên cao`, `Hạn trong 7 ngày`).
4. **Bài viết (`pages/posts/PostsAdmin.tsx`) và Gửi mail (`pages/mail/MailPage.tsx`) dưới `lg` (`< 1024 px`):**
   - Trên `lg+`: giữ nguyên cột `HubNav` bên trái (đã rõ, không chồng tầng).
   - Dưới `lg`: bỏ việc xếp chồng 3 tầng (`HUB_BAR` + `Tabs` + `FilterPills`), gom **Loại bài + Trạng thái** (Bài viết) và **Trạng thái** (Gửi mail) vào 1 nút `FilterPopover` ngay trong `HUB_BAR` + hàng `ActiveFilters` khi đang lọc.
5. **Thống kê (`pages/stats/StatsPage.tsx`, `pages/members/ClubActivity.tsx`):**
   - Giữ `PeriodPicker` và `Ban` ở hàng đầu (vì đổi số liệu của 4 `StatCard`), thêm `ActiveFilters` khi đang chọn một Ban cụ thể để gỡ bằng 1 bấm, và đồng nhất chiều cao các ô.

*(Các màn ít lọc như Duyệt, Sự kiện, Điểm danh, Nhật ký, Tài liệu ở `lg+` giữ nguyên để không làm phức tạp thêm.)*

## Kiểm thử và tài liệu

- Unit test cho `ViewTabs`, `FilterPopover`, `ActiveFilters` và logic gộp/tương thích ngược `stage` ở `bill-stage.test.ts`; cập nhật `phone-filter-screens.test.ts`.
- Kiểm tra `no-separators.test.ts`, `one-select.test.ts`, `one-dialog.test.ts`, `npx tsc -b`, `npm run lint`, `npm run test`.
- E2E + axe trên `390`, `768`, `1280`, `1440` cho Thu/Chi, Cài đặt → Thành viên, Công việc, Bài viết, Gửi mail: không tràn ngang, tổng số đếm các tab chính cộng ra đúng `Tất cả`, popover không bị cắt mép, `Esc` trả focus về nút `Lọc`, mọi lọc phụ hiển thị chip và gỡ được bằng 1 bấm, đầy đủ dark mode.
- Cập nhật quy ước bộ lọc trong `.agents/rules/ui-conventions.md`.

Một nhánh `feat/filter-ui-dm`, chia commit theo từng phần (bộ component chung → Thu/Chi → Thành viên → Công việc → Bài viết & Gửi mail & Thống kê → test & tài liệu), một PR vào `staging`.

---

# Plan DL: Tải nhanh hơn: Bài viết, Gửi mail, trang công khai (yêu cầu 30/11/2026, ĐÃ DUYỆT 30/11/2026)

Đo 30/11 (điện thoại CPU chậm 4 lần, 4G chậm): mở thẳng `/posts` 5,2 s, `/mail` 5,7 s (trong app chỉ 0,1 s); trang
công khai: LCP Tin tức 4,6 s (ảnh bìa), bài viết 3,7 s (đoạn văn), trang chủ 1,9 s. Dữ liệu nhỏ (5 bài, 13 mẫu mail):
chậm vì tải nối đuôi và tải thừa. Script đo ở `scratchpad/stg/perf.mjs`, `lcp.mjs`, `member-perf.mjs`; mỗi phần đo lại
trước và sau, ghi số vào PR.

Hai nhánh song song, mỗi mục một commit, PR vào `staging`.

**`perf/public-pages`** (đọc `.agents/rules/public-surface.md` trước):
1. Bài viết render sẵn trên server: `seo.ts` đã đọc bài; dựng HTML của thân bài bằng đúng pipeline an toàn của
   `ArticleView` (Markdown, GFM, khối căn lề, raw HTML tắt) và đặt vào trang trong `#root`, để chữ hiện khi HTML về; React
   dùng lại (hydrate, hoặc thay khi cùng nội dung) không nháy. Edge cache vẫn 60 s. Test: HTML server và client cùng
   kết quả với các bài mẫu; không có script hay thuộc tính `on…` nào lọt qua.
2. Báo trước: `<link rel="preload" as="image" imagesrcset fetchpriority="high">` cho ảnh bìa đầu ở `/news` và ảnh bìa
   bài; `modulepreload` file JS của đúng trang được mở (manifest của Vite, cho cả trang công khai và màn thành viên).
3. Chỉ tải logo trang cần: logo HBAAC hai màu và ava trắng chỉ khi thật hiện (theo màn hình, sáng tối).

**`perf/member-screens`**:
4. Gọi dữ liệu song song với tải JS: mở thẳng `/posts`, `/mail` (và các màn hay mở thẳng từ mail: `/bills`, `/approvals`,
   `/tasks`, `/notifications`) thì khung app bắt đầu query của màn đó ngay (`queryClient.prefetchQuery` theo đường dẫn,
   cùng query key, không request thêm).
5. Tải sẵn màn khác chỉ sau khi màn đang mở đã hiện và mạng rảnh; bỏ qua khi `saveData` hoặc mạng 2G. Gộp các chunk nhỏ
   (dưới khoảng 2 KB) bằng `manualChunks`/`experimentalMinChunkSize`, kiểm `npm run budget`.
6. Gửi mail chỉ gọi dữ liệu tab đang xem; tab khác gọi khi mở hoặc rê chuột/chạm vào tab.
7. `/approvals/counts` một lần mỗi lần mở trang (tìm chỗ gọi trùng).

Không đổi: dữ liệu, quyền, edge cache, cách trang công khai không có đăng nhập.

---

# Plan DK: Thu/Chi → Toàn CLB hiện mọi khoản của CLB (yêu cầu 30/11/2026, ĐÃ DUYỆT 30/11/2026)

Anh: không thấy khoản 25 ở Toàn CLB dù đăng nhập Quản trị viên. Kiểm tra production 30/11: khoản 25 còn nguyên (OPEN,
25 phần, 10 đã trả, 15 chưa), xoá khoản 20 không ảnh hưởng gì. Lý do: Toàn CLB (`ClubKhoan` trong `BillsPage.tsx`) chỉ
đọc `getAllPendingPayments`, tức các phần đã báo chuyển và chờ người ứng xác nhận; khoản 25 không có phần nào như vậy,
và không do anh tạo hay ứng, nên không danh sách nào có nó.

**Ai thấy (anh chốt 30/11):** chỉ Quản trị viên và Thủ quỹ. Đó đúng là những ai giữ `bills.viewAll` trên production hôm
nay (đã đọc 30/11: role Thủ quỹ, và Quản trị viên vốn có mọi quyền; không Ban nào được thêm quyền này). Thành viên thường
không thấy tab Toàn CLB, và server từ chối `GET /api/bills/club` với họ (`FORBIDDEN`), không chỉ ẩn nút. Họ vẫn chỉ
thấy khoản mình tạo, ứng hoặc có phần, như hiện nay. Nếu sau này ai thêm `bills.viewAll` vào role khác, role đó cũng
thấy: muốn khoá chặt vào hai role này thì nói, em đánh dấu quyền như `logs.view` (chỉ Quản trị viên và role được chỉ định).

Nhánh `feat/club-bills`, mỗi mục một commit, PR vào `staging`.

1. **API `getClubBills`** (`GET /bills/club`, quyền `bills.viewAll`): mọi khoản của CLB, mọi trạng thái, mới nhất trước,
   tối đa 500 (CLB hiện có dưới 30; số này ghi trong code và test). Cùng dạng dòng với Khoản của tôi (`MyCreatedBill`),
   thêm `reported` (số phần đã báo chuyển, chờ người ứng xác nhận). Một câu SQL như `getMyCreatedBills`, không lọc theo
   người. Không gửi số tài khoản hay email của ai. `toConfirm` vẫn chỉ đếm khi người xem là người ứng.
2. **Chip "Chờ xác nhận"** (`reported > 0` và khoản đang mở) thêm vào bộ chip của `bill-stage.ts`, chỉ hiện ở Toàn CLB.
   Toàn CLB mở sẵn ở chip này, nên ai quen cách xem cũ vẫn thấy đúng thứ cũ; bấm "Tất cả" là thấy khoản 25.
3. **Toàn CLB dùng lại danh sách của Khoản của tôi**: chip có số đếm, ô tìm không dấu (số khoản, tên, người tạo, người
   ứng), nhóm theo tháng, phân trang, bấm mở hộp khoản như hiện nay. Mỗi dòng thêm "Người tạo" và "Người ứng" (Của tôi
   đã có). Lọc nằm trên địa chỉ (`?scope=club&stage=reported`). Câu dưới tiêu đề đổi thành "Mọi khoản của CLB. Chỉ để
   xem, việc của bạn ở Duyệt." Không có nút hành động mới: làm gì vẫn theo quyền trong hộp khoản.
4. **Bỏ hẳn phần cũ** (đã kiểm tra trên `main`: chỉ Toàn CLB dùng nó): action `getAllPendingPayments` cùng đường dẫn
   `GET /api/approvals/payments`, hàm trong `domain/queries.ts`, handler, hook `useAllPendingPayments`, dữ liệu mẫu trong
   `mock-transport.ts`, `ClubKhoan` và chỗ gom theo khoản, các tham số địa chỉ riêng của nó (`clubPage`, `clubSize`),
   cùng test của chúng. Đường dẫn mới là `GET /api/bills/club`. Giữ `?scope=club`: mail đã gửi có link Duyệt cũ "Khoản
   người khác" được chuyển tới đó (`legacyTabTarget`).
5. **Đọc lại khi có thay đổi**: thêm khoá query của Toàn CLB vào `MONEY_KEYS` (`lib/live-notify.ts`), để ai đang xem
   thấy ngay khi một khoản đổi trạng thái (như Của tôi).
6. **Test**: unit cho `getClubBills` (mọi trạng thái, người không có quyền bị từ chối, không có trường riêng tư), cho chip
   mới và tìm kiếm; e2e: quản trị viên thấy khoản của người khác ở Toàn CLB, chip Chờ xác nhận, tìm theo số khoản, mở
   hộp khoản; thành viên thường không thấy tab Toàn CLB. 390 và 1280 px, sáng và tối.
7. **Docs**: AGENTS.md đoạn "/bills is Thu/Chi" sửa câu về Toàn CLB; mô tả quyền `bills.viewAll` trong
   `permissions.ts` đổi thành "Xem mọi khoản của CLB ở Thu/Chi và Duyệt, chỉ để xem."

8. **Viền xanh còn lại sau khi đóng hộp thoại** (anh báo 30/11, ảnh Thu/Chi, Safari): đóng một `Modal`, trình duyệt trả
   focus cho dòng đã mở nó (đúng, nên giữ) và Safari vẽ luôn vòng `focus-visible` dù mở bằng chuột. Sửa một chỗ trong
   `components/ui/Modal.tsx`: lúc mở, nhớ phần tử đang focus và lần tương tác cuối là chuột hay bàn phím; lúc đóng, nếu
   là chuột hoặc chạm và focus đã về đúng phần tử đó, gọi lại `focus({ focusVisible: false })` (Safari, Firefox hỗ trợ;
   Chrome vốn không vẽ vòng trong trường hợp này). Mở bằng bàn phím thì giữ nguyên vòng, người dùng bàn phím vẫn thấy
   mình đang ở đâu. Áp cho mọi hộp thoại (một khung `Modal`, Plan CY 2). Test: e2e bấm chuột mở và đóng hộp khoản thì
   dòng không có `:focus-visible`; dùng Enter mở, Esc đóng thì có.

Không đổi: ai duyệt, ai xác nhận, ai xoá; hộp khoản và quyền trong đó; Khoản của tôi.

---

# Plan DI: Docs gọn, cấp tạm dễ tìm, Cố vấn ngoài điểm danh, sự kiện có dự án, lịch, nhắc sự kiện qua mail (yêu cầu 30/11/2026, ĐÃ DUYỆT 30/11/2026)

Anh: "Giản lược README, chỉnh lại docs"; "Phần quyền tạm ... chuyển vào màn hình nào đó dễ dùng hơn và thêm search box";
"Bỏ nút quay về ở màn hình HBAAC"; "Ban cố vấn không bị đánh giá ... chỉ là phần điểm danh sẽ ko có ban cố vấn thôi"
(mail giao việc, thông báo chung, khoản chi vẫn như mọi người); "Việc tạo 1 sự kiện có nhảy vào task không?"; "lịch và
các chấm"; "Nhắc hẹn lịch sự kiện qua mail".

Sáu phần, mỗi phần một nhánh và một PR vào `staging`, mỗi mục một commit. Thứ tự: A, B, C, D, E, F (nhỏ trước; E
dùng `projects.event_id` của D; F dùng danh sách người nhận của sự kiện như C để lại).

## Phần A: README, docs gọn, trang đăng nhập, bỏ chữ Hub, một đường về ở trang HBAAC (`chore/docs-hbaac`)

1. README còn khoảng 80 dòng: HBAC là gì, hai địa chỉ và nhánh, bắt đầu (5 lệnh), lệnh hay dùng, một bảng link
   sang tài liệu. Bỏ các phần trùng `AGENTS.md` và `docs/architecture.md` (kiến trúc, cấu trúc thư mục, bảo mật dài,
   kiểm thử chi tiết); thay bằng một dòng link.
2. `docs/`: xoá các ghi chép một lần đã xong việc: `copy-audit-2026-09-29.md`, `optimization-research.md`,
   `performance.md` (số đo đã nằm trong `AGENTS.md` mục Requests kept few). `ROADMAP.md` soát lại: bỏ việc đã làm,
   giữ việc còn mở. Sửa mọi link trỏ tới file bị xoá (`grep -rn` cả repo).
   `docs/production-features.md` (chưa commit, của phiên khác) không đụng.
3. Header HBAAC (`public/hbaac/Chrome.tsx`) có hai đường về CLB: `BackHome` và logo HBAC bên phải. Bỏ `BackHome` (cả
   trong menu điện thoại nếu có); logo HBAC là đường về duy nhất, như trang bài viết sau PR #89. Sửa e2e đang tìm nút
   đó. Mục này có code nên PR chạy CI.
4. **Trang đăng nhập**: "Hệ thống nội bộ / của câu lạc bộ." thành "Hệ thống nội bộ." ở cả hai cỡ màn
   (`pages/auth/LoginArt.tsx`: bên trái từ lg và dải navy trên điện thoại). Tiêu đề form "Đăng nhập vào HBAC Hub" thành
   "Đăng nhập vào HBAC" (`LoginScreen.tsx`).
5. **Bỏ chữ "Hub" ở mọi chỗ người dùng thấy, thay bằng "HBAC"**:
   - Tab trình duyệt `… | HBAC Hub` → `… | HBAC` (`frontend/index.html`, `AppLayout.tsx`, `DocPage.tsx`,
     `DocEditor.tsx`); tên ở đầu thanh bên và tên màn mặc định trong `AppLayout.tsx`.
   - Màn trình chiếu điểm danh (`PresentPage.tsx`), Đăng xuất trong Cài đặt (`AccountDialog.tsx`), hộp xác nhận gửi
     thông báo (`AnnouncementsPanel.tsx`), gợi ý tên người gửi (`MailSettingsPanel.tsx`).
   - Mail hệ thống (`api/src/mail/templates.ts`): chân mail "hệ thống HBAC"; câu trong mail khoản chi và mã "trên HBAC".
   - **Nút trong mail chỉ ghi việc cần làm**, không kèm tên hệ thống: "Đăng nhập HBAC Hub" → "Đăng nhập"; nút mặc định
     của mail thông báo "Mở trên HBAC Hub" → "Xem chi tiết" (cả dòng tương ứng trong phần chữ thuần). Các nút đã đúng
     kiểu này giữ nguyên ("Xem và duyệt khoản", "Mở việc", "Đặt mật khẩu", "Thanh toán ngay", `ACTION` trong
     `domain/outbox-kinds.ts`). Test mail kiểm không nút nào chứa "HBAC".
   - README và CONTRIBUTING: tiêu đề "HBAC Hub" → "HBAC".
   - e2e đang tìm chữ cũ (`uuid-screens.spec.ts`, `mail-accounts.spec.ts`) sửa theo.
   - Không đổi: `TaskHub`/`TASK_HUB` (tên kỹ thuật của Durable Object, người dùng không thấy; đổi tên phải migrate
     Durable Object), "GitHub". Chú thích code nói "HBAC Hub" sửa theo cho thống nhất.
   - Anh tự xem: tên người gửi đã lưu trong Cài đặt → Email (`MAIL_SYSTEM_FROM_NAME`) trên production và staging, nếu
     đang là "HBAC Hub" thì đổi trên web (dữ liệu, không phải code); tên widget Turnstile trong Cloudflare không ai thấy.

## Phần B: Cấp tạm dễ tìm, có ô tìm (`feat/lend-easier`)

Hiện chỉ ở Cài đặt → Cấp tạm, một danh sách dài không tìm được. Lượt cấp là "đăng 1 bài" hoặc "gửi 1 đợt mail", không
gắn bài nào, nên đặt ở chính màn dùng nó:

1. **Một component chung `LendDialog`** (`components/LendDialog.tsx`, `Modal size="md"`): ô tìm không dấu (`foldText`
   như Tài liệu), danh sách người được cấp (cùng Ban, hoặc mọi người với `members.manage`, đúng luật hiện có), mỗi dòng
   ảnh, tên, Ban và nút Cấp hoặc Thu hồi (đang mở, kèm hạn). Trên cùng là nhóm **Đang mở** để thu hồi nhanh.
   Không đổi API: vẫn `grantTemp`, `revokeTemp`, `listTempGrants`.
2. **Nút "Cấp tạm" ở đầu màn Bài viết (`/posts`) và Gửi mail (`/mail`)**, chỉ hiện với người có `posts.manage` hoặc
   `mail.campaigns`. Mở `LendDialog` đúng loại của màn đó. Trên điện thoại nút nằm trong ⋯ của màn.
3. **Cài đặt → Cấp tạm** dùng lại `LendDialog` (nội dung đặt thẳng trong section, cả hai loại) và có ô tìm, bộ lọc
   Đang mở / Gần đây.
4. Test: lọc không dấu (`lend-list.ts`, thuần, có test); e2e Bài viết → Cấp tạm → tìm → Cấp → Thu hồi ở 390 và 1280 px.

## Phần C: Ban Cố vấn ngoài điểm danh (`feat/advisors-no-attendance`)

Chỉ điểm danh. Thông báo, mail giao việc, mail khoản chi, nhắc nợ và nhắc sự kiện (Phần F) với Cố vấn **không đổi**.

1. **Migration 0069**: `teams.counts_attendance INTEGER NOT NULL DEFAULT 1 CHECK (counts_attendance IN (0,1))`; đặt 0
   cho Ban tên "Cố vấn" (khớp không phân biệt hoa thường, đúng tên ở migration 0029). Một cờ của Ban, không cấp hay
   bớt quyền gì, nên không phá quyết định "Ban chỉ nhóm người" (ghi một dòng vào `docs/decisions.md`). `teams.test.ts`
   vẫn giữ: code quyết định truy cập không đọc cờ này.
2. **Danh sách người được mời bỏ Cố vấn**: một hàm duy nhất `attendanceExpected(db, audience)` = `resolveAudience`
   trừ thành viên đang ở Ban có `counts_attendance = 0`. Dùng ở `expectedAt` (danh sách chụp lúc bắt đầu,
   `event_invitees`), `invitedOf`/đếm "37/42", màn trình chiếu, báo cáo sự kiện, `activity.ts` (Thống kê, hồ sơ, Sắp
   tới vẫn hiện sự kiện vì đó là lịch, không phải điểm danh). Mail và thông báo sự kiện vẫn dùng `resolveAudience`
   như cũ.
3. **Cố vấn quét QR**: không ghi điểm danh, màn báo "Ban Cố vấn không cần điểm danh". Thêm tay ở báo cáo cũng từ chối
   cùng câu đó. (Nếu anh muốn họ vẫn được ghi là "có mặt, không tính tỉ lệ", nói em đổi mục này.)
4. **Thống kê và hồ sơ**: cột Chuyên cần của Cố vấn ghi "Không tính", không phải 0%; không vào trung bình CLB; thẻ
   điểm danh trên hồ sơ của họ ẩn.
5. **Cài đặt → Ban**: công tắc "Tính điểm danh" trong form sửa Ban (`teams.manage`), Cố vấn tắt sẵn.
6. **Sự kiện cũ**: danh sách đã chụp (`event_invitees`) không đổi, nên số liệu quá khứ giữ nguyên. Nếu anh muốn bỏ
   Cố vấn khỏi cả các sự kiện đã qua, migration xoá thêm các dòng `event_invitees` của họ (chưa làm nếu anh không nói).
7. Test: `attendanceExpected` (thuần phần lọc), `checkin.test.ts` cho câu từ chối, `activity.test.ts` cho "Không tính".

## Phần D: Sự kiện gắn với dự án, có sẵn hoặc tạo mới (`feat/event-project`)

Hiện sự kiện và dự án tách rời; tạo sự kiện không tạo việc.

1. **Migration 0070**: `projects.event_id INTEGER REFERENCES events (id) ON DELETE SET NULL`, unique khi khác NULL
   (một sự kiện một dự án, một dự án một sự kiện).
2. **Trong `EventEditor`, mục "Dự án"** (khi tạo và khi sửa sự kiện), ba lựa chọn:
   - **Không gắn** (mặc định).
   - **Gắn dự án có sẵn**: chọn trong `ProjectPicker` (có ô tìm) các dự án loại "event", chưa lưu trữ, chưa gắn sự
     kiện nào, mà người sửa quản lý được (`canManageProject`, hoặc `tasks.manage`). Dự án không đổi tên hay ngày.
   - **Tạo dự án mới**: chỉ hiện khi người sửa có `projects.create` (không mở rộng quyền: Phụ trách sự kiện không có
     quyền này thì không thấy). Dự án tạo trong cùng batch với sự kiện: loại "event", cùng tên, ngày bắt đầu và kết
     thúc theo sự kiện, Ban phụ trách và Ban phối hợp theo sự kiện, người tạo là quản lý. Không tạo việc mẫu.
   Đã gắn thì mục này hiện tên dự án với "Đổi" và "Bỏ gắn" (bỏ gắn không xoá dự án).
3. **Từ phía dự án**: form dự án loại "event" có chọn "Sự kiện" (các sự kiện chưa có dự án), cùng luật quản lý dự án,
   để Trưởng ban gắn từ bảng việc.
4. **Server kiểm lại** trong `createEvent`/`updateEvent` (tham số `project: { mode: 'none' | 'link' | 'new', projectId? }`)
   và `updateProject`: quyền như trên, dự án chưa gắn nơi khác, chưa lưu trữ; lỗi rõ câu.
5. **Hai chiều**: trang sự kiện có link "Bảng việc" sang `/tasks?project=…`; dự án có link về sự kiện. Sự kiện xong
   thì dự án được đề nghị lưu trữ như hiện nay.
6. Live effects: `createEvent`, `updateEvent` đẩy `tasks` refresh khi gắn hoặc tạo dự án (`live-effects.test.ts`).
7. Test: domain (cùng batch, quyền, không gắn trùng), e2e: tạo sự kiện gắn dự án có sẵn, và tạo sự kiện kèm dự án mới
   rồi thấy dự án trên bảng việc.

## Phần E: Lịch tháng có chấm ở Cá nhân (`feat/my-calendar`)

1. **API `getMyCalendar(month)`** (`GET /me/calendar?month=YYYY-MM`, `session`): sự kiện người xem trong audience có
   ngày trong tháng, và việc được giao chưa xong có hạn trong tháng (dự án không lưu trữ). Chỉ id, tên, giờ, loại; không
   có gì của người khác.
2. **`MiniCalendar`** ở Cá nhân, cạnh Sắp tới (dưới nó trên điện thoại): lưới 7 cột tự vẽ, không thư viện; tuần bắt
   đầu thứ Hai; hôm nay viền brand; chấm xanh brand là sự kiện, chấm cam là hạn việc (kèm chữ trong nhãn cho trình đọc
   màn hình, không chỉ màu); ‹ › đổi tháng. Bấm một ngày: danh sách ngày đó ngay dưới lịch, mỗi dòng mở sự kiện
   hoặc việc. Tháng đang xem trong địa chỉ (`?cal=2026-12`).
3. Phần tính lưới và gom theo ngày thuần trong `lib/calendar.ts`, có test (tháng 2, tháng bắt đầu Chủ nhật, giờ Việt
   Nam).
4. e2e 390 và 1280 px, sáng và tối (axe).

## Phần F: Nhắc sự kiện qua mail (`feat/event-reminder-mail`)

1. **Job mới `events`** trong `JOBS` (`domain/schedule.ts`): `EVENT_REMINDER_ENABLED` (mặc định tắt),
   `EVENT_REMINDER_TIME` (giờ chạy, mặc định 20), `EVENT_REMINDER_DAYS_BEFORE` (mặc định 1: nhắc sự kiện của ngày mai).
   Chỉnh ở Thông báo → Tự động như ba job kia; `getScheduleRuns` hiện lần chạy cuối.
2. **Từng sự kiện tự chọn**: ô "Gửi mail nhắc trước" trong `EventEditor` (migration 0071 `events.remind_by_mail`, mặc
   định bật với Họp, tắt với loại khác).
3. **Người nhận**: audience của sự kiện (`resolveAudience`, Cố vấn vẫn nhận), trừ người đã điểm danh. Mỗi người mỗi sự
   kiện một lần: bảng `event_reminders (event_id, member_id, sent_at)` khoá chính hai cột, ghi cùng batch với hàng đợi.
4. **Gửi qua `mail_outbox`** (như mail hệ thống khác), template mới trong `mail/templates.ts` theo khung Plan CS: tên,
   giờ, địa điểm, nút "Xem sự kiện". Kèm thông báo trong app. Mail này tính vào hạn mức ngày như mail hệ thống khác; số
   người dự kiến hiện trong lần chạy (`CRON_RUN`).
5. Test: `jobsDue` có job mới, chọn sự kiện đến hạn (thuần), không gửi hai lần khi cron chạy lại, e2e với
   `MAIL_PROVIDER = 'log'`.

## Không đổi

Quyền truy cập, luật khoản chi, luật mail chiến dịch, dữ liệu điểm danh đã chụp của sự kiện cũ.

---

# Plan DH: CI/CD gọn, không chạy khi chỉ sửa docs (yêu cầu 29/11/2026, ĐÃ DUYỆT 30/11/2026)

Anh: "chỉnh lại CI/CD không check khi chỉnh mỗi docs", "giản lược các bước thừa CI/CD".

Hiện tại một thay đổi code đi qua: PR vào staging (check + e2e 2 nửa) → push staging (check lại + build lại + deploy)
→ PR staging → main (không check) → push main (build + deploy). Thừa:

1. **Chỉ sửa docs thì không chạy gì.** PR đã bỏ qua `**.md` và `docs/**`; push vào staging/main thì vẫn build và deploy.
   Thêm cùng danh sách (cộng `.agents/**`) cho `deploy.yml` và PR. main và staging vẫn giống nhau nên lần phát hành code
   sau vẫn qua chốt "main phải giống staging".
2. **Bỏ "check" khi push vào staging.** PR vừa chạy đúng bước đó (typecheck, lint, test, build, ngân sách) trên chính
   code đã gộp với staging. Push chỉ còn build và deploy. Đây là đổi quyết định Plan CQ 1 (push vào staging chạy check
   nhanh). Đổi lại: nhánh staging không có bảo vệ, nên ai push thẳng vào staging (không qua PR) sẽ deploy mà không
   check. Nếu anh muốn giữ chốt đó thì bật "Require a pull request" cho `staging` trong Settings → Branches
   (mình không tự bật).
3. **Bỏ kiểm ngân sách bundle lúc deploy.** PR đã kiểm; deploy chỉ cần build.
4. **Kiểm kiểu test e2e một lần, trong check**, thay vì ở cả 2 nửa e2e (mỗi nửa chạy lại cùng một `tsc -p e2e`).

Giữ nguyên: e2e 2 nửa song song, chốt main = staging, chặn migration xoá hoặc dựng lại bảng, Time Travel bookmark
trước khi migrate. Cập nhật AGENTS.md, `.agents/rules/deploy.md`, `docs/decisions.md`. Một nhánh, mỗi mục một commit.

---

# Plan DG: Vai trò không chồng chéo (yêu cầu 29/11/2026, ĐÃ DUYỆT 29/11/2026)

Anh: phần quyền đang chồng chéo và có vài role chưa hợp lý; đăng bài lên web thường là thành viên Ban Truyền thông và cũng
cần có quyền.

**Hiện trạng** (production, `docs/production-features.md`, đọc 28/11/2026): 9 vai trò. Hai kiểu lồng nhau: theo chức vụ
(Trưởng ban, Phó ban) và theo từng Ban (Biên tập trang công khai cho Truyền thông, Phụ trách sự kiện cho Đối ngoại & Sự kiện,
Phụ trách chuyên môn cho Chuyên môn), cùng do trưởng, phó Ban đó giữ. Một quyền ở nhiều vai trò: `mail.campaigns` ở 4,
`events.manage` ở 3. Ban Chủ nhiệm có cả `reports.view` và `reports.team` (thừa). `bills.viewAll` và `mail.approve` không
vai trò nào giữ ngoài Quản trị viên. "Trang công khai" không còn sửa trên web từ Plan CJ, tên vai trò Biên tập đã sai.

**Đích: mỗi quyền ở một vai trò (ngoài lớp cốt lõi), ba lớp:**

| Lớp | Vai trò | Quyền |
|---|---|---|
| Cốt lõi | Quản trị viên | mọi quyền (hệ thống, như nay) |
| | Ban Chủ nhiệm | như nay, bỏ `reports.team` (thừa); `mail.campaigns` gồm cả duyệt (Phần B); thêm Cấp tạm đăng bài, Cấp tạm gửi mail (Phần C) |
| | Thủ quỹ | `bills.approve`, `fund.pay`, `reports.view`, thêm `bills.viewAll` |
| Chức vụ | Trưởng ban | `reports.team`, `projects.create`, `notifications.send`, `bills.approve` (giữ theo Plan AR); ở Ban Truyền thông thêm Cấp tạm đăng bài, ở Ban Đối ngoại & Sự kiện thêm Cấp tạm gửi mail (Phần C) |
| | Phó ban | `reports.team`, `projects.create` |
| Công việc | Đăng bài (đổi tên từ Biên tập trang công khai) | `posts.manage` |
| | Phụ trách sự kiện | `events.manage` |
| | Phụ trách tài liệu (đổi tên từ Phụ trách chuyên môn) | `docs.manage` |
| | Gửi mail | `mail.campaigns` (đầy đủ, gồm duyệt đợt gửi lên) |
| Mọi người | Thành viên (mới, Phần B) | `mail.draft` (soạn đợt gửi rồi gửi duyệt) |

Vai trò công việc gán theo người. `tools/org-setup.mjs`: Đăng bài **không** tự gán (anh, cùng ngày: chỉ vài cá nhân có; quản trị viên gán tay, Trưởng ban Truyền thông cấp tạm theo Phần C); Phụ
trách sự kiện cho trưởng, phó Ban Đối ngoại & Sự kiện và Chuyên môn (đào tạo, điểm danh); Phụ trách tài liệu cho trưởng, phó
Ban Chuyên môn; Gửi mail cấp tạm như nay. Ban vẫn không cấp quyền (quyết định 30/09/2026): quyền đến từ vai trò được gán.

## Phần A: Sắp lại vai trò

**Làm:**

1. **Migration 0066** (staging rồi production): đổi tên hai vai trò (giữ id, nên người đang giữ vẫn giữ), đặt lại quyền
   từng vai trò theo bảng (chỉ vai trò có tên trong bảng; vai trò anh tự tạo thêm thì để nguyên). Ai mất một quyền qua đó
   được ghi vào nhật ký (`ROLE_PERMISSIONS_CHANGED`, số người mỗi vai trò). Không xoá vai trò nào, không gỡ ai khỏi vai trò.
2. **Thay đổi với người đang giữ**: Đăng bài mất `mail.campaigns`; Phụ trách sự kiện mất `mail.campaigns`; Phụ trách tài
   liệu mất `events.manage`; Ban Chủ nhiệm mất `reports.team` (không mất gì thật, đã có `reports.view`). Ai cần gửi mail
   được gán thêm Gửi mail. Mình không đọc được production (bị chặn quyền), nên danh sách người bị ảnh hưởng anh xem ở Cài đặt
   → Vai trò; sau khi chạy trên staging mình gửi danh sách người bị đổi quyền trên staging (bản sao production).
3. `tools/org-setup.mjs` và test của nó theo bảng, bản thử (mock) theo bảng, `docs/production-features.md` và AGENTS.md (đoạn
   Ban, Bills nhắc tên vai trò).
4. **Test**: unit cho org-setup (ai giữ gì), một test đọc migration: mỗi quyền ngoài lớp cốt lõi chỉ ở một vai trò công việc
   hoặc chức vụ; e2e: thành viên chỉ có Đăng bài vào được Bài viết, không vào Gửi mail; chỉ có Gửi mail thì ngược lại.

## Phần B: Vai trò Thành viên và quyền mail tách đôi

Anh (cùng ngày): thêm một vai trò là Thành viên cho các thành viên còn lại; tách thành 2 quyền: một quyền tạo đợt gửi mail gửi
lên để người có quyền review xem và duyệt, không xem được danh sách đợt gửi nhưng xem được danh sách template; quyền còn lại
là tất cả, và có khả năng ẩn hiện các đợt gửi cũ với những người chỉ có quyền tạo. Sau đó (cùng ngày): danh sách bài viết thì
toàn bộ thành viên CLB đều xem được, cả danh sách mail đã gửi cũng thế.

**Hiện có:** `mail.campaigns` (soạn, gửi, mẫu, form, phản hồi) và `mail.approve` (duyệt đợt người khác soạn, không vai trò
nào ngoài Quản trị viên giữ). Luồng duyệt đã có: người soạn bấm gửi duyệt (`requestCampaignApproval`), người duyệt duyệt hoặc
từ chối (`decideCampaign`), đợt đang chờ duyệt không sửa được.

5. **Hai quyền mail:**
   - **Soạn đợt gửi mail** (`mail.draft`, mới): tạo đợt gửi, sửa đợt của mình khi còn nháp, chọn người nhận, xem trước, gửi thử
     cho chính mình, gửi lên duyệt và rút lại. Xem được danh sách mẫu mail để bắt đầu từ mẫu (không tạo, sửa, xoá mẫu). Không thấy
     **nháp và đợt đang chờ duyệt của người khác**. Không gửi thật, không hẹn giờ, không tạm dừng, không form tự động, không
     đọc phản hồi.
   - **Gửi mail** (`mail.campaigns`, mọi việc như nay) **gộp luôn việc duyệt**: thấy mọi đợt, duyệt hoặc từ chối đợt gửi lên;
     duyệt là **"Duyệt và gửi"** (hoặc hẹn giờ), vì người soạn không có quyền gửi. `mail.approve` bỏ khỏi danh mục (chỉ Quản trị
     viên đang có, không mất gì).
   - **Mail đã gửi, mọi thành viên xem**: trang Gửi mail mở cho mọi thành viên hiện tại, phần "Đã gửi" chỉ đọc: tiêu đề, nội
     dung, người soạn, ngày gửi, số người nhận, và "Nhân bản" cho ai có quyền soạn. **Không ai ngoài người có `mail.campaigns`
     thấy danh sách người nhận** (email người ngoài CLB). Người có `mail.campaigns` **ẩn** một đợt đã gửi khỏi các thành viên
     (cột mới `mail_campaigns.hidden_from_members`, mặc định hiện) và hiện lại.
   - **Bài viết, mọi thành viên xem**: danh sách Bài viết (`/posts`) mở cho mọi thành viên hiện tại, chỉ đọc (đã đăng, hẹn giờ,
     nháp, ai viết); sửa, đăng, xoá vẫn theo quyền.
   - Server kiểm tra từng thao tác: chạm vào nháp không phải của mình, hay đợt bị ẩn, thì 404, như một đợt không có.
6. **Vai trò Thành viên**: vai trò thường, mang `mail.draft` (và về sau những quyền mọi thành viên cùng có). **Mọi thành viên
   hiện tại** đều giữ (anh nói "các thành viên còn lại": người có vai trò khác vẫn giữ thêm Thành viên, quyền là hợp của các
   vai trò nên không thừa không thiếu). Gán tự động khi có người mới (thêm tay, nhập CSV, người mới của lần chuyển gen, người
   quay lại), mất khi rời CLB như mọi vai trò. Migration gán cho mọi thành viên hiện tại.
7. **Bảng ở trên đổi theo**: Gửi mail mang `mail.campaigns` (đầy đủ, có duyệt); Ban Chủ nhiệm mang `mail.campaigns` (bỏ dòng
   "thêm `mail.approve`").
8. **Test**: unit cho luật thấy đợt nào (của mình, đã gửi không ẩn, còn lại 404); e2e: người chỉ có Thành viên soạn một đợt, gửi
   duyệt, không thấy nháp của người khác, thấy mẫu và mail đã gửi (không có người nhận); người có Gửi mail "Duyệt và gửi", ẩn
   một đợt thì thành viên không thấy nữa; mọi thành viên xem danh sách Bài viết, không có nút sửa.

Một nhánh, mỗi mục một commit, một PR lên staging.

---

## Phần C: Cấp tạm một lần (đăng 1 bài, gửi 1 đợt mail)

Anh (cùng ngày): quyền đăng bài chỉ vài cá nhân có; Trưởng ban Truyền thông giao quyền đăng bài nhanh cho thành viên trong Ban
Truyền thông, chỉ đăng được 1 bài, đăng xong thu hồi luôn (quyền tạm thời). Phần tạo campaign gửi mail cũng vậy.

9. **Cấp tạm** (bảng mới `temp_grants`: người được cấp, loại `post` hoặc `campaign`, người cấp, Ban, lúc cấp, lúc dùng, hạn,
   lúc thu hồi). Một lượt cấp cho phép **đúng một** việc:
   - `post`: tạo một bài, sửa bài đó, đăng (hoặc hẹn giờ) nó. Đăng xong lượt cấp **hết hiệu lực ngay**; sau đó người đó không sửa
     bài nữa (bài thuộc người có quyền Đăng bài). Không đụng bài khác.
   - `campaign`: tạo một đợt gửi và **gửi thẳng** nó (không qua duyệt, anh chọn), trong hạn mức ngày như mọi đợt. Gửi xong hết hiệu lực.
   - Hạn **3 ngày** nếu chưa dùng (anh chọn), người cấp hay quản trị viên thu hồi lúc nào cũng được. Một người có tối đa một lượt
     mỗi loại đang mở.
10. **Ai cấp**: hai quyền mới, tên ngắn (anh chọn): `grants.post` **"Cấp tạm đăng bài"** và `grants.campaign` **"Cấp tạm gửi mail"**, giữ qua vai
   trò như mọi quyền; **chỉ cấp cho thành viên hiện tại của Ban mình** (Ban chỉ thu hẹp người nhận, như `reports.team` đã làm).
   **Quyền theo cặp vai trò và Ban** (anh, cùng ngày: kết hợp Role và Ban để xác định người có thêm quyền đó). Một vai trò có
   thể mang thêm quyền **chỉ khi người giữ nó đang ở một Ban nhất định**: bảng mới `role_team_permissions` (vai trò, Ban,
   quyền). Quyền của một người = hợp quyền các vai trò + các quyền theo cặp (vai trò họ giữ, Ban hiện tại của họ). Đọc cùng
   lúc với vai trò ở mỗi request, nên đổi Ban hay đổi vai trò có hiệu lực ngay. Cấu hình ở Cài đặt → Vai trò, trong từng vai
   trò: "Thêm quyền khi ở Ban" (chọn Ban, chọn quyền); qua cùng chốt chặn leo thang (không cấp quyền mình không có), không
   nhận quyền chỉ dành cho quản trị viên.
   Bắt đầu (migration): **Trưởng ban + Ban Truyền thông → Cấp tạm đăng bài**; **Trưởng ban + Ban Đối ngoại & Sự kiện → Cấp tạm
   gửi mail**. Vai trò Trưởng ban tự nó không có hai quyền này. Ban Chủ nhiệm có cả hai, không theo Ban (anh đã chọn).
   **Phạm vi cấp**: người giữ quyền cấp cho thành viên hiện tại của Ban mình; Ban Chủ nhiệm, Quản trị viên cấp cho mọi thành viên.
   **Đổi một quyết định cũ**: 30/09/2026 anh quyết "Ban chỉ nhóm người, không cấp quyền" (AGENTS.md, `teams.test.ts` giữ). Nay
   Ban có thể **thêm** quyền cho một vai trò (không bao giờ tự nó cấp quyền cho ai không giữ vai trò); ghi vào
   `docs/decisions.md`, sửa `teams.test.ts` cho đúng luật mới (chỉ phần đọc quyền theo cặp được đọc Ban).
11. **Màn hình**: Cài đặt → Ban, trên dòng từng thành viên Ban mình: "Cấp tạm: đăng 1 bài" / "gửi 1 đợt mail", thấy lượt đang
   mở, thu hồi. Người được cấp nhận thông báo trong app có link tới Bài viết mới hay Đợt gửi mới; menu hiện mục tương ứng khi
   còn lượt. Nhật ký ghi cấp, dùng, hết hạn, thu hồi.
12. **Test**: unit cho luật (đúng Ban, một lượt mỗi loại, hết hạn, đã dùng); e2e: Trưởng ban cấp `post` cho một thành viên,
   người đó viết và đăng một bài, rồi không tạo được bài thứ hai và không sửa bài vừa đăng; cấp `campaign`, gửi thẳng một đợt,
   rồi hết; người ngoài Ban không cấp được; thu hồi trước khi dùng thì mất.

# Plan DF: Bỏ trang Tuyển thành viên (yêu cầu 29/11/2026, CHỜ DUYỆT)

Anh: bỏ phần code và trang tuyển thành viên; phân quyền không cần "Biên tập trang công khai" nữa.

**Phần 1: trang Tuyển thành viên (`/join`).** Hiện là trang công khai `JoinPage` (đăng ký, quyền lợi, các bước), bật tắt bằng
`SITE_CONTENT.recruitment.enabled` (chữ cố định trong contract từ Plan CJ). Nó còn có dải "đang tuyển" trên Hero trang chủ,
mục "Tuyển thành viên" trên menu và chân trang, neo `#join` của trang chủ, thẻ meta trong `seo.ts`, một dòng trong
`sitemap.xml`.

1. Xoá `JoinPage.tsx`, route `/join`, mục menu, link chân trang, dải trên Hero, `publicPaths.join`, mục `join` trong
   `homeAnchors`, phần `/join` của `seo.ts` và `sitemap.ts`, kiểu `RecruitmentContent` và `SITE_RECRUITMENT` trong contract
   (cùng chỗ `media.ts` đọc ảnh của nó). Ảnh đã tải lên cho trang này không còn trang nào dùng thì được thả như mọi ảnh khác.
2. **Link cũ không chết**: `/join` và `/#join` (đã gửi trong mail, chia sẻ trên Facebook) chuyển 301 về trang chủ, thêm một
   dòng vào `legacy-paths.ts` (luật của repo: bảng này chỉ thêm, không bớt).
3. **Giữ nguyên** (không phải trang tuyển): loại kỳ "Đợt tuyển" trong Dữ liệu phân tích (nhãn thời gian cho Power BI) và mẫu
   mail "Tuyển thành viên" trong Gửi mail (một dòng dữ liệu của CLB, anh xoá trong Mẫu mail nếu muốn).
4. E2e của trang `/join` bỏ; thêm kiểm tra `/join` trả 301 về `/`, trang chủ không còn link tới nó, sitemap không có nó.

**Phần 2 (vai trò Biên tập trang công khai)** chuyển sang Plan DG: vai trò không bị xoá mà đổi thành "Đăng bài" (anh, cùng ngày: đăng bài thường là thành viên Ban Truyền thông và cần có quyền).

Một nhánh, mỗi mục một commit, một PR lên staging.

---

# Plan DE: Việc chưa giao, bình luận sửa và xoá, nút lọc gọn (yêu cầu 29/11/2026, ĐÃ DUYỆT 29/11/2026)

Anh: gộp ba plan viết riêng (DD, DB, DC) vào một và làm. Theo đề xuất: xoá bình luận bất cứ lúc nào, có Nhận việc và nhắc
hạn người tạo việc chưa giao. Một nhánh, mỗi mục một commit, một PR lên staging.

## Phần A: Việc chưa giao cho ai (Plan DD)

Anh: cho phép tạo task nhưng chưa gắn assign.

**Hiện trạng.** Server bắt buộc ít nhất một người được giao (`sanitizeTask`, `task-rules.ts`: "Giao cho ít nhất một người."),
form tạo việc và ô sửa người được giao cũng chặn. Việc không còn ai thật ra đã có: người rời CLB được gỡ khỏi việc chưa xong,
việc đó còn lại không người làm. Chỉ người được giao hoặc người duyệt (quản lý dự án, `tasks.manage`) chuyển cột được
(`taskMoveProblem`); nhắc hạn lúc 9 giờ chỉ gửi cho người được giao.

**Làm:**

1. **Luật** (contract và server): `assigneeIds` được rỗng khi tạo và khi sửa (bỏ hai chỗ chặn ở server, form tạo việc và ô
   sửa người được giao). Mọi luật khác giữ nguyên: người được giao vẫn phải là thành viên dự án, tối đa như cũ.
2. **Hiện "Chưa giao"**: thẻ trên bảng, dòng ở dạng Danh sách và dialog việc ghi "Chưa giao" (chữ xám, không avatar) thay
   cho chỗ trống. Bảng có thêm lọc "Chưa giao" trong menu Lọc, để quản lý dự án thấy việc chưa ai nhận.
3. **Nhận việc**: thành viên dự án thấy nút "Nhận việc" trên việc chưa giao (dialog việc), bấm là tự giao cho mình (cùng
   action sửa người được giao, server kiểm tra người nhận là chính mình, việc chưa giao, còn ở Cần làm hoặc Đang làm). Báo cho
   người tạo việc trong app. Không nhận được việc đã có người (khi đó vẫn như nay: người tạo hoặc quản lý giao lại).
4. **Ai chuyển cột việc chưa giao**: như nay, người duyệt (quản lý dự án, `tasks.manage`); người tạo việc còn sửa được khi
   việc ở Cần làm, Đang làm như luật hiện tại. Thành viên khác nhận việc trước rồi mới chuyển.
5. **Nhắc hạn**: việc chưa giao sắp đến hạn nhắc người tạo việc (thay vì không ai), một lần như hiện nay.
6. **Việc của tôi** giữ nguyên (chỉ việc giao cho mình); số việc trên menu không đếm việc chưa giao.
7. **Test**: unit cho luật (tạo rỗng, sửa về rỗng, nhận việc: thành viên dự án được, người ngoài dự án không, việc đã có người
   không, việc đã nộp không). E2e: tạo việc không chọn ai thì tạo được và thẻ ghi "Chưa giao"; một thành viên mở và bấm
   Nhận việc, thẻ đổi sang tên họ trên màn khác ngay (realtime); lọc Chưa giao; axe, 1440 và 390. Tài liệu trong AGENTS.md
   (bảng quyền của Projects and tasks).

Không cần migration. Một nhánh, mỗi mục một commit, một PR lên staging.

---

## Phần C: Bớt nút lọc, không nút nào bị che (Plan DC)

Anh (ảnh Thu/Chi, Khoản của tôi): nhiều filter quá và đang bị che mất.

**Vì sao.** Thu/Chi có 7 nút trạng thái (Tất cả, Chờ duyệt, Đang thu hoặc chờ hoàn, Còn người chưa thanh toán, Đã xong, Bị từ
chối, Đã huỷ). Từ 1536 px chúng xếp chung một hàng với ô tìm; hàng nút cuộn ngang và mờ dần ở mép, nên "Bị từ chối" và
"Đã huỷ" nằm khuất sau ô tìm, không ai biết mà cuộn. Hầu hết các nút đếm 0.

**Làm:**

1. **Ẩn nút đếm 0** (trừ Tất cả và nút đang chọn): ai có 1 khoản thì chỉ thấy Tất cả và trạng thái của khoản đó. Một nút chỉ
   hiện khi bấm vào ra ít nhất một dòng. Áp cho `FilterPills` ở mọi màn có đếm (Gửi mail, Bài viết, Tài liệu, Điểm danh,
   Thành viên…), qua một tuỳ chọn bật mặc định cho Thu/Chi và tắt nơi nào số 0 vẫn có ý nghĩa (sẽ xem từng màn).
2. **Nhãn ngắn ở mọi cỡ màn** khi có: "Đang xử lý", "Chưa thanh toán", "Từ chối" (hiện chỉ dùng trên điện thoại). Nhãn dài
   vẫn là tên đọc cho trình đọc màn hình và hiện khi rê chuột.
3. **Không bao giờ bị che**: từ `sm` hàng nút xuống dòng khi hết chỗ thay vì cuộn ngang ngầm; ô tìm chỉ đứng cùng hàng khi
   cả hàng nút vừa, nếu không thì xuống hàng riêng (đo bằng container query, không theo một mốc màn cố định).
4. **Test**: e2e Thu/Chi ở 1280, 1536, 1920 với đủ 7 trạng thái có dữ liệu: mọi nút nằm trọn trong khung, không nút nào bị
   ô tìm đè (so hộp bao); với một khoản chỉ có Tất cả và một nút; axe. Unit cho luật ẩn nút.

Một nhánh, mỗi mục một commit, một PR lên staging.

---

## Phần B: Sửa và xoá bình luận của mình trong việc (Plan DB)

Anh: cho phép xoá và chỉnh sửa bình luận của mình trên task; chỉ chỉnh sửa trong 5 phút.

**Hiện trạng.** Bình luận là một dòng `task_activity` (kind `comment`), cùng bảng với lịch sử; `tasks.comment_count` đếm
chúng. Mỗi lần ghi vào việc đẩy bản sửa đổi của bảng việc lên một (`task_board.rev`) và đẩy `TaskChange` cho mọi màn đang
mở (Plan AJ); một test giữ điều đó. Bình luận báo cho người của việc trong app (`TASK_COMMENT`, chỉ vào chuông, không hiện
pop-up). Hiện không có cách sửa hay xoá.

**Luật (một hàm thuần trong contract, server dùng để quyết, màn hình dùng để hiện nút):**

- Chỉ **người viết**, chỉ **bình luận** (không phải dòng lịch sử), việc **chưa lưu trữ**, người đó còn là thành viên hiện tại.
- **Sửa: trong 5 phút** kể từ lúc gửi (tính theo giờ server). Quá 5 phút nút Sửa không còn; server từ chối với lời "Chỉ sửa
  được trong 5 phút sau khi gửi.". Nội dung mới theo cùng luật như khi gửi (không rỗng, độ dài tối đa như hiện nay).
- **Xoá: bất cứ lúc nào** (đề xuất; anh muốn giới hạn thì nói). Hỏi lại một câu trước khi xoá.
- Quản lý dự án hay quản trị viên **không** sửa, xoá bình luận của người khác (anh nói "của mình"; nếu cần quyền gỡ bình
  luận của người khác thì làm sau).

**Làm:**

1. **Migration 0065**: `task_activity.edited_at` (giờ Việt Nam, rỗng nếu chưa sửa). Xoá là xoá thật dòng bình luận, nhưng
   **bản sao** vào `archived_records` trước trong cùng batch như mọi thứ bị xoá (Plan U); sửa cũng lưu bản cũ vào đó, để
   không mất gì cho dữ liệu phân tích.
2. **API** (`shared/contract`): `editTaskComment` (PATCH `/tasks/:taskId/comments/:activityId`, `body`) và
   `deleteTaskComment` (DELETE cùng đường), `session`. Mỗi cái là một batch: kiểm tra luật, ghi (xoá thì giảm
   `comment_count`), đẩy `task_board.rev` lên một, đọc lại. `TaskActivity` có thêm `editedAt?`. Hai loại `TaskChange` mới:
   `comment` (một dòng đã sửa) và `commentDeleted` (id dòng bị xoá), đẩy realtime cho các màn đang mở và áp vào ngay
   (`lib/task-changes.ts`), như bình luận mới. Không gửi thông báo cho ai; thông báo đã gửi trước đó giữ nguyên chữ cũ.
   Nhật ký ghi `EDIT_TASK_COMMENT`, `DELETE_TASK_COMMENT`. `live/effects.ts` ghi hai action này.
3. **Màn hình** (dialog việc, phần Hoạt động): bình luận của mình có nút ⋯ (Sửa khi còn trong 5 phút, Xoá). Sửa ngay tại
   chỗ: ô nhập thay cho chữ, Enter lưu, Ctrl/Shift+Enter xuống dòng, Esc huỷ (không đóng dialog), gõ tiếng Việt không bị
   gửi giữa chừng. Bình luận đã sửa có chữ nhỏ "đã sửa" cạnh giờ. Nút Sửa tự biến mất khi hết 5 phút dù đang mở. Xoá: hỏi
   "Xoá bình luận này?", xong thì dòng biến mất, nhóm bình luận liên tiếp của cùng người vẫn liền mạch. Trên điện thoại ⋯ là
   bottom sheet.
4. **Test**: unit cho luật (người viết, dòng lịch sử, việc lưu trữ, cựu thành viên, đúng 5 phút, quá 5 phút). E2e: gửi rồi
   sửa trong 5 phút (một màn khác đang mở thấy ngay chữ mới và "đã sửa"), giả lập quá 5 phút (đặt `created_at` lùi lại) thì
   không còn Sửa và server từ chối; xoá (màn khác thấy biến mất, số bình luận giảm); người khác không thấy ⋯ và server từ
   chối sửa, xoá bình luận không phải của mình; axe, 1440 và 390.
5. **Tài liệu**: đoạn "Projects and tasks" trong AGENTS.md.

Một nhánh, mỗi mục một commit, một PR lên staging.

---

# Plan DA: Màn Tạo khoản gọn và cùng cỡ (yêu cầu 29/11/2026, ĐÃ DUYỆT 29/11/2026; làm mục 9 trước)

Anh: sắp xếp lại UI các màn tạo bill cho các component cùng kích cỡ và chuẩn bố cục hơn, lược bỏ các note không cần thiết.

**Đã xem** (ảnh chụp từng bước trên staging, 1440 và 390 px):

- *Cỡ không đều.* Ô Số tiền cao 50 px (chữ to), Ngày chi 44, Nội dung 42, Gắn với 42. Ở bước Chia cho ai, các nút ban
  (36 px), nút Chia đều / Tuỳ chỉnh (40), ô tìm (42) và ô số tiền của từng người (34) mỗi cái một cỡ; hàng ban bị cắt ngang
  ("Đối ngoại & Sự kiện 3" mất nửa). Thẻ bước đã xong cao 60, bước sắp tới cao 60 nhưng có hai dòng, bước đang làm khác hẳn.
  Hai thẻ Loại khoản cao theo chữ.
- *Thứ tự khác nhau.* Máy tính: Số tiền và Ngày trên, Nội dung dưới; điện thoại: Nội dung trước.
- *Ghi chú thừa.* Mỗi bước (cả 5 bước sắp tới) có một dòng giải thích dưới tên; "Ai đọc cũng biết khoản này là gì";
  thanh dưới luôn ghi "Bản nháp được giữ đến khi đóng tab." (đã sai: nháp lưu cả trên tài khoản từ Plan BO); dòng "Đã lưu
  nháp lúc" riêng ở đầu trang cạnh nhãn "Nháp" trong Tóm tắt; thẻ đã xong lặp "Bước 1:", "Bước 2:" trên mỗi dòng.
- *Một điều nói ba lần.* Khi chia tuỳ chỉnh chưa khớp: dải vàng trong bước, ô đỏ "Còn thiếu" và ô vàng "Còn thiếu: Tổng
  chia khác tổng khoản" trong Tóm tắt, cộng câu ở thanh dưới.
- *Bước Xem lại* nhắc lại đúng Tóm tắt bên phải (tổng to, khoản, người ứng, cách chia) ngay cạnh nhau.

**Làm:**

1. **Một cỡ cho mọi ô**: ô nhập, ô ngày, ô chọn, ô tìm, chọn người ứng cao 44 px (`ui.field` thêm `h-11`); Số tiền giữ chữ
   đậm màu brand nhưng cùng chiều cao. Nút nhóm (Chia đều / Tuỳ chỉnh), nút ban và ô số tiền từng người cao 40 px.
2. **Một thứ tự cho mọi màn**: Nội dung chi (cả hàng), rồi Số tiền và Ngày chi cùng hàng (điện thoại: hai cột vẫn vừa,
   ngày rút gọn), rồi Gắn với.
3. **Thẻ bước một cỡ**: đã xong, sắp tới và tiêu đề bước đang làm cùng cao 56 px, cùng lề trái (số hoặc dấu tích 24 px).
   Đã xong là một dòng "Khoản chi: Tiền sân cầu lông, 300.000 đ, 29/11" với Sửa ở phải, như điện thoại đang làm (bỏ dòng
   "Bước N:"). Sắp tới chỉ còn tên. Hai thẻ Loại khoản bằng nhau, mô tả một dòng.
4. **Bước Chia cho ai**: hàng 1 là Cách chia (Chia đều / Tuỳ chỉnh) bên trái và ô tìm bên phải cùng cao; hàng 2 là
   "Thêm cả ban" với các nút ban xuống dòng khi hết chỗ, không cuộn ngang, không bị cắt. Mỗi người một hàng cao 56 px, ô
   số tiền rộng cố định. Dải "Còn thiếu ... / Chia nốt" giữ (có nút làm việc), là chỗ duy nhất trong bước nói chuyện này.
5. **Bỏ ghi chú**: dòng giải thích dưới tên mỗi bước; "Ai đọc cũng biết khoản này là gì"; "Bản nháp được giữ đến khi
   đóng tab."; dòng "Đã lưu nháp lúc" ở đầu trang chuyển vào đầu Tóm tắt thay cho nhãn "Nháp" ("Đã lưu 14:05"). Giữ ghi
   chú có ích: "(không bắt buộc)" ở Gắn với và Hoá đơn, ghi chú quỹ CLB hoàn ứng (rút còn một câu), lý do bị chặn.
6. **Mỗi điều nói một lần**: Tóm tắt chỉ còn số (Tổng, Khoản chi, Người ứng, Chia cho, Mỗi người hoặc Đã chia x/y);
   thứ còn thiếu chỉ nói ở thanh dưới, cạnh nút Tiếp (nơi người ta nhìn khi nút bị khoá). Bỏ hai ô "Còn thiếu" trong
   Tóm tắt.
7. **Bước Xem lại**: ẩn Tóm tắt bên phải (bước này đã là bản đầy đủ), các thẻ đã xong vẫn có Sửa. Thanh dưới chỉ còn
   Quay lại và Tạo khoản, câu "Khoản sẽ chờ duyệt" chỉ khi cần duyệt.
8. **Thanh dưới** trên máy tính rộng bằng cột form (không tràn sang cột Tóm tắt), dính đáy như nay.
9. **Thông tin khoản trên điện thoại bị cắt chữ** (anh báo thêm cùng ngày; dialog khoản, không phải màn tạo). Dưới tên
   khoản là hai cột "Tổng 20.000 đ | Ngày chi 28/11…", "Người ứng QA … | Người tạo QA …": nhãn và giá trị chung một dòng,
   giá trị bị `truncate`, và cả khối nằm cạnh nút ⋯ và Đóng nên chỉ còn khoảng 240 px. Sửa: dưới `sm` khối thông tin
   xuống hẳn một hàng riêng rộng hết dialog; mỗi ô là nhãn nhỏ ở trên, giá trị ở dưới, xuống dòng khi dài (không cắt);
   vẫn hai cột. Từ `sm` giữ như nay. E2e ở 390 px: không phần tử nào trong `bill-facts` bị tràn (`scrollWidth >
   clientWidth`), tên dài đọc đủ. Mục này nhỏ và độc lập, làm được trước các mục khác nếu anh duyệt riêng.

Không đổi: các bước, luật, dữ liệu gửi đi, nháp, địa chỉ `?step=`. Mỗi mục một commit. Test: e2e Tạo khoản hiện có chạy
lại (sửa những chỗ đọc chữ đã bỏ); thêm một e2e đo chiều cao các ô ở bước 2 và 4 (bằng nhau, 1440 và 390), không còn
"Bản nháp được giữ", Tóm tắt không có "Còn thiếu", axe sạch. Chụp lại từng bước trước và sau để anh so.

Một nhánh, một PR lên staging.

---

# Plan CZ: Một component cho menu chọn (yêu cầu 29/11/2026, ĐÃ DUYỆT 29/11/2026, cách 1)

Anh: các menu dropdown đều là kiểu mặc định, nhìn rất xấu trên PC Windows; đưa về một component chung.

**Hiện trạng.** 25 chỗ `<select>` trong 19 file (lọc Thành viên, soạn bài, Form tự động, người nhận chiến dịch, sửa
việc, dự án, Thống kê, lịch tự động, dữ liệu phân tích, Cài đặt, Thống kê thành viên, người gửi mail, phản hồi, Nhật
ký, bàn giao gen, tạo khoản, dialog khoản, số dòng của `PageBar`, chọn ban dẫn đầu). Nút đóng đã được làm cho giống ô
nhập (`index.css`: bỏ giao diện gốc, mũi tên riêng). Cái xấu là **danh sách xổ xuống**: trình duyệt giao cho hệ điều
hành vẽ, nên trên Windows nó là hộp vuông, chữ hệ thống, viền xanh, không theo màu và chế độ tối của trang.

**Hai cách, đề xuất cách 1.**

1. **Giữ `<select>` thật, bật giao diện tuỳ biến của trình duyệt** (`appearance: base-select`, modern-web-guidance
   "branded-select-styling"). Chrome và Edge từ 135, Safari từ 27 vẽ danh sách bằng CSS của mình: bo góc, bóng, chữ Be
   Vietnam Pro, dấu tích ở mục đang chọn, nền tối theo chế độ tối, nằm ở top layer nên không bị dialog che. Bàn phím, trình
   đọc màn hình, form và mọi `onChange` giữ nguyên vì vẫn là `<select>`. Firefox chưa hỗ trợ thì vẫn là danh sách hệ thống
   như hôm nay (không hỏng gì). Gần như không thêm JavaScript.
2. **Tự dựng một listbox** (nút + popover + định vị theo nút, tự lo bàn phím và ARIA). Giống nhau trên mọi trình duyệt kể
   cả Firefox, nhưng phải tự làm lại những gì `<select>` có sẵn (gõ chữ để nhảy, phím mũi tên, Home/End, trình đọc màn
   hình, form), nhiều mã hơn, dễ sai trợ năng, tăng bundle.

PC trong CLB chủ yếu dùng Chrome hoặc Edge, nên cách 1 sửa đúng chỗ xấu với ít rủi ro nhất.

**Làm (cách 1):**

1. **`components/ui/Select.tsx`**: bọc `<select>` thật. Nhận mọi thuộc tính của `<select>`, thêm `options` (giá trị,
   nhãn, có thể nhóm và vô hiệu) hoặc nhận `<option>` con như hiện nay, cỡ `md` (như ô nhập) và `sm` (thanh lọc, số dòng).
   Lớp `hb-select` trong `index.css`: nút như `ui.field`; `::picker(select)` bo 14px, viền, bóng như `ui.popover`, cao tối
   đa khoảng 20rem rồi cuộn; mục cao 40px, nền khi rê và khi chọn bằng bàn phím theo màu brand, `option::checkmark` màu
   brand; chế độ tối đủ tương phản (axe). Mũi tên chung một kiểu. Danh sách rộng ít nhất bằng nút.
2. **Chỉ bật giao diện tuỳ biến khi dùng chuột hoặc bút** (`@media (pointer: fine)`). Điện thoại và máy tính bảng giữ bộ
   chọn hệ thống (bánh xe trên iPhone, danh sách to dễ bấm trên Android), như hướng dẫn khuyên.
3. **Chuyển 25 chỗ sang `Select`**, mỗi nhóm màn một commit (Cài đặt, Gửi mail, Công việc, Thu/Chi, Thống kê và Nhật ký,
   soạn bài, gen, `PageBar` và `TeamLeadPicker`). Không đổi giá trị, nhãn hay hành vi nào.
4. **Test đọc mã**: không file nào ngoài `Select.tsx` viết `<select>`. **E2e** ở 1440 px: mở một menu (lọc Thành viên),
   danh sách có `appearance: base-select`, nằm trong khung nhìn, chọn bằng chuột và bằng bàn phím (mũi tên, Enter) đổi
   đúng giá trị, axe sạch cả sáng và tối; ở 390 px vẫn là bộ chọn hệ thống.
5. **Tài liệu**: `.agents/rules/ui-conventions.md` (menu chọn là `Select`), AGENTS.md một đoạn.

Không đụng: các bộ chọn tự dựng đã có (chọn người ứng, chọn dự án, menu ⋯, chọn người làm), vì chúng có tìm kiếm, ảnh
hoặc hành động, không phải danh sách giá trị đơn giản.

Kiểm tra trên Windows: Chrome vẽ danh sách `base-select` bằng CSS của trang nên giống nhau trên mọi hệ điều hành; mình
chụp ở Chrome trên máy này. Anh xem lại trên một máy Windows ở staging trước khi lên production.

Một nhánh, một PR lên staging.

---

# Plan CY: Học từ eoffice và ediploma (yêu cầu 29/11/2026, ĐÃ DUYỆT 29/11/2026 mục 2, 1, 3)

Anh: cho agent phân tích ediploma-v5 và eoffice-v3 (nhất là FE của eoffice), xem cái nào hợp với các vấn đề của HBAC.

**Hai hệ thống dùng gì.** eoffice-v3: Vue 3.5 + PrimeVue 4 + Tailwind 4, TanStack Query, Pinia, client API sinh từ
OpenAPI, vee-validate + zod, SSE và FCM cho thông báo; backend Kotlin Spring Boot 4 + Postgres. Không có e2e cho FE,
6 file test, không dark mode. ediploma-v5: React 18 + MUI 6, React Query, react-hook-form + yup, i18next, OIDC;
backend Kotlin Spring Boot 3 + Spring Batch (gửi mail theo lô), iText (bằng PDF), Playwright chạy trên staging.

**HBAC đã hơn ở:** cỡ dialog theo loại (`ModalSize`), hợp đồng API dùng chung cho cả hai phía (tốt hơn sinh từ
OpenAPI), trợ năng (axe trong e2e), dark mode, bộ e2e lớn. Hàng đợi mail đã có đủ những gì Spring Batch của ediploma
làm (trạng thái từng người nhận, giành dòng, dừng khi hết hạn mức, chuyển tài khoản, Cloudflare gửi song song), và
mẫu chọn nhà cung cấp mail vốn đã lấy từ ediploma. Không lấy: Vue/PrimeVue, OpenAPI, i18n, chữ ký số, theme theo đơn vị.

**Lấy về (theo giá trị trên công sức):**

1. **Nút thao tác do server quyết (từ eoffice `useGetAvailableActions`, `ProcessButtonsOD`).** Khoản hiện mang 11 cờ
   `can*` rời (`canApprove`, `canReject`, `canMarkReimbursed`…) và màn tự ghép. Thay bằng `actions: BillAction[]`
   (mỗi mục: mã, nhãn, có cần lý do, lý do bị chặn nếu có) do server tính từ cùng các luật hiện nay; dialog khoản,
   Duyệt và thanh dưới chỉ vẽ những gì có trong danh sách. Giữ các cờ cũ một bản phát hành rồi bỏ. Test: mỗi vai trò
   (người tạo, người ứng, người duyệt, chi quỹ, cựu thành viên) thấy đúng bộ nút, server từ chối mọi nút không có
   trong danh sách. Cỡ: vừa.
2. **Một khung dialog (eoffice ghi rõ trong DESIGN.md; HBAC làm tốt hơn nhưng chưa xong).** 10 màn còn dùng `useModal`
   cũ cho dialog thật (dialog khoản, dialog việc, Cài đặt, hoá đơn, Mẫu mail, soạn bài, Cá nhân, chọn người ứng, thanh
   chọn thành viên); 4 chỗ `<Modal>` không ghi `size`. Chuyển hết sang `Modal` với `size`, rồi thêm test đọc mã: mọi
   `<Modal>` phải có `size`, không file nào ngoài menu và bottom sheet gọi `useModal`. Cỡ: nhỏ đến vừa.
3. **Một khung bảng dùng chung (từ eoffice `AppTable`).** 7 màn tự viết `<table>` (Thành viên, Ngân hàng, Nhật ký,
   Thống kê thành viên, báo cáo nợ, Cá nhân, nhập danh sách) và mỗi màn tự lo đầu bảng dính, chọn nhiều, trống, đang
   tải, phân trang. Làm `DataTable` (cột khai báo, ô tuỳ biến, đầu dính sẵn, `SelectionHeader` và `SelectAvatar` có
   sẵn, trạng thái trống, đang tải, lỗi, `PageBar`, trên điện thoại thành danh sách thẻ), chuyển từng màn sang, mỗi màn
   một commit. Không thêm thư viện. Cỡ: vừa đến lớn.
4. **Quy tắc "dùng component có sẵn trước" (từ eoffice DESIGN.md, PRODUCT.md).** Thêm vào `.agents/rules/ui-conventions.md`
   danh mục component dùng chung (Modal và các cỡ, DataTable, HubNav và các lớp HUB_*, SelectionHeader, BottomSheet,
   MemberLink, StatePanel…) và luật: không viết lại markup đã có, không tự đặt chiều rộng dialog, component mới phải
   nói vì sao cái cũ không dùng được. Cỡ: nhỏ.
5. **E2e chạy song song (ediploma chạy `fullyParallel`).** HBAC đang `workers: 1`, `fullyParallel: false`, 2 shard.
   Cho mỗi worker dữ liệu riêng (email và tên có hậu tố theo worker, không test nào đọc dữ liệu chung mà không lọc),
   rồi tăng lên 2 đến 3 worker mỗi shard; chuyển các kiểm tra thuần logic còn trong e2e xuống Vitest. Đo thời gian CI
   trước và sau. Cỡ: vừa.

Để sau (nhỏ, làm khi đụng tới): cuộn tới ô lỗi đầu tiên cho mọi form (eoffice `formAutoScroll`), phân trang theo con trỏ
cho Nhật ký, một hàm `notify(activity)` gửi ra các kênh (eoffice `DelegatingNotifier`).

Đề xuất thứ tự: 4, 2, 1, 3, 5. Mỗi mục một nhánh và PR riêng lên staging.

**Anh duyệt (29/11/2026): mục 2, rồi 1, rồi 3.** Mục 4 và 5 chưa làm.

---

# Plan CX: Ảnh phóng to và tên mở hồ sơ (yêu cầu 29/11/2026, ĐÃ DUYỆT 29/11/2026)

Anh: mở thêm, bấm ảnh để phóng to, bấm tên ở công việc, khoản hay thông báo để mở hồ sơ người đó. Hiện ai đăng nhập
cũng đọc được hồ sơ (`getMemberProfile`), nhưng thành viên thường không có đường nào bấm tới hồ sơ người khác, và ảnh
chỉ hiện 80 px. Không đổi quyền: hồ sơ vẫn chỉ có tên, ảnh, gen, Ban, trạng thái, vai trò; email và tab Hoạt động
vẫn như cũ (chính mình, `members.manage`, `reports.view`, `reports.team` cùng Ban).

1. **Ảnh phóng to.** Trên hồ sơ, bấm ảnh của người khác mở ảnh lớn giữa màn hình (`Modal size="confirm"`, nền tối,
   Esc hoặc bấm ra ngoài để đóng, tên người dưới ảnh). Người không có ảnh thì ảnh không bấm được. Ảnh của chính mình
   giữ nút đổi ảnh như cũ, thêm "Xem ảnh" trong đó.
2. **Ảnh đủ nét khi phóng to.** Ảnh mới cắt ra 512×512 thay vì 256×256 (vẫn WebP, vẫn dưới 1 MB, server không đổi).
   Ảnh đã có giữ 256 px: hiện tối đa 256 px cho khỏi mờ, đến khi người đó đổi ảnh.
3. **Một widget tên dẫn tới hồ sơ** (`components/MemberLink.tsx`): nhận `memberId`, tìm `publicId` trong danh sách
   thành viên app đã có (không thêm request), hiện tên (và ảnh khi cần) thành link `/members/<publicId>`. Người không
   còn trong danh sách (đã xoá) thì chỉ hiện chữ. Đang ở chế độ Chọn thì không là link (giữ quy tắc của Plan BN).
4. **Nơi gắn link:**
   - **Công việc:** người làm, người tạo, tên trong bình luận và lịch sử, người trong dự án.
   - **Khoản:** người ứng tiền, người tạo, từng người trong danh sách chia, tên trong Lịch sử, người duyệt. Bấm tên
     ra khỏi dialog khoản; Quay lại về đúng khoản (dialog nằm trong địa chỉ, `?bill=`).
   - **Thông báo:** người gửi ở danh sách Đã gửi, danh sách Ai đã đọc. Một dòng trong Hộp thư hiện không mang tên ai
     gửi (`AppNotification` không có), nên Hộp thư không đổi; thông báo tự động đã có link tới khoản hay việc đó.
   - **Thêm:** Điểm danh (danh sách người tham dự), Cài đặt → Thành viên, Ban.
5. **Kiểm thử:** e2e: thành viên thường bấm tên trong một việc và một khoản tới đúng hồ sơ, không thấy email người
   kia; bấm ảnh mở ảnh lớn, Esc đóng; người đã rời CLB vẫn mở được; axe và tràn ngang ở 390 và 1440 px.

Không làm: trang danh bạ thành viên (đã bỏ 28/09/2026), hiện thêm thông tin trên hồ sơ, lưu người gửi cho thông báo
tự động (cần migration; làm riêng nếu anh muốn).

---

# Plan CW: Mỗi dialog một cỡ hợp với nội dung (yêu cầu 28/11/2026, ĐÃ DUYỆT 28/11/2026)

Anh: không phải modal hay popup nào cũng cần cả màn hình; cỡ theo nội dung, cái nào tương đồng mới cùng cỡ. Hiện `form` luôn chiếm cả màn hình điện thoại (kể cả một danh sách ngắn hay một ảnh để cắt), và nhiều dialog tự đặt chiều rộng (`max-w-md`, `max-w-lg`, `max-w-2xl`, `max-w-3xl`).

| Loại (`Modal size`) | Nội dung | Máy tính | Điện thoại | Dialog |
|---|---|---|---|---|
| `confirm` | Một câu hỏi, hai nút | 28rem, cao theo nội dung | Thẻ giữa màn hình | Xác nhận chung, Xoá hẳn khoản, Xoá hẳn thành viên, Tiến độ gửi email |
| `short` | 1 đến 4 trường | 28rem, cao theo nội dung | Sheet từ đáy, cao theo nội dung | Ngân hàng, Tạo/sửa ban, Hẹn giờ gửi, Rời CLB, Vai trò của một người, Sửa tên và email, Ảnh đại diện |
| `list` (mới) | Danh sách để đọc hoặc chọn | 32rem, tối đa 80% màn hình, danh sách cuộn bên trong | Sheet từ đáy, tối đa 90% | Ai đã đọc, Thêm người vào ban, Mail lỗi của form, Danh sách tài liệu |
| `form` | Nhiều trường, gõ nhiều | 40rem | Cả màn hình | Sự kiện, Dự án, Vai trò, Thêm/sửa form tự động, Nhập thành viên từ CSV |
| `work` | Hai cột, tab, nhiều thao tác | 64 đến 80rem | Cả màn hình | Tạo/sửa công việc, Thư viện ảnh, Tạo đợt gửi, Báo cáo công nợ (hộp khoản, hộp công việc và Cài đặt đã ở cỡ này) |
| `screen` | Khung thiết bị | Toàn màn hình | Toàn màn hình | Phóng to bài viết, Toàn màn hình của mail |

- **Nguồn cỡ duy nhất:** mọi dialog lấy cỡ từ `Modal`, không đặt chiều rộng riêng.
- **Dialog kiểu cũ:** những dialog còn dùng `useModal` mà dễ chuyển thì chuyển (Tiến độ gửi email).
- **Test e2e** ở 1440 và 390 px:
  - Mỗi loại đúng chiều rộng.
  - Xác nhận, form ngắn và danh sách không chiếm cả màn hình điện thoại.
  - Form dài và không gian làm việc thì chiếm cả màn hình điện thoại.
  - Không tràn ngang.

---

# Plan CV: Gửi mail qua Cloudflare Email Service (yêu cầu 28/11/2026, ĐÃ DUYỆT 28/11/2026)

**Vì sao:**
- Hiện mỗi mail đi lần lượt qua một kết nối SMTP tới Gmail, khoảng 0,73 giây một mail (đo trên đợt gửi #23).
- Gmail cá nhân giới hạn 500 mail mỗi ngày.
- Anh sẽ thêm tài khoản SMTP của CLB trong Cài đặt → Email (đã hỗ trợ sẵn, không cần code), và muốn thử thêm Cloudflare.

**Cloudflare Email Service** (đọc docs chính thức 28/11/2026):
- **Cách gửi:** gửi thẳng từ Worker qua binding `send_email`, gọi `env.EMAIL.send({ from, to, subject, html, text, replyTo, headers })`. Thành công trả `{ messageId }`. Lỗi trả mã, ví dụ `E_DAILY_LIMIT_EXCEEDED`, `E_RATE_LIMIT_EXCEEDED`, `E_RECIPIENT_SUPPRESSED`, `E_SENDER_NOT_VERIFIED`.
- **Giới hạn:** không có giới hạn mỗi giây được công bố. Tài khoản mới có hạn mức ngày thấp, tăng dần theo thời gian. Tối đa 50 người nhận một mail, 25 MiB một mail.
- **Gói và giá:**
  - Workers Free chỉ gửi tới địa chỉ đã xác minh.
  - Workers Paid gửi cho bất kỳ ai, kèm 3.000 mail mỗi tháng, sau đó $0,35 cho mỗi 1.000 mail.
- **Điều kiện:** domain phải dùng DNS của Cloudflare (`hbac.io.vn` đã dùng). Thêm domain gửi trong dashboard, Cloudflare tự tạo các bản ghi MX, SPF, DKIM, DMARC trên `cf-bounce`.

**Làm gì:**
1. **Một loại tài khoản gửi mới, "Cloudflare":**
   - Đặt trong Cài đặt → Email, cạnh các tài khoản SMTP.
   - Các trường: địa chỉ gửi (ví dụ `thongbao@hbac.io.vn`), tên hiển thị, hạn mức ngày.
   - Không có mật khẩu: binding không cần khoá.
   - Đi chung thứ tự ưu tiên và cơ chế tự chuyển tài khoản khi hết lượt (`openMailSession`).
2. **Gửi song song:**
   - Với tài khoản Cloudflare, mỗi lượt gửi 5 mail cùng lúc thay vì lần lượt. Mỗi mail vẫn được đánh dấu riêng: đã gửi, lỗi, hay trả lại hàng đợi.
   - `E_DAILY_LIMIT_EXCEEDED` hoặc `E_RATE_LIMIT_EXCEEDED` được coi như hết hạn mức: tạm nghỉ tài khoản đó, chuyển sang tài khoản khác.
   - `E_RECIPIENT_SUPPRESSED` và lỗi địa chỉ chỉ làm hỏng mail đó.
3. **wrangler.toml:** thêm `[[send_email]] name = "EMAIL"` cho production và staging. Không có binding thì loại tài khoản này báo "chưa sẵn sàng", không gửi.
4. **Thử trên staging trước** (gói Free đủ):
   - Staging dồn mọi mail về một địa chỉ (`MAIL_REDIRECT_TO`). Xác minh địa chỉ đó trong Cloudflare là gửi thử được thật.
   - Đo 100 mail mất bao lâu, so với SMTP Gmail.
5. **Production:** chỉ sau khi anh xem kết quả trên staging, và tài khoản Cloudflare đã lên Workers Paid.

**Anh cần làm** (mình không tự làm vì đụng DNS và thanh toán):
- Trong dashboard: Compute → Email Service → Email Sending → Onboard Domain `hbac.io.vn`.
- Xác minh địa chỉ nhận của staging.
- Quyết định lên Workers Paid khi muốn dùng thật.

**Test:**
- Unit test bộ gửi Cloudflare: map mã lỗi, gửi song song, trả lại hàng đợi khi hết giờ hoặc hết lượt.
- Test phần Cài đặt.
- e2e dùng bản giả của binding (như `MAIL_PROVIDER = log`).
- Đo thật trên staging.

---

# Plan CU: Màn Thông báo theo khung hub như các màn trong Nội dung (yêu cầu 28/11/2026, ĐÃ DUYỆT 28/11/2026)

Hiện tại: một hàng tab (Hộp thư, Gửi thông báo, Tự động) trong trang rộng 1152 px, mỗi tab một bố cục riêng. Sau khi sửa, Thông báo dùng cùng khung với Tài liệu, Bài viết, Gửi mail (`HUB_FRAME`, `HubNav`, `HUB_BAR`, `HUB_HEAD`, `HUB_LIST`):

- **Rộng hết màn hình** (`fullWidth` cho `/notifications`).
- **Cột trái** (từ `lg`):
  - Mục "Mục": Hộp thư (số chưa đọc), Gửi thông báo (số đã gửi), Tự động. Tự động chỉ hiện với người có quyền `settings.manage`.
  - Khi ở Hộp thư thì thêm mục "Lọc": Tất cả, Chưa đọc, Cần xác nhận đã đọc.
- **Hộp thư:**
  - Hàng trên cùng dính khi cuộn: ô tìm theo tiêu đề hoặc nội dung, Đánh dấu đã đọc tất cả.
  - Danh sách trong khung có thanh đầu dính (tên danh sách, Chọn); bấm cả dòng để mở.
- **Gửi thông báo:**
  - Bên trái là danh sách đã gửi, bấm một thông báo để xem người đã đọc.
  - Nút "Soạn thông báo" mở form soạn: người nhận (có ô tìm tên ở Chọn người), Yêu cầu xác nhận, Gửi kèm email.
  - Form soạn mở bên phải từ `xl`, trên điện thoại thì thành một màn riêng.
- **Tự động:** giữ nội dung, đặt vào khung mới.
- **Dưới `lg`:** hàng tab như hiện nay, nút Lọc trên điện thoại.
- **Giữ nguyên:**
  - Chọn nhiều, phân trang, xác nhận đã đọc.
  - Thu hồi thông báo.
  - Gửi tiếp email.
  - Đường dẫn cũ (`?tab=sent`, `?tab=auto`).
- **Test:**
  - e2e: Thông báo rộng bằng Tài liệu; thanh trên cùng và thanh đầu danh sách dính khi cuộn (thêm vào `hub-sticky`); bấm cả dòng mở thông báo.
  - Chạy lại các e2e có sẵn của Thông báo (`checkbox-align`, `select-align`, `announcement-mail`, sweep).

---

# Plan CT: Xem trước theo khung màn thật, 16:9 và 9:16 (yêu cầu 28/11/2026, ĐÃ DUYỆT 28/11/2026)

Anh chọn ba chỗ: khung xem trước trong trang soạn bài, Phóng to xem trước bài viết, và xem trước mail khi soạn đợt gửi.

- **Khung Máy tính:** đúng tỉ lệ 16:9. Bài hoặc mail được dựng ở chiều rộng thật (bài 1440 px, mail 1024 px), cao bằng 9/16 chiều rộng, rồi thu nhỏ vừa chỗ. Phần dài hơn khung thì cuộn bên trong khung, như cuộn trên một màn hình thật.
- **Khung Điện thoại:** đúng tỉ lệ 9:16, rộng 390 px, cao 693 px, thu nhỏ vừa chiều cao có sẵn, đặt giữa.
- **Toàn màn hình:** Phóng to (bài viết) và Toàn màn hình (mail, trước là Xem cỡ thật) mở một dialog chiếm cả màn hình. Trong đó khung 16:9 hoặc 9:16 to hết mức màn hình cho phép, nền tối quanh khung. Có nút chuyển Máy tính / Điện thoại và nút Đóng (Esc cũng đóng).
- **Dùng chung:** một component khung thiết bị (`DeviceFrame`) cho cả bài viết lẫn mail, để ba chỗ giống nhau.
- **Test (e2e, ở 1440 và 390 px):**
  - Tỉ lệ khung 16:9 và 9:16, sai lệch không quá 1%.
  - Toàn màn hình nằm gọn trong màn hình và đóng được.
  - Chỉ có một thanh cuộn, nằm trong khung.

---

# Plan CS: Mail theo phong cách thư của chương trình MT (yêu cầu 28/11/2026, ĐÃ DUYỆT 28/11/2026)

Anh chọn: cả mail hệ thống lẫn Mẫu mail; Mẫu mail gồm các mẫu Sự kiện và Đối tác, nhà tài trợ.

## Khung chung (đã dựng thử, ảnh ở `scratchpad/mail/*.png`)

Theo kiểu thư các chương trình Management Trainee hay dùng: nền xám rất nhạt, thân thư trắng rộng 600 px, viền mảnh, bo góc 8 px.
- **Trên cùng:** một vạch màu thương hiệu 4 px. Đầu thư có logo HBAC và tên CLB ở bên trái, "HUST Business Analytics Club" ở bên phải.
- **Mở thư:** một nhãn nhỏ viết hoa có màu (Mã đăng nhập, Khoản cần thanh toán, Thư mời), rồi tiêu đề lớn màu navy.
- **Thân thư:** chữ 15 px, giãn dòng thoáng.
- **Thông tin chính** (số tiền, hạn, thời gian, địa điểm) nằm trong một bảng hai cột có viền nhạt, nhãn xám ở trái, giá trị đậm ở phải.
- **Một nút chính** màu thương hiệu, bo 6 px, **căn giữa thư** (anh yêu cầu 28/11/2026). Nút là ô bảng chứa link, để Outlook vẫn vẽ đúng.
- **Ký tên:** "Trân trọng," rồi "Ban Điều hành HBAC".
- **Chân thư** trên nền xám: tên CLB, Đại học Bách khoa Hà Nội, hbac.io.vn, và câu "Email được gửi tự động…".
- **Kỹ thuật:**
  - Chỉ dùng bảng và style viết thẳng trên thẻ, không dùng khối `<style>`.
  - Không có `·` hay `—`.
  - Đọc tốt ở 390 px, đã chụp kiểm tra.
- **Màu:** vẫn dùng màu nhấn cũ: xanh thương hiệu, riêng mail từ chối hoặc khoá tài khoản dùng đỏ.

## 1. Mail hệ thống (`api/src/mail/templates.ts`)

Đổi `layout()` sang khung mới và viết lại nội dung 10 loại mail cho gọn:
- mã đăng nhập: mã to, nằm trong một ô riêng;
- link đặt lại mật khẩu;
- thư mời thành viên mới;
- thông báo khoản: bảng chi tiết và mã QR;
- nhắc nợ;
- từ chối khoản;
- thông báo;
- tin trong app;
- đổi tài khoản (khoá, mở, đổi email);
- tổng hợp chờ duyệt.

Mỗi loại có nhãn riêng và một nút chính. Không đổi mail nào được gửi khi nào, hay gửi cho ai.

**Mail báo cần thanh toán luôn kèm QR (anh yêu cầu 28/11/2026).** Hiện chỉ "Khoản cần thanh toán" và "Nhắc thanh toán" có QR, và chỉ khi người ứng đã điền đủ tài khoản. Sau khi sửa:
- **Khối "Quét mã để chuyển khoản"** nằm giữa thư, ngay dưới bảng chi tiết.
- **QR VietQR** cỡ 200 px, đã có sẵn số tiền và nội dung chuyển khoản.
- **Không ghi lại bằng chữ dưới QR:** bảng ngân hàng, số tài khoản, chủ tài khoản, số tiền và nội dung chuyển khoản đã bỏ theo lời anh ngày 28/11/2026, vì ảnh QR đã in sẵn các thông tin đó.
- **Áp cho mọi mail báo người nhận cần chuyển tiền:** khoản mới, nhắc nợ, và mail thông báo về khoản khi người nhận còn nợ trong khoản đó (sẽ rà từng loại `BILL_*`, `PAYMENT_*`).
- **Mail hoàn tiền từ quỹ** (`REIMBURSE_TO_PAY`, chỉ gửi người có quyền chi quỹ) kèm QR tài khoản người xin hoàn, như màn Duyệt đang làm.
- **Người ứng chưa có tài khoản đủ:** mail nói rõ "Người ứng chưa cập nhật tài khoản, liên hệ trực tiếp", không để ảnh vỡ.
- **Test:**
  - Mail khoản mới và mail nhắc nợ có ảnh QR và đủ năm dòng chữ.
  - Mail của người ứng chưa có tài khoản không có thẻ ảnh.

Test giữ nguyên, thêm vài điều kiện:
- Mail nào cũng có tiêu đề, nút và chân thư.
- Không có `·` hay `—` (test có sẵn).
- Nội dung lấy từ người dùng vẫn được escape.

## 2. Mẫu mail mới (migration 0063, chỉ INSERT, định dạng HTML)

| Mẫu | Biến dùng |
|---|---|
| Sự kiện: Thư mời | Họ tên, Tên sự kiện, Thời gian, Địa điểm, Hạn đăng ký, Link |
| Sự kiện: Xác nhận đăng ký | Họ tên, Tên sự kiện, Thời gian, Địa điểm, Link (thêm vào lịch hoặc xem chi tiết) |
| Sự kiện: Nhắc lịch | Họ tên, Tên sự kiện, Thời gian, Địa điểm, Link |
| Sự kiện: Cảm ơn sau sự kiện | Họ tên, Tên sự kiện, Link (tài liệu hoặc khảo sát) |
| Đối tác: Thư ngỏ hợp tác | Họ tên, Đơn vị, Tên sự kiện, Link (hồ sơ tài trợ) |
| Đối tác: Cảm ơn nhà tài trợ | Họ tên, Đơn vị, Tên sự kiện, Link (báo cáo sau sự kiện) |

- **Khung:** cùng khung trên, sửa được bằng Sửa nhanh như mọi mẫu khác.
- **Mẫu cũ:** bốn mẫu đang có giữ nguyên.
- **Kiểm tra:** mỗi mẫu qua `checkMailHtml`, bộ lọc không được bỏ phần nào và mẫu phải dưới 102 KB. Thêm test api cho việc này.

## Thứ tự

Một nhánh, hai commit (mail hệ thống, mẫu mới), một PR vào staging. Trên staging gửi thử từng loại về hộp thư chung của staging để xem trong Gmail.

---

# Plan CR: Gửi mail theo khung hub như Tài liệu và Bài viết (yêu cầu 28/11/2026, ĐÃ DUYỆT 28/11/2026)

Hiện tại: một hàng tab (Đợt gửi, Mẫu mail, Form tự động, Hòm thư), các viên lọc trạng thái, rồi danh sách đợt gửi trong một trang rộng 1152 px. Sau khi sửa, Gửi mail dùng cùng khung và cùng component `HubNav`, `HUB_FRAME` với Tài liệu và Bài viết:

- **Rộng hết màn hình** như hai trang kia (`fullWidth` cho `/mail`; trang soạn một đợt `/mail/:id` giữ nguyên).
- **Cột trái** (từ `lg`):
  - Mục "Mục": Đợt gửi, Mẫu mail, Form tự động, Hòm thư, mỗi mục có icon màu và số đếm.
  - Khi đang ở Đợt gửi thì thêm mục "Trạng thái": Tất cả, Chờ duyệt, Hẹn giờ, Đang gửi, Tạm dừng, Có lỗi, Xong, Nháp, kèm số đếm (các bộ lọc có sẵn, `filterCampaigns`).
  - Bộ lọc vẫn nằm trên địa chỉ trang (`?tab=`, `?status=`).
- **Đợt gửi:**
  - Hàng trên cùng: ô tìm, nút Tạo đợt gửi.
  - Phần "Cần để ý": đợt chờ duyệt, hẹn giờ, đang gửi, tạm dừng hoặc có lỗi, dạng thẻ có thanh tiến độ. Chỉ hiện khi không lọc, giống "Đang chờ đăng" của Bài viết.
  - Sau đó mỗi đợt một dòng: tên, mẫu, tiến độ (đã gửi / tổng), trạng thái, ngày, ⋯. Bấm vào chỗ nào trên dòng cũng mở đợt gửi.
  - Giữ nguyên: hạn mức 24 giờ, cảnh báo không gửi được, Chọn nhiều (Tạm dừng, Gửi tiếp), phân trang, Nhân bản.
- **Mẫu mail, Form tự động, Hòm thư:** giữ nội dung như hiện tại, chỉ đặt vào khung mới (cột trái thay cho hàng tab).
- **Dưới `lg`:** hàng tab như hiện nay, viên lọc trạng thái từ `sm`, nút Lọc trên điện thoại.
- **Test:**
  - Unit cho phần tách "Cần để ý".
  - e2e: Gửi mail rộng bằng Tài liệu; bấm cả dòng mở đợt gửi; ⋯ vẫn mở menu.
  - Chạy lại các e2e Gửi mail có sẵn (`mail-screens`, `select-align`, sweep).

**Thêm (yêu cầu 28/11/2026, đã chọn cả bốn): phần đứng yên khi cuộn.**
- Ba trang hub (Tài liệu, Bài viết, Gửi mail): hàng ô tìm và nút dính trên cùng.
- Thanh đầu danh sách (tên, Chọn, lọc) dính ngay dưới hàng đó. Thu/Chi, Duyệt, Thông báo cũng vậy.
- Cột nhóm bên trái luôn đứng yên.
- Khi trỏ chuột, dòng và thẻ đổi nền đều nhau (`HUB_ROW`, `HUB_CARD` dùng chung).
- e2e: cuộn một danh sách dài, kiểm tra từng phần đứng đúng chỗ.

---

# Plan CQ: CI gọn hơn, Bài viết theo khung Tài liệu, cuộn mượt khi soạn bài (yêu cầu 28/11/2026, ĐÃ DUYỆT 28/11/2026)

## 1. CI gọn hơn

Đo được (run 28/11/2026): `check` 2 phút, `e2e` 14 phút, deploy 1 phút. Một thay đổi hiện chạy cả bộ **4 lần**: PR vào staging, push staging, PR staging → main, push main. Lên production vì vậy mất khoảng 16 phút cho đúng đoạn code đã thử ba lần.

- **Push main:** không chạy CI nữa. Job đã từ chối mọi `main` khác `staging`, và staging đã qua CI trên đúng cây đó. Chỉ còn: so cây, build, migrate, deploy. Khoảng 16 phút xuống còn khoảng 2 phút.
- **PR staging → main:** không chạy CI (`github.head_ref != 'staging'`). PR này chỉ để bấm duyệt.
- **Push staging:** chỉ chạy `check` (typecheck, lint, unit, build, ngân sách bundle). e2e đã chạy trên PR, ngay trên mã đã gộp với staging. Khoảng 16 phút xuống còn khoảng 4 phút.
- **PR vào staging:**
  - Vẫn chạy đủ `check` và `e2e`, nhưng e2e chia 2 phần chạy song song (`--shard`). Dự kiến khoảng 14 phút xuống còn khoảng 8 phút.
  - Bỏ qua khi PR chỉ đổi tài liệu (`**.md`, `docs/**`).
- **Không đổi:**
  - Chặn migration xoá hoặc dựng lại bảng.
  - Mốc Time Travel trước khi migrate.
  - Quy tắc `main` phải giống hệt `staging`.
- **Sửa tài liệu cho khớp:** `.agents/rules/deploy.md` và AGENTS.md đang ghi "Actions chưa từng chạy". Câu này đã sai, Actions chạy được từ PR #49.

Cách thử: mở một PR thử, xem các job chạy đúng như trên, đo thời gian thật.

## 2. Bài viết theo khung của Tài liệu

Hiện tại: tab loại bài, viên lọc trạng thái, rồi một danh sách. Sau khi sửa, cùng khung với trang Tài liệu (`DocsPage`):

- **Cột trái** (từ `lg`): các nhóm, mỗi nhóm có icon màu và số bài.
  - Tất cả, Tin tức, Thông báo, Sự kiện.
  - Bên dưới là mục "Trạng thái": Đã đăng, Hẹn giờ, Nháp.
  - Bấm vào là lọc. Bộ lọc vẫn nằm trên địa chỉ trang như hiện nay (`?category=`, `?status=`), nên link cũ vẫn dùng được.
- **Bên phải:**
  - Hàng trên cùng: ô tìm, Thư viện ảnh, Viết bài mới.
  - Phần "Đang chờ đăng": bài hẹn giờ và bài nháp, dạng thẻ, ảnh bìa nhỏ. Chỉ hiện khi không lọc, giống phần "Đã ghim" của Tài liệu.
  - Sau đó mỗi bài một dòng, chia cột như Tài liệu: ảnh bìa, tiêu đề và đoạn tóm tắt, loại bài, trạng thái, ngày, ⋯.
- **Giữ nguyên:** Chọn nhiều bài, phân trang, menu ⋯ (đăng, gỡ, chuyển loại, xoá).
- **Điện thoại:** ô tìm, nút lọc và danh sách, như Tài liệu.
- **Dùng chung với Tài liệu:**
  - Tách cột nhóm thành một component chung (`HubNav`) cho cả hai trang, để hai trang không lệch nhau.
  - Icon và màu từng loại bài đặt cạnh `CATEGORY_LOOK`.
- **Test:**
  - Unit cho phần lọc trong `posts-list.ts`.
  - Sửa e2e hiện có của Bài viết.
  - sweep (axe, tràn màn hình) ở 390 và 1280 px.

## 3. Cuộn mượt khi soạn bài

Hiện tại:
- Ô Nội dung cao cố định 20 dòng (`rows={20}`) và tự cuộn bên trong.
- Cột xem trước bên phải dính trên màn hình, chứa một iframe thu nhỏ bằng `transform: scale`, cao 1200 px, cao gần bằng màn hình.

Khi cuộn ở cột trái, có hai lớp cuộn lồng nhau: ô Nội dung cuộn hết thì chuyển sang cuộn cả trang. Khung xem trước dính, đồng thời bị vẽ lại khi trang cuộn.

Bước 1, đo trước khi sửa:
- Ghi trace hiệu năng của Chrome khi cuộn cột trái ở 1440x900 với một bài dài.
- Đếm số khung hình quá 16 ms và xem vị trí cột phải có nhảy không.
- Ghi lại con số để so sau khi sửa.

Bước 2, sửa giống trình soạn Tài liệu (đã mượt):
- Ô Nội dung cao theo chữ (`field-sizing: content`), không còn cuộn bên trong. Cột trái cuộn cùng trang, không còn cuộn lồng nhau.
- Cột xem trước dính, cao vừa màn hình, có thanh cuộn riêng (`overflow-y-auto`, `overscroll-contain`). Cuộn bên này không kéo theo bên kia.
- Khung xem trước được cô lập (`contain: layout paint`), lớp thu nhỏ để trên GPU (`will-change: transform`), để cuộn trang không làm vẽ lại iframe.
- Không đọc kích thước hay gán state nào khi cuộn.

Bước 3: đo lại và so với bước 1. Thêm e2e giữ hai điều:
- Ô Nội dung không tự cuộn bên trong.
- Cột xem trước đứng yên khi cuộn cột trái.

## Thứ tự và commit

Mỗi mục một nhánh, một PR vào staging, mỗi việc một commit. Thứ tự: 1 (CI), 3 (cuộn, vì nhỏ và đo được), 2 (Bài viết).

---

# Plan CP: Giao diện tinh tế hơn: chi tiết khoản, thanh dính, thanh cuộn (yêu cầu 28/11/2026, ĐÃ DUYỆT 28/11/2026, làm trên nhánh feat/plan-cp-co2)

Yêu cầu: "nhiều chỗ chưa tinh tế như kiểu thanh nổi, cố định chưa hợp lý, phần hiển thị chia màn hình trong chi tiết
khoản cũng chưa thật sự đẹp và dễ nhìn (note đôi khi còn dài dòng quá) không sử dụng emoji trên các nút action, Phần
lịch sử tìm cách hiển thị dễ nhìn hơn không kẻ thanh dọc dài, size chữ và màu sắc thể hiện được action của user. Phần
thông tin hiển thị note vàng không hợp lý (khi danh sách dài hiển thị rất nhiều tên và không có ý nghĩa)... có thể hiện
1 số tên sau đó nếu dài thì sẽ thành xem thêm", "Thanh hiển thị scrollbar còn đang bị đè vào phần UI góc dưới ở nhiều
màn hình và modal" (28/11/2026).

## Đã xem (một khoản 14 người dựng trên máy, 1440 và 390 px)

- Lịch sử: một đường kẻ dọc suốt cột; mọi dòng một cỡ, một màu; ngày giờ đầy đủ lặp ở từng dòng; "X báo đã thanh
  toán" lặp sáu dòng liền; việc quan trọng (từ chối, thu hồi) trông như việc thường.
- Note vàng ở Thông tin: "3 người đã thanh toán (tên, tên, tên). Chỉ sửa được..." do server ghép sẵn chuỗi tên
  (`bill-edit.ts` `lockedReason`); 40 người là một đoạn dài vô nghĩa, và nó đứng đó cả khi không ai định sửa.
- Chia cột: cột phải là một thẻ cao cố định, Thông tin chỉ ba dòng nên trống quá nửa; câu đầu "2 phần chờ bạn xác
  nhận, tổng 600.000 đ. Chỉ xác nhận khi tiền đã về tài khoản của bạn." dài hai vế.
- Điện thoại: nút Xác nhận rơi xuống dòng riêng dưới số tiền, mỗi người cao gấp đôi.
- Không có emoji trên nút nào (đã quét mã); giữ nguyên: nút chỉ có chữ, hoặc biểu tượng lucide kèm chữ.

## 1. Lịch sử khoản: một dòng thời gian đọc lướt được

Theo cách GitHub, Linear và Stripe hiện hoạt động, không đường kẻ dọc:

- Nhóm theo ngày, tiêu đề nhỏ "Hôm nay", "Hôm qua", "26/11"; mỗi dòng chỉ còn giờ ("02:21"), canh phải, chữ nhỏ xám.
- Mỗi dòng: một chấm màu theo loại việc (xanh lá: xác nhận, ghi nhận, hoàn tiền, duyệt; hổ phách: báo đã thanh toán;
  đỏ: từ chối, chưa nhận được, thu hồi, huỷ; xám: tạo, sửa), tên người làm đậm, động từ thường, người được nhắc đậm.
  Màu chỉ ở chấm và động từ, chữ vẫn đủ tương phản (700 trên nền sáng).
- Việc cùng loại liền nhau gộp một dòng: "6 người báo đã thanh toán: Minh Anh, Quốc Bảo, Thu Cúc và 3 người khác",
  bấm "Xem thêm" mở đủ tên ngay tại chỗ.
- Lý do (từ chối, thu hồi, huỷ) là một khối trích dẫn nhạt dưới dòng, tối đa hai dòng, "Xem thêm" nếu dài.
- Mới nhất ở trên (đang là cũ nhất ở trên, phải cuộn xuống mới thấy việc vừa xảy ra).

## 2. Tên dài: một mẫu chung "vài tên, và N người khác"

- Thành phần `NameList` (chung, có test): tối đa 3 tên, rồi "và N người khác" là một nút mở hết (`aria-expanded`),
  "Thu gọn" để đóng. Dùng ở lịch sử, ở lời giải thích vì sao không sửa được, và ở mọi chỗ đang ghép tên thành chuỗi
  (sẽ liệt kê khi làm).
- Server trả số người và danh sách tên (`lockedCount`, `lockedNames`), không ghép chuỗi; giao diện quyết định cách hiện.

## 3. Hộp thoại khoản: gọn, ít chữ, chia cột hợp lý

- Ba thông tin của tab Thông tin (tổng tiền, ngày chi, hình thức) lên ngay dưới tiêu đề, cạnh Người ứng và Người tạo;
  tab Thông tin bỏ. Cột phải còn Lịch sử và Minh chứng, không viền thẻ, chỉ một đường chia với cột trái, cuộn riêng.
- Note vàng không đứng thường trực nữa: lý do không sửa được hiện ở chỗ người ta định sửa (mục Sửa khoản trong ⋯ ghi
  một dòng ngắn "3 người đã trả, chỉ sửa được nội dung và ngày", tên qua `NameList`).
- Câu đầu ngắn lại một vế: "2 người chờ bạn xác nhận, 600.000 đ"; lời dặn "chỉ xác nhận khi tiền đã về" chuyển vào hộp
  hỏi lại khi bấm Xác nhận, nơi nó có ích.
- Điện thoại: số tiền xuống dòng phụ dưới tên ("300.000 đ, báo 02:21"), Xác nhận và ⋯ ở cùng hàng với tên.

## 4. Thanh dính và thanh nổi

Đo từng thanh (`CreateBill`, `DocEditor`, `CampaignPage`, `HandoverWizard`, `MailVisualEditor`, thanh dưới điện thoại,
thanh chọn nhiều) ở 390, 1280 và 1366x657, rồi sửa theo bốn nguyên tắc:

- Mỗi màn tối đa một thanh dính ở dưới; nội dung chừa đúng chiều cao của nó, không dòng nào nằm khuất dưới thanh.
- Trên máy tính, thanh dính trong luồng trang (`sticky`), không nổi giữa màn (`fixed`), và không dính khi nội dung
  ngắn hơn màn hình.
- Bóng đổ chỉ hiện khi có nội dung cuộn dưới thanh; vùng an toàn của iPhone (`pb-safe`) giữ nguyên.
- Thanh chọn nhiều giữ quy tắc Plan BW (thay đầu danh sách, cùng chiều cao).

## 5. Thanh cuộn không đè góc bo

- Nguyên nhân chung: vùng cuộn chính là khung bo góc (hộp thoại bo 24 đến 28 px), trong khi rãnh cuộn chỉ chừa 6 px ở
  hai đầu, nên đầu thanh cuộn chạm vào góc cong.
- Sửa: vùng cuộn nằm bên trong khung (khung bo góc chỉ cắt, không cuộn); nơi bắt buộc cuộn trên khung bo góc thì rãnh
  chừa bằng bán kính góc (lớp `scroll-inset`), và `scrollbar-gutter: stable` để nội dung không xô khi thanh cuộn hiện.
- Một test e2e mở từng hộp thoại chính và từng màn có vùng cuộn, kiểm tra không vùng cuộn nào là phần tử bo góc mà
  không có `scroll-inset`.

## 6. Thêm khi duyệt (28/11/2026)

Yêu cầu thêm trong lúc duyệt, mỗi việc một commit, đã làm:

- Màn trống nói một dòng: Cá nhân của người chưa có gì không lặp "0 đ" hai lần, không có thẻ "Chưa thanh toán cho
  bạn" khi không ai nợ; mọi danh sách trống bỏ câu "sẽ hiện ở đây".
- Gửi mail: bỏ bảng "Mail đã gửi theo ngày"; thẻ hạn mức nói một lần "Còn N/M lượt gửi trong 24 giờ".
- Ô tick nằm giữa dòng (Sửa vai trò, Gán vai trò, loại mail, soạn thông báo), dòng không tick được nói lý do thay vì mờ đi.
- Ban: người trong ban là danh sách từng dòng, có ô tìm, bỏ khỏi ban ngay tại dòng.
- Tài liệu: đường dẫn đứng yên khi cuộn, mục lục theo đúng chỗ đang đọc kể cả khi nhảy; trang danh sách thành trang
  tổng hợp (nhóm bên trái, đã ghim lên đầu, mỗi tài liệu một dòng).
- Link khoản cũ dạng số trong mail đã gửi (`/portal?bill=152`): đã thử trên staging, mở đúng khoản và đổi sang địa chỉ mới.

## Thứ tự và cách thử

Mỗi mục một commit (1, 2, 3, 4, 5), chụp trước và sau ở 390 và 1280 px, sáng và tối; bộ rà soát (axe, tràn ngang)
và e2e của khoản chạy lại sau mỗi mục; lên staging thử với khoản thật trước khi lên production.

# Plan CO: Rà soát kỹ toàn hệ thống: giao diện, hiệu năng, bảo mật (yêu cầu 28/11/2026)

Yêu cầu: "Soi từng phần UI nhỏ để hoàn thiện hệ thống hơn 1 cách kỹ lưỡng", "Đảm bảo về hiệu năng xử lý, bảo mật cũng
như tối ưu hệ thống", "Xử lý các phần UI hiển thị danh sách thành viên hợp lý hơn (và phần role)", "UI của màn hình
trong setting cần căn chỉnh" (28/11/2026).

## Phần 1: đã đo và đã sửa (lỗi rõ ràng, nhỏ; mỗi việc một commit)

Đo trên staging bằng tài khoản QA và trên máy bằng e2e.

| Thấy gì | Sửa |
|---|---|
| Cài đặt: các mục tài khoản không có thẻ, cột phải lệch 88 px so với các mục CLB; công tắc, nút Đăng xuất trôi giữa | Mọi mục dùng `SettingsCard`/`SettingsRow`; một nút nhỏ nằm sát mép phải, cạnh tên cả trên điện thoại |
| Thành viên: cột tên chiếm nửa bảng; ô Vai trò trống trông như lỗi; ô tìm rơi xuống dòng riêng | Cột cố định, tên lấy phần còn lại (⋯ luôn ở mép phải); "Thành viên" chữ nhạt; ô tìm giãn cạnh bộ lọc |
| Vai trò: mô tả lặp, "N quyền" thừa, "1 người" không biết là ai, menu ⋯ chỉ một mục | Một dòng mô tả; ảnh người giữ, bấm mở Thành viên lọc theo vai trò; vai trò hệ thống có nút sửa |
| `npm audit`: hono 4.13.9 có 6 lỗ hổng công bố (không chạm quyền: quyền kiểm trong từng route) | hono 4.13.23, audit 0 |
| Gọi mọi action GET không tham số trên staging: 53 trả lời, 10 từ chối đúng, 1 lỗi 500 (`getMyApprovals`) | Thiếu tham số đọc như danh sách cần xử lý; test |
| CSP chỉ ở thẻ `<meta>`, nơi trình duyệt bỏ qua `frame-ancestors`: trang khác nhúng được khu thành viên (clickjacking) | Mọi trả lời có `frame-ancestors 'self'`, `X-Frame-Options`, `nosniff`, `Referrer-Policy`; dev cũng có để e2e thử |
| File không tồn tại (`/assets/…js`) trả 200 với HTML: tab mở qua lần deploy lỗi "MIME type text/html" | 404 `no-store` cho đường dẫn là file |

Đo được, không cần sửa: API nén brotli (bảng việc 146 KB còn 15,8 KB khi truyền); bundle trong ngân sách (vào trang
144,9/146 KB gz); 63 trên 64 action GET dưới 250 ms phía Worker.

## Phần 2: đề xuất (ĐÃ DUYỆT 28/11/2026)

1. **Khoản mở chậm nhất** (`getBillDetail` 297 ms phía Worker, các action khác 80 đến 160): đếm số lượt đọc D1 của nó,
   gộp vào một `batch` như việc đã làm cho công việc (Plan AJ). Mục tiêu dưới 150 ms.
2. **Rà từng màn ở 390 và 1280 px, sáng và tối, có dữ liệu thật và không có dữ liệu**: chụp toàn bộ, liệt kê từng chỗ
   lệch (khoảng cách, cỡ chữ, nút, nhãn trống, chữ bị cắt), sửa theo nhóm màn, mỗi nhóm một commit. Bộ rà soát
   (`sweep.spec.ts`) đã bắt tràn ngang, trợ năng và CSP; phần này là những gì máy không thấy.
3. **Bảo mật, phần còn lại**: rà mọi action `session` (không gắn quyền) xem handler có kiểm quyền theo bản ghi đúng
   không, như vừa làm cho Gửi mail; giới hạn số lần gọi cho các action ghi tốn kém (gửi thử mail, dựng lại dữ liệu
   phân tích); thử nhúng trang và gọi API sai quyền trên staging.
4. **Hiệu năng trình duyệt**: đo LCP, INP và CLS các màn chính trên staging với CPU chậm 4 lần (như Plan AU), sửa màn
   nào vượt ngưỡng.

# Plan CN: Mỗi màn hình dẫn người dùng: việc cần làm, thông báo đủ, lỗi chỉ đúng chỗ, hộp thoại và màn hình đủ khổ (yêu cầu 27/11/2026, ĐÃ DUYỆT 27/11/2026, ĐÃ LÀM 28/11/2026 trên nhánh feat/plans-cl-cm-cn (chưa lên staging), làm mục 7 trước trên nhánh fix/ux-cn7)

Yêu cầu: "Các tính năng và màn hình đều cần phải driven user behaviour, cần đầy đủ noti và chỉ rõ người dùng cần làm gì, lỗi ở đâu; chỉnh thêm một vài màn hình chưa full màn hoặc full modal."

## Hiện trạng (rà code 27/11/2026)

**1. Việc cần làm nằm rải rác.**
- Mỗi khu có danh sách riêng: Duyệt (Cần xử lý, chỉ có khoản), Cá nhân (Tôi cần trả, Sắp tới), Công việc (Việc của tôi), Thông báo (cần xác nhận đã đọc).
- Không có một chỗ nào trả lời "hôm nay tôi cần làm gì". Menu chỉ có chấm đỏ ở Duyệt và số ở Công việc.

**2. Thông báo chưa đủ.** Chỉ 6 module báo trong app (khoản, thanh toán, hoàn tiền, vai trò, gen, công việc). Các thao tác sau chạm tới người khác mà **không báo ai**:

| Thao tác | Ai cần biết |
|---|---|
| Tạo, đổi giờ, huỷ sự kiện (`club-events`) | Người được mời |
| Điểm danh hộ, sửa điểm danh | Người được điểm danh |
| Xoá hẳn khoản (`bill-delete`) | Người trong khoản, người ứng |
| Chuyển vào Ban, bỏ khỏi Ban (`teams`) | Người được chuyển |
| Khoá, mở khoá, đổi email tài khoản (`members`) | Chính người đó (qua mail, vì bị khoá thì không vào app được) |
| Tài liệu mới hoặc sửa, dành cho vai trò mình có (`docs`) | Người đọc được, nếu tài liệu được ghim hoặc đánh dấu "báo mọi người" |
| Bài hẹn giờ đã đăng (`publishDuePosts`) | Người viết |
| Đợt gửi mail xong, tạm dừng vì lỗi, hết hạn mức (`campaigns`) | Người tạo (hiện chỉ báo "không bắt đầu được") |
| Form tự động có câu trả lời lỗi địa chỉ, mail lỗi | Người tạo form |

**3. Lỗi không chỉ ra chỗ sai.**
- 332 chỗ server trả lỗi `badRequest('…')` bằng một câu chữ, không gắn với trường nào.
- 127 chỗ trên màn hình báo lỗi bằng toast, góc phải, 10 giây rồi mất. Chỉ 15 chỗ báo ngay trong form (`role="alert"`).
- Người dùng không biết ô nào sai, và lỗi biến mất trước khi sửa xong.

**4. Màn hình và hộp thoại chưa đủ khổ.**
- Hộp thoại tự viết trên điện thoại là tấm trượt lên, cao mỗi chỗ một khác: 85% (Báo cáo nợ, Đã đọc), 90% (Sự kiện, Thư viện ảnh), 92% (Việc, Dự án).
- `Modal` mặc định là hộp nhỏ ở giữa cả với form dài.
- Ngân hàng, Vai trò, Ban mở hộp không giới hạn chiều cao.
- Trên máy tính, một số màn có danh sách hẹp giữa khoảng trống lớn: Tạo khoản, Gen và bàn giao (`ui.page.feed`), Sự kiện.
- Biểu mẫu Sự kiện chỉ rộng `max-w-lg` dù có nhiều trường.

## Làm gì (mỗi mục một hoặc vài commit)

1. **"Việc của bạn" trên Cá nhân, và số trên menu.**
   - `getMyActions` gom một danh sách, mỗi dòng có câu nói rõ cần làm gì, một nút làm luôn, và hạn nếu có:
     - Khoản cần trả hoặc quá hạn.
     - Thanh toán chờ mình xác nhận.
     - Khoản chờ mình duyệt, khoản quỹ cần hoàn.
     - Việc được giao: sắp hạn, quá hạn, bị trả lại, chờ mình duyệt.
     - Thông báo cần xác nhận đã đọc.
     - Đợt gửi mail chờ duyệt (Plan CL).
     - Sự kiện sắp tới mình được mời.
     - Hồ sơ thiếu tài khoản ngân hàng (không tạo hay ứng khoản được).
   - Xếp theo mức gấp. Hết việc thì ghi "Bạn đã xong hết việc".
   - Menu mỗi mục hiện số việc chờ mình. `getPendingCounts` đã có; mở rộng nó, không thêm request.
2. **Thông báo đủ.** Thêm các loại thông báo trong bảng trên:
   - Sự kiện: mời, đổi giờ hoặc địa điểm, huỷ. Điểm danh hộ hoặc sửa. Xoá hẳn khoản. Vào Ban, rời Ban. Tài liệu mới cho mình. Bài đã đăng. Đợt gửi xong, tạm dừng, lỗi. Form có mail lỗi.
   - Khoá và mở khoá tài khoản gửi qua mail.
   - Mỗi thông báo ghi rõ việc cần làm, nếu có, và link tới đúng chỗ làm.
   - Bản mail của các thông báo này đi theo Plan CL mục 3.
   - `live-effects.test.ts` thêm bảng mỗi thao tác ghi "báo ai, hoặc vì sao không báo ai", nên thao tác mới chưa khai báo thì CI đỏ.
3. **Lỗi chỉ đúng ô.**
   - Server: `badRequest` nhận thêm tên trường (`fieldError('amount', 'Số tiền phải lớn hơn 0.')`), gửi về dạng `{ error, field }`.
   - Màn hình: lỗi có `field` thì viền đỏ đúng ô, ghi câu lỗi ngay dưới ô, cuộn tới và đưa con trỏ vào ô đó. Lỗi không gắn ô nào thì hiện ở đầu form (`role="alert"`), giữ tới khi sửa. Toast chỉ còn cho việc chạy ngầm.
   - Làm trước ở các form nhiều người dùng: Tạo khoản, Sửa khoản, Sự kiện, Việc, Dự án, Thành viên, Tài khoản ngân hàng, Đợt gửi mail, Tài liệu, Bài viết, Cài đặt.
   - Nút bị khoá thì ghi ngay cạnh vì sao (đã là quy định, làm cho đủ).
4. **Hộp thoại đủ khổ.**
   - Một kiểu duy nhất, dựng trên `Modal` (`<dialog>`), với 3 cỡ:
     - **`confirm`**: hộp nhỏ giữa màn, cả trên điện thoại.
     - **`form`**: điện thoại phủ toàn màn, tiêu đề và nút Lưu dính trên và dưới; máy tính rộng 40 rem.
     - **`work`**: điện thoại toàn màn; máy tính rộng tới 80 rem và cao cố định, để chuyển tab không làm hộp đổi cỡ (như hộp khoản).
   - Chuyển các hộp còn tự viết sang kiểu này, từ lá vào trong như quy định: Sự kiện, Việc, Dự án, Ngân hàng, Vai trò, Ban, Thư viện ảnh, Báo cáo nợ, Đã đọc, Ảnh đại diện.
5. **Màn hình đủ khổ.**
   - Tạo khoản: bản tóm tắt bên phải từ `lg` (đang từ `xl`).
   - Gen và bàn giao: chuyển sang `ui.page.manage`.
   - Sự kiện và báo cáo sự kiện: bảng rộng hết khổ `manage`.
   - Đây là danh sách **đề xuất**. Anh chỉ thêm màn nào còn thấy hẹp, mình đo từng màn ở 1280, 1440 và 1920 px trên staging trước khi sửa.

6. **Mọi màn hình có đủ trạng thái, mỗi trạng thái nói người dùng làm gì tiếp** (yêu cầu thêm 27/11/2026: "cover cả những edge case, ví dụ trường hợp không có dữ liệu").
   - Một widget `EmptyState`: tiêu đề, một câu vì sao trống, một nút làm tiếp; một `ErrorState`: chuyện gì xảy ra, nút Thử lại.
   - Mỗi màn đi qua đủ 7 trạng thái:
     - **Lần đầu, chưa có gì:** nói vì sao trống và cần làm gì.
     - **Lọc hoặc tìm không ra:** có nút Bỏ lọc.
     - **Không có quyền:** nói ai có quyền, không chuyển trang trong im lặng.
     - **Đang tải.**
     - **Lỗi mạng hoặc server:** có nút Thử lại.
     - **Bản ghi đã bị xoá:** như link hỏng của Plan CK.
     - **Cựu thành viên hoặc bị khoá.**
   - Ví dụ thấy trên staging với tài khoản mới (`qa-member`, 27/11/2026):
     - Công việc chỉ hiện "Việc của tôi (0 dự án)" và 4 cột "Trống", trong khi nút "Thêm việc" vẫn bật. Cần nói "Bạn chưa ở dự án nào. Trưởng ban thêm bạn vào dự án, hoặc xem dự án của CLB" và chỉ bật Thêm việc khi có dự án.
     - Thành viên mở `/events` bị đưa về Cá nhân mà không có lời nào.
   - Test: một bộ e2e "tài khoản trống" đi qua mọi màn, mỗi màn phải có một câu giải thích và một việc làm tiếp, không màn nào chỉ trống hoặc chỉ ghi "Trống".
7. **Sửa thấy được khi test trên staging (27/11/2026):**
   - **Nhãn Gen xuống dòng** (anh báo): `GenChips` vẽ chữ "Gen" xám rời và một ô số có viền.
     - Trên điện thoại ở trang hồ sơ, nhãn rơi xuống dòng riêng dưới tên.
     - Ở Cài đặt → Hồ sơ trên máy tính, nhãn nằm lệch ra giữa trong khi các giá trị khác căn phải.
     - Sửa thành một nhãn liền "Gen 5" (nhiều gen: "Gen 5, 6"), không xuống dòng giữa chữ và số, căn theo cột giá trị.
   - **Cài đặt → Hồ sơ và Ngân hàng nhận tiền** (anh báo): căn lại một lưới nhãn/giá trị. Ảnh đại diện có nút Đổi ảnh và Gỡ ảnh cạnh nhau. Trên điện thoại, Lưu dính dưới cùng.
   - **Mail: chọn tài khoản 2 khi tài khoản 2 chưa cài thì báo sai lý do** ("Tài khoản gửi đã hết hạn mức hôm nay"). Phải báo "Tài khoản dự phòng chưa được cài, vào Cài đặt → Email", và ô chọn không cho chọn tài khoản chưa cài (làm cùng Plan CL mục 2).
   - **Độ tương phản** (axe, bộ e2e trên máy): nút Đặt giờ trong Hẹn giờ gửi, các nút bị khoá trong Xác nhận gửi, và dòng phụ trong Thao tác thành viên.

## Cần anh chốt
- "Một vài màn hình chưa full màn hoặc full modal" là những màn nào? Nếu anh không chỉ, mình làm theo danh sách mục 4 và 5 ở trên, có ảnh trước và sau cho từng màn.
- Thứ tự làm. Đề xuất: Plan CK merge trước, rồi CN mục 3 và 4 (lỗi và hộp thoại, chạm mọi màn), rồi CN 1 và 2 cùng Plan CL (thông báo và mail), cuối cùng Plan CM.

## Test
- Unit:
  - Xếp và gom "Việc của bạn".
  - Bảng "thao tác → báo ai": thao tác mới thiếu khai báo thì test đỏ.
  - Lỗi có `field` đi từ server tới đúng ô.
- e2e:
  - Mỗi form chính: gửi sai thì viền đúng ô và con trỏ ở ô đó.
  - Mỗi hộp thoại ở 390 px phủ toàn màn và nút Lưu luôn nhìn thấy.
  - "Việc của bạn" có đúng việc sau khi tạo khoản, giao việc, mời sự kiện.
  - axe ở 390 và 1280 px, sáng và tối.

# Plan CL: Mail cho HBAC: nhiều tài khoản gửi, thông báo qua mail, hòm thư trên web, duyệt đợt gửi (yêu cầu 27/11/2026, ĐÃ DUYỆT 27/11/2026, ĐÃ LÀM 28/11/2026 trên nhánh feat/plans-cl-cm-cn (chưa lên staging))

## Hiện có (Plan CG, CH) và còn thiếu

| Yêu cầu | Đã có | Còn thiếu |
|---|---|---|
| Tên hiển thị, chọn mail gửi | Mỗi đợt gửi, mỗi mẫu: tài khoản (chính, dự phòng hoặc bất kỳ), tên hiển thị, Reply-To, chữ ký | Tên và tài khoản mặc định cho **thư hệ thống** (khoản, nhắc nợ, mã, thông báo); chọn bằng dropdown có số còn lại |
| Quản lý tài khoản, tự chuyển khi hết hạn mức | Đúng **2** tài khoản cố định (khoá `_2` trong `system_config`); tài khoản chạm hạn mức thì nghỉ 1 giờ, thư chuyển sang tài khoản kia; hạn mức tính riêng, màn hình hiện tổng | Danh sách **N** tài khoản: thêm, sửa, tắt, xếp thứ tự; tổng hạn mức là tổng của mọi tài khoản đang bật |
| Báo thông báo qua mail | Mail riêng cho khoản (hàng đợi `bill_mails`), nhắc nợ, thông báo CLB có "Gửi kèm email", mã OTP, thư mời | 31 loại thông báo trong app (công việc, vai trò, hoàn tiền…) **không có bản mail** |
| Xem phản hồi và thư gửi vào hòm | Phản hồi của **đợt gửi** (Reply-To có mã ký) được lưu, đọc và trả lời trên web | Thư khác gửi vào hòm (không phải phản hồi đợt gửi) chỉ được chuyển tiếp ra Gmail, **không xem được trên web** |
| Người tạo đợt gửi cần người duyệt | Ai có `mail.campaigns` thì tự gửi | Chưa có bước duyệt |

## Làm gì (mỗi mục một commit hoặc vài commit, theo thứ tự)

1. **Danh sách tài khoản gửi** (migration 0053):
   - Bảng `mail_accounts`: tên gọi, máy chủ SMTP, cổng, tài khoản, mật khẩu (mã hoá như hiện nay), địa chỉ gửi, tên hiển thị mặc định, hạn mức 24 giờ, thứ tự, bật/tắt.
   - Hai tài khoản hiện có được chép sang bảng; `mail_account_hours` đếm theo id tài khoản.
   - Cài đặt → Email thành danh sách:
     - Thêm tài khoản, Gửi thử, Bật/Tắt, kéo đổi thứ tự.
     - Mỗi tài khoản hiện đã dùng/hạn mức trong 24 giờ.
     - Dòng tổng ở đầu: "Còn X/Y mail hôm nay".
   - `openMailSession` gửi từ tài khoản đầu tiên (theo thứ tự) còn hạn mức. Tài khoản báo hết hạn mức thì nghỉ 1 giờ và thư đi tiếp từ tài khoản sau. Hàng đợi chỉ dừng khi mọi tài khoản đều hết.
   - Mã OTP và mail khoản vẫn không bao giờ bị chặn vì hạn mức (như cũ).
2. **Chọn tài khoản bằng dropdown, và mặc định cho thư hệ thống.**
   - Đợt gửi và mẫu có ô chọn: "Tự chọn theo thứ tự" hoặc một tài khoản cụ thể, mỗi dòng ghi "còn N mail hôm nay".
   - Cài đặt → Email thêm "Thư hệ thống gửi từ" (tự chọn hoặc một tài khoản) và "Tên hiển thị" (ví dụ "HBAC Hub").
3. **Thông báo qua mail** (migration 0054, hàng đợi `notification_mails` như `bill_mails`):
   - Mỗi loại thông báo trong app có thể có bản mail. Quản trị chọn loại nào gửi mail ở Thông báo → Tự động.
   - Mỗi thành viên tắt/bật theo nhóm ở Cài đặt → Thông báo: Tiền, Công việc, Vai trò và Gen, Thông báo CLB.
   - Gửi theo lô bằng cron mỗi phút, có tính vào hạn mức. Hết hạn mức thì chờ, không mất thư.
   - Không gửi mail cho thứ đã có mail riêng (khoản mới, nhắc nợ) và cho bình luận công việc.
4. **Hòm thư trên web** (migration 0055):
   - Gửi mail có tab Hòm thư với hai mục: Phản hồi (như hiện nay) và Thư đến (mọi thư khác gửi vào địa chỉ hòm).
   - Đọc thư (ảnh tắt cho đến khi bấm), trả lời bằng chữ từ tài khoản chọn trong dropdown, đánh dấu đã đọc, lưu trữ.
   - Vẫn chuyển tiếp ra Gmail như cũ.
   - **Đổi một quyết định bảo mật:** `public-surface.md` mục 12 hiện chỉ cho handler `email()` ghi thư có mã ký. Sửa thành: nhận mọi thư tới đúng địa chỉ hòm, giới hạn kích thước, bỏ thư trượt SPF và không có DKIM, lọc HTML như hiện nay. Sửa rule và test cùng commit.
5. **Duyệt đợt gửi:**
   - Quyền mới `mail.approve` ("Duyệt đợt gửi mail").
   - Người có `mail.campaigns` soạn xong bấm "Gửi duyệt": đợt gửi chuyển sang `pending_approval`, khoá sửa (như hẹn giờ), người duyệt nhận thông báo `CAMPAIGN_PENDING`.
   - Gửi mail thêm tab "Chờ duyệt". Người duyệt xem từng người nhận ở hai khổ màn, rồi:
     - **Duyệt:** gửi ngay, hoặc đúng giờ đã hẹn.
     - **Từ chối:** kèm lý do; đợt gửi về bản nháp và người tạo được báo.
   - Sửa nội dung sau khi duyệt phải duyệt lại. Gửi thử cho chính mình thì không cần duyệt.
   - Bật/tắt bằng `MAIL_APPROVAL_REQUIRED` trong `system_config`, mặc định bật.
   - Form tự động không đi qua bước duyệt, vì là thư xác nhận gửi tự động.

## Cần anh chốt trước khi làm
- **Đã chốt 27/11/2026:** người có quyền duyệt tự tạo đợt gửi thì tự gửi luôn, không cần người khác duyệt (đề xuất kèm: báo cho những người duyệt khác, như `BILL_SELF_APPROVED` của khoản).
- **Đã chốt 27/11/2026:** loại thông báo mặc định gửi mail:
  - **giao việc:** `TASK_ASSIGNED`;
  - **việc sắp đến hạn:** `TASK_DUE`;
  - **việc bị trả lại:** `TASK_RETURNED`;
  - **được thêm vào dự án:** `PROJECT_ADDED`;
  - **vai trò:** `ROLE_GRANTED`, `ROLE_REVOKED`;
  - **thanh toán:** `PAYMENT_APPROVED`, `PAYMENT_REJECTED`, `PAYMENT_SETTLED`, `PAYMENT_UNSETTLED`, và `PAYMENT_CLAIMED` cho người ứng;
  - **hoàn tiền:** `REIMBURSE_TO_PAY`, `REIMBURSED`.
  - **khoản chờ duyệt:** `BILL_PENDING_APPROVAL`, gửi cho mọi người có `bills.approve` trừ người tạo (thêm 27/11/2026: trước đó người duyệt chỉ được báo trong app, không mở app thì không biết có khoản đang chờ).
  - **Gửi ngay** (anh chốt 27/11/2026, "cần gửi ngay khi bill được tạo"):
    - Mail đi ngay sau khi thao tác được lưu, chạy nền (`env.defer`), không chờ cron và không làm chậm hay làm hỏng việc tạo khoản.
    - Cron mỗi phút chỉ gửi lại thư lỗi, tối đa 3 lần.
    - **Một hộp thư đi chung `mail_outbox`** (anh chốt phương án A, 27/11/2026, sau câu hỏi "có đang phân mảnh quá module gửi mail không"). Trước đó có 3 hàng đợi (`mail_recipients`, `bill_mails`, `notifications.email_status`), mỗi cái tự viết lại cách lấy hàng, thử lại và dừng khi hết hạn mức, và chúng chạy khác nhau: mail của Thông báo CLB không tự thử lại.
    - Mỗi hàng của `mail_outbox` ghi loại mail và bản ghi liên quan (khoản, thông báo). Một bộ gửi duy nhất: lấy hàng bằng một `UPDATE … RETURNING`, gửi ngay ở nền, cron mỗi phút dọn phần còn lại và thử lại tối đa 3 lần, gặp hạn mức thì giữ mọi hàng đợi một giờ.
    - Thứ tự làm:
      1. `BILL_PENDING_APPROVAL` dùng `mail_outbox` đầu tiên (nhánh `feat/approver-mail`).
      2. Chuyển `bill_mails` sang (hộp khoản vẫn hiện trạng thái mail).
      3. Chuyển mail của Thông báo CLB sang, nhờ vậy có thêm tự thử lại.
      4. Các loại thông báo còn lại.
    - Đợt gửi (`mail_recipients`) giữ riêng, vì có luật riêng: dừng cả đợt, chia lượt theo hạn mức ngày, bảng người nhận.

  Các loại khác chỉ báo trong app; quản trị bật thêm ở Thông báo → Tự động, thành viên tắt theo nhóm ở Cài đặt → Thông báo.
- Hòm thư có cần thêm địa chỉ khác (ví dụ `lienhe@hbac.io.vn`) ngoài địa chỉ phản hồi không?

## Test
- Unit:
  - Chọn tài khoản theo thứ tự và hạn mức; chuyển khi một tài khoản hết; tổng hạn mức.
  - Quy tắc duyệt (ai được gửi, ai được duyệt; sửa sau duyệt phải duyệt lại).
  - Phân loại thông báo nào có mail.
- Test của rule công khai: `email()` chỉ ghi `mail_threads`, `mail_messages`, R2 `inbox/`.
- e2e:
  - Thêm tài khoản thứ ba: hết hạn mức tài khoản 1 và 2 thì thư đi từ tài khoản 3.
  - Đợt gửi chờ duyệt rồi được duyệt mới gửi; từ chối thì về bản nháp.
  - Thư đến hiện trong Hòm thư.
  - Thông báo giao việc tạo một mail trong hàng đợi.

# Plan CM: Bộ lọc thời gian tuỳ chỉnh và trang Tài liệu kiểu trang docs (yêu cầu 27/11/2026, ĐÃ DUYỆT 27/11/2026, ĐÃ LÀM 28/11/2026 trên nhánh feat/plans-cl-cm-cn (chưa lên staging))

## 1. Bộ lọc thời gian (theo ảnh: `7D | 1M | Custom` và `Group by: Day ▾`)
- Một widget chung `RangeFilter` (`components/ui`):
  - Thanh chọn nhanh: **7 ngày**, **30 ngày**, **Tuỳ chọn**. Tuỳ chọn mở popover hai ô ngày từ/đến; trên điện thoại là BottomSheet.
  - Bên cạnh là dropdown **Nhóm theo: Ngày / Tuần / Tháng**.
  - Lựa chọn lưu trong địa chỉ (`?range=7d|30d|from..to&group=day`), như các bộ lọc khác.
- Server nhận khoảng ngày `{ from, to }` thay cho kỳ cố định (`gen | 3m | 6m | all`). Kỳ cũ vẫn chọn được như phím tắt: Gen hiện tại, Tất cả.
- Chỗ dùng (**đã chốt 27/11/2026**):
  - **Thống kê**: tab Thành viên và tab Quỹ; biểu đồ nhóm theo ngày/tuần/tháng.
  - **Nhật ký**.
  - **Thu/Chi**: thay ô chọn tháng.
  - **Gửi mail**: số đã gửi theo ngày.

## 2. Trang Tài liệu theo kiểu developers.cloudflare.com
- Từ `xl` chia ba cột:
  - **Trái:** cây tài liệu theo nhóm (mở/đóng từng nhóm, tài liệu đang đọc được tô), ô tìm ở đầu.
  - **Giữa:** đường dẫn `Tài liệu / Nhóm / Tên`, tiêu đề, "Cập nhật …", rồi nội dung.
  - **Phải:** "Trên trang này" (mục lục đang có, mục đang đọc được tô).
  - Từ `lg` đến `xl` cây tài liệu thu vào nút; dưới `lg` cây là drawer và mục lục là khối gập ở đầu bài.
- Mỗi tiêu đề `##`/`###` có neo `#ten-muc` (slug bỏ dấu tiếng Việt). Bấm biểu tượng # để chép link tới đúng mục; mở link thì cuộn tới mục đó (như `#rpc`).
- Khối code có nút Chép và tô màu cú pháp (tải khi trang có code).
- Hộp ghi chú `:::note`, `:::warning`, `:::tip`, giống cách căn lề của bài viết, không dùng HTML.
- Cuối bài: Trước / Tiếp theo trong cùng nhóm, và nút "Sửa trang" cho người được sửa.
- Trang `/docs`: các nhóm thành thẻ, mỗi nhóm liệt kê tài liệu, tài liệu ghim ở đầu.

## Test
- Unit:
  - Đọc và ghi khoảng ngày trong địa chỉ; nhóm theo ngày/tuần/tháng (theo giờ Việt Nam).
  - Slug tiêu đề có dấu; Trước/Tiếp theo.
- e2e:
  - Đổi khoảng ngày ở Thống kê thì số liệu đổi, F5 vẫn giữ.
  - Mở `/docs/<slug>#muc` thì cuộn tới mục; chép link mục.
  - Cả hai ở 390 và 1280 px, sáng và tối (axe).

# Plan CK: Hoàn thiện PR #44 (link UUID): link hỏng vẫn báo rõ, mở việc không thêm request (yêu cầu 27/11/2026, ĐÃ DUYỆT 27/11/2026 "cần cover đủ case", nhánh feat/public-ids)

## Hiện trạng

PR #44 đổi `?bill=`, `?task=`, `?project=` sang UUID. Mỗi trang giờ hỏi `resolvePublicLink` (GET `/links/:table/:ref`) để đổi UUID ra id nội bộ, rồi mới mở hộp thoại. CI đỏ vì e2e `bill-delete.spec.ts:51`.

**Lỗi 1: link không tra ra được thì không hiện gì.**

- **Trước PR:** `?bill=12` đặt `openId = 12` ngay. `BillDetailModal` tự đọc khoản, gặp 404 thì hiện "Khoản này không còn hoặc bạn không xem được." (`data-testid="bill-gone"`). `TaskDialog` cũng vậy: "Không tìm thấy việc. Có thể việc đã bị xoá."
- **Sau PR:** `openId` chỉ có khi `resolvePublicLink` thành công. Khoản đã xoá (hoặc không được xem) thì server trả 404, nên không hộp thoại nào mở. Người bấm link trong mail hay thông báo cũ chỉ thấy danh sách, không có câu báo nào.
- **Bị ảnh hưởng:** `BillsPage.tsx`, `Approvals.tsx`, `TasksPage.tsx` (`?task=`). `?project=` không tra ra thì rơi về "Việc của tôi", vẫn như trước PR. Portal vốn đã bỏ qua khoản không phải của mình, nên giữ nguyên.
- Server trả cùng một 404 cho khoản đã xoá và khoản không được xem. Đúng như vậy: không lộ việc khoản đó có tồn tại.

**Lỗi 2: mở việc từ bảng phải chờ thêm một request.**

- **Trước PR:** bấm thẻ thì `?task=12`, và `TaskDialog` hiện ngay thẻ đang có (Plan AK).
- **Sau PR:** `open()` ghi UUID vào địa chỉ, rồi `openId = taskLink.data?.id`, nên hộp thoại chỉ mở sau một lượt gọi tới server. Trong khi đó mọi `TaskCard` và `Project` đều đã có sẵn `publicId`. Chuyển dự án trong ProjectPicker cũng phải chờ như vậy.

## Làm gì (mỗi mục một commit)

1. **Link khoản hỏng mở hộp thoại "không còn".**
   - `usePublicLink` trả thêm `gone`: true khi server trả `NOT_FOUND`. Lỗi mạng hay phiên hết hạn thì không tính là gone, để `session-lost` xử lý như mọi nơi khác.
   - `BillDetailModal` nhận `billId: number | null`. Khi `null` thì hiện thẳng trạng thái `bill-gone`, tiêu đề chỉ ghi "Khoản" (không có số).
   - `BillsPage` và `Approvals` render hộp thoại khi `openId !== null || billLink.gone`. Đóng hộp thoại vẫn xoá `?bill=`.
2. **Tra link ngay trên máy trước, chỉ hỏi server khi không có.**
   - Thêm hàm thuần `findByRef(ref, items)` trong `frontend/src/lib/public-link.ts`. Hàm khớp `publicId` (không phân biệt hoa thường) hoặc id số của link cũ. Có unit test.
   - `usePublicLink` nhận thêm `enabled`.
   - `TasksPage`:
     - `?task=` tìm trong các thẻ trên bảng và các việc nhớ trong `task-store`. Thấy thì mở ngay, không gọi server.
     - `?project=` tìm trong `projects`.
     - Link số cũ khớp được trên máy cũng được thay bằng UUID trong địa chỉ mà không cần gọi server.
   - Không thấy trên máy (link từ mail, bảng chưa tải) thì vẫn gọi `resolvePublicLink`, chạy song song với việc tải bảng.
3. **Link việc hỏng báo rõ.** `TaskDialog` nhận `id: number | null`. Khi `null` thì hiện câu "Không tìm thấy việc. Có thể việc đã bị xoá." và nút Đóng có sẵn. `TasksPage` mở hộp thoại khi `taskLink.gone`.

**Không làm trong plan này:** khi mở link khoản từ mail, server đọc khoản hai lần (`resolvePublicLink` gọi `getBillDetail` để kiểm quyền, rồi hộp thoại đọc lại). Việc này chỉ xảy ra với link mở từ ngoài, bấm từ danh sách thì không. Kết quả vẫn đúng, nên để một plan riêng nếu đo thấy chậm.

## Test

- e2e `bill-delete.spec.ts` (đang đỏ) qua lại, với link số cũ và link UUID.
- e2e mới:
  - Link tới việc đã xoá hiện "Không tìm thấy việc".
  - Bấm một thẻ trên bảng mở hộp thoại mà không có request `/api/links/`.
- Unit: `findByRef` (UUID, UUID viết hoa, số cũ, không khớp, ref rỗng).
- `npm run typecheck`, `npm run test`, `npm run lint`, `npm run build && npm run e2e`, rồi push để CI trên PR #44 xanh.
- Sau đó apply migration 0052 lên staging trước khi merge vào `staging`.

# Plan CI: Gửi mail nhanh hơn (yêu cầu 27/11/2026, ĐÃ DUYỆT và ĐÃ LÀM 27/11/2026, nhánh feat/mail-speed)

Đã làm như dưới. Khác một chỗ: form tự động cũng đọc Sheet mỗi phút (không giữ 5 phút), vì Sheets API miễn phí và câu trả lời mới được xác nhận sớm hơn.

Yêu cầu 27/11/2026: "Đẩy nhanh tốc độ gửi mail lên". Đã đọc mã, chưa sửa gì.

## Hôm nay

Bấm Gửi: 20 mail đi ngay (`MAIL_FIRST_ROUND`), phần còn lại do cron 5 phút một lần, mỗi lần 40 mail (`MAIL_JOB_ROUND`, dừng sớm nếu quá 22 giây). Đợt 200 người mất khoảng 25 phút, 450 người gần một giờ. Gmail không chậm tới vậy: trên một kết nối SMTP giữ nguyên, mỗi mail mất cỡ nửa giây tới một giây. Chậm là do hệ thống đợi cron.

## Làm gì

1. **Màn hình đang mở thì gửi liên tục.** Khi trang đợt gửi (hoặc danh sách đợt) đang mở và có đợt đang gửi, màn hình xin lượt tiếp ngay khi lượt trước xong, như mail khoản đang làm (Plan BM): action mới `sendCampaignRound`, mỗi lượt gửi tới khi hết khoảng 20 giây. Mỗi dòng vẫn được nhận bằng một `UPDATE … RETURNING`, nên màn hình và cron chạy cùng lúc cũng không ai nhận hai lần. Ước tính 200 người còn khoảng 3 tới 4 phút.
2. **Không ai mở màn hình thì cron 1 phút một lần** thay vì 5 phút (`* * * * *` cho hàng đợi mail). Khi hàng đợi trống, mỗi lần chỉ đọc 1 dòng D1, nên 1.440 lần một ngày vẫn trong gói miễn phí. Mỗi lần gửi tới khi hết khoảng 20 giây thay vì cố định 40 mail. Ước tính 200 người còn khoảng 5 phút.
3. Giữ nguyên mọi chốt chặn: hạn mức mỗi tài khoản, tự chuyển tài khoản, dừng sau 5 lỗi liền, tạm dừng một giờ khi Gmail báo chạm mức, bấm Tạm dừng thì dừng trong vòng 5 mail.
4. Thanh tiến độ trên màn hình cập nhật theo từng lượt thay vì 15 giây một lần.

Đo trên staging bằng Gmail thật (gửi về `MAIL_REDIRECT_TO`) trước và sau, ghi số vào PR. Nếu Gmail bắt đầu từ chối vì gửi dồn, thêm khoảng nghỉ ngắn giữa các mail.

## Test

- api: một lượt dừng đúng hạn giờ và trả tiến độ; màn hình và cron cùng chạy không gửi trùng; tạm dừng, hết hạn mức vẫn dừng như cũ.
- e2e: bấm Gửi một đợt 60 người thì gửi xong khi màn hình còn mở, không cần chờ cron.

## Làm thế nào

Một nhánh `feat/mail-speed`, PR vào `staging`, không có migration. Đổi cron nằm trong `api/wrangler.toml`, lên cùng lần deploy.

---

# Plan CJ: Bỏ "Nội dung trang", nội dung trang công khai viết cố định trong mã (yêu cầu 27/11/2026, ĐÃ DUYỆT và ĐÃ LÀM 27/11/2026, nhánh chore/remove-site-content)

Đã làm như dưới. Thêm: tiền trong nội dung HBAAC viết có dấu cách trước "đ" (10.000.000 đ) theo luật chữ của dự án; mã chết đi theo (bộ nội dung mặc định, giới hạn và kiểu chỉ dùng cho màn sửa). Đường /site-content giữ trong robots.txt vì vẫn là đường chuyển về Cài đặt.

Yêu cầu 27/11/2026: bỏ mục Cài đặt → Trang công khai → Nội dung trang và quyền đi kèm, dọn mã không còn dùng; nội dung trang chủ, trang Tuyển thành viên và trang HBAAC là cố định. Đã đọc mã và dữ liệu production (chỉ đọc), chưa sửa gì.

## Hôm nay có gì

- Bảng `site_content`, 4 mục đang có dữ liệu trên production: `about`, `activities`, `recruitment`, `competition` (trang HBAAC, khoảng 9 KB). Các mục khác (số liệu, hero, liên hệ) dùng mặc định trong mã.
- Quyền `site.manage` ("Sửa nội dung trang"). Trên production có hai vai trò giữ nó: "Biên tập trang công khai" (10 người, còn `posts.manage`, `mail.campaigns`) và "Ban Chủ nhiệm" (4 người, còn nhiều quyền khác). Bỏ quyền này không làm vai trò nào thành rỗng, không ai mất quyền khác.
- 5 action: `getSiteContent` (một trong 7 action công khai), `getSiteContentForEdit`, `updateSiteContent`, `listSiteMedia`, `uploadSiteImage`.
- Chỗ đọc: `seo.ts` (thẻ meta, dữ liệu đầu trang `PublicBoot`), `sitemap.ts` (có liệt kê `/join` hay không theo công tắc tuyển thành viên), `media.ts` (ảnh trang công khai không bị xoá khỏi thư viện), `member-delete.ts`, 9 file giao diện trang công khai, màn `SiteContentPage`, `ClubSection`, `MediaLibrary`, `tools/seed-hbaac-2026.mjs`, `tools/org-setup.mjs`.

## Làm gì

1. **Chụp lại nội dung đang hiện** trên production (đúng thứ `getSiteContent` trả về hôm nay, đã trộn mặc định) vào một file cố định `frontend/src/public/content.ts`, có kiểu như cũ. Trang chủ, Tuyển thành viên, HBAAC đọc từ file đó, nên nhìn y như hôm nay. Sau này đổi nội dung là sửa file đó rồi deploy.
2. **Bỏ phía máy chủ:** 5 action trên, `domain/site-content.ts`, `domain/site-content-admin.ts`, phần ảnh trang công khai trong `media.ts`. `seo.ts` lấy tiêu đề, mô tả trang từ cùng nội dung cố định (đặt trong `shared/contract` để máy chủ và trang dùng chung), `PublicBoot` không còn mang nội dung trang (chỉ còn bài viết). `sitemap.ts` dùng công tắc tuyển thành viên trong nội dung cố định.
3. **Ảnh** của trang công khai (khoá `img/…` trong R2) vẫn được phục vụ như cũ. Danh sách các khoá đó nằm trong nội dung cố định, và việc xoá ảnh khỏi thư viện vẫn giữ file nào trang công khai còn dùng.
4. **Bỏ quyền `site.manage`** khỏi danh mục quyền; migration 0051 xoá các dòng `role_permissions` của nó và xoá bảng `site_content` (đã chụp vào mã ở bước 1, kèm một bản sao lưu SQL của bảng ngoài repo trước khi chạy).
5. **Bỏ phía giao diện:** mục "Trang công khai → Nội dung trang" trong Cài đặt, `SiteContentPage`, `ClubSection`, chế độ ảnh trang công khai trong `MediaLibrary`, các hook và dữ liệu giả liên quan. Đường dẫn cũ `/site-content` và `/settings?tab=site` chuyển về `/settings`.
6. **Dọn công cụ:** bỏ `tools/seed-hbaac-2026.mjs`, bỏ `site.manage` khỏi `tools/org-setup.mjs`.
7. **Ranh giới công khai nhỏ lại:** còn 6 action công khai (bỏ `getSiteContent`), bảng duy nhất trang công khai đọc là `posts`. Sửa test hợp đồng (danh sách action công khai), `seo.test.ts`, `media.test.ts`, bỏ `site-content.test.ts`; cập nhật `.agents/rules/public-surface.md`, `AGENTS.md`, ghi vào `docs/decisions.md` (thay quyết định "nội dung sửa được trên web" của Plan AN).

## Test

- Trang chủ, Tuyển thành viên, HBAAC hiện đúng nội dung như production hôm nay (so ảnh chụp trước và sau ở 1600 px và 390 px).
- `seo.ts`: thẻ meta và JSON-LD như cũ; sitemap còn `/join` khi đang tuyển.
- Hợp đồng: đúng 6 action công khai; không còn mã nào nhắc `site_content` hay `site.manage` (test đọc file).
- Ảnh trang công khai không bị xoá khi dọn thư viện.
- e2e: Cài đặt không còn mục Nội dung trang; `/site-content` chuyển về Cài đặt.

## Làm thế nào

Một nhánh `chore/remove-site-content`, PR vào `staging`, migration 0051 (xoá dòng và xoá bảng: làm như luật migration dựng lại bảng, sao lưu và ghi mốc Time Travel trước khi chạy trên production). Làm sau khi production lên bản hiện tại và sau Plan CI nếu anh duyệt cả hai.

---

# Plan CH: Hạn mức mail còn lại đúng số thật và hiện tổng (yêu cầu 27/11/2026, ĐÃ DUYỆT và ĐÃ LÀM 27/11/2026, nhánh feat/mail-quota)

Đã làm như dưới. Thêm theo lời anh cùng ngày: thẻ hạn mức gọn một khối, không khoảng trống thừa, xếp dọc trên điện thoại. Sửa thêm một lỗi gặp khi thử: menu ⋯ của dòng cuối danh sách bị thẻ cắt mất; giờ menu đứng cố định trên màn hình và tự lật lên khi bên dưới hết chỗ.

Yêu cầu 27/11/2026: "Hiển thị chính xác hạn mức còn lại của mail", "tổng". Anh duyệt cùng ngày, sửa: **chỉ đếm mail gửi từ web**, mail gửi tay từ Gmail không cần tính. Vì vậy bỏ hẳn phần đọc hộp thư qua IMAP.

Hôm nay thanh hạn mức là "Hôm nay 120/450": 450 là mức hệ thống tự dừng, đặt thấp hơn 500 của Gmail để chừa chỗ cho mail gửi tay. Không còn cần chừa chỗ đó, nên:

1. **Hạn mức mặc định là mức thật của Gmail: 500** mail trong 24 giờ cuốn chiếu (Google Workspace 2.000, đổi ở ô Hạn mức mỗi ngày). Hàng đợi dừng đúng ở số đó, không dừng sớm.
2. **Còn lại** = hạn mức trừ số mail web đã gửi trong 24 giờ (đợt gửi, mail khoản, mã đăng nhập, lời mời, mail thử). Gmail vừa báo chạm mức thì hiện 0 tới giờ có lại lượt.
3. **Hiện tổng**: đầu màn Gửi mail và trong Cài đặt → Email, một dòng lớn "Còn 380 lượt gửi trong 24 giờ tới" (cộng cả hai tài khoản khi có tài khoản dự phòng); dưới đó từng tài khoản "Đã gửi 120/500, còn 380", và giờ có lại lượt khi đã hết.
5. **Xoá đợt gửi** (anh thêm 27/11/2026: "Xóa được đợt gửi mail nữa", "đã gửi rồi thì không thể xóa"): "Xoá đợt gửi" có ở menu ⋯ của từng dòng trong danh sách, không chỉ trong trang của đợt; chỉ xoá được đợt chưa đến ai (nháp, hẹn giờ, hay gửi lỗi hết). Đợt đã đến ít nhất một người thì mục đó mờ kèm lý do, và máy chủ cũng từ chối.
4. Kèm theo: sửa dòng trong `AGENTS.md` nói bản nháp khoản chỉ sống theo tab (từ Plan BO bản nháp còn lưu trên tài khoản, không có hạn).

Lưu ý: hàng đợi dùng được trọn 500 thì mã đăng nhập và mail khoản trong ngày đó đi bằng tài khoản dự phòng nếu có; không có thì Gmail có thể từ chối cho tới khi có lại lượt.

Test: hạn mức mặc định 500, còn lại và tổng hai tài khoản (api); dòng tổng và từng tài khoản trên màn Gửi mail (e2e). Một nhánh `feat/mail-quota`, PR vào `staging`, không có migration.

---

# Plan CG: Xoá hẳn khoản, và Gửi mail trực quan hơn (yêu cầu 26/11/2026, ĐÃ DUYỆT 26/11/2026)

Yêu cầu 26/11/2026, anh trả lời thêm cùng ngày:

- Thêm mail là **tài khoản gửi thứ hai**.
- "Hiển thị mail được gửi đi từ" là **chọn tên và địa chỉ người gửi**.
- Dòng "vì sao nhận mail" **cho ẩn hiện và sửa chữ**.
- Chữ "AI quá" là ở **màn Gửi mail**.

Đã đọc mã trên `staging` (`8813692`), chưa sửa gì.

Chia 3 PR vào `staging`, làm lần lượt. Mỗi PR thử trên staging xong mới sang PR sau:

| PR | Nội dung | Migration |
|---|---|---|
| CG1 | Xoá hẳn khoản (mục 1) | không |
| CG2 | Chữ màn Gửi mail, căn lề, xem trước (mục 2, 6) | không |
| CG3 | Tài khoản gửi thứ hai, hạn mức, người gửi, chữ ký (mục 3, 4, 5) | 0049 |
| CG4 | Phản hồi xem và trả lời trên web (mục 7) | 0050 |

## 1. Quản trị viên xoá hẳn một khoản (CG1, ĐÃ LÀM 26/11/2026, nhánh `feat/bill-delete`)

Hôm nay chỉ có Huỷ khoản: khoản vẫn nằm trong danh sách với trạng thái Đã huỷ. Thêm **Xoá vĩnh viễn**:

- **Quyền:** quyền mới `bills.delete`, **chỉ Quản trị viên**. Đánh dấu `adminOnly` như `logs.view` và `members.resetPassword`, nên không đưa vào vai trò khác được.
- **Action:** action mới `deleteBill` (`DELETE /bills/:billId`, args `billId`, `reason`), thêm vào `ACTIONS`, `ApiSignatures` và `handlers.ts`.
- **Ghi:** một `db.batch` xoá dòng `bills`. `splits`, minh chứng, `bill_mails` và `bill_events` đi theo nhờ `ON DELETE CASCADE` (đã kiểm các migration 0001, 0018, 0021, 0038, 0043).
- **File minh chứng:** sau khi ghi xong, file trong R2 (`receipt/<sha256>`) bị xoá nếu không khoản nào khác còn dùng. Cùng một ảnh có thể nằm ở hai khoản.
- **Nhật ký:** dữ liệu mất hẳn, nên Nhật ký giữ một dòng `DELETE_BILL` làm dấu vết duy nhất. Dòng này ghi:
  - số khoản, nội dung, tổng tiền
  - người ứng, số người
  - trạng thái lúc xoá, lý do
- **Màn hình:** mục đỏ "Xoá vĩnh viễn" ở cuối menu ⋯ của hộp khoản, tách khỏi Huỷ khoản, chỉ hiện cho quản trị viên.
  - Hộp xác nhận bắt đầu ở nút Huỷ.
  - Bắt buộc ghi lý do và gõ lại số khoản (`#18`).
  - Khoản đã có người trả hoặc đã hoàn tiền thì cảnh báo thêm: các con số nợ và quỹ sẽ đổi theo.
- **Màn đang mở:** màn đang mở khoản đó nhận đẩy `{ kind: 'bill', what: 'deleted' }`, đóng hộp và đọc lại danh sách.
- **Link cũ:** link `?bill=18` trong mail hay thông báo mở ra câu "Khoản này không còn".
- **Quyết định:** ghi vào `docs/decisions.md` rằng khoản xoá được, chỉ quản trị viên xoá, và mỗi lần xoá có một dòng nhật ký.

## 2. Chữ trên màn Gửi mail (CG2, ĐÃ LÀM 26/11/2026, nhánh feat/mail-preview)

Luật viết:

- Nhãn ngắn.
- Dưới nhãn tối đa một câu ngắn, và chỉ khi câu đó cho biết điều không tự thấy được.
- Không giải thích điều nút đã nói.
- Ví dụ đặt trong ô nhập (placeholder), không viết thành đoạn.

Làm hết chữ trong `pages/mail/` và `MailSettingsPanel.tsx`. Ví dụ:

| Hiện tại | Đổi thành |
|---|---|
| Mail của từng người nhận, ở cỡ máy tính và điện thoại. Gửi thử cho mình để xem trong hộp thư thật. | (bỏ; tiêu đề "Xem trước" và nút "Gửi thử cho tôi" đã đủ) |
| Bấm vào chữ trên mail để sửa ngay tại chỗ. Bấm một cột để chèn tên người nhận vào chỗ đang gõ. | Bấm vào chữ để sửa. |
| Dán danh sách, mở file CSV hoặc lấy từ Google Sheet. Các cột thành biến để chèn vào mail. | Dán danh sách, mở CSV hoặc lấy từ Google Sheet. |
| "Đã gửi" nghĩa là máy chủ mail đã nhận thư. Hệ thống không biết thư có bị trả lại sau đó không. | (chuyển vào dấu ⓘ cạnh chữ Đã gửi) |
| Tên chỉ ban quản lý thấy. Đổi mẫu thì tiêu đề và nội dung được thay bằng của mẫu mới. | Tên nội bộ, người nhận không thấy. |
| Dán mã 16 ký tự vào ô trên (có dấu cách cũng được), bấm Lưu thay đổi rồi Gửi thử. | Mật khẩu ứng dụng 16 ký tự. |

Bảng đầy đủ để trên PR, anh xem trước khi gộp.

## 3. Tài khoản gửi thứ hai, tự chuyển khi hết hạn mức (CG3, ĐÃ LÀM 26/11/2026, nhánh feat/mail-accounts)

Khác kế hoạch một chỗ: tài khoản dự phòng nằm trong `system_config` với khoá thêm đuôi `_2`, không dựng bảng `mail_accounts`, nên không phải chuyển mật khẩu đã mã hoá của tài khoản chính. Cách chạy giữ nguyên như dưới. Thêm: đợt gửi chọn riêng một tài khoản mà tài khoản đó hết lượt thì chỉ đợt đó tạm dừng, các đợt khác vẫn gửi.

Hôm nay có một tài khoản SMTP trong `system_config`. Mọi mail đếm chung một hạn mức 450 mail trong 24 giờ (`mail_sent_hours`). Hết hạn mức thì cả hàng đợi dừng một giờ.

**Cài đặt → Email** thành danh sách tài khoản gửi, tối đa 2. Mỗi tài khoản có:

- máy chủ, cổng, tài khoản
- mật khẩu, mã hoá như hôm nay và không bao giờ gửi về trình duyệt
- địa chỉ gửi, tên hiển thị
- hạn mức mỗi ngày, mặc định 450
- thứ tự: chính hoặc dự phòng
- nút Gửi thử riêng

Migration 0049:

- Thêm bảng `mail_accounts`. Tài khoản hiện tại chuyển thành dòng số 1. Secret của Worker vẫn là lối dự phòng như hôm nay.
- `mail_sent_hours` thêm `account_id` để đếm riêng từng tài khoản.
- `mail_recipients` ghi tài khoản đã gửi cho từng người.

Cách gửi (`openMailSession`):

- Lấy tài khoản đầu tiên còn hạn mức.
- Tài khoản nào báo hết hạn mức (`quota.ts`) thì chỉ tài khoản đó nghỉ một giờ, bằng một khoá KV riêng.
- Cùng lượt đó chuyển sang tài khoản kia. Không ai nhận trùng mail, vì vẫn claim từng dòng như hôm nay.
- Cả hai tài khoản cùng hết mới dừng cả hàng đợi, như hôm nay.
- Mã đăng nhập, mail khoản và lời mời vẫn không bao giờ bị hạn mức chặn. Tài khoản chính hết thì chúng đi bằng tài khoản dự phòng.

## 4. Hạn mức gửi, nhìn là thấy (CG3, ĐÃ LÀM 26/11/2026)

- Đầu danh sách đợt gửi: mỗi tài khoản một thanh "Hôm nay 120/450" ghi địa chỉ của tài khoản, kèm giờ có lại lượt.
- Bước Kiểm tra của đợt gửi nói rõ đợt có gửi xong trong hôm nay không. Ví dụ: "Đợt này 300 người, hôm nay còn 330 lượt: gửi xong trong hôm nay". Nếu không đủ: "phần còn lại gửi tiếp từ khoảng 14:00 ngày mai".
- Danh sách người nhận ghi tài khoản đã gửi cho từng người.

## 5. Chọn người gửi, chữ ký, dòng lý do (CG3, ĐÃ LÀM 26/11/2026; chữ ký là chữ thường nhiều dòng, không phải khối HTML, để luôn an toàn và dễ sửa)

**Gửi từ.** Đợt gửi và mẫu có thêm ô Gửi từ:

- Chọn tài khoản (địa chỉ) trong danh sách, không gõ tự do. Lý do: Gmail chỉ cho gửi từ chính tài khoản hoặc từ bí danh đã xác minh trong Gmail.
- Sửa được tên hiển thị, mặc định là tên của tài khoản.
- Thêm địa chỉ trả lời (Reply-To) nếu cần.
- Chọn "Tự động" thì gửi theo thứ tự ở mục 3.

**Chữ ký.** Một khối ở cuối mail:

- Sửa trong trình sửa như phần thân.
- Lưu theo mẫu và theo đợt.
- Thay cho dòng người gửi mặc định của khung CLB hôm nay.

**Dòng lý do** ("Bạn nhận mail này vì…"):

- Bật sẵn, sửa được chữ, tắt được theo từng đợt hoặc từng mẫu.
- Tắt thì bước Kiểm tra nhắc, chỉ là gợi ý, không chặn gửi.
- Việc này đổi quyết định ngày 16/10/2026 ("luôn có dòng lý do"), nên ghi lại vào `docs/decisions.md`.

**Migration 0049** thêm vào `mail_campaigns` và `mail_templates` các cột: `account_id`, `from_name`, `reply_to`, `signature_html`, `reason_line`, `reason_enabled`. Dữ liệu cũ giữ y như hôm nay: dòng lý do bật, chữ mặc định.

## 6. Căn lề và xem trước (CG2, ĐÃ LÀM 26/11/2026; khung soạn giữ bề rộng cột, không thu nhỏ, để chữ đọc được khi sửa; xem trước có thêm nút Xem cỡ thật)

**Căn lề.** Chế độ Sửa nhanh có thêm nút căn lề:

- Cho khối đang chọn: trái, giữa, phải, đều.
- Cho ảnh và nút: trái, giữa, phải. Ảnh có thêm cỡ nhỏ, vừa, đầy.
- Ghi ra HTML an toàn cho mail (`text-align`, `align` trên bảng), không để lại dấu của trình sửa (`mail-visual.ts`, có test).

**Xem trước khổ máy tính.** Hôm nay khung xem trước kéo theo bề rộng thẻ và bị cắt ở chiều cao 640 px, nên trên màn lớn hay nhỏ đều không giống hộp thư thật. Đổi thành:

- Khung dựng ở bề rộng 1024 px, bằng khung đọc mail của Gmail hay Outlook trên máy tính, thân mail 600 px nằm giữa.
- Thẻ hẹp hơn 1024 px thì khung thu nhỏ cho vừa.
- Khung cao theo nội dung, không cuộn bên trong.
- Khổ điện thoại là 390 px (iPhone 14 đến 16).
- Đầu khung có Từ, Tới, Tiêu đề như hôm nay, thêm Trả lời tới khi có.

**Một khung chung.** Ba chỗ đang tự dựng iframe (`CampaignParts`, `MailBodyHtml`, `MailVisualEditor`) chuyển sang dùng chung một khung `MailFrame`, để xem trước, sửa và gửi thử hiện giống nhau.


## 7. Phản hồi xem và trả lời trên web (CG4, thêm 26/11/2026, ĐÃ LÀM 26/11/2026, nhánh feat/mail-replies)

Khác kế hoạch hai chỗ nhỏ: địa chỉ nhận và địa chỉ chuyển tiếp nằm trong Cài đặt → Email (đổi không cần deploy), không phải biến của Worker; mail gửi đi không lưu Message-ID riêng, vì mã trong Reply-To đã chỉ ra người nhận, còn trả lời từ web vẫn có Message-ID, In-Reply-To và References. Hướng dẫn bật ở `docs/mail-replies.md`.

Anh chọn cách 1 ngày 26/11/2026: Cloudflare Email Routing đưa thư phản hồi thẳng vào Worker. Các cách khác (IMAP, Gmail API) để sau nếu thiếu.

- Mail gửi đi (đợt gửi, xác nhận form) mang `Reply-To: phanhoi+<mã>@hbac.io.vn`; mã chỉ ra đợt và người nhận, ký HMAC để không đoán được. Địa chỉ trả lời người dùng đặt riêng (mục 5) thì giữ địa chỉ đó, không bắt phản hồi.
- Worker có thêm `email()` handler: đọc thư (`postal-mime`), bỏ thư không qua SPF/DKIM hoặc mã sai, lưu vào D1 (migration 0050: `mail_threads`, `mail_messages`), đính kèm vào R2 riêng tư (`inbox/<sha256>`, không khớp `MEDIA_KEY_PATTERN`), rồi chuyển tiếp bản gốc về hộp Gmail đã khai (`message.forward`).
- Tab **Phản hồi** trong Gửi mail (`mail.campaigns`): hội thoại theo đợt và người nhận, số chưa đọc, mở ra thấy mail đã gửi và các thư phản hồi, ô trả lời. Thư đến hiện trong khung chặn script, ảnh ngoài tắt sẵn (bấm để hiện).
- Trả lời gửi bằng tài khoản của đợt, có `In-Reply-To` và `References` để nằm cùng luồng; mỗi mail đi có `Message-ID` riêng, ghi vào `mail_recipients`.
- Có phản hồi mới thì người tạo đợt nhận thông báo trong app. Thư và đính kèm xoá sau 90 ngày như người nhận.
- Anh làm một lần trên Cloudflare: bật Email Routing cho `hbac.io.vn`, tạo route `phanhoi@hbac.io.vn` (bật subaddressing) trỏ vào Worker `hbac`; staging dùng `phanhoi-staging@`. Em viết hướng dẫn ở `docs/mail-replies.md`.
- Test: mã HMAC đúng sai, thư giả SPF hỏng bị bỏ, HTML thư đến được làm sạch, trả lời có đủ header luồng, quyền xem.

## Test

- **api:**
  - `deleteBill` chỉ quản trị viên dùng được; vai trò tự tạo có mang `bills.delete` cũng bị bỏ qua.
  - Xoá khoản thì sạch các bảng con, file R2 dùng chung không bị xoá, và có dòng nhật ký.
  - Gửi chọn tài khoản còn hạn mức; hết hạn mức giữa lượt thì chuyển tài khoản mà không gửi trùng; hạn mức đếm riêng từng tài khoản.
  - Dòng lý do: mặc định, sửa chữ, tắt.
  - From và Reply-To đúng tài khoản đã chọn.
- **frontend:**
  - Căn lề ra HTML sạch.
  - Khung xem trước tính đúng tỉ lệ thu nhỏ.
  - Chữ mới vẫn không có `·` hay `—`.
- **e2e:**
  - Quản trị viên xoá được một khoản; thành viên thường không thấy mục Xoá vĩnh viễn.
  - Tạo đợt gửi, chọn tài khoản, tắt dòng lý do; xem trước có chữ ký.
- **Thử tay trên staging:**
  - Dùng tài khoản t-admin, t-member, mở rồi khoá lại như mọi lần.
  - Tài khoản gửi thứ hai trên staging cần anh có một hộp Gmail và mật khẩu ứng dụng. Anh tự nhập trong Cài đặt → Email, em không cần biết mật khẩu.

---

# Plan CF: Hover và menu nổi đúng chuẩn (yêu cầu 21/11/2026, ĐÃ DUYỆT và ĐÃ LÀM 26/11/2026)

Đã làm 26/11/2026 đúng như dưới đây. Thử lại lỗi trên mã cũ: chạm vào mục của màn đang mở làm thanh bên bung 240 px và nằm đè lên trang; mã mới giữ 64 px. Thêm: `e2e/support/harness.ts` gửi lại một lần khi kết nối cũ đã bị wrangler dev đóng (ECONNRESET), đúng lỗi "other side closed" hay gặp trên CI.

Yêu cầu 21/11/2026: "quét repo và tối ưu các trang UI/UX hover chưa đúng chuẩn sử dụng (các phần float nav)". Đã đọc mã trên `staging` (`8813692`), chưa sửa gì. Chuẩn đối chiếu: WCAG 2.2 mục 1.4.13 (nội dung hiện khi hover hoặc focus phải tắt được, rê vào được, không tự mất) và 2.2.1 (thời gian), mẫu Disclosure và Menu của WAI-ARIA APG, cách Tailwind v4 xử lý `hover:` (chỉ trên thiết bị có chuột).

## 1. Thanh bên thu gọn (lỗi thật, `AppLayout.tsx`)

Thanh bên luôn gập ở bề rộng 768 đến 1279 px, tức mọi iPad và laptop màn cảm ứng.

| # | Hiện tại | Hậu quả | Sửa |
|---|---|---|---|
| 1a | Mở bằng `onMouseEnter` | Trên cảm ứng, một lần chạm vào biểu tượng giả lập `mouseenter`: 200 ms sau thanh bên bung 240 px đè lên trang vừa mở, và chỉ gập khi chạm chỗ khác | `onPointerEnter` / `onPointerLeave`, chỉ mở khi `pointerType === 'mouse'` (hoặc `pen`) |
| 1b | Mở mỗi khi có focus bên trong (`onFocus`) | Bấm chuột vào một mục thì focus nằm lại trong thanh bên; quay lại tab hoặc cửa sổ là focus trở về và thanh bên tự bung, không có chuột nào | Chỉ mở khi focus là của bàn phím (`:focus-visible`) |
| 1c | Rời chuột là gập ngay | Lỡ tay ra khỏi mép 1 px khi rê tới một mục là đóng | Trễ đóng 300 ms, quay lại trong lúc đó thì huỷ (hover intent, như Cloudflare và Material) |
| 1d | Không có Esc | Mở bằng bàn phím thì không có cách gập (WCAG 1.4.13) | Esc gập lại, focus giữ nguyên |
| 1e | Hiệu ứng rộng ra luôn chạy | Trái luật chuyển động | `motion-reduce:transition-none` |

Giữ nguyên: thanh bên vẫn bung khi rê chuột (theo lời anh 17/10/2026), trễ mở 200 ms, bấm nút ở chân thì mở hẳn.

## 2. Hover dính trên điện thoại (toàn web)

Tailwind v3 vẫn sinh `hover:` cho màn cảm ứng: chạm một nút rồi nhấc tay, nút giữ màu hover (hoặc giữ phóng to ở HBAAC, trang chủ) cho tới khi chạm chỗ khác. Gặp ở thanh dưới, menu Thêm, menu điện thoại trang công khai, nút trên HBAAC.

- Bật `future: { hoverOnlyWhenSupported: true }` trong `frontend/tailwind.config.ts`: `hover:` chỉ áp trong `@media (hover: hover) and (pointer: fine)`, đúng mặc định của Tailwind v4. Máy tính có chuột không đổi gì; khi bấm, `active:` vẫn chạy trên cảm ứng.
- Đã soát chỗ chỉ hiện khi hover: chỉ có hai, ở `TaskInline.tsx`. Nút xoá liên kết đã có lối dự phòng `[@media(hover:none)]:opacity-100`; đổi cho khớp điều kiện mới (mọi máy không có chuột thật). Biểu tượng bút chì báo "sửa được" (dòng 74) chưa có lối dự phòng nên trên điện thoại không bao giờ hiện: thêm cùng lối đó.

## 3. Hover trên thứ không bấm được

- Thẻ "CLB làm gì?" (`public/sections/Activities.tsx`) nổi bóng khi rê chuột dù không bấm được: trái luật "Hover lift only on things you can click" ở `ui-conventions.md`. Bỏ `hover:shadow-md`.

## 4. Popup và menu nổi

| # | Chỗ | Hiện tại | Sửa |
|---|---|---|---|
| 4a | Popup thông báo tức thì (`contexts/live.tsx`) | Dừng đếm giờ khi chuột đè lên, nhưng không dừng khi focus bằng bàn phím: Tab tới nút Đóng thì nó vẫn biến mất (WCAG 2.2.1); hai nút không có vòng focus | Dừng khi focus nằm trong, chạy lại khi focus ra; thêm vòng focus chuẩn |
| 4b | Chuông thông báo (`NotificationBell.tsx`) | Đóng khi bấm ngoài bằng `mousedown` (menu tài khoản và ⋯ dùng `pointerdown`); Esc không trả focus về nút chuông; "Xem tất cả" thiếu vòng focus | `pointerdown`; Esc đóng và trả focus về chuông; thêm vòng focus |
| 4c | Menu điện thoại trang HBAAC (`hbaac/Chrome.tsx`) | Esc đóng nhưng không trả focus về nút menu (trang CLB đã làm) | Trả focus như `PublicHeader` |
| 4d | Menu điện thoại trang CLB và HBAAC | Các mục và nút menu thiếu vòng focus-visible | Thêm vòng focus theo `ui-conventions.md` |

Menu tài khoản và menu ⋯ đã đúng chuẩn (bấm mới mở, phím mũi tên, Esc trả focus), không đổi.

## Test

- e2e (Playwright, `e2e/tests/float-nav.spec.ts`, máy 1024 px): chạm (`hasTouch`) vào một biểu tượng thanh bên thì trang mở và thanh bên vẫn 64 px; rê chuột vào thì bung, ra 1 px rồi quay lại trong 300 ms thì không gập, ra hẳn thì gập; Tab vào thì bung, Esc thì gập; chuông: Esc trả focus về nút.
- frontend (Vitest): `hoverOnlyWhenSupported` đang bật; `AppLayout.tsx` không còn `onMouseEnter`; thẻ Activities không còn `hover:` (đọc file, như các test ranh giới khác).
- Chạy đủ `typecheck`, `lint`, `test`, e2e; thử tay trên staging ở 390, 1024 (chạm và chuột) và 1440 px.

## Làm thế nào

Một nhánh `fix/hover-float-nav` từ `staging`, PR vào `staging`, Actions tự deploy staging. Lên production là việc anh quyết sau khi thử.

---


# Plan BU: Luôn có ít nhất 1 quản trị viên đăng nhập được (yêu cầu 27/10/2026; làm 27/10/2026 trên nhánh `feat/always-one-admin`, PR #13; ĐƯA VÀO 20/11/2026 cùng nhánh `feat/ux-ce-cd`, migration đổi thành 0046)

Yêu cầu 27/10/2026: "Thêm điều kiện chặt là hệ thống phải luôn có 1 admin", "ít nhất 1". Chưa sửa gì.

## Hôm nay đã có gì
Bốn chỗ tự kiểm tra, mỗi chỗ viết một kiểu:

| Việc | Chỗ kiểm | Cách đếm "quản trị viên còn lại" |
|---|---|---|
| Bỏ vai trò Quản trị viên của một người | `domain/roles.ts:159` | `otherActiveAdministrators`: đang hoạt động, là thành viên hiện tại |
| Khoá tài khoản | `domain/members.ts:87` | như trên |
| Cho một người thành cựu thành viên | `checkLeave` trong `domain/membership.ts:284` | thành viên hiện tại, đang hoạt động, giữ vai trò (đếm trong bộ nhớ) |
| Đổi gen (nhiều người cùng lúc) | `membership.ts:234` | thêm điều kiện **đã có mật khẩu**; người mới chưa có mật khẩu không tính |
| Xoá vai trò hệ thống | `domain/roles.ts:118` | bị cấm hẳn |

## Lỗ hổng (đã đọc mã)
1. **Định nghĩa không thống nhất.** Ba chỗ đầu coi một quản trị viên được mời mà chưa đặt mật khẩu là "còn một người", chỉ chỗ đổi gen đòi mật khẩu. Hệ thống có thể bị khoá thật (người duy nhất còn lại không đăng nhập được) mà mọi kiểm tra đều cho qua.
2. **Kiểm rồi mới ghi, hai bước.** Hai quản trị viên bị bỏ vai trò cùng lúc (hai tab, hai người, hoặc thao tác chọn nhiều): mỗi lần kiểm đều thấy "còn người kia", cả hai ghi, còn không ai.
3. **Không có chốt ở tầng dữ liệu.** Chỉ mã ứng dụng giữ luật; một lệnh SQL tay, một migration hay `staging:refresh` ghi đè được mà không ai phản đối.

## Đề xuất
1. **Một định nghĩa duy nhất** (`db/roles.ts`): quản trị viên hợp lệ là thành viên có vai trò hệ thống, đang hoạt động (`active = 1`), còn là thành viên hiện tại (`status = 'active'`) và đã có mật khẩu (đăng nhập được). Cả bốn chỗ trên dùng chung đoạn SQL này.
2. **Một chốt chặn nằm trong chính lô ghi.** Mọi lô D1 có thể làm mất quản trị viên (đổi vai trò, khoá, cựu thành viên một người hoặc nhiều người, đổi gen, thao tác chọn nhiều) thêm một câu lệnh cuối: nó chèn vào một bảng nhỏ có ràng buộc `NOT NULL` một giá trị chỉ khác rỗng khi còn ít nhất 1 quản trị viên hợp lệ. Hết quản trị viên thì ràng buộc vỡ và **cả lô được hoàn lại** (lô của D1 là một giao dịch). Vì kiểm ngay trong giao dịch nên lỗi hai người cùng bị bỏ một lúc (lỗ hổng 2) không còn đường nào qua.
3. Giữ các câu báo lỗi dễ hiểu hiện có ("Không thể bỏ vai trò Quản trị viên của người cuối cùng đang giữ nó."): kiểm trước để nói đúng lý do, chốt chặn ở cuối làm lưới an toàn; chốt vỡ thì báo cùng một câu.
4. **Cuốn sổ cứu hộ** (`deploy.md`): nếu một lần ghi tay hay làm mới dữ liệu để hệ thống không còn quản trị viên, lệnh `wrangler d1 execute` nào gán lại vai trò cho ai, kèm cách kiểm lại.
5. **Màn hình**: ở Cài đặt, Vai trò, khi chỉ còn đúng 1 quản trị viên hợp lệ thì hiện một dòng nhắc "Chỉ còn 1 quản trị viên, nên giao thêm một người" (chỉ hiện cho người có `roles.manage`).

## Test
- Định nghĩa: người được mời chưa có mật khẩu không tính; người bị khoá, cựu thành viên không tính.
- Mỗi đường (bỏ vai trò, khoá, cựu một người, cựu nhiều người, đổi gen, xoá vai trò) bị từ chối khi người đó là quản trị viên hợp lệ cuối cùng, và qua khi còn người khác.
- Hai yêu cầu bỏ hai quản trị viên cùng lúc: đúng một cái thành công, cái kia bị hoàn lại.
- Chốt chặn vỡ làm cả lô hoàn lại, không còn dòng nào đổi.

## Không đổi
Quyền, vai trò, màn hình ngoài dòng nhắc ở mục 5, ai được cấp vai trò Quản trị viên (vẫn qua chốt chặn leo thang quyền). Một migration nhỏ tạo bảng chốt (không có dữ liệu thật, bỏ được).

## Cần anh chốt
1. Quản trị viên "hợp lệ" có đòi **đã có mật khẩu** không? Đề xuất có, vì không có mật khẩu thì không đăng nhập được (người mới vào qua thư mời chưa đặt mật khẩu không đỡ được hệ thống).
2. Dòng nhắc "Chỉ còn 1 quản trị viên" ở mục 5: làm hay bỏ? Đề xuất làm.

## Đưa vào (20/11/2026)

Nhánh cũ chưa từng merge. Đưa vào nhánh `feat/ux-ce-cd`, migration `0041_admin_guard` đổi tên thành `0046_admin_guard` (0041 đã bỏ trống trên production). Hai câu hỏi lấy theo đề xuất: quản trị viên hợp lệ phải có mật khẩu; có dòng nhắc "Chỉ còn 1 quản trị viên". Thêm chốt cho đường "xoá hẳn thành viên" (Plan CC, ra đời sau BU).

# Plan CE: UI/UX theo người dùng: biết mình nợ gì, gửi mail và viết tài liệu theo từng bước (yêu cầu 19/11/2026: "cần phải là driven user", "mail cần flow rõ ràng, không đưa toàn bộ thông tin vào 1 màn hình"; ĐÃ DUYỆT 20/11/2026, nhánh `feat/ux-ce-cd` từ `staging`)

## Cách đánh giá

Anh chọn ba nhóm: thành viên thường, người ứng tiền, Ban chủ nhiệm; hai phàn nàn: "không biết mình nợ gì" và "chậm,
phải tải lại". Em đóng vai từng người trên bản local với dữ liệu giống thật: Bảo nợ hai người ứng (Minh Anh 240.000đ,
Quản trị 270.000đ trong 2 khoản, 150.000đ trong đó đã báo chuyển), điện thoại 390 px, laptop 1366×657, CPU chậm 4 lần,
độ trễ mạng 100 ms. Ảnh ở `scratchpad/audit/shots` và `.playwright-mcp/`.

## A. Không biết mình nợ gì (thành viên, đông người nhất)

1. **Tổng nợ tính cả phần đã trả.** Cá nhân ghi "Bạn cần trả 510.000đ", trong đó 150.000đ Bảo đã báo chuyển. Người đã
   trả vẫn thấy mình nợ. Sửa: "Cần trả 360.000đ" và một dòng riêng "Đã báo chuyển, chờ xác nhận 150.000đ".
2. **Không gom theo người nhận tiền.** Thực tế mỗi người chuyển khoản một lần cho mỗi người ứng, còn màn hình bắt trả
   từng khoản. Sửa: nhóm theo người ứng: "Trả cho Minh Anh 240.000đ (1 khoản)", "Trả cho Quản trị 270.000đ (2 khoản)";
   mỗi nhóm một QR gộp (nội dung chuyển khoản ghi số các khoản) và một nút "Đã chuyển" báo cho cả nhóm. Người ứng vẫn
   xác nhận từng phần như bây giờ.
3. **Menu Thu/Chi không cho thấy nợ.** Bảo bấm Thu/Chi thì ra "Tạo khoản: Cần tài khoản ngân hàng để tạo khoản", vì
   Thu/Chi chỉ liệt kê khoản mình tạo. Sửa: Thu/Chi luôn có "Tôi cần trả" (mở sẵn khi đang nợ) bên cạnh "Khoản tôi tạo".
4. **"Quá hạn 9 ngày" không nói hạn là ngày nào.** Sửa: "Hạn 15/11, đã quá 4 ngày", tính theo đúng cấu hình nhắc nợ.
5. **Người ứng không thấy việc của mình trong danh sách.** Dòng khoản ghi "Còn 4 người chưa thanh toán" mà không nói
   "1 người chờ bạn xác nhận". Sửa: đưa việc chờ mình lên đầu dòng, đậm hơn số người chưa trả.

Phần tốt, giữ nguyên: người ứng nhận báo ngay khi có người chuyển (0,3 giây), hộp thoại khoản gom người theo trạng
thái, Duyệt của Ban chủ nhiệm ghi rõ việc cần làm.

## B. Chậm, phải tải lại

- Ở local: bấm menu chuyển màn 150 ms, F5 1 đến 2,6 giây, màn người kia tự cập nhật sau 0,3 giây. Phần code chạy đúng;
  chậm thật phải đo trên staging (độ trễ D1, Worker khởi động nguội, mạng di động).
- **Lỗi đã xác nhận:** phiên hết hạn (đổi mật khẩu trên máy khác, bị khoá, thành cựu thành viên) không đăng xuất; màn
  đứng với dữ liệu cũ hoặc trống cho tới khi F5. Rất có thể là một phần của "phải tải lại". Sửa: xử lý chung một lần ở
  React Query, đưa về đăng nhập rồi trở lại đúng trang.
- Đo trên staging: mở app từ nền trên điện thoại (kênh live bị ngắt), lần mở đầu sau một lúc không ai dùng, từng màn
  của ba vai. Cần một tài khoản thử trên staging (em tạo bằng SQL nếu anh cho phép).

## C. Gửi mail: từng bước thật, mỗi bước một màn

Hiện tại: trang đợt gửi dài 1.524 px (hơn 2 màn laptop), 19 nút cùng lúc; ba "bước" trên đầu chỉ là mốc cuộn tới
trong cùng một trang; mail hiện hai lần cạnh nhau (bản sửa và bản xem trước); thẻ mẫu hiện mã thô có `##` và `{{ }}`.

Đề xuất (theo kiểu Tạo khoản đã làm ở Plan BD): bước nằm trong địa chỉ (`?step=2`) để Back lùi một bước, nút
Quay lại và Tiếp ở thanh dưới, bước chưa xong thì không nhảy qua được.

1. **Mẫu:** chọn từ thẻ có hình mail thật thu nhỏ, đặt tên đợt.
2. **Người nhận:** chỉ dán, CSV hoặc Google Sheet; kết quả: bao nhiêu địa chỉ hợp lệ, dòng nào bị bỏ và vì sao, các cột
   dùng làm biến.
3. **Nội dung:** tiêu đề và mail sửa ngay trên hình mail (một bản, không lặp), các cột là chip bấm để chèn; khung mail
   (màu, dòng đầu, chữ ký) gập lại, mở khi cần.
4. **Xem lại:** mail của từng người nhận ở cỡ máy tính và điện thoại, danh sách điều cần sửa, Gửi thử cho tôi.
5. **Gửi:** Gửi ngay hoặc Hẹn giờ. Đã gửi thì đợt mở ra màn tiến độ (đã gửi, lỗi, gửi lại người lỗi), không còn bộ soạn.

## D. Tài liệu: viết trước, thông tin và quyền sau

Hiện tại tiêu đề, nhóm, tóm tắt, nội dung, link, ghim, quyền sửa và quyền đọc chung một form; ô soạn chỉ còn khoảng
250 px trên laptop.

- **Tạo mới hai bước:** (1) Viết: tiêu đề và nội dung chiếm cả màn, soạn bên trái, xem trước bên phải; (2) Thông tin và
  quyền: nhóm, tóm tắt, link biểu mẫu, ai đọc, ai sửa, ghim; rồi Tạo tài liệu.
- **Sửa sau này:** mở thẳng phần Viết; Thông tin và quyền là một ngăn riêng (nút ở thanh trên).
- Thanh công cụ dính khi cuộn, ẩn menu dưới khi soạn trên điện thoại, nháp lưu trên máy để không mất khi lỡ đóng tab.

## Thứ tự

1. Lỗi phiên hết hạn (nhỏ, ảnh hưởng mọi người).
2. A, phần tiền của thành viên (đông người nhất, đúng hai phàn nàn).
3. C, Gửi mail từng bước.
4. D, Tài liệu.
5. B, đo staging, sửa theo số đo.

Mỗi mục một commit, có e2e cho luồng mới (đếm số bước, không cuộn ngang, axe), ảnh trước và sau để anh so; lên staging
cho anh và vài thành viên dùng thử trước khi lên production.

## Đã làm (20/11/2026, nhánh `feat/ux-ce-cd`)

1. Phiên hết hạn: mọi lỗi phiên từ bất kỳ màn nào đều đăng xuất một lần và đưa về đúng trang sau khi đăng nhập lại
   (`lib/session-lost.ts`). e2e: đổi mật khẩu nơi khác, bị khoá khi đang dùng.
2. A, tiền: Cá nhân tách "cần chuyển" và "đã báo chuyển"; gom theo người ứng, một QR và một "Đã chuyển" cho cả nhóm;
   ngày hạn và "quá N ngày" tính từ hạn, mail nhắc nợ và Thống kê tính cùng cách (`dueOf`); Thu/Chi có "Tôi cần trả"
   và không đẩy người đang nợ sang form tạo khoản; người ứng thấy "N người chờ bạn xác nhận". e2e 4 test.
3. C, Gửi mail: 5 bước, mỗi bước một màn (`?step=`), Quay lại và Tiếp, bước chưa xong không nhảy qua; hộp tạo đợt là
   bước Mẫu và mở ra bước Người nhận; đổi mẫu ở bước 1 (server nhớ mẫu mới); thẻ mẫu cũ hiện chữ, không hiện mã. e2e 8 test.
4. D, Tài liệu: tạo mới hai bước (Viết, Thông tin và quyền), sửa có hai thẻ; thanh công cụ dính; điện thoại ẩn menu
   dưới; nháp lưu trên máy và mời mở lại. e2e 9 test.
5. B, tốc độ: đo trên staging (điện thoại, 4G, CPU chậm 4 lần): F5 1,2 đến 2,5 giây, bấm menu 0,1 giây, màn người khác
   tự cập nhật sau 0,1 đến 1,7 giây. Nguyên nhân "phải tải lại" đã thấy là lỗi phiên (mục 1).

## Đã chốt (20/11/2026, anh duyệt cả plan; lấy theo đề xuất)

- Gộp trả theo người ứng: có. Mail: 5 bước. Tài khoản thử staging: dùng `t-member`, `t-other`, `t-admin` có sẵn, khoá lại sau khi đo.

## Câu hỏi lúc đó

1. Gộp trả theo người ứng (A2): một QR và một nút "Đã chuyển" cho nhiều khoản của cùng một người, được không?
2. Gửi mail 5 bước như trên, hay gộp Xem lại và Gửi thành một bước?
3. Cho em tạo một tài khoản thử trên staging để đo tốc độ thật không?

# Plan CD: Nhãn Gen theo từng gen đã ở (yêu cầu 19/11/2026: "ai vào từ Gen 5 và vẫn ở lại Gen 6 thì có 2 tag 5 và 6"; ĐÃ DUYỆT 20/11/2026, cùng nhánh `feat/ux-ce-cd`)

## Hiện trạng

- Mỗi thành viên chỉ có **một** gen: gen lúc vào (`members.gen_id`). Ai vào Gen 5 rồi ở lại Gen 6 vẫn chỉ mang nhãn
  "Gen 5"; lọc "Gen 6" không ra họ. Không bảng nào ghi một người đã ở những gen nào.
- Gen đầu tiên mặc định tên "Gen hiện tại", nên mọi người mang nhãn "Gen hiện tại" và Cài đặt → Thành viên ghi
  "7 người, Gen hiện tại là gen hiện tại" (thấy trên bản local hôm nay).
- Nhãn gen hiện ở: Cài đặt → Thành viên (bảng, danh sách điện thoại, lọc "Mọi gen"), hồ sơ, Cài đặt tài khoản →
  Hồ sơ, Gen & bàn giao (đổi gen), báo cáo sự kiện, người đã đọc thông báo, bảng Thống kê, các file CSV xuất ra.

## Thiết kế

- **Bảng `member_gens (member_id, gen_id)`** (migration 0045, chỉ thêm bảng): mỗi dòng là "người này đã ở gen này".
  Xoá thành viên thì dòng của họ xoá theo (CASCADE), và màn Xoá hẳn liệt kê nó trước như các bảng khác.
- **Ai được thêm dòng, lúc nào:**
  - Vào CLB (thêm tay, CSV, người mới trong bước đổi gen): dòng của gen hiện tại.
  - **Đổi gen:** mọi người **ở lại** được thêm dòng gen mới, trong cùng `db.batch` của bước đổi gen. Người rời
    giữ đến gen cũ.
  - Cựu thành viên quay lại: thêm dòng gen hiện tại (đã có thì thôi). Nếu ai đó ở Gen 4, nghỉ, rồi quay lại Gen 6
    thì nhãn là 4 và 6, không có 5: một bảng ghi được, còn khoảng "từ gen vào tới gen rời" thì không.
  - Rời CLB: không đổi gì, họ giữ các gen đã ở.
- **Điền dữ liệu cũ** (trong migration): mỗi người nhận mọi gen từ gen lúc vào tới gen cuối họ còn ở. Người còn
  hoạt động thì tới gen hiện tại. Người đã rời thì tới gen cuối cùng được tạo **trước** lúc họ rời
  (`generations.created_at < left_at`). Người rời trong bước đổi gen có `left_at` trùng giây gen mới được tạo, nên
  dừng ở gen cũ. Test trên SQLite thật với đủ các trường hợp.
- **Hiển thị:** chữ "Gen" một lần, rồi mỗi gen một nhãn nhỏ theo thứ tự: `Gen [5] [6]`. Gen hiện tại màu brand,
  gen cũ màu xám. Tên gen có số ("Gen 5", "Khoá 5", "K5") thì nhãn chỉ ghi số; tên không có số ("Gen hiện tại")
  thì ghi nguyên tên. Trình đọc màn hình nghe "Gen 5, Gen 6". Hàm thuần `genChips` có unit test. Dùng chung một
  component `GenChips` ở mọi chỗ kể trên. File CSV ghi `Gen 5, Gen 6` trong một ô.
- **Lọc "Mọi gen"** đổi nghĩa thành "đã ở gen X": chọn Gen 6 thì ra cả người vào từ Gen 5 mà còn ở Gen 6.
- **Gen & bàn giao:** mỗi gen ghi "N người, M người mới" thay vì chỉ đếm người vào gen đó.
- **Dữ liệu gửi xuống:** `Member.genIds` (theo thứ tự) và `AppData.generations` (id, tên, có phải gen hiện tại),
  để không lặp lại tên gen trên từng thành viên. `genId` và `genName` (gen lúc vào) giữ nguyên cho chỗ đang đọc.
- Bỏ câu "Gen hiện tại là gen hiện tại": dòng đó ghi "7 người, đang ở {tên gen}" khi tên khác "Gen hiện tại".

## Không làm

- Không đổi quyền: gen vẫn chỉ để nhóm và lọc, không cấp hay giới hạn gì (như Ban).
- Không có gì công khai: trang công khai không đọc `member_gens`.

## Kiểm thử

- API (SQLite thật): điền dữ liệu cũ (còn ở, rời giữa gen, rời lúc đổi gen, chỉ một gen), đổi gen thêm dòng cho
  người ở lại và không thêm cho người rời, quay lại không lặp dòng, xoá hẳn xoá theo.
- Frontend: `genChips` (tên có số, không có số, nhiều gen, gen hiện tại), lọc theo gen.
- e2e: đổi gen rồi thấy `Gen [1] [2]` ở người ở lại và chỉ `[1]` ở người rời, lọc Gen 2. Quét axe và tràn ngang
  ở 390 và 1280 px, sáng và tối.

## Đã làm (20/11/2026)

Đúng như thiết kế trên: bảng `member_gens` (migration 0045, điền dữ liệu cũ), `Member.genIds`, `AppData.generations`,
`GenChips` ở Thành viên, hồ sơ, Cài đặt tài khoản, điểm danh, người đã đọc và file CSV; lọc "đã ở gen"; quản trị viên
sửa tay trong "Sửa tên và email"; Gen & bàn giao ghi "N người, M người mới". Test API trên SQLite thật (7), e2e (3).

## Đã chốt (20/11/2026, theo đề xuất)

- Nhãn chỉ ghi số. Quản trị viên sửa tay được gen của một người. Cùng nhánh với Plan CE, từ `staging` sau khi PR #17 đã merge.

## Câu hỏi lúc đó

1. Nhãn chỉ ghi số (`Gen [5] [6]`) hay ghi đủ tên (`[Gen 5] [Gen 6]`)? Em đề xuất chỉ ghi số cho gọn.
2. Quản trị viên có cần **sửa tay** danh sách gen của một người (ví dụ dữ liệu cũ nhập từ Sheet sai) không? Nếu có,
   em thêm ô chọn gen vào hộp "Sửa tên và email". Em đề xuất có, vì dữ liệu cũ chỉ đoán được từ ngày rời.
3. Làm trên nhánh mới từ `staging` sau khi PR #17 được merge, hay chồng lên PR #17 luôn?

# Plan CC: Refactor các module chưa hoàn thiện theo modern-web-guidance (yêu cầu 19/11/2026 qua /goal "lên plan và hoàn thiện đi", sau khi rà Plan CB còn thiếu gì; anh giao làm liền một mạch; nhánh `refactor/modules-cc` từ `staging`; ĐÃ LÀM 19/11/2026, chờ anh duyệt PR)

## Vì sao

Plan CB mới xoá code chết và sửa vài màn; chưa tách các file quá lớn, chưa có thước đo chung, và chưa đem skill
modern-web-guidance đi qua từng module (chỉ `legacy-scan`, vốn chỉ dò khoảng 20% số hướng dẫn).

## Phần 1: ESLint

- `eslint.config.js` (flat config): `typescript-eslint` gợi ý, `eslint-plugin-react-hooks` (rules-of-hooks là lỗi,
  exhaustive-deps là cảnh báo). Sửa mọi lỗi; cảnh báo nào giữ lại thì có lý do ghi ngay chỗ đó.
- `npm run lint`; thêm vào CI (`ci.yml`). `AGENTS.md` bỏ câu "chưa có linter".

## Phần 2: Thành viên (Cài đặt → Thành viên)

- Tra skill cho bảng dữ liệu, form, kiểm tra lỗi khi nhập, thao tác hàng loạt; sửa theo những gì chưa đạt.
- Tách `MembersPanel.tsx` (596 dòng): thanh lọc, bảng máy tính, danh sách điện thoại, nút thao tác mỗi hàng thành file
  riêng; logic thuần ở `member-table.ts` như hiện có. Không đổi hành vi; e2e và quét axe giữ xanh.

## Phần 3: Hộp thoại dùng `<dialog>` của trình duyệt

- Theo hướng dẫn `dialog` của skill: `showModal()` cho sẵn trang phía sau trơ, focus ở trong, Esc, trả focus về nút mở,
  nên không tự viết bẫy focus hay `role="dialog"`.
- Component chung `Modal` (native `<dialog>`, `closedby`, nền mờ bằng `::backdrop`); hộp xác nhận (`confirm.tsx`) và
  các hộp thoại dùng chung chuyển sang nó trước.
- Toast lên top layer (popover) để không bị hộp thoại native che mất.
- 32 chỗ đang dùng `useModal`: chuyển những chỗ đơn giản trong đợt này; chỗ còn lại ghi danh sách, chuyển dần, `useModal`
  giữ cho tới khi hết người dùng.

## Phần 4: Gửi mail và Bài viết

- Tách thanh công cụ Markdown của trình soạn bài viết thành `MarkdownToolbar` dùng chung; trình soạn tài liệu dùng luôn
  (in đậm, tiêu đề, danh sách, liên kết, bảng; Ctrl+Z vẫn hoạt động).
- Tách `CampaignPage.tsx` (549 dòng): thanh dưới, hộp hẹn giờ, tiến độ, xem trước thành file riêng.

## Phần 5: Xoá hẳn thành viên (anh yêu cầu thêm 19/11/2026)

- Chỉ người chưa có lịch sử (thêm nhầm, trùng, tài khoản thử); người đã có khoản, bài viết, công việc… bị từ chối
  kèm danh sách thứ đang giữ và gợi ý rời CLB. Bảng nào xoá dây chuyền theo thì liệt kê trước khi xoá.
- Quyền `members.delete` chỉ quản trị viên; không tự xoá, không xoá quản trị viên cuối; gõ lại email; ghi nhật ký.
- Test API trên SQLite thật (kể cả khoá ngoại chặn thứ chưa liệt kê) và e2e (xoá được, bị chặn, server từ chối).

## Kiểm tra và lên

Mỗi phần một commit: `tsc -b`, `npm run lint`, test, `npm run build && npm run e2e` (quét axe và tràn ngang mọi màn).
PR vào `staging`, deploy staging bằng tay (Actions chưa chạy). Không đụng production.

## Đã làm (19/11/2026)

- **ESLint:** `npm run lint` 0 lỗi, 31 cảnh báo (trần `--max-warnings 31`, chỉ được giảm); có trong CI. 9 chỗ tắt
  `exhaustive-deps` có lý do ghi ngay dòng đó.
- **Thành viên:** `MembersPanel.tsx` 596 → 338 dòng (lọc, form, thao tác, xoá thành file riêng). Form chỉ báo lỗi sau
  khi đã chạm vào ô, lỗi nằm dưới ô (`aria-invalid`, `aria-describedby`), gửi thì nhảy tới ô sai đầu tiên. Sửa tên
  và email là hộp thoại riêng.
- **`<dialog>`:** `components/ui/Modal`; hộp xác nhận và 9 hộp thoại lá đã chuyển; toast là popover nên nổi trên
  hộp thoại. Còn 25 file dùng `useModal`, chuyển dần từ lá vào trong (danh sách ở `.agents/rules/ui-conventions.md`).
- **Bài viết và tài liệu:** `MarkdownToolbar` dùng chung, trình soạn tài liệu có đủ công cụ, Ctrl+B, Ctrl+I, Ctrl+Z.
  Sửa luôn lỗi cũ: bấm Tiêu đề hay Danh sách trên dòng trống thì ký hiệu bị bôi đen và chữ gõ tiếp đè mất nó.
  `CampaignPage.tsx` 549 → 431 dòng (`CampaignParts.tsx`).
- **Xoá hẳn thành viên:** `checkMemberDeletion`, `deleteMember` (169 action), quyền `members.delete` chỉ quản trị viên.
- **Kiểm:** `tsc -b`, lint, frontend 523, API 850 (10 test mới cho xoá), tools, ngân sách kích thước; e2e 49 test
  (thêm 6 cho Thành viên và xoá, 1 cho thanh công cụ tài liệu; quét axe và tràn ngang cả hộp thoại mới, 390 và 1280 px,
  sáng và tối).

# Plan CB: Dọn codebase, nhánh và CI/CD, người mới, modern-web-guidance, UI/UX và hiệu năng (yêu cầu 16/11/2026 qua /goal; anh giao làm liền một mạch, nên kế hoạch ghi lại ở đây để soát chứ không dừng chờ duyệt; nhánh `chore/platform-refactor`, gộp sẵn `fix/mail-plan-ca` và `feat/ui-taste-pass`)

## Phát hiện trước khi làm

- `main` không có gì mới từ `1bc0cc6`. Hai nhánh chờ (`fix/mail-plan-ca`, `feat/ui-taste-pass`) được gộp vào nhánh làm việc; xung đột lấy quyết định sau của `main` (Duyệt, Thu/Chi), giữ cột ẩn khi giống nhau của taste pass ở dòng gọn của `main`.
- **GitHub Actions chưa từng chạy**: cả 270 lần từ 25/09/2026 đều `startup_failure` ("BuildFailed"), kể cả `ci.yml` đơn giản nhất. Đây là lỗi tài khoản (billing hoặc Actions cho repo private), code không sửa được. Anh cần mở Settings → Billing của tài khoản `ndlxiv`. Phương án không cần Actions: Cloudflare Workers Builds nối thẳng repo.

## Việc làm

1. **Skill:** chép `skills/modern-web-guidance` (Apache-2.0, bản v1.0.0, 10/11/2026) vào `.agents/skills/`, kèm LICENSE; dùng nó (`legacy-scan`, `search`, `retrieve`) cho phần UI.
2. **Code chết:** `knip` tìm file, export, dependency không dùng; xoá những gì chắc chắn chết (đọc từng chỗ trước khi xoá, giữ những gì test hoặc công cụ dùng).
3. **Nhánh và CI/CD:** `staging` là nhánh của staging, `main` của production. `ci.yml` chạy kiểm tra và e2e cho PR và hai nhánh; `deploy.yml` tự migrate rồi deploy khi có push vào `staging` hoặc `main`, production chỉ nhận đúng code đang ở `staging` (so cây thư mục), ghi bookmark Time Travel trước migration. Cần secret `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` (anh đặt).
4. **Người mới:** `CONTRIBUTING.md` (quyền, cài đặt, luồng nhánh, quy tắc), mẫu PR, CODEOWNERS, `.nvmrc`, `.editorconfig`; luật bảo vệ nhánh thử bật qua API, nếu gói tài khoản không cho thì ghi cách bật.
5. **UI/UX và hiệu năng:** đo trước (thời gian API, kích thước chunk), rồi sửa Thành viên, Tài liệu và trình soạn, Gửi mail theo modern-web-guidance; e2e và quét axe giữ xanh.
6. Lên staging, push nhánh, mở PR vào `staging`. Không tự lên production.

# Plan CA: Hoàn thiện gửi mail và thêm e2e (yêu cầu 05/11/2026; anh duyệt hướng đi và làm trên nhánh mới từ `main`, nhánh `fix/mail-plan-ca`; 06/11/2026 anh bỏ link huỷ nhận vì CLB không gửi mail quảng cáo, thêm hẹn giờ gửi và duyệt để code; XONG phần 0 đến 4 và 6, phần 5 chờ mật khẩu SMTP trên staging)

## Vì sao

Phân tích ngày 05/11/2026 chạy app thật ở local (không có tài khoản mail, không mail nào đi ra ngoài). Hàng đợi không gửi trùng khi chạy đồng thời, tạm dừng và hạn mức đúng, HTML được làm sạch. Nhưng tái hiện được 2 lỗi logic và nhiều chỗ làm người gửi hiểu sai, và repo chưa có e2e nào.

## Phần 0: Lỗi CRLF

Repo không có `.gitattributes`, máy Windows dùng `autocrlf=true`. Hậu quả: `bill-modal.test.ts` đỏ trên Windows, và build từ checkout CRLF cho mã băm CSP sai (trình duyệt băm sau khi đổi về LF), nên script theme bị chặn và chế độ tối không bật khi tải trang. Production và staging hiện không dính, nhưng deploy từ `D:\Repo\hbac` sẽ dính.

- Thêm `.gitattributes` (`* text=auto eol=lf`, ảnh và font là binary).
- `frontend/scripts/patch-csp.mjs` đổi `dist/index.html` về LF trước khi băm, kèm test, để checkout CRLF cũ cũng build đúng.

## Phần 1: Các lỗi có hại nhất

| # | Sửa | Chỗ sửa |
|---|---|---|
| 1 | "Gửi lại N người lỗi" trên đợt tạm dừng chỉ đưa đúng người lỗi vào hàng, người đang giữ vẫn giữ (đúng quy tắc Plan BW). Toast nói rõ cần bấm Gửi tiếp, số trên nút Gửi tiếp cộng thêm họ | `retryCampaign`, `CampaignPage.tsx` |
| 2 | Không còn ai để gửi thì đợt thành xong, không về "Đang gửi". Job 5 phút tự gỡ đợt đang kẹt, kể cả dữ liệu cũ. Ẩn "Gửi tiếp" khi không còn ai | `sendCampaign`, `drainQueue`, `MailPage.tsx` |
| 3 | Nhãn lấy từ số liệu, không thêm trạng thái mới trong DB: gửi hỏng hết là "Gửi lỗi" (đỏ), có lỗi một phần là "Xong, N lỗi" (vàng). Nút chính thành "Gửi lại N lỗi", thêm lọc "Có lỗi" | `campaign-list.ts`, `MailPage.tsx`, `CampaignPage.tsx` |
| 4 | Giữ báo cáo dòng bị loại và chỗ đổi cột email ở thẻ một dòng sau khi nạp; toast ghi "Đã nạp 3, bỏ qua 2" | `CampaignRecipients.tsx` |
| 5 | Bảng người nhận mở ngay sau khi gửi; toast đúng theo trạng thái thật | `CampaignRecipients.tsx`, `CampaignPage.tsx` |
| 6 | Chưa cấu hình email thì chặn gửi: `CampaignDetail` mang `mailProblem`, thêm check chặn, server cũng từ chối, `/mail` có cảnh báo (kèm link cho người có `settings.manage`, người khác được bảo nhờ quản trị viên) | `campaigns.ts`, `campaign-checks.ts`, `MailPage.tsx` |

Mỗi lỗi có test tái hiện trước, đỏ rồi mới sửa.

## Phần 2: Bộ e2e trong repo

- Workspace `e2e/` dùng `@playwright/test` và `@axe-core/playwright`, thêm một job CI: tự migrate D1 local, seed tài khoản thử, chạy `wrangler dev --test-scheduled`, gọi cron qua `/__scheduled`.
- `MAIL_PROVIDER = 'log'` nhận thêm địa chỉ giả lập, chỉ khi `ENVIRONMENT = development`: `fail+…@` trả lỗi thường, `quota+…@` trả lỗi quota. Có test giữ rằng production và staging bỏ qua hoàn toàn nhánh này.
- Kịch bản: gửi trọn đợt nhiều vòng; bấm Gửi đua với cron không ai nhận trùng; tạm dừng rồi gửi tiếp; 5 lỗi liên tiếp tự dừng; gửi lại (cả bảng và theo người chọn); không còn ai để gửi; quota giữ hàng đợi rồi tự gửi tiếp; dừng đúng hạn mức; thiếu cấu hình; danh sách có dòng hỏng; ô trống; nội dung độc hại; Sửa nhanh giữ biến; form xác nhận (Sheet giả qua `GOOGLE_API_BASE`).
- Quét axe và tràn ngang các màn hình ở 390 và 1280 px, cả sáng và tối, kể cả hộp thoại chính (lần phân tích chưa mở hộp thoại).

## Phần 3: Lỗi còn lại và form

- **Ô trống:** lúc nạp danh sách đếm số ô trống từng cột, lưu ở `mail_campaigns.blank_counts`. Check dạng nhắc, không chặn: "3 người trống {{Họ tên}}, mail sẽ thành 'Xin chào ,'".
- **Sửa nội dung sau khi tạm dừng:** thêm thao tác "Sửa nội dung cho N người chưa nhận": tạo đợt nháp mới chỉ với người chưa nhận, chuyển hẳn họ khỏi đợt cũ và cho đợt cũ thành xong trong một batch, nên không ai bị gửi hai lần. Nhân bản thường thì nói rõ có cả M người đã nhận.
- **Hạn mức tính đúng:** đếm tại `openMailSession` (cửa duy nhất mọi mail đi qua), ghi vào bảng `mail_sent_hours` theo giờ lúc đóng phiên. Xoá đợt không còn trả lại hạn mức, mail khoản, OTP, mời và mail thử đều được tính. Mail khoản và OTP vẫn không bị chặn, chỉ đợt gửi dừng sớm hơn. Đổi chữ "Hôm nay" thành "Trong 24 giờ qua".
- **Địa chỉ:** `isEmailAddress` chặt hơn (không `..`, không dấu chấm cuối, đuôi từ 2 chữ cái; dùng chung nên chạy lại test thành viên). Cảnh báo lỗi gõ hay gặp (`gmail.con`), không chặn. Không làm xử lý thư trả về; màn hình nói rõ "Đã gửi" nghĩa là máy chủ mail đã nhận.
- **Unicode:** đổi về NFC ở tên cột, giá trị và tên biến.
- **Form tự động:** câu trả lời vượt giới hạn ngày được giữ lại và gửi dần những ngày sau thay vì mất hẳn; thẻ form hiện số đang chờ và số địa chỉ hỏng; thêm chỗ xem và gửi lại mail form bị lỗi (thêm action, quyền `mail.campaigns`).

Migration 0044 chỉ thêm bảng và cột, không rebuild, gồm `blank_counts`, `mail_sent_hours` và `scheduled_at` (phần 4).

## Phần 4: Hẹn giờ gửi (anh yêu cầu thêm 06/11/2026)

Làm theo cách hẹn giờ bài viết (Plan Z): đợt hẹn giờ vẫn là `draft`, có thêm `scheduled_at`, nên không phải rebuild bảng để thêm trạng thái.

- **Dữ liệu:** `mail_campaigns.scheduled_at` (giờ Việt Nam, `YYYY-MM-DD HH:MM:SS`), index riêng chỉ trên các dòng có hẹn để job 5 phút gần như không tốn gì khi không có hẹn. Nằm trong migration 0044.
- **API:** `scheduleCampaign(id, at)` và `unscheduleCampaign(id)`, quyền `mail.campaigns`. Giờ hẹn phải ở tương lai và không quá 60 ngày, cùng các điều kiện như Gửi (có tiêu đề, nội dung, người nhận, email đã cấu hình).
- **Đến giờ:** đầu mỗi lần `mailTick` chuyển các đợt đến hạn sang gửi trong một batch, dùng cùng một mốc giờ cho mọi câu lệnh; sau đó hàng đợi gửi như thường. Trễ nhiều nhất khoảng 5 phút. Hạn mức, quota và 5 lỗi liên tiếp xử lý như đợt gửi tay.
- **Đến giờ mà email chưa cấu hình:** đợt thành tạm dừng kèm lý do và báo người tạo trong app, không im lặng mất.
- **Khi đang hẹn:** khoá sửa nội dung và danh sách (server cũng từ chối), muốn sửa thì Huỷ hẹn; vẫn xem trước và gửi thử được; "Gửi ngay" bỏ hẹn và gửi luôn; nhân bản không mang theo giờ hẹn.
- **Màn hình:** trang đợt gửi có "Hẹn giờ" cạnh Gửi, hộp chọn ngày giờ (giờ Việt Nam, bước 5 phút), đợt đã hẹn hiện giờ gửi với Huỷ hẹn và Gửi ngay; danh sách có nhãn và bộ lọc "Hẹn giờ".
- **Test:** hàm thuần cho kiểm tra giờ; test API cho đến hạn, chưa đến hạn, huỷ hẹn, sửa khi đang hẹn, hai lần job cùng lúc không gửi trùng; thêm kịch bản e2e.

## Phần 5: Thử thật trên staging, đo rồi mới quyết

Cần anh nhập mật khẩu SMTP ở Cài đặt → Email trên staging và **dùng Gmail thử**, vì 100 đến 300 mail sẽ ăn vào hạn mức ngày của tài khoản gửi.

- Đo vòng đầu 20 mail có xong trong giới hạn chạy nền không, và CPU của cron (`wrangler tail`).
- Vì trạng thái "đã gửi" ghi sau mỗi 5 mail, Worker bị ngắt có thể làm tối đa 5 người nhận lại. Thêm hạn giờ cho vòng chạy nền để trả phần còn lại về hàng đợi. Giảm `ROUND`, ghi sau từng mail hay đổi gói chỉ quyết sau khi có số đo.
- Soát hiển thị trên Gmail, Outlook và điện thoại; kiểm tra tiếng Việt trong tiêu đề và các link.

## Phần 6: Chỉnh UI

- **Hộp xác nhận gửi:** hiện tiêu đề đã điền của người đầu tiên, địa chỉ gửi đi và thời gian dự kiến; bỏ "phần còn lại" khi không còn ai. Xem trước có dòng "Từ:".
- **Đợt đã gửi:** bỏ trình soạn và tab "Soạn", chỉ còn tiến độ, bảng người nhận và xem trước.
- **Gửi mail:** bỏ hình thu nhỏ giống nhau trên mọi dòng; "Trống" đổi thành "Khung CLB"; nút trên điện thoại có chữ hoặc rõ nghĩa hơn.
- **Thu/Chi:** hàng lọc không bị ô tìm kiếm che ở 1280 px.
- **Cá nhân:** thu gọn thông báo trống để "Chưa thanh toán cho bạn" lên trên; bỏ nút "Tạo khoản" thứ hai.
- **Tạo khoản:** còn một chỉ báo tiến độ; thanh dưới không che bước đang mở ở chiều cao 800 px.
- **Sự kiện:** lọc bằng `FilterPills` theo quy ước.
- **Nút tài khoản:** sửa tên cho trình đọc màn hình (lỗi axe duy nhất, lặp trên mọi màn hình thành viên ở máy tính).
- **Cài đặt → Email:** dòng hạn mức không gãy chữ.

## Thứ tự và cách lên

Làm theo phần 0 đến 6, mỗi phần là các commit riêng. Lên staging trước, anh thử rồi mới quyết định lên production. Migration 0044 chạy trên staging trước. Cập nhật `AGENTS.md`, `STATUS.md` và các rule khi xong; ghi vào `docs/decisions.md` rằng không có link huỷ nhận vì CLB không gửi mail quảng cáo (quyết định 06/11/2026).

**Không làm:** link huỷ nhận (ranh giới công khai giữ nguyên, không thêm route hay đường ghi công khai nào). **Không làm đợt này:** thống kê mở mail, xử lý thư trả về.

# Plan BZ: Trả tiền trên điện thoại và các sửa UI từ phân tích (yêu cầu 05/11/2026: "fix UI và phần deeplink qr đi đã"; hệ thống nội bộ nên tạm gác trang chính sách công khai; nhánh `fix/ui-qr`; XONG, lên production 05/11/2026)

**Mở app ngân hàng và lưu QR.** Điện thoại không quét được mã trên chính màn hình của nó. Hộp chuyển tiền thêm: mở app qua deeplink của [VietQR](https://www.vietqr.io/danh-sach-api/deeplink-app-ngan-hang) (`dl.vietqr.io/pay`), ưu tiên app dùng lần trước rồi đến ngân hàng của chính người đó; đánh dấu 5 app tự điền được (MB, VietinBank, BIDV, OCB, ACB), các app khác chỉ mở và có sẵn thông tin để sao chép; lưu QR thành PNG. Áp dụng cho cả hoàn tiền từ quỹ. Danh sách app viết sẵn trong code, không gọi API ngoài lúc chạy.

**Sửa UI:** người ứng không có tài khoản thì báo rõ thay vì ảnh vỡ; dải trắng trên đỉnh hộp thoại (do `space-y` đẩy margin); hộp chuyển tiền đủ rộng trên điện thoại; nút ở Cá nhân ghi "Tạo khoản"; Duyệt bỏ nhãn "Thu từ thành viên" lặp ở mọi dòng; Tạo khoản mở thẳng bước Khoản chi; Công việc trên điện thoại gom cách xem vào hàng đầu, "Thêm việc" chỉ còn dấu +; Thống kê ghi rõ phạm vi của hai số công nợ.

**Không làm đợt này:** trang chính sách, onboarding, gộp khoản theo người ứng, thông báo đẩy, Ctrl+K. Giữ mặc định Bảng ở Công việc: đọc code thấy trên điện thoại bảng đã là một cột một lúc, nên đề xuất đổi mặc định trong phân tích không còn cần.

**Cần thử trên điện thoại thật:** deeplink mở app, app tự điền đúng, lưu ảnh.

# Plan BY: Thao tác, bộ lọc và Cài đặt theo nghiên cứu UI/UX (yêu cầu 05/11/2026, anh bảo nghiên cứu, chọn phương án tối ưu, code trên nhánh `fix/page-bar`, lên staging và test; XONG, lên production 05/11/2026)

## Nguồn và điều rút ra

| Nguồn | Điều em dùng |
|---|---|
| [NN/g, Bottom Sheets](https://www.nngroup.com/articles/bottom-sheet/) | Sheet cho chi tiết và thao tác ngắn theo ngữ cảnh, không cho nội dung dài. Phải có nút Đóng nhìn thấy được, nút Back phải đóng sheet, không chồng sheet. Bác bỏ lập luận "đáy màn hình dễ với hơn", nên em không dùng lý do đó |
| [Apple HIG, Action sheets](https://developer.apple.com/design/human-interface-guidelines/action-sheets) | Tiêu đề nói rõ đang chọn gì, danh sách ngắn, thao tác nguy hiểm màu đỏ, luôn có đường thoát. Nội dung trang không tải được, em dựa vào kiến thức sẵn có về HIG |
| [Baymard, Applied filters](https://baymard.com/blog/how-to-design-applied-filters) | Trên điện thoại phải thấy được bộ lọc đang áp dụng và bỏ được ngay, không bắt mở lại giao diện lọc |
| [Nuxeo](https://doc.nuxeo.com/n/jA9), [Infor](https://design.infor.com/?p=13193) | Modal không thay được trang, modal không nên mở modal khác, tránh điều hướng sâu trong dialog |
| [Material 2 FAB](https://m2.material.io/develop/ios/components/fabs), [MUI Speed Dial](https://mui.com/material-ui/react-speed-dial.md) | Nút nổi cho thao tác chính; mở menu khi có nhiều thao tác ngang nhau, 3 đến 6 mục |
| [SearchEngineWatch về nghiên cứu NN/g](https://searchenginewatch.com/?p=1748), [Smart Insights](https://www.smartinsights.com/digital-marketing-strategy/are-hamburger-menus-hidden-navigation-good-for-ux/) | Menu ẩn làm giảm khả năng khám phá; thanh tab cho màn chính, menu cho màn phụ. Có số liệu từ blog, chỉ coi là định hướng |
| [saasui.design](https://saasui.design/blog/saas-data-table-ux-patterns), [lollypop](https://lollypop.design/blog/2026/march/the-ultimate-guide-to-designing-user-friendly-data-tables/?p=24042) | Tiêu đề bảng cố định cho bảng dài hơn một màn; dòng 48 đến 56 px |

## Phương án đã chốt

1. **Menu ⋯ trên điện thoại thành bottom sheet** (`BottomSheet`, `MoreMenu`): tiêu đề, nút Đóng, Back đóng sheet, thao tác nguy hiểm tách riêng màu đỏ. Sheet đóng rồi thao tác mới chạy, nên không bao giờ có sheet chồng hộp xác nhận. Từ `sm` vẫn là menu thả xuống.
2. **Toàn bộ Cài đặt vào một popup** (lời anh, 05/11/2026, theo Cài đặt của Claude): tài khoản và mọi mục của câu lạc bộ, kể cả Thành viên và Nội dung trang, ở `?settings=<mục>` trên bất kỳ màn nào. Thao tác con mở modal bên trên, tối đa 2 lớp.
   - Em nêu để anh biết: Nuxeo và Infor khuyên không để bảng lớn và modal lồng trong modal. Em làm theo lời anh và giảm rủi ro bằng popup đủ rộng, không có lớp thứ ba.
   - `/settings?tab=` cũ (mail đã gửi, link đã chia sẻ) chuyển vào popup trên Cá nhân.
   - Mục Cài đặt hiện trong menu của mọi thành viên, vì giờ đó là nơi duy nhất.
3. **Bộ lọc trên điện thoại:** ô tìm cạnh nút `Lọc`, các lựa chọn mở trong sheet, bộ lọc đang áp dụng hiện thành chip bỏ được ngay (Baymard). Áp dụng cho Thu/Chi, Bài viết, Gửi mail, Duyệt, Tài liệu. Từ `sm` giữ hàng lọc như cũ.
4. **Nút "+" mở sheet "Tạo mới"** theo quyền, việc của màn đang mở đứng đầu; ai chỉ tạo được khoản thì vào thẳng form. Bỏ nút Tạo to trên điện thoại. Nhãn đổi từ "Thu/Chi" thành "Tạo".
5. **Thanh trên cùng điện thoại:** bỏ chữ "HBAC Hub" và nút giao diện (đã có trong Cài đặt), thấp lại. **Đổi so với phân tích hôm trước:** giữ ☰ riêng, không gộp vào ảnh đại diện, vì giấu màn trong ảnh đại diện làm khó tìm hơn.
6. **Bảng:** tiêu đề bảng Thành viên và Nhật ký cố định khi cuộn, dòng Thành viên còn khoảng 52 px.
7. **Gọn phần trên danh sách:** ẩn câu giới thiệu trên điện thoại; Điểm danh bỏ 4 thẻ số trùng với bộ lọc, chỉ còn một dòng tỉ lệ; hộp hạn mức mail chỉ hiện khi đã dùng từ 80%; Thông báo đưa danh sách đã gửi lên trước, form mở khi bấm.
8. **Việc nhỏ:** "Chiếu QR" trên điện thoại, Sự kiện không hiện "/0" khi không có số người mời, Nhật ký bỏ nhãn "Thông tin" trên điện thoại.

## Không làm đợt này

- Đổi mã `LOGIN` trong Nhật ký sang tiếng Việt: cần bảng tên cho toàn bộ thao tác, để đợt riêng.
- Vuốt ngang, nhấn giữ: khó phát hiện, khó dùng với bàn phím.
- Sửa nút tài khoản (lỗi axe tên nhãn): ngoài phạm vi, vẫn còn.

## Kiểm tra

Test thuần cho luật mới, typecheck, budget. Trên staging ở 360, 390, 768, 1280, 1920 px và 1366x657: mở và đóng sheet, nút Back, popup Cài đặt từng mục, modal trên popup, link cũ, axe, CLS, không tràn ngang.

# Plan BX: Phân trang gọn lại, bỏ ở các màn không cần (yêu cầu 04/11/2026, ĐÃ DUYỆT 05/11/2026: giữ phân trang ở Đợt gửi mail, điện thoại cố định 10 dòng; XONG, lên production 05/11/2026, nhánh `fix/page-bar`)

## Vấn đề

Anh báo: trên điện thoại, danh sách chỉ có 1 dòng vẫn hiện ô chọn số dòng, thanh phân trang chiếm nhiều chỗ, và màn Duyệt không cần phân trang vì ít khi có nhiều khoản.

Nguyên nhân trong code ([PageBar.tsx](frontend/src/components/ui/PageBar.tsx)):

- Thanh chỉ ẩn khi danh sách trống (`total === 0`), nên 1 dòng vẫn hiện ô chọn số dòng.
- Trên điện thoại thanh cao 61 px (nút 44 px, đệm 8 px trên và dưới, viền 1 px); tính theo class, chưa đo trên máy.
- 13 màn dùng chung thanh này (14 danh sách, Thu/Chi có hai), kể cả các danh sách ngắn. Riêng danh sách người nhận của đợt gửi có bản riêng (`RecipientPages`), vẫn hiện số đếm bên trái.

## Thay đổi

### 1. Thanh phân trang, áp cho mọi màn còn giữ

| Tình huống | Hiện nay | Sau khi sửa |
|---|---|---|
| Vừa một trang, trên điện thoại | Ô chọn số dòng | Không có thanh |
| Vừa một trang, trên máy tính, số dòng không quá mức mặc định của cửa sổ (20 trên màn thường) | Ô chọn số dòng | Không có thanh |
| Vừa một trang vì đã tự chọn số dòng lớn hơn (ví dụ chọn 50, có 30 dòng), trên máy tính | Ô chọn số dòng | Vẫn có ô chọn, để chọn lại được |
| Nhiều trang, trên điện thoại | Ô chọn và `‹ 2/6 ›`, cao 61 px | Chỉ `‹ 2/6 ›` ở giữa, cao 45 px |
| Nhiều trang, trên máy tính | Cao 53 px | Như cũ, đệm giảm còn khoảng 45 px |

- Điện thoại (dưới 640 px) không còn ô chọn, nên luôn dùng 10 dòng một trang, bỏ qua số đã nhớ và `?size=` trên địa chỉ. Nếu không, ai từng chọn 100 trên điện thoại sẽ kẹt ở 100 mà không đổi lại được.
- Nút vẫn cao 44 px trên điện thoại theo quy tắc vùng chạm, chỉ bỏ phần đệm quanh nút.
- Dòng cảnh báo (`note`, ví dụ Nhật ký chỉ đang xem các dòng mới nhất) vẫn hiện dù chỉ có một trang.
- Luật hiện hay ẩn là hàm thuần trong `lib/paging.ts`, có test.
- `RecipientPages` làm giống hệt: bỏ số đếm bên trái, ẩn khi một trang, cùng chiều cao.
- Cá nhân trên máy tính: thanh nằm cùng hàng với link "Xem tất cả khoản", nên hàng đó tự giữ đệm khi thanh biến mất.

### 2. Bỏ phân trang ở các màn không cần

Tiêu chí: bỏ khi số dòng có giới hạn tự nhiên hoặc tăng rất chậm. Giữ khi lịch sử tăng nhanh và mãi, hoặc mỗi dòng nặng.

| Màn | Quyết định | Lý do |
|---|---|---|
| **Duyệt** (2 tab) | **Bỏ** | Lời anh |
| **Tài liệu** | **Bỏ** | Vài chục tài liệu là nhiều, đã có tìm và lọc |
| **Điểm danh của một sự kiện** | **Bỏ** | Không vượt quá số thành viên, đã có tìm và lọc |
| Gửi mail, danh sách đợt gửi | Giữ | Lời anh, 05/11/2026 |
| **Thông báo, danh sách đã gửi** | **Bỏ** | Tăng chậm, không có thao tác hàng loạt |
| Thu/Chi (của tôi, toàn CLB) | Giữ | Tăng mãi theo năm |
| Cá nhân, các khoản | Giữ | Lịch sử tăng mãi; tab chưa thanh toán thường ít nên thường không thấy thanh |
| Sự kiện | Giữ | Tăng mãi |
| Thống kê, bảng thành viên | Giữ | Thẻ trên điện thoại cao, cả CLB sẽ rất dài |
| Bài viết | Giữ | Tăng mãi |
| Cài đặt, Thành viên | Giữ | Cựu thành viên cộng dồn qua các khoá |
| Thư viện ảnh | Giữ | Mỗi dòng tải nhiều ảnh |
| Nhật ký | Giữ | Rất nhiều dòng |
| Người nhận của một đợt gửi | Giữ | Danh sách có thể hàng trăm, máy chủ phân trang |

Các màn giữ phân trang sẽ tự không có thanh khi dữ liệu còn ít (mục 1).

Bảng trên dựa vào bản chất từng danh sách, chưa có số đếm thật: lệnh đếm trên production bị chặn. Số duy nhất em có là 20 khoản trên production, lấy lúc deploy 04/11.

### 3. Riêng màn Duyệt

- Máy chủ giới hạn 100 dòng một lần đọc (`PAGE_MAX`); màn sẽ đọc 100 dòng và không cần sửa API.
- Nếu một ngày có quá 100 dòng, màn ghi rõ dưới danh sách: "Đang xem 100 khoản đầu. Tìm theo tên hoặc số khoản để thấy các khoản còn lại." Như vậy không có khoản nào bị giấu mà không báo; ô tìm chạy trên toàn bộ danh sách của máy chủ. Tab Đã xử lý xếp mới nhất trước.
- Địa chỉ cũ có `?page=` hay `?size=` vẫn mở được, phần đó bị bỏ qua.
- "Chọn tất cả" trong chế độ Chọn sẽ áp cho mọi dòng đang hiện.

## Không làm

- Không đổi API, không có migration.
- Không làm kiểu "Xem thêm" hay cuộn vô tận thay cho phân trang.
- Không đổi màn Thông báo (Hộp thư), vốn đã dùng Xem thêm.

## Kiểm tra

- Test thuần: luật hiện thanh, số dòng trên điện thoại; test đọc mã nguồn giữ 4 màn đã bỏ không còn dùng `usePaged`.
- `npm run typecheck`, `npm run test`, `npm run budget`.
- Trên staging bằng Playwright ở 360, 390, 768, 1280, 1920 px và 1366x657:
  - Danh sách 1 dòng không có thanh; danh sách nhiều trang đúng chiều cao đã ghi, đo thật.
  - Duyệt, Tài liệu, Điểm danh, Thông báo đã gửi không còn thanh.
  - Trang không cao thừa (lỗi nền trống của đợt trước), CLS dưới 0.1, axe không có lỗi mới, không tràn ngang.
- Khoá lại tài khoản `@hbac.test` sau khi thử.

## Cách làm

Nhánh `fix/page-bar` tách từ `feat/select-mode` (bản production đang chạy, vì `main` đang đi sau). Mỗi mục một commit:

1. Thanh phân trang gọn và tự ẩn, kể cả `RecipientPages`.
2. Bỏ phân trang ở Duyệt.
3. Bỏ phân trang ở Tài liệu, Điểm danh, Thông báo đã gửi.
4. Cập nhật `ui-conventions.md`, `AGENTS.md` và `docs/decisions.md`.

Xong lên staging để anh thử; production chờ lời anh.

# Plan BW: Thiết kế lại hộp khoản và chế độ Chọn theo kiểu Claude (ĐÃ DUYỆT 28/10/2026; XONG 28/10/2026: hộp khoản, Cài đặt Thành viên, Duyệt Cần xử lý, Thông báo (Đánh dấu đã đọc N) và Bài viết (Gỡ xuống nháp, Chuyển mục, Xoá), Thu/Chi (Nhắc N khoản), Gửi mail (Tạm dừng N đợt, Gửi tiếp N đợt, và ở bảng người nhận "Gửi lại N người lỗi") trên thanh Chọn mới, `SelectionBar` cũ đã xoá, đã thử trên staging, đã chạy axe sáng, tối, điện thoại; không làm: chọn thành viên trong biểu mẫu (Ban, Sự kiện, Gen) vì đó là chọn giá trị cho biểu mẫu, không phải thao tác nhiều dòng)

**Anh đã chốt (28/10/2026):** (1) mỗi dòng đang chờ có một nút "Xác nhận" nhạt; (2) bố cục theo hộp BKO: tiêu đề màu nhấn bên trái, nút đóng tròn,
cột phải có tab gạch chân (Thông tin, Lịch sử, Minh chứng), việc theo quy trình ở chân hộp; Sửa và Nhắc nằm trong menu ba chấm; (3) **chỉ làm hộp khoản trước**,
các danh sách Chọn khác của Plan BN làm sau. Mục tiêu: xong thì đẩy staging và thử đến khi không còn lỗi. Thanh Chọn mới là `SelectionHeader`
(thanh ở đầu danh sách), `SelectionBar` cũ đã xoá (28/10/2026); Cài đặt, Thành viên và Duyệt (Cần xử lý: Duyệt N khoản, Từ chối N khoản, Đã hoàn N khoản, mỗi lần một loại) dùng `SelectionHeader`; xác nhận phần tiền không chọn nhiều ở Duyệt, làm từng người trong hộp khoản.

Yêu cầu 27/10/2026: hộp khoản "xấu", phần chọn nhiều người "kém UI/UX"; chụp lại, phân tích có đạt chuẩn
designer và tối ưu cho người dùng chưa, tham khảo UI/UX của Claude. Thêm: nút Sửa và Nhắc người chưa trả đưa
vào menu ba chấm. Làm trên nhánh `feat/select-mode` (Plan BN), thay phần giao diện của Plan BN và hộp khoản
của Plan BV; không đổi API, không đổi quy tắc nghiệp vụ.

Ảnh chụp để so: `.playwright-mcp/cur-modal-1.png`, `cur-select-2.png`, `cur-select-phone.png` (localhost, khoản #1).

## 1. Soát hiện trạng (kết luận: chưa đạt)

| # | Vấn đề thấy trên ảnh | Nguyên tắc bị vi phạm | Mức |
|---|---|---|---|
| 1 | Việc chính (xác nhận người trả) nằm dưới y=520 trong màn 900 px. Phía trên là hộp xanh "Việc của bạn" (170 px), 3 ô số và thanh tiến độ | Việc chính phải ở đầu, thông tin phụ ở sau | Cao |
| 2 | Cùng lúc có 4 nút xanh đặc: hai "Xác nhận đã nhận" ở hai dòng, "Nhắc 1 người" ở chân, "Chọn/Xong" khi bật. Không còn nút nào là nút chính | Một màn một nút chính; màu đặc để dành cho việc quan trọng nhất | Cao |
| 3 | Mỗi dòng có 2 nút cùng hàng ("Xác nhận đã nhận" đặc, "Chưa nhận được" viền). Danh sách 10 người sẽ là 20 nút | Giảm lặp, đưa việc ít dùng vào menu | Cao |
| 4 | Hộp "Việc của bạn" lặp lại điều dòng bên dưới đã nói, kèm câu hướng dẫn dài "Xác nhận từng người ở dòng của họ, hoặc bấm Chọn…" | Chữ hướng dẫn thay cho thiết kế rõ; không lặp | Trung bình |
| 5 | Ba ô số nhưng "Ngày chi" ít giá trị, rơi thành ô lẻ trên điện thoại | Mật độ: một dòng số gọn đủ | Trung bình |
| 6 | Cột phải: ô "Minh chứng (0)" to và trống chiếm ngang cả cột, ô vàng cảnh báo ở dưới cùng cột, lịch sử dài kéo cuộn riêng | Thứ phụ không được to hơn thứ chính; cảnh báo đặt gần chỗ nó áp dụng | Trung bình |
| 7 | Chân hộp luôn có "Sửa" và "Nhắc…" (người dùng yêu cầu vào menu ba chấm) | Việc thỉnh thoảng dùng nên ở menu | Cao |
| 8 | Chế độ Chọn: thanh thao tác nổi giữa danh sách, che dòng thứ ba, lại xếp chồng với chân hộp (hai thanh liền nhau, ~130 px chrome trên máy tính, ~250 px trên điện thoại) | Chỉ một thanh; không che nội dung; ẩn việc không liên quan khi đang chọn | Cao |
| 9 | Khi chọn, ô tick chen vào đầu dòng làm dòng lệch sang phải 58 px; avatar bị đẩy | Không nhảy bố cục | Trung bình |
| 10 | "Xong" là nút xanh đặc nên tranh với nút thao tác; "Bỏ chọn" là chữ nhỏ tách riêng, trên điện thoại xuống dòng một mình | Thoát chế độ là việc phụ, không phải việc chính | Trung bình |
| 11 | "Chọn tất cả" là ô tick xa tiêu đề danh sách, không có nhãn | Nhãn đi kèm điều khiển | Thấp |
| 12 | Nút ba chấm trên đầu hộp hiện viền focus xanh đậm ngay khi mở (focus rơi vào đó) | Focus đầu tiên nên rơi vào việc chính, viền không nên thành điểm nhấn | Thấp |

Điểm đạt: tên người và số tiền rõ, nhóm theo trạng thái dễ hiểu, lịch sử đầy đủ, mục tiêu chạm 44 px, tương phản đạt AA.

## 2. Tham chiếu: cách Claude làm (theo giao diện claude.ai, mô tả từ cách dùng, không chép nguyên)

- Mặt phẳng trung tính, gần như một màu; một màu nhấn dùng rất tiết kiệm; ranh giới là đường kẻ mảnh, không phải hộp màu.
- Danh sách trò chuyện: mỗi dòng yên tĩnh, thao tác ở menu "…" hiện ở cuối dòng; không có hàng nút lặp.
- Chọn nhiều: bấm "Chọn" thì **đầu danh sách đổi thành thanh ngữ cảnh** ("N đã chọn", việc có thể làm, Huỷ). Ô tick thay vị trí avatar,
  bố cục không nhảy. Thanh nằm cố định ở một chỗ, không phủ dòng.
- Hộp thoại: tiêu đề, một câu mô tả, nội dung, chân hộp gồm đúng hai nút căn phải (phụ trước, chính sau); việc nguy hiểm đỏ.
- Chữ ít, câu ngắn; hướng dẫn xuất hiện khi cần (tooltip, dòng chú nhỏ), không thành khối chữ cố định.

## 3. Thiết kế mới

### 3.1 Hộp khoản (máy tính, rộng 960 px, hai cột; điện thoại một cột, thứ tự y hệt)

```
 Khoản #1  [Đang thu]                                           ⋯   ×
 Thử Chọn: tiền sân
 Người ứng Test Ung   Người tạo Test Ung   27/10/2026
 ────────────────────────────────────────────────────────────────────
 Cột trái (việc)                              | Cột phải (hồ sơ)
 100.000đ đã thu trên 400.000đ  ▓▓░░░░░░      | Lịch sử khoản
 3 người chưa trả                             |  22:29  Test Ung tạo khoản
 ────────────────────────────────────────     |  22:29  Test An báo đã thanh toán
 Chờ bạn xác nhận (2)             Chọn        |  ...
  (A) Test An    Báo 22:29 hôm nay  100.000đ  | Minh chứng        + Thêm
      [Xác nhận]  ⋯                            |  (thumbnail nhỏ, hoặc dòng chữ "Chưa có")
  (B) Test Bình  Báo 22:29 hôm nay  100.000đ  |
      [Xác nhận]  ⋯                            |
 Chưa thanh toán (1)                          |
  (C) ...                              ⋯      |
 Đã thanh toán (1)                            |
```

- **Đầu hộp:** tên và trạng thái, mô tả khoản cỡ lớn hơn, một dòng thông tin nhỏ (người ứng, người tạo, ngày chi; các mục cách nhau bằng khoảng trống, không dấu chấm giữa).
- **Menu ba chấm của khoản** (một chỗ duy nhất cho việc phụ): Sửa khoản, Nhắc N người chưa trả (ghi rõ số, tắt có lý do khi 0), Gửi lại thông báo,
  đường kẻ, Huỷ khoản (đỏ). Quyền như cũ (`canEdit`, `canResend`, `canRemind`, huỷ). **Hộp không còn chân hộp** ở chế độ thường.
- **Bỏ** hộp xanh "Việc của bạn" và ba ô số. Thay bằng một dòng tóm tắt (số đã thu trên tổng, thanh tiến độ mảnh 6 px, một câu ngắn "N người chưa trả").
  Điều "việc của bạn" từng nói được thể hiện bằng nhóm đầu "Chờ bạn xác nhận (N)" (nhóm này luôn nằm trên cùng khi người xem có việc).
  Với thành viên thường, nhóm này không hiện.
- **Mỗi dòng người:** avatar, tên, dòng phụ nhỏ (báo lúc nào), số tiền, **một** nút chính nhỏ cho dòng đang chờ ("Xác nhận", nền nhạt, chữ brand-700; không xanh đặc),
  và ⋯ chứa "Chưa nhận được" (và "Ghi đã nhận tiền", "Thu hồi xác nhận" tuỳ trạng thái). Dòng đã xong chỉ còn ⋯ khi có việc (thu hồi).
- **Nhóm:** tiêu đề nhóm là chữ thường 13 px đậm, xám đậm, kèm số lượng và tổng tiền ở cuối dòng; bỏ chữ hoa tô màu. Đường kẻ mảnh giữa các dòng, không hộp.
- **Cột phải:** Lịch sử lên đầu (là nội dung dùng nhiều); Minh chứng thu thành một dòng "Minh chứng, Thêm" với ảnh nhỏ 56 px khi có; ô vàng cảnh báo
  chuyển thành dòng chú nhỏ ngay dưới tóm tắt ("Đang có người báo trả, chưa đổi được số tiền") thay vì ô riêng.
- **Màu:** một nền trắng, một màu nhấn (brand) chỉ cho nút chính và nhãn trạng thái; nhãn trạng thái nhạt (nền 50, chữ 700); đỏ chỉ cho huỷ và thu hồi.
- **Điện thoại:** một cột: đầu hộp, tóm tắt, nhóm người, rồi Lịch sử và Minh chứng, không còn chân hộp nên có thêm 64 px để đọc.

### 3.2 Chế độ Chọn (một mẫu cho mọi danh sách)

```
 Thường:     Người trong khoản (4)                                  [Chọn]
 Đang chọn:  [☑] 2 đã chọn   Chọn tất cả          [Xác nhận 2]  [⋯]   Huỷ
 ```

- **Thanh ngữ cảnh thay đầu danh sách, dính trên cùng khi cuộn** (`sticky top-0`), không nổi giữa danh sách, không có thanh ở dưới.
  Vì hộp khoản không còn chân hộp, tuyệt đối chỉ có một thanh.
- Bên trái: ô tick "chọn tất cả" kèm nhãn "N đã chọn" (ba trạng thái: trống, một phần, đủ). Bên phải: **một** nút chính ("Xác nhận 2"), việc còn lại trong ⋯
  ("Chưa nhận được 2"; việc nguy hiểm đỏ, có xác nhận), cuối cùng chữ "Huỷ" (nút chữ, thay cho "Xong" và "Bỏ chọn"; Esc cũng thoát).
- **Dòng:** ô tick **thay avatar tại chỗ** (cùng ô 40 px, bố cục không nhảy); dòng chọn nền nhạt brand-50, bấm cả dòng để chọn. Dòng không chọn được (khác loại) mờ đi,
  có dòng chú 12 px lý do ngắn ("Đã báo, chọn ở nhóm Chờ xác nhận") thay cho chú thích chỉ hiện khi rê chuột.
- Khi đang chọn: ⋯ và nút của từng dòng ẩn; menu ba chấm của khoản vẫn dùng được. Khoá loại (đã báo / chưa báo) giữ như Plan BN.
- **Điện thoại:** thanh vẫn ở đầu danh sách, dính trên cùng, một hàng 56 px: "N đã chọn", nút chính, ⋯. "Huỷ" là chữ "×" ở đầu hàng (nhãn "Huỷ chọn" cho trình đọc màn hình).
  Không còn khối ba dòng 160 px.
- Mẫu này thành `SelectionBar` mới (đổi từ thanh nổi sang thanh ngữ cảnh dính đầu) và dùng lại cho Cài đặt → Thành viên, Duyệt, Thông báo, Bài viết,
  danh sách thành viên quản trị (đúng phạm vi Plan BN). Danh sách trong trang (không hộp) thì thanh dính dưới ô lọc.

## 4. Các bước (nhánh `feat/select-mode`, một commit chia lớp)

1. `SelectionBar` viết lại: thanh ngữ cảnh dính đầu danh sách, API `{ count, total, onToggleAll, primary, more, onCancel, noun }`; bỏ mảnh bottom-sheet và `BAR_ON_PAGE`.
   `SelectBox` thay vị trí avatar (`SelectAvatar`: avatar thường, ô tick khi đang chọn, cùng kích thước). `SelectToggle` thành nút chữ "Chọn" ở đầu nhóm.
2. `BillDetailModal`: bỏ chân hộp; ⋯ của khoản chứa Sửa, Nhắc N người, Gửi lại thông báo, Huỷ khoản; bỏ `BillWork` hộp xanh và ba ô số, thêm dòng tóm tắt;
   dòng người một nút chính và ⋯; đổi kiểu tiêu đề nhóm; cột phải gọn (Lịch sử, Minh chứng một dòng); điện thoại một cột.
3. Chuyển Cài đặt → Thành viên (`MembersPanel`, `MemberBulkBar`) sang thanh mới; rồi Duyệt, Thông báo, Bài viết, danh sách quản trị như Plan BN.
4. Quy ước vào `.agents/rules/ui-conventions.md`: "Chọn nhiều là thanh ngữ cảnh dính đầu danh sách; một nút chính; ô tick thay avatar; không thanh nổi";
   "Hộp có việc phụ thì dùng ⋯, không chân hộp hai nút"; cập nhật AGENTS.md và `docs/decisions.md`.
5. Chụp lại đúng 3 ảnh trên (máy tính thường, đang chọn, điện thoại) cộng sáng và tối, đặt cạnh ảnh cũ để so.

## 5. Kiểm thử

- Unit: `selection.ts` giữ nguyên; thêm test cho nhãn ba trạng thái của ô chọn tất cả và `SelectionBar` chỉ hiện đúng một nút chính (render test nhẹ).
- Test quét nguồn: không còn `fixed`/`sticky bottom` trong `SelectionBar`; mọi danh sách chọn nhiều dùng `SelectionBar` (không ô tick tự viết); `BillDetailModal` không còn chân hộp hai nút.
- `no-separators`, `wording` (vẫn "khoản", không "nợ"/"bill"), `screens-rbac` (quyền menu vẫn do máy chủ quyết, không theo tên vai trò).
- Playwright trên localhost: ba cỡ (1440, 768, 390): luồng xác nhận một người, Chọn hai người rồi xác nhận, Chọn rồi Chưa nhận được, ghi tiền mặt, thu hồi, Sửa và Nhắc từ ⋯; Esc thoát chọn; bàn phím đi hết (Tab, mũi tên trong ⋯); axe không lỗi; CLS dưới 0,1 khi bật/tắt Chọn.
- Staging: chỉ sau khi anh xem localhost và đồng ý.

## 6. Không làm

- Không đổi API, quyền, quy tắc bước thanh toán, thu hồi, lịch sử (Plan BV giữ nguyên).
- Không thêm thư viện giao diện; dùng Tailwind và `components/ui` có sẵn.
- Không làm chọn nhiều qua nhiều trang, Kanban, ô chọn trong form (như Plan BN).

## 7. Cần anh chốt

1. **Nút "Xác nhận" trên từng dòng** (mỗi dòng chờ có một nút nhạt) hay **không nút trên dòng, chỉ bấm Chọn rồi xác nhận**? Khuyến nghị: giữ một nút nhạt trên dòng,
   vì xác nhận một người là việc thường gặp nhất; Chọn dành cho nhiều người.
2. **Cột phải** (Lịch sử, Minh chứng) giữ như hiện nay từ màn rộng, hay chuyển hẳn thành một cột có Lịch sử gập được? Khuyến nghị: giữ hai cột từ 1024 px.
3. Làm tiếp ngay nhánh `feat/select-mode` (gộp thiết kế mới vào Plan BN rồi mới làm Duyệt, Thông báo, Bài viết, quản trị), khuyến nghị; hay làm riêng hộp khoản trước, đẩy staging, rồi mới tới Chọn ở các màn khác?


---

# Plan BV: Duyệt còn hai tab "Cần xử lý" và "Đã xử lý", thao tác trong hộp chi tiết (CHỜ DUYỆT)

Yêu cầu 27/10/2026. Thay phần tab của Plan BT. Thu/Chi, quyền `bills.viewAll`, bộ chữ trạng thái khoản (`bill-stage.ts`) và phân trang giữ nguyên. Chưa sửa mã.

## Vấn đề
- Duyệt liệt kê từng phần của từng người (422 dòng trên production), nút nằm ngay trên dòng, nên khó biết đó là việc gì.
- Hộp chi tiết khoản chỉ để xem: không duyệt khoản, không xác nhận hay từ chối thanh toán được trong đó.
- Khoản đã duyệt không lưu người duyệt, nên không có gì để dựng "Đã xử lý".

## Thiết kế

**Hai tab, mỗi dòng một khoản.** Dòng gồm số khoản, tên, chip loại, người ứng, ngày, huy hiệu trạng thái và một câu nói việc của bạn. Bấm dòng mở hộp. Có tìm không dấu và phân trang. Menu Duyệt chỉ có **một chấm đỏ ở góc trên của biểu tượng**, không hiện số, ở cả thanh bên mở rộng, thu gọn và thanh dưới trên điện thoại; chấm hiện khi tab Cần xử lý còn khoản (đúng điều kiện, không đếm). Số chi tiết nằm ở màn bên trong: tab Cần xử lý kèm số khoản.
- **Cần xử lý:** khoản chờ bạn duyệt; khoản có phần chờ bạn xác nhận (bạn là người ứng); khoản của quỹ chờ bạn hoàn tiền.
- **Đã xử lý:** khoản bạn đã duyệt, từ chối, xác nhận hoặc hoàn tiền, mới nhất trước. Huy hiệu là trạng thái hiện tại của khoản. Có chip lọc, tìm, phân trang phía máy chủ.

**Hộp chi tiết là nơi làm việc**, một hộp cho mọi người. Server tính người xem được làm gì (cờ trong `getBillDetail`), màn hình chỉ vẽ.
- Đủ thông tin để biết đó là việc gì: ai tạo, ai ứng, tổng, số người, minh chứng, và một dòng thời gian (tạo, duyệt hoặc từ chối kèm lý do, từng lần báo thanh toán và xác nhận, hoàn tiền, huỷ).
- Khung **Việc của bạn** ở đầu hộp khi có việc, tự biến mất khi xong. Làm xong thì huy hiệu của phần và của khoản đổi tại chỗ.
- Duyệt hoặc từ chối khoản mới ngay trong hộp (lý do từ chối bắt buộc, hộp xác nhận và thư báo như cũ).
- Các nút Sửa, Gửi lại thông báo, Nhắc, Huỷ giữ chỗ cũ.

**Flow một phần, chỉ một trường hợp:** người có phần báo đã thanh toán, rồi người ứng xác nhận đã nhận tiền. Tiền mặt hay chuyển khoản là việc của người trả, hệ thống không phân biệt.
- Phần đã báo: dòng người đó có hai nút, **Xác nhận đã nhận** và **Chưa nhận được** (phần trở lại Chưa thanh toán). Từ hai phần đã báo trở lên có **Xác nhận cả N phần** ở đầu bảng.
- Phần chưa báo: không có nút nổi. Người ứng vẫn ghi được (`settlePayment`, server không đổi) ở menu ⋯ của đúng dòng đó, mục **Ghi đã nhận tiền**, kèm popup cảnh báo (bảng nhãn dưới), nút mặc định là Huỷ.
- Mã QR chỉ là phần hỗ trợ người trả chuyển khoản, không là bước hay trạng thái của flow. Khoản của quỹ hiện số tài khoản, nội dung chuyển khoản và QR cho người hoàn tiền, nút **Đã hoàn tiền** vẫn tự bấm. Luật không tự duyệt hay tự hoàn khoản của mình giữ nguyên.

**Ra khỏi Duyệt:** "Chưa thu" và "Khoản người khác" không phải việc đang chờ bạn, nên chuyển sang Thu/Chi (cách xử lý ở cuối kế hoạch).

## Nhãn
"Duyệt" chỉ dùng cho khoản mới (đúng `docs/wording.md`); việc người ứng nhận tiền dùng "xác nhận". Vì vậy trạng thái phần đổi từ "Chờ duyệt" sang "Chờ xác nhận".

| Chỗ | Nhãn |
|---|---|
| Hai tab | Cần xử lý (kèm số khoản), Đã xử lý |
| Khung đầu hộp | Việc của bạn |
| Câu trên dòng | "Duyệt khoản mới 300.000đ" / "3 phần chờ bạn xác nhận, 900.000đ" / "Hoàn 350.000đ cho Lê Minh Cường" |
| Trạng thái khoản | giữ như `bill-stage.ts`: Chờ duyệt, Đang thu, Đã thu đủ, Bị từ chối, Đã huỷ; Chờ hoàn ứng, Đã hoàn ứng |
| Trạng thái phần | Chưa thanh toán, Chờ xác nhận, Đã thanh toán |
| Khoản mới | Duyệt khoản, Từ chối khoản |
| Phần đã báo | Xác nhận đã nhận, Chưa nhận được, Xác nhận cả N phần |
| Phần chưa báo (menu ⋯) | Ghi đã nhận tiền |
| Popup của mục đó | Tiêu đề "Ghi đã nhận tiền?"; nội dung "{Tên} chưa báo đã thanh toán khoản này. Chỉ ghi nếu bạn chắc đã nhận được tiền."; nút Ghi đã nhận, Huỷ |
| Khoản của quỹ | Đã hoàn tiền |
| Chip Đã xử lý | Tất cả, Đã duyệt, Từ chối, Đã xác nhận, Đã hoàn tiền |
| Dòng Đã xử lý | "Bạn đã duyệt 12/10", "Bạn đã xác nhận 2 phần 12/10", "Bạn đã hoàn tiền 12/10" |

## Dữ liệu và API
- **Migration 0042** (sau 0041 của BU): `bills.approved_by`, `bills.approved_at`, cho phép rỗng; `approveBill` ghi. Khoản duyệt từ trước điền bù từ nhật ký APPROVE_BILL; không khớp được thì không vào Đã xử lý của ai. Từ chối, xác nhận và hoàn tiền đã có người và ngày sẵn.
- **Action mới `getMyApprovals`** (`session`, bản ghi quyết định): `view` todo hoặc done, tìm, chip, trang. `getPendingCounts` trả số khoản. Các action cũ giữ cho Thu/Chi và gỡ khi không còn dùng.
- **`getBillDetail` thêm** cờ theo người xem (duyệt khoản, xác nhận từng phần, ghi đã nhận, hoàn tiền), giờ báo của mỗi phần, người và giờ tạo và duyệt, dòng thời gian, và cho người hoàn tiền: ngân hàng, số tài khoản, nội dung chuyển khoản, QR (chỉ gửi khi được phép, như quyết định 28/09/2026).
- Các action ghi (`approveBill`, `rejectBill`, `reviewPayment`, `settlePayment`, `markReimbursed`) không đổi luật, chỉ đổi nơi gọi; kênh sống đã có làm danh sách và hộp mở ở máy khác đổi theo.
- Địa chỉ `?bill=` giữ; `?tab=` cũ chuyển về `?tab=todo` hoặc `?tab=done`.

## Làm gì (mỗi mục một commit, sau khi anh duyệt)
0. Migration, `approveBill` ghi, điền bù (test: ghi, điền bù, không khớp).
1. `getBillDetail` thêm cờ, giờ báo, dòng thời gian, thông tin hoàn tiền (test: cờ theo từng vai, không lộ tài khoản ngân hàng khi không có quyền).
2. `getMyApprovals` và số đếm theo khoản (test: từng loại việc, ai thấy gì, phân trang, tìm).
3. Hộp chi tiết: khung Việc của bạn, nút trên từng dòng phần, menu ⋯ và popup, hoàn tiền, dòng thời gian.
4. Màn Duyệt: hai tab, dòng theo khoản, chip, tìm, trang; gỡ `ShareGroup`, `PagedShares`.
5. Nhãn theo `docs/wording.md`, cập nhật `AGENTS.md`, `decisions.md`, test màn hình.

## Cách xử lý đã chọn
1. **"Chưa thu" chuyển sang Thu/Chi.** Danh sách "Khoản của tôi" gồm khoản bạn tạo **hoặc bạn ứng**, thêm chip **Còn người chưa thanh toán** (khoản đang thu còn phần chưa thanh toán). Người ứng nhắc và ghi đã nhận tiền trong hộp chi tiết của khoản (menu ⋯ của dòng người, như đã chốt). Duyệt không còn mục này, và người chưa thanh toán không làm khoản hiện ở Cần xử lý, chỉ phần đã báo mới làm vậy.
2. **"Khoản người khác" chuyển sang Thu/Chi.** Người có `bills.viewAll` thấy thêm lựa chọn **Của tôi | Toàn CLB** ở đầu danh sách; "Toàn CLB" liệt kê các khoản đang chờ của cả CLB (đúng dữ liệu `getAllPendingPayments` hiện có), chỉ để xem: bấm mở hộp ở chế độ xem, không có nút hành động. Người không có quyền không thấy lựa chọn này.
3. **Đã xử lý tính từ khi có migration, cộng phần điền bù.** Mỗi người chỉ thấy khoản **chính họ** đã xử lý, không thấy việc của người khác. Khoản duyệt trước migration điền bù từ nhật ký APPROVE_BILL khi khớp được người duyệt; không khớp thì không vào Đã xử lý của ai và hộp ghi "Không rõ người duyệt". Từ chối, xác nhận phần và hoàn tiền đã có người và ngày nên tính từ trước migration. Nhật ký chỉ dùng một lần lúc điền bù, màn hình không đọc nhật ký.
4. Menu Duyệt chỉ có chấm đỏ ở góc trên biểu tượng, không số (chỉ Duyệt; các mục menu khác giữ như hiện nay, anh muốn đổi cả menu thì nói).

# Plan BT: Màn Duyệt gọn còn 2 tab, danh sách khoản ở màn Thu/Chi (ĐÃ LÀM, CHỜ THỬ TRÊN STAGING)

Yêu cầu 27/10/2026: "Lược bớt" 6 tab của màn Duyệt. Quỹ cần hoàn bản chất cũng chỉ là một khoản thu chi,
hiển thị khác đi là được; gom thành các tab cần thiết cho dễ dùng, không nhầm lẫn; các khoản đã tạo cần chỗ
xem lại phù hợp và hiển thị khác một chút. Chưa sửa gì.

## Hiện trạng (`pages/approvals/Approvals.tsx`)
Sáu tab, ba nhóm việc khác nhau trộn vào nhau:

| Tab hiện nay | Là gì | Ai thấy | Số trên production hôm nay |
|---|---|---|---|
| Thanh toán chờ duyệt | tiền người ta báo đã chuyển cho khoản bạn ứng, bạn xác nhận đã về | mọi người | 0 |
| Chưa thu | người chưa trả trên khoản bạn ứng (tiền mặt thì bấm Đã nhận tiền) | mọi người | 0 |
| Khoản chờ duyệt | khoản mới phải được duyệt mới có hiệu lực | người duyệt | 29 |
| Khoản tôi tạo | mọi khoản bạn đã tạo, mọi trạng thái | mọi người | 1 |
| Quỹ cần hoàn | khoản hoàn ứng đã duyệt, quỹ phải trả lại cho người ứng (có mã QR) | người duyệt | 0 |
| Chờ người khác | thanh toán chờ duyệt của khoản người khác, chỉ để xem | người duyệt | 92 |

Chấm đỏ ở menu Duyệt đang cộng đúng ba tab: Thanh toán chờ duyệt, Khoản chờ duyệt, Quỹ cần hoàn.

## Đề xuất (cập nhật theo ý anh: danh sách khoản nằm ở màn "+ Thu/Chi")

Màn Duyệt chỉ giữ việc phải xử lý và việc chờ người khác: **2 tab**. Lịch sử khoản đã tạo chuyển sang màn Thu/Chi.

| Chỗ | Gồm | Vì sao |
|---|---|---|
| **Duyệt, tab Chờ tôi** (có chấm đỏ) | ba phần xếp dọc, phần trống tự ẩn: Thanh toán chờ xác nhận, Khoản chờ duyệt (người duyệt), Chi từ quỹ (người duyệt) | Một câu hỏi "việc gì đang chờ tôi"; số chấm đỏ ở menu vẫn đúng bằng tổng ba phần này. |
| **Duyệt, tab Đang thu** | Chưa thu (khoản tôi ứng); với người giữ quyền `bills.viewAll` thêm chip "Khoản người khác" (tab Chờ người khác cũ; người duyệt thường không thấy) | Việc chờ người khác, tôi chỉ nhắc hoặc bấm Đã nhận tiền; 92 dòng của người khác không lấn át việc chờ tôi. |
| **Thu/Chi, danh sách khoản** (mới, `/bills`) | mọi khoản tôi đã tạo; chip trạng thái có số (Tất cả, Chờ duyệt, Đang thu, Đã xong, Từ chối, Đã huỷ), tìm không dấu, phân trang, nhóm theo tháng; bấm một khoản mở hộp chi tiết | Chỗ theo dõi và xem lại khoản đã tạo. |
| **Thu/Chi, tạo khoản** (`/create-bill`, form từng bước như nay) | nút "Tạo khoản" ở góc trên bên phải của danh sách đưa vào đây | Việc tạo thành một góc, không chiếm cả màn. |

**Menu "Thu/Chi" mở theo người dùng:**
- Chưa tạo khoản nào và không có bản nháp: mở thẳng form tạo (như hôm nay, không thêm bước nào).
- Đã có khoản: mở danh sách; góc phải có "Tạo khoản"; nếu có bản nháp thì một dòng trên cùng "Đang soạn dở, Tiếp tục".
- Sau khi tạo xong, hoặc lưu bản nháp (kể cả tạo nhanh từ nút "+"), luôn quay về danh sách với khoản mới (hoặc dòng nháp) ở đầu (anh chốt 27/10/2026).
- Cựu thành viên (không tạo khoản mới được): menu Thu/Chi vẫn hiện (hôm nay `membersOnly` giấu nó, và danh sách khoản đã tạo của họ nằm ở Duyệt), mở thẳng danh sách để theo dõi khoản cũ, không có nút tạo, không có form, không có nút "+".

**Khoản hoàn từ quỹ không còn là một tab.** Nó là khoản (`kind = reimburse`) hiển thị khác ở mọi nơi nó xuất hiện:
- thẻ có vạch trái màu và chip "Chi từ quỹ", khoản chia thì chip "Thu từ thành viên";
- trong Chờ tôi, phần "Chi từ quỹ" giữ mã QR và nút "Đã hoàn tiền" như panel hiện nay;
- trong danh sách Thu/Chi, trạng thái riêng cho nó (Chờ hoàn, Đã hoàn) thay cho Đang thu, Đã xong.
Không nhầm lẫn: tiêu đề phần luôn nói rõ ai trả ai (bạn trả, quỹ trả, người khác trả).

## Màn hình theo vai trò (chuẩn RBAC)

**Chuẩn áp dụng** (đúng cách hệ thống đang làm, `AGENTS.md` mục Auth): quyền là danh mục cố định, vai trò chỉ là
gói quyền, màn hình và máy chủ cùng hỏi một câu "người này có quyền X không", không bao giờ hỏi tên vai trò.
- Mỗi phần của màn hình gắn với **một quyền**; không có quyền thì phần đó không hiện (không có dòng "bạn không có quyền"),
  và máy chủ cũng từ chối (`auth` của action trong `actions.ts`, bộ định tuyến trả 403).
- Việc phụ thuộc bản ghi (mình là người ứng, mình là người tạo) ở lại trong handler, như `billMailRule`.
- Không dùng `isSystem` hay tên vai trò để quyết định hiện gì (chỗ duy nhất hôm nay còn dùng là cửa thoát "không tự duyệt
  hoặc hoàn khoản của chính mình" của vai trò hệ thống, đã ghi trong `AGENTS.md`; giữ nguyên).

**Một quyền mới: `bills.viewAll`** ("Xem mọi khoản của CLB": các thanh toán chờ và khoản của người khác, chỉ để xem). Lý do:
"cái nhìn toàn CLB chỉ ở tài khoản quản trị" phải là một quyền, không phải một cái tên vai trò. Vai trò Quản trị viên giữ
mọi quyền (tính sẵn, không lưu) nên có nó tự động; **không vai trò nào khác được cấp** lúc triển khai, nên không có
migration dữ liệu; sau này quản trị viên muốn cấp cho một vai trò thì cấp ở Cài đặt, vẫn qua chốt chặn leo thang quyền.
`getAllPendingPayments` đổi `auth` từ `bills.approve` sang `bills.viewAll` (hôm nay mọi người duyệt đều lấy được 92 dòng của người khác).

**Vai trò hiện có trên production** (đọc ngày 27/10/2026) và màn của từng vai trò. Cột quyền là thứ quyết định; vai trò chỉ
hiện ở đây để anh hình dung:

| Vai trò (số người) | Quyền liên quan đến khoản | Duyệt, Chờ tôi | Duyệt, Đang thu | Thu/Chi |
|---|---|---|---|---|
| Thành viên không vai trò, và mọi vai trò dưới đây khi xét riêng phần khoản | (chỉ đăng nhập) | Xác nhận đã nhận tiền (khoản mình ứng) | Khoản tôi ứng | danh sách khoản mình tạo; chưa có thì mở form |
| Biên tập trang công khai (4), Trưởng ban (3), Phó ban (7), Phụ trách sự kiện (3), Phụ trách chuyên môn (3), Gửi mail (0) | không có `bills.*` | như dòng trên | như dòng trên | như dòng trên |
| Thủ quỹ (1), Ban Chủ nhiệm (4) | `bills.approve` | thêm **Duyệt khoản mới** và **Quỹ trả người ứng**; chấm đỏ đếm cả ba | như dòng trên | như dòng trên |
| Quản trị viên (2) | mọi quyền, gồm `bills.viewAll` | như Thủ quỹ | thêm chip **Khoản người khác** (92 dòng chỉ để xem) | như dòng trên |
| Cựu thành viên (không phải vai trò, là trạng thái) | không có vai trò nào | như thành viên thường | như thành viên thường | chỉ danh sách, không tạo |

Kết quả: thành viên thường, người giữ vai trò ban/biên tập, Thủ quỹ và Chủ nhiệm đều không còn thấy thanh toán của người
khác; chỉ Quản trị viên (hoặc vai trò nào được cấp `bills.viewAll` sau này) mới thấy. "Duyệt khoản mới" và "Quỹ trả người
ứng" ở lại cho `bills.approve` vì đó là việc của chính họ, không phải xem cho biết.

Hôm nay: thành viên thường và cựu thành viên có 3 tab (Thanh toán chờ duyệt, Chưa thu, Khoản tôi tạo), người duyệt có 6.
Sau Plan BT: 2 tab cho mọi người, khác nhau ở số phần và chip bên trong; khoản mình tạo chuyển sang Thu/Chi.

## Nhãn: để không ai nhầm (đã tra cứu 27/10/2026)

Các hệ thống khác: Xero đặt tên theo bước của khoản (Draft, Awaiting Approval, Awaiting Payment, Paid) và
việc duyệt là một bước riêng ([Xero bill workflow](https://invoicedataextraction.com/blog/xero-bill-approval-workflow));
Keka tách theo việc của người dùng (Pending Approvals, Pending Payments, Past Expenses,
[Keka](https://help.keka.com/hc/en-us/articles/39946616133649-Tracking-Managing-Your-Expenses));
Tricount phân biệt hướng tiền bằng dấu và màu (+ xanh được nhận, - đỏ phải trả,
[Tricount](https://tricount.com/en-nl/couples)). Không có hệ thống nào dùng cùng một chữ ("chờ duyệt") cho hai việc khác nhau.

**Chỗ dễ nhầm hôm nay:** "duyệt" nghĩa là duyệt một khoản mới ở tab này, lại là xác nhận đã nhận tiền ở tab kia;
"Chưa thu" và "Chưa thanh toán" là cùng một khoản nhìn từ hai phía; "Quỹ cần hoàn" không nói ai trả ai.

**Quy tắc đặt nhãn:** mỗi nhãn nói rõ việc của người đọc hoặc hướng của tiền; "duyệt" chỉ dùng cho việc duyệt một khoản
mới; nhận tiền là "xác nhận đã nhận"; quỹ trả người ứng là "hoàn".

| Chỗ | Nhãn cũ | Nhãn đề xuất | Vì sao |
|---|---|---|---|
| Tab 1 của Duyệt | Cần xử lý (mới) | **Chờ tôi** | nói thẳng việc đang chờ chính mình, có chấm đỏ |
| Tab 2 của Duyệt | Theo dõi thu (mới) | **Đang thu** | cùng chữ với trạng thái "Đang thu" của khoản |
| Phần: Thanh toán chờ duyệt | Thanh toán chờ duyệt | **Xác nhận đã nhận tiền** | hết chữ "duyệt" cho việc nhận tiền |
| Phần: Khoản chờ duyệt | Khoản chờ duyệt | **Duyệt khoản mới** | "duyệt" chỉ còn một nghĩa |
| Phần: Quỹ cần hoàn | Quỹ cần hoàn | **Quỹ trả người ứng** | nói rõ ai trả ai |
| Chip trong tab Đang thu (chỉ người giữ `bills.viewAll`) | (không có) | **Khoản tôi ứng** / **Khoản người khác** | rõ chủ khoản; người khác chỉ có một chip nên không hiện chip |
| Loại khoản | Hoàn từ quỹ / Chia cho thành viên | **Chi từ quỹ** / **Thu từ thành viên** | khớp tên nút Thu/Chi và hai thẻ đầu form |
| Trạng thái khoản chia | Đang mở, Hoàn tất... | **Chờ duyệt, Đang thu, Đã thu đủ, Bị từ chối, Đã huỷ** | đã chốt ở Plan BE |
| Trạng thái chi từ quỹ | Chờ hoàn, Đã hoàn | **Chờ duyệt, Chờ hoàn ứng, Đã hoàn ứng** | đã chốt ở Plan BE |
| Tiêu đề danh sách ở Thu/Chi | (không có) | **Khoản của tôi** | khác với menu "Thu/Chi" (cái nút), nên không lẫn |

## Không đổi
Quyền, dữ liệu, API, đường `?bill=` mở hộp chi tiết, chấm đỏ ở menu (cùng ba nguồn), cách mở lần đầu vào tab có việc, quy tắc không ai duyệt hoặc hoàn khoản của chính mình, form tạo khoản và bản nháp. Địa chỉ `?tab=payments|bills|refunds` cũ (thư và thông báo đã gửi) chuyển sang `?tab=todo`, `?tab=unsettled|others` sang `?tab=track`, `?tab=mine` sang `/bills`.

## Làm gì (mỗi mục một commit, sau khi anh duyệt)
0. Quyền `bills.viewAll` vào `permissions.ts` và `getAllPendingPayments` đòi nó (test: danh mục, action, Thủ quỹ và Chủ nhiệm bị từ chối, Quản trị viên qua).
1. Bảng chuyển địa chỉ tab cũ sang chỗ mới (thuần, có test); `ApprovalTab` còn 2 giá trị.
2. Duyệt, tab Chờ tôi: ba phần, tiêu đề có số, phần trống ẩn, phần Chi từ quỹ dùng lại `ReimbursementsPanel`.
3. Duyệt, tab Đang thu: Chưa thu với chip Của tôi / Của người khác (`FilterPills`).
4. Thu/Chi: trang `/bills` (danh sách, chip, tìm, `usePaged` + `PageBar`, nhóm theo tháng, thẻ khoản hoàn khác khoản chia, dòng bản nháp), menu mở danh sách hoặc form theo bảng trên, tạo xong quay về danh sách.
5. Chữ: gợi ý từng tab và màn, theo `docs/wording.md`; cập nhật test của màn.

## Cần anh chốt
1. ĐÃ CHỐT (anh, 27/10/2026): hai nút "+" (thanh dưới điện thoại, Cá nhân) mở thẳng form để tạo nhanh; mục "Thu/Chi" trên menu mở danh sách; tạo xong hoặc lưu nháp đều về danh sách.
2. ĐÃ CHỐT (anh, 27/10/2026): không có chip "Của mọi người"; mỗi người chỉ thấy phần liên quan đến mình, cái nhìn toàn CLB là quyền `bills.viewAll` (chỉ Quản trị viên giữ), theo chuẩn RBAC.
3. ĐÃ CHỐT (anh, 27/10/2026, "3 oke"): dùng hết bảng nhãn ở mục "Nhãn".

# Plan BR: Ba việc nhỏ (ĐÃ LÀM 27/10/2026, nhánh `fix/small-copy-nav`)

1. Nút "Về trang chủ" (mũi tên trái, chữ như màn đăng nhập) trên mọi trang công khai đi từ trang chủ: đầu `/news`, cạnh "Tin tức" ở bài viết, góc trái phần đầu `/join`, header và menu của `/hbaac` (chân trang HBAAC đổi "Về HBAC" thành "Về trang chủ"). Một thành phần dùng chung `BackHome`. Thay quyết định 30/09/2026 "đường về là logo CLB" (logo vẫn còn).
2. Cá nhân: "Điểm danh gen này" thành "Tỷ lệ điểm danh".
3. Thông báo: ba tab Hộp thư, Gửi thông báo, Tự động cùng một độ rộng (`ui.page.manage`), trước đây Gửi thông báo rộng hơn hai tab kia.

# Plan BS: Chuẩn hoá thông báo, phụ đề, chữ hiển thị và thuật ngữ (ĐÃ DUYỆT 27/10/2026, ĐÃ LÀM)

Đã làm: 52 chuỗi "nợ", 153 chuỗi "bill" (màn hình, mail, thông báo, lỗi server), nút "Thu/Chi", bỏ "Lỗi:" và "!" ở toast, `docs/wording.md`, test chặn chữ cũ và toast sai chuẩn. Chưa làm: rút gọn các toast dài và phụ đề (làm khi rà theo Plan BE).

Yêu cầu 27/10/2026: "Chuẩn hóa toàn bộ các noti và phụ đề chuẩn trên các phần mềm (ngắn và chính xác)",
"Các text hiển thị", và các chỉ thị chữ đến sau: bỏ "nợ" dùng "khoản cần thanh toán" và "khoản chưa thanh
toán"; đổi "Tạo bill" thành tên ngắn hơn. Mở rộng Plan BE (bảng thuật ngữ, nhãn một nguồn): BE làm theo
thuật ngữ và định dạng, BS thêm độ dài, giọng văn và loại thông báo. Làm cùng một đợt với BE, chưa sửa chữ nào.

## Các hệ thống khác làm thế nào (đã đọc)
Polaris (Shopify), Carbon (IBM), Material, Apple HIG, Atlassian, GOV.UK, NN/g, Primer (GitHub). Điểm chung:
- Thông báo nhanh (toast): một câu, nói điều đã xảy ra, không chấm than, không "Vui lòng", không cảm ơn; tự tắt, nên không dùng cho lỗi cần xử lý.
- Lỗi: nói chuyện gì sai và cách sửa, đặt cạnh chỗ sai (dòng trong ô nhập, hoặc dải báo trên form); không mã kỹ thuật, không đổ lỗi cho người dùng.
- Phụ đề của màn: một dòng nói màn này để làm gì; không lặp lại tiêu đề, không giải thích cách dùng.
- Hộp xác nhận: tiêu đề là câu hỏi cụ thể, nút gọi đúng việc ("Xoá bài", không phải "OK").
- Chữ thường sau chữ đầu (sentence case), không dấu chấm cuối với cụm ngắn, có dấu chấm với câu đủ.

## Hiện trạng (đếm trên mã)
- 105 toast có chữ cố định: 59 thành công, 37 lỗi, 9 thông tin. Trung vị 5 ký tự, 90% dưới 52, dài nhất 89.
- 86 toast không dấu câu cuối, 17 có dấu chấm, 2 có "!", 4 mở đầu "Lỗi:", 1 có hai câu.
- 55 toast mở đầu "Đã …" (đúng chuẩn, giữ).
- Phụ đề (`PageHeader description`): chỉ 1 màn dùng (Bài viết, 59 ký tự); phần lớn màn không có.
- Còn các chuỗi ngoài toast: lỗi từ server (`errors.ts`), thông báo trong app (`domain/events.ts`), hộp xác nhận, màn trống, mail.

## Quy tắc đề xuất
| Loại | Quy tắc | Ví dụ |
|---|---|---|
| Toast thành công | "Đã" + việc, tối đa khoảng 40 ký tự, không dấu cuối | "Đã duyệt bill #12" |
| Toast lỗi | việc không làm được + lý do ngắn; lỗi cần xử lý đi vào form, không vào toast; hiện 10 giây | "Không gửi được mail: hết hạn mức" |
| Thông báo trong app | tiêu đề là sự việc, thân một câu, có số tiền và tên | "Bill #12 đã duyệt" / "An đã ứng 120.000 đ, phần của bạn 40.000 đ" |
| Phụ đề màn | tối đa một dòng khoảng 60 ký tự, chỉ khi tiêu đề chưa đủ rõ | "Tin tức, thông báo và sự kiện trên trang công khai" |
| Màn trống | nói thiếu gì + một việc làm tiếp | "Chưa có bill. Tạo khoản đầu tiên." |
| Hộp xác nhận | tiêu đề câu hỏi, nút gọi đúng việc | "Huỷ bill #12?" / nút "Huỷ bill" |
| Bỏ hẳn | "Vui lòng", "!", "Lỗi:" đầu câu, câu thứ hai giải thích điều hiển nhiên (như câu "Sai nhiều lần liền thì phải đợi 15 phút" đã bỏ ở đăng nhập) |  |
Có test chặn: toast quá 60 ký tự, kết bằng "!", mở đầu "Lỗi:", chứa "Vui lòng" (cùng kiểu `no-separators.test.ts`).

## Thuật ngữ mới (anh chỉ thị 27/10/2026)
Cả hai chỉ thị này vào bảng thuật ngữ `docs/wording.md` của Plan BE.
1. **"Nợ" bỏ, dùng "khoản cần thanh toán" (nhìn từ người phải trả) và "khoản chưa thanh toán" (nhìn từ người nhận, hoặc số liệu chung).** Có khoảng 50 chuỗi người dùng đọc thấy chữ nợ, ví dụ:
   - "Bạn cần trả" giữ (đã đúng); "Người khác nợ bạn" thành "Khoản chưa thanh toán của người khác" (đề xuất ngắn hơn: "Chưa thanh toán cho bạn");
   - "Tổng nợ" thành "Tổng chưa thanh toán"; "Còn nợ" thành "Chưa thanh toán"; "Top nợ" thành "Chưa thanh toán nhiều nhất"; "Báo cáo nợ" thành "Báo cáo thanh toán";
   - "Nhắc nợ" thành "Nhắc thanh toán" (đã có sẵn ở vài chỗ); "Không có khoản nợ nào" thành "Không có khoản cần thanh toán"; "bạn không còn nợ khoản này" thành "bạn không cần thanh toán khoản này".
   Chỗ cần cân nhắc: "Người còn nợ" thành "Người chưa thanh toán"; mã khoá nội bộ (`LEAVER_OWES`, `totalDebt`) giữ, chỉ đổi chữ hiển thị.
2. **"Tạo bill".** Anh gợi ý "tạo khoản thanh toán" hoặc từ tương tự, cần ngắn. Ba lựa chọn:
   | | Nút | Ưu | Nhược |
   |---|---|---|---|
   | A | "Tạo khoản thu" | ngắn (13 ký tự), đúng góc nhìn người ứng tiền | hoàn ứng quỹ (chi) không khớp |
   | B | "Tạo khoản chi" | khớp bước "Khoản chi" trong form | người trả thấy là "chi" của người khác |
   | C | "Tạo khoản thanh toán" | đúng ý anh, khớp "khoản cần/chưa thanh toán" | 20 ký tự, hơi dài trên điện thoại |
   | D | "+ Thu/Chi" (anh gợi ý 27/10/2026) | ngắn nhất, một nút cho cả hai loại; khớp hai thẻ đầu form: "Thu" là bill chia cho thành viên, "Chi" là hoàn ứng từ quỹ | "Thu/Chi" là từ kế toán, thành viên mới có thể chưa quen; không nói được đây là khoản của mình hay của quỹ |
   Đề xuất **D** làm nhãn nút và menu (anh vừa chọn hướng này), tiêu đề màn vẫn là "Tạo khoản thanh toán" (C) để nói rõ việc; ở chỗ chật (thanh dưới điện thoại) chỉ dấu "+" kèm "Thu/Chi". Danh từ "bill" ở 257 chuỗi khác (Duyệt bill, Bill tôi tạo, Bill chờ duyệt, mail, thông báo) đổi cùng, thành "khoản thanh toán" khi đứng một mình và "khoản" khi đã rõ ngữ cảnh. Menu `Tạo bill` thành "Tạo khoản". Đường dẫn `/create-bill` và mã nội bộ giữ nguyên.

## Làm gì (mỗi mục một commit, sau khi anh duyệt)
1. Bảng thuật ngữ và quy tắc viết trong `docs/wording.md` (gộp vào mục 1 của Plan BE), ghi vào `docs/decisions.md`.
2. Đổi "nợ" ở khoảng 50 chuỗi (danh sách đầy đủ ở lúc làm) và đồng bộ mail, thông báo trong app.
3. Đổi "Tạo bill" và danh từ "bill" theo lựa chọn của anh, gồm menu, nút, hộp xác nhận, mail, thông báo.
4. Rà 105 toast và các lỗi server theo bảng quy tắc, rút các câu dài.
5. Test chặn chữ cũ và toast sai chuẩn.
Không đổi: mã nội bộ, đường dẫn, tên bảng, khoá cấu hình.

## Cần anh chốt
1. Lựa chọn tên cho "Tạo bill": A, B, C hay D "+ Thu/Chi" (anh gợi ý D; đề xuất D cho nút và menu, C cho tiêu đề màn).
2. Có đổi luôn danh từ "bill" ở khắp nơi (257 chuỗi) hay chỉ đổi nút "Tạo bill" (đề xuất đổi khắp nơi, vì nút một tên mà màn khác một tên sẽ lệch).
3. "Người khác nợ bạn" thành "Chưa thanh toán cho bạn" (đề xuất) hay "Khoản chưa thanh toán của người khác".

# Plan BN: Chọn nhiều kiểu Claude (CHỜ DUYỆT)

> **Nhánh đề xuất:** `feat/select-mode`, tách từ `feat/approvals-tabs` (phần hộp khoản dựa trên Plan BV);
> một PR riêng, xếp sau PR #12.

## Yêu cầu (24/10/2026, mở rộng 27/10/2026)

Như danh sách đoạn chat của Claude: một nút **Chọn** ở đầu danh sách; bấm vào thì mỗi dòng hiện ô tick
(bấm cả dòng là chọn); đã chọn ít nhất một dòng thì hiện thanh thao tác cho cả nhóm. Bổ sung 27/10:
bỏ nút "Xác nhận cả N phần" trong hộp khoản, thay bằng Chọn; và áp cùng một kiểu cho mọi màn có
danh sách với thao tác trên nhiều dòng.

## Cách hoạt động (một kiểu cho mọi nơi)

- Đầu danh sách có nút **Chọn**. Bấm: nút thành **Xong**, mỗi dòng hiện ô tick ở bên trái, bấm cả dòng
  là chọn/bỏ chọn, nút và liên kết riêng của dòng tạm tắt (bấm vào dòng không mở chi tiết nữa).
- Thanh thao tác hiện khi có ít nhất một dòng được chọn: "Đã chọn N", **Chọn tất cả** (những dòng đang
  hiện, theo bộ lọc và trang), các thao tác dùng được cho nhóm, **Bỏ chọn**. Esc hoặc Xong thì thoát
  chế độ chọn (trong hộp thoại, Esc thoát chọn trước, lần sau mới đóng hộp: `preventDefault`).
- Chỗ đặt thanh: trên trang thì dính đáy vùng nội dung (trên thanh menu dưới của điện thoại, `pb-safe`);
  trong hộp thoại thì dính đáy phần thân, ngay trên chân hộp.
- Mỗi dòng chọn chỉ cho thao tác nó làm được (quyền và trạng thái do máy chủ tính, như đã có). Khi các
  dòng cần thao tác khác loại, chọn dòng đầu thì **khoá loại**: dòng khác loại mờ đi kèm lý do, nên
  không bao giờ có nhóm lẫn lộn.
- Thao tác chạy từng dòng qua đúng hành động và đúng luật máy chủ như làm một dòng (cách Cài đặt Thành
  viên đã làm), có "Đang làm 3/7", dòng bị từ chối được liệt kê kèm lý do, phần còn lại vẫn làm.
  **Không thêm hành động API nào.** Việc cần xác nhận (từ chối, ghi tiền mặt, xoá) hỏi một lần cho cả nhóm.
- Đọc màn hình: ô tick có nhãn tên dòng, vùng "Đã chọn N" là `aria-live`, thanh thao tác là `role="toolbar"`.
- Thành phần chung: `hooks/use-selection.ts` (thuần, có test: chọn, bỏ, chọn tất cả, tỉa dòng đã biến
  mất, khoá loại), `components/ui/SelectToggle`, `components/ui/SelectionBar`, ô tick của dòng
  (`SelectRow`). Ghi một luật ngắn vào `.agents/rules/ui-conventions.md`.

## Các bước (mỗi bước một commit, thử ở staging trước)

0. Thành phần chung và test của `use-selection`.
1. **Hộp khoản (Plan BV)**: bỏ nút "Xác nhận cả N phần" trong "Việc của bạn". Đầu mục "Người trong
   khoản" có nút Chọn (chỉ hiện khi người xem có thao tác nào làm được). Ở chế độ chọn, dòng làm được
   thao tác mới có ô tick; loại là một trong hai: **phần đã báo thanh toán** (thanh: "Xác nhận đã nhận N",
   "Chưa nhận được N", hỏi lý do một lần), hoặc **phần chưa ai báo** (thanh: "Ghi đã nhận tiền N", kèm
   cảnh báo nêu tên những người chưa báo). Nút Xác nhận từng dòng khi không ở chế độ chọn giữ như cũ.
2. **Cài đặt, Thành viên**: đổi ô tick luôn hiện thành Chọn + thanh chung; giữ nguyên mọi thao tác hiện có
   (mail đặt lại mật khẩu, thêm/bỏ vai trò, Ban, alumni, khoá/mở khoá, chọn lại những người vừa nhập CSV).
3. **Duyệt, Cần xử lý**: chọn nhiều khoản cùng loại: "Duyệt N khoản mới" và "Từ chối N khoản" (khoản mới),
   "Xác nhận mọi phần của N khoản" (khoản mình ứng), "Đã hoàn tiền N khoản" (quỹ trả người ứng).
4. Các danh sách khác có thao tác nhiều dòng thật sự (đề xuất, em chỉ làm khi anh đồng ý từng mục):
   - **Thông báo**: "Đánh dấu đã đọc N" (thông báo cần xác nhận vẫn không đọc được kiểu này).
   - **Bài viết**: đổi danh mục N bài, huỷ hẹn giờ; xoá nằm trong menu ⋯ (thao tác nguy hiểm).
   - **Gửi mail, danh sách đợt gửi**: Tạm dừng, Gửi tiếp N đợt; **bảng người nhận**: Gửi lại N người lỗi.
   - **Thu/Chi, Của tôi**: "Nhắc người chưa trả" cho N khoản (mỗi khoản vẫn theo luật một lần mỗi ngày,
     khoản bị từ chối được liệt kê).
5. (XONG 28/10/2026: test thuần của `use-selection` và `lib/selection`, `selection-lists.test.ts` chặn ô tick tự dựng, test API `retry-chosen`, `AGENTS.md` và `ui-conventions.md` đã ghi) Kiểm thử và tài liệu: test thuần của `use-selection`, test đọc mã chặn việc tự dựng ô tick chọn
   nhiều ngoài thành phần chung ở các màn trên, cập nhật `AGENTS.md` và `ui-conventions.md`.

## Không làm

- Không chọn xuyên trang (Chọn tất cả chỉ những dòng đang hiện); không chọn ở bảng Kanban công việc;
  không đổi ô tick trong biểu mẫu (chọn thành viên khi tạo khoản, thêm người vào dự án, Ban): đó là chọn
  giá trị cho một biểu mẫu, không phải thao tác trên nhiều dòng.

## Cần anh quyết

1. Mục 4: ĐÃ CHỐT, làm cả bốn (Thông báo, Bài viết, Gửi mail, Thu/Chi) theo lệnh hoàn thiện plan. "Gửi lại N người lỗi" theo từng người cũng làm: không thêm hành động API mới, chỉ cho `retryCampaign` nhận thêm danh sách người đã chọn (tối đa 50, chỉ đưa lại đúng những người đang lỗi; bỏ qua thì vẫn gửi lại cả đợt như cũ).
2. ĐÃ CHỐT, khoá loại ở mọi danh sách (`pickable(lock, kind)`): dòng khác loại không có ô tick và nói lý do, nên không bao giờ có nhóm lẫn lộn.

# Plan BM: Mail bill và đồng bộ tức thì (ĐÃ DUYỆT 24/10/2026)

> **Trạng thái:** ĐÃ LÀM, lên production 24/10/2026 (version `2b9b187c`). Branch: `fix/bill-notice`.
>
> **Bổ sung khi duyệt:** mail phải đến đủ và đúng mọi người trên bill; bấm gửi thì đóng hộp ngay
> và hiện tiến trình; hệ thống tự đảm bảo gửi đủ; xong hay lỗi thì bill hiện trạng thái cho người
> tạo; mọi thao tác trên bill đồng bộ tức thì trên mọi màn, không cần F5.
>
> **Thiết kế đã làm (thay mục 1 bên dưới):** bảng `bill_mails` (migration 0038), mỗi người một dòng
> cho mỗi loại mail (thông báo, nhắc nợ), trạng thái chờ gửi, đã gửi, lỗi, bỏ qua (đã trả trước khi
> mail đi). Màn hình gửi từng đợt và hiện "Đang gửi mail Bill #18: 6/15"; việc 5 phút một lần gửi
> nốt dòng nào còn chờ quá 1 phút và thử lại dòng lỗi (tối đa 3 lần). Bill hiện kết quả từng loại
> mail, người lỗi kèm lý do và nút Gửi lại cho người lỗi; Bill tôi tạo đánh dấu bill có mail lỗi.
> Mọi thao tác ghi trên bill đẩy một tín hiệu qua kênh trực tiếp tới người tạo, người ứng, người
> trên bill và người duyệt (cả máy khác của người thao tác), và màn đang mở đọc lại ngay.

## Lỗi được báo (24/10/2026)

Bill #18 "Ăn uống sau phỏng vấn" (Đạt Lê tạo lúc 20:20 ngày 18/10/2026, 18 người, 15 người chưa
trả). Minh Thư báo: không nhận được mail, và không thấy khoản cần trả ở màn hình chính.

## Đã kiểm tra (production chỉ đọc, staging thử thật)

| | Kết quả |
|---|---|
| Phần chia của Minh Thư | Có: 67.000đ, CHƯA TRẢ, bill ở trạng thái OPEN |
| Máy chủ trả gì cho Cá nhân | Câu truy vấn của `getMyDebts` trả đúng khoản này |
| Nhật ký mail của bill #18 | **Không có dòng NOTIFY_BILL nào**. Bill #17 (16/10, cùng người tạo, trước thay đổi 17/10) có "sent=8" |
| Staging, tab để mở | Tạo bill có hoá đơn rồi gửi mail: "Đã gửi mail thông báo cho 1 người" (đúng) |
| Staging, đóng tab ngay sau "Đã tạo bill" | Bill #109 có, **mail không đi**, không ai được báo |
| Staging, thành viên mất mạng 20 giây khi bill được tạo | Có mạng lại: chuông tăng số, **Khoản cần trả không có bill**; F5 mới hiện |

## Nguyên nhân

1. **Mail.** Từ 17/10/2026, máy chủ không gửi mail lúc tạo bill nữa: màn hình của người tạo tải
   hoá đơn lên xong mới xin gửi (`NOTIFY_NEW`). Nếu người tạo đóng tab, khoá máy hay chuyển ứng
   dụng trong vài giây đó, yêu cầu không đi (hoặc bị cắt giữa chừng) và mail mất hẳn, không ai biết.
   Sau 15 phút chỉ người duyệt gửi lại được, bằng tay.
2. **Khoản không hiện.** Khoản tiền không đọc lại khi quay về tab (`refetchOnWindowFocus: false`
   cho cả app). Khi kênh trực tiếp nối lại, app chỉ đọc lại công việc, số đếm và thông báo
   (`refresh` trong `contexts/live.tsx`), không đọc lại khoản tiền. Điện thoại để Cá nhân mở rồi
   ngủ thì lỡ tin bill mới và cứ hiện danh sách cũ cho đến khi F5 hay sang màn khác.

## Sửa (mỗi mục một commit)

1. **Mail do máy chủ giữ, không do tab** (migration 0038: `bills.notice_pending_at`).
   - Tạo bill có tick gửi mail và bill OPEN: ghi `notice_pending_at`. Duyệt một bill chờ duyệt vẫn
     gửi ngay như hiện nay.
   - `NOTIFY_NEW` nhận việc bằng một `UPDATE … WHERE notice_pending_at IS NOT NULL RETURNING`
     (thay khoá KV): bấm hai lần hay máy chủ và màn hình cùng gửi cũng không ai nhận hai mail.
   - Việc 5 phút một lần (`mailTick`) gửi mọi bill còn treo quá 2 phút. Tab có đóng thì mail vẫn đi,
     chậm nhất khoảng 7 phút. Mỗi lần ghi một dòng NOTIFY_BILL như cũ.
   - Màn hình xin gửi mail **trước** khi tải hoá đơn (mail không chứa hoá đơn), nên khoảng thời
     gian dễ mất ngắn hẳn.
2. **Khoản tiền đọc lại khi app thức dậy.**
   - Kênh nối lại: đọc lại cả khoản của tôi và các danh sách Duyệt đã đọc trước lần nối đó (cùng
     quy tắc `before`, chỉ màn đang mở mới gửi yêu cầu).
   - Quay về tab sau hơn 30 giây: khoản của tôi và Duyệt đọc lại (chỉ hai truy vấn này, không bật
     lại cho cả app).
3. **Test.** Unit: nhận việc gửi mail chỉ một lần; bill không tick, bill chờ duyệt và bill hoàn ứng
   không bao giờ treo; `mailTick` gửi bill treo quá 2 phút; `refresh` đọc lại khoản tiền. Staging:
   chạy lại hai kịch bản trên (đóng tab thì mail đến trong 7 phút; mất mạng rồi có lại thì bill hiện,
   không cần F5).

## Việc trước mắt cho bill #18 (không cần code, anh quyết)

- Một người duyệt mở bill #18, bấm **Gửi lại thông báo**: mail đi tới **15 người còn chưa trả**.
- Minh Thư tải lại trang (hoặc mở lại ứng dụng) là thấy khoản 67.000đ.

## Cần anh chốt

1. Mail treo được gửi sau **2 phút** (đề xuất), hay đợi đủ 15 phút như giới hạn hiện nay?
2. Có gửi lại mail bill #18 cho 15 người chưa trả không? (Em không tự bấm vì mail đi tới người thật.)

# Plan BO: Kế hoạch tổng thể hoàn thiện hệ thống (CHỜ DUYỆT)

Yêu cầu 27/10/2026: "1 plan tổng thể để hoàn thiện hệ thống". Rà các plan chưa hoàn thiện, anh chốt từng plan bằng câu hỏi, và
đây là **một plan duy nhất** gồm: đóng việc treo, làm tiếp AR, BE, U, rồi xếp phần "Chưa làm" của `STATUS.md` vào đợt sau.
Không còn plan nào khác đang mở sau khi plan này được duyệt. Đã chốt:

| Plan | Quyết định | Việc |
|---|---|---|
| P (bình luận task, tab Lịch sử, nhắc @) | ĐÓNG | Không làm. Plan AT đã làm lại hộp task |
| AU mục 4–5 (bớt request) | ĐÓNG | Không làm, coi AU xong ở mục 1–3 |
| F (mô tả Vòng 1, video recap HBAAC) | ĐÓNG | Bỏ. Nếu cần, nhập tay ở Cài đặt, Nội dung trang, HBAAC |
| AH | đã thay bằng BE | Không làm |
| AR (siết chặt hoá đơn) | DUYỆT VÀ LÀM | Mục "Làm AR" dưới đây |
| BE (chuẩn hoá từ ngữ) | DUYỆT VÀ LÀM | Chấp nhận cả 6 đề xuất ở mục "Cần anh chốt" của BE |
| U phần 1–3 (nền dữ liệu, kỳ thời gian, xuất BI) | LÀM NGAY | Viết lại cho khớp Ban đã có, mục "Làm U" dưới đây |

## Nguyên tắc: không xung đột với `main`, không đụng phần đã xong (anh dặn 27/10/2026)

- Mỗi plan một nhánh, **tách từ `main` mới nhất**, mỗi mục một commit. Trước khi lên staging và trước khi gộp: kéo `main` về
  và rebase; xung đột nào thì giải ngay trên nhánh, không để sang `main`.
- Gộp vào `main` bằng fast-forward sau khi anh duyệt, như Plan BL. Production chỉ nhận commit đã chạy trên staging.
- **Phần đã hoàn thiện thì để nguyên**: không viết lại, không "tiện tay" sửa. Gồm Plan A đến BL đã ĐÃ LÀM hoặc ĐÃ LÊN PRODUCTION,
  U phần 0 (giờ VN), Ban (Plan AL), phân quyền Plan AS. Chỉ sửa chỗ nào việc mới bắt buộc phải đổi, và nói rõ chỗ đó trong commit.
- Hai nhánh không sửa chung một file khi tránh được: làm tuần tự AR, rồi BE, rồi U (BE đi qua rất nhiều file, nên đứng sau AR
  để không xung đột với các chuỗi mới của AR, và đứng trước U).
- Số migration lấy theo `main` lúc làm (hiện mới tới 0037), không giữ số cũ trong plan (AR ghi 0035 đã bị Plan AY dùng).

## Thứ tự

0. **Đóng** (chỉ tài liệu, một commit): ghi các plan trên là ĐÃ ĐÓNG (đã sửa ở phần đầu file này), cập nhật `STATUS.md` (Plan BL
   và các plan đã đóng). Không động tới nhánh trên GitHub.
1. **Việc nhỏ anh giao 27/10/2026** (mục "Việc nhỏ" dưới đây).
2. **NHÁP BILL**: tự lưu bản nháp bill trên tài khoản (mục "Làm NHÁP BILL" dưới đây). Làm trước AR vì cùng màn Tạo bill.
3. **LIVE**: hoàn thiện cập nhật liền mạch (mục "Làm LIVE" dưới đây), làm trước AR vì thông báo mới của AR đi qua kênh này.
4. **AR**, rồi staging, anh duyệt, rồi production.
5. **BE**, cùng cách.
6. **U** phần 1, phần 2, phần 3, mỗi phần một nhánh, cùng cách.

Mỗi bước lên staging cho anh xem, anh duyệt rồi mới production. Trước bước đầu tiên cần anh cho biết commit nào đang chạy trên
staging và production từ lần deploy 24/10 (xem "Điều kiện trước khi deploy" ở cuối mục này).

## Việc nhỏ (anh giao 27/10/2026)

1. **Bỏ chữ "Đang cập nhật trực tiếp" ở Công việc**: ĐÃ LÀM trên nhánh `fix/tasks-live-text` (chấm xanh/xám và tooltip còn, chữ chỉ để
   trình đọc màn hình; typecheck và 362 test frontend qua). Chưa commit, chưa lên staging.
2. **Màn Duyệt, các tab có dòng hướng dẫn** ("Xác nhận tiền đã về tài khoản của bạn trước khi duyệt." và các câu tương tự): hiện trong
   khung xanh có biểu tượng thông tin, y hệt khung ở tab Quỹ cần hoàn, ở mọi khổ màn (trước đây là chữ trơn và ẩn trên điện thoại).
   ĐÃ LÀM trong cùng nhánh, chưa xem bằng mắt trên trình duyệt.
3. **Gỡ "Ghi chú bàn giao" hoàn toàn, kể cả bảng dữ liệu** (anh chọn 27/10/2026), CHƯA LÀM vì có migration xoá bảng:
   - Giao diện: khối "Ghi chú bàn giao" ở hồ sơ thành viên (`MemberProfilePage.tsx`), khối "Ghi chú bàn giao theo vai trò" ở trang Gen
     (`GenerationsPage.tsx`).
   - Contract và API: các action và kiểu liên quan trong `actions.ts`, `generations.ts`, handler trong `routes/handlers.ts`,
     `domain/generations.ts`, `domain/membership.ts`, `domain/roles.ts`, hook trong `services/queries.ts` và `keys.ts`.
   - Dữ liệu: migration mới xoá bảng `handover_notes` (số migration theo `main` lúc làm). Theo `deploy.md`: xuất sao lưu D1, ghi mốc
     Time Travel và đếm dòng bảng trước khi áp lên production. Xoá bảng không khôi phục được ghi chú đã viết, ngoài bản sao lưu.
   - Tài liệu: sửa đoạn về `handover_notes` trong `AGENTS.md`, `docs/decisions.md`, `STATUS.md`.
   - Test: sửa test contract đếm số action (`api/test/contract.test.ts`) và các test liên quan.

## Làm NHÁP BILL: tự lưu bản nháp bill trên tài khoản (anh giao 27/10/2026)

Yêu cầu: bản nháp bill được lưu trên tài khoản của người tạo, đến khi người đó cập nhật thông tin mới hoặc xoá hết thông tin cũ thì thôi
(tự lưu, "auto save draft").

**Hiện trạng:** bản nháp nằm trong `sessionStorage` theo thành viên (`bill-draft.ts`, Plan AX), sống đến khi đóng tab, không sang máy khác,
không có ảnh hoá đơn. Bài viết đã có nháp trên máy chủ làm mẫu (`post_drafts`, `domain/post-drafts.ts`, Plan Z).

**Làm gì (mỗi mục một commit, nhánh `feat/bill-draft`):**

1. **Bảng `bill_drafts`** (migration mới, số theo `main` lúc làm): `member_id` là khoá chính (mỗi người một nháp), `data` JSON, `saved_at` giờ VN,
   khoá ngoại tới `members` có `ON DELETE CASCADE`. Mọi câu lệnh có `member_id = ?`; một test đọc file và giữ điều đó (như `notifications.ts`).
2. **Contract và API**: `getBillDraft`, `saveBillDraft`, `deleteBillDraft`, quyền đúng bằng quyền tạo bill (thành viên hiện tại; cựu thành viên
   không có). Không action nào công khai. `domain/bill-drafts.ts` làm sạch dữ liệu như `sanitizeDraft` của bài viết: loại bill, mô tả tối đa
   500 ký tự, số tiền nguyên không âm, ngày đúng dạng, người ứng, tối đa 300 người chia (id số), cách chia và số tiền từng người, nhãn, có
   gửi mail hay không. Không lưu số tài khoản; ảnh hoá đơn lưu riêng (xem "Lưu toàn bộ trạng thái dở" ở mục 3).
3. **Màn Tạo bill tự lưu**:
   - Mở màn: đọc nháp từ máy chủ; trong lúc chờ dùng bản trong tab nếu có; bản nào mới hơn (theo giờ lưu) thì thắng.
   - Gõ hoặc đổi gì (kể cả sang bước khác): 3 giây sau lần đổi cuối thì lưu (một yêu cầu, ghi đè nháp cũ). Đóng tab hoặc chuyển trang thì lưu ngay bằng `keepalive`.
   - **Xoá hết** thông tin (không còn số tiền, mô tả, người nào, đúng `hasContent`) thì xoá nháp trên máy chủ.
   - Tạo bill xong thì xoá nháp.
   - Dòng nhỏ "Đã lưu nháp lúc 14:05" và "Chưa lưu được, sẽ thử lại" khi mất mạng; mất mạng thì nháp vẫn nằm trong tab và lưu lại khi có mạng.
   - Bản nháp khôi phục vẫn qua bước kiểm tra hiện có (người đã rời CLB hoặc chưa đủ tài khoản ngân hàng bị bỏ ra khỏi nháp, có báo).
   - Hai máy cùng sửa: bản lưu sau cùng thắng, không gộp.
   - **Nháp dở dang là bình thường** (anh nói 27/10/2026: thường chọn danh sách thành viên trước, điền nốt thông tin sau, có thể để vài ngày):
     nháp có mỗi danh sách người cũng được lưu (`hasContent` đã tính người đã chọn), không đòi số tiền hay mô tả. Mở lại thì form vào
     đúng bước đầu tiên chưa xong (`reachableStep`, giữ thứ tự bước cũ theo anh chọn 27/10/2026), danh sách người còn nguyên. Trên màn
     Tạo bill có dòng "Bạn có bản nháp (N người, lưu lúc …)" với nút Xoá nháp.
   - **Lưu toàn bộ trạng thái dở** (anh dặn 27/10/2026): nháp giữ đủ mọi thứ form đang có, không bỏ trạng thái nào vì "chưa xong":
     loại bill, mô tả, số tiền, ngày, người ứng, người chia **theo thứ tự đã tick**, cách chia (đều hay riêng lẻ), **số tiền riêng từng
     người kể cả khi chưa có tổng**, nhãn sự kiện hoặc dự án, có gửi mail không, và **bước đang đứng** (`?step=`). Mở lại thì vào đúng bước đó
     nếu bước ấy mở được, không thì vào bước đầu tiên chưa xong (`reachableStep`). Các bước đã xong vẫn gập lại thành một dòng như cũ.
     Bỏ ý trước đó "chưa có tổng thì cách chia về chia đều".
   - **Ảnh hoá đơn nằm trong nháp** (hiểu "toàn bộ" là gồm cả ảnh; anh không muốn thì nói): ảnh chọn xong được tải ngay lên R2 riêng của
     nháp (`bill-draft/<member>/<sha256>`, không bao giờ khớp mẫu khoá công khai, cùng quy tắc ảnh hoá đơn là riêng tư), bảng
     `bill_draft_files` ghi khoá, loại, kích thước, tối đa 5 tệp như bill. Tạo bill thì các tệp này được gắn vào bill mới (không tải lại);
     gỡ ảnh khỏi nháp, xoá nháp hoặc thay nháp thì xoá tệp tương ứng khỏi R2. Có test: khoá nháp không được phục vụ qua đường công khai,
     chỉ chủ nháp đọc được.
4. **Kiểm thử**: unit test làm sạch (giá trị xấu, quá dài, thiếu trường), test phạm vi `member_id`, test thuần cho "bản nào thắng" và "khi nào xoá",
   rồi thử bằng hai trình duyệt trên staging (viết nháp ở máy này, mở ở máy kia; xoá hết thì máy kia không còn nháp).
5. **Tài liệu**: sửa câu về nháp bill trong `AGENTS.md` ("kept for the tab's life") và ghi quyết định vào `docs/decisions.md`.

Không đặt hạn xoá nháp (đúng lời anh: lưu đến khi cập nhật hoặc xoá hết). Mỗi người một dòng nên không phình. Công sức: khoảng nửa ngày.

Cần anh chốt: (a) **một nháp mỗi người** cho cả hai loại bill (chia tiền và hoàn ứng), hay mỗi loại một nháp; em đề xuất một nháp, mở lại bill loại nào
thì theo loại đó. (b) ~~Ảnh hoá đơn không nằm trong nháp~~ **Đổi 27/10/2026:** anh dặn lưu toàn bộ trạng thái dở, nên ảnh nằm trong nháp (R2 riêng + bảng
`bill_draft_files`); tốn thêm dung lượng R2 và công sức khoảng nửa ngày nữa (cả mục khoảng 1 ngày). Anh không muốn lưu ảnh thì nói.

## Làm LIVE: hoàn thiện cập nhật liền mạch (anh giao 27/10/2026: "hoàn thiện phần webhook cho các tính năng"; ĐÃ LÀM 20/11/2026: `api/src/live/effects.ts` liệt kê cả 118 action ghi, khung `stale` tới người có quyền đọc; tiến độ gửi mail do cron vẫn hỏi định kỳ)

**Anh chốt 27/10/2026: chọn cách nào hợp hệ thống nhất, không cần webhook HTTP. Em chọn WebSocket qua Durable Object**, vì kênh đã chạy
ổn cho việc, thông báo và điểm danh, nằm trong gói Free, không mở cổng công khai nào mới (SSE hay webhook HTTP đều không đẩy được tới trình
duyệt đang mở nếu không có thêm một lớp giữ kết nối).

Hệ thống không dùng webhook HTTP. Cập nhật liền mạch đi qua **WebSocket và Durable Object**: `TaskHub` cho cả CLB (việc, thông báo,
số đếm), `EventLive` cho điểm danh từng sự kiện. Dưới đây gọi là "đẩy trực tiếp".

**Đã rà (mới đếm lệnh đẩy trong từng file `api/src/domain`, chưa đọc từng luồng):**

- Đã đẩy trực tiếp: việc và dự án (`pushTasks`, 9 chỗ), thông báo trong app và tiền (bill, thanh toán, hoàn ứng, qua `inbox.deliver` và
  `staleAfter`), điểm danh (`EventLive`), khoá hoặc cựu thành viên (đóng socket).
- Chưa có lệnh đẩy nào trong: `teams.ts` (đổi Ban), `docs.ts` (tài liệu), `campaigns.ts` và `mail-forms.ts` (tiến độ gửi mail, tự lấy bằng
  hỏi định kỳ), `settings.ts`, `posts.ts` (công khai, bộ nhớ đệm 60 giây theo thiết kế, không đẩy).
- Hỏi định kỳ thay vì đẩy: số đếm chờ duyệt (`getPendingCounts`, 5 phút khi kênh mở), tiến độ đợt gửi mail, danh sách form tự động (60 giây).
- Lấy dữ liệu của Google Form là hỏi định kỳ mỗi 5 phút (cron), không phải webhook: giữ nguyên, vì đã chốt "không mở cổng nào cho Google"
  (`AGENTS.md`, mục Google Sheets). Muốn có webhook thật từ Google thì đó là quyết định riêng, mở một cổng công khai mới.

**Làm gì (mỗi mục một commit, nhánh `feat/live-complete`):**

1. **Rà đủ trước khi sửa**: một bảng liệt kê mọi action ghi trong contract và hiệu ứng trực tiếp của nó (đẩy, thông báo, hay chỉ hỏi định kỳ,
   kèm lý do). Một test giữ bảng này: thêm action ghi mà không khai báo thì build hỏng (cùng kiểu test đang giữ "mọi ghi vào task phải tăng
   revision và đẩy").
2. **Một khung đẩy chung "đọc lại"** `{ kind: 'refresh', keys }` qua kênh của từng thành viên (dùng đường `/notify` sẵn có của `TaskHub`),
   người nhận chỉ đọc lại những truy vấn đang mở trên màn hình. Người nhận được chọn theo quyền đọc, như `pushTasks`: chỉ đẩy tới ai đã
   được phép đọc, nội dung đẩy chỉ là khoá cần đọc lại, không chứa dữ liệu.
3. **Gắn vào các tính năng còn thiếu** (theo kết quả mục 1, dự kiến): đổi Ban và thêm bớt người trong Ban (dữ liệu app, danh sách thành viên),
   tài liệu (danh sách và trang tài liệu), sự kiện tạo, sửa, xoá (danh sách sự kiện, "Sắp tới" của Cá nhân), danh sách thành viên trong Cài đặt
   (khoá, cựu, đổi vai trò), tiến độ đợt gửi mail (thay hỏi định kỳ khi kênh mở), số đếm chờ duyệt cho người duyệt khi bill đổi.
4. **Công tắc**: dùng chung `TASKS_LIVE_ENABLED` (tắt thì quay về hỏi định kỳ như hiện tại, không deploy). Kênh rớt thì mọi màn quay về
   hỏi định kỳ.
5. **Chi phí gói Free**: mỗi lệnh đẩy là một yêu cầu Durable Object; gộp lệnh trong cùng một giây và đo số yêu cầu trước và sau trên staging.
6. **Kiểm thử**: unit test cho khung và cho chọn người nhận (không ai nhận khung của thứ mình không được đọc; thành viên cựu và bị khoá
   không nhận), test chặn như mục 1, rồi thử bằng hai trình duyệt trên staging (đổi ở máy này, thấy ở máy kia không cần F5).

Công sức: khoảng 1,5 ngày. Cần anh chốt: mục 3 đủ chưa, hay anh còn tính năng nào muốn liền mạch mà em chưa kể.

## Điều kiện trước khi deploy (phát hiện 27/10/2026)

Production và staging đều được deploy lại ngày 24/10/2026 từ một nơi ngoài phiên này (production `2b9b187c` lúc 14:52, staging
`e2e4aaaf` lúc 14:55), và hai bản lệch nhau (file chính khác nhau, khác cả bản `599a81b` của 19/10). `main` ở máy này vẫn là `599a81b`.
Trước khi deploy bất cứ gì, anh cho em biết commit hoặc nhánh của hai bản đó. Nếu chúng có commit chưa nằm trên GitHub thì phải đưa lên và
gộp vào `main` trước, để các nhánh ở đây tách từ đúng `main` và không xung đột. Production chỉ nhận commit đã chạy trên staging.

## Làm AR (theo Plan AR, đã chốt phương án (c))

Trạng thái code lúc viết (đã kiểm): chưa có quyền `fund.pay`, chưa có cột `opened_at`. Mặc định lấy theo đề xuất trong Plan AR: mục 7 làm,
mục 11 không bắt buộc người hoàn khác người duyệt (chỉ cần ảnh giao dịch). **Bỏ (anh dặn 27/10/2026): ngưỡng số tiền lớn 5.000.000 đ
(`BILL_LARGE_AMOUNT`, mục 8 của AR) và giới hạn ngày chi trong 90 ngày (mục 5 của AR).** Anh muốn khác thì nói, không thì em làm đúng như vậy.

1. Quyền `fund.pay` ("Chi quỹ CLB") vào danh mục quyền; chỉ người giữ nó bấm "đã hoàn" một khoản hoàn ứng, luôn kèm ảnh giao dịch;
   người giữ nó xem được tài khoản người được hoàn.
2. Bill có lợi cho chính người duyệt: không chặn, mọi người duyệt khác được báo ngay trong app kèm nút xem bill (mục 1 và 2 của AR
   đổi từ chặn sang báo). Sửa tiền, người chia, người ứng trên bill đang mở vẫn quay lại chờ duyệt.
3. Sổ nợ không lệch: không huỷ bill khi còn khoản chờ xác nhận; hoàn tác "đã trả" cần lý do (quá 30 ngày chỉ người duyệt);
   mốc quá hạn từ ngày bill mở (`opened_at`, migration mới, bill đang mở điền bằng ngày chi hiện tại; giữ phần này của mục 5 trong AR,
   chỉ bỏ giới hạn 90 ngày);
   bác "đã chuyển" kèm lý do.
4. Gỡ kẹt và chống nhầm: người duyệt xác nhận thay khi người ứng bị khoá (lý do bắt buộc, log `SETTLE_ON_BEHALF`);
   không phần chia 0 đồng; lý do tối đa 500 ký tự; cảnh báo bill trùng trong 5 phút; sửa và gửi lại bill bị từ chối;
   hoàn tác "đã hoàn" trong 24 giờ có lý do.
5. **Bill do thành viên tạo phải do core team duyệt** (anh dặn 27/10/2026: Ban Chủ nhiệm và các Trưởng ban; anh chọn giữ cả Thủ quỹ duyệt):
   - Làm bằng **vai trò**, không đọc Ban trong code (quyết định 30/09: Ban chỉ để nhóm, `api/test/teams.test.ts` giữ điều đó). Người duyệt là ai
     giữ `bills.approve`; bill của thành viên không có quyền này vào `PENDING_APPROVAL` như hiện nay, nên thông báo "bill chờ duyệt" tự tới đúng
     những người này.
   - Hiện Ban Chủ nhiệm, Thủ quỹ và Quản trị viên giữ `bills.approve`; **Trưởng ban chưa**. Thêm `bills.approve` vào vai trò "Trưởng ban"
     trong `tools/org-setup.mjs` (kèm test của công cụ), chạy trên staging trước; production cần anh duyệt riêng và cờ `--yes-production`.
     "Phó ban" không được thêm (anh chỉ nêu Trưởng ban).
   - Vai trò nào khác không giữ `bills.approve` thì không duyệt được; việc cấp quyền này vẫn qua luật chặn vượt quyền hiện có (`assertCanGrant`).
   - Luật AR (không tự duyệt khoản có lợi cho mình, chỉ báo) áp cho cả Trưởng ban như mọi người duyệt khác.
   - Cần anh biết: Trưởng ban có quyền duyệt thì cũng thấy QR và tài khoản người được hoàn ở tab Quỹ cần hoàn (quyết định 28/09 gắn việc đó
     với `bills.approve`). AR dự định chuyển phần này sang `fund.pay`; nếu làm vậy thì Trưởng ban chỉ duyệt, không xem tài khoản người nhận.
6. Kiểm thử: unit test cho từng quy tắc là hàm thuần, test tích hợp cho duyệt, huỷ, hoàn tác; cập nhật `AGENTS.md` và `decisions.md`.

Công sức: khoảng 1,5 ngày.

## Làm BE (theo Plan BE, chấp nhận cả 6 đề xuất)

task thành "việc/công việc"; "email" là địa chỉ và "mail" là thư gửi đi; "điểm danh" thay "check-in"; tên trạng thái bill, hoàn ứng, phần
chia như bảng của BE; tiền viết "100.000 đ"; "liên kết" thay "link". Làm theo các mục 1 đến hết của Plan BE (bảng thuật ngữ
`docs/wording.md`, nhãn trạng thái một nguồn `labels.ts`, tiền ngày giờ một chỗ, nút và hộp xác nhận, lỗi, test chặn từ cũ). Các
chuỗi mới của AR đi qua cùng bảng thuật ngữ. `no-separators.test.ts` vẫn phải qua.

## Làm U (viết lại Plan U phần 1 đến 3 cho khớp hiện trạng)

Ban đã xong ở Plan AL (không chức vụ, không cấp vai trò), nên bỏ mọi ý "chức vụ" và "phương án C" của quyết định 28/09. Còn lại:

- **Phần 1, sửa nền dữ liệu** (làm trước vì dữ liệu mất hôm nay là mất vĩnh viễn): Ban chủ trì và Ban phối hợp cho sự kiện và dự án;
  chụp danh sách mời sự kiện khi bắt đầu hoặc có lượt điểm danh đầu tiên; xoá mềm cho sự kiện, điểm danh bị huỷ, task, dự án,
  thông báo thu hồi, sửa bill giữ phần chia cũ; thêm mốc `task_assignees.assigned_at`, `project_members.joined_at/left_at`,
  `events.ends_at`; bảng `activity_events` (chỉ id, không nội dung). Khoảng 3 ngày (Ban phần đã làm).
- **Phần 2, kỳ thời gian:** quyền `analytics.manage`, màn Kỳ thời gian, `dim_date`, `bridge_date_period`. Khoảng 1 ngày.
- **Phần 3, xuất BI:** CSV vào R2 chạy theo cron giờ (ở giờ 0 giờ VN), khoá xuất dữ liệu thu hồi được, bảng sao như Plan U,
  hướng dẫn Power BI và Looker Studio trong Tài liệu, tài liệu "Từ điển chỉ số"; không bao giờ xuất email, số điện thoại, số tài khoản. Khoảng 2,5 ngày.
- Mỗi phần có migration riêng, sao lưu D1 và ghi mốc Time Travel trước khi áp lên production (theo `deploy.md`).

Một điểm cần anh chốt: quyết định 28/09 loại Cố vấn khỏi chỉ số, còn quyết định 30/09 (Plan AL) coi Ban Cố vấn là thành viên hiện tại.
**Đề xuất:** thành viên Ban Cố vấn vẫn nhận thông báo và điểm danh được, nhưng không tính vào tỉ lệ tham gia, task, tỉ lệ ở lại của ban và CLB.

## Đợt sau: phần "Chưa làm" của `STATUS.md` (chưa làm, cần anh chốt từng mục khi tới lượt)

Không làm trong plan này. Mỗi mục dưới đây khi tới lượt sẽ có plan riêng ngắn, chờ anh duyệt, theo `AGENTS.md`.

| Mục | Em đề xuất |
|---|---|
| Đăng ký dự thi HBAAC trên web (hiện trỏ Google Form) | Làm khi mở đợt HBAAC kế tiếp. Có ghi dữ liệu không đăng nhập, nên phải xét lại `public-surface.md` trước |
| Web Push khi không mở app | Để sau, nhu cầu chưa rõ; kênh trực tiếp và thông báo trong app đã đủ |
| Trả một phần khoản nợ; chuyển nợ người rời sang người khác | Làm sau AR (cùng vùng sổ nợ), cần anh chốt luật |
| Phân trang và tìm kiếm bill | Phân trang đã có (Plan BK, `usePaged`); chỉ còn tìm kiếm, làm nhỏ |
| Xoá cột cũ `members.role` | Làm sau U phần 1, cùng một lần dựng lại bảng cho đỡ rủi ro |
| Bộ test Playwright lưu trong repo | Làm sau cùng, khi giao diện đã yên sau BE |
| Hồ sơ thành viên mở rộng | Đã chốt là định hướng; cần anh nêu các trường trước khi lập plan |

## Công sức

AR khoảng 1,5 ngày, BE theo Plan BE, U khoảng 6,5 ngày còn lại. Mỗi plan lên staging cho anh xem trước khi nói chuyện production.

---

# Plan BL: Bỏ "Tự động" ở ô Số dòng (ĐÃ LÀM)

Yêu cầu 19/10/2026: "lược bỏ tính năng số dòng tự động", rồi bổ sung: "hard code số dòng phân trang trên các
màn hình tỉ lệ khác nhau sẵn đi". Plan BK đã cho ô Số dòng ở chân mọi danh sách dài có 5 lựa chọn: Tự động (n),
10, 20, 50, 100, mặc định là Tự động (đo chiều cao màn hình lúc chạy để vừa một trang).
Sau Plan BL: ô chỉ còn 10, 20, 50, 100, và **số dòng mặc định lấy từ một bảng cố định theo khổ màn hình**,
không đo gì lúc chạy. Ai đã chọn số riêng thì số đó thắng bảng, như trước.

## Cần anh duyệt: bảng số dòng mặc định

Khoá theo chiều rộng và chiều cao cửa sổ (các khổ repo vẫn kiểm: 360, 390, 768, 1280, 1920 và laptop thấp
1366x657). Mọi giá trị nằm trong 10/20/50/100 để ô chọn luôn hiện đúng số đang dùng:

| Khổ | Điều kiện | Số dòng |
|---|---|---|
| Điện thoại | rộng dưới 640 px | 10 |
| Máy tính bảng | 640 đến 1023 px | 10 |
| Laptop / màn thấp | từ 1024 px, cao dưới 800 px (gồm 1366x657) | 10 |
| Máy tính | từ 1024 px, cao 800 px trở lên (gồm 1280x800, 1920x1080) | 20 |
| Màn lớn | rộng từ 2560 px và cao từ 1300 px | 50 |

Cơ sở: một dòng bảng cao khoảng 45 đến 65 px, thẻ trên điện thoại 90 đến 150 px; vùng danh sách trên laptop thấp
chứa chừng 8 đến 10 dòng, trên 1920x1080 chừng 14 đến 18 dòng. Anh sửa số nào trong bảng cũng chỉ là đổi một
hằng số. Nếu muốn khoá riêng theo từng danh sách (ví dụ Nhật ký nhiều hơn Thành viên) thì nói, em thêm cột.

## Hiện trạng

- `frontend/src/lib/paging.ts`: `PageSize = 'auto' | 10 | 20 | 50 | 100`, `fitRows`, `AUTO_MIN`, `AUTO_MAX`,
  `parseSize` nhận chữ `auto`.
- `frontend/src/hooks/use-paged.ts`: mặc định `'auto'`; có cả khối `useLayoutEffect` đo chiều cao
  (`ResizeObserver`, `fit`, `BAR`) chỉ để phục vụ Tự động; trả về `auto: fit.rows`; `minHeight` dùng `fit.rowHeight`.
- `frontend/src/components/ui/PageBar.tsx`: `<option value="auto">Tự động ({auto})</option>`.
- `frontend/src/lib/paging.test.ts`: khối test `rows per page, automatic` và một dòng `parseSize('auto')`.
- 13 màn dùng `usePaged` (Thành viên, Bài viết, Cá nhân, Thư viện ảnh, Thông báo đã gửi, Thống kê thành viên,
  Gửi mail x2, Nhật ký, Sự kiện x2, Tài liệu, Duyệt). Tham số `rowEstimate` của chúng chỉ phục vụ Tự động
  và chiều cao tối thiểu của danh sách.
- Chỉ dẫn trong comment: `PagedCards.tsx`, `Portal.tsx`, `ClubActivity.tsx`, `PageBar.tsx`, `use-paged.ts`, `paging.ts`.
- Tài liệu: `AGENTS.md` không nhắc Tự động; `STATUS.md` dòng 25 nhắc "số dòng Tự động" (lịch sử, giữ nguyên);
  `.agents/rules/ui-conventions.md` có dòng "rows per page (Tự động fits the screen, or 10, 20, 50, 100 ...)" cần sửa.

## Thiết kế

1. `PageSize` thành `10 | 20 | 50 | 100`. Xoá `fitRows`, `AUTO_MIN`, `AUTO_MAX`. Thêm hàm thuần
   `defaultPageSize(width, height): PageSize` đúng theo bảng trên (một bảng hằng số, có test từng khổ:
   360x800, 390x844, 768x1024, 1280x720, 1366x657, 1280x800, 1920x1080, 2560x1440).
2. `parseSize` không còn nhận `auto`. **Địa chỉ cũ `?size=auto` và giá trị `auto` đã lưu trong localStorage
   (`hbac-page-size:<id>`) không hỏng**: chúng thành `null`, rơi về số mặc định của khổ màn. Không cần di trú.
3. `usePaged`: bỏ khối đo danh sách (`ResizeObserver` trên `#main`, `fit`, `BAR`, `auto`). Số dòng là `size`:
   địa chỉ, rồi số đã nhớ, rồi `defaultPageSize` của cửa sổ hiện tại. Mặc định theo khổ đọc từ `window.innerWidth`
   và `innerHeight`, đọc lại khi đổi khổ (xoay máy, kéo cửa sổ) và chỉ khi người dùng chưa chọn số riêng,
   nên không có vòng đo nào gây nhảy bố cục. Giữ phần giữ chiều cao tối thiểu để thanh dưới không nhảy, với
   `rowHeight` lấy từ hàng đầu tiên (hoặc `rowEstimate` khi chưa có hàng).
4. `setSize` ghi thẳng số đã chọn vào địa chỉ và bộ nhớ như các số khác; bỏ nhánh `'auto'`.
5. `PageBar`: bỏ option Tự động và biến `auto`; ô chọn hiện số đang dùng (đã chọn hoặc mặc định theo khổ).
6. `rowEstimate` ở 13 màn: **giữ nguyên** (còn dùng cho chiều cao tối thiểu trước khi có hàng đầu tiên), không đụng vào.
7. Sửa comment nhắc Tự động ở 6 file trên và dòng trong `ui-conventions.md`.

## Làm gì (mỗi mục một commit, nhánh `feat/drop-auto-rows`)

1. Lõi: `paging.ts` + `paging.test.ts` (bỏ khối automatic; thêm `defaultPageSize` và test từng khổ trong bảng,
   `parseSize('auto')` là `null`).
2. Hook và thanh: `use-paged.ts` + `PageBar.tsx`, sửa comment ở các màn.
3. Tài liệu: `ui-conventions.md`, ghi quyết định vào `docs/decisions.md` (giá trị mặc định và lý do bỏ Tự động).

## Kiểm

- `npm run typecheck`, `npm run test` (frontend). Test chặn chữ `auto` còn sót trong `paging.ts`.
- Chạy local, mở Nhật ký và Thành viên: ô Số dòng chỉ có 4 số và hiện đúng số của bảng ở từng khổ; thử
  `?size=auto` cũ và localStorage `hbac-page-size:logs = auto` vẫn mở được, rơi về số của khổ; chọn số riêng thì
  số đó thắng khi đổi khổ; lật trang không làm thanh dưới nhảy.
- Kiểm bằng Playwright ở 360, 390, 768, 1280, 1366x657 và 1920 px (luật Responsive), đối chiếu bảng. Không migration, không đổi API hay contract.
- Theo `deploy.md`: lên staging trước, anh xem rồi mới quyết định production.

## Rủi ro

- Trước đây một trang vừa đúng một màn hình; sau khi bỏ, màn rất cao có thể thấy cuối danh sách còn trống,
  màn thấp phải cuộn trong trang. Đó là hệ quả anh đã chọn khi bỏ Tự động, không phải lỗi.

---

# Plan BK: Phân trang và số dòng mỗi trang trên mọi danh sách dài (ĐÃ LÀM)

Anh yêu cầu 18/10/2026: "Pagination hoặc Limit/Page Size, áp dụng trên toàn bộ các màn hình phù hợp" và
"phân trang cần giúp cố định được màn hình tổng thể trên các responsive khác nhau".

## Hiện trạng (khảo sát 18/10/2026)

Mỗi danh sách tự làm một kiểu, hoặc không có gì:

| Kiểu hiện nay | Danh sách |
|---|---|
| Mũi tên trước/sau, 25 một trang | Cài đặt → Thành viên |
| Mũi tên trước/sau, 50 (server) | Người nhận của một đợt gửi |
| "Xem thêm" nối dài | Bài viết (30), Nhật ký (+50 tới 500), Hộp thư thông báo (20, server), việc cũ của dự án (100) |
| Số trang có số (link) | Tin tức công khai (6 một trang, server) |
| Hiện hết | Duyệt (cả 6 tab; Chưa thu 97 dòng), Thống kê từng thành viên, Sự kiện, điểm danh một sự kiện (tới 300 người), Thông báo đã gửi, Đợt gửi, Tài liệu, Thư viện ảnh, Khoản đã xong ở Cá nhân (cắt cứng 20) |

Danh sách nhỏ và có giới hạn, không cần phân trang: vai trò, ngân hàng, Ban, gen, mẫu mail, form, các ô chọn
người (đã có ô tìm và khung cuộn), cột của bảng Công việc (bảng kéo thả, giữ nguyên).

## Thiết kế

- **Một thành phần `Pagination`** ở chân thẻ danh sách (`components/ui/Pagination.tsx`, dùng `pageItems` sẵn
  có):
  - trái: "Hiện 21–40 trên 117";
  - giữa hoặc phải: ‹ 1 2 3 … 6 ›, trang đang xem tô màu; trên điện thoại gọn thành ‹ 2/6 › (vẫn 44 px);
  - cạnh đó: ô chọn "Số dòng" (10, 20, 50, 100).
- **Màn hình đứng yên khi lật trang** (ý "cố định màn hình tổng thể"): thân danh sách giữ đúng chiều cao của
  một trang đầy, nên trang cuối ít dòng hơn cũng không làm chân thẻ nhảy lên; lật trang thì cuộn về đầu
  danh sách chứ không về đầu màn.
- **Số dòng mặc định theo khổ màn**, để một trang vừa một màn: điện thoại 10, máy tính 20 (bảng dày như
  Thành viên, Nhật ký 25). Anh chọn số khác thì máy nhớ cho từng danh sách.
- **Trang và số dòng nằm trên địa chỉ** (`?page=3&size=50`; màn có nhiều tab thì mỗi tab giữ trang riêng),
  nên Back và chia sẻ link về đúng trang; đổi bộ lọc hay ô tìm thì về trang 1.
- **Áp dụng** (thứ tự làm): Thành viên; Duyệt (mỗi tab; trang tính theo bill để một bill không bị cắt đôi);
  Thống kê → từng thành viên; Sự kiện và điểm danh một sự kiện; Bài viết; Gửi mail (đợt gửi, người nhận);
  Thông báo (hộp thư, đã gửi); Nhật ký; Tài liệu; Thư viện ảnh; Cá nhân → khoản đã xong (bỏ mức cắt 20).
- **Dữ liệu**: danh sách nào server đã trả đủ (dưới vài trăm dòng) thì chia trang ngay trên máy, không thêm
  request. Ba chỗ phải sửa API vì server chỉ trả một phần: Hộp thư thông báo (đang theo con trỏ "cũ hơn"),
  Nhật ký (chỉ có `limit`), Khoản đã xong ở Cá nhân (cắt 20 trong SQL): thêm `offset` và tổng số, giữ ranh
  giới quyền như cũ. Người nhận đợt gửi và Tin tức công khai đã có sẵn.

## Làm gì (mỗi mục một commit)

1. `Pagination` và `usePaged` (trang, số dòng trên địa chỉ, nhớ số dòng, giữ chiều cao, cuộn về đầu danh
   sách) kèm test thuần (`lib/paging.ts`); Thành viên dùng trước.
2. Duyệt (6 tab), Thống kê từng thành viên, Sự kiện và điểm danh.
3. Bài viết, Gửi mail, Tài liệu, Thư viện ảnh.
4. API có `offset` cho Hộp thư, Nhật ký, khoản đã xong; ba màn đó dùng `Pagination` (bỏ "Xem thêm").
5. Kiểm ở 360, 390, 768, 1024, 1280, 1440, 1920 (chân thẻ không nhảy khi lật trang, CLS, axe, Back), lên staging.

## Cần anh chốt

- Đã chốt 18/10: số dòng mặc định **Tự động** (vừa đúng chiều cao còn lại của màn, đổi theo cửa sổ; ít nhất
  5); vẫn chọn được 10, 20, 50, 100, máy nhớ cho từng danh sách.
- Hộp thư thông báo giữ **"Xem thêm"** (anh chốt 18/10), nên API của nó không đổi; chỉ Nhật ký và khoản đã
  xong ở Cá nhân thêm `offset`.

## Đã làm (18/10/2026)

- `193837e` lõi: `lib/paging.ts` (test), `usePaged`, `PageBar`; Thành viên. `ed43f20` Duyệt (6 tab; ba tab gom
  theo bill chia trang theo khoản, bill bị cắt hiện lại tiêu đề kèm "(tiếp)", thao tác cả bill vẫn trên cả
  bill), Thống kê từng thành viên, Sự kiện và điểm danh; danh sách giữ chiều cao trang cao nhất đã xem.
  `7bbd5ca` Bài viết, Gửi mail (đợt gửi; người nhận vẫn 50 một trang do server, cùng kiểu thanh),
  Tài liệu, Thư viện ảnh, Thông báo đã gửi. `024adc5` Nhật ký (đọc 500 dòng mới nhất một lần) và khoản
  của Cá nhân (đã xong nay tới 200 thay vì 20, chỉ đổi `LIMIT`, không đổi contract).
- Khác kế hoạch: không thêm `offset` vào API; Nhật ký và khoản đã xong đọc một lần (500, 200) rồi chia trang
  trên máy. Hộp thư giữ "Xem thêm" theo anh.
- Kiểm ở máy: lật hết trang 8 danh sách ở 390, 1280, 1920: phần lớn đứng yên; còn dịch xuống một hai lần khi
  gặp trang có dòng cao hơn (điện thoại: Sự kiện 84 px, Thành viên 31, Chưa thu 29, Bài viết 16; Nhật ký
  1280: 140), không bao giờ nhảy lên. axe sạch, không tràn ngang trên 10 màn, sáng và tối.
- Còn lại: Thư viện ảnh ghi `libPage` lên địa chỉ của trang phía sau và để lại sau khi đóng; "Tự động"
  trong hộp Thư viện ảnh đo theo trang chứ không theo hộp, thường ra mức tối thiểu.

---

# Plan BJ: Màn Cài đặt của quản trị (ĐÃ LÀM)

Anh yêu cầu 18/10/2026: "redesign lại màn hình cài đặt của quản trị", sau hộp Cài đặt tài khoản. Bản
xem trước: artifact "Cài đặt quản trị" (5 khung: Thông tin chung, Email, Thành viên, Vai trò ở chế độ
tối, điện thoại).

## Thiết kế

- **Cùng ngôn ngữ với hộp Cài đặt tài khoản**, nhưng là một trang (các mục quản trị có bảng dài, không
  vừa một hộp). Cột mục 256 px bên trái: trên cùng là thẻ "Tài khoản của bạn" (mở hộp tài khoản), rồi ba
  nhóm chữ hoa nhỏ (Câu lạc bộ, Trang công khai, Hệ thống), mỗi mục một biểu tượng và tên; bỏ dòng mô tả
  dưới từng mục trong cột (mô tả nằm dưới tiêu đề của mục đang mở).
- **Mục dạng form** (Thông tin chung, Email, Google Sheets, Ngân hàng phần cấu hình): thẻ trắng, mỗi
  dòng nhãn đậm và một câu mô tả bên trái, ô nhập bên phải; chân thẻ có "Có thay đổi chưa lưu", Huỷ,
  Lưu thay đổi (tắt khi chưa đổi gì), thay nút lưu to ở cuối như hiện nay.
- **Email**: thẻ tình trạng ở đầu (đang gửi qua kênh nào, đã gửi bao nhiêu trên ngân sách 24 giờ, thanh
  tiến độ; số này đã có từ `getMailBudget`), nút "Gửi thử cho tôi" cạnh tiêu đề, kênh gửi là nút chọn
  ba ô (Gmail, SMTP, Resend), App Password không bao giờ hiện lại (ô trống, "Đã lưu, nhập mã mới để thay").
- **Thành viên**: chip trạng thái có số đếm, lọc Ban và Vai trò, ô tìm ở đầu thẻ; khi chọn người, một
  thanh màu nhạt ngay trên bảng với các việc làm hàng loạt; cột Thành viên (ảnh, tên, email), Vai trò
  (nhãn), Ban, Gen, Trạng thái (chấm màu và chữ), menu ⋯. "Nhập CSV" cạnh tiêu đề.
- **Vai trò**: mỗi vai trò một dòng: tên (nhãn "Hệ thống" cho Quản trị viên), các quyền dạng nhãn
  (tối đa 3, rồi "và N quyền khác"), số người giữ, menu ⋯; "Tạo vai trò" là nút chính cạnh tiêu đề.
- **Điện thoại**: danh sách như hiện nay nhưng có biểu tượng và một giá trị nhanh bên phải (số thành
  viên, kênh mail, Google đã kết nối); thẻ "Tài khoản của bạn" ở đầu.
- Ban, Ngân hàng, Google Sheets, Nội dung trang theo đúng các mẫu trên (bảng hoặc dòng form); không đổi
  logic, quyền hay API.

## Làm gì (mỗi mục một commit)

1. Khung trang: cột mục mới (biểu tượng, thẻ tài khoản), tiêu đề và mô tả, thành phần `SettingsRow` và
   `SettingsCard` (chân thẻ có thanh lưu) dùng chung.
2. Thông tin chung, Email, Google Sheets, Ngân hàng (phần form) theo dòng form.
3. Thành viên và Vai trò như bản xem trước; Ban theo cùng kiểu danh sách.
4. Điện thoại, chế độ tối, kiểm (axe, CLS, 360 → 1920), lên staging.

## Đã làm (18/10/2026, anh duyệt UI và thêm: vào Cài đặt thì thanh bên tự thu lại)

- `bf39dea` thanh bên thu lại trên Cài đặt ở mọi khổ (bấm mở thì chỉ giữ cho Cài đặt); `9826de5` khung
  trang, `SettingsCard`, `SettingsRow`, `SaveBar`, Thông tin chung; `acf79d5` Email, Google Sheets, Ngân
  hàng; commit sau đó: Thành viên, Vai trò và quyền, Ban.
- Khác bản xem trước: Email chưa cấu hình thì thẻ tình trạng màu hổ phách và nói "Điền tài khoản gửi bên
  dưới, lưu rồi gửi thử một mail."; Ngân hàng không xoá được khi đang có người dùng thì báo lý do khi bấm;
  vai trò còn hiện mô tả của nó; Ban xếp lại thứ tự bằng menu ⋯ (Đưa lên, Đưa xuống).
- Kiểm ở máy: axe sạch trên 8 mục, sáng và tối, 1440 và 390 px; CLS dưới 0,1 (cao nhất Ban trên điện
  thoại 0,087); không tràn ngang; thanh bên 64 px ở 1440.

---

# Plan BI: Cài đặt tài khoản dạng hộp bật lên (ĐÃ LÀM)

Anh yêu cầu 18/10/2026: thiết kế lại màn Cài đặt → Tài khoản, "tham khảo kiểu bật lên modal tương
tự khi vào setting của Claude". Bản xem trước: artifact "Cài đặt tài khoản" (6 khung).

## Thiết kế

- **Mở từ đâu:** menu ảnh đại diện → "Cài đặt tài khoản" mở hộp ngay trên màn đang xem, không rời
  trang; `?settings=account|bank|password|appearance` trên địa chỉ để Back đóng hộp và liên kết cũ
  `/settings?tab=account` vẫn mở đúng chỗ (hộp nằm trên Cá nhân).
- **Máy tính:** hộp 960×680, bo 24 px, nền mờ phía sau. Cột trái 248 px: "Cài đặt", bốn mục có biểu
  tượng, dưới cùng "Cài đặt câu lạc bộ" (chỉ người có quyền thấy, sang trang `/settings` như nay).
  Bên phải: tên mục và nút đóng; mỗi dòng nhãn đậm và một câu mô tả bên trái, giá trị hoặc ô nhập
  bên phải, ngăn bằng đường mảnh.
  - Hồ sơ: ảnh đại diện (Đổi ảnh, Gỡ ảnh), họ tên, email, vai trò, Ban, gen (chỉ xem), liên kết sang
    trang hồ sơ.
  - Ngân hàng nhận tiền: ghi chú vì sao cần, ba ô, mã QR mẫu; thanh dưới "Có thay đổi chưa lưu", Huỷ,
    Lưu thay đổi.
  - Mật khẩu và đăng nhập: đổi mật khẩu (ba ô, lỗi hiện ngay trong form), Đăng xuất.
  - Giao diện: Sáng, Tối, Theo máy (thẻ có hình thu nhỏ).
- **Điện thoại:** hộp phủ cả màn: thẻ tên và email, danh sách bốn mục, Cài đặt câu lạc bộ, Đăng xuất;
  bấm một mục mở mục đó với nút quay lại, nút lưu ghim ở đáy.
- `useModal` (focus vào, Tab giữ trong, Esc đóng, trả focus); không chữ nào có `·` hay `—`.

## Làm gì (mỗi mục một commit)

1. `AccountSettingsDialog`: khung hộp, cột mục, đường dẫn `?settings=`, mở từ menu tài khoản; ba mục
   dùng lại logic của `AccountSettings.tsx` (ảnh, ngân hàng, mật khẩu) theo bố cục mới.
2. Giao diện: Sáng, Tối, Theo máy (hiện chỉ bật tắt sáng tối; "Theo máy" là phần mới).
3. Cài đặt (`/settings`) bỏ nhóm Cá nhân; `?tab=account` mở hộp. Kiểm axe, CLS, 360 → 1920, tối;
   lên staging.

## Đã làm (18/10/2026, anh duyệt "Duyệt")

- `16fbfa1` Theo máy trong chế độ màu; `804f2b6` hộp cài đặt, mở từ menu ảnh đại diện và từ hai lời
  nhắc thêm ngân hàng; `96f2a83` Cài đặt chỉ còn mục của CLB, chỉ người có quyền thấy trên menu.
- Trang đầu tăng 0,6 KB (142,7 lên 143,3), ngân sách nâng lên 144 KB; hộp tải riêng 6,3 KB.
- Kiểm ở máy: axe sạch trên 4 mục (sáng, tối, điện thoại); mở, đổi mục, đóng bằng X, Back, Esc;
  Tối và Theo máy (máy đổi sang tối thì app đổi theo); sai mật khẩu hiện trong form; lưu ngân hàng
  (nút Lưu tắt khi chưa đổi gì); điện thoại: danh sách, vào mục, Back về danh sách, đóng.

---

# Plan BH: Không dấu chấm giữa, không gạch dài trên UI (ĐÃ LÀM)

Anh yêu cầu 18/10/2026: "Không dùng các dấu chấm và emdash trên toàn bộ UI", "ghi vào rule"
("dấu chấm" là dấu chấm giữa `·`, anh chốt). Luật đã ghi vào `.agents/rules/ui-conventions.md`
(mục "No middle dots, no em dashes"); bản xem trước màn đăng nhập đã sửa theo.

## Hiện trạng

- Gạch dài `—`: trên UI không còn chỗ nào, chỉ có trong chú thích mã (được giữ).
- Chấm giữa `·`: khoảng 100 dòng ở gần 50 file frontend, phần lớn là dòng thông tin phụ ghép
  nhiều ý ("Người ứng An · 12/10/2026", "3 người · chia đều"); thêm tiêu đề tab
  ("Duyệt · HBAC Hub"), giờ ngày (`lib/format.ts`: "14:30 · 12/10/2026"), trang công khai (Tuyển
  thành viên, HBAAC), và 4 dòng nhật ký do API ghi (`bill-edit.ts`, `generations.ts`, `auth.ts`).

## Cách thay

- Ghép ý trong một câu: dấu phẩy ("3 người, chia đều"; "Người ứng An, 12/10/2026").
- Hàng thông tin (ngày, nơi, đối tượng của sự kiện; tác giả và thời gian): mỗi ý một phần tử, cách
  nhau một khoảng, không ký tự giữa (một thành phần `MetaLine` dùng chung, xuống dòng gọn trên
  điện thoại).
- Nhãn + số ("Lọc · 2"): số vào huy hiệu tròn hoặc ngoặc ("Lọc (2)").
- Giờ ngày: "14:30, 12/10/2026".

## Làm gì (mỗi mục một commit, nhánh riêng)

1. Test chặn: đọc chuỗi và chữ JSX trong `frontend/src` (bỏ chú thích và file test), các mẫu mail,
   `seo.ts` và các dòng nhật ký của API; có `·` hoặc `—` là đỏ. Sửa các test cũ đang chờ `·`.
2. Khu thành viên: `MetaLine`, rồi thay từng chỗ theo cách trên.
3. Tiêu đề tab, trang công khai, nhật ký API, giờ ngày.
4. Kiểm: test, typecheck, xem lại các màn có hàng thông tin ở 360 và 1280 px, lên staging.

## Cần anh chốt

- Tiêu đề tab: "Duyệt | HBAC Hub" (em đề xuất), hay "Duyệt - HBAC Hub", hay chỉ "Duyệt"?
- Gạch ngang ngắn `–` trong khoảng số ("5–330 ms") và gạch nối thường có bỏ luôn không (em để
  nguyên nếu anh không nói).

## Đã làm (18/10/2026)

- `e671227` 121 chỗ trên màn: dấu phẩy, hai chấm, ngoặc, chấm câu, hoặc các ý đặt cạnh nhau cách một
  khoảng; tiêu đề tab "X | HBAC Hub"; giờ ngày "19:00, 01/10/2026". `88565af` dòng nhật ký của API.
  `28cbe2a` hai test đọc mọi chuỗi và chữ JSX (bỏ chú thích) của app, API và contract.
- Còn lại ngoài code: chữ của trang HBAAC lưu trong `site_content` (do `tools/seed-hbaac-2026.mjs` đưa
  vào) còn `·`, ví dụ "Vòng 1 · The Opening"; sửa ở Cài đặt → Nội dung trang → HBAAC khi anh đồng ý.

---

# Plan BG: Màn đăng nhập chuyên nghiệp hơn, có chuyển động (ĐÃ LÀM)

Anh yêu cầu 18/10/2026: "Thiết kế lại màn hình đăng nhập chuyên nghiệp hơn (thử dùng Claude Motion
và Remotion)". Bản xem trước để duyệt: artifact "Đăng nhập HBAC Hub" (link trong tin nhắn).

## Hai công cụ, làm được gì ở đây

- **Remotion** (dựng video bằng React, mã nguồn mở): em dùng được ngay. Đoạn chuyển động được viết
  bằng React trong `tools/motion/` (thư mục riêng, có `package.json` riêng, **không** nằm trong
  workspaces nên `npm ci` của dự án không kéo thêm gì), render ra file video đặt ở
  `frontend/public/motion/`. Trình duyệt chỉ tải một file video, không tải Remotion.
  Giấy phép: miễn phí cho cá nhân và tổ chức phi lợi nhuận, CLB thuộc diện này.
- **Claude Motion** (trong Claude Design trên claude.ai): từ phiên làm việc này em không điều khiển
  được, chỉ nhận được file MP4 nó xuất ra. Nếu anh dựng một đoạn trong Claude Motion và gửi file,
  em đặt vào đúng chỗ của đoạn Remotion (cùng khung, cùng cách tải), không phải sửa gì thêm.

## Thiết kế

1. **Nửa trái (từ lg):** biểu tượng của CLB là chính (anh yêu cầu 18/10: chuyển động về cá heo, là
   biểu tượng CLB). Nền dưới nước navy đậm dần xuống đáy, đoạn video 10 giây lặp liền, không tiếng:
   - vệt sáng từ mặt nước rọi xuống, sáng tối chậm;
   - cá heo **3D** (anh hỏi 18/10): đường viền logo (`DOLPHIN_PATH` trong
     `public/dolphins/shape.ts`) đùn thành khối, bo tròn mép, lưng xanh nhạt bụng xanh đậm như dải
     màu của logo, có ánh sáng và độ bóng (Three.js `ExtrudeGeometry`, vật liệu physical);
   - một đàn bơi ngang ở nhiều tầng sâu, con xa nhỏ và chìm dần vào màu nước, mỗi con lắc mình nhẹ
     cho thấy độ dày;
   - một con lớn từ dưới sâu bên trái vọt lên theo vòng cung, xoay mình, rồi đi khỏi khung;
   - bọt nước nổi lên.
   Remotion dựng Three.js bằng `@remotion/three`, mỗi khung hình tính từ số thứ tự khung nên render
   lần nào cũng ra đúng một video. Bản thử em đã render (720×900, 10 giây): MP4 435 KB, WebM 680 KB.
   Chữ nằm trên video bằng HTML (đọc được, sắc nét, đổi được không cần render lại): dòng nhỏ
   "HUST Business Analytics Club", tiêu đề, dòng cuối. Anh đã bỏ câu giới thiệu và ba ý (18/10).
2. **Form (nửa phải):** logo nhỏ, "Đăng nhập vào HBAC Hub" (không câu phụ, anh bỏ 18/10); email, mật khẩu (nút hiện/ẩn,
   "Quên mật khẩu?" cạnh nhãn); ô Turnstile; nút chính cao 48 px, trạng thái đang đăng nhập;
   lỗi hiện ngay trong form (`role="alert"`, không biểu tượng) chứ không chỉ ở thông báo góc; không
   còn dòng "Chưa có tài khoản?" (anh bỏ 18/10); chân trang (bản quyền, Về trang chủ). Form hiện lên nhẹ (mờ dần, dịch 8 px).
   Quên mật khẩu và Đặt mật khẩu mới dùng cùng khung, không có câu hướng dẫn "Nhập email CLB của
   bạn. Hệ thống gửi một mã 6 số…" (anh bỏ 18/10).
   Ô Turnstile là khung của chính Cloudflare (300×65, `language: 'vi'`, sáng hoặc tối theo màn), em
   không vẽ lại hay bọc thêm viền, đặt giữa form (anh chốt 18/10); bản xem trước vẽ đúng hình nó để anh duyệt bố cục quanh nó.
3. **Điện thoại và máy tính bảng:** không tải video; dải navy đầu trang có logo và quầng sáng (CSS,
   rất nhẹ), form trong thẻ trắng nổi lên trên dải.
4. **Chế độ tối:** nửa trái luôn navy; form theo chế độ.

## Ranh giới

- Video chỉ tải từ lg, sau khi form đã hiện (`preload="none"` rồi phát), có ảnh poster (lấy từ chính
  khung hình của Remotion) hiện ngay; WebM khoảng 500 KB, MP4 cho Safari cũ.
- `prefers-reduced-motion`: chỉ hiện poster, không phát. Ẩn tab thì dừng phát.
- Video `aria-hidden`, không có chữ quan trọng nào nằm trong video.
- CSP đã cho `media-src` từ chính site (kiểm tra lại, thêm nếu thiếu); không gọi dịch vụ ngoài.
- Không đổi logic đăng nhập, Turnstile, đặt lại mật khẩu; các bộ kiểm tra đăng nhập hiện có phải qua.
- Kiểm tra: tương phản chữ trên video (có lớp phủ tối), axe, CLS, 320 → 1920 px, chế độ tối, ngân sách
  dung lượng (trang chính không đổi vì màn đăng nhập tải riêng).

## Làm gì (mỗi mục một commit)

1. `tools/motion/`: dự án Remotion với `@remotion/three`, đoạn `LoginLoop` (10 s, 30 fps, 1080×1350), lệnh render ra
   WebM, MP4 và poster WebP; README cách sửa và render lại.
2. Màn đăng nhập theo thiết kế (máy tính, điện thoại, tối), video và poster, tôn trọng giảm chuyển động.
3. Kiểm tra (bộ đăng nhập, axe, CLS, các khổ), tài liệu, lên staging.

## Đã làm (18/10/2026)

- `5ae236e` `tools/motion/`: Remotion 4.0.532 và three.js (không cần `@remotion/three`: cảnh được vẽ
  thẳng vào một canvas ở mỗi khung, đúng cảnh của bản xem trước). Video 1080×1350: WebM 417 KB,
  MP4 819 KB, poster JPEG 45 KB (`remotion still` không xuất WebP).
- `7faded6` Màn đăng nhập như bản thiết kế; câu báo sai mật khẩu theo bản thiết kế ("…chưa đúng.
  Sai nhiều lần liền thì phải đợi 15 phút mới thử lại được.", khớp khoá 15 phút của server).
- Kiểm ở máy: axe sạch, CLS 0 ở 390, 1280, 1440 (sáng, tối, đăng nhập, quên mật khẩu); không tràn
  ngang; điện thoại và giảm chuyển động không tải video; đăng nhập bằng Enter về đúng trang đang mở.

---

# Plan BF: Khu thành viên y hệt canvas (ĐÃ LÀM)

Anh yêu cầu 17/10/2026: "cần code y hệt bản design trên canvas". Plan BD đã làm theo tinh thần
canvas nhưng giữ nhiều thứ "đã gần đúng". Lần này đặt từng khung canvas (38 khung) cạnh màn thật cùng
khổ (1440×900, 390×844) và sửa đến khi khớp: bố cục, thành phần, chữ trên màn, trạng thái. Nội dung
canvas là dữ liệu mẫu; khớp là khớp cấu trúc và chữ cố định, không khớp số liệu.

Cách so: canvas phục vụ ở máy (`hbac-canvas/project`), `pw/compare.mjs` chụp khung canvas và màn thật
cùng khổ, ghép cạnh nhau (`bf/<khung>.png`). Danh sách lệch đầy đủ: `bf/diffs.md` (scratch).

## Làm gì, theo nhóm (mỗi nhóm một hoặc vài commit, lên staging từng đợt)

1. **Chung:** thanh bên (mục cao 40 px, khoảng cách, chữ), chuông là chấm đỏ thay số, tab không
   biểu tượng, tiền viết "175.000đ", hộp xác nhận kiểu canvas (biểu tượng màu theo việc, nút X,
   khung chi tiết, nút chính bên phải gọi đúng việc), thông báo góc, menu Cài đặt không biểu tượng.
2. **Cá nhân:** thêm "Điểm danh gen này" (API sẵn có), "Sắp tới" (sự kiện và việc sắp đến hạn của
   mình: API mới, chỉ đọc của chính mình), bảng theo canvas (chữ, chân bảng), điện thoại theo canvas.
3. **Duyệt:** tìm kiếm trên tab, đầu thẻ bill có ngày và "bạn ứng", menu ⋯, dòng có giờ báo chuyển
   (cột mới `splits.claimed_at`, migration 0037), nút như canvas; hộp xác nhận chi tiết; điện thoại.
4. **Tạo bill:** bước Chia cho ai một lưới hai cột với "Xem thêm", dòng tóm tắt từng bước như canvas,
   cột Tóm tắt (Mỗi người, thông báo chia đều), thanh dưới; điện thoại theo canvas.
5. **Công việc:** hàng công cụ (chọn dự án dạng ô, trạng thái trực tiếp, tìm, Lọc, Thêm việc), tab
   Bảng/Danh sách, "Thêm việc" cuối mỗi cột, thẻ việc.
6. **Thông báo, Sự kiện, Thống kê:** khổ đọc cho Thông báo, dòng có kẻ, soạn và đã gửi theo canvas;
   Sự kiện tab, "x/y" (số người được mời), ngày có thứ; Thống kê cột Ban/Điểm danh/Việc xong/Đúng hạn/
   Còn nợ, bốn ô số như canvas; Quỹ theo canvas.
7. **Gửi mail, Bài viết, Tài liệu:** hạn mức trong ngày, ảnh mẫu nhỏ, tab có số; trang soạn đợt gửi
   (thanh trên có bước, cột trái, khung xem trước); chip bài viết; trang tài liệu.
8. **Cài đặt, Gen, Nhật ký, Hồ sơ, bill, hoàn ứng, đăng nhập, check-in:** theo từng khung.

## Ranh giới

- Dữ liệu mới chỉ là của chính người xem hoặc thứ họ đã được xem; không thêm gì vào trang công khai.
- Mọi phần thêm (tìm, lọc, chia trang) chạy trên dữ liệu màn đã có, trừ: "Sắp tới", giờ báo chuyển,
  số người được mời của sự kiện, "Còn nợ" từng người trong bảng CLB (ai xem được bảng đó đã xem được nợ).
- Kiểm như Plan BD: bộ so canvas (mỗi cặp phải khớp), bộ chạy thử từng màn, bài soát Plan BA, staging.

## Đã làm (17/10/2026)

Cả 8 nhóm, mỗi nhóm một hoặc vài commit (c070ab4 → b0e7cac), so lại từng khung cạnh màn thật.
Dữ liệu thêm: `getMyUpcoming` (Sắp tới của chính mình), `splits.claimed_at` (migration 0037, giờ
báo chuyển), `ClubEvent.invitedCount`, `getActivityOverview` (số buổi họp, điểm danh kỳ trước),
"Còn nợ" từng người trong bảng CLB, số đếm của tab Quỹ, `getMailBudget` (hạn mức trong ngày).
Hai khổ trang mới: `ui.page.feed` (848 px: Thông báo, Gen) và `ui.page.article` (1056 px: một tài liệu).

Chỗ không theo canvas, có lý do:
- **Thanh bên** thu gọn vẫn tự mở đè lên trang khi rê chuột hoặc đưa bàn phím vào, rời ra thì thu
  lại (anh yêu cầu giữ như bản trước, 17/10/2026); tooltip của bản Cloudflare bỏ.
- **Quỹ** không có chọn khoảng thời gian: số liệu quỹ không tính theo kỳ, một nút không làm gì thì
  không đặt.
- **Bài nháp** ghi "Chưa đăng" thay "Sửa 2 giờ trước": bài chưa lưu giờ sửa.
- **Check-in** ghi "Đã ghi vào điểm danh của bạn" thay tên gen.
- **Vai trò hệ thống** vẫn đổi được tên (như trước), nên ghi "chỉ đổi được tên" thay "không sửa được".
- **Còn nợ** trong bảng Ban của `reports.team`: người giữ quyền này vốn đã xem "Đã góp" của người
  trong Ban; nếu anh muốn giấu nợ với họ thì bỏ cột này ở bảng Ban.

---

# Plan BE: Chuẩn hoá cách dùng từ trên nút và màn hình (CHỜ DUYỆT)

Yêu cầu 17/10/2026: "Chuẩn hoá cách dùng từ trên các nút và màn hình". Thay Plan AH (29/09, chưa
duyệt): AH rà theo giọng văn, BE rà theo thuật ngữ, nút, nhãn trạng thái và định dạng, có đếm và
có test giữ chuẩn. Hai đợt rà độc lập đã đọc khoảng 2.300 chuỗi ở khu thành viên và khoảng 750
chuỗi ở server, mail, thông báo trong app, nhãn trong contract. Chưa sửa gì.

## Hiện trạng: lệch ở đâu

**Chính tả đã thống nhất**, chỉ còn một chỗ lệch nhưng hiện ở mọi nơi: nút huỷ của hộp xác nhận
dùng chung ghi "Hủy" (`contexts/confirm.tsx:131`), trong khi 34 nút khác ghi "Huỷ". Quy ước
trong `ui-conventions.md` cũng đang ghi "Hủy".

**Một thứ, nhiều tên** (đếm trên mã):

| Khái niệm | Đang có | Ví dụ |
|---|---|---|
| Công việc | task ~58, việc ~18, công việc ~8 | menu "Công việc", trong màn "Tạo task", "Xoá task"; thông báo "Việc mới" cạnh "Task được sửa" |
| Điểm danh | check-in 20, điểm danh 8 | cùng một nút: "Điểm danh" trên điện thoại, "Check-in hộ" trên máy tính |
| Email/mail | email ~100, mail ~90 | "Chưa có email" và "chưa có mail"; "Không gửi được email" và "Không gửi được mail" |
| Trạng thái bill đang mở | Đang mở, Đã duyệt | hai bảng nhãn riêng ở `BillDetailModal.tsx:20` và `Approvals.tsx:24`; server in thẳng mã "OPEN" (`bills.ts:270`) |
| Bill đã xong | Hoàn tất, Bill đã đóng, Bill đã khép lại | |
| Người ứng tiền | Người ứng, người ứng tiền, đứng tên ứng tiền, Chủ bill, Người trả | "Chủ bill" ở `Portal.tsx:82` còn sai nghĩa |
| Người cùng trả | Ai trả, Người trả, người chia, Thành viên | |
| Báo đã chuyển tiền | Xác nhận đã chuyển khoản, Báo đã chuyển, Đã báo chuyển | |
| Chưa trả | Chưa trả, Chưa thanh toán | cùng màn Cá nhân |
| Hoàn ứng | Hoàn ứng, Quỹ CLB cần hoàn, Quỹ cần hoàn, Hoàn quỹ | "Hoàn quỹ" đọc thành chiều ngược lại |
| Nhắc nợ | Nhắc nợ, Nhắc thanh toán, Nhắc người chưa trả, Nhắc bill #45, Cần nhắc nhở | |
| Tài khoản bị khoá | Đã khoá, Bị khoá, đang bị khoá, ngừng hoạt động | "Đang hoạt động" lại là nhãn của thành viên hiện tại |
| Quản trị viên | Quản trị viên, admin ~27 | |
| Sao chép | Copy 6, Sao chép 12, Chép 4 | một nút ghi "Copy" nhưng gợi ý "Sao chép nội dung" |
| Nút tạo | Tạo X, X mới, Viết X mới, Tạo | "Dự án mới" mở hộp "Tạo dự án" |
| Gỡ/bỏ | Xoá, Gỡ, Bỏ, Thu hồi, Bỏ lọc / Xoá bộ lọc | |
| Đánh dấu đã đọc | Đọc hết, Đánh dấu đã đọc tất cả | |
| Bài đã đăng | Đã đăng (danh sách), Đang đăng (trình soạn) | |

**Nút mơ hồ:** hộp xác nhận để mặc định "Xác nhận" (sửa tên, sửa email, báo chuyển tiền); nút chỉ
ghi "Gửi" cho cả nhắc nợ lẫn gửi lại; nút mang chữ trạng thái ("Đã hoàn", "Đã nhận", "Đã hoàn
tiền"); "Thay"; "Lưu" trả lời câu hỏi "Tiếp tục?".

**Định dạng:**
- Tiền có hai kiểu: "100.000 đ" (29 chỗ, mọi mail) và "100.000đ" (12 chỗ, thông báo trong app).
  10 chỗ gọi `toLocaleString()` không truyền `vi-VN`, nên trình duyệt tiếng Anh hiện
  "1,250,000 đ". `formatCurrency` có sẵn nhưng không ai dùng; server có 5 hàm tiền riêng.
- Ngày có lúc "05/01/2026", có lúc "5/1/2026". Giờ và ngày có ba thứ tự khác nhau.
- Có 3 chỗ dùng "..." thay vì "…". Thông báo nhanh có chỗ kết bằng "!" hoặc ".", có chỗ mở
  đầu bằng "Lỗi:". Có 3 chỗ ghi "(tuỳ chọn)" và 4 chỗ "VD:".

**Lọt ra người dùng:**
- tiếng Anh và mã kỹ thuật: "Không tìm thấy endpoint.", "Cần kết nối WebSocket.", khoá quyền "bills.approve", "OPEN";
- lỗi gốc của SMTP hoặc Google nối thẳng sau câu;
- 41 lỗi chỉ ghi "X không hợp lệ." mà không nói vì sao;
- chân mail ghi cứng "HBAC" thay vì tên CLB trong cấu hình.

**Nhãn trạng thái chưa có một nguồn.** Đã có một nguồn trong contract: công việc, sự kiện, tài
liệu, loại bài, quyền, mã lỗi. Còn nằm rải ở màn hình, có chỗ trùng hai lần và trái với câu của
server: trạng thái bill, hoàn ứng, phần chia, thành viên, đợt gửi, người nhận, bài viết, điểm danh.

## Cần anh chốt

| # | Câu hỏi | Đề xuất |
|---|---|---|
| 1 | "task" hay "việc" | **việc / công việc**. Menu đã ghi "Công việc"; nút ghi "Tạo việc", "Xoá việc", "Việc của tôi". (Plan AH từng đề xuất giữ "task".) |
| 2 | "email" hay "mail" | **Cả hai, mỗi từ một nghĩa.** "Email" là địa chỉ ("Email", "Chưa có email"). "Mail" là thư hệ thống gửi đi ("Gửi mail", "mẫu mail", "mail nhắc nợ"). Cách này khớp hai điều đã chốt: "Gửi mail đặt lại mật khẩu" và cột CSV "Mail". |
| 3 | "check-in" hay "điểm danh" | **điểm danh** ("Điểm danh hộ", "Quét mã để điểm danh", "Đã điểm danh 37/42") |
| 4 | Tên trạng thái bill | Bill chia: **Chờ duyệt, Đang thu, Đã thu đủ, Bị từ chối, Đã huỷ**. Hoàn ứng: **Chờ duyệt, Chờ hoàn ứng, Đã hoàn ứng**. Phần chia: **Chưa trả, Chờ duyệt, Đã trả** |
| 5 | Viết tiền | **100.000 đ**: dấu chấm ngăn nghìn, cách một khoảng không ngắt dòng, giống mail và chuẩn vi-VN |
| 6 | "link" hay "liên kết" | **liên kết** trên nhãn và nút; giữ "form", "file", "CSV", "QR", "HTML" như đang dùng |

## Làm gì (mỗi mục một commit)

1. **Bảng thuật ngữ và quy tắc viết**
   - Thêm `docs/wording.md`:
     - bảng "khái niệm → từ dùng → từ bỏ";
     - quy tắc nút: một động từ cụ thể, nút xác nhận gọi đúng việc ("Từ chối bill", "Gửi 125 mail");
     - quy tắc hộp xác nhận, thông báo nhanh, màn trống, lỗi;
     - định dạng tiền, ngày, giờ.
   - Quy tắc ngắn trỏ tới bảng: thêm vào `ui-conventions.md`, sửa "Hủy" thành "Huỷ" ở đó.
   - Ghi các điểm đã chốt vào `docs/decisions.md`.
2. **Nhãn trạng thái một nguồn**
   - Thêm `shared/contract/src/labels.ts` cho: bill, hoàn ứng, phần chia, thành viên (hiện tại / cựu / đã khoá), đợt gửi, người nhận, bài viết, điểm danh.
   - Màn hình, câu lỗi của server, tiêu đề mail và thông báo trong app đều lấy chữ từ đây.
   - Bỏ hai bảng nhãn đang lệch nhau; không còn in mã "OPEN".
3. **Tiền, ngày, giờ một chỗ**
   - `formatMoney` trong `money.ts` của contract; ngày giờ trong `time.ts` (dd/MM/yyyy, "HH:mm dd/MM").
   - Thay 10 chỗ `toLocaleString()` thiếu locale, 5 hàm tiền ở server, 3 hàm ở trình duyệt, và các chỗ ngày không đệm số 0.
4. **Nút và hộp xác nhận**
   - Hộp xác nhận dùng chung ghi "Huỷ".
   - Mọi hộp xác nhận gọi đúng việc, không còn "Xác nhận" chung chung. Nút "Gửi" tách thành "Nhắc nợ" và "Gửi lại".
   - Nút mang chữ trạng thái đổi thành động từ: "Đã hoàn tiền" → "Xác nhận đã hoàn tiền", "Đã nhận" → "Xác nhận đã nhận".
   - Nút mở hộp tạo ghi giống tiêu đề hộp: "Tạo dự án", "Tạo tài liệu", "Tạo đợt gửi".
5. **Thuật ngữ khu thành viên**, theo bảng ở mục 1: việc, điểm danh, email/mail, liên kết, sao chép, người ứng tiền, người cùng trả, báo đã chuyển, chưa trả, hoàn ứng, nhắc nợ, đã khoá, cựu thành viên, tài khoản ngân hàng, đánh dấu đã đọc, xoá bộ lọc, Khung CLB, Cả CLB, Đã đăng. Sửa từng file, không thay hàng loạt mù.
6. **Server, mail, thông báo trong app, nhãn quyền**
   - Dùng cùng các từ ở mục 5.
   - "admin" → "quản trị viên". "Bill #12" khi đứng đầu câu, "bill #12" khi ở giữa câu.
   - Tiêu đề mail và thông báo của cùng một việc gọi cùng một tên (hiện có "Khoản cần thanh toán", "Khoản cần trả", "Nhắc thanh toán", "Nhắc nợ").
   - Chân mail lấy tên CLB từ cấu hình.
   - Mã kỹ thuật thành chữ: tên quyền thay khoá quyền, bỏ "endpoint" và "WebSocket".
7. **Lỗi nói lý do và cách sửa**
   - Các lỗi người dùng gặp được mà chỉ ghi "không hợp lệ" nói rõ thêm: giới hạn bao nhiêu, thiếu gì, sửa ở đâu.
   - Lỗi gốc của SMTP hoặc Google đứng sau một câu tiếng Việt nói việc gì hỏng, không đứng một mình.
   - Mã lỗi và các câu mà code đang so khớp giữ nguyên.
8. **Dấu câu và định dạng**
   - "…" thay "...". Thông báo nhanh không "!" và không dấu chấm khi chỉ có một vế.
   - Lỗi viết "Không … được: {lý do}", bỏ tiền tố "Lỗi:".
   - Màn trống viết "Chưa có X" hoặc "Không có X khớp", không chấm cuối.
   - "(không bắt buộc)", "Ví dụ:", "giờ VN".
   - Câu viết "và"; "&" chỉ giữ trong tên menu ngắn ("Gen & bàn giao").
9. **Test giữ chuẩn.** Một test đọc chuỗi trong `frontend/src`, `api/src`, `shared/contract/src` và báo lỗi khi gặp:
   - từ đã bỏ: "Hủy", "Xóa", "Khóa", "task" trong chuỗi tiếng Việt, "Copy", "check-in";
   - "..." trong chuỗi tiếng Việt;
   - `toLocaleString()` không có `vi-VN`;
   - tiền tố "Lỗi:";
   - bảng nhãn trạng thái tự định nghĩa ngoài `labels.ts`.
10. **Bản thiết kế trên canvas** sửa theo cùng bảng thuật ngữ, để Plan BD làm vào code là đã đúng từ.

## Ranh giới

- **Không đổi gì ngoài chữ:** logic, đường dẫn, mã lỗi, tên quyền trong DB và dữ liệu đã lưu đều giữ nguyên. Bài viết, nội dung trang, mẫu mail và đợt gửi đã lưu cũng giữ nguyên.
- **Trang công khai giữ giọng quảng bá** (điều Plan AH đã nêu); chỉ sửa những từ dùng chung với khu thành viên.
- **Các câu mà code so khớp giữ nguyên:** "Google Sheets API chưa được bật", "chưa được chia sẻ cho …", "Cài lại ở Cài đặt → Google", "chưa cập nhật đủ tài khoản".
- **Câu trùng giữa server và màn hình sửa cùng một commit:**
  - `tasks.ts` ↔ `use-task-mover.ts`
  - `password-reset.ts` ↔ `MemberBulkBar.tsx`
  - `permissions.ts` ↔ nhãn trong Cài đặt

## Thứ tự với Plan BD

Nên làm BE trước. BE nhỏ hơn và chỉ đổi chữ, lên staging trước được. Sau đó Plan BD vẽ lại từng
màn trên chữ đã chuẩn, mục 9 chặn từ cũ quay lại.

## Kiểm tra

- **Test tự động:**
  - typecheck và toàn bộ test api, frontend;
  - sửa các test đang khớp chữ nguyên văn (`password-reset.test.ts:92`, `mail-render.test.ts:36`, `mail-batch.test.ts:37`, `task-board.test.ts:71,73`, cùng các test khác mà mục 2 và 3 làm đổi).
- **Rà giao diện** bằng bộ quét của Plan BA ở 360, 390, 768, 1280 và 1920 px: chữ dài hơn không làm tràn nút, tab hay thanh thao tác hàng loạt; axe vẫn không lỗi.
- **Kiểm trên staging:**
  - mail thật về `MAIL_REDIRECT_TO`: thông báo bill, nhắc nợ, đặt lại mật khẩu;
  - thông báo trong app của bill và công việc;
  - hộp xác nhận ở Duyệt, Cài đặt → Thành viên, Công việc.

## Công sức

Khoảng 1,5 ngày: 10 commit; mục 5 và 6 là phần dài nhất.

---


# Plan BA: Soát và sửa UI/UX mọi màn theo chuẩn (ĐÃ LÀM)

Anh giao 17/10/2026 qua /goal: một agent độc lập soát UI/UX mọi màn theo chuẩn hiện hành (trước hết tìm hiểu chuẩn bố cục), rồi sửa hết, sắp xếp lại bố cục và cách chuyển tab trong Cài đặt, tối ưu cả điện thoại lẫn laptop.

**Agent soát** (đọc chuẩn WCAG 2.2 AA, WAI-ARIA APG, Material 3, Apple HIG, Atlassian, GOV.UK, Polaris, Carbon, Core Web Vitals; đo 46 đường dẫn × 7 khổ, sáng và tối, axe-core): 10 Phải sửa, 18 Nên sửa, 17 Có thể cải thiện.

**Đã sửa** (mỗi mục một commit, `UX 1`–`UX 14`):

1. Cài đặt chia nhóm (Cá nhân, Câu lạc bộ, Trang công khai, Hệ thống): máy tính có cột mục bên trái, điện thoại là danh sách, mỗi mục mở màn riêng có nút quay lại; mỗi mục có tiêu đề và một dòng nói nó chứa gì.
2. Thành viên trong Cài đặt: nút của mục lên đầu, ô thêm người mở khi bấm (có nhãn), bộ lọc hai cột trên điện thoại; dạng thẻ (hai cột từ lg) tới 2xl.
3. Vai trò, Ban, Ngân hàng không lặp tiêu đề mục.
4. Tương phản: chữ phụ `slate-500`, nút `brand-700`, màu trạng thái đậm hơn, tab chưa chọn `slate-600`, vòng focus đặc (1.043 lỗi còn 0).
5. Mọi hộp thoại giữ bàn phím (`useModal`): focus vào trong, Tab không thoát, Esc đóng hộp trên cùng, trả focus; xác nhận xoá bắt đầu ở Hủy; menu ⋯ theo mẫu APG.
6. Khung app: mỗi màn một h1 và tên tab trình duyệt riêng, link bỏ qua menu, focus vào nội dung khi đổi màn (cuộn bằng phím được).
7. Tabs dùng phím mũi tên, Home/End; thanh tab dài mờ ở phía còn tab.
8. Thông báo đọc được bằng trình đọc màn hình, lỗi giữ 10 giây; lỗi đăng nhập hiện ngay trong form.
9. Ô nhập có nhãn gắn đúng (Tài khoản, link ảnh bìa), một màu nút chính; wizard chuyển gen nói tên bước trên điện thoại và vì sao chưa sang bước được.
10. Task mở từ link không nhảy (hiệu ứng chuyển trang dùng transform làm hộp thoại đứng sai chỗ; CLS 1,75 còn 0,04), danh sách đang tải không báo rỗng.
11. Vùng chạm 16 px nâng lên 32 px; Nhật ký bằng tiếng Việt; ngày dd/mm/yyyy; nút Từ chối không nổi như nút chính.
12. Điện thoại: Thống kê thành viên dạng thẻ, số liệu Quỹ vừa 320 px, Bài viết giữ tiêu đề, Sự kiện giữ tên, Mục lục tài liệu rõ là nút mở, dòng chữ tối đa 68 ký tự.
13. Nút nhỏ 40 px trên điện thoại; Tạo bill nói bước nào chưa xong khi bị đưa về.
14. Thứ tự tiêu đề, ô checklist có tên, landmark có tên.
15. Sidebar thu gọn thành thanh điều hướng kiểu Material (tên dưới biểu tượng khi màn đủ cao); nút Tạo bill giữa thanh dưới có chữ.
16. Xem trước bài viết phóng to được (bên cạnh form trên laptop chữ chỉ còn 6–8 px).
17. Không còn nhảy bố cục khi dữ liệu về: hồ sơ thành viên, danh sách bài, Tạo bill, Quỹ ở 320 px, bảng Công việc ở 320 px (đều dưới 0,1).
18. Xoá sự kiện vào menu ⋯; Cá nhân trống nói bước tiếp theo; bước của đợt gửi mail tick theo thứ tự; Nạp danh sách nói thiếu gì thay vì xám.
19. Không chữ nào dưới 12 px trong khu thành viên; chuyên mục tin và bộ lọc tin một hàng trên điện thoại; nút nhỏ 44 px trên điện thoại.

Ngân sách trang đầu nâng từ 139 lên 141 KB gz (thêm 1,6 KB, ghi ở `docs/performance.md`). Quy ước mới ở `.agents/rules/ui-conventions.md` mục Accessibility.

Cả 45 phát hiện của bản soát đã được xử lý (mục 1–19).

---


# Plan BD: Thiết kế lại toàn bộ khu thành viên theo hệ thiết kế tham khảo (ĐÃ LÀM, lên staging)

Anh yêu cầu 17/10/2026: redesign lại toàn bộ các màn hình, tham khảo https://claude.ai/artifact/J2CxgYnqNafiJy5ZwTLxAF và các phong cách design chuyên nghiệp, để hoàn thiện toàn bộ hệ thống HBAC. Gộp Plan BC (kiểu Cloudflare) và Plan BB (Tạo bill từng bước).

## Bản tham khảo có gì

Canvas "eDiploma: Thiết kế lại giao diện", 486 màn, một hệ thiết kế dùng chung (`ed.css`) và các màn của một hệ thống quản trị: khung app, đăng nhập, danh sách, biểu mẫu, hộp thoại, thông báo, các trạng thái tải, lỗi, rỗng, không có quyền. Những điểm em lấy:

- **Nguyên tắc:** mỗi màn **một hành động chính**, đặt ở góc phải đầu trang, việc phụ gom vào menu; **thất bại phải nói lý do** và việc cần làm tiếp; **chỉ hiện việc được làm** (không có quyền thì ẩn); chữ tiếng Việt thống nhất ("xoá, khoá, huỷ", gọi đúng tên nghiệp vụ).
- **Màu theo vai trò:** chữ chính `#1B2437`, chữ phụ `#3E4A63`, chú thích `#5F6C85` (5,3:1), đường kẻ `#E2E7F0`, nền trang `#F4F6FA`; nút chính đậm đủ cho chữ trắng (4,9:1); bốn cặp trạng thái chữ trên nền nhạt, đều trên 4,5:1 (thành công `#1C7A43`/`#E5F4EB`, chú ý `#8A5300`/`#FFF2D6`, lỗi `#B42318`/`#FDECEA`, thông tin `#2F55C7`/`#EEF3FF`).
- **Chữ:** tiêu đề trang 24/32 đậm, tiêu đề khối 18/26, tiêu đề nhỏ 16/24, nội dung 14/22, phụ 13/20, chú thích 12/16.
- **Khung:** thanh bên 270 px nền trắng (logo ở đầu cao 64 px, tiêu đề nhóm chữ in nhỏ, mục đang mở **nền màu chính chữ trắng**, mục con có chấm), thanh trên 64 px, **đầu trang** (tiêu đề lớn, đường dẫn, nút chính bên phải, kẻ dưới), thanh hành động dính đáy cho biểu mẫu (Huỷ, nút chính).
- **Thành phần:** thẻ viền 1 px bo 12 px bóng rất nhẹ, có đầu thẻ; bảng đầu cột chữ in nhỏ trên nền `#F8FAFC`, hàng 12 px trên dưới, rê chuột đổi nền; nhãn trạng thái dạng viên thuốc 24 px tối đa 3 từ; nút cao 40 (nhỏ 32), bo 8; ô nhập 40 viền `#CFD7E4`, focus viền màu chính và vòng 3 px nhạt; nhãn ô 13/600; lỗi ngay dưới ô; tab gạch chân; bộ lọc dạng viên thuốc; nút gộp; hộp thoại ba cỡ (S 440 xác nhận, M 600 biểu mẫu, L 840 xem trước, XL toàn màn) với đầu, thân, chân có kẻ trên, nút chính bên phải đúng động từ, việc không hoàn tác dùng nút đỏ; thông báo góc phải trên nền màu theo loại, lỗi giữ đến khi đóng; trạng thái rỗng có biểu tượng, câu, nút; bước làm (wizard) và tiến độ.

## Làm gì (mỗi mục một commit)

1. **Nền tảng:** màu theo vai trò (`ink`, `ink-2`, `ink-3`, `line`, `line-2`, `canvas`, bốn cặp trạng thái) trong `tailwind.config` cho sáng và tối; cỡ chữ, bo góc (8, 12, 16), bóng (nhẹ cho thẻ, sâu cho hộp thoại và menu). Mọi màn dùng chung, không màu lẻ.
2. **Bộ thành phần dùng chung** (`components/ui/`): Button (chính, phụ, nhẹ, đỏ, đỏ viền; 40 và 32 trên máy tính, 44 trên điện thoại), IconButton, Field/Input/Select/Textarea (nhãn, gợi ý, lỗi ngay dưới), Chip năm sắc, Card (đầu, thân), Table và Toolbar (tìm, lọc, ẩn hiện cột), Pager, Pills, Segmented, Tabs gạch chân, Alert bốn sắc, Toast bốn sắc và "đang xử lý", Modal S/M/L/XL, Menu, EmptyState, Stepper, thanh tiến độ, danh sách khoá-giá trị, vùng kéo thả tệp, Tooltip. Các thành phần cũ trỏ sang bộ mới, không để hai kiểu song song.
3. **Khung app:** thanh bên 270 px theo bản tham khảo (giữ ba nhóm và nút thu gọn đã làm, mục đang mở nền màu chính), thanh trên 64 px (menu tài khoản đã làm), **đầu trang mới** cho mọi màn (tiêu đề, đường dẫn ở trang con, nút chính bên phải), thanh hành động dính đáy cho biểu mẫu.
4. **Từng màn**, theo thứ tự dùng nhiều, mỗi màn đủ máy tính và điện thoại, sáng và tối: Cá nhân; Duyệt; **Tạo bill** (các bước như Plan BB); Công việc (bảng, hộp chi tiết); Thông báo; Sự kiện (danh sách, chi tiết, trình chiếu); Thống kê; Gửi mail (đợt gửi, mẫu, Form); Bài viết (danh sách, trình viết); Tài liệu; Cài đặt (mọi mục); Nhật ký; Gen & bàn giao; Hồ sơ.
5. **Trạng thái hệ thống:** đăng nhập kiểu hai nửa (giới thiệu HBAC bên trái, thẻ đăng nhập bên phải; điện thoại chỉ thẻ), quên và đặt lại mật khẩu, đang khởi động, đang tải trang, lỗi trong trang và toàn trang, không tìm thấy, không có quyền; trạng thái rỗng và lỗi tải riêng cho từng danh sách.
6. **Chữ trên màn:** soát mọi thông báo lỗi để luôn nói lý do và việc cần làm; mỗi màn một nút chính; ẩn việc không có quyền; thống nhất từ ngữ.
7. **Soát lại toàn bộ** bằng bài soát của Plan BA (axe, tràn ngang, vùng chạm, nhảy bố cục; 5 khổ; sáng và tối) và các bộ kiểm tra hiện có; cập nhật `.agents/rules/ui-conventions.md`.

Trang công khai (trang chủ, Tin tức, HBAAC, Tuyển thành viên) **không đổi**: chúng có thiết kế riêng đã duyệt.

## Đã chốt (17/10/2026)

Anh duyệt canvas "HBAC Hub: Thiết kế lại giao diện" (https://claude.ai/artifact/BSiS1j9nQ6bMzwycA8jJvw, 41 khung) và giao "code theo design mới và đưa lên staging, đảm bảo testing cẩn thận". Theo canvas:

1. **Font Inter**, **màu xanh HBAC**: không đổi nền tảng. Canvas dựng từ Design System HBAC Hub (https://claude.ai/artifact/KmeVhrwu9oov11sR2RcGpQ), lấy đúng token trong code (slate, brand, navy; nút 44 px; bo 12/16/24), nên mục 1 ở trên thu về: không thêm bộ màu mới.
2. **Tạo bill:** 6 bước (Loại bill, Khoản chi, Người ứng tiền, Chia cho ai, Hoá đơn, Xem lại và tạo); bước xong thu thành một dòng có nút Sửa; cột Tóm tắt bên phải; thanh dưới có Quay lại và Tiếp tục; bước cuối là phần xem lại, không còn hộp bật lên. Điện thoại cùng các bước, một bước một màn.
3. **Chữ giữ như hiện tại**: chuẩn hoá từ ngữ là Plan BE, chưa duyệt. Canvas có vài chữ khác code (ví dụ "Điểm danh hộ"): làm theo chữ trong code.
4. **Không thêm API mới** chỉ để vẽ cho giống canvas: phần nào chưa có dữ liệu thì bỏ, hoặc dùng dữ liệu đang có.

## Làm theo đợt (mỗi mục một commit, mỗi đợt lên staging)

- **Đợt 1:** khung (thanh bên, thanh trên); thành phần dùng chung còn thiếu (lọc dạng viên thuốc, thẻ số liệu, dải tóm tắt navy); Cá nhân; Duyệt; Tạo bill; Đăng nhập.
- **Đợt 2:** Công việc (bảng, hộp chi tiết); Thông báo; Sự kiện (danh sách, điểm danh, trình chiếu); Thống kê (Thành viên, Quỹ).
- **Đợt 3:** Gửi mail (danh sách, soạn đợt gửi); Bài viết (danh sách, soạn); Tài liệu (danh sách, một bài).
- **Đợt 4:** Cài đặt (Thành viên, Tài khoản, Vai trò, Email, Nội dung trang và các mục còn lại); Gen & bàn giao; Nhật ký; Hồ sơ; chi tiết bill; Quỹ cần hoàn.

**Đã làm (17/10/2026):** cả 4 đợt, mỗi màn một commit, mỗi đợt lên staging và kiểm ở đó (chỉ đọc).
Kiểm ở local: bộ chạy thử từng màn (Cá nhân 18 bước, Duyệt 9, Tạo bill đủ 6 bước và hoàn ứng 5
bước rồi tạo thật, đăng nhập thật, điểm danh hộ và huỷ, lọc ở Bài viết, Tài liệu, Gửi mail, bảng
Thành viên và thanh hàng loạt, chi tiết bill), bài soát Plan BA trên 418 trang (7 khổ, sáng và
tối, thành viên và quản trị): 0 lỗi axe, 0 tràn ngang, 0 vùng chạm hỏng, CLS cao nhất 0,063.
Giữ như cũ vì đã khớp canvas: bảng và hộp Công việc, trang soạn đợt gửi, trình viết bài, trang
một tài liệu, Nhật ký, Hồ sơ, Quỹ cần hoàn, trình chiếu QR. Chưa vẽ theo canvas (để sau nếu anh
muốn): thanh bước của trình chuyển gen, mã QR mẫu ở Tài khoản, ô "Sắp tới" ở Cá nhân (cần API).
Trang đầu 141,1 KB, ngân sách nâng 141 → 143 KB (`docs/performance.md`).

## Kiểm tra

- Mỗi mục: typecheck, test, chụp màn 390/768/1280/1366×657/1920, sáng và tối.
- Bài soát Plan BA không được kém hơn hiện nay (0 lỗi axe, 0 tràn ngang, 0 vùng chạm hỏng, CLS dưới 0,1); các bộ kiểm tra Tạo bill, Gửi mail, Duyệt chạy lại ở local và staging.
- Ngân sách trang đầu: thành phần mới thay thành phần cũ; vượt thì báo trước.
- Làm trên nhánh riêng, lên staging theo từng nhóm màn để anh xem dần.

---


# Plan BC: Thiết kế lại UI/UX khu thành viên theo kiểu trang quản trị Cloudflare (GỘP VÀO Plan BD)

Anh yêu cầu 17/10/2026: tham khảo cách thiết kế trang và các tab nhỏ hơn giống các trang của Cloudflare; redesign lại UI/UX đúng chuẩn quốc tế. Gộp Plan BB (Tạo bill từng bước) vào đây, làm theo cùng kiểu.

## Cloudflare làm thế nào (hệ thiết kế Kumo, mã nguồn mở)

- **Đầu trang** (khối Page Header): đường dẫn (breadcrumb), tiêu đề và một dòng mô tả, nút hành động bên phải, và **hàng tab nằm ngay dưới**, ngăn với nội dung bằng một đường kẻ mảnh.
- **Hai kiểu tab:** tab **gạch chân** cho các phần của một trang (Overview, Metrics, Settings…), chữ đậm hơn khi chọn, vạch màu chính ở dưới. Tab **dạng nút gộp** cỡ nhỏ (cao 26 px, chữ 12 px) cho bộ lọc và thanh công cụ. Phím mũi tên chuyển tab; tab tràn thì có nút cuộn ở mép.
- **Bề mặt phẳng:** thẻ nền trắng, viền mảnh 1 px, gần như không bóng, bo góc nhỏ. Chữ dày đặc hơn (14 px), màu trung tính, một màu chính cho hành động.
- **Thẻ cài đặt:** mỗi mục là một hàng; bên trái tiêu đề và mô tả, bên phải nút gạt hoặc ô nhập; chân thẻ có link hướng dẫn.
- **Danh sách tài nguyên** (Resource List): thanh công cụ trên bảng (tìm, lọc, nút chính bên phải), bảng hàng gọn, menu ⋯ cuối hàng, phân trang dưới. **Trạng thái rỗng** (Empty) có biểu tượng, tiêu đề, một câu giải thích và nút làm việc đầu tiên.

Nguồn: [Kumo Tabs](https://kumo-ui.com/components/tabs), [Kumo Page Header](https://kumo-ui.com/blocks/page-header), [Kumo Layer Card](https://kumo-ui.com/components/layer-card), [Kumo trên GitHub](https://github.com/cloudflare/kumo/releases).

## Làm gì (mỗi mục một commit)

1. **Nền tảng: màu và cỡ theo vai trò** (semantic tokens trong `tailwind.config`): `surface`, `surface-muted`, `hairline`, `text`, `text-muted`, `primary` cho sáng và tối, để mọi màn dùng chung thay vì từng màu lẻ. Bề mặt phẳng hơn: viền 1 px, bo góc 8–12 px (thay 16 px), bóng rất nhẹ. Giữ màu xanh HBAC làm màu chính, giữ các mức tương phản đã đạt ở Plan BA.
2. **Đầu trang mới** (`PageHeader` làm lại): đường dẫn ở các trang con (Sự kiện › Tên sự kiện, Gửi mail › Đợt gửi, Bài viết › Sửa bài, Tài liệu › Tên tài liệu, Thống kê › Hồ sơ) thay cho link "← Quay lại"; tiêu đề trang (h1) và mô tả nằm trong trang; nút hành động bên phải; hàng tab gạch chân ngay dưới, có đường kẻ chạy hết chiều ngang. Thanh trên cùng chỉ còn chuông, giao diện sáng/tối, tài khoản (trên điện thoại vẫn hiện tên màn ngắn gọn).
3. **Tab nhỏ hai kiểu** (`Tabs` làm lại): gạch chân cho các phần của trang (Duyệt, Thống kê, Gửi mail, Thông báo, Bài viết, Hồ sơ); nút gộp cỡ nhỏ cho lựa chọn trong thẻ và bộ lọc (kỳ thống kê, cách chia bill, Sửa nhanh/Mã HTML, máy tính/điện thoại). Chữ 14 px, cao 36 px trên máy tính; trên điện thoại vùng chạm vẫn 44 px. Tab tràn có nút cuộn ở mép (thay vì chỉ mờ dần).
4. **Thẻ cài đặt hai cột** (`SettingRow`): tiêu đề và mô tả bên trái, điều khiển bên phải, xếp chồng trên điện thoại; chân thẻ có nút Lưu và link hướng dẫn. Áp cho Cài đặt (Tài khoản, Thông tin chung, Email, Google, Ngân hàng), Thông báo → Tự động, Nội dung trang.
5. **Danh sách gọn kiểu Resource List** (`ResourceTable`): thanh công cụ (tìm, lọc dạng ô chọn nhỏ, nút chính bên phải), hàng cao 44–48 px, đầu cột chữ nhỏ màu nhạt, menu ⋯ cuối hàng, phân trang dưới; trên điện thoại thành danh sách thẻ. Áp cho Thành viên, Ban, Vai trò, Nhật ký, Bài viết, Đợt gửi mail, Sự kiện, Tài liệu.
6. **Trạng thái rỗng và đang tải thống nhất** (`EmptyState`, khung chờ đúng cỡ): mọi danh sách trống có biểu tượng, tiêu đề, một câu và nút việc đầu tiên.
7. **Áp từng màn** theo thứ tự dùng nhiều: Cá nhân, Duyệt, Tạo bill (mục 8), Công việc (đầu bảng), Thống kê, Thông báo, Sự kiện, Gửi mail, Bài viết, Tài liệu, Cài đặt, Nhật ký, Gen & bàn giao.
8. **Tạo bill từng bước** (Plan BB, theo kiểu này): các bước xếp dọc, chỉ bước đang làm mở ra, bước xong thu thành một dòng tóm tắt có nút Sửa, bước chưa tới hiện tên mờ; Tiếp kiểm tra bước rồi mở bước sau; bước nằm trên địa chỉ (Back quay lại bước trước); sáu bước: Loại bill → Khoản chi → Người ứng tiền → Chia cho ai (hoàn ứng bỏ qua) → Thêm (sự kiện/dự án, hoá đơn, email; bỏ qua được) → Xem lại và tạo; sửa bước trước làm bước sau "Cần xem lại"; Tóm tắt luôn thấy (cột phải từ xl, dòng dưới trên màn nhỏ).
9. **Soát lại toàn bộ** bằng bài soát của Plan BA (axe, tràn ngang, vùng chạm, nhảy bố cục, sáng và tối, 5 khổ) và các bộ kiểm tra hiện có; cập nhật quy ước UI (`.agents/rules/ui-conventions.md`).

Trang công khai (trang chủ, Tin tức, HBAAC, Tuyển thành viên) **không đổi**: chúng có thiết kế riêng đã duyệt.

## Cần anh chốt

1. **Tiêu đề trang:** em đề xuất **đưa vào trong trang** như Cloudflare (đường dẫn, tiêu đề, mô tả, nút, tab), thanh trên cùng chỉ còn công cụ. Hoặc: giữ tiêu đề trên thanh trên cùng như bây giờ.
2. **Độ phẳng:** em đề xuất **phẳng như Cloudflare** (viền mảnh, bo góc 8–12 px, gần như không bóng). Hoặc: giữ thẻ bo tròn 16 px có bóng như hiện tại, chỉ đổi tab và đầu trang.
3. **Xem trước:** em đề xuất **làm bản mẫu tĩnh 3 màn** (Duyệt, Cài đặt → Thành viên, Tạo bill) ở máy tính và điện thoại, sáng và tối, để anh duyệt mắt trước khi sửa cả app. Hoặc: làm thẳng vào code, duyệt trên staging.
4. **Ba điểm của Tạo bill** (từ Plan BB): bước xong thu thành một dòng (đề xuất) hay để mở; 6 bước (đề xuất) hay 4; bỏ hộp xem lại bật lên (đề xuất) hay giữ.

## Kiểm tra

- Mỗi mục: typecheck, test, chụp màn 390/768/1280/1366×657/1920 sáng và tối.
- Cuối cùng: bài soát Plan BA không được kém hơn hiện nay (0 lỗi axe, 0 tràn ngang, 0 vùng chạm hỏng, CLS dưới 0,1), các bộ kiểm tra Tạo bill, Gửi mail, Duyệt chạy lại ở local và staging.
- Ngân sách trang đầu: các thành phần mới thay thành phần cũ, không cộng thêm; nếu vượt, báo trước.

---


# Plan BB: Tạo bill theo từng bước, làm xong bước này mới hiện bước sau (GỘP VÀO Plan BC, mục 8)

Anh yêu cầu 17/10/2026: thiết kế màn Tạo bill thành các bước, thực hiện xong từng bước mới hiện phần tiếp theo, thay vì để tất cả trên một màn hình như hiện tại.

## Hiện trạng (Plan AX, 02/10/2026)

- **Máy tính (từ lg):** một màn. Chọn loại bill (2 thẻ), rồi cùng lúc hiện "Khoản chi" (số tiền, nội dung, người ứng, ngày, gắn sự kiện/dự án, hoá đơn), "Chia cho ai" (danh sách người, cách chia), cột Tóm tắt bên phải (từ xl) và nút Tạo bill mở hộp xem lại.
- **Điện thoại, máy tính bảng (dưới lg):** đã đi từng bước (Khoản chi → Chia cho ai → Xem lại, bước nằm trên địa chỉ `?step=`), nhưng mỗi bước vẫn dồn nhiều ô; bước sau chỉ hiện khi bấm Tiếp.
- Cả hai cách cùng dùng một bộ quy tắc (`bill-steps.ts`, `schema.ts`) và nháp giữ trong tab (`bill-draft.ts`).

## Làm gì (mỗi mục một commit)

1. **Một kiểu từng bước cho mọi màn hình** (bỏ bố cục một màn của máy tính), theo mẫu "vertical stepper" của Material 3 và trang thanh toán của Shopify/Stripe:
   - Các bước xếp dọc trong một cột đọc được (768 px, `ui.page.read`). Chỉ **bước đang làm mở ra**; bước **đã xong thu lại thành một dòng tóm tắt** (ví dụ "350.000 đ · Tiền sân · 17/10") có nút **Sửa**; bước **chưa tới hiện tên mờ, khoá**, để người tạo biết còn gì phía trước.
   - Mỗi bước có nút **Tiếp** ở cuối: bấm thì kiểm tra bước đó (báo lỗi ngay dưới ô sai), đạt thì thu bước lại và mở bước sau, cuộn tới và đặt focus vào ô đầu tiên của bước mới.
   - Bước nằm trên địa chỉ (`?step=`) ở mọi màn hình: nút Back của trình duyệt và điện thoại quay về bước trước; mở một bước chưa tới được thì về bước đầu còn thiếu và nói vì sao (như hiện nay).
2. **Các bước, mỗi bước một việc:**
   1. **Loại bill:** chia cho thành viên, hay quỹ CLB hoàn lại. Bấm một thẻ là sang bước sau luôn.
   2. **Khoản chi:** số tiền, nội dung, ngày chi.
   3. **Người ứng tiền:** chọn người (danh sách có ảnh, tìm không dấu; ai thiếu tài khoản ngân hàng thì mờ kèm lý do).
   4. **Chia cho ai** (chỉ bill chia; hoàn ứng bỏ qua): chọn người, "Cả ban …", chia đều hay tuỳ chỉnh, "Chia nốt".
   5. **Thêm (không bắt buộc):** gắn sự kiện hoặc dự án, ảnh hoá đơn, gửi email thông báo. Có nút **Bỏ qua**.
   6. **Xem lại và tạo:** bản đọc lại đầy đủ (`BillReviewBody`), nút **Tạo bill**. Không còn hộp xem lại bật lên riêng.
3. **Sửa một bước đã xong:** bấm Sửa mở lại bước đó, các bước sau thu lại nhưng giữ giá trị. Nếu sửa làm bước sau không còn đúng (đổi số tiền khi đang chia tuỳ chỉnh, đổi người ứng khi người đó đang nằm trong danh sách chia…), bước đó được đánh dấu **"Cần xem lại"** và phải bấm Tiếp lại khi tới nó.
4. **Tóm tắt luôn thấy:** máy tính từ xl giữ cột Tóm tắt bên phải (số tiền, người ứng, số người, mỗi người trả), cập nhật theo từng bước; dưới xl là một dòng tóm tắt ở thanh dưới, cạnh nút Tiếp.
5. **Bàn phím và trình đọc màn hình:** dòng tiêu đề mỗi bước là nút (`aria-expanded`, `aria-current="step"` cho bước đang làm); Enter trong ô cuối của bước bằng bấm Tiếp; khi mở bước mới có một dòng thông báo cho trình đọc màn hình ("Bước 3 trên 6: Người ứng tiền").

## Cần anh chốt

- **Bước đã xong:** em đề xuất **thu lại thành một dòng tóm tắt có nút Sửa** (gọn, nhìn vào biết ngay đã nhập gì). Hoặc: giữ nguyên mở phía trên, bước mới hiện bên dưới (trang dài dần).
- **Chia nhỏ:** em đề xuất **6 bước như trên** (mỗi bước một việc, "Người ứng tiền" và "Thêm" thành bước riêng). Hoặc: 4 bước (Loại → Khoản chi gồm cả người ứng và phần thêm → Chia cho ai → Xem lại).
- **Hộp xem lại bật lên của máy tính:** em đề xuất **bỏ**, vì bước Xem lại đã là bản đọc lại. Hoặc: giữ hộp xác nhận cuối.

## Kiểm tra

- Test thuần cho thứ tự bước, bước nào tới được, bước nào cần xem lại sau khi sửa (`bill-steps.ts`).
- Playwright local rồi staging, điện thoại 390 px và máy tính 1366/1920: đi hết các bước của bill chia và bill hoàn ứng; nút Back; mở `?step=` chưa tới; sửa một bước đã xong làm bước sau "Cần xem lại"; nháp còn sau khi tải lại trang; chỉ dùng bàn phím; bài soát UI/UX (axe, tràn ngang, vùng chạm, nhảy bố cục) cho màn này.

---


# Plan AZ: Gửi mail chỉ còn HTML, từ mẫu, sửa nhanh khi soạn (ĐÃ LÀM)

> Anh duyệt 17/10/2026 cả hai đề xuất: mẫu Markdown cũ chuyển sang HTML khi mở hoặc lưu (không chạy công cụ đổi hàng loạt); có "Lưu vào mẫu" ghi đè mẫu gốc sau khi hỏi. Khác plan: nút "Lưu thành mẫu" đổi tên thành "Lưu thành mẫu mới" để phân biệt; Enter trong chế độ Sửa nhanh xuống dòng trong cùng ô thay vì tạo một khối mới.

Anh yêu cầu 17/10/2026: hoàn thiện chức năng gửi mail, chỉ giữ gửi mail HTML, từ mẫu đã dựng sẵn, có thể chỉnh sửa nhanh trong lúc soạn mail.

## Hiện trạng (sau Plan AY, chưa lên production)

- Mẫu, đợt gửi, mail xác nhận của Form có hai kiểu soạn: HTML (mặc định) và Markdown, đổi qua lại bằng nút chuyển.
- Soạn HTML là sửa **mã**: muốn đổi một câu, một ngày giờ hay địa chỉ nút phải tìm trong ô mã. Người không biết HTML khó dùng.
- "Tạo đợt gửi" cho chọn một mẫu hoặc "Trống".

## Làm gì (mỗi mục một commit)

1. **Chỉ còn HTML.**
   - Bỏ nút chuyển kiểu soạn, thanh định dạng Markdown, phần "Khung mail" (màu, dòng đầu, dòng cuối) ở mẫu, đợt gửi và Form.
   - Server: mọi lần **lưu** mẫu, đợt gửi, Form mà nội dung còn là Markdown thì chuyển sang HTML trước khi lưu (dùng chính bộ chuyển của Plan AY, khung của CLB đi kèm), nên từ nay không còn gì mới lưu ở Markdown.
   - Mẫu và bản nháp cũ đang là Markdown: mở ra là thấy ngay bản HTML đã chuyển (kèm một dòng báo), lưu là xong. Đợt đã gửi giữ nguyên, chỉ để xem.
   - Form đang chạy với mail xác nhận Markdown vẫn gửi như cũ cho tới khi được sửa (server vẫn đọc được Markdown cũ, không gửi lệch).
2. **Đợt gửi đi từ mẫu.**
   - "Tạo đợt gửi" mở danh sách mẫu (thẻ có ảnh thu nhỏ của mail); "Trống" đổi thành mẫu "Khung CLB" có sẵn, nên mọi đợt đều bắt đầu từ một mẫu.
   - Đợt gửi nhớ mẫu nó xuất phát (`template_id`, migration 0036, chỉ thêm cột). Ở đợt gửi có **"Lưu thay đổi vào mẫu"** (cập nhật mẫu gốc, hỏi trước) bên cạnh "Lưu thành mẫu mới".
3. **Sửa nhanh ngay trên mail** (cách của Mailchimp, Brevo, Stripo):
   - Màn soạn có hai chế độ: **Sửa nhanh** (mặc định) và **Mã HTML** (như bây giờ, cho người cần).
   - Sửa nhanh: mail hiện như người nhận thấy; bấm vào một đoạn chữ, tiêu đề, ô bảng là gõ sửa ngay tại chỗ. Bấm vào nút hoặc liên kết, ảnh: một ô nhỏ hiện bên cạnh để đổi chữ và địa chỉ (liên kết), địa chỉ ảnh và chữ thay thế (ảnh).
   - Chip biến (`{{Họ tên}}` …) chèn vào đúng chỗ con trỏ trong mail.
   - Mọi chỉnh sửa ghi ngược vào mã HTML (một nguồn duy nhất). Hoàn tác bằng Ctrl+Z. Mail nằm trong khung cách ly: không chạy được script nào trong mail khi sửa.
   - Mã đã qua bộ lọc an toàn của Plan AY như cũ khi xem trước, gửi thử, gửi thật.
4. **Điện thoại:** sửa nhanh dùng được bằng chạm (ô sửa liên kết, ảnh hiện thành tấm trượt dưới đáy); chế độ Mã HTML vẫn có nhưng không mặc định.

## Cần anh chốt

- **Mẫu Markdown cũ trên production** (4 mẫu ban đầu và mẫu CLB đã tạo): em đề xuất **chuyển khi mở hoặc lưu** như trên, không chạy công cụ đổi hàng loạt. Hoặc: em viết công cụ chuyển hết một lần trước khi lên production.
- **"Lưu thay đổi vào mẫu"** ghi đè mẫu gốc (sau khi hỏi): em đề xuất có. Hoặc chỉ cho "Lưu thành mẫu mới".

## Kiểm tra

- Test server: lưu Markdown thì thành HTML; Form Markdown cũ vẫn gửi đúng; `template_id` lưu và cập nhật mẫu.
- Test giao diện (thuần): ghi ngược sửa nhanh vào mã (chữ, liên kết, ảnh, biến) không làm hỏng cấu trúc, không còn thuộc tính phụ của trình sửa.
- Playwright local rồi staging: tạo đợt từ mẫu, sửa nhanh một câu, một nút, một ảnh, chèn biến, gửi thử cho mình; điện thoại 390 px.

---


# Plan AY: Mẫu mail HTML tự do (ĐÃ LÀM)

> Anh duyệt 16/10/2026, cả 3 điểm theo đề xuất (giữ dòng chân mail, ảnh https từ mọi nơi, chưa chuyển CSS vào từng thẻ). Khác plan: HTML lưu đúng như gõ và chỉ làm sạch khi xem trước, gửi thử, gửi thật, để màn soạn không tự viết lại mã đang gõ. Sửa thêm: hàng đợi trước đây không đọc khung riêng của đợt gửi (màu, dòng đầu, dòng cuối), nên mail gửi thật luôn dùng khung mặc định.

Anh yêu cầu 16/10/2026: tính năng tạo mẫu mail HTML không cố định ở định dạng như hiện tại; HTML là mặc định ở màn gửi mail ra ngoài.

## Hiện trạng

- Mẫu mail, đợt gửi và mail xác nhận của Form tự động đều chỉ có **nội dung Markdown**. Server dựng HTML từ Markdown, rồi luôn bọc trong **một khung cố định** (`campaignLayout`): dải màu có tên CLB ở trên, hộp bo góc rộng 600 px, chân mail xám ở dưới. Người soạn chỉ đổi được màu và hai dòng chữ (`MailStyle`).
- Vì vậy không thể dùng mail thiết kế sẵn (Canva, Mailchimp, Stripo, BEE…), không đặt được ảnh banner tràn khung, không chia cột, không đổi phông, nền hay bố cục: mail nào cũng một kiểu.

## Làm gì (mỗi mục một commit)

1. **Hai kiểu soạn cho mẫu, đợt gửi và mail xác nhận của Form: HTML là mặc định** (anh chốt 16/10/2026: "HTML cần là mặc định ở màn gửi mail ngoài"), Markdown vẫn chọn được.
   - Migration 0035, chỉ thêm cột: `format` (`markdown` | `html`) cho `mail_templates`, `mail_campaigns`, `mail_forms`. Những gì **đang có** giữ `markdown` (gửi y như cũ); mọi thứ **tạo mới** ở màn Gửi mail là `html`.
   - Mẫu, đợt gửi hay Form mới không mở ra trang trắng: có sẵn một **khung HTML khởi đầu** của CLB (dải màu, tên CLB, thân mail, chân mail, giống mail hiện tại nhưng viết bằng HTML nên sửa được mọi chỗ). Hộp "Tạo đợt gửi" vẫn cho chọn mẫu như bây giờ.
   - Đợt gửi tạo từ mẫu nhận luôn kiểu của mẫu; "Lưu thành mẫu" và "Nhân bản" giữ kiểu.
2. **Mail HTML không bị bọc khung**: HTML anh viết hoặc dán vào là toàn bộ mail người nhận thấy. Chỉ giữ một dòng nhỏ cuối mail "Bạn nhận mail này từ HBAC. Liên hệ: …", vì nó giúp mail đỡ bị đánh dấu spam và người nhận biết vì sao nhận mail.
   - Biến `{{Tên cột}}` dùng được cả trong chữ lẫn trong đường link, ảnh. Giá trị điền vào được thoát ký tự HTML như hiện nay, nên dữ liệu trong danh sách không thể chèn mã vào mail.
3. **Làm sạch HTML trên server, khi lưu và khi gửi**: bỏ `<script>`, `<iframe>`, `<object>`, `<embed>`, `<form>`, mọi thuộc tính `on…` (onclick…), link `javascript:`, `<base>`, `<meta http-equiv>`, `@import` và `expression()` trong CSS. Link chỉ nhận `http(s)`, `mailto`, `tel`; ảnh chỉ nhận `https` hoặc ảnh trong thư viện. Được giữ `<style>`, bảng, `style=""`, phông, màu, ảnh, nút: những gì mail thiết kế sẵn cần. Dùng `rehype-parse` + `rehype-sanitize` (cùng họ `unified` đang dùng để dựng Markdown, chạy được trên Worker), danh sách cho phép viết riêng cho mail.
   - Màn soạn báo rõ những gì đã bị bỏ ("Đã bỏ 1 thẻ script, 2 thuộc tính onclick"), để anh không bất ngờ khi mail khác bản dán vào.
4. **Màn soạn HTML**:
   - Ô soạn mã (chữ đơn cách, phím Tab thụt dòng), nút **"Mở file .html"** để nạp file xuất từ Canva, Mailchimp…, và chip biến bấm để chèn như bây giờ.
   - Xem trước đúng bản người nhận thấy, trong khung bị cô lập (đã có), ở độ rộng máy tính và điện thoại, từng người nhận.
   - **"Chuyển sang HTML"** cho mẫu Markdown đang có: tạo HTML từ bản hiện tại, kể cả khung, để anh sửa tiếp từ đó thay vì bắt đầu từ trang trắng. Không có chiều ngược lại.
   - Bước Kiểm tra thêm: mail quá 100 KB (Gmail cắt bớt mail trên 102 KB), có `<style>` (một số ứng dụng mail bỏ qua, nên viết CSS ngay trong `style=""`), ảnh `http` không an toàn, thiếu tiêu đề.
5. **Bản chữ đi kèm**: mail HTML vẫn gửi kèm bản chữ thuần (tự lấy chữ từ HTML, giữ link), như mail Markdown bây giờ, để không bị chấm điểm spam vì chỉ có HTML.

Không đổi: hàng đợi gửi, giới hạn mỗi ngày, tạm dừng, gửi lại, Google Sheet, quyền `mail.campaigns`.

## Kiểm thử

- Unit test bộ làm sạch: từng loại mã nguy hiểm ở trên bị bỏ; bảng, `style`, ảnh, nút, `<style>` hợp lệ được giữ; biến trong chữ và trong `href`/`src` được thoát ký tự, link độc hại sau khi điền bị bỏ; dòng chân mail luôn có; bản chữ thuần.
- Chạy lại toàn bộ test mail đang có (mail Markdown không đổi một ký tự: so HTML trước và sau).
- Playwright ở local (mail ghi ra log, không gửi thật): tạo mẫu HTML, dán một mail xuất từ trình thiết kế, xem trước máy tính và điện thoại, tạo đợt gửi từ mẫu, gửi thử, Form tự động với xác nhận HTML; bộ kiểm mail-aw chạy lại.
- Staging: gửi thử cho chính mình (mail trên staging chỉ về hộp thư của anh), mở trong Gmail web, Gmail điện thoại, Outlook nếu có.

## Công sức

- Khoảng 1 ngày. Mail hệ thống (mã OTP, thông báo bill, nhắc nợ…) không thuộc màn Gửi mail nên không đổi. Một migration chỉ thêm cột (0035), hai thư viện nhỏ (`rehype-parse`, `rehype-sanitize`). API giữ nguyên các action, chỉ thêm trường `format`.

## Cần anh chốt

1. Mail HTML **vẫn giữ một dòng chân mail nhỏ** "Bạn nhận mail này từ HBAC…" (em đề xuất giữ), hay bỏ hẳn để mail đúng 100% bản thiết kế?
2. **Ảnh ngoài**: cho dùng ảnh từ bất kỳ địa chỉ `https` nào (mail xuất từ Canva, Mailchimp hay để ảnh trên máy chủ của họ; em đề xuất cho), hay chỉ ảnh trong thư viện của CLB?
3. **Tự chuyển CSS trong `<style>` vào từng thẻ** cho Gmail và Outlook: em đề xuất **chưa làm** (mail xuất từ các trình thiết kế đều đã làm sẵn bước này), chỉ cảnh báo ở bước Kiểm tra.

---

# Plan AX: Thiết kế lại màn Tạo bill (ĐÃ LÀM)

> Làm theo cả 3 đề xuất (3 bước trên điện thoại, chip "Cả ban …", giữ bill đang soạn). Khác plan: thẻ Tóm tắt bên phải từ 1280 px (xl), dưới đó là thanh nút; máy tính bảng (dưới 1024 px) cũng làm từng bước. Ba commit thay vì sáu (các mục 3–6 cùng nằm trong một màn). Đo (local, CPU chậm 4 lần): mọi thao tác 63–187 ms, không long task khi dùng; bộ kiểm `ax.mjs` 43/43.

Anh yêu cầu 02/10/2026: thiết kế màn Tạo bill đẹp và dễ dùng hơn, dễ dùng cả trên điện thoại ("có thể là trên điện thoại thì thao tác từng bước một"). Tên người ứng bị cắt đã sửa riêng (`862f089`).

## Hiện trạng

- **Máy tính**: hai thẻ cạnh nhau. Thẻ trái: số tiền, nội dung, người ứng, ngày, gắn sự kiện, minh chứng. Thẻ phải: chọn loại (Các thành viên / Quỹ CLB hoàn ứng) nằm lẫn trong phần chọn người, ô tìm, Chia đều / Tuỳ chỉnh, danh sách đã chọn, danh sách thành viên. Thanh dưới có tóm tắt và nút Tạo bill, bấm thì mở hộp Xem lại.
- **Điện thoại**: dồn cả hai thẻ vào một màn, tính chiều cao cho vừa (`useFitHeight`); phần trên chỉ cao 60% màn và cuộn riêng, danh sách người cũng cuộn riêng. Nhãn ô bị ẩn để tiết kiệm chỗ. Một màn có ba vùng cuộn.
- **Loại bill**: chọn ở giữa màn, nhưng nó đổi cả màn (hoàn ứng không có phần chia người), nên đáng lẽ phải chọn đầu tiên.
- **Chọn người ứng**: ô chọn của trình duyệt, không tìm được, không có ảnh trong danh sách.
- **Chọn người chia**: chỉ tích từng người hoặc "Chọn tất cả"; muốn chia cho cả một Ban thì phải tích từng người.

## Làm gì (mỗi mục một commit)

1. **Loại bill chọn đầu tiên**, hai thẻ lớn trên cùng: "Chia cho thành viên" và "Quỹ CLB hoàn ứng", mỗi thẻ một dòng giải thích. Chọn hoàn ứng thì phần chia người biến mất.
2. **Ô chọn người ứng mới**: bấm mở danh sách có ảnh, ô tìm không dấu, người chưa đủ tài khoản ngân hàng hiện mờ kèm lý do (thay cho việc bị ẩn đi, khiến người dùng không hiểu vì sao không thấy tên).
3. **Chia cho ai**:
   - Hàng chip "Cả ban …" để thêm cả một Ban một lần, dùng đúng quy tắc của Ban: chỉ để chọn nhanh, không cấp quyền gì.
   - Người đã chọn hiện dạng danh sách gọn kèm số tiền từng người.
   - Ở chế độ Tuỳ chỉnh, một dòng cho biết "Còn thiếu / thừa X đ" và nút "Chia nốt phần còn lại đều cho mọi người".
4. **Máy tính**: bố cục ba phần rõ ràng: Khoản chi | Chia cho ai | thẻ Tóm tắt dính bên phải. Thẻ Tóm tắt gồm tổng tiền, số người, mỗi người bao nhiêu, người ứng, nút Gửi duyệt / Tạo bill. Bấm nút vẫn qua bước Xem lại như bây giờ.
5. **Điện thoại làm từng bước**:
   - Ba bước: **1 Khoản chi** (loại, số tiền, nội dung, người ứng, ngày; gắn sự kiện và minh chứng gấp gọn), **2 Chia cho ai**, **3 Xem lại và gửi**. Bill hoàn ứng chỉ có bước 1 và 3.
   - Thanh dưới có Quay lại / Tiếp và dòng "Bước 1/3". Nút Tiếp mờ kèm lý do khi bước chưa đủ (dùng chung `billFormProblem`).
   - Bước nằm trong địa chỉ (`?step=2`), nên nút Back của điện thoại lùi một bước chứ không thoát màn.
   - Mỗi bước một vùng cuộn, nhãn ô hiện đủ. Bỏ cách tính chiều cao cho vừa màn.
6. **Không mất dữ liệu đang nhập**: lỡ rời màn rồi quay lại trong cùng tab thì bill đang soạn vẫn còn (sessionStorage, theo thành viên, xoá khi tạo xong). Không lưu số tài khoản hay ảnh minh chứng.

Không đổi: API, quy tắc tiền (`bill-form`, `schema`: chia đều không lệch đồng nào, tổng tuỳ chỉnh phải khớp), khoá màn khi chưa có tài khoản ngân hàng, tải minh chứng sau khi tạo bill, gửi email thông báo (người duyệt).

## Kiểm thử

- Unit test: chia nốt phần còn lại, thêm cả Ban (chỉ thành viên hiện tại, không trùng), điều kiện qua từng bước, khôi phục bản đang soạn.
- Bộ Playwright mới (local, mail ở chế độ log):
  - tạo bill chia đều, tuỳ chỉnh, hoàn ứng, có minh chứng; thêm cả Ban; người ứng chưa đủ tài khoản;
  - điện thoại 360 và 390 px: đi hết ba bước, nút Back lùi bước, tải lại vẫn giữ bill đang soạn;
  - máy tính 1366, 1920 px, sáng và tối; không cuộn ngang.
  Chạy lại bộ rà lỗi mọi màn và đo độ mượt.
- Staging: kiểm giao diện, không tạo bill thật (mail trên staging về hộp thư của anh).

## Công sức

- Khoảng 1 ngày. Không đổi API, không migration.

## Cần anh chốt

1. Điện thoại **3 bước** (Khoản chi → Chia cho ai → Xem lại), máy tính giữ một màn, như trên (em đề xuất).
2. Chip **"Cả ban …"** ở bước Chia cho ai (em đề xuất có).
3. **Giữ bill đang soạn** khi lỡ rời màn (mục 6, em đề xuất có).

---

# Plan AW: Bố cục chung và Gửi mail dễ dùng hơn (ĐÃ LÀM)

Anh yêu cầu 01/10/2026: chức năng gửi mail thân thiện, dễ dùng hơn; mở rộng chiều ngang và cỡ các thành phần cho vừa 16:10, 16:9 và điện thoại; bớt khoảng trắng hai bên; các màn tương đồng theo một theme; "không to quá, không bé quá", dễ nhìn, dễ dùng.

## Hiện trạng (đo ở local, 1366×768, 1920×1080, 390 px)

- Mỗi màn một chiều rộng tối đa: Tài liệu, Thành viên 768 px; Duyệt, Sự kiện, Cài đặt, Thông báo, Bài viết 896 px; Trang chủ thành viên, Nhật ký, Mail 1024 px; Thống kê 1152 px; Công việc không giới hạn. Ở 1920 px vùng nội dung rộng 1.664 px, nên màn 896 px trống hai bên mỗi bên khoảng 380 px.
- Tiêu đề trang, thanh tab, khoảng cách giữa các khối mỗi màn một kiểu (Gửi mail: tab chia đều cả bề ngang; Công việc: chip; Cài đặt: tab khác).
- Gửi mail:
  - Danh sách đợt gửi: chỉ tên, tiêu đề, số người; không thấy tiến độ gửi, không tìm, không lọc; ở 1920 px chỉ chiếm 1024 px.
  - Màn soạn: máy tính hai cột (soạn | kiểm tra, xem trước), nhưng nút Gửi ở đầu cột phải, xa chỗ đang soạn; người nhận đã nạp vẫn chiếm chỗ lớn; điện thoại: tên đợt bị cắt, "Nhân bản" chiếm một dòng, tab "Dán danh sách / File CSV / Google Sheet" xuống dòng, xem trước nằm cuối trang dài.
  - Tạo đợt mới: luôn trống, chọn mẫu ở chỗ khác.

## Làm gì (mỗi mục một commit)

1. **Ba cỡ chiều rộng dùng chung** (`ui.page` trong `components/ui/styles.ts`), mỗi màn chọn một:
   - **Đọc** (tài liệu, hồ sơ, form một cột): 768 px, dòng chữ không quá dài.
   - **Quản lý** (danh sách, bảng, cài đặt, thống kê, duyệt, thông báo, mail): 1024 px trên laptop 1366, 1152 px từ 1536, 1280 px từ 1920; trên 1366 gần như dùng hết vùng.
   - **Làm việc** (Công việc, soạn bài, soạn đợt mail): hết vùng, tối đa 1600 px để màn 2560 không bị kéo dài quá.
     Khi làm: soạn bài, soạn đợt mail dừng ở khung sẵn có của vùng chính (1536 px, nội dung 1472 px); riêng bảng Công việc vẫn tràn hết màn như anh đã chốt ở Plan AQ 1b.
   Kèm khung tiêu đề trang dùng chung (tiêu đề, mô tả ngắn, nút chính bên phải; điện thoại: nút xuống dưới), một kiểu thanh tab, khoảng cách giữa các khối như nhau. Cỡ giữ theo chuẩn đang có (ô nhập 42 px, nút 44 px, chữ 14 px), rà các chỗ lệch chuẩn.
2. **Danh sách đợt gửi**: mỗi đợt một dòng có trạng thái, thanh tiến độ (đã gửi/tổng, lỗi), giờ gửi gần nhất, thao tác nhanh (Mở, Nhân bản, Tạm dừng/Gửi tiếp); ô tìm và lọc theo trạng thái; trang trống có lời dẫn.
3. **Tạo đợt mới từ mẫu**: "Tạo đợt gửi" mở hộp chọn: Trống, hoặc một mẫu (thẻ có xem trước nhỏ), đặt tên luôn trong hộp.
4. **Màn soạn đợt gửi**:
   - Thanh bước trên cùng (1 Người nhận, 2 Nội dung, 3 Kiểm tra và gửi), bấm để nhảy tới; thanh thao tác dính ở đáy (trạng thái lưu, Gửi thử cho tôi, Gửi) để nút Gửi luôn trong tầm tay.
   - Người nhận đã nạp thu gọn thành một dòng tóm tắt ("64 người, 3 cột, 2 dòng bị bỏ") kèm Xem và Đổi.
   - Biến (`{{Cột}}`) là chip bấm để chèn.
   - Xem trước dính bên phải khi cuộn (máy tính); điện thoại: hai tab Soạn / Xem trước như màn soạn bài.
   - Điện thoại: tên đợt xuống dòng, Nhân bản vào menu "⋯", tab nguồn danh sách dùng biểu tượng và nhãn ngắn.
5. **Mẫu mail và Form tự động**: mẫu dạng lưới thẻ có xem trước; form cùng kiểu thẻ, cùng thanh tác vụ.
6. **Áp bố cục chung cho các màn còn lại** (Trang chủ thành viên, Duyệt, Thông báo, Sự kiện, Thống kê, Tài liệu, Bài viết, Cài đặt, Gen và bàn giao, Nhật ký), mỗi khu một commit.

## Kiểm thử

- Đo và chụp mọi màn ở 1280×720, 1366×768, 1536×864, 1680×1050, 1920×1080, 2560×1440, 390 và 360 px, sáng và tối: không cuộn ngang, chiều rộng đúng cỡ đã chọn, không chữ bị cắt.
- Bộ kiểm mail mới: tạo từ mẫu, nạp danh sách (dán, CSV), tóm tắt người nhận, chèn biến, gửi thử (local `MAIL_PROVIDER=log`), thanh thao tác dính, tab Soạn/Xem trước trên điện thoại; chạy lại toàn bộ bộ kiểm đã có (122 trường hợp) và rà lỗi mọi màn (68 lượt).
- Local trước, rồi staging (mọi mail trên staging chỉ về `MAIL_REDIRECT_TO`).

## Công sức

- Khoảng 1,5 ngày. Không đổi API, không migration (trừ khi danh sách đợt gửi cần thêm số đã gửi/lỗi trong một lần đọc: thêm vào action đang có).

## Cần anh chốt

1. Ba cỡ chiều rộng như trên (em đề xuất), nhất là cỡ **Quản lý** 1024 / 1152 / 1280 px.
2. Làm cả 6 mục, hay Gửi mail trước (mục 1–5) rồi mới áp cho các màn khác (mục 6).

---

# Plan AV: Bảng Công việc không phình theo thời gian (ĐÃ LÀM)

Anh yêu cầu 01/10/2026, sau khi bơm dữ liệu thử lên staging: tìm phương án tối ưu hợp lý nhất cho bảng Công việc.

## Đo trên staging (502 task, 742 lượt giao người, 373 thành viên dự án)

- Mỗi lần tải bảng đầy đủ (mở trang Công việc, hoặc lượt hỏi khi bảng đã đổi) trả về **mọi thẻ của mọi dự án**, kể cả việc xong từ lâu: 219 KB JSON, **12,5 KB khi nén** (Cloudflare tự nén gzip). Băng thông không phải vấn đề.
- Cái tốn thật là **D1: khoảng 4.900 dòng đọc mỗi lần** (task 1.506, người được giao 2.226 vì đọc cả bảng dù task không được trả về, thành viên dự án 1.119). Hạn mức Free 5 triệu dòng đọc mỗi ngày, dùng chung với production.
  - Kênh live chạy bình thường: lượt hỏi định kỳ thường trả "không đổi" (1 dòng), rẻ.
  - Mở trang Công việc, hoặc tải lại sau khi bảng đã đổi: mỗi lần một lượt đầy đủ. 30 người, mỗi người 20 lần một ngày, là khoảng 2,9 triệu dòng, và tăng theo số task.
  - Kênh live sự cố: bảng hỏi 15 giây một lần, lượt nào cũng đầy đủ nếu có ai vừa sửa. 30 người mở bảng có thể đốt hết hạn mức đọc trong vòng một giờ.
- **Giới hạn 1.000 thẻ** (`LIMIT 1000`, mới cập nhật trước): quá 1.000 task, việc cũ nhất (kể cả việc chưa xong của dự án ít hoạt động) biến khỏi bảng.
- Production hiện **0 task**: chưa gấp, nên làm trước khi CLB dùng nhiều.

## Ba hướng

| | A. Bảng chỉ chứa việc đang chạy | B. Đồng bộ từng phần (chỉ gửi thẻ đã đổi) | C. Tải theo từng dự án |
|---|---|---|---|
| Làm gì | Thẻ chưa xong, hoặc xong trong 30 ngày, của dự án chưa lưu trữ. Việc xong cũ hơn và dự án đã lưu trữ: tải khi mở | Cột `rev` cho từng task, bảng ghi task đã xoá; `listTasks(since)` trả các thẻ đổi sau phiên bản đang giữ | Bảng chỉ tải dự án đang xem và "Việc của tôi" |
| Dòng đọc mỗi lượt đầy đủ | Theo số việc đang chạy (thường 100–300), không theo tổng | Lượt nhỏ khi có thay đổi; lần đầu vẫn đọc tất cả | Theo một dự án |
| Giới hạn 1.000 | Hết (việc đang chạy không tới 1.000) | Vẫn còn ở lần tải đầu | Theo dự án |
| Độ phức tạp, rủi ro | Thấp: đổi câu truy vấn, một action mới, nút "Xem việc xong cũ hơn" | Cao: migration, xoá, đổi thành viên dự án, lệch phiên bản là sai dữ liệu | Trung bình: bộ chọn dự án cần số đếm riêng, mất chuyển dự án tức thì (Plan AK) |
| Cách các nền tảng làm | Jira, Trello, Linear: bảng ẩn việc xong cũ, xem trong lưu trữ hoặc lịch sử | Linear (sync engine riêng) | Jira (mỗi board một dự án) |

**Em đề xuất A**: đúng chỗ đau (dòng đọc, giới hạn 1.000), giữ nguyên cách đồng bộ hiện có (phiên bản bảng, kênh live, nhớ trên trình duyệt), ít rủi ro nhất. B để sau, chỉ khi số việc đang chạy lớn lên thật.

## Làm gì (mỗi mục một commit)

1. **Bảng chỉ chứa việc đang chạy**: `listTaskRows` lấy thẻ `status != 'done'` hoặc `done_at` trong 30 ngày (ngưỡng ở `system_config` `TASK_BOARD_DONE_DAYS`, mặc định 30), của dự án chưa lưu trữ; người được giao chỉ của các thẻ đó; kèm số việc xong cũ hơn theo dự án (một `COUNT ... GROUP BY`). Chỉ mục mới (migration 0034) để D1 không quét cả bảng. Giới hạn nâng lên 2.000 và ghi cảnh báo vào nhật ký nếu chạm.
2. **Xem việc cũ khi cần**: action mới `listProjectHistory(projectId, before)` (đọc được như bảng, phân trang 100); cột Hoàn thành có nút "Xem việc xong cũ hơn (n)"; mở dự án đã lưu trữ thì tải việc của nó theo cách này. Thẻ cũ được mở lại (Mở lại) thì vào bảng như mọi thay đổi.
3. **Kênh live sự cố**: bảng hỏi 30 giây thay vì 15 giây, để giữ hạn mức đọc khi có sự cố.

Không đổi: thống kê (tính trên server từ D1), "Việc của tôi", số đếm nav, quyền, kênh live.

## Kiểm thử

- Unit test: điều kiện "đang chạy" (ranh giới 30 ngày, giờ Việt Nam), gộp việc cũ vào cột Hoàn thành, thẻ mở lại.
- Đo lại trên staging với dữ liệu đã bơm: số dòng đọc mỗi lượt tải bảng (mục tiêu dưới 1.500 với dữ liệu hiện tại), dung lượng, thời gian; chạy lại toàn bộ bộ kiểm (122 trường hợp) và thử tải 30 người.

## Công sức

- Khoảng nửa ngày. Một action mới, migration 0034 chỉ thêm chỉ mục.

## Cần anh chốt

1. **Phương án A** (em đề xuất) hay B, C.
2. **Ngưỡng 30 ngày** cho việc đã xong còn hiện trên bảng.

---

# Plan AU: Bớt request, bớt lượt gọi D1 (ĐÃ LÀM mục 1–3)

Anh yêu cầu 01/10/2026: tối ưu request và đảm bảo hệ thống mượt trên các thao tác của người dùng, test kỹ hiệu năng.

## Đo hiện trạng (local, 01/10/2026; script `perf.mjs`, `smooth.mjs` trong scratchpad)

**Độ mượt khi bấm đã tốt**: CPU chậm 4 lần, mọi thao tác trong khu thành viên phản hồi 5–330 ms (mở bảng 198–327 ms, mở task 99–115 ms, chuyển trang dưới 35 ms), không có long task. Phần đáng làm là **số request** (mỗi request trên mạng thật thêm khoảng 100–300 ms) và **số lượt gọi D1** mỗi request.

| Thao tác | Request | Vấn đề |
|---|---|---|
| Đăng nhập → màn đầu | 8 | `app-data` đã trả kèm lúc đăng nhập nhưng bị bỏ đi và tải lại; `approvals/counts` 2 lần |
| Tải lại trang chủ thành viên | 7 | `counts` 2 lần (lần hai do kênh live nối lại) |
| Mở trang Duyệt | 6 | 6 request riêng, mỗi cái một lượt kiểm phiên; sau mỗi lần duyệt tải lại khoảng 6 cái |
| Gửi bình luận, sửa task | 2 | Mỗi lần tải lại `counts` dù bình luận không đổi số đếm |
| Để yên 10 phút, trang chủ | 9 | `counts` ×5, `me` ×2, `live/ticket` ×2: khoảng 54 request/giờ mỗi người |
| Để yên 10 phút, bảng Công việc | 16 | thêm `tasks` ×7: khoảng 96 request/giờ |

Đọc code (agent) thấy thêm: request đã huỷ vẫn chạy tới server (transport không truyền `signal` cho `fetch`); một thông báo về tiền làm tải lại hồ sơ và tải lại cả ảnh minh chứng đang hiện; bấm một thông báo đã đọc tải lại cả hộp thư; task đang mở tự hỏi lại dù bảng đã hỏi cùng một câu; `getBillDetail` 4 lượt D1 nối tiếp, `getAppData` 5 lượt; trang chủ thành viên tải cả danh sách thành viên chỉ để đọc một cấu hình; `getPendingBills` sẽ lỗi khi quá 99 bill chờ duyệt (cùng loại lỗi 100 tham số đã sửa ở `98d47be`).

## Làm gì (mỗi mục một commit)

1. **Khởi động**: dùng luôn `app-data` trả về lúc đăng nhập; kênh live nối lại chỉ đọc lại khi dữ liệu cũ hơn lúc bắt đầu nối; truyền `signal` cho `fetch` để request bị thay thế thật sự huỷ. Đích: đăng nhập 8 → 5 request, tải lại 7 → 5.
2. **Chạy ngầm**: bỏ vòng hỏi `me` 5 phút (gộp "phiên bản quyền" vào `counts`, chỉ đọc lại hồ sơ khi số này đổi); vé kênh live chỉ xin khi cần nối; task đang mở không tự hỏi riêng nữa, theo bảng. Đích: để yên 10 phút trang chủ 9 → 3–5, bảng 16 → 8–10.
3. **Sau mỗi thao tác**: bình luận không tải lại `counts`; bấm thông báo sửa thẳng trong bộ nhớ (server đã trả số chưa đọc); thông báo về tiền chỉ làm mới đúng phần liên quan, không tải lại hồ sơ và ảnh minh chứng.
4. **Trang Duyệt một request**: action mới `getApprovalsView` đọc cả 6 phần trong một `db.batch`; duyệt, xác nhận trả về phần đã đổi để màn sửa thẳng; `getPendingBills` không còn mỗi bill một tham số. Đích: mở trang 6 → 1 request, 12 → 2 lượt D1.
5. **Gộp lượt gọi D1** trên server: `getBillDetail` 4 → 2, `getAppData` 5 → 1 batch, `getTask` 3 → 2, `markNotificationsRead` và `listMyNotifications` 2 → 1; trang chủ thành viên nhận ngưỡng quá hạn kèm `getMyDebts`, không tải `app-data` chỉ vì nó.

Chưa làm trong plan này: ảnh minh chứng thu nhỏ (đang tải nguyên ảnh dạng base64), cần đổi cách lưu.

## Kiểm thử

- Chạy lại `perf.mjs` và `smooth.mjs`, bảng trước / sau cho từng thao tác; chạy lại toàn bộ bộ kiểm đã có (`multi.mjs` 41, `inline.mjs` 24, `as-rules`, `as-projects`, `at3`, `at4`) và test API, giao diện.
- Test mới cho `getApprovalsView` (đúng quyền: người duyệt, người ứng, người nợ thấy đúng phần của mình) và cho việc gộp batch.
- Đo trên staging (độ trễ thật tới D1): cần một tài khoản thử trên staging. Em đề xuất tạo `perf@hbac.test` chỉ trên staging, vai trò như thành viên thường, xoá sau khi đo.

## Công sức

- Khoảng 1 ngày. Một action mới (`getApprovalsView`), không migration.

## Cần anh chốt

1. Làm cả 5 mục, hay ưu tiên mục nào trước (em đề xuất 1, 2, 3 trước: rẻ, lợi cho mọi người mỗi ngày).
2. Cho tạo tài khoản thử `perf@hbac.test` trên staging để đo độ trễ thật.

---

# Plan AT: Hộp chi tiết task dễ dùng hơn (ĐÃ LÀM)

Anh yêu cầu 01/10/2026: chỉnh UI/UX hộp task cho dễ dùng và tối ưu hơn. Làm tiếp trên nhánh `feat/task-roles`.

## Hiện trạng (chụp ở 1440 px và 390 px, task có 9 dòng hoạt động)

- Máy tính: cột trái chỉ có mô tả (thường 1–2 dòng) nên gần như trống; bình luận và lịch sử, phần dùng nhiều nhất, bị dồn vào cột phải 384 px; ô viết bình luận nằm ngang cả hộp ở đáy, xa luồng bình luận.
- Sửa bất kỳ trường nào (đổi hạn, thêm người) phải bấm bút chì, mở **hộp thứ hai chồng lên**, sửa, lưu, đóng.
- Nút xoá nằm sát nút đóng ở góc trên, dễ bấm nhầm.
- Trạng thái là một nhãn nhỏ; nút chuyển trạng thái ở giữa cột phải, không gắn với trạng thái.
- Bình luận liên tiếp của cùng một người lặp lại tên và ảnh mỗi dòng; giờ hiện kiểu "11:41 30-09".
- Điện thoại: phải cuộn qua hết thuộc tính và nút mới tới bình luận.

## Làm gì (mỗi mục một commit)

1. **Bố cục theo các nền tảng quen thuộc** (Jira, Linear, OpenProject): cột trái rộng là tiêu đề, mô tả, link, rồi **Hoạt động** với ô bình luận ngay dưới luồng; cột phải hẹp (khoảng 320 px) là **Trạng thái** (nhãn lớn kèm các nút chuyển ngay dưới), người được giao, hạn, ưu tiên, người giao, ngày tạo. Sửa, xoá vào menu "⋯", xa nút đóng.
2. **Sửa tại chỗ, không mở hộp thứ hai** (cho ai `canEditTask` cho phép): bấm tiêu đề, mô tả để sửa ngay; người được giao, hạn, ưu tiên là ô chọn nhỏ ngay ở cột phải (chọn người có tìm không dấu); link thêm, xoá tại chỗ. Mỗi trường lưu riêng khi xong (Enter, bấm ra ngoài), có trạng thái "Đang lưu" riêng từng trường, Esc huỷ. Hộp Tạo task giữ như hiện nay.
3. **Hoạt động gọn hơn**: gộp bình luận liên tiếp của cùng người trong 5 phút (một tên, một ảnh); giờ dạng "30/09, 11:41" (hôm nay: "11:41", hôm qua: "Hôm qua 11:41"); mở task thì cuộn tới dòng mới nhất; bình luận đang gõ dở được giữ lại khi đóng hộp (theo từng task, trên trình duyệt).
4. **Điện thoại**: hai tab "Chi tiết" và "Hoạt động (n)", ô bình luận luôn ở đáy; nút chuyển trạng thái thành thanh dính dưới tab Chi tiết.

## Kiểm thử

- Unit test cho phần thuần: gộp bình luận, định dạng giờ, giữ bình luận dở.
- Chạy lại `multi.mjs` (41 trường hợp) và thêm trường hợp sửa tại chỗ từng trường, người không có quyền không thấy ô sửa; đo ở 1280×720, 1366×768, 1536×864, 1920×1080 và 390 px, sáng và tối; anh xem chạy headful ở local trước khi lên staging.

## Công sức

- Khoảng 1 ngày, không đổi API hay migration.

## Cần anh chốt

1. **Mục 2, sửa tại chỗ** (em đề xuất làm: đỡ mở hộp chồng hộp).
2. **Mục 3**: Plan P (tách tab Bình luận / Lịch sử) đang tạm dừng theo ý anh; mục này chỉ gộp bình luận liên tiếp, không tách tab. Có muốn thêm lọc "Tất cả · Bình luận · Lịch sử" không?

---

# Plan AS: Vai trò chuẩn, ai tạo dự án, ai thêm task (ĐÃ LÀM, lên staging)

Anh yêu cầu 01/10/2026: Thủ quỹ là Trần Thị Minh Thư, dự phòng là Nguyễn Văn Lê Đạt, còn lại tự chia cho hợp lý; Trưởng ban và Phó ban đều tạo được Dự án ban; đề xuất ai được thêm task; viết script đưa cấu hình chuẩn lên staging.

## Đã làm trên staging (01/10/2026)

`tools/org-setup.mjs` (có test `tools/org-setup.test.mjs`) đọc sơ đồ tổ chức `assets/org/hbac-org-2026.csv` (ngoài git: chỉ Ban, họ tên, chức vụ, email), tìm tài khoản theo email rồi theo họ tên (trùng tên thì không đoán), và đặt:

| Vai trò | Quyền | Ai giữ |
|---|---|---|
| Quản trị viên (hệ thống) | mọi quyền, kể cả cấu hình hệ thống, nhật ký, gửi link đặt lại mật khẩu | Nguyễn Đức Lâm, Nguyễn Văn Lê Đạt |
| Ban Chủ nhiệm | mọi quyền trừ cấu hình hệ thống (và trừ 2 quyền chỉ của quản trị viên) | Chủ nhiệm, 3 Phó chủ nhiệm |
| Thủ quỹ | duyệt bill, thống kê quỹ (thêm `fund.pay` khi có, Plan AR) | Trần Thị Minh Thư |
| Trưởng ban | thống kê Ban mình, dự án (tạm `tasks.manage`), gửi thông báo | 3 Trưởng ban |
| Phó ban | thống kê Ban mình, dự án (tạm `tasks.manage`) | 7 Phó ban |
| Biên tập trang công khai | bài viết, nội dung trang, mail danh sách | Trưởng, Phó ban Truyền thông |
| Phụ trách sự kiện | sự kiện và điểm danh, mail danh sách | Trưởng, Phó ban Đối ngoại & Sự kiện |
| Phụ trách chuyên môn | tài liệu, sự kiện và điểm danh (buổi đào tạo) | Trưởng, Phó ban Chuyên môn |

- Kết quả staging: khớp 69/69 người (60 theo email, 9 theo tên); cấp 25, thu hồi 4 (Quản trị viên của Nguyễn Huy Hoàng, Trần Thị Minh Thư, Nguyễn Anh Tùng, Nguyễn Thái Phong; nay họ có Ban Chủ nhiệm, Thủ quỹ, Trưởng ban); 69 người vào Ban (Chủ nhiệm 4, Chuyên môn 19, Đối ngoại & Sự kiện 31, Truyền thông 15). Chạy lần hai không đổi gì. Ghi `role_history` và một dòng log `ORG_SETUP`.
- Không đụng vai trò ngoài bảng trên ("Gửi mail" trên staging), và không đổi Ban của 4 tài khoản không có trong sơ đồ.
- Dự phòng thủ quỹ: Lê Đạt là Quản trị viên nên đã làm được mọi việc của Thủ quỹ (kể cả `fund.pay` sau này) mà không cần giữ thêm vai trò Thủ quỹ.

## Vấn đề với cách tạm hiện nay

`tasks.manage` là quyền quản lý **mọi** dự án (sửa, xoá task, duyệt, đổi thành viên, lưu trữ) chứ không riêng dự án Ban mình. Cho 10 Trưởng, Phó ban giữ nó thì Phó ban Truyền thông sửa được dự án của Ban Chuyên môn.

## Làm gì (mỗi mục một commit)

1. **Quyền mới `projects.create` ("Tạo dự án")**: tạo dự án, người tạo thành người quản lý dự án đó; không cho quyền gì trên dự án của người khác. `createProject` đổi từ `tasks.manage` sang `projects.create` (người có `tasks.manage` vẫn tạo được). Script đổi Trưởng ban, Phó ban sang `projects.create`; `tasks.manage` (quản lý mọi dự án) chỉ còn ở Ban Chủ nhiệm.
2. **Ai thêm task** (em đề xuất phương án A, giống Trello, Asana, Jira, OpenProject với vai trò Member mặc định):
   - **A. Mọi thành viên dự án thêm được task** và giao cho bất kỳ ai trong dự án (kể cả mình). Người tạo sửa, xoá task của mình khi task chưa sang Chờ duyệt. Duyệt sang Hoàn thành, trả lại, mở lại, sửa và xoá task của người khác vẫn chỉ người quản lý dự án. Người được giao được báo như hiện nay, nên giao bừa sẽ bị thấy ngay.
   - B. Thành viên chỉ thêm task giao cho chính mình; giao cho người khác vẫn là quản lý. Chặt hơn nhưng thành viên không nhờ được nhau.
   - C. Giữ như cũ: chỉ quản lý thêm task.
   Luật nằm ở hàm thuần trong contract (`canCreateTask`, `canEditTask`), server và UI cùng dùng, có unit test.
3. **`fund.pay`** theo Plan AR, script cấp cho Thủ quỹ.
4. **Production**: chạy `node tools/org-setup.mjs production` (chỉ xem) để anh duyệt danh sách cấp, thu hồi; rồi `--apply --yes-production`. Trước đó ghi Time Travel bookmark. Production hiện có 7 Quản trị viên, sau khi chạy còn 2.

## Kiểm thử

- Unit test: `taskAccess` mới (thêm, sửa, xoá task theo người tạo, thành viên, quản lý, lưu trữ), `projects.create` không mở quyền trên dự án khác; test script (đã có, 6 test).
- Local trước, rồi staging với các tài khoản theo từng vai trò.

## Công sức

- Mục 1 và 2 khoảng nửa ngày, migration không cần (quyền mới chỉ là tên trong danh mục).

## Anh đã chốt 01/10/2026

1. **Ai thêm task: phương án A.**
2. **Giữ vai trò "Gửi mail"** (một quyền `mail.campaigns`) để cấp tạm cho một thành viên trong Ban khi cần rồi thu hồi. Script đặt quyền của nó nhưng không bao giờ đổi người giữ (đã áp trên staging).

## Phân tích mục 1: ai tạo, ai quản lý dự án (chờ anh chọn)

Các nền tảng tương tự đều tách **tạo dự án** khỏi **quản lý dự án**: tạo là một quyền chung, quản lý là theo từng dự án, người tạo thành quản lý của dự án mình tạo. Quyền quản lý mọi dự án chỉ dành cho quản trị.

| Nền tảng | Ai tạo dự án | Ai quản lý |
|---|---|---|
| OpenProject (mẫu của trang Công việc) | quyền chung "Create projects" gán qua vai trò | người tạo là Project admin của dự án đó; quản trị hệ thống quản lý mọi dự án |
| Jira | quyền chung tạo dự án (team-managed) | Project admin theo từng dự án |
| Asana, Trello, Linear, ClickUp | mọi thành viên (admin có thể hạn chế) | chủ dự án, admin của dự án |
| GitHub tổ chức | thành viên (tuỳ cài đặt) | người tạo là admin của repo |

Với CLB 69 người, 4 Ban, 10 Trưởng và Phó ban:

- **(a) Giữ `tasks.manage` cho Trưởng, Phó ban** (đang tạm áp trên staging): không phải code, nhưng 10 người sửa, duyệt, xoá được task và dự án của mọi Ban, kể cả nhầm tay. Ai chịu trách nhiệm duyệt task của Ban nào sẽ không rõ.
- **(b) Quyền `projects.create`** (cách của OpenProject, Jira): Trưởng, Phó ban tạo dự án và quản lý dự án mình tạo; Trưởng ban thêm Phó ban làm đồng quản lý trong dự án. `tasks.manage` chỉ còn ở Ban Chủ nhiệm để gỡ kẹt. Khoảng 1–2 giờ code, không migration. **Em đề xuất.**
- (c) Ai cũng tạo dự án (cách của Asana, Trello): đơn giản nhất nhưng với 69 người dễ sinh dự án rác và Dự án ban trùng nhau; bỏ.
- (d) Trưởng, Phó ban quản lý mọi dự án của Ban mình (theo `projects.team_id`, Plan AQ mục 3): trái quyết định 30/09 "Ban chỉ để nhóm, code phân quyền không đọc Ban" (`teams.test.ts`); bỏ.

Kết hợp với phương án A, thành viên tự thêm task nên người quản lý không bị dồn việc tạo task; họ giữ phần duyệt, trả lại và sửa task của người khác.

Anh chốt (b) ngày 01/10/2026.

---

# Plan AQ: Hoàn thiện Công việc (ĐÃ DUYỆT)

Anh yêu cầu 01/10/2026: hoàn thiện chức năng công việc, mở rộng chiều ngang màn hình, và các phần đã bàn (dự án gắn Ban, bộ lọc Ban). Làm trên nhánh mới tách từ `main`.

## Hiện trạng

- Trang `/tasks` bị giới hạn 1024 px (`max-w-5xl` trong `TasksPage.tsx`) dù khung app cho tới 1536 px: bốn cột Kanban mỗi cột ~245 px trên mọi màn rộng. Hộp chi tiết task tối đa 672 px, mô tả, link, bình luận và lịch sử xếp một cột.
- "Dự án ban" chỉ là một loại dự án gắn với khoá (`kind = 'team'`, `gen_id`); bảng `projects` không ghi dự án thuộc Ban nào. "Thêm cả ban" chỉ thêm người một lần.
- Bộ chọn dự án: Việc của tôi, Dự án của tôi, Dự án khác, Đã lưu trữ, ô tìm theo tên. Có ô tìm task. Không lọc theo Ban, loại dự án, người làm, hạn hay độ ưu tiên.

## Nguyên tắc giữ nguyên

- Ban chỉ để phân loại và lọc (quyết định 30/09/2026): ai xem, sửa được dự án vẫn theo `taskAccess` (thành viên, người quản lý, `tasks.manage`). `api/test/teams.test.ts` vẫn giữ: code phân quyền không đọc Ban.
- Bảng vẫn kéo thả từ `lg`, dưới `lg` là tab cột; mọi thay đổi vẫn tức thì qua kênh live như Plan AJ, AM.

## Làm gì (mỗi mục một commit)

1. **Bảng rộng hết màn**: trang Công việc dùng hết khung app (tới 1536 px). Bốn cột chia đều, mỗi cột tối thiểu 280 px; màn hẹp hơn thì cuộn ngang trong bảng, không cuộn cả trang. Đầu cột dính trên cùng khi cuộn dài. Thanh bên app vẫn thu gọn thành biểu tượng trên trang này dưới 1536 px như hiện nay. Kiểm ở 1280, 1366×657, 1440, 1920, 2560 px.
1b. **Rộng hơn nữa cho màn 16:9 và 16:10** (anh yêu cầu 01/10/2026, ĐÃ LÀM): trang Công việc bỏ giới hạn 1536 px; thanh bên chỉ hiện biểu tượng trên trang này tới 1920 px (1536 và 1680 là laptop phổ biến); hộp chi tiết task cao gần hết màn, rộng 1024 → 1152 → 1280 → 1440 px theo màn; hộp tạo/sửa task và hộp dự án hai cột từ `lg`, rộng 896–1024 px. Đo ở local: cột bảng 1536 px 295 → 344, 1680 px 331 → 380, 1920 px 359 → 395, 2560 px 359 → 555; hộp sửa task hết phải cuộn ở 1280×720 và 1366×768.
2. **Hộp chi tiết task rộng hơn**: từ `lg` rộng tới 1024 px, hai cột: trái là tiêu đề, mô tả, link; phải là trạng thái, người làm, hạn, ưu tiên rồi bình luận và lịch sử. Điện thoại giữ một cột như cũ.
3. **Dự án gắn Ban** (migration 0034: `projects.team_id`, cho phép trống, chỉ dùng cho Dự án ban):
   - tạo hoặc sửa Dự án ban thì chọn Ban; chọn xong gợi ý sẵn thành viên của Ban đó và tên "Ban <tên> – <khoá>", vẫn sửa tay được;
   - dự án ban đã có: màn sửa gợi ý Ban mà đa số thành viên dự án đang thuộc, người quản lý xác nhận;
   - `Project.teamId` đi kèm mọi lần đọc dự án.
4. **Lọc dự án theo Ban và loại** trong bộ chọn dự án: hàng nút "Tất cả · <từng Ban> · Sự kiện/liên ban", lọc cả "Dự án của tôi" và "Dự án khác"; nhớ lựa chọn trên trình duyệt (localStorage, theo người).
5. **Bộ lọc trên bảng**, ghi trên địa chỉ trang để chia sẻ được:
   - người làm: "Của tôi", "Chưa giao", hoặc chọn người trong dự án;
   - hạn: quá hạn, trong 7 ngày, chưa có hạn;
   - độ ưu tiên;
   - số task khớp hiện cạnh tên cột; nút "Bỏ lọc".
   Luật lọc là hàm thuần trong `task-board.ts`, có unit test.
6. **"Việc của tôi" theo Ban và theo dự án**: lọc theo Ban của dự án, nhóm task theo dự án, sắp theo hạn (quá hạn lên đầu, được đánh dấu đỏ).

## Kiểm thử

- Unit test: luật lọc (mục 5, 6), gợi ý Ban theo đa số (mục 3), `sanitize` của `team_id` (chỉ Ban đang hoạt động, chỉ cho Dự án ban).
- Test ranh giới: `teams.test.ts` giữ nguyên; thêm kiểm tra `taskAccess` không đọc `teamId`.
- Kiểm bằng trình duyệt ở local trước (các cỡ màn trên, sáng và tối, kéo thả, tab cột trên điện thoại), so số đo với mong đợi; rồi staging.

## Công sức

- Khoảng 1 ngày. Migration 0034 (0033 đã dùng cho Plan AS) chỉ thêm cột, không dựng lại bảng.

## Cần anh chốt

Anh đã chốt 01/10/2026:

1. **Mỗi Dự án ban bắt buộc thuộc một Ban.**
2. **Chọn Ban chỉ gợi ý thành viên**, người tạo xác nhận; không tự đồng bộ về sau.

---

# Plan AR: Siết chặt hoá đơn (ĐANG BÀN)

**Bàn thêm 01/10/2026.** Production có 3 vai trò: Quản trị viên (vai trò hệ thống, 7 người đang hoạt động), Thủ quỹ (có `bills.approve`, 0 người), Biên tập trang công khai (0 người). Mọi người duyệt hiện là Quản trị viên, mà quy tắc "không tự duyệt hoàn ứng của mình" miễn cho vai trò hệ thống, nên quy tắc đó đang không áp cho ai. Đề xuất đang chờ anh chọn:

- "Người duyệt khác" = một người giữ `bills.approve` khác người tạo và người ứng của bill, đang hoạt động. Vai trò hệ thống chỉ được tự duyệt khi không còn người duyệt nào khác (có lý do, log riêng, báo các quản trị viên).
- Tách việc: Ban Chủ nhiệm duyệt (`bills.approve`); Thủ quỹ, người cầm quỹ, chi tiền hoàn ứng bằng quyền mới `fund.pay` (có thể trùng người duyệt), luôn kèm ảnh giao dịch (anh đã chốt mục này); người giữ `fund.pay` xem được tài khoản người được hoàn (mở rộng quyết định 28/09). Quản trị viên nên thu về 1–2 người.
- Mức chặt cho bill có lợi cho chính người duyệt: (a) luôn cần người khác; (b) theo ngưỡng, dưới ngưỡng mở ngay nhưng báo các người duyệt khác kèm "Cần xem lại" 48 giờ, trên ngưỡng và mọi khoản hoàn ứng cần người khác (em đề xuất); (c) chỉ báo, không chặn.

**Anh đã chốt 01/10/2026:**
- **Phương án (c):** bill có lợi cho chính người duyệt (họ tạo hoặc họ là người ứng) không bị chặn; mọi người duyệt khác được báo ngay trong app, kèm nút xem bill. Mục 1, 2 phía dưới đổi theo: báo thay vì chặn.
- **Tách quyền chi quỹ:** quyền mới `fund.pay` ("Chi quỹ CLB") cho người cầm quỹ. Chỉ người giữ `fund.pay` bấm "đã hoàn" một khoản hoàn ứng, và luôn phải kèm minh chứng chuyển khoản. Người đó có thể trùng hoặc khác người duyệt.
- **Chia vai trò theo danh sách thành viên kèm chức vụ:** xem Plan AS.

Anh yêu cầu 01/10/2026 sau bản phân tích luồng hoá đơn: những chỗ chưa chặt hoặc có thể cải tiến. Mỗi điểm dưới đây đã đối chiếu với code (`domain/bills.ts`, `approvals.ts`, `bill-edit.ts`, `reimburse.ts`).

## Làm gì (mỗi mục một commit)

**Kiểm soát (ưu tiên 1)**

1. **Không tự mở, tự duyệt khoản có lợi cho mình** (A1, A2): bill chia tiền mà người tạo hoặc người ứng là người duyệt vẫn vào hàng chờ, và chỉ người duyệt khác được duyệt. Ngoại lệ: vai trò hệ thống (như quy tắc hoàn ứng hiện có).
2. **Sửa tiền, người chia, người ứng trên bill đang mở luôn quay lại chờ duyệt** (A3), kể cả khi người sửa có `bills.approve`; người sửa không được tự duyệt lại chính lần sửa đó.

**Sổ nợ không lệch (ưu tiên 2)**

3. **Không huỷ bill khi còn khoản "chờ xác nhận"** (A4): người ứng phải xác nhận hoặc bác trước.
4. **Hoàn tác "đã trả" cần lý do** (A5), lý do vào thông báo gửi người nợ và vào log; quá 30 ngày thì chỉ người duyệt hoàn tác được.
5. **Ngày bill trong khoảng hợp lý và quá hạn tính từ lúc bill mở** (B1): ngày chi từ 90 ngày trước tới hôm nay; mốc nhắc nợ là ngày duyệt (cột mới `opened_at`, migration 0035) thay cho ngày chi; khoá sửa ngày khi đã có người trả.
6. **Bác "đã chuyển" kèm lý do** (C2), tuỳ chọn, hiện trong thông báo cho người nợ.

**Gỡ kẹt và chống nhầm (ưu tiên 3)**

7. **Người ứng tiền bị khoá thì người duyệt xác nhận thay** (C1): chỉ khi tài khoản người ứng đang khoá, bắt buộc lý do, log riêng (`SETTLE_ON_BEHALF`), báo cả người ứng lẫn người nợ. Đây là ngoại lệ của quyết định 28/09 "chỉ người ứng xác nhận".
8. **Ngưỡng số tiền lớn** (B2): `system_config` `BILL_LARGE_AMOUNT` (mặc định 5.000.000đ); vượt ngưỡng luôn cần duyệt và màn hình hỏi xác nhận lại số tiền.
9. **Dữ liệu sạch** (B3, B4, B5): không cho phần chia 0 đồng; lý do từ chối, huỷ tối đa 500 ký tự; cảnh báo khi cùng người tạo, cùng số tiền và nội dung trong 5 phút (bấm "vẫn tạo" để tiếp).
10. **Sửa và gửi lại bill bị từ chối** (C3): người tạo sửa bill `REJECTED` rồi gửi duyệt lại, giữ lịch sử các lần từ chối.
11. **Hoàn ứng chặt hơn** (C4): bấm "đã hoàn" phải kèm ảnh giao dịch; hoàn tác "đã hoàn" trong 24 giờ, có lý do.

## Kiểm thử

- Unit test cho từng quy tắc mới (các hàm thuần tách riêng như `billMailRule`, `ownReimbursementProblem`), và test tích hợp cho các luồng duyệt, huỷ, hoàn tác.
- Bill cũ không bị ảnh hưởng: migration 0035 điền `opened_at` cho bill đang mở bằng ngày chi hiện tại để lịch nhắc không đổi đột ngột.
- Local trước, đối chiếu số đo, rồi staging.

## Công sức

- Khoảng 1,5 ngày.

## Cần anh chốt

1. **Mục 1 và 2**: người duyệt cũng phải qua người duyệt khác cho khoản có lợi cho mình (em đề xuất làm).
2. **Mục 7**: cho người duyệt xác nhận thay khi người ứng bị khoá, ngoại lệ của quyết định 28/09 (em đề xuất làm).
3. **Mục 11**: người bấm "đã hoàn" có phải khác người duyệt không (em đề xuất: không bắt buộc, chỉ cần ảnh giao dịch).
4. **Ngưỡng mục 8** (5 triệu?) và **khoảng ngày mục 5** (90 ngày?).

---

# Plan AP: Đàn cá heo bơi ở màn đầu trang chủ, tương tác với chuột (ĐÃ LÀM, lên staging)

Anh yêu cầu 30/09/2026: thêm cá heo bơi theo chuột ở màn đầu trang chủ CLB, "tương tự https://chimai.io", "đẹp hơn cũng được, kiểu bơi thành đàn và có tương tác với chuột". Làm tiếp trên nhánh `feat/landing-redesign`.

## chimai.io làm gì (em đã mở xem)

Một lớp canvas phủ màn đầu, khoảng 60–80 chú chim nhỏ (logo của họ) vẽ nét mảnh màu xám, bay thành đàn theo luật "boids": không chen nhau, bay cùng hướng con bên cạnh, dạt về giữa đàn; đàn né con trỏ chuột; một con tô màu thương hiệu nổi bật.

## HBAC sẽ làm

- **Đàn cá heo** là cá heo trong logo HBAC (lấy từ file vector `assets/Bản sao của logo new.ai`), vẽ nhỏ 20–32 px, màu xanh nhạt của CLB mờ khoảng 30–45% trên nền navy của màn đầu; vài con to và sáng hơn làm điểm nhấn. Khoảng 50 con trên máy tính, 20–25 con trên điện thoại.
- **Bơi thành đàn** (boids): tách ra khi quá gần, bơi cùng hướng, dạt về giữa đàn, đầu quay theo hướng bơi, lật mình khi đổi chiều, lượn nhẹ lên xuống như đang bơi; bơi vòng lại khi chạm mép màn đầu.
- **Tương tác với chuột**:
  - con trỏ lại gần thì đàn rẽ ra hai bên né quanh con trỏ rồi khép lại phía sau;
  - bấm chuột thì đàn giật mình toả ra từ chỗ bấm, vài bong bóng nhỏ nổi lên, rồi đàn tụ lại;
  - chuột đứng yên lâu thì một nhóm nhỏ tò mò bơi lại lượn quanh con trỏ.
- **Điện thoại**: đàn tự bơi; chạm vào màn đầu thì đàn toả ra từ chỗ chạm (không cản cuộn trang).
- **Không cản trở**: canvas nằm dưới chữ, không nhận chuột (không che nút, không chặn chọn chữ), không lệch bố cục; máy bật giảm chuyển động thì chỉ hiện đàn đứng yên, không chuyển động.

## Hiệu năng

- Canvas 2D, một vòng `requestAnimationFrame`, ảnh cá heo vẽ sẵn một lần rồi chỉ xoay và đặt vị trí; tìm hàng xóm bằng lưới ô nên 50 con vẫn nhẹ.
- Chỉ chạy khi màn đầu còn trên màn hình và tab đang mở; cuộn qua hoặc chuyển tab thì dừng hẳn; nét vẽ sắc trên màn Retina.
- Code và ảnh tải riêng sau khi trang đã hiện, không vào gói JS đầu trang (đang 137,3 / 138 KB).

## Làm gì (mỗi mục một commit)

1. **Ảnh cá heo** từ file vector: nền trong, một bản đặc và một bản nét viền, cỡ nhỏ.
2. **Luật bơi** (boids, né chuột, toả ra khi bấm, tò mò khi chuột đứng yên, giữ trong màn đầu) là hàm thuần có unit test.
3. **Lớp canvas** trong màn đầu trang chủ, tải lười, dừng khi khuất, giảm chuyển động.
4. **Tinh chỉnh** số lượng, cỡ, độ mờ, tốc độ ở 360 đến 1920 px, chế độ sáng tối; quay video ngắn gửi anh xem.

## Kiểm thử

- Unit test: đàn không chen nhau, né được con trỏ, toả ra khi bấm, không bơi ra khỏi màn đầu.
- Đo độ mượt khi rê chuột và khi cuộn (không thêm khung hình chậm so với bây giờ), CPU khi để yên, ngân sách JS đầu trang; `npm run typecheck`, `npm run test`.
- Lên staging để anh xem trước.

## Công sức

- Khoảng nửa ngày.

## Cần anh chốt

1. **Kiểu vẽ cá heo**: cá heo đặc màu xanh nhạt (em đề xuất, hợp nền navy), hay nét viền mảnh như chim của chimai.io.
2. **Chuột lại gần**: đàn né ra (như chimai.io, em đề xuất), hay đàn bơi theo chuột.

---

# Plan AO: Trang chủ CLB cùng khung với HBAAC, chuyển trang mượt, phần giới thiệu HBAAC (ĐÃ LÀM, lên staging)

Anh yêu cầu 30/09/2026: chỉnh bố cục và kích cỡ các thành phần ở trang chủ CLB cho cùng cỡ với trang HBAAC, để bấm sang HBAAC chuyển tiếp mượt; thêm một phần về HBAAC trên trang chủ có nút sang trang cuộc thi; mục HBAAC trên menu nổi bật hơn. Làm tiếp trên nhánh `feat/landing-redesign`.

## Hiện trạng (vì sao chuyển trang đang giật)

| | Trang chủ CLB | Trang HBAAC |
|---|---|---|
| Khung nội dung | `max-w-6xl` (1152 px, nội dung 1104 px) | 1328 px (nội dung 1280 px) |
| Header | cao 64 px, logo 36 px, chữ menu 14 px, nút Đăng nhập bo 12 px | cao 76 px, logo 40 px, chữ menu 15 px, nút bo tròn cao 44 px |
| Màn đầu | cao bằng màn hình trừ header | cao đúng một màn hình, header nằm đè lên |
| Nền | trắng (tối: navy) | tím than `hbaac-ink` |

Bấm HBAAC thì logo nhảy chỗ, header cao thêm 12 px, lề hai bên đổi, và nền trắng chớp sang tím trong lúc trang HBAAC tải.

## Làm gì (mỗi mục một commit)

1. **Cùng khung 1280 px**: header, màn đầu, Về chúng tôi, Hoạt động, Tin tức và chân trang của trang chủ dùng cùng khung với HBAAC (1328 px, lề 16/24 px). Trang Tin tức và `/join` hưởng header và chân trang mới; bề ngang đọc bài viết giữ nguyên 896 px.
2. **Header cùng kích thước**: cao 76 px từ màn `md`, logo 40 px ở đúng vị trí, chữ menu 15 px, nút Đăng nhập bo tròn cao 44 px như nút HBAC bên trang cuộc thi. Chuyển qua lại giữa hai trang thì logo, menu và nút đứng yên, chỉ màu đổi.
3. **Mục HBAAC trên menu nổi bật hơn**: viên thuốc viền gradient hồng tím của HBAAC, chữ đậm, có chấm sáng nhỏ; trên menu điện thoại cũng vậy. Các mục khác giữ nguyên.
4. **Phần "HBAAC" trên trang chủ**, đặt giữa Hoạt động và Tin tức:
   - nền tím than và điểm neon của HBAAC, chữ "HBAAC" và tên đầy đủ, một dòng giới thiệu, 4 số liệu tiếp cận (325.000+ lượt xem…), ảnh key visual bên phải;
   - nút "Khám phá HBAAC" sang `/hbaac`; khi đang mở đơn có thêm nút "Đăng ký dự thi";
   - lấy từ nội dung HBAAC đã có trong `site_content.competition` (trang chủ vốn đã tải sẵn), không thêm bảng, action hay dữ liệu công khai nào; sửa ở Cài đặt như cũ;
   - code và font của phần này chỉ tải khi cuộn gần tới, để trang chủ không nặng thêm (ngân sách JS đầu trang ≤ 137 KB gz).
5. **Chuyển trang mượt** giữa trang chủ và HBAAC:
   - dùng View Transitions của trình duyệt (React Router v7 có sẵn `viewTransition`): trang cũ mờ đi, trang mới hiện lên, logo và header "trượt" sang thay vì nhảy; Chrome, Edge, Safari 18 trở lên; Firefox và máy bật giảm chuyển động thì chuyển ngay như bây giờ;
   - trỏ chuột hoặc chạm vào nút HBAAC là tải trước code trang cuộc thi và ảnh key visual, nên trang hiện ra đã đủ;
   - nền trang đổi màu cùng lúc với nội dung, không còn chớp trắng.

## Kiểm thử

- Chụp và so ở 360, 390, 768, 1280, 1440, 1920 px và 1366x657, cả hai chế độ sáng tối: không tràn ngang, logo và menu trùng vị trí khi chuyển trang.
- Đo thời gian bấm HBAAC tới lúc trang hiện đủ (trước và sau), trên máy thường và mạng chậm.
- Unit test cho phần HBAAC trên trang chủ: phần nào trống thì ẩn, nút đăng ký chỉ hiện khi đang mở đơn.
- Giữ nguyên các test ranh giới công khai; `npm run typecheck`, `npm run test`, build trong ngân sách mới commit. Lên staging để anh xem trước.

## Công sức

- Khoảng nửa ngày.

## Cần anh chốt

1. **Vị trí phần HBAAC**: em đề xuất giữa Hoạt động và Tin tức. Anh muốn chỗ khác thì báo em.
2. **Header 76 px cho mọi trang công khai** (trang chủ, Tin tức, bài viết, `/join`), không chỉ trang chủ, để đi đâu cũng cùng một header. Em đề xuất làm vậy.

---

# Plan AN: Làm lại trang HBAAC theo mock (ĐÃ LÀM, ĐÃ LÊN PRODUCTION 30/09)

Mock: https://claude.ai/artifact/H7XcuWvBGP3yweHjzA8Xbr (tab Cuộc thi HBAAC). Anh chốt 30/09/2026: plan này chỉ làm HBAAC; trang chủ và Tuyển thành viên để sau. Nhánh `feat/landing-redesign`, tách từ `feat/live-notify` để staging chạy chung với AL và AM.

## Hiện trạng

- `/hbaac` (`public/CompetitionPage.tsx`) dùng khung chung `public/components/event.tsx` với `/join`, màu sky/navy. Thành phần dùng chung giữ nguyên để `/join` không đổi.
- Nội dung nằm trong `site_content` (4 mục: about, activities, recruitment, competition), sửa ở Cài đặt → Nội dung trang (`site.manage`), kiểm tra lại khi đọc (`domain/site-content.ts`, chỉ đọc bảng `site_content`).
- Chưa có chỗ cho: số liệu HBAAC, đơn vị tổ chức, nhà tài trợ theo hạng kèm logo, giám khảo, training, top 5 và kết quả, album, liên hệ.
- Ảnh: thư viện `img/<hash>` trên R2, phục vụ công khai qua `media-serve.ts`; `imageInUse` hiện chỉ tính bài viết và bản nháp.
- Font tự host (`@fontsource`), CSP cho phép khung YouTube (nocookie) và Facebook, không cần mở thêm gì.

## Nguyên tắc giữ nguyên

- Trang công khai vẫn chỉ đọc `site_content` và `posts`. Giám khảo, đội thi, nhà tài trợ là nội dung biên tập viên nhập tay (tên, chức danh, ảnh tải lên thư viện), không nối với tài khoản thành viên.
- Không thêm action công khai nào (vẫn đúng 7). Đơn đăng ký HBAAC vẫn là Google Form: nút và poster QR trên trang, không có form ghi dữ liệu (quy tắc public-surface số 8).
- Video recap vẫn là link YouTube hoặc Facebook như bây giờ, chỉ tải khi bấm phát; không tự host file 235 MB.
- Mọi ảnh trong nội dung là khoá thư viện `img/…` được kiểm bằng `MEDIA_KEY_PATTERN`; link vẫn chỉ https.

## Làm gì (mỗi mục một commit)

1. **Nội dung HBAAC mở rộng** (`shared/contract/src/site-content.ts`, `domain/site-content.ts`): thêm vào `competition` các phần tuỳ chọn, trống thì ẩn:
   - `keyVisual` (ảnh nền hero), `stats` (tối đa 4 cặp số, nhãn), `gallery` ảnh ở phần Thông tin (tối đa 6, kèm chú thích);
   - `organizers` và `patrons` (ảnh, tên), `sponsorTiers` (tên hạng, danh sách tên và logo, tối đa 8 hạng, 24 logo);
   - `judges` (ảnh, tên, chức danh), `training` (ảnh, tiêu đề, mô tả, tuỳ chọn);
   - `finalists` (ảnh, tên đội, giải, trường), `moments` (tối đa 6 ảnh có chú thích), `recapPoster` (ảnh chờ của video);
   - `contact` (email, link Fanpage, địa điểm).
   Nội dung cũ đã lưu vẫn đọc được (thiếu phần nào coi như trống). Test cho từng phần: giới hạn độ dài, khoá ảnh sai, link không phải https.
2. **Ảnh trong nội dung trang không bị xoá mất**: `imageInUse` tính cả `site_content`; xoá ảnh khỏi thư viện khi trang còn dùng thì file vẫn giữ (như bài viết, Plan AM). Người có `site.manage` được mở thư viện và tải ảnh cho Nội dung trang.
3. **Trình sửa HBAAC** (Cài đặt → Nội dung trang → HBAAC): thêm các khối ở mục 1, mỗi khối là danh sách thêm, xoá, kéo đổi thứ tự, ô chọn ảnh dùng lại hộp thư viện của trang soạn bài.
4. **Trang `/hbaac` theo mock**, đáp ứng 360 đến 1920 px, có chế độ tối như quy định (trang HBAAC vốn nền tối nên hai chế độ gần như nhau):
   - bảng màu tím và hồng neon riêng cho HBAAC, font Michroma và Great Vibes tự host, chỉ tải trong phần code của trang `/hbaac`;
   - hero có nhãn trạng thái (sắp mở, đang mở, còn N ngày, đã đóng), số liệu, ảnh chạy và thanh tiến độ các vòng theo ngày (`timelineState` có sẵn);
   - khi đang mở đơn: khối đăng ký (nút Google Form, poster QR, "Chưa có đội? đăng ký cá nhân") và nhà tài trợ;
   - khi mùa đã khép lại: khối "Đã đóng đơn", video recap kiểu rạp chiếu, top 5 kèm giải, album khoảnh khắc;
   - giám khảo, training, hỏi đáp, liên hệ, chân trang.
5. **Nạp nội dung HBAAC 2026 lên staging**: một script trong `tools/` tải ảnh đã thu nhỏ trong `assets/_web` (thư mục không vào git) lên R2 và ghi nội dung mục `competition`. Chạy trên staging; production chỉ khi anh bảo.

## Kiểm thử

- Unit: kiểm tra từng phần nội dung mới; `imageInUse` thấy ảnh dùng trong `site_content`; trạng thái mùa thi theo ngày.
- Giữ nguyên các test ranh giới công khai: `site-content.ts` chỉ có `FROM site_content`, danh sách action công khai đủ 7, `media-serve` không chạm D1.
- Chạy local từng trang ở 360, 390, 768, 1280, 1920 px và 1366x657; chụp màn hình gửi anh trước khi lên staging.
- `npm run typecheck`, `npm run test`, build xong mới commit.

## Công sức

- Khoảng 1 ngày làm. Xong lên staging để anh xem.

## Cần anh chốt

1. **Ảnh người trên trang HBAAC.** Quy định hiện ghi "trang công khai không hiện ảnh thành viên" (quyết 29/09, nói về avatar tài khoản). Trang HBAAC sẽ hiện ảnh giám khảo và các đội thi, lấy từ ấn phẩm BTC đã đăng công khai, do biên tập viên tải lên riêng, không dùng avatar. Em sẽ ghi rõ ngoại lệ này vào `docs/decisions.md` và quy định public-surface.
2. ~~Nhãn 4 con số~~ Anh đã chốt (30/09/2026): số liệu tiếp cận của cuộc thi, không dùng số liệu đề bài: 325.000+ lượt xem, 4.300+ lượt tương tác, 350+ thí sinh đăng ký tham gia, 200+ khán giả cổ vũ đêm chung kết. Nạp sẵn ở mục 5, sửa được trên web.

# Plan AM: Thông báo tức thì, đăng bài nhanh, mẫu mail (ĐÃ LÀM)

Yêu cầu 30/09/2026 (/goal): thông báo không tự hiện, phải F5 (công việc cũng vậy); tải file khi đăng bài chậm; màn
xem đầy đủ của bài cần rộng hơn; sau khi đăng có hộp mở thẳng bài; ảnh của bài đã đăng là bản của bài, xoá ảnh
trong thư viện không ảnh hưởng bài; thông báo đẩy tức thì ở góc trên phải cho các tính năng cần liền mạch; mail cấu
hình được mẫu và sửa trực tiếp định dạng. Mọi phần đều phải nhanh, liền mạch và ít request.

1. **Kênh trực tiếp chung cho cả app** (dùng lại Durable Object `TaskHub`, không migration DO): mở một lần khi đăng
   nhập (vé qua action mới `getLiveTicket`), thay cho kênh riêng của trang Công việc. Mỗi kết nối gắn thẻ người và
   "đang sinh hoạt": thay đổi công việc chỉ tới thành viên đang sinh hoạt; thông báo riêng tới đúng người nhận.
2. **Mọi thông báo trong app được đẩy ngay** khi ghi vào hộp thư (`deliver`, `deliverEach`): **popup góc trên phải**
   (tiêu đề, nội dung, bấm để mở), chuông và số đếm cập nhật tức thì. Khi kênh đang nối, poll số đếm 60 s giãn thành
   5 phút (bớt request); rớt kênh thì về 60 s.
3. **Tải ảnh nhanh**: gửi file nhị phân (multipart) thay base64 trong JSON (nhẹ hơn ~33%, dùng chung cho ảnh bài, minh
   chứng, ảnh đại diện); ảnh đã có trong thư viện thì không tải lại; ảnh chèn vào bài hiện ngay (bản xem trước),
   tải chạy nền; máy chủ không quét bài viết khi tải lên, thư viện không đọc lại cả danh sách sau mỗi lần tải.
4. **Trang bài viết rộng hơn** (trang công khai và khung xem trước trên máy tính).
5. **Hộp sau khi đăng bài**: "Đã đăng", nút "Xem bài" mở thẳng trang bài, nút "Về danh sách".
6. **Ảnh của bài độc lập với thư viện**: xoá ảnh trong thư viện chỉ gỡ khỏi thư viện; tệp ảnh được giữ lại chừng nào
   còn bài dùng nó (bài giữ bản của mình), không bài nào dùng thì mới xoá hẳn.
7. **Mẫu mail**: thư viện mẫu lưu trên web (tạo, sửa, xoá; lưu một đợt gửi thành mẫu; chọn khi tạo đợt gửi và cho
   form tự động), cạnh 4 mẫu có sẵn; thanh định dạng khi soạn (đậm, nghiêng, tiêu đề, danh sách, link, căn lề, chèn
   biến).

---

# Plan AL: Ban tách khỏi vai trò (ĐÃ LÀM)

Yêu cầu 30/09/2026: "Một người có thể có nhiều role, mỗi role có những quyền khác nhau được gắn với role đó. Ban
(Group) chỉ là một hình thức filter thành viên (không đồng nghĩa với quyền hạn), thường dùng trong các tính năng cần
phân loại nhanh nhiều user." Các ban hiện có: **Chuyên môn, Đối ngoại & Sự kiện, Truyền thông, Chủ nhiệm, Cố vấn**.

## Hiện trạng

- Vai trò và quyền đã đúng mô hình: nhiều vai trò mỗi người, quyền là hợp các vai trò (RBAC, 25/09).
- **Chưa có Ban**. Vai trò đang bị dùng thay cho ban ở hai chỗ: người nhận "Theo vai trò" của thông báo và sự kiện, và
  nút "Thêm cả ban" trong dự án (thêm người giữ một vai trò).
- Production có 3 vai trò: Quản trị viên (7 người), Thủ quỹ (0), Ban truyền thông (0, có quyền sửa trang công khai).
  Chưa ai giữ vai trò kiểu "ban" nên không phải chuyển dữ liệu.
- Tài liệu còn ghi ngược mô hình: quyết định 25/09 "ban theo khoá là vai trò", quyết định 28/09 "Trưởng/Phó ban xem
  thống kê ban mình" (ban mang quyền xem), Plan U phần 1 (chức vụ kèm đề xuất cấp vai trò).

## Anh đã chốt (30/09/2026)

- **Mỗi người đúng một ban** (hoặc chưa có ban).
- **Quyền mới "Quản lý ban"** (`groups.manage`) để tạo ban và xếp người; gán vào vai trò nào tuỳ anh.
- **Ban Cố vấn là thành viên đang sinh hoạt**: người gen trước làm cố vấn không bị chuyển thành cựu thành viên, nên
  nhận thông báo, được mời sự kiện và điểm danh, vào dự án và được giao việc, đọc tài liệu như mọi thành viên. Không
  cần ngoại lệ nào trong luật cựu thành viên.
- **Quyền mới "Xem thống kê ban mình"** (`reports.team`): người có quyền này xem bảng Thống kê → Thành viên của ban họ
  đang ở. Quyền vẫn từ vai trò, Ban chỉ giới hạn phạm vi xem.

## Làm gì (mỗi mục một commit)

1. **Dữ liệu** (migration 0029, chỉ thêm): bảng `groups` (tên duy nhất không phân biệt hoa thường tiếng Việt như tên vai
   trò, mô tả, thứ tự, lưu trữ) và `group_members` (ban, thành viên, ngày vào, ngày rời: lịch sử giữ cho BI của Plan U;
   một người chỉ có một dòng chưa rời, khoá bằng index). Tạo sẵn 5 ban: Chuyên môn, Đối ngoại & Sự kiện, Truyền thông,
   Chủ nhiệm, Cố vấn. **Không có cột quyền, không có chức vụ.**
2. **Hai quyền mới** trong danh mục: `groups.manage` (Quản lý ban) và `reports.team` (Xem thống kê ban mình), gán như
   mọi quyền khác, qua luật chặn vượt quyền sẵn có.
3. **Ranh giới quyền, khoá bằng test**: không file kiểm quyền nào (`rbac.ts`, `roles.ts`, `auth.ts`, router, `docAccess`,
   `taskAccess`) đọc bảng Ban; chuyển ai sang ban khác không đổi quyền của họ. Chỗ duy nhất đọc Ban để giới hạn là phạm vi
   của `reports.team`.
4. **Quản lý Ban** ở Cài đặt → tab **Ban** (`groups.manage`): tạo, đổi tên, sắp xếp, lưu trữ, xem ai trong ban.
   Ở Cài đặt → Thành viên: cột và bộ lọc **Ban**, và hành động hàng loạt **"Chuyển vào ban…" / "Bỏ khỏi ban"** cho những
   người đã chọn (người có `groups.manage`; chuyển ban là ghi ngày rời ban cũ, ngày vào ban mới).
5. **Dùng Ban để lọc nhanh**:
   - Người nhận thông báo và sự kiện: thêm kiểu **"Theo ban"**. "Theo vai trò" giữ nguyên (gửi đúng người giữ một chức
     năng như Thủ quỹ). Cựu thành viên vẫn không bao giờ nhận.
   - Dự án: "Thêm cả ban" lấy theo **Ban** thay vì vai trò (thêm một lần, không tự đồng bộ, như quyết định 27/09).
   - Thống kê → Thành viên: bộ lọc Ban cho người xem toàn CLB; người chỉ có `reports.team` thấy đúng ban của mình.
   - Hồ sơ thành viên hiện ban của họ; mọi thành viên thấy tên ban và ai trong ban.
6. **Vòng đời**: rời CLB (một người hoặc trình chuyển gen) thì ghi ngày rời ban. Cố vấn không rời CLB: sau khi chuyển
   gen, người quản lý ban dùng "Chuyển vào ban… Cố vấn" cho những người ở lại làm cố vấn. Trình chuyển gen chưa thêm bước
   xếp ban (làm sau nếu cần).
7. **Tài liệu**: AGENTS.md phần RBAC và Thống kê, sửa Plan U phần 1 cho khớp (Ban không chức vụ, không đề xuất cấp vai
   trò). Đề xuất đổi tên vai trò "Ban truyền thông" thành **"Biên tập trang công khai"** để khỏi nhầm với Ban Truyền
   thông (anh có thể giữ tên cũ).

## Kiểm thử

Test ranh giới quyền (mục 3); test mỗi người một ban (chuyển ban ghi lịch sử đúng); test người nhận "Theo ban" (cựu thành
viên bị loại); test phạm vi `reports.team` (chỉ ban của mình, không có ban thì không thấy bảng CLB); test tên ban trùng
không phân biệt hoa thường tiếng Việt. Trình duyệt trên staging: tạo ban, chuyển người hàng loạt, lọc Thành viên, gửi
thông báo và mời sự kiện theo ban, "Thêm cả ban" vào dự án, người có `reports.team` chỉ thấy ban mình, và chuyển ban
xong quyền không đổi.

## Công sức

Khoảng 1,5–2 ngày.

---

# Plan AK: Công việc mở tức thì (ĐÃ LÀM, lên staging)

Yêu cầu 29/09/2026: "cải thiện thêm bằng cache hoặc cookies được không", duyệt mục 1 và 2. Cookie không giúp tốc độ
(chỉ chứa được mã đăng nhập, thêm rủi ro CSRF). Mục 3 (cache quyền trên máy chủ) và 4 (cache bảng ở edge) không làm.

1. **Nhớ trên trình duyệt** (localStorage, theo từng thành viên, xoá khi đăng xuất hoặc khi người khác đăng nhập):
   bảng (không kèm vé kênh) và 30 việc vừa mở gần nhất. Mở trang Công việc hoặc mở lại một việc: hiện ngay bản đã
   nhớ, rồi hỏi "có gì đổi" (1 dòng) và cập nhật. Không có email hay số tài khoản trong đó; mọi thành viên vốn xem
   được mọi dự án; phiên đăng nhập vốn đã nằm trong localStorage, nên không lộ thêm gì trên máy dùng chung.
2. **Tải trước**: di chuột, chạm hoặc tab tới mục "Công việc" trên menu thì tải sẵn bảng; di chuột lên (hoặc bắt đầu
   chạm) một thẻ thì tải sẵn việc đó. Code trang đã được tải sẵn lúc rảnh từ trước.

Kết quả (30/09/2026, staging, mạng thật qua Singapore, trung vị):

| | Không nhớ, không tải trước | Có |
|---|---|---|
| F5 trang Công việc: thấy bảng | 0,42 s | 0,14 s |
| Bấm mở việc: thấy mô tả | 0,30 s | 0,05 s (đã dừng chuột trên thẻ, hoặc đã mở trước đó) |
| Bấm "Công việc" trên menu: thấy bảng | 0,24 s | 0,05 s (đã trỏ vào menu trước đó) |

Kiểm thử: hàm thuần đóng/mở dữ liệu nhớ (phiên bản, dữ liệu hỏng, giới hạn 30 việc) có test; trình duyệt: F5 trang
Công việc thấy bảng trước khi mạng trả lời, mở lại việc thấy mô tả ngay, đăng xuất thì không còn gì; đo trước/sau.

---

# Plan AJ: Công việc thời gian thực, thao tác nhanh (ĐÃ LÀM, lên staging)

## Kết quả (29/09/2026, đo trên staging, máy test đi qua trạm Singapore)

| | Trước | Sau |
|---|---|---|
| Lượt gọi D1 mỗi thao tác ghi | 9–10 nối tiếp | 3 (phiên, đọc một lượt, ghi và đọc lại một lượt) |
| Người thao tác nhận trả lời (tạo, chuyển cột, bình luận, sửa, xoá; trung vị 5 lần) | 1,2–2,0 s ở Frankfurt | 0,27–0,31 s (gồm ~70 ms đường mạng) |
| Người thao tác thấy bình luận, chuyển cột, xoá | sau khi máy chủ trả lời và tải lại cả bảng | ngay lập tức |
| Người khác thấy thay đổi | 15–18 s | tin tới bảng 10–100 ms sau khi máy chủ trả lời (tổng ~0,3–0,6 s) |
| Sau mỗi thao tác | tải lại cả bảng (tới 1000 thẻ) và việc đang mở | chỉ đọc lại số việc trên menu |

Benchmark 29/09 (staging, 20 dự án × 25 việc, ~1.500 dòng bình luận/lịch sử; bản cũ và mới deploy xen kẽ, cả 4 lần
đo cùng đi qua trạm Singapore; trung vị):

| | Cũ | Mới |
|---|---|---|
| Người gửi thấy bình luận của mình | 0,80 s | 0,03 s (máy chủ xác nhận sau 0,30 s) |
| Người khác (đang mở việc) thấy bình luận | 14,5 s (11–16 s) | 0,30 s |
| Người khác thấy việc chuyển cột trên bảng | 14,2 s (11–16 s) | 0,37 s |
| Mở việc: tiêu đề hiện | 0,33 s | 0,06 s |
| Máy chủ trả lời: bình luận / chuyển cột | 0,49 / 0,38 s | 0,30 / 0,28 s |
| Máy chủ trả lời: sửa / tạo / xoá | 0,59 / 0,68 / 0,60 s | 0,30 / 0,29 / 0,30 s |
| 10 người bình luận cùng lúc (50 lần) | 0,72 s mỗi lần, xong sau 4,1 s | 0,50 s mỗi lần, xong sau 2,5 s |
| Tải cả bảng (500 việc, 188 KB) / hỏi "có gì đổi" | 0,25 / 0,19 s | 0,24 / 0,18 s |

Kiểm thử: 2 trình duyệt cùng lúc trên staging (chuyển cột, việc mới, bình luận khi đang mở việc, xoá, đổi tên
dự án, mất mạng rồi có lại, tắt công tắc) đều đạt; khoá tài khoản thì kết nối bị đóng ngay (local).
Sửa và tạo việc vẫn chờ máy chủ (~0,3 s) để không mất nội dung đang nhập khi bị từ chối (lệch nhỏ so với 2.2).


Yêu cầu 29/09/2026: "Hiện sử dụng tính năng này không khả thi vì người dùng phải F5 liên tục… cần realtime
(có thể giản lược các phần ít quan trọng của tính năng đi). Thời gian hiện, gửi tin nhắn và công việc cần
phải nhanh." Bản này thay bản Plan AJ trước (rộng cho toàn hệ thống); câu chữ trang trọng tách sang Plan AH.

## Hiện trạng (production và staging như nhau về phần này)

Đo trên staging 29/09, thời gian máy chủ xử lý (`wrangler tail`), từ trạm Frankfurt:

| Thao tác | Máy chủ | Người thao tác thấy kết quả sau | Người khác thấy sau |
|---|---|---|---|
| Bình luận | 1,5 s | ~2,5 s (chờ ghi, rồi tải lại việc và cả bảng) | 15–18 s |
| Chuyển cột | 1,3 s | ngay (đã có cập nhật lạc quan) | 15–18 s |
| Tạo / sửa / xoá việc | 1,7–2,0 s | ~2,5–3 s | 15–18 s |
| Mở một việc | 0,7 s | 0,7 s (màn trống tới khi tải xong) | |

Vì sao chậm, đọc từ code:

1. **Một thao tác ghi gọi D1 9–10 lượt nối tiếp**: đọc việc, đọc vai trò trong dự án, kiểm người được giao
   (2 lượt), ghi, ghi nhật ký, lọc người nhận thông báo, ghi thông báo, đọc lại việc. Mỗi lượt ~150–200 ms khi
   người dùng vào trạm Frankfurt (database ở châu Á). **Thông báo và nhật ký nằm trên đường chờ** dù người
   thao tác không cần đợi chúng.
2. **Ghi xong thì tải lại cả bảng**: tới 1000 thẻ của mọi dự án, mỗi thẻ đếm bình luận bằng một truy vấn con.
3. **Không có kênh báo tức thì**: người khác chỉ thấy ở lượt tự tải lại 15 s; một số phiên bản chung cho cả CLB
   nên một thay đổi ở bất kỳ đâu làm mọi bảng đang mở tải lại toàn bộ.
4. **Bình luận không hiện ngay** cho người gửi; mở một việc thì chờ tải xong mới hiện gì.

## Mục tiêu

| | Hiện tại | Sau Plan AJ |
|---|---|---|
| Người thao tác thấy kết quả (bình luận, sửa, xoá, chuyển cột) | 1,3–3 s | **ngay lập tức** (hiện trước, máy chủ xác nhận sau) |
| Máy chủ ghi xong | 1,3–2,0 s | **~0,5 s** ở Frankfurt, ~0,15 s ở Singapore (3 lượt D1 thay vì 9–10) |
| Người khác thấy thay đổi, bình luận | 15–18 s | **dưới 1 s**, không cần F5 |
| Mở một việc | 0,7 s màn trống | tên, cột, người, hạn hiện **ngay**; mô tả, bình luận hiện sau |
| Request tự tải lại (40 người mở bảng, 10 giờ) | ~96.000/ngày | ~12.000/ngày |

## Giản lược (bỏ hoặc không làm, để phần chính nhanh và chắc)

- **Không làm**: ai đang xem / đang gõ, sửa mô tả cùng lúc kiểu Google Docs (vẫn là người lưu sau thắng như
  hiện nay), làm việc khi mất mạng, cập nhật tức thì số việc trên menu (vẫn theo nhịp 60 s).
- **Thông báo trong app, nhật ký**: giữ nguyên nội dung nhưng **chạy nền sau khi đã trả lời** (như check-in
  sự kiện), nên không còn làm chậm thao tác. Lỗi ở đây không làm hỏng thao tác.
- **Thay đổi dự án** (tạo, sửa thành viên, lưu trữ; hiếm): không đẩy chi tiết, chỉ báo "tải lại".
- Plan P (tab Bình luận/Lịch sử, nhắc tên @) vẫn tạm dừng.

## Làm gì (mỗi mục một commit, lên staging theo đợt, đo trước và sau)

### Đợt 1. Máy chủ ghi nhanh (khoảng nửa ngày)

1.1 **Đọc một lượt**: việc, người được giao, vai trò của người gọi trong dự án, thành viên dự án (và người đã
    bình luận, khi bình luận) trong một `db.batch`, thay cho 3–4 lượt nối tiếp.
1.2 **Ghi một lượt**: ghi + lịch sử + tăng phiên bản (`task_board.rev`, trả về số mới) + đọc lại thẻ trong
    cùng một `db.batch`. Thao tác trả về thẻ và số phiên bản mới.
1.3 **Thông báo, nhật ký, đẩy tín hiệu chạy nền** (`env.defer`), sau khi đã trả lời.
1.4 **Số bình luận thành cột** `tasks.comment_count` (migration 0028: thêm cột, điền số hiện có), tăng/giảm
    trong cùng batch ghi bình luận; bảng không còn đếm lại cho từng thẻ mỗi lần tải.

Luật quyền không đổi: vẫn các hàm thuần `taskAccess`, `taskMoveProblem`, kiểm trên máy chủ như hiện nay.

### Đợt 2. Người thao tác thấy ngay (khoảng nửa ngày)

2.1 **Bình luận hiện ngay** kèm "Đang gửi…"; lỗi thì dòng đó báo lỗi và có nút Gửi lại, nội dung không mất.
2.2 **Sửa, xoá, chuyển cột hiện ngay**; máy chủ từ chối thì hoàn lại và báo lý do (chuyển cột đã làm vậy).
    Tạo việc: thẻ hiện khi máy chủ trả số id (~0,5 s sau đợt 1).
2.3 **Không tải lại cả bảng sau khi ghi**: thay đúng thẻ vừa đổi bằng thẻ máy chủ trả về.
2.4 **Mở việc hiện ngay** phần đã có trên thẻ; mô tả, liên kết, bình luận tải sau (khung chờ gọn).

### Đợt 3. Người khác thấy trong dưới 1 giây (khoảng 1–1,5 ngày)

3.1 **Kênh `TaskHub`**: một Durable Object cho cả CLB, WebSocket ngủ đông, dựng theo `EventLive` (Plan T).
    Vé vào kênh ký HMAC với tiền tố riêng `tasks.` (không dùng lẫn với vé điểm danh hay phiên đăng nhập),
    sống 2 phút, cấp kèm `listTasks`, chỉ cho thành viên đang sinh hoạt. Khoá tài khoản hoặc chuyển cựu thành
    viên thì máy chủ đóng ngay kết nối của người đó.
3.2 **Đẩy chính nội dung thay đổi**, không bắt tải lại: thẻ mới/đã sửa/đã chuyển cột, id việc đã xoá, dòng
    bình luận hoặc lịch sử mới. Được phép vì mọi thành viên đang sinh hoạt đều xem được mọi dự án (quyết định
    27/09); không có gì ngoài những gì `listTasks`/`getTask` vốn trả cho họ.
3.3 **Không lệch, không sót**: mỗi tin mang số phiên bản trước và sau (cách của Linear). Máy khách đang giữ
    đúng số trước thì áp tin; thấy hở số (tin lạc, đến sai thứ tự) thì tải lại bảng một lần. Hàm gộp thuần,
    có test.
3.4 **Lưới an toàn** (bài học monday.com: chỉ dựa vào đẩy thì 18% phiên thấy bảng cũ): đang nối thì mỗi
    2 phút hỏi số phiên bản (1 dòng); rớt kết nối thì tự tải lại 15 s như bây giờ; tải bù ngay khi nối lại, khi
    có mạng lại, khi quay lại tab. Ping 10 s như màn trình chiếu, chấm xanh / xám cạnh tên bảng.
3.5 **Công tắc** `TASKS_LIVE_ENABLED` trong `system_config`: tắt kênh không cần deploy, bảng quay về tự tải
    lại 15 s như hiện nay.

### Đợt 4 (tuỳ chọn, chỉ làm nếu sau đợt 1 vẫn chậm ở Frankfurt)

**Smart Placement** (`[placement] mode = "smart"`, có cho gói Free): chạy Worker gần database. Phải xử lý
trước việc file tĩnh cũng bị kéo đi xa (`run_worker_first` theo danh sách đường dẫn), kiểm bằng header
`cf-placement`. Đo rồi mới quyết.

## Chi phí gói Free

- Worker: bỏ phần lớn lượt tự tải lại 15 s, còn ~12.000 request/ngày cho 40 người mở bảng 10 giờ.
- Durable Object: 1 request mỗi thao tác ghi (đẩy) + mỗi lần kết nối, cỡ 1.000–3.000/ngày (hạn mức 100.000);
  tin gửi xuống trình duyệt không tính; ngủ đông khi không có ai thao tác.

## Kiểm thử

- Test đọc mã nguồn: mọi đường ghi công việc đều tăng phiên bản **và** đẩy tin (như test phiên bản hiện có);
  không file công khai nào chạm `TaskHub`; vé `tasks.` không dùng được cho kênh điểm danh và ngược lại.
- Test hàm thuần: áp tin vào bảng (thêm, sửa, xoá, hở số thì báo tải lại, tin lặp vô hại).
- Playwright 3 trình duyệt cùng lúc trên staging: A chuyển cột / sửa / xoá / bình luận, B và C thấy dưới 1 s
  (đo từng lần); B đang mở việc thấy bình luận mới; B mất mạng rồi có lại tự khớp; khoá tài khoản C thì C bị
  ngắt; tắt công tắc thì về tự tải lại 15 s. Thời gian máy chủ đo bằng `wrangler tail` trước và sau đợt 1.

## Rủi ro

- Quên đẩy tin ở một đường ghi mới: test đọc mã nguồn chặn, lưới 2 phút tự sửa.
- Deploy làm rớt mọi kết nối cùng lúc: kết nối lại với độ trễ ngẫu nhiên, tải bù khi nối lại.
- Một Durable Object cho cả CLB: dư sức cho 75 người (một DO xử lý hàng nghìn tin mỗi giây).

## Cần anh chốt

1. Duyệt làm theo thứ tự đợt 1 → 2 → 3 (mỗi đợt lên staging để anh thử ngay), đợt 4 để sau khi đo.
2. Giản lược như trên có được không (đặc biệt: không làm "ai đang xem/đang gõ", sửa mô tả cùng lúc vẫn là
   người lưu sau thắng).

---

# Plan AI: Tạo bill trong một màn hình (ĐÃ LÀM)

Yêu cầu 29/09/2026: màn Tạo bill nằm gọn trong một màn hình, danh sách thành viên dài thì cuộn
bên trong; người được tích lên đầu để nhập số tiền riêng; bấm tạo thì hiện hộp xem lại toàn bộ bill
trước khi tạo thật. Thay cho Plan AC (chưa làm).

## Hiện tại

`pages/bills/CreateBill.tsx`: hai thẻ (Khoản chi | Ai trả lại) và thanh dưới cùng. Danh sách thành
viên in hết (72 người) nên trang dài theo số người; người đã tích nằm lẫn trong danh sách theo thứ tự
tên, chia tuỳ chỉnh phải cuộn tìm từng người để nhập tiền; bấm Tạo bill là gửi luôn.

## 1. Bố cục vừa một màn hình

- Trang cao đúng phần còn lại của màn hình (`h-app` trừ thanh trên), **trang không cuộn**; chỉ danh
  sách thành viên cuộn bên trong. Thanh dưới (tóm tắt + nút) luôn thấy.
- **Máy tính (từ `lg`)**: hai cột như cũ. Trái: Số tiền, Nội dung, Người ứng + Ngày, Gắn sự kiện/dự
  án, Minh chứng (xếp gọn hơn). Phải: loại bill, cách chia, ô tìm, rồi danh sách chiếm hết phần cao
  còn lại. Kiểm tra cả laptop thấp 1366×657.
- **Điện thoại và tablet**: một cột. Trên: Số tiền, Nội dung, Người ứng + Ngày trên một hàng. "Gắn sự
  kiện/dự án" và "Minh chứng" gộp vào một hàng **"Thêm chi tiết"** mở ra khi cần (hiện số minh chứng
  đã chọn). Dưới: danh sách thành viên chiếm phần còn lại và cuộn bên trong.
- Màn quá thấp để danh sách còn tối thiểu khoảng 4 dòng (điện thoại xoay ngang, cửa sổ nhỏ): cho
  trang cuộn như bây giờ, không ép.

## 2. Người đã chọn lên đầu

- Khung danh sách chia hai phần:
  - **Đã chọn (n)**: nằm trên, theo thứ tự tích (đúng thứ tự server chia phần dư). Mỗi dòng có ô
    tiền riêng khi Tuỳ chỉnh, hoặc số tiền mỗi người khi Chia đều, và nút bỏ chọn.
  - **Thành viên**: những người còn lại, theo tên, lọc theo ô tìm (không dấu vẫn tìm được).
- Tích một người thì dòng đó chuyển ngay lên khung Đã chọn, khung tự cuộn tới người vừa thêm. Khi
  Tuỳ chỉnh, con trỏ nhảy vào ô tiền của người đó để gõ luôn.
- Khung Đã chọn cao tối đa khoảng một nửa danh sách, dài hơn thì cuộn riêng, để phần chọn thêm người
  vẫn còn chỗ.
- Giữ "Chọn tất cả" / "Chọn tất cả kết quả" và "Bỏ chọn hết".
- Thứ tự sắp xếp là hàm thuần trong `bill-form.ts`, có unit test.

## 3. Hộp xác nhận trước khi tạo

Bấm **Tạo bill** / **Gửi duyệt** (hoặc Enter trong form) mở hộp xem lại, chưa gửi gì:

- Loại: chia cho thành viên, hoặc Quỹ CLB hoàn ứng.
- Số tiền, nội dung, ngày, người ứng (kèm ảnh), sự kiện/dự án đã gắn.
- Minh chứng: tên và ảnh nhỏ từng tệp.
- Cách chia và danh sách từng người với số tiền (cuộn nếu dài); tổng khớp số tiền.
- Gửi email thông báo hay không (người duyệt mới có lựa chọn này), và "bill sẽ chờ duyệt" nếu có.
- Hai nút: **Quay lại sửa** (đóng hộp, giữ nguyên dữ liệu) và **Xác nhận tạo** / **Xác nhận gửi
  duyệt**. Đang gửi thì khoá cả hai nút; lỗi thì báo và giữ hộp mở.

## 4. Không đổi

Luật chia tiền, kiểm tra ở server, API, quyền, việc khoá màn khi chưa có tài khoản ngân hàng; không
có migration.

## Kiểm thử

- Unit: thứ tự danh sách (đã chọn theo thứ tự tích, còn lại theo tên, lọc có dấu và không dấu).
- Playwright ở 390, 768, 1280 và 1366×657, sáng và tối:
  - trang không cuộn, danh sách cuộn bên trong;
  - tích người thì lên khung Đã chọn;
  - nhập tiền riêng khi Tuỳ chỉnh;
  - hộp xác nhận hiện đúng mọi thông tin; "Quay lại sửa" giữ dữ liệu;
  - tạo bill ra đúng phần chia của từng người (đọc lại từ API).

## Công sức

Khoảng nửa ngày đến một ngày, một commit, lên staging để thử.

## Cần chốt

1. **Chọn nhanh** của Plan AC (Cả CLB, theo vai trò/ban, theo gen, giống bill gần nhất): đề xuất
   **để sau**, làm xong bố cục mới rồi xem có cần không.
2. Người vừa tích: đề xuất **thêm vào cuối** khung Đã chọn (theo thứ tự tích, khung tự cuộn tới),
   thay vì đẩy lên đầu, để thứ tự hiển thị trùng thứ tự chia phần dư.

---

# Plan AH: Nội dung chữ trang trọng, ngắn gọn, thống nhất (THAY BẰNG Plan BE)

Yêu cầu 29/09/2026, sau khi đã viết lại các mail tự động (`fix/mail-copy`). Rà xong
khoảng 320 chỗ ở 4 nhóm: Cài đặt/thành viên/đăng nhập (88), bill/task/sự kiện/thông
báo (65), gửi mail/bài viết/trang công khai (84), lỗi và thông báo trong app từ
server (100). Chưa sửa gì.

## Cần chốt trước

| # | Câu hỏi | Đề xuất |
|---|---|---|
| 1 | "mail" hay "email" (hiện 55 / 61, lẫn trong cùng một màn) | **email**; giữ tên mục "Gửi mail" trên menu? Đề xuất đổi luôn thành "Gửi email". Tiêu đề cột CSV "Mail" giữ nguyên (đã chốt) |
| 2 | "link" hay "liên kết" (hiện ~24 / 7) | **liên kết** |
| 3 | "task" hay "công việc" | giữ **task** trên màn (đã quen), sửa 2 nhãn quyền đang ghi "công việc" cho khớp |
| 4 | "form" hay "biểu mẫu", "file" hay "tệp" | **form**, **file** (đang dùng nhiều nhất) |
| 5 | Tài khoản khoá: "Bị khoá" / "Đã khoá" / "ngừng hoạt động" | **Đã khoá** trên màn; lỗi đăng nhập giữ "đã ngừng hoạt động" |
| 6 | Trang công khai (landing, Tuyển thành viên, HBAAC) đang có giọng quảng bá: "HBAC là gì?", "CLB làm gì?", "Chúng tôi tìm ai", "Sẵn sàng tham gia HBAC?" | **Giữ** giọng này ở trang công khai, chỉ sửa câu dài/lẫn tiếng Anh ("Recap"). Trang quản trị thì trang trọng hết |

## Nguyên tắc viết (áp dụng cho mọi chỗ)

- Không câu bình, không giải thích thừa, không emoji (4 chỗ "🎉" ở màn trống).
- Bỏ lối nói "…nên không … được", "rồi", "nó", "nhờ", "cứ"; dùng "không thể…", "Vui lòng…".
- Lỗi và xác nhận: một câu nêu việc, một câu nêu cách xử lý nếu cần.
- Một thuật ngữ cho một thứ: "Huỷ" (sửa `confirm.tsx` đang ghi "Hủy" trên mọi hộp xác nhận),
  "sao chép" (không "copy"/"chép"), "giữ vai trò" (không "mang"), "Bill #12", "…" thay "...",
  "Xuất CSV", "Tăng dần/Giảm dần", "Không có kết quả phù hợp", "cựu thành viên" (không "cựu TV").
- Màn Logs đang toàn tiếng Anh: "Nhật ký hệ thống", "Tải lại", "Tìm trong nhật ký".

## Làm gì, theo đợt (mỗi đợt một commit)

1. **Thuật ngữ chung** (theo các câu đã chốt): thay có kiểm soát, từng file, không thay mù.
2. **Màn thành viên**: đăng nhập, Cá nhân, Cài đặt (Thành viên, Vai trò, Ngân hàng, Email,
   Google, Tự động), Gen & bàn giao, hồ sơ, Thống kê, Logs.
3. **Màn nghiệp vụ**: Tạo bill, chi tiết bill, Duyệt, hoàn ứng, Công việc, Sự kiện, Thông báo, Tài liệu.
4. **Gửi mail, Bài viết, Nội dung trang**, và phần chữ cứng ở trang công khai (theo câu 6).
5. **Server**: thông báo lỗi (`errors.ts`, `domain/*`), thông báo trong app (`domain/events.ts`,
   task), nhãn quyền (`permissions.ts`), chân mail chiến dịch ("Bạn nhận email này từ …").

## Ranh giới

- Không đổi logic, đường dẫn, mã lỗi hay dữ liệu đã lưu; nội dung trong DB (bài viết, nội dung
  trang, chiến dịch và form đã lưu) giữ nguyên.
- Giữ các đoạn mà code dựa vào: tiền tố "Google Sheets API chưa được bật" (`google.ts` so khớp),
  "chưa được chia sẻ cho …", "Cài lại ở Cài đặt → Google", "chưa cập nhật đủ tài khoản".
- Câu trùng giữa server và màn hình sửa cùng lúc (`tasks.ts` ↔ `use-task-mover.ts`,
  `password-reset.ts` ↔ `MemberBulkBar.tsx`, `permissions.ts` ↔ nhãn trong Cài đặt).

## Kiểm thử

- Sửa theo các test đang kiểm chữ nguyên văn: `password-reset.test.ts:92`,
  `mail-render.test.ts:36`, `mail-batch.test.ts:37`, `task-board.test.ts:71,73`; các test khác chỉ khớp một phần.
- typecheck, toàn bộ test api/frontend; chụp lại các màn chính ở 390 và 1280 px (chữ dài hơn/ngắn
  hơn có thể làm vỡ dòng, nhất là nút và thanh thao tác hàng loạt).

## Công sức

Khoảng 1 ngày: 5 commit, chủ yếu là sửa chữ và rà lại giao diện.

---

# Plan AG: Thành viên trong Cài đặt (ĐÃ LÀM)

> **Trạng thái:** ĐÃ DUYỆT và ĐÃ LÀM 29/09/2026, branch `feat/members-admin`. Đã chốt (xem `docs/decisions.md`),
> thay cho các đề xuất bên dưới nếu khác:
> 1. Thêm action công khai thứ 7 `resetPasswordWithLink`; mail chỉ **Quản trị viên** gửi (quyền admin-only
>    `members.resetPassword`), luôn có hộp xác nhận trước khi gửi. Người nhận chỉ nhập mật khẩu mới hai lần là vào.
> 2. Link sống **15 phút**, dùng một lần.
> 3. Chỉ **CSV**, đúng 2 cột "Họ và tên", "Mail"; không XLSX. Nhập không gửi mail: người vừa thêm được chọn sẵn để gửi link.
> Giới hạn 30 mã OTP mỗi giờ đã bỏ riêng ở `fix/otp-no-hourly-cap`; link đặt lại không dùng giới hạn đó.
> Thử đầu-cuối ở local (Playwright): nhập CSV đúng/sai, gửi mail hàng loạt, thêm vai trò hàng loạt, lọc/sắp xếp theo URL,
> bấm link → đặt mật khẩu → vào hệ thống, dùng lại link bị từ chối; người quản lý không phải admin không thấy và bị 403.


Yêu cầu 29/09/2026: "Thêm sort và filter vào thành viên trong Setting (thao tác trên thành viên là gửi mail đặt
lại mật khẩu, không phải là gửi mỗi mã đặt mật khẩu như hiện tại). Hỗ trợ thêm nhanh danh sách thành viên vào bằng
file csv, xlsx. Để trạng thái hoạt động của thành viên là 1 cột cạnh cột vai trò." Thêm: "thao tác chọn nhiều thành
viên cùng 1 lúc".

## Hiện trạng

- `MembersPanel.tsx`: một ô tìm theo tên; bảng 3 cột (Thành viên | Vai trò | Thao tác). Trạng thái là huy hiệu dính
  sau tên. Không lọc, không sắp xếp, mỗi lần chỉ thao tác một người.
- "Gửi mã đặt mật khẩu" (`adminInviteReset`) gọi đúng luồng Quên mật khẩu: mã 6 số, sống **10 phút**, cách nhau 60 s,
  và cả hệ thống tối đa **30 mã mỗi giờ**. Người nhận phải tự mở trang, chọn Quên mật khẩu, gõ email rồi gõ mã. Gửi cho
  cả CLB (74 người) sẽ bị chặn sau người thứ 30.
- Thêm thành viên: từng người (họ tên + email). Contract đã có `parseMemberList` (dán danh sách, dùng ở bước chuyển
  gen) và `parseTable` (CSV / dán từ Excel, dùng ở Gửi mail). Chưa có gì đọc `.xlsx`.

## 1. Lọc, sắp xếp, cột Trạng thái

- Thanh công cụ: ô tìm (tên hoặc email, không dấu vẫn tìm được), và 3 bộ lọc:
  **Trạng thái** (Tất cả · Đang hoạt động · Cựu thành viên · Đã khoá), **Vai trò** (Tất cả · Không có vai trò ·
  từng vai trò), **Gen** (Tất cả · từng gen). Bộ lọc nằm trên URL (`/settings?tab=members&status=alumni&role=3`), nên
  tải lại hay chia sẻ link vẫn giữ.
- Sắp xếp bằng cách bấm tiêu đề cột trên máy tính (bấm lần nữa để đảo chiều), ô chọn "Sắp xếp" trên điện thoại:
  Tên (A → Z theo tên, kiểu Việt Nam: "Lê Minh Cường" xếp theo "Cường"), Mới thêm nhất, Gen, Trạng thái, Vai trò.
- Bảng mới: ☐ | Thành viên (ảnh, tên, email, gen) | Vai trò | **Trạng thái** | Thao tác. Cột Trạng thái là một nhãn:
  Đang hoạt động (xanh), Cựu thành viên (vàng), Đã khoá (đỏ). Dòng đếm "Hiện 12 / 74 người" cạnh bộ lọc.
- Logic lọc và sắp xếp là hàm thuần `pages/settings/member-table.ts`, có unit test.

## 2. Gửi mail đặt lại mật khẩu (thay cho "Gửi mã")

- Thao tác đổi tên thành **"Gửi mail đặt lại mật khẩu"**. Mail có nút "Đặt mật khẩu" dẫn tới
  `https://hbac.io.vn/login?reset=<mã>`; bấm vào là thấy ngay ô Mật khẩu mới / Nhập lại (kèm ô xác minh chống bot),
  không phải gõ email hay mã.
- Link: 32 byte ngẫu nhiên; KV chỉ lưu **băm** của nó (lộ KV cũng không dùng được), gắn với thành viên, **dùng một lần**,
  sống **24 giờ** (xem câu 2). Gửi link mới thì link cũ hết hiệu lực. Đặt xong: tăng `token_version` (đăng xuất mọi
  thiết bị khác), đăng nhập luôn như sau khi đặt mật khẩu bằng mã.
- Vẫn qua `assertMayManageMember`: không gửi được cho người có quyền cao hơn mình (nếu không, `members.manage` đặt lại
  được mật khẩu của Quản trị viên). Chỉ gửi cho tài khoản không bị khoá.
- Giới hạn riêng, không ăn vào 30 mã/giờ của Quên mật khẩu: mỗi người 1 mail / 60 s; mail đi theo đợt 15 người như
  thông báo kèm email (giới hạn subrequest của Worker), gặp hạn mức mail thì dừng và báo "gửi tiếp sau".
- "Quên mật khẩu" tự làm ở màn đăng nhập **giữ nguyên** mã 6 số.
- Staging: mọi mail vẫn về `MAIL_REDIRECT_TO`; link trong mail trỏ về staging.

## 3. Chọn nhiều thành viên cùng lúc

- Ô chọn ở mỗi dòng và ô "Chọn tất cả" ở tiêu đề (chọn tất cả **những người đang hiện theo bộ lọc**, ghi rõ "Đã chọn
  12"). Khi có người được chọn, một thanh nổi dưới màn hình hiện các thao tác:
  **Gửi mail đặt lại mật khẩu** · **Thêm vai trò** · **Gỡ vai trò** · **Chuyển thành cựu thành viên** ·
  **Khoá / Mở khoá** · Bỏ chọn.
- Mỗi thao tác hỏi xác nhận một lần (kèm số người), rồi chạy **từng người một qua đúng action và luật hiện có**
  (chặn vượt quyền, luôn còn một Quản trị viên, không tự khoá mình). Hộp tiến độ: xong / lỗi từng người kèm lý do
  ("Không thể gỡ vai trò Quản trị viên cuối cùng"). Một người bị từ chối không chặn những người còn lại.
- Không có action hàng loạt mới phía server cho vai trò, trạng thái, khoá: dùng lại action từng người nên mọi luật an
  toàn giữ nguyên, không phải viết lại. Riêng mail đặt lại mật khẩu có action theo lô (mục 2).
- Thao tác rời CLB hàng loạt vẫn khuyên dùng trình chuyển gen nếu đang đổi gen (có bàn giao vai trò); ở đây chỉ là
  công tắc như `LeaveSheet`.

## 4. Nhập danh sách từ CSV hoặc XLSX

- Nút **"Nhập từ file"** cạnh "Thêm thành viên": chọn `.csv` hoặc `.xlsx` (hoặc dán từ Excel / Google Sheets).
- Đọc cột theo tiêu đề nếu có ("Họ tên" / "Họ và tên" / "Tên" / "Name", "Email" / "Mail", có thể thêm "Gen"
  thì bỏ qua), không có tiêu đề thì theo đúng luật của `parseMemberList` (ô có @ là email, phần còn lại là tên).
- **Xem trước** trước khi thêm: bảng các dòng sẽ thêm, các dòng **bỏ qua** kèm lý do (email đã có người dùng, trùng
  trong file, thiếu tên, email sai), tổng số. Có ô "Gửi mail mời đặt mật khẩu" (dùng link ở mục 2, xem câu 3).
- Server: action mới `addMembers(list, sendInvites)`, quyền `members.manage`, tối đa 300 dòng một lần. Kiểm tra lại
  mọi dòng (không tin trình duyệt), chèn nhiều dòng một câu lệnh trong **một** `db.batch` (giới hạn 100 tham số
  của D1), không cấp vai trò nào, vào gen hiện tại như "Thêm thành viên". Trả về số đã thêm và danh sách bỏ qua.
- Đọc XLSX **ngay trong trình duyệt**, file không lên server. Chỉ đọc sheet đầu, giá trị chữ và số (xem câu 4).

## Ranh giới và bảo mật

- Luồng đặt mật khẩu bằng link cần **một action công khai mới** (người bấm link chưa đăng nhập):
  `resetPasswordWithLink(token, newPassword, captcha)`, `POST /auth/reset-password`. Danh sách action công khai
  lên 7 và test `public endpoints` phải sửa theo: đây là thay đổi ranh giới, cần duyệt rõ (câu 1). Action này kiểm
  tra Turnstile trước, chỉ đọc KV theo băm của link và bảng `members` theo id trong đó, không trả gì về người khác.
- Không thêm quyền mới: mọi thứ vẫn là `members.manage`.

## Kiểm thử

- Unit: lọc / sắp xếp (tên Việt, không dấu), đọc CSV và XLSX (tiêu đề, không tiêu đề, dòng lỗi, ô số), link đặt lại
  (hết hạn, dùng hai lần, link cũ sau khi gửi link mới, người bị khoá), `addMembers` (trùng email trong file và với
  CSDL, quá 300 dòng, không cấp vai trò), chọn nhiều bị từ chối một phần.
- Test ranh giới: danh sách action công khai mới, action đặt lại chỉ đọc KV + `members`.
- Playwright ở local: lọc, sắp xếp, chọn nhiều + thao tác, nhập file CSV và XLSX thật, bấm link trong mail (bắt mail
  ở local), 1280 px sáng/tối và 390 px. Không có migration D1.

## Công sức

Khoảng một ngày làm việc, 4 commit theo 4 mục trên. Nhánh `feat/members-admin` (tách từ `feat/avatars` để bảng dùng
ảnh đại diện).

## Cần chốt

1. **Action công khai thứ 7** cho link đặt lại mật khẩu (đề xuất: đồng ý). Cách khác giữ 6 action: nhét link vào
   `setPasswordWithCode` (email + "mã" dài), nhưng lẫn hai loại mã vào một chỗ, khó kiểm tra hơn.
2. **Thời hạn link**: 24 giờ (đề xuất), hay 72 giờ / 7 ngày?
3. **Mail mời khi nhập từ file**: gửi link đặt mật khẩu (đề xuất, sống 7 ngày cho người mới) thay cho mail chào
   hiện nay (chỉ chào, người mới phải tự bấm Quên mật khẩu)? Nếu đồng ý, bước chuyển gen cũng dùng mail mới này.
4. **Đọc XLSX**: tự viết bộ đọc nhỏ (đề xuất: không thêm thư viện, khoảng 100 dòng, chỉ tải khi chọn file .xlsx),
   hay dùng thư viện `read-excel-file` (~25 KB, đọc đủ kiểu ô hơn)?

---

# Plan AF: Kết nối Google Sheet trên web (ĐÃ DUYỆT: quyền settings.manage, Cài đặt → tab Google)

Yêu cầu 29/09/2026: "bổ sung thêm màn config để kết nối với gg sheet thông qua UI trên web".
Hiện tại: người cài chạy `node tools/google-key.mjs <file.json>` trên máy để đưa khoá vào secret của Worker.

## Làm gì

1. **Lưu khoá như mật khẩu SMTP**: `system_config` giữ `GOOGLE_SA_EMAIL` và `GOOGLE_SA_KEY_ENC` (mã hoá bằng
   `CONFIG_ENCRYPTION_KEY`, `lib/config-secrets.ts`, cách Cài đặt → Email đang làm). `lib/google.ts` đọc khoá
   trên web trước, không có thì dùng secret cũ, nên cài đặt hiện tại vẫn chạy.
2. **Khoá riêng không bao giờ quay lại trình duyệt**: API chỉ trả email service account, nguồn (web / secret /
   chưa có) và lần kiểm tra gần nhất.
3. **Action mới** (quyền theo lựa chọn của anh): `getGoogleSettings`, `saveGoogleKey(json)` (kiểm tra đúng loại
   `service_account`, có `client_email` và `private_key`, nạp thử khoá, xin thử token từ Google trước khi lưu),
   `removeGoogleKey`, `testGoogleSheet(url)` (đọc thử: tên trang tính, số dòng, các cột). Đổi khoá thì xoá token
   đang nhớ trong KV. Mỗi lần đổi ghi log kèm người đổi.
4. **Màn hình**: 4 bước có hướng dẫn: (1) tạo service account trên Google Cloud (link thẳng, vài dòng),
   (2) kéo thả file JSON, (3) chép email để chia sẻ Sheet, (4) dán một link Sheet để thử. Có nút Gỡ kết nối.
   Banner "chưa cài kết nối" ở Gửi mail → Form tự động dẫn thẳng tới màn này cho người có quyền.
5. `docs/google-sheets.md` viết lại theo màn hình; `tools/google-key.mjs` giữ làm đường dự phòng.

## Kiểm thử

Vitest: kiểm file JSON (sai loại, thiếu trường, khoá hỏng), khoá không bao giờ có trong response, thứ tự ưu
tiên web → secret. Playwright local với bản giả lập Google: tải khoá, thử Sheet, dùng ở Form tự động, gỡ.

---

# Plan AE: Tối ưu toàn web theo từng tính năng (ĐÃ DUYỆT, mỗi mục một commit)

Nguồn: `docs/optimization-research.md`. Mỗi việc: làm gì (file), người dùng thấy gì, rủi ro và cách kiểm.
Khi rà lại code, em bỏ 2 việc khỏi bản nghiên cứu vì lợi ích không đúng như agent ước:
- **Màn chiếu QR bớt ghi D1:** khi có WebSocket, nhịp giữ kết nối đã là 15 giây, sát ngưỡng làm mới
  (mã sống 30 giây), nên gần như không bớt được lần ghi nào. Rủi ro lại cao vì dùng trực tiếp lúc điểm danh.
- **Tham số `since` cho thông báo:** số việc chờ duyệt đổi mà không phải lúc nào cũng có thông báo đi kèm,
  nên chỉ hỏi "có thông báo mới không" thì có thể trả sai. Thay bằng mục 3.2.

## Đợt 1: việc nhỏ, rủi ro thấp (khoảng nửa ngày)

1.1 **Bỏ gói `icons` chung.** `frontend/vite.config.ts:30` bỏ luật gom lucide vào `icons`; icon đi theo chunk dùng
    nó. Đo `npm run budget` trước và sau (entry đang 136,2/137 KB). Kiểm: build, mở trang chủ xem icon.
1.2 **Lệch nhịp poll ±20%.** Hàm `jitter(ms)` trong `services/queries.ts` cho các `refetchInterval` 60 giây, 5 phút,
    15 giây (dòng 124, 211, 793, 825) và bảng mail. Unit test: luôn nằm trong 80–120%.
1.3 **Xem trước bài viết.** `PostEditorPage.tsx`: xem trước dùng `useDeferredValue(draft)`; dưới `lg` không gắn
    `PostPreview` khi đang ở tab Soạn. Kiểm: chạy lại kịch bản Plan X5/Z.
1.4 **Bỏ zod ở Tạo bill.** `pages/bills/schema.ts` thành một hàm thuần, giữ nguyên từng câu báo lỗi và thứ tự
    báo; xoá `zod`, `react-hook-form`, `@hookform/resolvers` khỏi `frontend/package.json`. Unit test mọi
    trường hợp lỗi hiện có; chunk `CreateBill` kỳ vọng từ 17,6 xuống khoảng 5 KB gz.
1.5 **Index hoá đơn.** Migration 0025: `CREATE INDEX idx_bills_payer ON bills (paid_by_member_id, status)`.
    Chỉ thêm, không dựng lại bảng.
1.6 **Gửi kèm email thông báo.** `domain/inbox.ts:214` đọc đúng thông báo đó (`WHERE a.id = ?`) thay vì 100 cái
    kèm 400 phép đếm. Kiểm: kịch bản gửi kèm email thông báo.

## Đợt 2: trang công khai (khoảng 1 ngày)

2.1 **Lưu tạm ở biên.** Middleware trong `api/src/index.ts` chỉ cho GET `/api/public/*` (trừ media) và các trang
    HTML công khai do `seo.ts` dựng: `caches.default`, 60 giây, khoá theo URL; ảnh `/api/public/media/*` lưu
    tạm mãi mãi (khoá theo nội dung). Không bao giờ lưu request có `Authorization`. Test: rule public-surface
    vẫn đúng, trang thành viên không bao giờ bị lưu tạm.
    Đánh đổi: sửa bài hoặc nội dung trang, người ngoài thấy bản mới sau tối đa 60 giây.
2.2 **Ảnh bìa đúng cỡ**, chọn một trong hai:
    - A (đề xuất): bật **Image transformations** trên zone `hbac.io.vn` (anh bật trong dashboard, miễn phí
      5.000 ảnh khác nhau/tháng), thẻ tin dùng `srcset` với `/cdn-cgi/image/width=640,format=auto/…`.
      Không cần migration, ảnh cũ cũng được.
    - B: trình duyệt làm thêm bản 640 px khi tải lên, cột mới `posts.cover_thumb_url` (migration), kèm công cụ
      làm lại cho ảnh cũ.
2.3 **Tự host font.** Gói `@fontsource/plus-jakarta-sans` (subset latin và vietnamese, chỉ các độ đậm đang dùng),
    import trong `main.tsx`; bỏ 3 thẻ Google Fonts ở `index.html` và 2 nguồn Google khỏi CSP (test CSP sửa
    theo). Kiểm: ảnh chụp trang có đủ dấu tiếng Việt.

## Đợt 3: server nhẹ hơn cho thành viên (khoảng 1 ngày)

3.1 **Xác thực 1 lượt.** `domain/auth.ts:52` `requireSession`: đọc member (chỉ các cột cần) và vai trò, quyền trong
    **một** `db.batch`, rồi mới kiểm `token_version` và `active` như cũ. Test: token hết hạn, bị thu hồi, tài
    khoản khoá vẫn bị từ chối.
3.2 **`getPendingCounts` theo quyền.** `domain/queries.ts:378`: 3 phép đếm của người duyệt chỉ chạy khi có
    `bills.approve` (nay chạy cho mọi người rồi bỏ đi).
3.3 **Thẻ Kanban nhẹ.** `db/tasks.ts:61`: thẻ trên bảng không kèm `description` (mở việc thì `getTask` lấy); dự án
    đã lưu trữ chỉ tải khi chọn. Kiểm: chạy lại kịch bản Kanban.
3.4 **Thống kê song song.** `domain/activity.ts:111` `eventsSince`: gom các truy vấn khán giả và điểm danh vào một
    `db.batch`. Unit test cho kết quả giống hệt trước.
3.5 **Form tự động chỉ đọc dòng mới.** `lib/google.ts`: đọc dòng tiêu đề và các dòng từ `last_row + 1`, thay vì cả
    Sheet mỗi 5 phút. Test với bản giả lập Google ở local.

## Đợt 4: việc lớn (1–2 ngày mỗi việc)

4.1 **Dữ liệu đầu trang trong HTML.** `seo.ts` gắn JSON công khai (bài viết ở `/news/:slug`, trang tin đầu ở `/` và
    `/news`) vào `<script type="application/json">`; `public-queries.ts` dùng làm dữ liệu ban đầu. Chỉ dữ liệu
    đã có trên `PublicPost`. Đo LCP trước và sau (đang 4,1 giây).
4.2 **Trang chi tiết sự kiện nghe kênh trực tiếp.** `getEvent` trả thêm vé WebSocket (vẫn `events.manage`); trang
    chi tiết nghe `EventLive` như màn chiếu, poll giãn từ 5 lên 30 giây làm dự phòng.

Mỗi đợt: nhánh riêng, test, `npm run budget`, lên staging, anh quyết production.

## Kết quả (29/09/2026, nhánh `perf/plan-ae`, trên staging)

| Mục | Kết quả đo |
|---|---|
| 1.1 | Gói tải lần đầu 136,2 → 130,3 KB gz (tổng mọi chunk +16,7 KB, chỉ tải khi mở trang đó) |
| 1.2 | Lệch nhịp ±20%; sửa thêm: khoảng lệch cố định theo lần tải, không đặt lại bộ đếm mỗi lần vẽ |
| 1.3 | Soạn bài: test Plan Z 20/20 |
| 1.4 | Tạo bill 17,6 → 5,2 KB gz; test giao diện 7/7 |
| 1.5 | Index mới được dùng ở danh sách nợ của người trả và "đã ứng" trong Thống kê (migration 0025) |
| 1.6 | Gửi kèm email: mỗi vòng đọc 1 dòng thay vì 100 thông báo × 4 phép đếm |
| 2.1 | Trang và API công khai: MISS rồi HIT trên staging |
| 2.2 | Cách A (anh chọn): code xong, có đường lùi; có tác dụng khi anh bật Images → Transformations cho zone hbac.io.vn |
| 2.3 | Font tự host, 0 request tới Google, CSP bỏ Google Fonts |
| 3.1 | Xác thực 1 lượt D1, không đọc mật khẩu băm mỗi request |
| 3.2 | Thành viên thường: 3 truy vấn đếm thay vì 6 |
| 3.3 | Khung việc đang mở: "không đổi" thì 1 dòng |
| 3.4 | Thống kê: kết quả trước/sau giống hệt từng byte |
| 3.5 | Form tự động chỉ đọc dòng mới (migration 0026), test 12/12 |
| 4.1 | Gọi API lúc tải đầu 2 → 0; LCP /news 2.328 → 2.136 ms, bài viết 2.784 → 2.708 ms (local) |
| 4.2 | Điểm danh hiện trên trang chi tiết sau 36 ms (trước tới 5 s); không tải lại khi kênh chạy |

---

# Plan AD: Gửi mail, hoàn thiện UX và hiệu năng

Yêu cầu 29/09/2026 (/goal): "code hoàn thiện tính năng gửi mail hơn nữa (UI/UX) trong flow người dùng
sẽ sử dụng (cần tối ưu về cả hiệu năng của tính năng)". Anh đặt làm mục tiêu nên em làm luôn, lên
staging để anh thử, production chờ anh quyết.

## Hiệu năng (đo trên code hiện tại)

Mỗi mail hiện: 2 truy vấn đọc cấu hình + giải mã mật khẩu + **mở một kết nối SMTP mới (TLS, đăng
nhập)** + dựng Markdown lại từ đầu + 1 UPDATE. Bấm Gửi phải chờ 15 mail xong mới trả lời; cron 20 mail
mỗi 5 phút, nên 300 người mất khoảng 75 phút.

1. **Một phiên gửi cho cả loạt**: cấu hình đọc 1 lần, **một kết nối SMTP dùng cho mọi mail** (như
   listmonk giữ pool kết nối), lỗi thì đóng và mở lại cho mail sau.
2. **Dựng nội dung 1 lần mỗi đợt**: Markdown thành HTML có chỗ đánh dấu biến, mỗi người chỉ điền giá
   trị (đã escape, kiểm link lại như cũ).
3. **Bấm Gửi trả lời ngay**, gửi chạy nền (`waitUntil`); màn hình cập nhật tiến độ mỗi 3 giây khi đang gửi.
4. **Ghi trạng thái theo nhóm** (5 mail một câu lệnh) để ít truy vấn D1 hơn; nhờ 1-3, một lượt gửi
   được 20 mail khi bấm và 40 mail mỗi 5 phút (300 người còn khoảng 40 phút, giới hạn Gmail 500/ngày giữ nguyên).
5. **Kèm bản chữ thường** (text/plain) bên cạnh HTML: ít bị vào Spam hơn.

## Trải nghiệm theo luồng

1. **Thứ tự theo cách làm thật**: Người nhận, rồi Nội dung (biến lấy từ cột danh sách), rồi Kiểm tra và gửi.
2. **Bảng người nhận**: tìm theo email, lọc theo trạng thái (chờ, đã gửi, lỗi), phân trang; lỗi ghi lý do.
3. **Xem trước từng người**: chuyển ‹ › qua mọi người nhận (không chỉ 5 người đầu), chọn từ bảng;
   khung Máy tính / Điện thoại; không nháy khi chuyển.
4. **Gửi thử** dùng dữ liệu của người đang xem trước.
5. **Danh sách kiểm tra trước khi gửi**: tiêu đề, nội dung, người nhận, biến thiếu cột, đã gửi thử;
   nút Gửi nói rõ thiếu gì.
6. **Tạm dừng / Gửi tiếp** khi đang gửi (phát hiện sai giữa chừng).
7. **Nhân bản** một đợt (nội dung và danh sách) cho lần gửi lặp lại.
8. **Trang danh sách đợt**: thanh tiến độ, ngày, ô tìm.
9. Rời trang trong lúc chưa kịp tự lưu thì lưu nốt.

API thêm 3 action (`mail.campaigns`): `listCampaignRecipients`, `pauseCampaign`, `duplicateCampaign`;
`sendCampaignTest` nhận thêm người đang xem trước. Bảng dữ liệu chỉ thêm một cột `claimed_at` và một chỉ mục
(migration 0024, không dựng lại bảng): mỗi lượt gửi "nhận" các dòng của mình trước khi gửi, nên bấm Gửi và cron
chạy cùng lúc không gửi trùng.

Thêm sau khi đọc listmonk và useSend: **tự giữ hạn mức 24 giờ** (`MAIL_DAILY_BUDGET`, mặc định 450) và
**tự tạm dừng khi 5 mail liên tiếp lỗi**.

## Kiểm thử

Vitest cho phần dựng một lần (khớp kết quả cũ, escape, link), phiên SMTP (mở lại sau lỗi), trạng thái
tạm dừng và xong. Playwright trên bản local: tạo, nạp danh sách, xem trước từng người, gửi thử, gửi,
tạm dừng, gửi tiếp, nhân bản, điện thoại 390px.

---

# Plan AC: Chọn người trong Tạo bill

Yêu cầu 29/09/2026: "UI ở màn tạo bill hiện toàn bộ danh sách thành viên không tối ưu trải nghiệm
người dùng".

## Hiện tại

Khối "Ai trả lại" liệt kê cả 72 thành viên kèm ô tích; trang dài, khó thấy đã chọn những ai, trên
điện thoại phải cuộn rất xa mới tới thanh Tạo bill.

## Đề xuất

1. **Người đã chọn ở trên cùng**, dạng thẻ tên có nút ×; số người và số tiền mỗi người ngay cạnh.
   Chia tuỳ chỉnh thì ô số tiền nằm cạnh từng người đã chọn (không phải cả danh sách).
2. **Ô tìm là cách thêm chính**: gõ vài chữ (không dấu cũng được), danh sách gợi ý hiện ra, Enter hoặc
   chạm để thêm; bàn phím lên xuống chọn được.
3. **Nút chọn nhanh**:
   - **Cả CLB** (thành viên đang hoạt động);
   - **Theo vai trò / ban** (mỗi vai trò có người giữ là một nút, ví dụ Ban truyền thông);
   - **Theo gen**;
   - **Giống bill gần nhất của mình** (những người trong bill mình tạo gần nhất).
4. **Danh sách đầy đủ ẩn mặc định**: nút "Xem tất cả" mở trong khung cuộn riêng cao tối đa khoảng
   nửa màn hình, không kéo dài trang.
5. Không đổi luật chia tiền. Server chỉ thêm một chỗ: danh sách bill mình tạo (`getMyCreatedBills`)
   trả kèm id những người trong bill, để làm nút "Giống bill gần nhất" (dữ liệu bill của chính mình).

## Tuỳ chọn (cần anh chốt)

- **Người đã điểm danh ở sự kiện** khi bill gắn với một sự kiện: chọn nhanh những người đã check-in.
  Cần API mới và **đụng quyết định 28/09** ("không ai biết số liệu tham gia của người khác" trừ quản lý):
  đề xuất chỉ người có `events.manage` hoặc `bills.approve` thấy nút này.

## Kiểm thử

Playwright điện thoại và máy tính: thêm bằng tìm (có và không dấu), chọn nhanh theo vai trò, gen,
bill gần nhất, bỏ người bằng ×, chia tuỳ chỉnh chỉ với người đã chọn; trang không dài theo số thành
viên; tạo bill ra đúng phần chia.

# Plan AB: Mail HTML theo danh sách, và mail tự động khi có người điền form

Yêu cầu 29/09/2026: "tính khả thi của tính năng gửi mail html theo danh sách cung cấp kết hợp với
sheet khi có người điền form sẽ bật trigger gửi mail". Anh chọn cách **B** (hệ thống tự đọc Sheet,
chấp nhận chậm vài phút) vì mỗi form mới cài đơn giản.

## Phần 1. Gửi mail theo danh sách

- Màn **Gửi mail** (quyền mới `mail.campaigns` "Gửi mail hàng loạt và form tự động").
- Tạo một đợt gửi: tiêu đề mail, nội dung soạn bằng trình soạn bài viết (Plan Z: căn lề, bảng, ảnh,
  dán từ Docs), danh sách người nhận: **dán, tải CSV, hoặc link Google Sheet**. Mỗi cột thành một biến
  (`{{Họ tên}}`, `{{Đội}}`). Nội dung đặt trong khung mail của CLB, style viết thẳng để hiện đúng trên
  Gmail và Outlook.
- Xem trước theo từng người, **gửi thử cho mình**, rồi gửi. Mail vào hàng đợi, gửi dần ở phía sau
  (không cần mở trang chờ); màn đợt gửi hiện đã gửi / lỗi / đang chờ từng người, gửi lại người lỗi.
- Tôn trọng hạn mức mail/ngày: chạm giới hạn thì tạm dừng, hôm sau gửi tiếp.

## Phần 2. Mail tự động khi có người điền form

- **Một lần đầu (admin)**: tạo service account Google, nhập khoá vào Worker (secret). Em viết hướng
  dẫn từng bước; hệ thống hiện email của service account để chia sẻ Sheet.
- **Mỗi form**: chia sẻ Sheet câu trả lời cho email đó (quyền xem), dán link vào hệ thống, chọn cột
  email và tên, soạn mail (có biến theo cột), chọn gửi xác nhận cho người điền và/hoặc báo ban tổ chức.
- Bật form thì **các câu trả lời đã có không bị gửi**; chỉ lượt điền mới. Hệ thống kiểm tra mỗi 5 phút,
  không gửi trùng một lượt điền, giới hạn số mail mỗi ngày cho từng form.
- Màn form tự động hiện lần đọc gần nhất và lỗi (Sheet bị thu hồi quyền, khoá hết hạn) để sửa ngay.

## An toàn và dữ liệu

- Không có cổng mới nào từ Internet vào hệ thống: hệ thống chỉ gọi ra Google. Ranh giới công khai
  giữ nguyên.
- Người ngoài CLB: chỉ lưu email, tên, dấu của lượt điền để chống trùng; tự xoá sau 90 ngày.
- Mail chỉ gửi tới địa chỉ có trong danh sách hoặc người vừa điền form; có dòng "vì sao bạn nhận mail
  này" cuối mail.
- Trên staging mọi mail về hộp thư của anh, thử thoải mái.

## Kỹ thuật

Bảng mới (migration): đợt gửi, người nhận của đợt, form theo dõi, lượt điền đã xử lý. Hàng đợi:
Cloudflare Queues (gói Free, 10.000 thao tác/ngày) hoặc bảng D1 + cron; cron 5 phút cho form. Đăng
nhập Google bằng JWT ký RS256 trong Worker (WebCrypto), không thêm thư viện.

## Công sức

Phần 1 khoảng 2–3 ngày, phần 2 khoảng 2 ngày, cộng test; khoảng 1 tuần.

## Anh đã chốt (29/09/2026)

- Dùng cho: **sự kiện CLB, đối tác và nhà tài trợ, tuyển thành viên, đăng ký HBAAC**: có sẵn 4 mẫu mail.
- **Dưới 300 người mỗi đợt**: đủ với Gmail hiện tại.
- Người nhận: đợt gửi lấy danh sách **dán vào / CSV** hoặc **từ Google Sheet**; form tự động gửi
  **xác nhận cho người điền và/hoặc báo ban tổ chức**, chọn theo từng form.

## Làm theo thứ tự

1. **Đợt gửi theo danh sách** (không cần Google):
   - migration 0023: `mail_campaigns`, `mail_recipients`, `mail_forms`;
   - nội dung Markdown có biến `{{Cột}}`, dựng HTML ở server (unified: remark-gfm, HTML thô tắt), khối
     căn lề dùng chung với bài viết, style viết thẳng cho Gmail/Outlook; giá trị biến được escape;
   - danh sách: dán (chép từ Excel/Sheets) hoặc CSV, tự nhận cột email, bỏ trùng, báo dòng sai;
   - xem trước theo từng người (khung iframe không chạy script), gửi thử cho mình, gửi;
   - hàng đợi trong D1: bấm Gửi là gửi ngay một đợt 15 mail, phần còn lại cron 5 phút gửi tiếp;
     chạm hạn mức Gmail thì tạm dừng một giờ; gửi lại người lỗi;
   - quyền `mail.campaigns`, mục "Gửi mail" trên menu; 4 mẫu có sẵn.
2. **Google Sheet** (cần anh tạo service account một lần, em viết hướng dẫn):
   - đăng nhập Google bằng JWT RS256 trong Worker, token giữ trong KV;
   - đợt gửi lấy danh sách từ link Sheet;
   - form tự động: cron 5 phút đọc dòng mới, gửi xác nhận và/hoặc báo ban tổ chức, không gửi dòng cũ,
     giới hạn mỗi ngày, hiện lần đọc gần nhất và lỗi.
3. Dữ liệu người nhận tự xoá sau 90 ngày.

Mỗi phần: unit test, Playwright trên máy, deploy staging (mail về hộp thư của anh) để thử.

# Plan AA: Ảnh đại diện

> **Trạng thái:** ĐÃ LÀM 29/09/2026 (branch `feat/avatars`, migration `0027`, không phải `0023` như dự tính vì số đó
> đã dùng). Ảnh phục vụ ở `/api/public/avatars/…` (dưới `/public/` như mọi route không cần đăng nhập); thu phóng thêm
> bằng hai ngón và con lăn. Thử đầu-cuối ở local bằng Playwright: 1280 px sáng/tối và 390 px.

Yêu cầu 29/09/2026: "Thêm tính năng cho cập nhật avt từng user nữa".

## Cách làm

- **Tải ảnh**: ở Cài đặt → Tài khoản và trên hồ sơ của chính mình: chọn ảnh hoặc chụp (điện thoại),
  kéo và thu phóng trong khung tròn để cắt, lưu. Có nút bỏ ảnh.
- **Xử lý trong trình duyệt**: cắt vuông, thu về 256×256, WebP (khoảng 10–20 KB). Nhận mọi định dạng
  ảnh như minh chứng (Plan W), HEIC trên Chrome thì báo đổi sang JPG.
- **Server**: kiểm tra byte (chỉ JPEG/PNG/WebP, không SVG), tối đa 1 MB, lưu R2 `avatar/<sha256>.webp`,
  cột `members.avatar_key` (migration 0023). Ảnh cũ bị thay thì xoá khỏi R2.
- **Hiện ở đâu**: khung tài khoản trên sidebar, hồ sơ, bảng Thống kê, chi tiết bill, người ứng tiền và
  danh sách chọn người khi tạo bill, thẻ task, người được giao, bình luận, danh sách điểm danh. Một
  component `Avatar` dùng chung; chưa có ảnh thì vẫn là chữ cái đầu như hiện nay.

## Anh cần chốt

1. **Ai xem được ảnh.** Thẻ `<img>` không gửi được mã đăng nhập, nên có hai cách:
   - **Link không đoán được** (đề xuất): ảnh phục vụ ở `/api/avatars/<mã băm>.webp`, không cần đăng
     nhập nhưng mã băm không thể đoán; ai là chủ ảnh nào chỉ lộ qua API đã đăng nhập. Tải nhanh, cache
     được lâu. Giống "ai có link thì xem được": ai được chuyển link ảnh vẫn mở được.
   - **Link ký có hạn**: server cấp link có chữ ký hết hạn sau vài giờ. Kín hơn, nhưng ảnh phải tải lại
     sau mỗi lần hết hạn và mọi danh sách phải xin link mới.
2. **Ai đổi được ảnh.** Chỉ chính người đó (đề xuất), hay người có `members.manage` cũng đổi/bỏ được
   ảnh của người khác (ví dụ gỡ ảnh không phù hợp)?

## Ranh giới công khai

Trang công khai (tin tức, HBAAC) không hiện ảnh thành viên. Route ảnh chỉ đọc R2 `avatar/…`, không đọc
D1; khoá của minh chứng (`receipt/…`) và ảnh bài viết (`img/…`) không bao giờ khớp mẫu của route này
(có test).

## Kiểm thử

Unit: cắt ảnh (toạ độ, thu phóng), kiểm tra byte, mẫu khoá. Playwright: tải ảnh, cắt, hiện ở các chỗ
trên, bỏ ảnh, người khác không đổi được ảnh của mình; ngân sách hiệu năng.

# Plan Z: Soạn bài tốt hơn, có căn lề

Yêu cầu 28/09/2026: "phân tích xem có thể cải tiến UI/UX của phần đăng bài được nữa không (bổ sung
tính năng căn lề được không)".

## Lỗi đã thử thấy

- **Ctrl+Z không hoàn tác thao tác từ thanh công cụ** (bấm In đậm rồi Ctrl+Z: chữ vẫn đậm). Thanh
  công cụ gán lại cả nội dung ô soạn nên trình duyệt mất lịch sử hoàn tác. Sửa: chèn qua lệnh chèn
  chữ của trình duyệt để Ctrl+Z / Ctrl+Shift+Z chạy như gõ tay.

## Căn lề: làm được, theo cách an toàn

Markdown không có căn lề, và HTML thô bị tắt có chủ đích (trang tin là trang công khai, tắt HTML là
cách chặn chèn mã độc). Cách an toàn là **khối căn lề** theo cú pháp "directive" chuẩn của Markdown:

```
:::center
Đoạn này căn giữa.
:::
```

- Thanh công cụ thêm 4 nút: trái, giữa, phải, đều. Bấm là bọc các đoạn đang chọn, bấm lại là bỏ;
  người viết không cần nhớ cú pháp.
- Chỉ nhận đúng 4 kiểu đó; khối lạ hiện như chữ thường, không bao giờ thành HTML.
- **Ảnh** dùng cùng cách: căn giữa, và cỡ ảnh nhỏ / vừa / toàn khung.
- Trang tin và xem trước dùng chung ArticleView nên luôn khớp.
- Thư viện `remark-directive` (MIT). Chunk Markdown đã gần chạm hạn mức (38,9/40 KB), nên phần
  này là chunk riêng, **chỉ tải khi bài có căn lề**; bài thường không nặng thêm.
- Bài cũ không đổi gì.

## Cải tiến khác, xếp theo giá trị

1. **Dán từ Google Docs / Word giữ định dạng**: đậm, nghiêng, tiêu đề, danh sách, link, bảng tự đổi
   sang Markdown khi dán (thư viện `turndown`, MIT, chỉ tải khi dán nội dung có định dạng). Phần lớn
   bài được viết nháp ở Docs.
2. **Bảng, gạch ngang, danh sách việc** cho bài viết (đã có ở Tài liệu, dùng chung chunk sẵn có).
3. **Hẹn giờ đăng**: chọn ngày giờ, tác vụ chạy mỗi giờ tự đăng (dùng lại cron vừa làm).
4. **Chèn link bằng hộp nhập** (chữ hiển thị + địa chỉ), thay cho chèn sẵn "https://".
5. **Chú thích ảnh**: dòng chữ nhỏ dưới ảnh.
6. **Đếm chữ và thời gian đọc** ở thanh trên cùng.
7. **Lưu nháp lên hệ thống tự động** (hiện chỉ giữ trên máy): mở máy khác vẫn thấy bản đang viết.

## Không khuyến nghị

Chuyển sang soạn kiểu Word (lưu HTML): nặng thêm 100 KB trở lên, và trang công khai phải lọc HTML
trên server, mở lại đúng rủi ro chèn mã mà việc tắt HTML đang chặn. Những gì người viết cần từ kiểu
Word (căn lề, dán từ Docs, nhìn thấy kết quả ngay) đã đạt được bằng các mục trên.

## Kiểm thử

Unit cho các thao tác (căn lề bọc/bỏ, chuyển HTML dán vào sang Markdown, khối lạ không thành HTML);
Playwright: căn lề hiện đúng ở xem trước và trang tin, Ctrl+Z sau mỗi nút, dán từ nội dung Docs mẫu,
hẹn giờ đăng chạy qua cron thử; ngân sách hiệu năng.

# Plan Y: Công cụ và Tác vụ tự động về đúng chỗ

Yêu cầu 28/09/2026: "đưa phần công cụ và tác vụ tự động (trigger) ra màn hình phù hợp hơn là
trong cài đặt; phân tích xem có chỗ nào phù hợp hơn không, cần xem xét chuẩn RBAC".

## Hiện trạng

| Chức năng | Đang ở | Quyền (server) | Vấn đề |
|---|---|---|---|
| Báo cáo nợ (mỗi người còn nợ bao nhiêu, CSV) | Cài đặt → Công cụ | `reports.view` | là báo cáo, không phải cài đặt; Thống kê → Quỹ đã có danh sách nợ |
| Thao tác trên bill: gửi lại email, nhắc người chưa trả | Cài đặt → Công cụ | `bills.approve` | phải gõ mã bill bằng tay; thao tác trên một bill nên nằm ở chính bill đó |
| Tác vụ tự động (nhắc nợ, báo chờ duyệt, nhắc hạn task) | Cài đặt → Hệ thống | `settings.manage` | là "hệ thống gửi gì cho ai, lúc nào", cùng loại với thông báo |

## Đề xuất

1. **Báo cáo nợ → Thống kê → tab Quỹ**: nút "Báo cáo nợ" (xem, tải CSV) ở đầu tab. Quyền giữ
   nguyên `reports.view`, trùng đúng quyền của tab Quỹ.
2. **Thao tác trên bill → ngay trên bill**:
   - chi tiết bill có "Gửi lại thông báo" và "Nhắc người chưa trả" cho người có `bills.approve`;
   - danh sách "Cần nhắc nhở" ở tab Quỹ có nút "Nhắc" từng bill.
   Bỏ ô gõ mã bill.
3. **Tác vụ tự động → trang Thông báo, tab "Tự động"**, cạnh "Hộp thư" và "Đã gửi": mọi thứ hệ
   thống gửi tới thành viên, gửi tay hay tự động, ở một chỗ. Chỉ người có `settings.manage` thấy
   tab này (gửi mail hàng loạt, dùng chung hạn mức 500 mail/ngày). Server không đổi quyền.
4. Cài đặt bỏ tab **Công cụ**; tab **Hệ thống** còn Tên CLB và địa chỉ website.

## RBAC

- Không nới quyền nào: mỗi chức năng giữ đúng quyền server đang kiểm; giao diện chỉ hiện chỗ người
  đó làm được.
- Câu hỏi mở: người **ứng tiền** của một bill (không có `bills.approve`) có được bấm "Nhắc người
  chưa trả" cho bill của chính mình không? Tiền là của họ; hiện chỉ người duyệt bill làm được.
  Nếu có: luật theo bản ghi trong handler (như việc người ứng tiền xác nhận khoản trả), giới hạn
  1 lần mỗi 20 giờ mỗi bill để không spam mail.

## Anh đã chốt (28/09/2026)

- Tác vụ tự động ở **Thông báo → tab Tự động**.
- Người ứng tiền **được** nhắc người chưa trả cho bill của mình, **1 lần mỗi ngày** (theo ngày giờ VN,
  tính cả lần nhắc tự động trong ngày). Người có `bills.approve` không bị giới hạn.
- Duyệt phần còn lại.

## Kiểm thử

Playwright với 3 vai (quản trị, thủ quỹ chỉ có `bills.approve` + `reports.view`, thành viên
thường): mỗi vai chỉ thấy đúng nút mình làm được; gọi API trái quyền bị từ chối.

# Plan X: Tác vụ theo giờ, Thống kê, Thành viên, Cài đặt

Yêu cầu 28/09/2026:
- "hỗ trợ config các giá trị với các trigger về mặt thời gian như gửi mail nhắc nhở";
- "Danh bạ ở tab thành viên là không có giá trị mấy";
- "Đưa phần hoạt động trong tab thành viên sang thống kê (2 tab: thống kê liên quan đến
  thành viên, thống kê quỹ); tuỳ quyền hạn mà thấy thống kê khác nhau theo RBAC, Ban";
- "Nội dung trang cũng đưa vào Cài đặt";
- "Chỉnh lại phần đăng bài trực quan hơn (Xem trước là xem trước toàn bộ bài viết), không phải
  mỗi đoạn md. Cần thiết kế lại UI".

## X1. Tác vụ tự động cấu hình được

**Hiện tại:** giờ chạy cố định trong code (cron 09:00 và 20:00 giờ VN). Cài đặt chỉ có công tắc
bật/tắt, "Ngưỡng nhắc nợ (ngày)" và "Số lần nhắc tối đa". `AUTO_REMINDER_TIME` có trong DB nhưng
không nơi nào đọc; nhắc hạn công việc luôn chạy lúc 09:00, không tắt được.

**Cách làm:** một cron chạy **mỗi giờ**; mỗi lần chạy xem tác vụ nào đến giờ theo cấu hình (giờ VN)
và chưa chạy hôm nay thì chạy. Không phải deploy khi đổi giờ. Quyết định "đến giờ chưa" là một hàm
thuần, có unit test (giờ, ngày, chạy lặp, cron trễ).

| Tác vụ | Cấu hình được |
|---|---|
| Nhắc nợ qua email | bật/tắt · giờ gửi · bắt đầu nhắc sau N ngày kể từ ngày bill · nhắc lại mỗi N ngày · tối đa N lần |
| Báo thanh toán chờ duyệt (gửi người ứng tiền) | bật/tắt · giờ gửi |
| Nhắc hạn công việc (trong app) | bật/tắt · giờ · nhắc trước N ngày |

Mỗi tác vụ hiện **lần chạy gần nhất** và kết quả (ví dụ "28/09 09:00 · gửi 12 mail") đọc từ nhật ký.
Tác vụ gửi mail nhắc giới hạn Gmail 500 mail/ngày ngay dưới ô cấu hình.

## X2. Thống kê: 2 tab theo quyền

"Hoạt động" rời trang Thành viên, về **Thống kê** (`/dashboard`), chia 2 tab:

| Tab | Nội dung | Ai thấy |
|---|---|---|
| **Thành viên** | bảng hoạt động toàn CLB hiện có (tham gia, công việc, chi tiêu, xuất CSV) | `members.manage` hoặc `reports.view` (như hiện nay) |
| **Quỹ** | trang Thống kê hiện có (nợ, theo tháng, tuổi nợ, hoàn ứng, theo sự kiện/dự án) | `reports.view` |

Mục "Thống kê" trên menu hiện khi có ít nhất một tab; mở thẳng tab mình được xem.
`/members?tab=activity` chuyển sang `/dashboard?tab=members`. Số liệu của chính mình vẫn ở hồ sơ.

**Theo phạm vi ban** cần bảng ban (Plan U phần 1, đã duyệt, chưa làm). Đề xuất:
- quyền mới **"Xem thống kê ban mình"** (`reports.team`), cấp qua vai trò như mọi quyền;
- người có quyền này thấy tab Thành viên **chỉ gồm người trong các ban mình làm Trưởng/Phó**, và
  quỹ của các sự kiện/dự án ban mình chủ trì;
- quyền vẫn chỉ đến từ vai trò; **ban chỉ giới hạn phạm vi dữ liệu**. Plan U đang ghi "không chỗ nào
  dùng ban để kiểm quyền": sửa thành "ban không cấp quyền, chỉ thu hẹp phạm vi". Có test khoá.

## X3. Trang Thành viên

Danh bạ hiện chỉ là danh sách tên, gen, vai trò (email chỉ người quản lý thấy). Đề xuất đổi thành
**"Cơ cấu CLB"**: Ban chủ nhiệm (Chủ nhiệm, Phó chủ nhiệm, Cố vấn) trên cùng, rồi từng ban với
Trưởng/Phó/Thành viên; mỗi người bấm vào ra hồ sơ; giữ ô tìm và lọc gen/cựu thành viên. Việc này cần
bảng ban (Plan U phần 1); trước khi có ban thì tạm nhóm theo vai trò.

## X4. Nội dung trang vào Cài đặt

Thêm tab **"Nội dung trang"** trong Cài đặt (quyền `site.manage`), bỏ mục riêng trên menu (menu còn
12 mục). `/site-content` và `/noi-dung` chuyển sang `/settings?tab=site`, link cũ vẫn chạy.

## X5. Màn đăng bài làm lại

**Hiện tại:** soạn trong một hộp thoại hẹp (tối đa 768px, 92% chiều cao); "Xem trước" chỉ thay ô
Markdown bằng phần thân bài đã định dạng, không thấy tiêu đề, ảnh bìa, chuyên mục, ngày, tác giả, và
kiểu chữ khác trang tin thật.

**Cách làm:**
- Soạn bài thành **trang riêng** (`/posts/new`, `/posts/:id/edit`) thay cho hộp thoại.
- **Máy tính:** hai cột, bên trái soạn, bên phải **xem trước trực tiếp toàn bộ bài** đúng như người
  đọc thấy (chuyên mục, tiêu đề, ngày, tác giả, ảnh bìa, thân bài, cùng kiểu chữ). Hai bên dùng chung
  một component bài viết tách từ trang tin công khai, nên xem trước luôn khớp trang thật. Nút đổi khung
  xem **Điện thoại / Máy tính**, và khung **Thẻ tin** (bài hiện ở danh sách tin và khi chia sẻ link
  lên Facebook/Zalo).
- **Điện thoại:** hai tab Soạn / Xem trước.
- **Thanh công cụ Markdown:** đậm, nghiêng, tiêu đề, danh sách, trích dẫn, link, chèn ảnh (tải lên
  hoặc thư viện), để không cần nhớ cú pháp.
- **Bản nháp tự lưu trên máy** khi đang soạn, mở lại không mất chữ; thanh nút cố định: Lưu nháp, Đăng.
- Ranh giới an toàn giữ nguyên: Markdown không bật HTML thô, ảnh vẫn qua kiểm tra như hiện nay.

## Anh đã chốt (28/09/2026)

1. **Thống kê thành viên theo chức vụ, không theo quyền mới:** ai cũng xem được thống kê của chính mình
   (tỉ lệ tham gia, đi trễ, hoàn thành task…) trong Thống kê; **Trưởng/Phó ban** thấy toàn bộ thành
   viên trong ban mình; **Ban chủ nhiệm** thấy toàn bộ thành viên CLB. Không thêm quyền `reports.team`.
   Chức vụ trong ban quyết định phạm vi **dữ liệu thống kê** được xem (không cấp quyền thao tác nào);
   nguyên tắc "quyền chỉ đến từ vai trò" vẫn giữ cho mọi thao tác. Trước khi có bảng ban: người có
   `members.manage` hoặc `reports.view` thấy toàn CLB như hiện nay, những người khác thấy của mình.
   Tab Quỹ vẫn theo `reports.view`.
2. **Bỏ trang Thành viên** (không làm "Cơ cấu CLB"). Hồ sơ `/members/:id` vẫn giữ, mở từ bảng thống kê,
   bill, dự án; quản lý thành viên vẫn ở Cài đặt → Thành viên. X3 thay bằng việc bỏ trang.
3. **Màn đăng bài làm theo X5.**
4. **Thứ tự như đề xuất.**

## Thứ tự

1. X4 và X1 (độc lập, làm ngay).
2. X5 (độc lập).
3. X2 phần theo quyền (không cần ban).
4. Plan U phần 1 (bảng ban), rồi X2 phần theo ban.

Mỗi bước: test đơn vị, Playwright trên máy, deploy staging để anh thử, anh duyệt mới lên prod.

# Plan W: Minh chứng nhận nhiều định dạng ảnh

Yêu cầu 28/09/2026: "thường minh chứng sẽ là ảnh (nhiều định dạng ảnh), cần cover
được các định dạng ảnh khác nhau".

## Hiện trạng (đã thử bằng file mẫu)

Chỉ nhận JPEG, PNG, WebP, GIF, PDF (lọc theo MIME khi chọn file). Trình duyệt thu
nhỏ ảnh và chuyển sang WebP trước khi tải lên; server chỉ lưu JPEG/PNG/WebP/GIF/PDF.

| Định dạng | Chrome, Edge (Windows, Android) | Safari (iPhone, Mac) |
|---|---|---|
| JPEG, PNG, WebP, GIF | đọc được | đọc được |
| AVIF, BMP | đọc được, **nhưng đang bị từ chối** | đọc được, **đang bị từ chối** |
| HEIC/HEIF (ảnh iPhone) | **không đọc được** | đọc được, **đang bị từ chối** |
| TIFF (máy scan) | **không đọc được** | đọc được, **đang bị từ chối** |

## Cách làm

1. **Nhận mọi ảnh trình duyệt đọc được.** Lọc theo `image/*` và theo đuôi file
   (Chrome hay để trống MIME của `.heic`). Ô chọn file mở cả thư viện ảnh.
2. **Chuyển đổi ngay khi chọn, không đợi lúc tải lên.** Mọi ảnh được đổi sang WebP
   (JPEG nếu trình duyệt không mã hoá được WebP), ô xem trước hiện ảnh đã chuyển,
   nên HEIC/TIFF trên Chrome cũng xem trước được. Trong lúc đổi, ô hiện vòng xoay.
3. **HEIC trên Chrome/Edge/Firefox:** tải thư viện `heic2any` (MIT, 329 KB gzip)
   **chỉ khi** có người chọn file HEIC trên trình duyệt không tự đọc được. Người
   khác không tải gì thêm. Ngân sách hiệu năng thêm một mục riêng cho chunk này.
4. **TIFF trên Chrome/Edge/Firefox:** `utif` (MIT, 18 KB gzip), cũng chỉ tải khi cần.
5. Ảnh vẫn không đọc được (file hỏng, định dạng lạ) → báo "Không đọc được ảnh <tên>".
6. **Server không đổi**: vẫn chỉ nhận và lưu JPEG/PNG/WebP/GIF/PDF, kiểm tra bằng
   byte. Ranh giới bảo mật giữ nguyên.
7. Cùng hàm xử lý ảnh nên ảnh bài viết (CMS) cũng nhận thêm các định dạng này.

## Rủi ro cần kiểm khi làm

`heic2any` chạy mã biên dịch từ C (emscripten), có thể cần Web Worker hoặc
`eval`, mà CSP hiện chặn. Nếu vướng, em báo lại trước khi nới CSP; phương án dự
phòng là báo người dùng chuyển ảnh sang JPG trên máy đó.

## Kiểm thử

- Unit: nhận diện ảnh theo MIME và theo đuôi file.
- Playwright trên Chrome và WebKit với file mẫu JPEG, PNG, WebP, GIF, AVIF, BMP,
  HEIC, TIFF: xem trước hiện ảnh, tải lên thành công, server lưu WebP; PDF và file
  hỏng xử lý đúng.

## Anh đã chốt (28/09/2026)

- Thêm nút "Chụp" mở thẳng camera trên điện thoại.
- `heic2any` cần `unsafe-eval` (và worker từ `blob:`), CSP chặn đúng. Anh chọn
  **phương án C**: HEIC trên Chrome/Edge báo "đổi sang JPG"; Safari/iPhone đọc
  HEIC bình thường. Không dùng khung cách ly, không nới CSP.

# Plan V: Staging cho thành viên thử, và khoá Tạo bill khi thiếu tài khoản

Yêu cầu 28/09/2026: "hệ thống có bản staging không, t muốn cho user vào test,
không thể test trực tiếp trên prod được" và "disable tính năng đi nếu người
dùng chưa setup đủ thông tin bắt buộc" (bắt buộc nhập đủ số tài khoản mới được
tạo bill).

## Phần 1. Bản staging

Hiện chỉ có production và bản chạy trên máy. **Anh chốt 28/09/2026: code staging
y hệt prod, chỉ khác là mọi mail đều về cùng một địa chỉ.**

| | Production | Staging |
|---|---|---|
| Địa chỉ | hbac.io.vn | **staging.hbac.io.vn** |
| Worker | `hbac` | `hbac-staging` (`[env.staging]` trong `wrangler.toml`), cùng code, cùng cron |
| D1, KV, R2, Durable Object | hiện có | bộ riêng: `hbac-staging`, KV mới, `hbac-media-staging`, DO riêng |
| `AUTH_SECRET`, `CONFIG_ENCRYPTION_KEY` | hiện có | khoá khác |
| Mail | gửi đúng người | **mọi mail về một địa chỉ** (`MAIL_REDIRECT_TO`), tiêu đề ghi người nhận gốc |

- Đổi người nhận nằm ở `sendMail`, chỗ duy nhất mail rời Worker. Trên prod biến
  này không đặt nên không đổi gì. Chốt an toàn: `ENVIRONMENT = "staging"` mà chưa
  đặt `MAIL_REDIRECT_TO` thì không gửi mail nào (chỉ ghi nhật ký), để một lần cấu
  hình thiếu không gửi thư thử tới cả CLB.
- Không cần sửa gì cho Google: code hiện tại đã gửi `noindex` cho mọi địa chỉ
  khác `PUBLIC_ORIGIN`.
- Dữ liệu: `npm run staging:refresh` copy prod sang staging, giữ nguyên cấu hình
  mail của staging và đặt `PUBLIC_APP_URL` về staging (link trong mail không trỏ
  về prod).
- Hệ quả của việc gom mail: mã đăng nhập (OTP) của mọi người thử cũng về địa chỉ
  đó; người giữ hộp thư chuyển mã cho người thử.
- Lệnh mới: `npm run deploy:staging`, `npm run db:migrate:staging`,
  `npm run staging:refresh`.

**Anh cần làm** (bí mật, em không đặt thay):
- `npx wrangler secret put MAIL_REDIRECT_TO --env staging` (địa chỉ nhận mọi mail);
- nhập lại mật khẩu SMTP một lần ở Cài đặt → Email trên staging (mật khẩu trong DB
  prod được mã hoá bằng khoá của prod);
- thêm `staging.hbac.io.vn` vào widget Turnstile "HBAC Hub" (hoặc bỏ trống
  `TURNSTILE_SECRET` trên staging để tắt kiểm tra bot).

Chi phí: vẫn trong gói Free.

## Phần 2. Khoá Tạo bill khi chưa khai đủ tài khoản ngân hàng

"Đủ" là có cả ba: ngân hàng, số tài khoản (đúng luật `sanitizeMemberBank`) và
tên chủ tài khoản. Một hàm thuần `bankComplete(member)` trong contract, dùng
chung cho server và giao diện.

- **Người tạo bill** phải đủ. Chưa đủ thì màn Tạo bill không hiện form, chỉ hiện
  một thẻ "Cần thêm tài khoản ngân hàng để tạo bill" và nút "Cập nhật tài khoản"
  dẫn tới Cài đặt; khai xong quay lại là dùng được ngay.
- **Người ứng tiền** (QR chuyển tiền vào tài khoản của họ) cũng phải đủ: danh
  sách chọn người ứng tiền chỉ hiện người đã đủ. Áp dụng cho cả bill hoàn ứng,
  vì quỹ CLB chuyển trả vào tài khoản người đó.
- **Server** từ chối `createBill` và việc đổi người ứng tiền khi sửa bill nếu
  thiếu, kể cả khi ai đó gọi API trực tiếp.
- Không ảnh hưởng: xem bill, trả nợ, duyệt, bill đã có.

Sau khi import Gen 5: 8 thành viên đang hoạt động chưa đủ tài khoản. Họ vẫn trả
nợ bình thường, chỉ chưa tạo bill hay đứng tên ứng tiền được.

## Kiểm thử

- Unit: `bankComplete` (thiếu từng trường, số sai luật, tài khoản định danh bằng chữ).
- API: tạo bill khi người tạo thiếu, khi người ứng tiền thiếu, khi đổi người ứng
  tiền sang người thiếu; trường hợp đủ vẫn chạy.
- Staging: mail đổi người nhận khi có `MAIL_REDIRECT_TO`, không gửi khi staging
  thiếu nó, prod không đổi gì.
- Playwright: khoá rồi mở Tạo bill sau khi khai tài khoản.

## Thứ tự

Làm phần 2 trước (nhỏ), rồi phần 1, đưa phần 2 lên staging cho anh thử trước khi
lên prod.

---

# Plan U: Dữ liệu cho phân tích BI

> **Trạng thái:** ĐÃ DUYỆT 28/09/2026, đang làm theo thứ tự Phần 0 → 3, mỗi phần một nhánh. Yêu cầu: dữ liệu sinh ra từ hệ thống phải đo được hiệu quả hoạt động
> trong năm theo **từng ban, từng thành viên và toàn CLB**, theo mốc thời gian của năm học; thành viên tự làm báo
> cáo BI (HRM…) bằng **Looker Studio và Power BI**; năm học và các khoảng thời gian do **thành viên tự khai báo**
> để ghép với dữ liệu hệ thống; **mọi thời gian chuẩn hoá về giờ Việt Nam**.

## Hiện trạng (đã rà schema)

Dùng được: điểm danh từng lượt, lịch sử task (`task_activity`), bill và hoàn ứng, gen, lịch sử vai trò có thời điểm,
ai đọc thông báo. Không dùng được hoặc sai theo thời gian:

1. **Ban = vai trò phân quyền**: xếp ai vào ban là cấp luôn quyền của ban; không có chức vụ; sự kiện/dự án không có
   ban phụ trách.
2. **Danh sách mời của sự kiện tính lại theo hiện tại**: ai đổi ban/rời CLB thì tỉ lệ tham gia các sự kiện cũ đổi theo.
3. **Xoá cứng**: xoá sự kiện mất điểm danh, xoá task mất lịch sử, sửa bill xoá phần chia cũ.
4. **Thiếu mốc**: giao task lúc nào, vào/rời dự án lúc nào, sự kiện kéo dài bao lâu.
5. **`system_log` viết cho người đọc** (người làm lưu bằng tên, chi tiết chữ tự do, chỉ admin đọc): không làm nguồn BI.
6. **Múi giờ lẫn lộn**: ~30 cột mốc thời điểm lưu UTC; giờ sự kiện, ngày bill, hạn task, ngày gen lưu giờ VN.

## Phần 0. Hệ thống ghi thời gian theo giờ Việt Nam (anh chốt 28/09/2026)

> **ĐÃ LÊN PRODUCTION** 28/09/2026 (branch `feat/vn-time`, migration `0021`, version `a2922796`). Migration sinh tự động từ schema (27 bảng); thử trên
> bản sao DB benchmark và DB dev: số dòng 30 bảng khớp, mốc UTC cộng đúng 7 giờ (kể cả qua ngày), giờ/ngày vốn là giờ VN
> giữ nguyên, khoá ngoại, toàn vẹn, 32 index và bộ đếm ID đúng. E2E 16/16 (check-in, muộn, thông báo, bill và số ngày
> quá hạn, ngày trả, task, thống kê tháng, nhật ký, cron, giao diện kể cả máy đặt múi giờ khác). Khi làm, sửa thêm:
> số ngày quá hạn nợ, tháng thống kê, lọc sự kiện 60 ngày, ngày đăng bài công khai đều đang tính theo UTC.

Mọi mốc thời gian **lưu trong DB** là giờ Việt Nam, không chỉ khi xuất ra.

- **Phạm vi đo được:** 24 giá trị mặc định `datetime('now')` (UTC) trên ~20 bảng, 21 chỗ trong code ghi hoặc so sánh
  thời gian, 13 chỗ chuyển thời gian ra ngoài theo kiểu UTC (thêm `Z`). Ngày bắt đầu gen đang lấy ngày UTC
  (`date('now')`): từ 0h đến 7h sáng ghi lùi một ngày, cùng loại lỗi ngày bill đã sửa.
- **Định dạng lưu:** `YYYY-MM-DD HH:MM:SS` giờ Việt Nam, cùng kiểu với giờ sự kiện, ngày bill, hạn task đang có. Cả DB
  chỉ còn một múi giờ.
- **Giá trị mặc định:** SQLite không cho sửa mặc định của cột có sẵn, nên một migration **dựng lại ~20 bảng** với mặc
  định `datetime('now', '+7 hours')` (tạo bảng mới, chép dữ liệu, cộng 7 giờ vào các cột mốc cũ, dựng lại index và
  khoá ngoại, đổi tên). Production gần như chưa có dữ liệu nên đây là lúc rẻ nhất; sao lưu D1 và khôi phục thử trước khi chạy.
- **Trong code:** một hằng duy nhất cho "bây giờ theo giờ VN" trong SQL và một hàm duy nhất chuyển ra ISO có
  `+07:00` (thay 13 chỗ thêm `Z`). Các phép so sánh kiểu "trong 20 giờ qua" đổi theo cùng hằng.
- **Không đổi:** những thứ tính bằng số giây/mili giây tuyệt đối (hạn token đăng nhập, mã QR sống 30 giây, hạn KV,
  vé kênh trực tiếp) không phụ thuộc múi giờ nên giữ nguyên.
- **Khoá bằng test:** không còn `datetime('now')` nào thiếu `+7 hours` trong code và migration mới; không còn chỗ nào
  ghép `Z`; mỗi bảng có mốc thời gian đều có mặc định giờ VN; một test đổi giờ hệ thống sang 0h–7h sáng kiểm các ngày
  (bill, trả tiền, gen, quá hạn, nhắc hạn) không bị lùi một ngày.
- **Rủi ro chính:** sót một chỗ còn coi là UTC thì thời gian lệch 7 giờ (quá hạn, nhắc nhở, thống kê theo tháng).
  Giảm bằng các test trên và chạy lại toàn bộ bộ e2e (dựng lại vì bộ cũ nằm trong thư mục tạm đã mất).

## Phần 1. Sửa nền dữ liệu (làm trước: dữ liệu mất hôm nay là mất vĩnh viễn)

- **Ban đã làm ở Plan AL (30/09/2026)**, thay phần thiết kế Ban cũ ở đây: bảng `teams` và `team_members` (một ban mỗi
  người, có ngày vào, ngày rời), **không chức vụ, không đề xuất cấp vai trò**; Ban chỉ để phân loại, quyền chỉ từ vai trò;
  quyền `teams.manage` và `reports.team`; người nhận "Theo ban", "Thêm cả ban" theo Ban, bộ lọc Ban. Phần còn lại của
  Phần 1 dưới đây vẫn chờ làm.
- **Ban phụ trách** cho sự kiện và dự án: một ban chủ trì cộng các ban phối hợp (câu 3).
- **Chụp danh sách mời** (`event_invitees`) khi sự kiện bắt đầu hoặc khi có lượt check-in đầu tiên; sau đó tỉ lệ tham gia
  tính theo danh sách đã chụp, không tính lại.
- **Xoá mềm** (`deleted_at`) cho sự kiện, điểm danh bị huỷ, task, dự án, thông báo thu hồi: giao diện vẫn "xoá" như cũ,
  dữ liệu vẫn còn cho báo cáo. Sửa bill giữ lại bản phần chia cũ.
- **Thêm mốc**: `task_assignees.assigned_at`, `project_members.joined_at` / `left_at`, `events.ends_at` (tuỳ chọn).
- **Bảng hoạt động có cấu trúc** (`activity_events`: ai, làm gì, đối tượng nào, lúc nào) cho các tương tác cần đo:
  đăng nhập, mở tài liệu, mở thông báo. Chỉ ghi id, không ghi nội dung. `system_log` giữ nguyên vai trò nhật ký kiểm toán.

## Phần 2. Kỳ thời gian do thành viên tự khai báo

- Màn **"Kỳ thời gian"**: người có quyền mới `analytics.manage` khai báo các khoảng: **năm học** (ví dụ 2026–2027),
  **học kỳ** (HK1, HK2, hè), **đợt tuyển**, **mùa thi**, **sự kiện lớn**, hoặc **loại tự đặt**. Mỗi khoảng có tên, loại,
  ngày bắt đầu, ngày kết thúc (ngày Việt Nam); các khoảng được chồng lên nhau (một ngày vừa thuộc HK1 vừa thuộc mùa thi).
- Xuất kèm **bảng ngày** (`dim_date`: mỗi ngày một dòng, thứ, tuần, tháng, quý) và **bảng nối ngày–kỳ**
  (`bridge_date_period`: ngày nào thuộc kỳ nào). Looker Studio và Power BI ghép theo **cột ngày**, không cần viết công
  thức so khoảng ngày: chọn kỳ nào là lọc được mọi bảng.

## Phần 3. Xuất dữ liệu cho Looker Studio và Power BI

### Múi giờ

DB đã lưu giờ Việt Nam (Phần 0), nên dữ liệu xuất giữ nguyên: mốc thời điểm dạng `2026-10-01 19:05:00`, kèm cột ngày
`2026-10-01` để ghép với bảng ngày. Không có cột UTC nào trong hệ thống.

### Bộ dữ liệu (dạng bảng sao, ghép bằng khoá)

| Bảng | Một dòng là |
|---|---|
| `dim_member` | Một thành viên: mã, tên (tuỳ mức riêng tư, câu 5), gen vào, trạng thái, ngày vào/rời CLB |
| `dim_team`, `fact_team_membership` | Một ban; một lần một người ở một ban với một chức vụ, từ ngày đến ngày |
| `dim_event`, `fact_attendance` | Một sự kiện (loại, ban chủ trì, giờ bắt đầu); một người được mời vào một sự kiện: có mặt / muộn / vắng, giờ check-in |
| `dim_project`, `fact_task`, `fact_task_status` | Một dự án; một task (tạo, hạn, xong, số lần trả lại, thời gian xử lý); một lần chuyển cột |
| `fact_money` | Chi phí theo sự kiện / dự án / ban / tháng; phần góp và nợ của từng người. **Không có số tài khoản, email** |
| `fact_engagement` | Đăng nhập, đọc thông báo, mở tài liệu theo người và ngày |
| `dim_date`, `dim_period`, `bridge_date_period` | Lịch và các kỳ thời gian ở Phần 2 |

Kèm một **tài liệu "Từ điển chỉ số"** trong mục Tài liệu: định nghĩa thống nhất (tỉ lệ tham gia, đúng hạn, thời gian xử lý,
tỉ lệ ở lại theo gen…) để các ban tính cùng một cách.

### Cách lấy dữ liệu

- **Mỗi đêm (00:30 giờ VN)** cron dựng lại các bảng và ghi thành file CSV vào R2. Khi BI làm mới dữ liệu thì chỉ đọc file,
  không truy vấn D1, không ảnh hưởng app. Nằm trong gói Free.
- **Mỗi người được cấp quyền tự tạo "khoá xuất dữ liệu"** (thu hồi được, lưu dạng băm, ghi nhật ký mỗi lần dùng) và nhận
  đường link CSV cho từng bảng:
  - **Power BI**: nguồn "Web" dán link, làm mới theo lịch trên Power BI Service không cần gateway.
  - **Looker Studio**: không đọc thẳng CSV từ link; dùng Google Sheets làm cầu (`=IMPORTDATA(link)` tự làm mới), rồi Looker
    Studio đọc Sheets. Em viết sẵn hướng dẫn từng bước trong mục Tài liệu.
- Khoá nằm trong URL (Sheets không gửi được header), nên: mỗi khoá chỉ đọc được bộ dữ liệu xuất, không đọc được gì khác;
  hết hạn sau 1 năm học; thu hồi ngay được; rò khoá thì chỉ lộ dữ liệu phân tích, không lộ email, số tài khoản, mật khẩu.
- Route xuất CSV đăng ký tay (không phải JSON) và **không công khai**: không có khoá hợp lệ là 401. Có test khoá điều này.

### Riêng tư (Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân)

- Chỉ xuất dữ liệu cần cho phân tích; không bao giờ xuất email, số điện thoại, số tài khoản, mật khẩu.
- Mức tên thật hay mã ẩn danh theo câu 5. Thông báo cho thành viên biết dữ liệu hoạt động được dùng để đánh giá
  (một đoạn trong Quy chế hoặc lúc đăng nhập lần đầu).

## Kiểm thử

- Unit test: chuyển giờ VN cho mọi cột xuất; bảng nối ngày–kỳ (kỳ chồng nhau, kỳ qua năm, ngày không thuộc kỳ nào);
  danh sách mời đã chụp không đổi khi người ta đổi ban hay rời CLB; xoá mềm không hiện trên giao diện nhưng còn trong dữ liệu xuất.
- E2E: khoá xuất (đúng, sai, thu hồi, hết hạn; không có quyền thì không tạo được); CSV mở được trong Power BI và qua
  `IMPORTDATA` của Google Sheets; không file nào chứa email hay số tài khoản.
- Chạy lại bộ e2e cũ (quyền, sự kiện, dự án, chuyển gen) sau khi tách ban.

## Công sức

- Phần 0 (ghi giờ VN trong DB, dựng lại bảng, sửa code, dựng lại bộ e2e): **~2 ngày**.
- Phần 1 (sửa nền, tách ban): **~4 ngày**.
- Phần 2 (kỳ thời gian): **~1 ngày**.
- Phần 3 (xuất dữ liệu, khoá, hướng dẫn BI, từ điển chỉ số): **~2,5 ngày**.

Nên làm **trước khi CLB dùng thật**: production hiện chỉ có 3 vai trò, 2 tài khoản, chưa có sự kiện hay dự án nên gần như
không phải chuyển dữ liệu.

## Anh đã chốt (28/09/2026)

- Công cụ BI: **Looker Studio và Power BI**.
- Năm học và các khoảng thời gian: **thành viên tự khai báo** để ghép với dữ liệu hệ thống.
- **Mọi thời gian chuẩn hoá về giờ Việt Nam, ngay ở cách lưu trong DB** (hệ thống ghi thẳng theo giờ VN), không chỉ ở lớp xuất.

## Anh đã chốt thêm khi duyệt (28/09/2026)

1. Tách ban theo **phương án C** (ban riêng, có thể kèm vai trò cho các chức vụ lãnh đạo, luôn qua luật chặn vượt quyền).
2. Một người **được ở nhiều ban** cùng lúc.
3. Sự kiện liên ban: **một ban chủ trì cộng các ban phối hợp**.
4. **Chức vụ:** ban thường có **Trưởng ban / Phó ban / Thành viên**; **Ban chủ nhiệm** có **Chủ nhiệm / Phó chủ nhiệm**;
   thêm chức vụ **Cố vấn** của CLB: định hướng và giúp Ban chủ nhiệm ra quyết định, **không trực tiếp tham gia hoạt động**.
   - Quy ước cho Cố vấn: vẫn nhận thông báo (kể cả "cả CLB"), vẫn check-in được nếu đến, được cấp vai trò như mọi người
     (ví dụ đọc tài liệu giới hạn); nhưng **không tính là người được mời phải có mặt** và **không tính vào chỉ số** của
     ban hay của CLB (tỉ lệ tham gia, task, tỉ lệ ở lại), để không kéo lệch số liệu.
   - Cố vấn thường là thành viên các gen trước: đặt một cựu thành viên làm Cố vấn thì tài khoản được mở lại để nhận thông
     báo, nhưng vẫn không tính vào chỉ số.
5. Dữ liệu xuất: **tên thật chỉ cho người có quyền**.
6. Quyền mới **`analytics.manage`**: khai báo kỳ thời gian và tạo khoá xuất dữ liệu.
7. **Trưởng ban tự thêm/bớt người** trong ban mình (không đổi chức vụ lãnh đạo, không cấp vai trò).
---

# Plan T: Điểm danh QR hiện tên tức thì trên màn chiếu

> **Trạng thái:** ĐÃ LÀM 28/09/2026 (branch `feat/checkin-live`), chưa deploy. Chỉ cải thiện hệ thống, người dùng thao tác như cũ.
>
> **Benchmark** (Worker local, 311 tài khoản, màn chiếu là trình duyệt thật), 45/45 đạt:
> - Từ lúc server ghi xong → tên hiện: **trung vị 2 ms, p95 12 ms** (cách cũ: trung vị 3,3 s, p95 5 s).
> - 50 / 100 / 250 người quét cùng lúc: nhận đủ, không trùng, số đếm đúng; tên hiện sau khi ghi xong p95 6 / 25 / 26 ms.
> - Bấm 2 lần cùng lúc, quét lại, 3 màn chiếu cùng sự kiện, 2 sự kiện song song, check-in hộ và huỷ: đúng.
> - Đóng 1 trong các màn chiếu: màn còn lại đổi sang mã mới sau 82 ms (thêm tin `refresh`, tìm ra khi benchmark).
> - Mất mạng: phát hiện sau ~12 s, có mạng lại thì người quét lúc mất mạng hiện sau 0,2 s, kênh nối lại sau 0,7 s.
> - Vé thiếu, giả, của sự kiện khác: 401; thành viên thường không lấy được vé. Safari (WebKit) máy tính và iPhone: chạy, không vướng CSP.
> - Thời gian server trả lời điện thoại ở local (0,2 đến 3 s) là độ trễ ghi của D1 giả lập, như nhau dù bật hay tắt kênh. Yêu cầu: "Mã QR sau khi quét điểm danh mất vài s mới hiển thị
> người lên… có phương án cải thiện hiệu suất nào khả thi không". Anh chọn phương án B (đẩy tức thì).

## Hiện tại

Màn chiếu gọi `presentEvent` 5 giây một lần: vừa giữ mã QR sống, vừa lấy lại toàn bộ danh sách đã
check-in (tối đa 200). Người quét xong phải chờ tới lượt hỏi kế tiếp: **0 đến 5 giây, trung bình ~2,5 giây**.
Lượt check-in trên server chỉ mất vài trăm mili giây.

## Cách làm

Một **Durable Object** (`EventLive`, mỗi sự kiện một phiên bản) giữ kết nối **WebSocket** với màn chiếu.
Mỗi lần có người check-in, server báo cho nó và nó đẩy tên xuống màn chiếu ngay.

```
Điện thoại ──checkIn──▶ Worker ──ghi D1──▶ trả "Check-in thành công"
                           └─(sau khi trả lời, không chặn)─▶ EventLive(sự kiện 12) ──WebSocket──▶ Màn chiếu
```

- **Tên hiện sau dưới 0,5 giây** kể từ lúc bấm Check-in.
- Đẩy đi **sau khi** check-in đã ghi xong và **không bao giờ làm lỗi check-in**: nếu Durable Object hỏng
  thì người quét vẫn check-in thành công, tên chỉ hiện chậm như bây giờ (cùng nguyên tắc với thông báo trong app).
- Check-in hộ và huỷ check-in trên trang sự kiện cũng đẩy xuống màn chiếu.
- Dùng **Hibernation API**: giữa các lần có người quét, Durable Object "ngủ" và không tính thời gian chạy.

### Giữ lại cơ chế hỏi định kỳ làm lưới an toàn

- Màn chiếu vẫn gọi `presentEvent` để giữ mã QR sống, nhưng thưa hơn khi WebSocket đang nối: **15 giây**
  thay vì 5 (mã chết sau 30 giây không có tín hiệu, giữ nguyên). Mỗi lần gọi vẫn đối chiếu lại cả danh sách,
  nên nếu có tin bị lỡ thì tối đa 15 giây là tự khớp.
- WebSocket rớt (Wi-Fi hội trường chập chờn, máy chiếu ngủ): tự nối lại, chờ tăng dần 1, 2, 4… tối đa 30 giây.
  Trong lúc mất kết nối, quay về hỏi 5 giây một lần như hiện nay: tệ nhất cũng bằng bây giờ.
- Một chấm nhỏ ở góc màn chiếu: xanh là đang nhận trực tiếp, xám là đang dùng cách hỏi định kỳ.

### Bảo mật

- WebSocket từ trình duyệt không gửi được header `Authorization`, và em không đưa token đăng nhập vào URL
  (URL nằm trong log). Thay vào đó `presentEvent` trả kèm một **vé** (`liveTicket`): ký HMAC bằng
  `AUTH_SECRET`, chỉ ghi số sự kiện và hạn 2 phút, chỉ cấp cho người có quyền `events.manage`.
  Màn chiếu mở `wss://…/api/live/events/12?ticket=…`; Worker kiểm vé rồi mới chuyển kết nối cho Durable Object.
  Vé chỉ dùng để **nghe** tên người check-in của đúng sự kiện đó, không làm được gì khác.
- Tin đẩy xuống chỉ có **tên, giờ check-in, muộn hay không**: đúng những gì màn chiếu đang hiện, không email,
  không số tài khoản.
- Route WebSocket đăng ký tay giống `/api/public/media/*` (nó không phải JSON nên không nằm trong contract),
  nhưng **không công khai**: không có vé hợp lệ là 401. Thêm test khẳng định điều đó.

## Kỹ thuật

- `api/src/live/event-live.ts`: class `EventLive` (Durable Object, lưu trữ SQLite, bắt buộc với gói Free),
  nhận `POST /push` từ Worker và phát cho mọi màn chiếu của sự kiện đó.
- `api/wrangler.toml`: binding `EVENT_LIVE` và khối `[[migrations]]` `new_sqlite_classes = ["EventLive"]`.
- `api/src/lib/live-ticket.ts`: ký và kiểm vé (hàm thuần, có unit test: đúng, sai chữ ký, hết hạn, sai sự kiện).
- `domain/club-events.ts`: `checkIn` và `setAttendance` gọi đẩy qua `ctx.waitUntil`, bọc try/catch.
- `PresentPage.tsx`: mở WebSocket, thêm tên mới vào đầu danh sách (bỏ trùng theo người), chấm trạng thái,
  tự nối lại, đổi nhịp hỏi 5 ↔ 15 giây.
- CSP hiện là `connect-src 'self'`. Chrome và Firefox coi `wss://` cùng tên miền là `'self'`, còn Safari cũ
  thì không chắc. Em sẽ kiểm trên Safari/iPhone; nếu cần thì thêm đúng `wss://hbac.io.vn` và
  `wss://hbac.ndlxiv.workers.dev` vào CSP.

## Chi phí (gói Free)

Durable Object gói Free: 100.000 request/ngày. Mỗi lượt check-in là 1 request tới Durable Object, mỗi màn chiếu
mở là thêm vài request. Một buổi 300 người dùng chưa tới 1% hạn mức. Nhịp hỏi định kỳ thưa đi (15 giây thay vì 5),
nên số request tới Worker và số lần ghi D1 của màn chiếu còn **giảm** khoảng 3 lần so với bây giờ.

## Kiểm thử

- Unit test: vé (đúng, sai chữ ký, hết hạn, sai sự kiện), định dạng tin đẩy.
- Playwright: màn chiếu mở, điện thoại check-in, **đo thời gian** từ lúc bấm tới lúc tên hiện (mục tiêu dưới 0,5 giây).
- Tải: 300 người check-in cùng lúc, màn chiếu nhận đủ 300 tên, không trùng, không mất.
- Rớt mạng: cắt WebSocket giữa chừng, kiểm tra tự nối lại và danh sách tự khớp sau khi nối.
- Không có vé hoặc vé giả thì 401; người không có `events.manage` không lấy được vé.
- Kiểm tra trên iPhone Safari (màn chiếu hay dùng laptop, nhưng vẫn phải chạy trên điện thoại).

## Triển khai và quay lui

- Deploy đầu tiên tạo class `EventLive` (không cần migration D1).
- Nếu có sự cố: tắt đẩy bằng một cấu hình trong `system_config` (`LIVE_CHECKIN_ENABLED`), không cần deploy.
  Màn chiếu tự quay về hỏi 5 giây một lần như hiện nay.

**Công sức: khoảng 1,5 đến 2 ngày.**

## Anh đã chốt (28/09/2026)

1. **Chỉ cải thiện hệ thống**: không làm phương án C, giữ nút "Check-in" trên điện thoại. Người quét và người
   trình chiếu thao tác y như cũ.
2. Không thêm tiếng khi có người mới; tên vẫn trượt vào đầu danh sách như hiện tại.

---

# Plan S: Trang Tài liệu (quy trình, biểu mẫu, hướng dẫn)

> **Trạng thái:** ĐÃ LÀM 28/09/2026 (branch `feat/docs`, migration `0020`). Yêu cầu 28/09/2026: "Trang docs là nơi tập hợp các biểu mẫu và quy trình
> của CLB (VD: quy trình mượn phòng…), tập hợp các bài viết hoặc hướng dẫn chung để thành viên xem và
> thực hiện nhanh theo hướng dẫn, đầy đủ CRUD, RBAC quyền sửa…"

## Là gì

Mục **Tài liệu** (`/docs`) trong khu thành viên, **không công khai**: thành viên mở ra là tìm được
"Quy trình mượn phòng", "Mẫu đề xuất kinh phí", "Hướng dẫn tạo bill"… và làm theo ngay.

Tách hẳn khỏi **Bài viết** (tin tức công khai trên trang chủ): bảng riêng, đường dẫn riêng, không vào
sitemap. Nhờ vậy quy tắc public-surface giữ nguyên, trang công khai vẫn chỉ đọc `posts` và `site_content`.

## Xem

- **Danh sách**:
  - Ô tìm kiếm không dấu (tìm trong tiêu đề, tóm tắt và nội dung).
  - Lọc theo nhóm: **Quy trình / Biểu mẫu / Hướng dẫn / Quy định / Khác**.
  - Tài liệu **ghim** lên đầu. Mỗi dòng có tiêu đề, tóm tắt một dòng, nhóm, "cập nhật 3 ngày trước".
- **Trang tài liệu**:
  - Nội dung viết bằng Markdown (tiêu đề, danh sách bước, bảng, checklist), dùng lại bộ hiển thị của Bài
    viết, chỉ tải khi mở.
  - Có **mục lục** tự tạo từ các tiêu đề.
  - Khối **Biểu mẫu và link** (Google Form, Docs, Sheet, Drive) có icon theo loại, dùng lại cách nhận
    diện link của Công việc.
  - Dòng "Cập nhật lần cuối ngày … bởi …" và nút **Sao chép link** để gửi nhanh qua Messenger.
- Tìm nhanh từ trang khác: link `/docs/quy-trinh-muon-phong` dễ nhớ (tự tạo từ tiêu đề).

## Thêm, sửa, xoá

- Soạn trong một trang: tiêu đề, nhóm, tóm tắt, nội dung Markdown có xem trước, danh sách link biểu mẫu
  (https), ghim hay không, **ai được sửa**.
- Xoá có hỏi xác nhận. Lưu người tạo, người sửa cuối và thời điểm. Lịch sử phiên bản chưa làm (xem câu 4).

## Phân quyền

- Quyền mới **`docs.manage`** ("Quản lý tài liệu"): tạo tài liệu, sửa và xoá mọi tài liệu. Quản trị viên
  có sẵn quyền này.
- Mỗi tài liệu chọn thêm **vai trò được sửa** (ví dụ "Quy trình mượn phòng" cho Ban Nhân sự sửa), để các
  ban tự cập nhật quy trình của mình mà không cần quyền toàn bộ.
- Luật chặn vượt quyền như vai trò hiện nay: chỉ gán được vai trò mà mình đang có đủ quyền.
- Người xem: mọi thành viên đang sinh hoạt. Có thể giới hạn một tài liệu cho vài vai trò (ví dụ "Quy trình
  quyết toán" chỉ cho Thủ quỹ, Ban điều hành); người khác không thấy tài liệu đó trong danh sách, mở link
  trực tiếp thì báo không tìm thấy.

## Kỹ thuật

- Migration mới:
  - Bảng `docs`: slug, tiêu đề, nhóm, tóm tắt, nội dung, links JSON, ghim, người tạo, người sửa cuối, thời
    điểm.
  - 2 bảng nhỏ `doc_editor_roles` và `doc_reader_roles`.
- 5 action: `listDocs`, `getDoc`, `createDoc`, `updateDoc`, `deleteDoc` (auth `session`; quyền sửa theo
  từng tài liệu kiểm ở server, như dự án của Công việc).
- Nội dung chỉ hiển thị như Markdown đã tắt HTML thô (giống Bài viết), link chỉ nhận https.
- Menu: mục **Tài liệu** (icon quyển sách) đặt sau Thành viên; trên điện thoại nằm trong menu ☰.
- Unit test cho luật quyền đọc và sửa; Playwright: tạo, sửa, xoá, người không có quyền chỉ đọc, tài liệu
  giới hạn vai trò bị ẩn, iPhone, giao diện tối.
- **Công sức: khoảng 2 đến 2,5 ngày.**

## Anh đã chốt (28/09/2026)

1. Sửa: **`docs.manage` sửa mọi tài liệu, và gán thêm vai trò được sửa cho từng tài liệu**.
2. **Có giới hạn người đọc** theo vai trò cho từng tài liệu (mặc định mọi thành viên đọc được).
3. Biểu mẫu là **link** Google Form, Docs, Drive; không tải file lên.
4. Lịch sử phiên bản **làm sau**.

---

# Plan R: Hoàn ứng cho CLB, và thống kê hoạt động thành viên

> **Trạng thái:** ĐÃ LÀM 28/09/2026 (phần 1 `feat/reimburse` migration `0018`, phần 2 `feat/member-stats` migration `0019`). Yêu cầu 28/09/2026: "thành viên ứng tiền cá nhân để đi mua đồ cho các sự
> kiện của CLB, sau đó cần được hoàn lại khoản đó kèm minh chứng mua đồ nếu có (bill…). Core vẫn là chia
> tiền, tích hợp vào luôn thì càng tốt. Thống kê cho thành viên về hiệu suất hoạt động ở CLB: các khoản
> chi, công việc hoàn thành, tỉ lệ tham gia, họp…"

## Phần 1. Hoàn ứng cho CLB

### Tình huống

An ứng 450.000 đ mua băng rôn cho HBAAC. Hiện chỉ làm được "bill chia cho các thành viên", không có
cách nói "CLB nợ An" và không có chỗ đính kèm hoá đơn.

### Cách làm: nằm ngay trong Tạo bill

Màn Tạo bill thêm lựa chọn **Ai trả lại**:

- **Các thành viên** (như hiện nay): chia đều hoặc tuỳ chỉnh.
- **Quỹ CLB** (hoàn ứng): không chia cho ai; CLB nợ người ứng toàn bộ số tiền.

Cả hai loại đều **đính kèm được minh chứng** (không bắt buộc) và **gắn được với một sự kiện hoặc dự án**
(ví dụ "HBAAC 2026") để sau này thống kê chi phí theo sự kiện.

### Luồng hoàn ứng

1. An tạo "Hoàn ứng": số tiền, nội dung, ngày, sự kiện hoặc dự án (tuỳ chọn), ảnh hoá đơn (tuỳ chọn).
2. Người có quyền duyệt bill xem minh chứng rồi **duyệt** hoặc **từ chối kèm lý do** (luồng duyệt như bill
   hiện nay).
3. Sau khi duyệt, khoản này nằm trong mục **"Quỹ CLB cần hoàn"** ở trang Duyệt của Thủ quỹ, có sẵn **mã QR
   chuyển khoản tới tài khoản của An** (dùng cách tạo QR có sẵn).
4. Thủ quỹ chuyển tiền rồi bấm **"Đã hoàn"**. An nhận thông báo; khoản chuyển sang Hoàn tất.

Mỗi bước có thông báo trong app, như bill thường. Luật an toàn cũ giữ nguyên: sửa số tiền sau khi duyệt
thì phải duyệt lại; cựu thành viên không tạo được.

### Minh chứng (hoá đơn, ảnh chụp, hoá đơn điện tử PDF)

- Tối đa 5 file mỗi bill. Ảnh được thu nhỏ trong trình duyệt trước khi tải lên (như ảnh bài viết); PDF
  tối đa 5 MB. Server kiểm tra đúng loại file bằng nội dung, không tin đuôi file.
- **Riêng tư**: lưu trong R2 ở vùng riêng (`receipt/…`), **không** qua đường dẫn ảnh công khai của trang
  tin tức. Chỉ người tạo, người trong bill và người có quyền duyệt mở xem được; mọi lượt xem đều phải đăng
  nhập. (Quy tắc public-surface giữ nguyên: đường dẫn công khai chỉ phục vụ ảnh bài viết.)
- Xem ngay trong chi tiết bill: ảnh thu nhỏ, bấm để phóng to; PDF mở tab mới.

### Kỹ thuật

- Migration mới:
  - `bills` thêm `kind` (`split` hoặc `reimburse`) và `event_id`, `project_id` (tuỳ chọn).
  - Bảng mới `bill_attachments` (bill, khoá R2, loại, dung lượng, tên, người tải, thời điểm).
- Hoàn ứng dùng lại trạng thái bill có sẵn (chờ duyệt → đã duyệt, chờ hoàn → hoàn tất / từ chối / huỷ);
  không có dòng chia tiền nên mọi truy vấn công nợ giữa thành viên không bị ảnh hưởng.
- 2 đến 3 action mới (tải minh chứng, xem minh chứng, đánh dấu đã hoàn) và 3 loại thông báo mới.
- Trang Thống kê (người có `reports.view`) thêm: tổng CLB đã hoàn và đang nợ hoàn, **chi phí theo sự
  kiện hoặc dự án**.
- **Công sức: khoảng 3 ngày.**

## Phần 2. Thống kê hoạt động của thành viên

### Ai xem gì

- **Mỗi thành viên** có trang **"Hoạt động của tôi"** (tab mới trong hồ sơ cá nhân).
- **Người quản lý** (`members.manage` hoặc `reports.view`) xem được của từng người, và có **bảng tổng hợp
  cả CLB** (sắp xếp theo từng chỉ số, xuất CSV).

### Chỉ số (lọc theo gen, mặc định gen hiện tại; hoặc 3 tháng, 6 tháng gần nhất)

| Nhóm | Chỉ số |
|---|---|
| Tham gia | Số sự kiện được mời, có mặt, muộn, vắng, **tỉ lệ có mặt**; tách riêng **họp** |
| Công việc | Được giao, hoàn thành, **tỉ lệ đúng hạn**, đang làm, quá hạn, số dự án tham gia |
| Chi tiêu | Phần mình đã trả trong các bill chung, tiền đã ứng cho người khác, tiền đã ứng cho CLB và đã được hoàn, còn nợ, số ngày trả nợ trung bình |

- Thẻ số lớn cho từng nhóm và biểu đồ theo tháng (dùng thư viện biểu đồ trang Thống kê đang dùng, chỉ
  tải khi mở trang).
- Tính từ dữ liệu sẵn có (điểm danh, task, bill): **không thêm bảng**. Một lần gọi gom khoảng 6 truy vấn
  tổng hợp, rất nhẹ với quy mô CLB.
- Để tách **họp** khỏi sự kiện khác, sự kiện cần thêm **loại** (Họp / Sự kiện / Khác), chọn khi tạo sự
  kiện. Sự kiện cũ mặc định là "Sự kiện".
- **Công sức: khoảng 2 đến 3 ngày.**

## Thứ tự đề xuất

Phần 1 trước (liên quan tiền, cần sớm), rồi Phần 2 (dùng luôn dữ liệu hoàn ứng và gắn sự kiện của Phần 1).
Mỗi phần test bằng Playwright (máy tính, điện thoại, sáng, tối) và có unit test cho phần tính toán.

## Anh đã chốt (28/09/2026)

1. Hoàn ứng do **Quỹ CLB trả qua Thủ quỹ**.
2. Minh chứng **tuỳ chọn**.
3. Thống kê của một người: **người đó và ban quản lý** xem (`members.manage` hoặc `reports.view`).
4. **Thêm loại sự kiện** (Họp / Sự kiện / Khác).

---

# Plan Q: Đồng nhất UI và làm lại màn Tạo bill

> **Trạng thái:** ĐÃ LÀM 28/09/2026 (A rồi B; checkbox vẽ lại bằng CSS). Ô nhập giữ cao ~42px như màn Thành viên anh đã duyệt; nút 44px. Yêu cầu 28/09/2026: "kiểm tra UI component của các tab đã đồng nhất theo 1
> format chưa, nhất là phần tạo bill làm sao để nó đẹp, thân thiện và dễ sử dụng nhưng vẫn nhẹ nhàng
> nhất", kèm "các size của checkbox", "size và font", "các menu dropdown".

## Kết quả rà (28/09/2026)

Chưa đồng nhất. Mỗi màn tự khai báo style riêng:

| Thành phần | Hiện trạng |
|---|---|
| Ô nhập | 15 bản khai báo, **10 kiểu khác nhau**: nền trắng hoặc xám nhạt, cao `py-2` hoặc `py-2.5`, có hoặc không viền sáng khi bấm vào |
| Nhãn ô nhập | 2 kiểu: chữ vừa màu xám nhạt, và chữ đậm hơn màu xám đậm |
| Nút chính | ít nhất 6 kích thước: `py-2`, `py-2.5`, `py-4`, `h-10`, `h-11`, chữ `text-xs` hoặc `text-sm` |
| Checkbox | cùng cỡ 16px nhưng **không theo màu HBAC**: dự án không có plugin `@tailwindcss/forms` nên class màu trên checkbox vô tác dụng, checkbox hiện kiểu mặc định của máy (xanh của Apple, xám trên Windows); ở giao diện tối ô chưa chọn có màu nâu xám lạc tông. 16px cũng nhỏ khi bấm trên điện thoại |
| Dropdown gốc (`<select>`) | 10 chỗ, đã cùng mũi tên (quy tắc chung trong CSS), nhưng cao và nền theo ô nhập của từng màn nên cũng lệch nhau |
| Dropdown tự làm | chọn dự án, menu ☰, gợi ý nhập, tooltip: bo góc, bóng đổ và khoảng đệm mỗi nơi một kiểu (`p-2`/`p-3`, `shadow-lg`/`shadow-xl`/`shadow-2xl`) |
| Khung (card) | chủ yếu `rounded-2xl border shadow-sm`, nhưng đệm `p-3`, `p-4`, `p-5` lẫn lộn |
| Tiêu đề trang | đã đồng nhất (11 trang cùng một kiểu) |

## A. Bộ style dùng chung

- Một file `components/ui/styles.ts` giữ các class chuẩn; mọi màn dùng lại thay vì tự khai báo:
  - **Ô nhập, select**: cao 44px, bo `rounded-xl`, viền `slate-200`, nền trắng (tối: `navy-900`), chữ 14px
    (16px trên điện thoại như quy tắc sẵn có), viền và vòng sáng màu brand khi bấm vào.
  - **Nhãn**: 12px, đậm vừa, `slate-600` (tối: `slate-300`), cách ô 4px.
  - **Nút**: một chiều cao 44px cho nút thường, 36px cho nút nhỏ; chữ 14px đậm; 4 loại: chính (brand),
    phụ (xám), nguy hiểm (đỏ), icon.
  - **Khung**: `rounded-2xl`, đệm 16px trên điện thoại, 20px từ tablet.
  - **Dropdown tự làm**: bo `rounded-2xl`, viền mảnh, `shadow-xl`, đệm 6px; mỗi dòng cao 40px, chữ 14px,
    bo `rounded-lg`, nền sáng khi rê chuột hoặc chọn bằng phím.
- **Checkbox và radio**: vẽ lại bằng CSS (không thêm thư viện): 18px, bo 5px, viền `slate-300`; khi chọn
  nền brand, dấu tích trắng; giao diện tối có màu riêng; vùng bấm tính cả dòng chữ bên cạnh. Giống nhau
  trên mọi máy.
- Thay dần ở khoảng 20 file; không đổi bố cục, chỉ đổi cỡ và kiểu cho khớp.
- Kiểm chứng: chạy lại bộ quét 28 màn × 6 cỡ màn hình, chụp so sánh trước và sau.
- **Công sức: khoảng 1 ngày.**

## B. Màn Tạo bill

Vấn đề hiện tại:
- Trên điện thoại nút "Xác nhận tạo Bill" nằm **trước** phần chọn người chia: dễ bấm tạo khi chưa chọn ai.
- Không thấy mỗi người phải trả bao nhiêu cho tới khi tạo xong.
- Danh sách thành viên cuộn bên trong khung (cuộn lồng cuộn), bị cắt ở dưới.
- Tiêu đề "Tạo khoản chi" khác tên menu "Tạo bill"; ô tìm thành viên chữ nhỏ hơn các ô khác.

Đề xuất (vẫn một trang, không thêm bước, không thêm thư viện):
1. **Khoản chi**: Nội dung, **Số tiền** to và rõ (tự thêm dấu chấm hàng nghìn khi gõ, "đ" cố định bên
   phải), Ngày, Người ứng tiền.
2. **Chia cho ai**: ô tìm, "Chọn tất cả / Bỏ chọn", mỗi người một dòng có avatar chữ cái và checkbox;
   người đã chọn hiện **số tiền của họ ngay bên cạnh** ("30.000 đ"). Chế độ "Tuỳ chỉnh" hiện ô nhập tiền
   cho từng người và dòng "còn thiếu / thừa X đ" cập nhật khi gõ. Danh sách cuộn theo trang, không cuộn
   lồng.
3. **Thanh tóm tắt dính đáy** (trên điện thoại nằm trên thanh menu dưới): "4 người · mỗi người 30.000 đ"
   và nút **Tạo bill**. Nút mờ kèm lý do ngắn khi còn thiếu ("Chọn người chia", "Nhập số tiền"). Tuỳ
   chọn gửi email thành công tắc nhỏ ngay đó.
- Máy tính: 2 cột (trái Khoản chi, phải Chia cho ai), thanh tóm tắt dưới cùng hai cột.
- Giữ nguyên API và luật chia tiền (phần dư cho người đầu; tổng luôn khớp).
- **Công sức: khoảng 1 ngày.**

## Cần anh chốt

1. Làm **A rồi B** (đề xuất: B dùng luôn bộ style mới), hay chỉ B trước?
2. Checkbox **vẽ lại bằng CSS** (đề xuất, giống nhau mọi máy), hay chỉ đổi màu checkbox mặc định của máy
   (nhanh hơn, nhưng mỗi hệ điều hành vẫn một kiểu)?

---

# Plan P: Bình luận trong task

> **Trạng thái:** TẠM DỪNG (27/09/2026, chưa cần). Yêu cầu 27/09/2026: "1 tab là xem lịch sử xử lý của task đó, ai chuyển, ai
> đánh dấu gì. Các tin nhắn gần nhau về thời gian thì hiện tên người 1 lần thôi. Có thể tag tên các
> thành viên (phân tích khả thi và effort)".

## Hiện tại

Một danh sách "Hoạt động" trộn cả bình luận lẫn sự kiện (tạo task, chuyển cột kèm ghi chú, sửa chi
tiết). Mỗi bình luận đều lặp lại avatar, tên và giờ. Dữ liệu đã đủ cho cả hai tab: bảng `task_activity`
ghi `kind` (created, comment, status, edit), người làm, cột cũ, cột mới, ghi chú và thời điểm.

## 1. Hai tab: Bình luận / Lịch sử

- **Bình luận (n)**, mở mặc định: chỉ các bình luận, ô viết ở dưới như bây giờ.
- **Lịch sử (n)**: mọi thay đổi theo thời gian, mỗi dòng một câu có icon:
  - "An tạo task" · "An giao cho Bình, Cường"
  - "Bình chuyển Cần làm → Đang làm" · "Bình nộp, chờ duyệt: 'Đã xong phần poster'"
  - "An trả lại: 'Sửa màu nền'" · "An duyệt, Hoàn thành" · "An mở lại"
  - "An sửa hạn chót 05/10 → 08/10" · "An đổi ưu tiên Vừa → Cao" · "An bỏ giao: Cường"
- Để có "cũ → mới" cho hạn chót và ưu tiên, dòng lịch sử "sửa" ghi thêm giá trị cũ và mới (hiện chỉ
  ghi "Sửa hạn chót"). Chỉ đổi chữ ghi vào `body`, không đổi bảng, không migration.
- Kỹ thuật: chỉ phía giao diện và một chỗ nhỏ ở `task-rules.ts` (`editSummary`). Không thêm request:
  cả hai tab dùng chung dữ liệu `getTask` đang có.
- **Công sức: khoảng nửa ngày**, kèm unit test cho câu chữ lịch sử.

## 2. Gộp bình luận liên tiếp

- Cùng một người, cách nhau **dưới 5 phút**, và không có sự kiện nào xen giữa: chỉ hiện avatar và tên
  một lần, các tin sau xếp ngay bên dưới (như Messenger, Slack). Giờ hiện ở tin đầu nhóm; các tin sau
  hiện giờ nhỏ khi rê chuột hoặc bấm giữ.
- Qua ngày mới thì có dòng phân cách "Hôm nay", "Hôm qua", "05/10".
- Kỹ thuật: một hàm thuần `groupComments()` cạnh màn hình, có unit test.
- **Công sức: khoảng 2 đến 3 giờ.**

## 3. Nhắc tên thành viên (@)

**Khả thi: có**, không cần thêm bảng hay migration.

- Gõ `@` trong ô bình luận: hiện danh sách **thành viên của dự án** (tìm không dấu, "@cuong" ra
  "Lê Minh Cường"), chọn bằng chuột, chạm hoặc phím mũi tên và Enter. Danh sách nằm ngay trên ô viết,
  nên dùng tốt trên điện thoại (không phải tính vị trí con trỏ).
- Lưu trong nội dung dưới dạng mã `<@12>` (id thành viên), hiển thị thành tên in đậm màu brand. Đổi tên
  thì bình luận cũ hiện tên mới; người đã rời CLB hiện tên nhưng không bấm được.
- **Server**: đọc các mã `<@id>` trong bình luận, chỉ giữ người **đang là thành viên dự án và đang sinh
  hoạt**, tối đa 20 người mỗi bình luận. Người được nhắc nhận thông báo riêng **"An nhắc đến bạn:
  Poster vòng 1"** (loại mới `TASK_MENTION`), thay cho thông báo "bình luận" chung để không bị hai
  thông báo cho cùng một tin. Người không được nhắc vẫn nhận thông báo như hiện nay.
- An toàn: nội dung vẫn hiển thị dạng chữ (không HTML); mã nhắc tên không hợp lệ hoặc của người ngoài
  dự án hiện như chữ thường và không gửi thông báo.
- Gõ tiếng Việt (Telex, VNI): danh sách gợi ý đọc theo nội dung ô viết, không theo phím bấm, nên không
  vướng bộ gõ. Enter khi đang mở gợi ý thì chọn người, không gửi tin.
- **Công sức: khoảng 1,5 đến 2 ngày** (server nửa ngày: đọc mã, kiểm tra, thông báo, test; giao diện 1
  đến 1,5 ngày: gợi ý khi gõ, bàn phím, điện thoại, hiển thị). Phần khó nhất là ô gợi ý trên điện thoại,
  đã tránh bằng cách đặt danh sách cố định trên ô viết.
- Chi phí Cloudflare: không đáng kể (không thêm request khi đọc; mỗi bình luận có nhắc tên thêm 1 câu
  lệnh ghi thông báo).

## Tổng

| Phần | Công sức | Đụng tới |
|---|---|---|
| 1. Tab Bình luận / Lịch sử | ~0,5 ngày | giao diện, câu chữ lịch sử |
| 2. Gộp tin liên tiếp | ~0,25 ngày | giao diện |
| 3. Nhắc tên @ | ~1,5 đến 2 ngày | giao diện, server, 1 loại thông báo mới |

Làm theo thứ tự 1 → 2 → 3, mỗi phần test riêng (Playwright ở laptop và iPhone).

## Cần anh chốt

1. **Ghi chú khi nộp hoặc trả lại task** ("Sửa màu nền") nằm ở tab nào: chỉ Lịch sử, hay **cả hai**
   (hiện thành một dòng nhỏ trong Bình luận để cuộc trao đổi đủ ý, đề xuất)?
2. **Nhắc tên được ai**: chỉ thành viên dự án (đề xuất, vì người ngoài dự án chỉ xem được), hay mọi
   thành viên CLB?
3. **Làm cả 3 phần**, hay làm 1 và 2 trước rồi tính phần nhắc tên sau?

---

# Plan O: Nhiều dự án (ban theo năm + sự kiện liên ban)

> **Trạng thái:** ĐÃ LÀM 27/09/2026 (branch `feat/project-archive`, migration `0016`). Yêu cầu 27/09/2026: "Khi có nhiều prj thì sao... có 1 prj chung
> coi là các task mặc định từng ban (tồn tại từ đầu năm đến cuối năm của từng ban). Trong
> năm có các sự kiện và công việc chung kết hợp nhiều ban (HBAAC, Workshop, Prj chung...)".

## Vấn đề với Plan M

Dự án là một hàng nút ngang. Mỗi năm có khoảng 5 dự án ban cộng vài sự kiện, cộng dồn qua
các năm thành hàng chục dự án: hàng nút phải cuộn, không phân biệt ban với sự kiện, dự án
đã xong vẫn nằm đó.

## Đề xuất

**1. Hai loại dự án** (chọn khi tạo):

| | Dự án ban | Sự kiện / dự án chung |
|---|---|---|
| Ví dụ | Ban Truyền thông 2026 | HBAAC 2026, Workshop Power BI |
| Thời gian | Cả năm (gắn với gen hiện tại) | Có ngày bắt đầu, kết thúc (tuỳ chọn) |
| Thành viên | Người trong ban | Người từ nhiều ban |

**2. Lưu trữ thay vì xoá:** sự kiện xong, hoặc hết năm, thì quản lý bấm **"Lưu trữ"**. Dự án
lưu trữ biến khỏi danh sách chính, chỉ còn đọc, vẫn xem lại được ở mục "Đã lưu trữ" (không
mất task, bình luận). Mở lại được nếu cần. Sự kiện đã qua ngày kết thúc sẽ có gợi ý lưu trữ.

**3. Trang Công việc mở vào "Tổng quan dự án"** thay cho hàng nút:

```
Việc của tôi (5)                               [+ Dự án mới]

DỰ ÁN BAN · Gen 8
 ┌ Ban Truyền thông ──┐ ┌ Ban Sự kiện ───────┐ ┌ Ban Học thuật ──┐
 │ 12/20 xong  ▓▓▓░   │ │ 4/9 xong ▓▓░░      │ │ Chỉ xem         │
 │ 2 việc của tôi     │ │                    │ │ 7/7 xong        │
 └────────────────────┘ └────────────────────┘ └─────────────────┘
SỰ KIỆN & DỰ ÁN CHUNG
 ┌ HBAAC 2026 ─────────────┐ ┌ Workshop Power BI ──┐
 │ 01/10 → 30/11 · 3 ban   │ │ 15/10 · 1 việc quá hạn│
 └─────────────────────────┘ └─────────────────────┘
Đã lưu trữ (6) ▸
```

- Mỗi thẻ dự án: tiến độ (x/y task xong), số việc của mình, việc quá hạn, thời gian (sự
  kiện), nhãn "Chỉ xem" nếu mình không thuộc dự án.
- Dự án mình tham gia xếp trước trong mỗi nhóm.
- Bấm thẻ thì vào bảng Kanban của dự án (như hiện tại). Trên bảng có **nút chọn dự án dạng
  danh sách thả xuống có ô tìm kiếm** (như OpenProject) để chuyển nhanh, thay cho hàng nút.
- "Việc của tôi" giữ như cũ: gom việc của mình ở mọi dự án chưa lưu trữ.

**4. Thêm người nhanh cho sự kiện liên ban:** trong màn thành viên dự án có nút **"Thêm cả
ban"**, chọn một vai trò (ví dụ Ban Truyền thông) là thêm một lần tất cả người đang giữ vai
trò đó. Sau đó vẫn chỉnh từng người như Plan M (không tự đồng bộ).

## Kỹ thuật (sửa thẳng migration 0014, vẫn chưa lên production)

- `projects` thêm: `kind` (`team` hoặc `event`), `gen_id` (dự án ban), `starts_on`, `ends_on`
  (sự kiện), `archived_at`.
- Dự án lưu trữ: server từ chối mọi thao tác ghi (chỉ đọc cho tất cả), không nhắc hạn task,
  không tính vào số việc chờ mình.
- Thẻ tổng quan tính từ dữ liệu bảng đã tải, không thêm request, vẫn giữ lượt tải 15 giây
  chỉ 1 dòng khi không đổi.
- Action mới: `archiveProject` (lưu trữ hoặc mở lại). Tổng 97.

## Đã chốt / đã làm (27/09/2026)

- **Mở trang Công việc: vào thẳng "Việc của tôi"** (anh chốt), chuyển dự án bằng
  **dropdown có tìm kiếm** (anh gợi ý), chia nhóm "Dự án của tôi" / "Dự án khác", kèm số
  task chưa xong. Đã làm, thay cho hàng nút (tràn khi có 14 dự án).
- Tổng quan dự án dạng thẻ: không làm (câu 3 đã chốt theo hướng khác).

## Anh đã chốt (27/09/2026)

1. **Dự án ban hết năm:** lưu trữ, rồi tạo dự án ban mới cho gen sau.
2. **"Thêm cả ban":** thêm một lần rồi chỉnh tay, không tự đồng bộ theo vai trò.

0014 đã lên production cùng lần deploy này, nên phần kỹ thuật ở trên đi vào
migration mới `0016_project_kinds.sql` thay vì sửa 0014.

---

# Plan N: Hiện trên Google và xác thực chống bot

> **Trạng thái:** ĐÃ CODE + TEST 27/09/2026 theo đề xuất (xác minh chạy ngầm mọi lần,
> Cloudflare tự quyết khi nào bắt tick). Site key đã có, secret đã đặt trên production.
>
> Yêu cầu 27/09/2026: "Làm phần index để hiển thị search trên
> trình duyệt đi và bật xác thực bot ở tính năng đăng nhập hoặc nghi ngờ là bot".

## A. Hiện trên Google

**Đã có:** tiêu đề, mô tả, ảnh chia sẻ và `canonical` cho các trang công khai (`seo.ts`).

**Còn thiếu, sẽ làm:**
1. **`/robots.txt`:** cho Google đọc trang công khai; chặn `/api/` và các trang thành
   viên (`/portal`, `/tasks`, ...); chỉ đường tới sitemap.
2. **`/sitemap.xml`:** tự sinh: trang chủ, `/news` và các trang phân trang, từng bài viết
   đã xuất bản (kèm ngày sửa), `/hbaac`, `/join`. Chỉ đọc bảng `posts` (đúng luật trang
   công khai). Cache 1 giờ.
3. **Một địa chỉ chuẩn:** `canonical` và `og:url` luôn là `https://hbac.io.vn/...`, kể cả
   khi mở bằng địa chỉ cũ `hbac.ndlxiv.workers.dev`. Địa chỉ cũ vẫn chạy như đã chốt, nhưng
   báo Google không index nó (tránh bị coi là trang trùng lặp).
4. **Dữ liệu có cấu trúc (JSON-LD):** CLB (tên, logo, mạng xã hội) và website cho trang chủ;
   bài báo (tiêu đề, ngày đăng, ảnh) cho từng bài viết. Giúp Google hiện logo và tên CLB đẹp hơn.
5. **Trang thành viên và trang đăng nhập:** gắn `noindex`, không bao giờ lên Google.

**Anh cần làm sau khi deploy (em hướng dẫn từng bước):** vào Google Search Console, thêm
tên miền `hbac.io.vn`, xác minh bằng bản ghi DNS trên Cloudflare, rồi gửi sitemap. Google
thường mất vài ngày đến vài tuần mới hiện kết quả; không ép nhanh hơn được.

## B. Xác thực chống bot (Cloudflare Turnstile)

- **Chế độ Managed:** người dùng thật gần như không phải làm gì (chỉ thoáng thấy "Đang xác
  minh..."). Chỉ khi Cloudflare **nghi ngờ là bot** mới hiện ô tick để xác minh. Miễn phí,
  không theo dõi người dùng như reCAPTCHA.
- **Áp dụng ở 3 chỗ:** Đăng nhập, Gửi mã quên mật khẩu (có gửi email nên dễ bị lạm dụng),
  Đặt mật khẩu bằng mã.
- Server kiểm tra mã xác minh với Cloudflare **trước** khi kiểm tra mật khẩu; không qua thì
  báo "Xác minh chống bot không thành công, thử lại". Giữ nguyên việc khoá tạm khi nhập sai
  nhiều lần.
- Script của Turnstile chỉ tải ở màn đăng nhập, không làm nặng trang khác.
- **Chỉ bật khi đã có đủ 2 khoá.** Deploy trước khi có khoá thì đăng nhập vẫn như cũ, không
  khoá ai ra ngoài. Ở máy local em dùng khoá thử của Cloudflare để test cả trường hợp qua
  và không qua.

**Anh cần làm (em làm phần còn lại):**
1. Cloudflare Dashboard → **Turnstile** → **Add widget**: tên `HBAC Hub`, hostname
   `hbac.io.vn` và `hbac.ndlxiv.workers.dev`, Widget mode **Managed**.
2. Gửi em **Site Key** (công khai, em đưa vào cấu hình).
3. **Secret Key** thì anh tự chạy, không dán vào chat:
   `npx wrangler secret put TURNSTILE_SECRET --config api/wrangler.toml`

## Cần anh chốt

1. **Xác minh bot:** chạy ngầm ở mọi lần đăng nhập, Cloudflare tự quyết khi nào mới bắt
   tick (đề xuất), hay chỉ bật sau khi nhập sai mật khẩu 2 lần? Cách thứ hai không chặn
   được bot đoán đúng ngay lần đầu.

---

# Plan M: Dự án cho bảng công việc (giống OpenProject)

> **Trạng thái:** ĐÃ DUYỆT 27/09/2026 với 1 thay đổi: **người ngoài dự án xem được
> nhưng chỉ đọc** (không bình luận, không chuyển cột, không được giao). Thêm thành viên:
> chọn từng người. Tạo dự án: người có quyền "Giao việc".
>
> Yêu cầu 27/09/2026: "những người trong cùng 1 prj thì
> vẫn có thể nhìn thấy các task của thành viên khác tương tự trên openproject".

## Hiện tại (Plan L)

- Một bảng chung. **Mọi thành viên đang sinh hoạt thấy mọi task**; cựu thành viên không thấy.
- Tạo và giao task: quyền "Giao việc" (`tasks.manage`).
- Duyệt, trả lại, sửa, xoá: người tạo task, hoặc người có quyền "Giao việc".
- Chuyển cột và nộp: người được giao.

## OpenProject làm thế nào

Dự án → thành viên dự án, mỗi người một vai trò trong dự án → quyền theo vai trò đó.
Người trong dự án thấy mọi work package của dự án; người ngoài không thấy (trừ dự án
để công khai). Admin thấy tất cả. Người được giao phải là thành viên dự án.

## Đề xuất

**Dự án** có tên, mô tả, danh sách thành viên. Mỗi thành viên dự án có một trong 2 vai trò:

| Vai trò trong dự án | Được làm |
|---|---|
| **Quản lý dự án** | Mọi việc của Thành viên, cộng: tạo và giao task, sửa, xoá, duyệt, trả lại, mở lại task; thêm/bớt thành viên dự án, đổi vai trò |
| **Thành viên** | Thấy **toàn bộ task của dự án** (kể cả của người khác), bình luận, được giao việc, chuyển cột và nộp task mình được giao |

- ~~Người ngoài dự án không thấy dự án đó~~ → **Đã chốt: người ngoài dự án xem được mọi
  task và bình luận nhưng chỉ đọc.** Bình luận, chuyển cột, được giao: chỉ thành viên dự án.
- **Người có quyền "Giao việc"** (đổi tên thành "Quản lý dự án & công việc"): tạo dự án
  mới (tự thành Quản lý của dự án đó) và thấy, quản lý mọi dự án, như admin OpenProject.
- Người được giao **phải là thành viên dự án**: ô chọn người chỉ hiện thành viên dự án.
- Bỏ một người khỏi dự án: họ không thấy dự án nữa; task đang giao cho họ phải giao lại
  trước (hệ thống báo tên các task đó).
- Cựu thành viên: không thấy dự án nào; tên vẫn giữ trong lịch sử task.
- Xoá dự án: chỉ khi dự án không còn task (tránh mất dữ liệu).

## Giao diện

- `/tasks`: chọn dự án ở đầu trang (danh sách các dự án mình thuộc) cùng mục
  **"Việc của tôi"** gom task được giao cho mình ở mọi dự án.
- Trong dự án: nút **"Thành viên dự án"** (Quản lý mới sửa được), nút **"Tạo task"**
  (Quản lý dự án).
- Dự án đang xem nằm trên URL (`/tasks?project=3&task=12`), nên link trong thông báo
  mở đúng dự án và đúng task.
- Bảng, kéo thả, chi tiết task, bình luận giữ nguyên như Plan L.

## Thông báo

Giữ như Plan L, chỉ tới người trong dự án. Thêm: "Bạn được thêm vào dự án X".

## Kỹ thuật

- `0014_tasks` **chưa chạy trên production**, nên sửa thẳng vào đó:
  - thêm bảng `projects` và `project_members` (`project_id`, `member_id`, `role` là
    `manager` hoặc `member`, khoá chính `(project_id, member_id)`);
  - `tasks.project_id` bắt buộc.
- Luật "ai được làm gì trong dự án" là hàm thuần trong contract, dùng chung server và
  giao diện (giống `taskMoveProblem`).
- Mọi thành viên đang sinh hoạt đọc được mọi dự án (đã chốt: chỉ đọc cho người ngoài);
  mọi thao tác ghi kiểm tra vai trò trong dự án ở server. Test kiểm tra người ngoài dự án
  bị từ chối bình luận, chuyển cột, tạo task.
- Action mới: `listProjects`, `createProject`, `updateProject` (tên, mô tả, thành viên
  và vai trò), `deleteProject`. `listTasks`, `createTask` nhận `projectId`.
- Gói free: vẫn giữ số phiên bản bảng; lượt tải khi không đổi vẫn 1 dòng.

## Cần anh chốt (em ghi đề xuất)

1. **Người ngoài dự án:** không thấy gì (đề xuất, như dự án riêng của OpenProject), hay
   xem được nhưng chỉ đọc?
2. **Thêm thành viên dự án:** chọn từng người (đề xuất, như OpenProject), hay theo vai
   trò/ban (tự cập nhật khi chuyển gen)?
3. **Ai tạo dự án:** người có quyền "Giao việc" (đề xuất), hay mọi thành viên?

---

# Plan L: Giao việc kiểu Kanban (đợt 1)

> **Trạng thái:** ĐÃ CODE + TEST 27/09/2026 (duyệt qua /goal, theo cả 3 đề xuất). Yêu cầu: "tạo task và assign cho thành viên (Kanban) có khả
> năng cmt và cf công việc gắn link sheet drive doc". Branch `feat/kanban`.

## 3 câu cần anh chốt (em ghi sẵn đề xuất)

| Câu hỏi | Đề xuất |
|---|---|
| Ai thấy task nào? | **Mọi thành viên đang sinh hoạt thấy mọi task.** Minh bạch, đơn giản, không phải tính quyền xem từng task. Có bộ lọc "Việc của tôi". Cựu thành viên không thấy mục này. |
| Một bảng chung hay mỗi ban một bảng? | **Một bảng chung.** Lọc theo người là đủ ở quy mô CLB; bảng theo ban để đợt 2 nếu cần. |
| Ai được tạo và giao task? | **Quyền mới `tasks.manage` ("Giao việc")**, gán cho vai trò trưởng ban, như quyền Sự kiện. Người tạo task là người duyệt task đó. |

## Cách chạy

- **Task:** tiêu đề, mô tả, **nhiều người được giao**, hạn chót (ngày), ưu tiên (Thấp, Vừa, Cao), tối đa 10 link.
- **4 cột:** Cần làm, Đang làm, Chờ duyệt, Hoàn thành.
- **Ai chuyển được gì** (luật thuần, có unit test):

| Ai | Được làm |
|---|---|
| Người được giao | Cần làm ↔ Đang làm; **Nộp** (Đang làm → Chờ duyệt), kèm ghi chú tuỳ chọn |
| Người tạo task, hoặc người có `tasks.manage` | **Duyệt** (Chờ duyệt → Hoàn thành); **Yêu cầu sửa** (Chờ duyệt → Đang làm, bắt buộc nhận xét); mở lại task đã xong; sửa, xoá task |

  Kéo thả sai luật thì thẻ quay về chỗ cũ, kèm toast lý do.
- **Link Sheet, Drive, Doc, Slides, Form:** chỉ nhận https. Icon theo loại, nhận từ đường dẫn: `docs.google.com/spreadsheets` là Sheet, `/document` là Doc, `/presentation` là Slides, `/forms` là Form, `drive.google.com` là Drive, còn lại là link thường. Hệ thống chỉ lưu link, không đọc file, không cần kết nối Google.
- **Bình luận và lịch sử chung một dòng thời gian:** bình luận, ai chuyển trạng thái lúc nào, ai sửa task.
- **Báo trong hòm thư có sẵn** (không gửi email ở đợt này):
  - Được giao việc.
  - Có bình luận mới (báo người được giao và người tạo, trừ người viết).
  - Task được nộp (báo người tạo).
  - Được duyệt, bị yêu cầu sửa (báo người được giao).
  - **Sắp đến hạn:** lịch chạy 9h sáng có sẵn báo cho task hạn ngày mai mà chưa xong.
- **Việc cần mình làm:** số task cần mình làm hiện cạnh mục menu. Số này đi chung lượt tải 60 giây đang có, không thêm request.
- **Cập nhật:** bảng tự tải lại mỗi 15 giây khi tab đang mở và khi quay lại tab. Không làm thời gian thực (đã thống nhất ở phân tích khả thi).

## Giao diện

- Mục menu **"Công việc"** ở `/tasks`. Trên điện thoại nằm trong sheet "Thêm".
- **Máy tính:** 4 cột, kéo thả bằng HTML5 có sẵn của trình duyệt, **không thêm thư viện**, không làm nặng web.
- **Điện thoại:** 4 tab có số đếm, mỗi tab một danh sách. Mở task để đổi trạng thái bằng nút.
- **Thẻ task:** tiêu đề, avatar người được giao, hạn chót (đỏ khi quá hạn), ưu tiên, số bình luận, số link.
- **Mở task:** hộp thoại chi tiết qua `/tasks?task=12`, cùng kiểu với `/portal?bill=`. Link trong thông báo mở thẳng đúng task.
- **Tìm kiếm và lọc:** ô tìm kiếm (không cần gõ dấu) và bộ lọc Tất cả, Của tôi, Tôi giao.
- **Cột Hoàn thành:** chỉ hiện task xong trong 30 ngày gần nhất, cho bảng gọn. Task cũ hơn vẫn tìm thấy bằng ô tìm kiếm.
- **Chọn người được giao:** dùng lại danh sách thành viên có sẵn, không làm picker mới.

## Kỹ thuật

- **Migration `0014_tasks.sql`:**
  - `tasks`: status và priority có `CHECK`, `due_date` dạng `YYYY-MM-DD`, `links` JSON, `created_by`, `done_at`.
  - `task_assignees`: khoá chính `(task_id, member_id)`.
  - `task_activity`: `kind` là `comment`, `status` hoặc `edit`.
  - Xoá task thì xoá theo tất cả (`ON DELETE CASCADE`).
- **Contract:** 7 action mới (86 thành 93) là listTasks, getTask, createTask, updateTask, deleteTask, moveTask, commentTask.
  - Xem và bình luận: mức `session`. Server từ chối cựu thành viên.
  - Tạo task: `tasks.manage`.
  - Sửa, xoá, duyệt: người tạo hoặc `tasks.manage`, kiểm tra trong handler theo từng task.
- **Server:**
  - `domain/task-rules.ts`: luật thuần (chuyển trạng thái, kiểm tra link, giới hạn độ dài).
  - `domain/tasks.ts`: áp dụng luật.
  - `db/tasks.ts`: toàn bộ SQL.
  - Tạo task và gán người chạy trong một `db.batch`.
- **Thông báo:** thêm các loại `TASK_*` vào `NotificationKind`, gửi bằng `deliverEach`, sau khi ghi xong và không bao giờ throw.
- **Giới hạn:** tiêu đề 120 ký tự, mô tả 4000, bình luận 2000, tối đa 10 link và 30 người được giao.
- **Không đụng trang công khai.**

## Kiểm thử

- **Unit test:**
  - Ma trận ai chuyển được trạng thái nào.
  - Phân loại link và từ chối link không phải https.
  - Giới hạn độ dài.
  - Cựu thành viên bị từ chối.
  - Contract test cập nhật số action.
- **Playwright** trên laptop và iPhone:
  - Tạo task, giao 2 người, kéo thả.
  - Người được giao nộp; người tạo yêu cầu sửa kèm nhận xét, rồi duyệt.
  - Bình luận, kiểm tra thông báo ở hòm thư, mở link.
  - Thử kéo sai luật.
  - Kiểm tra sidebar vẫn vừa màn laptop 1366x768 khi thêm mục thứ 13.
- **Budget:** trang Kanban tải riêng, entry không tăng.

## Tối ưu sau khi đo (27/09/2026)

Đo với 303 task, 1.480 dòng hoạt động, rồi tối ưu "vừa đủ" cho quy mô CLB và gói Cloudflare free:

| | Trước | Sau |
|---|---|---|
| Mỗi lượt tải 15 giây khi bảng không đổi | 118 KB, ~3.300 dòng D1 | 47 byte, 1 dòng (+ phần đăng nhập) |
| Script mỗi lượt tải đó | 27 ms | 2 ms |
| Hai lần kéo thả | 67 ms script | 16 ms |
| DOM | 11,7k node (vẽ cả 2 bố cục) | 9k (chỉ bố cục đang dùng) |
| Đếm "việc chờ tôi duyệt" | quét cả bảng tasks | dùng index |

Học từ OpenProject: cột không nhận thẻ thì mờ đi khi kéo. Không làm: sắp thứ tự
trong cột, cuộn ảo, thư viện kéo thả (không cần ở quy mô này).

Thêm theo yêu cầu: Enter gửi bình luận, Ctrl/Cmd+Enter xuống dòng; khung chi tiết
task căn đều; thông báo cho người liên quan khi có bình luận (kể cả người đã bình
luận), khi sửa chi tiết, bỏ giao, mở lại, xoá task.

## Để đợt 2 (không làm lúc này)

Bảng theo ban, nhãn, thống kê khối lượng việc từng người, gửi email khi giao việc, việc con (checklist).

---

# Plan I: Thông báo biết ai đã đọc

> **Trạng thái:** CHỜ DUYỆT. Yêu cầu 27/09/2026: "Post thông báo của quản trị viên
> check được ai đã đọc. Đọc bằng cách ấn vào thông báo hoặc ấn vào đã đọc."

## Đã có sẵn

Mỗi thông báo quản trị viên gửi tạo một dòng `notifications` cho từng người nhận,
có `read_at`; bấm mở thông báo đã đánh dấu đọc; màn quản lý đã có *số* người đọc.

## Đã duyệt 27/09/2026, với các chỉnh của anh

- Nút trên từng thông báo chưa đọc: **"Đánh dấu là đã đọc"**.
- **Thành viên không xoá được thông báo nào** trong hộp thư (bỏ hẳn chức năng xoá).
- **Không xoá thông báo tự động gì hết** (bỏ lượt dọn 90 ngày ở cron 9h).
- Vì không còn gì bị xoá, không cần cơ chế "ẩn thay vì xoá".

## Làm gì

- Migration `0011`: `announcements.require_ack`, `notifications.requires_ack`.
- Bỏ action `deleteMyNotification` và lượt dọn `purgeOldNotifications`.
- "Đánh dấu tất cả đã đọc" bỏ qua thông báo cần xác nhận.
- Action mới `getAnnouncementReceipts` (quyền `notifications.send`): đã đọc (tên, gen,
  giờ đọc) và chưa đọc (tên, gen) của đúng thông báo đó.
- Hộp thư: nút **"Đánh dấu là đã đọc"**; thông báo cần xác nhận có nhãn "Cần xác nhận"
  và nút **"Xác nhận đã đọc"**.
- Màn gửi: ô "Yêu cầu xác nhận đã đọc"; mỗi thông báo hiện "Đã đọc 32/40", bấm vào mở
  2 tab **Đã đọc / Chưa đọc** có ô tìm theo tên.

## Test

Unit: "tất cả đã đọc" bỏ qua thông báo cần xác nhận; ẩn thay vì xoá; cron giữ dòng
thông báo quản trị viên; danh sách đọc chỉ lấy đúng thông báo, chỉ người có quyền xem.
Playwright: gửi (có và không yêu cầu xác nhận) → 2 thành viên đọc bằng 2 cách → quản
trị viên thấy đúng tên và giờ; điện thoại + máy tính, sáng/tối.

---

# Plan K: Gửi thông báo kèm email

> Yêu cầu 27/09/2026: ô "Gửi kèm email" trong màn gửi thông báo; tích và bấm gửi thì
> hiện popup xác nhận gửi email.

- Ô chọn **"Gửi kèm email"**. Khi tích, popup xác nhận nói rõ sẽ gửi email tới bao nhiêu người.
- Mỗi email mở một kết nối SMTP (1 đến 2 giây), gửi cả CLB trong một request vượt giới hạn
  100 giây của Cloudflare. Nên popup là **thanh tiến độ**: app gọi máy chủ gửi từng đợt
  15 người, hiện "Đang gửi email 45/150".
- Máy chủ đánh dấu từng người nhận (`notifications.email_status`: chờ / đã gửi / lỗi) và đếm
  trên thông báo. Dừng khi chưa cấu hình email hoặc hết hạn mức gửi trong ngày (dùng lại
  `sendBatch`); danh sách hiện "Email: 38/150" và nút **"Gửi tiếp email"** chỉ gửi người còn chờ.
- Dùng lại khung email chung; nút trong email mở hộp thư thông báo trên HBAC Hub.
- Migration `0013`; 1 action mới `emailAnnouncement` (quyền `notifications.send`).

---

# Plan J: Check-in sự kiện, cuộc họp bằng QR

> **Trạng thái:** ĐÃ DUYỆT 27/09/2026 với các chỉnh của anh; nguyên tắc chung
> "tối giản, không trùng lặp tính năng, tối ưu nhất có thể".

## Đã chốt

- Tạo sự kiện hoặc cuộc họp, chọn ai phải có mặt: cả CLB, theo vai trò, chọn từng người.
- Màn trình chiếu toàn màn hình: QR lớn **có hiệu lực trong lúc được trình chiếu**, số
  người đã check-in, tên người vừa vào, cập nhật trực tiếp.
- Thành viên quét QR, đăng nhập nếu chưa, bấm Check-in là xong.
- Mã chỉ có hiệu lực trong lúc mở trực tiếp (đóng lại là hết hiệu lực), chỉ máy chủ tạo.
- Mỗi người một lần, phải thuộc danh sách phải có mặt; cựu thành viên không check-in được.
- QR vẽ ngay trên máy, không gửi ra dịch vụ ngoài.
- Sau buổi: có mặt / muộn / vắng; check-in hộ hoặc huỷ; xuất CSV. Thành viên xem lịch sử
  điểm danh của mình.
- Quyền mới "Quản lý sự kiện & điểm danh" (Quản trị viên tự có).
- Muộn: sau giờ bắt đầu hơn 15 phút, chỉnh được theo từng sự kiện.
- Không còn giới hạn "mở check-in từ 30 phút trước": chỉ cần màn trình chiếu đang mở.

## Tối giản, dùng lại cái đã có

- "Ai phải có mặt" dùng **đúng** bộ chọn người nhận của Thông báo (tách thành một component
  chung) và cùng luật ở máy chủ (`sanitizeAudience`); cựu thành viên tự bị loại.
- Lịch sử điểm danh nằm trên **trang hồ sơ đang có**, không thêm trang.
- Xuất CSV dùng lại bộ tạo CSV đang có (đã chống chèn công thức).
- 9 action: danh sách, tạo, sửa, xoá, chi tiết + báo cáo, trình chiếu (bắt đầu, giữ, dừng
  gộp một), check-in, check-in hộ / huỷ (gộp một), lịch sử của tôi.
- Trình chiếu: mở màn thì máy chủ sinh mã ngẫu nhiên; màn báo "còn mở" mỗi 5 giây và nhận
  luôn danh sách check-in trong cùng một lần gọi; đóng màn thì mã hết hiệu lực ngay, mất
  mạng hoặc gập máy thì hết sau 30 giây.
- Thư viện vẽ QR chỉ tải ở màn trình chiếu.

---

# Plan H: Thiết kế lại trang HBAAC và trang Tuyển thành viên `/join`

> **Trạng thái:** ĐÃ CODE + TEST, chưa deploy. Gộp Plan G (trang tuyển riêng) và yêu cầu 27/09
> "thiết kế lại màn hình tuyển thành viên riêng và màn hình hbaac".

## Hướng thiết kế chung

Hai trang cùng một khuôn, như trang sự kiện: mỗi phần một màn hình, nền xen kẽ,
một điểm nhấn thị giác mỗi màn (không nhồi chữ), hiệu ứng nhẹ đã có. Dùng chung
các khối để hai trang đồng bộ và dễ sửa:

| Khối dùng chung | Dùng ở |
|---|---|
| `EventHero`: nhãn nhỏ, tiêu đề, câu dẫn, nút chính, **dải số liệu nhanh** | HBAAC, Tuyển |
| `Journey`: các chặng nối nhau bằng một đường, chặng hiện tại sáng lên | Các vòng thi, Quy trình tuyển |
| `FaqList`: hỏi đáp mở/đóng mượt, 2 cột trên máy tính | HBAAC, Tuyển |
| `ClosingCta`: dải cuối trang kêu gọi hành động + mạng xã hội | HBAAC, Tuyển |

## Trang HBAAC (`/hbaac`)

1. **Banner:** tên đầy đủ gõ chữ (giữ), dưới là dải số liệu: *3 vòng thi · Top 5 vào
   chung kết · 21.000.000đ tổng giải · Sinh viên toàn quốc*.
2. **Hành trình 3 vòng** (gộp "Các vòng thi" và "Lịch trình" thành một màn): ba chặng
   nối nhau theo chiều ngang (dọc trên điện thoại), mỗi chặng có tên vòng, hình thức,
   đội làm gì; các mốc lịch trình gắn vào chặng tương ứng, chỉ hiện tên (như đã chốt).
3. **Giải thưởng dạng bục:** Á quân, Quán quân (cao nhất, ở giữa), Quý quân; hàng dưới
   là giải Khuyến khích và Đội được yêu thích nhất; tiêu đề "Tổng giải 21.000.000đ".
4. **Video recap** (giữ cách mới: một lần bấm).
5. **Hỏi đáp** 2 cột.
6. **Dải cuối:** "Theo dõi HBAC để không bỏ lỡ mùa sau" + icon mạng xã hội.

Tổng giải tính tự động từ các giải đã nhập (không gõ tay), giải "x/đội" nhân số đội.

## Trang Tuyển thành viên (`/join`), nội dung như Plan G

1. **Banner** "Tham gia HBAC", dải số liệu (số thành viên, năm thành lập, số dự án:
   lấy từ mục Giới thiệu đang có), nút theo trạng thái đợt tuyển.
2. **Vào HBAC bạn được gì:** 3 đến 4 thẻ.
3. **Chúng tôi tìm ai.**
4. **Quy trình tuyển** bằng khối `Journey`, **có ngày** (ứng viên cần hạn nộp).
5. **Hỏi đáp.**
6. **Dải cuối:** nút đăng ký hoặc theo dõi fanpage.

Trang chủ bỏ khối tuyển ở cuối, thay bằng dải mỏng dưới banner khi đang mở đơn;
menu "Tuyển thành viên" mở `/join`; link cũ `/#join` chuyển về `/join`.

## Nội dung mới cần có (sửa được ở "Nội dung trang")

- Tuyển: danh sách "được gì", "tìm ai", FAQ. **Tôi viết bản nháp** từ nội dung trang
  chủ hiện có, anh sửa lại trên web.
- HBAAC: thêm mô tả ngắn cho từng vòng (hình thức) nếu cần; phần còn lại đã có.

Kiểm tra dữ liệu ở server + unit test cho các trường mới; phần nào trống thì ẩn.

## Test

Playwright: 2 trang × (laptop 1470/1366, iPhone) × sáng/tối; mỗi phần vừa một màn;
CLS 0; không lỗi console; 3 trạng thái đợt tuyển (chưa mở, đang mở, đã đóng);
link cũ chuyển đúng; ngân sách dung lượng vẫn đạt.

## Làm theo thứ tự

1. Khối dùng chung + trang HBAAC mới (xem được sớm).
2. Trang `/join` + nội dung nháp + đổi trang chủ, menu.
3. Chụp màn hình để anh duyệt, rồi mới deploy.

---

# Plan G: Trang Tuyển thành viên riêng `/join`

> **Trạng thái:** CHỜ DUYỆT. Chưa sửa gì.

## Vì sao đang không ổn (xem trên production 26/09)

- Mục "Tuyển thành viên" nằm trên menu ngang hàng Tin tức, HBAAC, nhưng bấm vào
  chỉ cuộn xuống một khối nhỏ ở cuối trang chủ, sát footer. Tin tức và HBAAC mở
  trang riêng, mục này thì không: trải nghiệm không nhất quán, không mượt.
- Khối quá mỏng để thuyết phục: một tiêu đề, một câu giới thiệu, bốn mốc. Không
  có vào CLB làm gì, được gì, tìm người thế nào, câu hỏi thường gặp.
- Đang bật nhưng đợt tháng 9 đã hết: bốn mốc gạch ngang, nút "Cổng đăng ký đã
  đóng". Khách thấy một đợt tuyển đã kết thúc ngay trên trang chủ.

## Đề xuất

### 1. Trang `/join`, cùng khuôn với `/hbaac` (mỗi phần một màn hình)

1. **Banner:** "Tham gia HBAC", mùa tuyển, câu giới thiệu, nút đăng ký theo trạng
   thái (đang mở: "Đăng ký ngay" mở form; chưa mở: "Sắp mở đơn"; đã đóng: "Đợt
   tuyển đã kết thúc, theo dõi fanpage để nhận thông báo đợt sau" kèm icon mạng xã hội).
2. **Vào HBAC bạn được gì:** 3 đến 4 thẻ (học gì, làm dự án gì, kết nối ai).
3. **Chúng tôi tìm ai:** vài dòng yêu cầu (sinh viên năm mấy, không cần kinh nghiệm...).
4. **Quy trình:** các bước có ngày (ứng viên cần hạn nộp, khác HBAAC là cuộc thi đã qua),
   bước hiện tại tô sáng.
5. **Câu hỏi thường gặp.**

Các phần 2, 3, 5 là nội dung mới: thêm vào mục Tuyển thành viên trong "Nội dung
trang" (danh sách thẻ, danh sách yêu cầu, FAQ), có kiểm tra dữ liệu ở server và
unit test, giống mục HBAAC. Phần nào để trống thì trang không hiện phần đó.

### 2. Trang chủ và menu

- Menu "Tuyển thành viên" mở `/join` (như Tin tức mở `/news`).
- Trang chủ bỏ khối tuyển thành viên ở cuối. Khi **đang mở đơn**, thay bằng một dải
  mỏng ngay dưới banner: "Đang tuyển thành viên {mùa}. Hạn nộp dd/mm · Xem chi tiết →".
  Ngoài đợt tuyển thì không có gì.
- Link cũ `/#join`, `/#tuyen-thanh-vien` chuyển về `/join`.
- Tắt tuyển (công tắc hiện có): menu ẩn mục này như hiện nay; `/join` vẫn mở được
  và hiện trạng thái "đã kết thúc" thay vì báo lỗi.

### 3. Độ mượt

- Cùng hệ hiệu ứng nhẹ đang dùng (hiện dần một lần, không lạm dụng), bố cục không
  xê dịch, vừa màn laptop 1366×768 và iPhone như trang HBAAC.
- Tiêu đề tab và thẻ chia sẻ riêng cho `/join` (link gửi qua Zalo/Facebook có tiêu đề
  "Tuyển thành viên HBAC").

## Không đổi

Công tắc bật/tắt, form đăng ký bên ngoài (Google Form), ranh giới công khai:
trang vẫn chỉ đọc `site_content`.

## Test

Unit test cho phần kiểm tra nội dung mới; Playwright: 3 trạng thái (chưa mở, đang
mở, đã đóng) × laptop/iPhone × sáng/tối, link cũ chuyển đúng, không lỗi console.

## Câu hỏi

1. Quy trình tuyển có giữ ngày không (khuyến nghị giữ, ứng viên cần hạn nộp)?
2. Nội dung phần "Được gì", "Tìm ai", FAQ: anh gửi, hay tôi viết bản nháp từ nội dung
   trang chủ hiện có để anh sửa?

---

# Plan F: Nội dung thật cho trang HBAAC mùa 2026

> **Trạng thái:** ĐÃ LÊN PRODUCTION 26/09/2026 (version `7eb7a888`, nội dung ghi vào `site_content`). Video recap đang là clip thử theo yêu cầu; mô tả Vòng 1 đang là câu tạm.

## Hiện trạng

Trang `/hbaac` đang hiện **dữ liệu mẫu** (mặc định trong `DEFAULT_SITE_CONTENT`):
đăng ký tháng 10/2026, vòng loại / bán kết / chung kết, giải thưởng 20/10/5 triệu.
Không có số nào đúng với cuộc thi thật.

Cuộc thi thật (theo bài đăng mở đơn và đề Vòng 2, Vòng 3): **HUST Business
Analytics & AI Challenge 2026**, đã diễn ra tháng 5/2026. Hôm nay 26/09 nên trang
phải hiện mùa 2026 là **đã kết thúc** (nút đăng ký tự chuyển "Đã đóng đăng ký").

## Cách làm

Chỉ sửa **nội dung** (bảng `site_content`, mục `competition`), không sửa code:
mọi trường cần thiết đã có trong trình chỉnh sửa "Nội dung trang".

| Trường | Nội dung mới |
|---|---|
| Mùa | 2026 |
| Khẩu hiệu | HUST Business Analytics & AI Challenge. Cuộc thi phân tích dữ liệu và ứng dụng AI cho sinh viên cao đẳng, đại học trên cả nước |
| Mở / đóng đơn | 01/05/2026 00:00 → 15/05/2026 23:59 |
| 3 thẻ dưới banner | **3 vòng thi** (vừa đúng 3 thẻ): Vòng 1 The Opening; Vòng 2 Data Modeling Hackathon (dự báo nhu cầu 56 ngày cho ~16.000 mã phụ tùng ô tô trên Kaggle, chấm WRMSSE); Vòng 3 Pitching & Demonstration (hoàn thiện mô hình thành sản phẩm dữ liệu, thuyết trình 15 phút + 5 phút hỏi đáp) |
| Lịch trình | 01/05 Mở đơn · 15/05 Đóng đơn · (Vòng 1: ngày?) · 17/05 20:00 Vòng 2 bắt đầu · 21/05 23:59 Hạn nộp Vòng 2, công bố 5 đội vào chung kết · 28/05 20:00 Hạn nộp báo cáo, slide chung kết · (Đêm chung kết: ngày?) |
| Giải thưởng | **Cần số thật**, hoặc ẩn mục này (xem câu hỏi) |
| FAQ | Ai được tham gia · Đội mấy người (tối đa 4, mỗi người một đội) · Vào chung kết thế nào (top 5 theo 80% hạng WRMSSE + 20% bài trắc nghiệm) · Được dùng dữ liệu ngoài không (được) · Chung kết trình bày ra sao (tiếng Việt, báo cáo Việt/Anh, chấm 40% kỹ thuật, 30% sản phẩm, 20% lộ trình, 10% trình bày) |
| Video recap | Giữ nguyên (đang trống) trừ khi có link |

Không đưa lên trang: link form nộp bài, link Kaggle nội bộ, quy định chi tiết
(chỉ còn giá trị trong mùa thi).

## Nếu cần sửa code (chỉ khi chọn ẩn giải thưởng)

Hiện mục Giải thưởng bắt buộc 1 đến 3 giải. Để ẩn khi chưa có số thật: cho phép
danh sách rỗng (kiểm tra ở server + form sửa), trang không hiện mục khi rỗng.
Nhỏ, có unit test cho phần kiểm tra dữ liệu.

## Áp dụng

Sửa trên **production** qua màn "Nội dung trang" (hoặc tôi ghi thẳng bằng API với
tài khoản quản trị nếu anh cho phép). Local làm trước, chụp màn hình để duyệt.

## Câu hỏi

1. Vòng 1 The Opening: hình thức (bài trắc nghiệm?) và ngày?
2. Đêm chung kết ngày nào?
3. Giải thưởng thật là bao nhiêu, hay ẩn mục này?

---

# Plan E: Tối ưu hiệu năng và độ mượt

> **Trạng thái:** ĐÃ CODE VÀ TEST trên branch `perf/web-vitals`. Số đo trước/sau ở
> [docs/performance.md](docs/performance.md).

## Đo trước khi sửa (production, giả lập điện thoại tầm trung: CPU chậm 4x, 4G)

| Trang | FCP | LCP | CLS | JS | Ảnh |
|---|---|---|---|---|---|
| `/` | 2,2s | 2,2s | 0,001 | 159 KB | 823 KB |
| `/news` | 1,4s | 3,2s | 0,37 | 159 KB | 312 KB |
| `/hbaac` | 1,4s | 1,9s | 0,75 | 159 KB | 312 KB |

## Việc làm
1. **Ảnh:** logo đúng kích thước hiển thị (WebP), ảnh bìa WebP, khai báo
   width/height, lazy-load ảnh dưới màn hình đầu.
2. **Chống nhảy bố cục:** tìm đúng phần tử gây nhảy (Layout Instability API),
   khung chờ cùng kích thước nội dung thật, giữ chỗ cho ảnh và thẻ bài.
3. **Tách gói JS:** phần thành viên (layout + các màn) tải theo route; khách vãng
   lai chỉ tải phần công khai. Sau khi đăng nhập, tải trước gói thành viên lúc rảnh.
4. **Cache:** file có hash trong `/assets/` trả `immutable` một năm.
5. **Phía thành viên:** đo sau khi đăng nhập (chuyển trang, tác vụ dài), sửa chỗ chậm.
6. **Ngân sách hiệu năng:** script kiểm tra kích thước gói và ảnh sau mỗi lần build,
   vượt ngưỡng thì báo lỗi; ghi số đo trước/sau vào `docs/performance.md`.

## Mục tiêu
CLS < 0,1 mọi trang công khai; LCP < 2,5s ở điều kiện đo trên; JS trang công khai
giảm khoảng một nửa; ảnh trang chủ < 200 KB.

---

---

# Plan D: Hoàn thiện hệ thống cho người dùng, và vòng đời qua các gen

> **Trạng thái:** ĐÃ CODE VÀ TEST trên branch `feat/generations-handover`.
> **Chỉ commit local.** Không push, không deploy cho tới khi bạn kiểm tra xong.
> Tài liệu hệ thống (diagram, User Story, Use Case): `docs/system/`.

## Bài toán

CLB sinh hoạt theo **gen** (khoá). Mỗi năm có một lần chuyển gen:

- **thành viên mới** của gen mới vào;
- một phần **thành viên cũ ở lại**, có thể đổi vai trò (thành viên thường lên
  ban chủ nhiệm, chủ nhiệm cũ thành cựu…);
- một phần **rời đi**, nhưng có thể **vẫn còn nợ** hoặc **vẫn đang được nợ** tiền
  trên các bill cũ;
- **vai trò phải được chuyển giao** cho người kế nhiệm, kèm **ghi chú bàn giao**
  (việc đang dở, mật khẩu các tài khoản CLB để ở đâu…).

Hiện hệ thống không có khái niệm gen. Thành viên chỉ có hai trạng thái bật/tắt,
và vai trò được gán tay từng người, nên một lần chuyển gen phải làm thủ công vài
chục thao tác, dễ sót và dễ khoá nhầm quyền.

## Mô hình

```
generations ──< members (gen_id: gen gia nhập)
     │              │ status: active | alumni     (active=0 vẫn là "khoá đăng nhập")
     │              └──< member_roles  (vai trò hiện tại)
     ├──< role_history   (ai giữ vai trò gì, ở gen nào, cấp/thu lúc nào)
     └──< handover_notes (mỗi vai trò × mỗi gen một ghi chú bàn giao)
```

| Trạng thái | Đăng nhập | Vào bill mới | Vai trò | Nhận thông báo "cả CLB" | Xem/trả nợ cũ, xác nhận tiền đã nhận |
|---|---|---|---|---|---|
| **Thành viên** (`active`) | Có | Có | Có | Có | Có |
| **Cựu thành viên** (`alumni`) | Có | **Không** | **Không** | Không | **Có** |
| **Bị khoá** (`active = 0`) | Không | Không | Không | Không | Không |

Cựu thành viên vẫn đăng nhập được **để tất toán**: trả nốt nợ, và xác nhận đã
nhận tiền trên các bill mình đã ứng. Đây là lý do "rời CLB" khác với "khoá tài
khoản".

## Tính năng

### D1. Gen (khoá)
- Bảng `generations`, luôn có đúng một gen hiện tại. Migration tạo "Gen hiện
  tại" và gán cho mọi thành viên đang có; admin đổi tên sau.
- Màn **Gen & bàn giao** (`/generations`, quyền mới `generations.manage`): danh
  sách các gen, số thành viên mỗi gen, sửa tên/nhiệm kỳ.

### D2. Chuyển gen: wizard 5 bước
1. **Gen mới:** tên, nhiệm kỳ, ngày bắt đầu.
2. **Thành viên mới:** dán danh sách "Họ tên, email" (mỗi dòng một người) hoặc
   thêm từng người; kiểm tra email sai hoặc trùng ngay khi dán.
3. **Ai ở lại, ai rời đi:** mặc định mọi người ở lại; đánh dấu người rời kèm lý
   do. Mỗi người rời hiện **số tiền còn nợ** và **số tiền còn được nợ**, kèm cảnh
   báo "vẫn đăng nhập được với tư cách cựu thành viên để tất toán".
4. **Chuyển giao vai trò:** với mỗi vai trò, chọn người giữ ở gen mới. Mặc định
   giữ nguyên người cũ nếu họ ở lại. Chặn nếu không còn ai giữ vai trò Quản trị
   viên. Chỉ cấp hoặc thu được vai trò mà mình có đủ quyền.
5. **Xem lại & xác nhận:** tóm tắt, danh sách cảnh báo, có hay không gửi lời mời
   đặt mật khẩu cho người mới, lời chào gửi cả CLB.

Bấm xác nhận là thực hiện **một lần, toàn bộ hoặc không gì cả**: tạo gen mới,
lưu trữ gen cũ, thêm người mới, chuyển người rời sang cựu và thu vai trò, gán vai
trò mới, ghi lịch sử, gửi thông báo, ghi log. Server kiểm tra lại mọi điều kiện;
bước 5 gọi API **xem trước** trả về cùng danh sách lỗi và cảnh báo mà lúc thực
hiện sẽ kiểm tra.

### D3. Rời CLB / quay lại, từng người, bất kỳ lúc nào
Ở tab Thành viên có thao tác **"Chuyển thành cựu thành viên"** (kèm lý do, thấy
công nợ trước khi xác nhận) và **"Kích hoạt lại"**. Cùng luật với wizard.

### D4. Ghi chú bàn giao
Mỗi vai trò có một ghi chú bàn giao cho mỗi gen. Người đang giữ vai trò viết
ghi chú cho gen hiện tại; người kế nhiệm đọc được ghi chú của các gen trước. Xem
trong **Hồ sơ → Vai trò của tôi**.

### D5. Danh bạ & hồ sơ thành viên
- **Danh bạ** (`/members`, mọi thành viên): tìm theo tên, lọc theo gen, theo
  thành viên hoặc cựu thành viên. Hiện gen, vai trò, email. Không hiện số tài
  khoản ngân hàng.
- **Hồ sơ** một người: gen gia nhập, trạng thái, **vai trò qua các gen** (lịch sử).
- Portal của chính mình hiện gen, và banner riêng cho cựu thành viên.

### D6. Trải nghiệm cho cựu thành viên và thành viên mới
- **Cựu thành viên:** không có menu Tạo bill; server từ chối nếu họ tạo bill,
  và từ chối chọn cựu thành viên hoặc người bị khoá vào bill mới; không nhận
  thông báo gửi "cả CLB".
- **Thành viên mới:** portal hiện thẻ "Hoàn thiện hồ sơ" khi chưa có số tài khoản
  ngân hàng, vì người khác cần nó để chuyển tiền trả lại.

### D7. Thông báo mới
- Được cấp hoặc bị thu vai trò.
- Chào mừng gen mới (gửi thành viên đang hoạt động).
- Bị chuyển thành cựu thành viên (kèm lời nhắc tất toán nếu còn nợ).

### D8. Gộp Plan C (màn Cài đặt): theo lựa chọn khuyến nghị
- Giữ mục "Nâng cao" (SMTP khác, Resend), thu gọn mặc định.
- `PUBLIC_APP_URL` sửa được trên giao diện.
- Chi tiết ở mục Plan C bên dưới.

### D9. Gộp Plan B (video recap): YouTube + Facebook, **một** video
- Thêm trường `recapVideoUrl` cho HBAAC; `frame-src` chỉ mở cho
  `youtube-nocookie.com` và `facebook.com`.
- Iframe chỉ nạp khi khách bấm phát.
- Chi tiết ở mục Plan B bên dưới.

## Luật an toàn (kiểm tra ở server, có unit test)
1. Sau mọi thay đổi, luôn còn **ít nhất một thành viên đang hoạt động (không
   phải cựu) giữ vai trò Quản trị viên**.
2. Chống leo thang quyền như cũ: cấp hoặc thu vai trò đều qua `assertCanGrant`.
3. Cựu thành viên không giữ vai trò nào.
4. Chuyển gen là một `db.batch`: không bao giờ có trạng thái nửa vời.
5. Email thành viên mới không trùng người đã có (kể cả cựu thành viên); tên gen
   không trùng.

## Không làm (ghi lại để quyết sau)
- Trả một phần một khoản nợ, và chuyển khoản nợ từ người rời sang người khác.
- Tự động xoá tài khoản cựu thành viên sau N năm.
- Thành viên tự bấm "xin rời CLB" (hiện admin làm thay).

## Test
- **Unit:**
  - kiểm tra kế hoạch chuyển gen: mọi lỗi và cảnh báo (tự khoá, trùng email,
    tên gen trùng, người rời còn nợ, vai trò không còn ai giữ);
  - chuẩn hoá danh sách dán vào;
  - luật cho cựu thành viên;
  - validate cấu hình, App Password, link video.
- **Playwright** trên `wrangler dev`, chạy trọn một lần chuyển gen:
  - gen 1 có admin, thủ quỹ, 3 thành viên (trong đó 2 người còn nợ);
  - chuyển sang gen 2: 2 người mới, 2 người rời, thủ quỹ bàn giao cho người mới;
  - kiểm tra: người rời đăng nhập vẫn trả được nợ nhưng không tạo được bill;
  - người mới nhận vai trò và đọc được ghi chú bàn giao;
  - danh bạ và hồ sơ hiện đúng lịch sử vai trò;
  - thông báo đến đúng người;
  - không còn cách nào để tự khoá quyền quản trị.

---

---

# Plan C: Màn Cài đặt

> **Trạng thái:** CHỜ DUYỆT. Chưa sửa dòng code nào.
> Branch: `fix/settings-screen` (mở khi plan được duyệt).

## Rà soát (Playwright + đọc code, 26/09/2026)

**Lỗi thật:**

| # | Lỗi | Hậu quả |
|---|---|---|
| 1 | `PUBLIC_APP_URL` trên production vẫn là `https://hbac-finance.pages.dev/` (bản cũ), và không sửa được trên giao diện | Khi email chạy, mọi nút trong email (nhắc nợ, duyệt) trỏ sang site không còn dùng |
| 2 | API `updateSettings` ghi **bất kỳ khoá nào** gửi lên, không kiểm tra giá trị | Có thể ghi đè `MAIL_PROVIDER`, `SMTP_PASSWORD_ENC`…; ngưỡng nhắc nợ `-5` vẫn được lưu |
| 3 | Nhãn các ô "Cấu hình hệ thống" không gắn với ô nhập | Trình đọc màn hình không đọc được tên ô; bấm vào nhãn không focus |
| 4 | Lưu cấu hình xong không làm mới dữ liệu dùng chung | Màn khác vẫn thấy giá trị cũ tới khi tải lại |
| 5 | Nút "Gửi lại Mail" dùng màu `blue-*` thô | Sai bảng màu `brand`/`navy` của CLB |

**Chưa mượt:**

- Cả màn là **một trang dài ~2.600px**, gồm 7 khối không liên quan xếp chồng lên nhau.
- Tiêu đề "Cài đặt" lặp hai lần (header và đầu trang).
- Bảng thành viên có **thanh cuộn lồng** bên trong trang cuộn; chưa có ô tìm kiếm.
- Cấu hình email bắt điền 7 ô (kênh gửi, máy chủ, cổng, tài khoản…), trong khi
  CLB chỉ dùng Gmail.
- Nhiều dòng chú thích thừa, giống những dòng đã bỏ ở màn Nội dung trang.

## Sửa gì

### 1. Chia màn thành tab trong trang

| Tab | Nội dung | Ai thấy |
|---|---|---|
| **Tài khoản** | Ngân hàng, đổi mật khẩu | Mọi người |
| **Hệ thống** | Nhắc nợ tự động, báo cáo hằng ngày, tên CLB, ngưỡng, **địa chỉ website** | `settings.manage` |
| **Email** | Cấu hình email (mục 2) | `settings.manage` |
| **Công cụ** | Báo cáo nợ, gửi lại mail / nhắc nợ theo bill | `reports.view` / `bills.approve` |
| **Thành viên** | Danh sách, thêm, phân vai trò, **ô tìm kiếm** | `members.manage` |
| **Vai trò** | Vai trò & quyền | `roles.manage` |

- Tab đang mở ghi trên URL (`/settings?tab=email`) để gửi link thẳng tới đúng
  tab được.
- Người không có quyền quản lý nào chỉ thấy tab Tài khoản, không có thanh tab.
- Mỗi tab chỉ tải dữ liệu của nó: cấu hình email và vai trò không bị tải khi
  mở tab Tài khoản.

### 2. Cấu hình email kiểu eDiploma: Gmail + App Password

Mặc định chỉ có 3 ô:

```
Gmail gửi        [hustbusinessanalyticsclub@gmail.com]
App Password     [•••• •••• •••• ••••]   (dán nguyên 16 ký tự, có dấu cách cũng được)
Tên người gửi    [HBAC]
[Lưu]  [Gửi thử cho tôi]
```

- Máy chủ `smtp.gmail.com`, cổng 465 và tài khoản đăng nhập (chính là Gmail
  gửi) được **điền tự động**, không hiện ra.
- Có dòng hướng dẫn thu gọn "Lấy App Password ở đâu?": 3 bước, kèm link
  `myaccount.google.com/apppasswords`.
- Nếu App Password sai, thông báo lỗi nói rõ "Gmail từ chối App Password", thay
  vì đoạn mã lỗi `535 5.7.8` như hiện tại.
- Mục **"Nâng cao"** (mặc định thu gọn) giữ lại tuỳ chọn SMTP khác và Resend,
  phòng khi sau này CLB có tên miền riêng.
- Bỏ banner "Đang dùng cấu hình từ biến môi trường".

### 3. Sửa lỗi phía server

- `updateSettings` chỉ nhận các khoá được phép, và kiểm tra giá trị:
  - `CLUB_NAME`: 1–50 ký tự;
  - ngưỡng nhắc nợ: số nguyên 0–60;
  - số lần nhắc tối đa: số nguyên 0–20;
  - `PUBLIC_APP_URL`: bắt buộc `https://`.

  Khoá lạ bị từ chối. Các khoá của email chỉ sửa được qua màn Email.
- Khi deploy, đặt `PUBLIC_APP_URL` trên production thành
  `https://hbac.ndlxiv.workers.dev`.

### 4. Chi tiết

- Gắn nhãn với ô nhập; bỏ tiêu đề lặp; bỏ các dòng chú thích thừa; màu nút
  theo bảng màu CLB.
- Bảng thành viên dùng cuộn chung của trang, không cuộn lồng.
- Lưu cấu hình xong thì làm mới dữ liệu dùng chung.

## Test

- **Unit:** kiểm tra giá trị cấu hình (mọi trường hợp bị từ chối, kể cả khoá lạ
  và khoá của email); chuẩn hoá App Password (bỏ dấu cách, đủ 16 ký tự); mặc
  định Gmail.
- **Playwright:**
  - Mỗi vai trò chỉ thấy đúng các tab của mình.
  - Tab ghi trên URL và mở đúng khi tải lại trang.
  - Lưu cấu hình hợp lệ và không hợp lệ.
  - Cấu hình Gmail bằng một App Password giả thì báo lỗi dễ hiểu.
  - Tìm kiếm thành viên.
  - Giao diện mobile và chế độ tối.

## Cần bạn chốt

1. **Giữ mục "Nâng cao"** (SMTP khác và Resend, thu gọn mặc định; khuyến nghị),
   hay bỏ hẳn, chỉ còn Gmail?
2. **Đặt `PUBLIC_APP_URL` production = `https://hbac.ndlxiv.workers.dev`**
   ngay khi deploy (khuyến nghị)?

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

## Wiki nội bộ — tìm kiếm, phân trang và bố cục đọc (đã duyệt)

- Dùng một luồng tìm toàn nội dung tại `/docs`. Ô tìm từ trang đọc dẫn về kết quả. Lưu từ khóa, nhóm và số trang trong URL, về trang 1 khi đổi từ khóa hoặc nhóm. Hiện tóm tắt sẵn có trong kết quả.
- Phân trang danh sách sau khi lọc quyền, từ khóa và nhóm. Đề xuất 20 dòng mỗi trang, dùng điều khiển phân trang sẵn có, ẩn khi chỉ có một trang. Tài liệu ghim hiện một lần trên trang đầu của danh sách mặc định. Giữ thứ tự ổn định khi tài liệu có cùng thời điểm cập nhật. Phân trang phía giao diện trên danh sách tóm tắt hiện có.
- Trang đọc ưu tiên chiều rộng bài viết. Màn rộng có danh sách tài liệu, bài viết và mục lục khi đủ chỗ. Màn vừa giữ danh sách cạnh bài và đưa mục lục về đầu bài. Điện thoại dùng một cột, mở danh sách từ nút Tài liệu và thu gọn mục lục. Bài viết cuộn theo trang. Chỉ vùng điều hướng dài cần cuộn riêng. Số trang của danh sách không giới hạn danh sách điều hướng trong bài.
- Kiểm tra trên điện thoại, màn vừa và màn rộng, gồm tìm không dấu theo nội dung, Back về đúng kết quả và trang, liên kết mục lục, trang cuối sau khi xóa và tài liệu giới hạn quyền. Giữ URL bài và quyền hiện tại.
- Mục phân trang thay đổi quyết định trước đây của Plan BX theo phạm vi đã duyệt.

## Trang chủ thành viên: từ "Cá nhân" thành cổng làm việc của CLB (đã duyệt triển khai 02/12/2026)

**Vì sao.** Hôm nay `/portal` ("Cá nhân") mở đầu bằng "Khoản cần trả", QR chuyển khoản và danh sách nợ. Tiền chỉ là một
mảng của hệ thống. Hướng phát triển là hệ thống chuyển đổi số CLB HUST (thành viên, công việc, sự kiện, tài liệu, thông
báo, tài chính), nên màn đầu tiên phải trả lời "hôm nay tôi cần làm gì và CLB đang có gì mới", không phải "tôi nợ ai".
Mẫu tham chiếu: ảnh màn Home của một công cụ quản lý dự án (lời chào, nút tạo, dải tuần, việc sắp tới, dự án, hoạt động).

**Giữ nguyên.** Đường dẫn `/portal` (thư, link cũ, `?bill=`, `?settings=`, `?cal=` vẫn mở đúng chỗ). Quy tắc quyền: trang chỉ
đọc những gì người xem được phép đọc, Ban không cấp hay chặn gì. Cựu thành viên thấy bản rút gọn. Mọi chữ trên giao diện
bằng tiếng Việt, không dùng dấu chấm giữa hay gạch dài.

### Bố cục (từ lg; điện thoại một cột theo thứ tự dưới)

1. **Đầu trang**: ngày (`Thứ Tư, 2 tháng 12`), lời chào theo giờ Việt Nam (`Chào buổi sáng/chiều/tối, <tên>`), nút **Tạo**
   ở bên phải mở menu của `createEntries` (khoản, công việc, sự kiện, bài viết... chỉ những gì người đó được tạo).
2. **Dải tuần**: 7 ngày, tuần bắt đầu từ Thứ 2, hôm nay tô nền. Mỗi ô liệt kê sự kiện và công việc đến hạn (số lượng ghi
   bằng chữ, màu không phải dấu hiệu duy nhất). Bấm một mục mở sự kiện hoặc công việc. Dữ liệu có sẵn: `useMyCalendar`,
   `getMyUpcoming`. `MiniCalendar` (tháng) giữ lại như một phần của trang, thu gọn xuống dưới.
3. **Việc của bạn** (cột trái): `MyActions` có sẵn, đã gộp mọi loại việc chờ người xem (công việc, duyệt, xác nhận, điểm
   danh, thông báo cần xác nhận, nộp tiền, bổ sung tài khoản ngân hàng), cái gấp nhất lên đầu. Tiền chỉ là một loại trong đó.
4. **Dự án của bạn** (cột trái): thẻ từng dự án người đó tham gia, gồm tên, thanh tiến độ (đã xong / tổng), số việc còn
   lại của riêng họ; "Tất cả dự án" dẫn tới `/tasks`. Dùng một truy vấn tổng hợp.
5. **Hoạt động** (cột phải): dòng thời gian những gì mới ở nơi người xem có quyền đọc: công việc đổi trạng thái, bình luận,
   thông báo của CLB, sự kiện mới, tài liệu vừa cập nhật. Mỗi dòng nói ai làm gì, ở đâu, bao lâu trước và mở đúng chỗ.
6. **Tài chính của tôi** (thẻ nhỏ, không phải phần chính): chỉ tổng "Tôi cần trả" và "Chờ tôi xác nhận", dẫn tới Thu/Chi.
   QR, nhóm theo người ứng, "Đã chuyển" và danh sách đầy đủ chuyển sang `/bills` (đã có `OwedCard` ở đó, Plan CE).
7. **Cựu thành viên**: chỉ Việc của bạn (khoản cũ cần xử lý), thẻ Tài chính và thông báo. Không có Dự án, dải tuần công việc.

Tên mục trong menu: "Cá nhân" đổi thành "Trang chủ" (biểu tượng Home giữ nguyên). Hồ sơ cá nhân, thống kê hoạt động của mình
và Sắp tới đã có ở `/members/<id>` và trong Cài đặt, nên không mất chỗ nào.

### Việc cần làm, mỗi mục một commit (làm theo thứ tự, mỗi mục có thể hoàn nguyên riêng)

1. **Khung và đầu trang.** `Home` mới thay `Portal` trên `/portal`; lời chào và ngày là hàm thuần có test (`greetingFor`,
   `weekOf`); menu đổi tên. Phần tiền tạm giữ nguyên ngay dưới để không mất chức năng giữa chừng.
2. **Dải tuần** từ dữ liệu lịch có sẵn, kèm phiên bản điện thoại (cuộn ngang có nhãn, không tràn).
3. **Việc của bạn lên đầu, tiền xuống thẻ nhỏ.** Chuyển QR, nhóm nợ, hộp thoại chuyển khoản sang `/bills`; `/portal?bill=`
   và `useBillLink` vẫn mở khoản đúng (link trong thư đã gửi). Cập nhật e2e của Cá nhân và `pay-groups`.
4. **Dự án của bạn**: một hành động đọc mới `getMyProjects` (id, tên, đã xong, tổng, việc còn lại của tôi), tính từ bảng
   công việc theo cùng quy tắc `taskAccess`, không đọc từng dự án một. Thêm vào hợp đồng, `live/effects.ts` và test bất biến.
5. **Hoạt động**: hành động đọc mới `getHomeActivity` (tối đa 30 dòng, phân trang tiếp), hợp từ `task_activity`, thông báo
   gửi cho cả CLB, sự kiện và tài liệu, **lọc theo quyền đọc của người xem** trước khi trả (tài liệu có người đọc giới hạn,
   dự án không tham gia thì chỉ tên, như bảng quyền trong AGENTS.md). Test: người ngoài dự án và cựu thành viên không thấy dòng nào của dự án.
6. **Tài liệu.** `docs/decisions.md` (vì sao Trang chủ không còn mở đầu bằng tiền), cập nhật AGENTS.md ("Paying from a phone",
   "What a member owes" nói QR nằm ở Thu/Chi), `screen-prefetch.ts` cho các lần đọc mới.

### Kiểm thử và giới hạn

- Hàm thuần có test Vitest; e2e Playwright cho thành viên, quản trị, cựu thành viên, ở 390 px và 1280 px, sáng và tối (axe,
  tràn ngang, CSP). Chạy cả bộ `e2e/staging-qa`.
- Ngân sách gói: Trang chủ là một chunk riêng (lazy), không đưa vào entry (entry đang 149,2 / 150 KB).
- Mỗi lần đọc mới phải gần như miễn phí trên gói Cloudflare Free: một câu D1, có chỉ mục, không đọc từng hàng theo vòng lặp;
  đo số hàng đọc trên staging như Plan AU/AV trước khi chuyển lên production.
- Triển khai: PR vào `staging` trước, thử ở https://staging.hbac.io.vn, `main` chỉ sau khi bạn đồng ý.

### Phạm vi triển khai 02/12/2026

- Giữ `/portal`, tuần bắt đầu Thứ Hai. Dự án đang hoạt động của mình, tin chung đã gửi tới mình, sự kiện thuộc lịch của mình và tài liệu được đọc. Thẻ tài chính ẩn khi cả hai số bằng 0 với thành viên hiện tại.
- Chuyển nhóm thanh toán, QR và lịch sử vào `/bills?payment=1`. Link cũ chuyển sang đúng luồng. Thành viên mở sự kiện từ lịch tháng, người quản lý mở được trang báo cáo riêng.
- Dùng bố cục từ Kaneo làm tham chiếu cho lời chào, lịch tuần và hoạt động. Dùng các thành phần giao diện của HBAC và các quyền hiện có.

## Thông báo tự động: gửi ngay ở một phần, nhắc theo lịch ở một phần (đã chốt cách làm 02/12/2026, chờ duyệt để làm)

**Vấn đề.** Cài đặt → Thông báo tự động có hai thẻ cùng nói về một việc, mỗi thẻ một chỗ lưu:

- **Tác vụ tự động** (`SchedulesPanel`): công tắc và giờ chạy của 4 việc (một trong số đó, tóm tắt hằng ngày, bị bỏ theo lời bạn 02/12/2026) (`AUTO_REMINDER_*`, `ADMIN_REPORT_*`, `TASK_REMINDER_*`,
  `EVENT_REMINDER_*` trong `system_config`).
- **Gửi kèm mail** (`MailKindsPanel`): một công tắc mỗi loại thông báo, lưu chung trong `MAIL_NOTIFY_KINDS`.

| Tác vụ tự động | Công tắc "Gửi kèm mail" | Cái trùng |
|---|---|---|
| Mail nhắc sự kiện (`EVENT_REMINDER_ENABLED`) | Nhắc trước sự kiện (`EVENT_REMINDER`) | Hai công tắc cho một việc. Mặc định việc tắt (`false`) nhưng loại thư bật (`DEFAULT_MAILED_KINDS`), nên màn hình nói "có gửi mail" mà không có gì chạy. Thêm ô "Gửi mail nhắc trước" ở từng sự kiện là lớp thứ ba. |
| Nhắc hạn công việc (`TASK_REMINDER_*`, chỉ trong app) | Việc sắp đến hạn (`TASK_DUE`) | Cùng thông báo; giờ ở một thẻ, có gửi mail hay không ở thẻ kia. |
| Báo thanh toán chờ duyệt (`ADMIN_REPORT_*`, mail tóm tắt mỗi ngày) | Có người báo đã chuyển tiền (`PAYMENT_CLAIMED`) | Cùng người nhận, cùng chủ đề: mail ngay từng lần báo cộng mail tóm tắt hằng ngày. Hai việc khác nhau nhưng đặt xa nhau, không có chữ nào nói chúng bổ sung cho nhau. |

Nhắc thanh toán quá hạn (`AUTO_REMINDER_*`) không có cặp, nhưng là việc chỉ gửi mail và chung hạn mức 500 mail mỗi ngày.

**Hướng làm: chỉ đổi giao diện, không đổi dữ liệu.** Không có migration, không đổi khoá `system_config`, không đổi
`scheduled.ts`, `event-reminders.ts` hay `inbox.ts`: hành vi của hệ thống giữ nguyên, chỉ gộp chỗ cấu hình và nói rõ hơn.

### Giao diện mới: hai phần, theo lúc mail được gửi

Chốt theo lời bạn (02/12/2026): phần lớn mail báo là **ngay khi có thao tác** (khoản, thanh toán, giao việc, vai trò, sự kiện mới...), chỉ
mail **nhắc** mới theo giờ và ngày. Nên không xếp theo nhóm Tiền, Công việc nữa mà theo hai phần:

**1. Gửi kèm mail** (tiêu đề ngắn, một dòng mô tả: "Mail đi cùng lúc có thông báo").
 Mỗi loại một dòng: tên, ai nhận (`kindRow`), một công tắc **Gửi kèm mail** (`MAIL_NOTIFY_KINDS`). Không có giờ,
không có ngày: mail đi cùng thao tác, qua hàng đợi như bây giờ. Gồm mọi loại trừ `TASK_DUE` và `EVENT_REMINDER`.

**2. Nhắc theo lịch.** Chỉ 3 dòng, mỗi dòng có công tắc bật, **Giờ** (0 đến 23, giờ Việt Nam) và số **ngày** của nó; lần chạy gần nhất ngay dưới:

| Dòng | Giờ | Ngày | Có gửi mail không |
|---|---|---|---|
| Nhắc khoản quá hạn (`AUTO_REMINDER_*`) | có | quá hạn sau N ngày, nhắc lại mỗi N ngày, tối đa N lần | luôn mail |
| Nhắc hạn công việc (`TASK_DUE`) | không | **mốc nhắc trước hạn** (xem dưới) | công tắc Gửi kèm mail |
| Nhắc trước sự kiện (`EVENT_REMINDER`) | không | **mốc nhắc trước giờ bắt đầu** (xem dưới) | công tắc Gửi kèm mail |

Công tắc Gửi kèm mail của hai dòng cuối mờ, kèm chữ lý do, khi dòng đang tắt ("Cần bật nhắc"). Như vậy `TASK_DUE` và `EVENT_REMINDER`
không còn nằm trong danh sách "ngay khi có thao tác", nơi người đọc tưởng chúng cũng gửi ngay.

**Giới hạn của dòng đầu (nhắc khoản quá hạn), không đổi:** chạy theo giờ tròn, mỗi ngày một lần, không có phút, không chọn thứ trong tuần.

### Mốc nhắc trước hạn (hai dòng cuối), đã chốt

Nhắc thường là một mốc cố định trước hạn (30 phút, 1 tiếng), không phải "N ngày, vào giờ X". Mốc chọn nhiều được: 1 ngày, 3 giờ, 1 giờ,
30 phút, 15 phút. **Mặc định: nhắc trước 1 giờ.**

- **Mail nhắc là cài đặt của quản trị viên** (đã chốt): nhắc bật và gửi mail mặc định cho cả CLB (`EVENT_REMINDER_ENABLED` và `TASK_REMINDER_ENABLED`
  đều `true`, loại thư đã nằm trong `DEFAULT_MAILED_KINDS`). Ai không muốn nhận mail thì tắt "Thông báo qua mail" của chính mình trong Cài đặt (có sẵn).
  Hết cảnh "mail bật mà việc nhắc tắt".
- **Bỏ ô "Gửi mail nhắc trước" ở từng sự kiện** (đã chốt): form sự kiện không còn ô đó, `remindEventsDue` không còn lọc theo `events.remind_by_mail`.
  Cột giữ nguyên trong D1 (không dựng lại bảng), không ai đọc. Các sự kiện sắp tới từng bỏ tích cũng sẽ được nhắc: nói rõ trong PR.
- **Sự kiện.** Nhắc chạy trong lần kiểm tra **mỗi phút** đã có (`MAIL_CRON`, `mailTick`), không thêm lịch. Khoá mới `EVENT_REMINDER_OFFSETS`
  (phút, cách nhau bằng dấu phẩy, mặc định `60`). Truy vấn có chỉ mục trên `starts_at`, chỉ sự kiện bắt đầu trong khoảng mốc lớn nhất; đo số hàng đọc mỗi phút trên staging
  trước production (gói Cloudflare Free). Chống nhắc hai lần: bảng mới `event_reminder_marks (event_id, member_id, offset_minutes)`, claim trước như `remindEventsDue` đang làm
  (không sửa `event_reminders`: deploy từ chối migration dựng lại bảng). Nhắc "1 ngày trước" sẽ đến đúng giờ bắt đầu trừ 24 giờ, không còn "20:00 hôm trước".
- **Công việc, hướng B (đã chốt): thêm ô giờ vào từng việc.**
  - `tasks.due_time` (`HH:MM`, giờ Việt Nam, tuỳ chọn, cột thêm bằng `ALTER TABLE ... ADD COLUMN`, không dựng lại bảng; chỉ có khi đã có `due_date`).
  - Hợp đồng (`TaskInput`, thẻ và chi tiết việc), `sanitize` kiểm giờ thật, form tạo và sửa việc (ô giờ cạnh ô hạn, sửa tại chỗ như các ô khác, `TaskInline`), thẻ việc, lịch tuần và danh sách
    Trang chủ hiện giờ, so sánh "quá hạn" theo giờ khi có.
  - Việc **có giờ** nhắc theo mốc phút (khoá `TASK_REMINDER_OFFSETS`, mặc định `60`), trong `mailTick`, bảng `task_reminder_marks (task_id, member_id, offset_minutes)`.
  - Việc **chỉ có ngày** giữ cách hôm nay (`TASK_REMINDER_TIME`, `TASK_REMINDER_DAYS_BEFORE`, một dòng "Việc chỉ có ngày" trong dòng Nhắc hạn công việc), nên việc cũ không mất nhắc.
  - Người nhận như hôm nay: người được giao, người tạo khi chưa có ai nhận (Plan DE A), không nhắc việc đã xong.
- **Cũng đã chốt nhờ lời bạn:** gộp hẳn hai thẻ thành một (phần "Gửi kèm mail" và phần "nhắc theo lịch"), bỏ mail tóm tắt hằng ngày.

### Việc cần làm, mỗi mục một commit (làm theo thứ tự, mỗi mục hoàn nguyên được riêng)

1. **Bảng dòng** thuần trong hợp đồng (`NOTICE_RULES`): mỗi dòng là một loại thông báo (phần ngay) hoặc một tác vụ theo lịch, có loại thư (nếu có), tác vụ (nếu có), các ô giờ, ngày, mốc.
   Test giữ: mỗi `ScheduleJob` còn lại có đúng một dòng, mỗi loại trong `MAILABLE_KINDS` xuất hiện nhiều nhất một lần.
2. **`NoticeRulesPanel`** thay `SchedulesPanel` và `MailKindsPanel` trong `ClubSection` (giữ `schedule-form.ts`, `mail-kinds.ts` và test của chúng): phần "Gửi kèm mail" (một công tắc mail mỗi loại)
   và phần "Nhắc theo lịch" (Nhắc khoản quá hạn: giờ và ngày; Nhắc hạn công việc và Nhắc trước sự kiện: các ô mốc, công tắc Gửi kèm mail mờ kèm lý do khi dòng tắt).
3. **e2e** `mail-notify.spec.ts` và `settings-automation.spec.ts` theo giao diện mới (giữ test id `mail-kinds`, `jobs-save`; axe, 390 và 1280 px, sáng và tối).
4. **Bỏ tóm tắt hằng ngày** (`digest`): khỏi `JOBS`, `ScheduleJob`, `scheduled.ts` (`sendApprovalDigest`), panel, mẫu mail, test; khoá `ADMIN_REPORT_*` không xoá khỏi D1.
   Trước khi bỏ, đọc `ADMIN_REPORT_ENABLED` trên staging và production: nếu production đang bật, báo bạn trước.
5. **Sự kiện theo mốc**: migration `event_reminder_marks`, `EVENT_REMINDER_OFFSETS`, nhắc trong `mailTick`, bỏ ô "Gửi mail nhắc trước" ở form và hợp đồng; test thuần "mốc nào đến hạn lúc này" (không đồng hồ, không D1).
6. **Giờ hạn công việc**: migration `due_time`, hợp đồng, form, thẻ, lịch tuần, Trang chủ, e2e.
7. **Công việc theo mốc**: migration `task_reminder_marks`, `TASK_REMINDER_OFFSETS`, nhắc trong `mailTick` cho việc có giờ; việc chỉ có ngày giữ cách cũ.
8. **Chữ và tài liệu**: nhãn thẻ, `hint` trong `settings-sections.ts`, `AGENTS.md` (Scheduled jobs, Projects and tasks), `docs/decisions.md`.

### Giới hạn và rủi ro

- Ba migration cộng thêm (bảng hoặc cột), không có cái nào dựng lại bảng, nên workflow deploy chạy được tự động.
- Nhắc theo phút chạy mỗi phút: hai truy vấn có chỉ mục mỗi phút. Phải đo số hàng D1 đọc trên staging trước khi lên production.
- Bản ghi việc có thêm `due_time`: kiểm `taskAccess`, bản sao lưu việc bị xoá (`archived_records`), lịch (`getMyCalendar`) và xuất dữ liệu (`export`, không có cột nào là thông tin cá nhân) vẫn đúng.
- Trang là một chunk riêng (đã lazy); ngân sách entry 149,5 / 150 KB không được chạm.
- Triển khai: PR vào `staging`, thử ở https://staging.hbac.io.vn, `main` chỉ sau khi bạn đồng ý.
