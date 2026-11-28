# ROADMAP — HBAC Finance Hub

Tài liệu **định hướng** (chưa phải code) cho việc hoàn thiện dự án, viết dưới góc nhìn senior engineer. Phạm vi: backend Google Apps Script (`Code.gs`) + frontend single-file (`index.html`).

Cách đọc: các mục được xếp theo ưu tiên **P0 → P3**. Mỗi mục nêu **Vấn đề (file:dòng) → Ảnh hưởng → Hướng xử lý**. Số dòng tham chiếu theo `Code.gs` tại thời điểm viết — có thể lệch nhẹ sau khi sửa.

> Cơ sở: 2 lượt audit `Code.gs` (bảo mật/cấu hình + đúng đắn/đồng thời).

---

## 1. Tính năng yêu cầu: Giới hạn số lần nhắc (`MAX_REMINDERS`) — config được

> ✅ **ĐÃ IMPLEMENT** (commit feat/max-reminders). Mặc định `MAX_REMINDERS = 3`, `0 = không giới hạn`; auto-reminder tôn trọng trần (đọc count trước khi gửi), nhắc thủ công bỏ qua trần nhưng vẫn tăng `REMINDER_COUNT` qua helper `bumpReminderCounts_`; có ô cấu hình trong màn Cài đặt. **Cần redeploy Apps Script (New Version) để có hiệu lực.** Phần thiết kế dưới đây giữ lại để tham chiếu.

**Hiện trạng (trước khi sửa):** Không có giới hạn. `sendRemindersForOverdueBills()` (~761) gửi nhắc mỗi ngày cho mọi khoản còn `UNPAID` và quá hạn (`daysDiff > REMINDER_DAYS_THRESHOLD`). Cột `REMINDER_COUNT` (SplitDetail cột 8) được tăng ở dòng 804 **nhưng không bao giờ được đọc để dừng**. Nhánh thủ công `REMIND_UNPAID` trong `triggerBillAction` (~405–416) gửi mail nhưng **không** tăng `REMINDER_COUNT` → dữ liệu đếm không nhất quán.

**Thiết kế đề xuất (sẵn sàng implement):**

1. **Thêm config key** vào `CONFIG.DEFAULT_CONFIG` (`Code.gs` ~28–39):
   ```js
   MAX_REMINDERS: 3,   // 0 = không giới hạn (giữ hành vi cũ)
   ```
   Quy ước **`0` = gửi vô hạn**. `initializeConfigSheet()` sẽ tự thêm key vào sheet `SystemConfig` trong lần chạy tới.

2. **Chặn trong auto-reminder** `sendRemindersForOverdueBills()`:
   - Đọc 1 lần đầu hàm: `const maxR = Number(getConfigValue('MAX_REMINDERS', CONFIG.DEFAULT_CONFIG.MAX_REMINDERS));`
   - Trong vòng lặp, **đọc `prevCount` TRƯỚC khi gửi** (hiện đang đọc sau) và bỏ qua nếu đã đạt trần:
     ```js
     const prevCount = Number(splitData[i][7]) || 0;
     if (maxR > 0 && prevCount >= maxR) continue;   // đặt cạnh check `daysDiff <= threshold` (~789)
     // ... gửi email, rồi setValue(prevCount + 1)
     ```

3. **Nhất quán auto ↔ thủ công:** tách 1 helper tăng count dùng chung. Đề xuất hành vi: **nhắc thủ công (`REMIND_UNPAID`) BỎ QUA giới hạn** (admin chủ động) nhưng **VẪN tăng `REMINDER_COUNT`** để audit đúng. Auto-reminder thì tôn trọng `MAX_REMINDERS`.

4. **Tính nguyên tử (atomic):** chỉ tăng count khi `MailApp.sendEmail` thành công. Hiện đã gửi rồi mới `setValue` trong cùng `try` — nêu rõ rủi ro: nếu `setValue` lỗi sau khi mail đã gửi, count không tăng → lần sau gửi lại. Cân nhắc ghi count trước hoặc bọc kỹ.

5. **UI Settings** (`index.html`, `SettingsTab`): thêm ô số "Số lần nhắc tối đa (0 = không giới hạn)" trong card "Tự động hóa", lưu qua `updateSettings` (đã generic — tự nhận key mới, ghi vào `SystemConfig`).

6. **Triển khai:** sửa `Code.gs` → bắt buộc **Deploy → Manage deployments → Edit → New Version** mới có hiệu lực.

7. **Dọn config rác (kèm theo):** `INCLUDE_PAYER_IN_SPLIT` (dòng 31) và `ADMIN_REPORT_TIME` (dòng 35) có trong `DEFAULT_CONFIG` nhưng **không được đọc ở đâu**. → hoặc implement đúng ý nghĩa, hoặc xóa để tránh hiểu nhầm.

---

## 2. Lộ trình hoàn thiện

### P0 — Bảo mật & toàn vẹn dữ liệu

> ⚠️ Bối cảnh: portal (màn "Cá nhân") cố ý **public** để thành viên tra cứu nhanh không cần đăng nhập. Vì vậy các vấn đề dưới là **đánh đổi thiết kế**, nhưng vẫn là rủi ro thật cần xử lý nếu muốn lên mức production.

- **`confirmPayment` không yêu cầu mật khẩu** (425–451). → Bất kỳ ai gọi API đều **đánh dấu "đã trả" cho bất kỳ khoản nào**, vô hiệu hóa việc theo dõi nợ. **Hướng:** (a) đổi luồng "member báo đã trả → trạng thái *chờ duyệt* → admin xác nhận"; hoặc (b) ký link/token theo từng khoản (member chỉ confirm được khoản của mình); tối thiểu chống được giả mạo hàng loạt.
- **Endpoint public lộ dữ liệu**: `getData` (80), `getMemberDebts` (92), `getDashboardData` (152), `getUnpaidDebtSummary` → lộ **danh sách thành viên, email, số tài khoản, dư nợ**. **Hướng:** cấp token tra cứu theo member; tách dữ liệu nhạy cảm (email/STK) khỏi response public; dashboard/summary nên yêu cầu admin.
- **`verifyAdminPassword` gọi tự do** (956) → **brute-force** mật khẩu qua phản hồi boolean. **Hướng:** throttle bằng `CacheService` (đếm số lần thử theo phiên/khoá thời gian), hoặc bỏ endpoint này và xác thực kèm trong từng hành động admin.
- **Mật khẩu admin plaintext** trong sheet `SystemConfig` + default yếu `'1234'` (33). **Hướng:** băm + salt (`Utilities.computeDigest` SHA-256), bắt buộc đổi mật khẩu lần đầu, không ship default yếu.

### P1 — Đúng đắn & độ tin cậy

- **Thiếu `LockService`** ở `confirmPayment` (425) và vòng lặp reminder (782) — chỉ `createBill` có lock (336–377). → Race condition khi 2 request chạy đồng thời (ghi đè, đếm sai, đồng bộ trạng thái 2 lần). **Hướng:** bọc `LockService.getScriptLock()` quanh mọi read-modify-write trên Sheet.
- **Custom split không validate phía server** (328–332): tổng phần chia có thể khác tổng bill (frontend chỉ *cảnh báo* rồi vẫn cho qua). **Hướng:** server kiểm tra tổng & từ chối hoặc tự điều chỉnh phần dư.
- **Bill total không làm tròn** khi lưu (`data.totalAmount` nguyên trạng, 350) trong khi split dùng `Math.round`/`Math.floor` (321–323) → tổng bill và tổng split có thể lệch. **Hướng:** chuẩn hóa làm tròn tại một nơi.
- **Nuốt lỗi & báo nhầm thành công**: `logEvent` chỉ `console.error` khi ghi log lỗi (572); `sendEmailsForBill_` log INFO "đã xử lý" kể cả khi vài email lỗi (757). **Hướng:** trả về & log rõ *gửi thành công/thất bại bao nhiêu*; cân nhắc retry nhẹ.
- **Rollback từng phần**: `createBill` ghi row Bill trước, ghi SplitDetail sau — lỗi giữa chừng để lại "bill mồ côi". **Hướng:** validate đầy đủ trước khi ghi; hoặc dọn dẹp khi lỗi.

### P2 — Khả năng bảo trì & Trải nghiệm phát triển (DX)

- **Không có build / test / type / CI.** JSX biên dịch ngay trong trình duyệt (Babel standalone) → một lỗi cú pháp = **trang trắng**, chỉ thấy ở console. **Hướng:** trước mắt thêm bước kiểm cú pháp (transform bằng `@babel/standalone` — pattern đã ghi trong `AGENTS.md`); xa hơn chuyển sang build tối thiểu (Vite) + vài test (Vitest cho logic, Playwright cho UI) + GitHub Actions chạy check mỗi PR.
- **File khổng lồ**: `index.html` (~2k dòng) và `Code.gs` (~1k dòng) đều dồn vào một file. **Hướng:** tách component/module; quản lý Apps Script bằng **`clasp`** để version trong git thay vì copy-paste thủ công.
- **Hợp đồng API mong manh**: object `api` (index.html) và `switch(action)` trong `doPost` (Code.gs) phải khớp tay. **Hướng:** một bảng action dùng chung / sinh tự động / test hợp đồng để phát hiện lệch.

### P2 — Hiệu năng

- **Đọc toàn sheet mọi lần gọi**: `getDataRange().getValues()` ở `getMemberDebts` (101), `getDashboardData` (160), reminder (770)… kèm tìm tuyến tính. Tốn bộ nhớ & chậm khi dữ liệu lớn. **Hướng:** cache trong một request (vd `getAllMembers`), đọc theo range/chỉ mục thay vì quét cả sheet.
- **`getLogs.limit` không chặn trên** (~230) → giá trị lớn gây chậm/quá tải. **Hướng:** kẹp `limit` trong khoảng hợp lý (vd ≤ 500).

### P3 — Tính năng & mở rộng

- Trang lịch sử nhắc/audit cho admin (đọc `SystemLog` + `REMINDER_COUNT`).
- Xuất Excel/CSV báo cáo nợ.
- Hỗ trợ nhiều quỹ/CLB (multi-tenant).
- Kênh thông báo bổ sung (Zalo/Telegram) khi chạm quota Gmail (100 mail/ngày).
- i18n (hiện cứng tiếng Việt).
- Cân nhắc DB thật (Supabase/Firestore) nếu vượt giới hạn Google Sheets hoặc cần truy vấn phức tạp.

---

## 3. Quick wins (ưu tiên làm trước — nhanh, giá trị cao)

1. ~~`MAX_REMINDERS` config + làm nhánh nhắc thủ công nhất quán (mục 1).~~ ✅ Xong.
2. Thêm `LockService` cho `confirmPayment`.
3. Validate tổng custom split phía server.
4. Kẹp trên `getLogs.limit`.
5. Dọn 2 config rác (`INCLUDE_PAYER_IN_SPLIT`, `ADMIN_REPORT_TIME`).
6. Thêm bước kiểm cú pháp JSX vào quy trình trước khi deploy.

---

*Tài liệu định hướng — cập nhật khi hoàn thành từng mục. Mọi thay đổi `Code.gs` cần redeploy New Version trên Apps Script; thay đổi `index.html` cần redeploy Vercel.*
