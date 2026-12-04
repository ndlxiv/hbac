# Decisions

Business and architectural decisions that have been settled. **This file
outranks the code and every other document** when they disagree — the code
shows what is, this shows what was chosen and why.

Add to the top. Include the date and the reasoning, not just the outcome.

---

## 2026-12-04: Tabs carry no status dots; work waiting is a dot in the corner (Plan EA)

Chosen by the user. No tab on any screen has a coloured status dot. Where a tab has work waiting (Xử lý, Cần xử lý,
Hộp thư) it carries one red dot at its top right, without the number. On Thu/Chi the Tạo khoản button shares the tabs’
row and "Của tôi / Toàn CLB" is a choice in the list’s head, not a second row of tabs.

## 2026-12-04: Cài đặt stays a dialog, with a Kaneo-style head and tabs as sub-items (Plan DX part 5)

Chosen by the user from previews. Cài đặt is still the one dialog over any screen (Plan BY unchanged). Over each page a
thin path bar and, under it, the title with its buttons, one line and a centred column (tables take the width). The
tabs of Thành viên and Vai trò became sub-items indented in the left column, and Kết nối's grid of cards became rows in
two groups. Addresses (`settings`, `stab`, `connect`) and old links are unchanged.

## 2026-12-03: Club notifications can go to outside channels (Plan DV)

Holders of `settings.manage` configure ntfy, Discord, Telegram and generic HTTPS channels. The Worker only
sends outbound requests. In-app updates continue over TaskHub WebSockets. The D1 outbox deduplicates each
event per channel and retries within the existing scheduled Worker. `WEBHOOKS_ENABLED` pauses automatic delivery.

News leaves only for the whole club; approval notices use fixed titles and links. Whole-club news can carry a
short excerpt. Authors keep personal details out of that prose; the Worker removes common contact-number,
email and link patterns and excludes the document author's name from its own message. Channel secrets are
encrypted at rest. Staging uses separately configured channels and marks every title `[Staging]`.



## 2026-12-03: One finance screen and grouped tabs (Plans DT and DU)

- Finance opens at /bills, including when empty. Khoản, Thanh toán and Xử lý share one shell. Xử lý keeps the server's per-bill work and the two queues of Plan BV, without a new permission. Thanh toán keeps server pagination for paid history.
- New payment and work links use `?section=payments` and `?section=work`. The old payment flag and /approvals remain compatibility entries. The Thu/Chi menu carries the work dot, and the Xử lý tab carries the distinct bill count.
- Tab rows and single-choice view filters share one shallow rounded surface, with a raised selected item. Retain list/status filter semantics and the phone filter sheet. Public news and member events are included.

## 2026-12-02: The member home puts club work first

Trang chủ is on `/home` (moved from `/portal`, asked by the user 02/12/2026; `/portal` and its query, `?bill=` included, answers 301 through `legacyPath`, so mail and notifications already out still open). It starts with this week's calendar and what the member needs to do. Project cards and task activity cover projects the member belongs to. The activity feed uses the member's inbox, calendar audience and document access. Payment groups, QR codes and payment history live under Thu/Chi. Old payment links still reach the payment view. Former members keep their payment actions and inbox.

## 2026-11-29: An article has one way back, to Tin tức

Asked by the user: "Về trang chủ" beside "Tin tức" was two back buttons. An article keeps only "Tin tức"; the header's
logo goes home. This narrows Plan BR (27/10/2026) for articles; the news list and the HBAAC page keep "Về trang chủ".

## 2026-11-29: No Tuyển thành viên page (Plan DF)

- The /join page, its menu and footer links and the home page's recruiting strip are removed; the club announces
  rounds on its Fanpage. Old links (`/join`, `/#join`, sent in mail and shared posts) land on the home page with a 301.
- Kept: the "Đợt tuyển" period kind in Dữ liệu phân tích and the "Tuyển thành viên" mail template (club data).

## 2026-11-29: Roles without overlap; Thành viên and mail in two; one-time grants by role and Ban (Plan DG)

- Outside the core (Quản trị viên, Ban Chủ nhiệm, Thủ quỹ) each permission sits in one role: Trưởng ban, Phó ban by
  position; Đăng bài (given to a few people by hand), Phụ trách sự kiện, Phụ trách tài liệu, Gửi mail by job.
- Every current member holds **Thành viên** (`mail.draft`): writes a campaign and asks for approval. `mail.campaigns`
  does everything, approves and sends ("Duyệt và gửi"), and hides a sent campaign from members. Every member reads the
  sent campaigns (never their recipients) and the articles' list.
- **A Ban may add a permission to a role, never grant one by itself** (changes the 30/09/2026 decision "a Ban only
  groups"): `role_team_permissions`, read in one place (`db/role-ban.ts`), only for holders of the role who are in the
  Ban now. Trưởng ban in Truyền thông lends **one article**, in Đối ngoại & Sự kiện **one campaign** (sent without
  approval); Ban Chủ nhiệm lends both to anyone. A grant ends once used, after 3 days unused, or when taken back.

## 2026-11-27: The public pages' words are fixed in the code (Plan CJ)

Asked on 27/11/2026 ("lược bỏ phần Nội dung trang cũng như bỏ phần quyền liên quan, phần nội dung hiển thị landing là
fix cứng"). This replaces Plan AN's choice (30/09/2026) of editing the home page, Tuyển thành viên and HBAAC copy on the
web: `SITE_CONTENT` in `shared/contract/src/site-content-data.ts` holds what production showed that day (money
written with a space before đ, as everywhere), the pages and `seo.ts` / the sitemap read it, and a change is an edit
of that file and a deploy. Gone: Cài đặt → Nội dung trang, the permission `site.manage` (taken from "Biên tập trang
công khai" and "Ban Chủ nhiệm", who keep their other permissions), the actions `getSiteContent` (public),
`getSiteContentForEdit`, `updateSiteContent`, `listSiteMedia`, `uploadSiteImage`, and the table `site_content`
(migration 0051, a copy exported first). Six public actions remain.

## 2026-11-27: The mail quota counts mail sent from the web, against Gmail's own 500; a sent campaign stays (Plan CH)

Asked on 27/11/2026 ("Hiển thị chính xác hạn mức còn lại", "tổng"; then "chỉ tính trên các mail được gửi qua web, gửi
thủ công có sao đâu"). Google exposes no live count of a Gmail account's quota, so the system counts what it sends
itself (campaigns, a khoản's mail, codes, invites, tests) and nothing is kept back for mail sent by hand: the default
daily limit is Gmail's own 500 (Workspace 2,000, set per account), and the queue stops exactly there. The mail screen
and Cài đặt → Email show "Còn N lượt" in total over the accounts, then each account's sent of its limit.

Asked the same day ("Xóa được đợt gửi mail nữa", "đã gửi rồi thì không thể xóa"): a campaign can be deleted from the
list as well as its page, only while it has reached nobody (a draft, a scheduled one, or one that failed for everyone);
one that reached anyone is the record of what went out and stays. Duplicate it to start again.

## 2026-11-26: Replies to a campaign are read and answered on the web (Plan CG 7)

Asked on 26/11/2026 ("có giải pháp nào để xem được mail phản hồi trên web luôn không và reply"); the user chose
Cloudflare Email Routing into the Worker over reading Gmail by IMAP or the Gmail API. While an inbox address is saved in
Cài đặt → Email, a campaign mail's Reply-To is that address with "+" and a signed token for its recipient; the
`email()` handler files a reply under its campaign and person and forwards the original to a verified address. Answers
go from the campaign's account as plain text, threaded (In-Reply-To, References). This is the second unauthenticated
write after the password-reset link: see rule 12 of `.agents/rules/public-surface.md`. Kept 90 days. Setup:
`docs/mail-replies.md`.

## 2026-11-26: Two sending accounts; a campaign chooses its sender and how it ends (Plan CG 3 to 5)

Asked for on 26/11/2026 ("Hạn mức gửi mail, thêm mail để tự động chuyển được mail gửi đi", "tuỳ chỉnh nội dung, chữ ký
thay vì mặc định"; the user then said: a second account, choose the sender's name and address, the closing line shown or
hidden and its words edited). Cài đặt → Email holds a main and a backup account, each with its own daily budget; the
queue sends from the first with room and, when one answers with its limit, holds that one an hour and sends the same
mail from the other, so nobody is mailed twice; it stops only once both are out. A campaign or template may name an
account (then it waits for that one), a display name, a Reply-To, a plain-text signature and the closing line.

**This changes the decision of 16/10/2026** that the line saying why the reader gets it is always added: it is on by
default and may now be reworded or turned off per campaign or template; turning it off is flagged on the Kiểm tra step
(advice, not a block), since the line helps a mail past spam filters.

## 2026-11-26: An administrator can delete a khoản for good (Plan CG 1)

Asked for on 26/11/2026 ("Admin có quyền xoá hoàn toàn khoản thu chi"). Huỷ khoản stays the everyday way out: the
record stays, marked cancelled. Deleting is for a khoản that should never have been there (made twice, a test). It is
the permission `bills.delete`, administrators only (`adminOnly`, like `members.delete`), the action `deleteBill`: a
reason and the khoản's number typed back, then one batch deletes the bill, its splits, receipts' rows, mail queue and
history go with it (`ON DELETE CASCADE`), `rejection_history` in the same batch; a receipt's file leaves R2 once no
other khoản holds the same bytes. The log keeps one `DELETE_BILL` line (what, how much, who fronted it, how many paid,
why), the only trace left. Money already paid or paid back is not refused but warned about: the figures change with it.

## 2026-11-20: Every write says what it does to other people's screens (Plan LIVE)

Asked on 27/10/2026 ("hoàn thiện phần webhook cho các tính năng"); the user left the way to us, and it stays the
WebSocket the app already holds (Durable Object `TaskHub`), no HTTP webhook, no new public door. `api/src/live/effects.ts`
lists every write of the contract once: it pushes "read again" topics (`{ kind: 'stale', topics }`, names only, never
data), or goes through an existing push (bill, board, inbox, an event's own channel), or tells nobody, with the reason.
A test fails on a write missing from it. Topics reach only those who may read them (`TOPIC_READERS`): the members list
everyone who can sign in, events and documents current members, the rest the holders of a permission; locked members
never. `TASKS_LIVE_ENABLED = 'false'` turns it off with the rest of the channel. Mail progress during a cron send is
still polled (no write by a person moves it).

## 2026-11-20: Data for the club's analysis (Plan U, parts 1 to 3)

Approved on 28/09/2026, rewritten on 27/10/2026 in Plan BO (the Ban of Plan AL replaces "chức vụ"), done on 20/11/2026,
migration 0048. An event and a project carry the Ban leading them and those taking part: a label for the reports, it
adds nobody. An event keeps who was invited from its start or its first check-in (the hourly job takes the lists of
started events), and attendance counts against that list, so a member who changes Ban or leaves does not move old
rates; an edit of the audience lets the list go and it is taken again. What screens delete leaves a copy in
`archived_records` (events with their check-ins, a check-in undone, tasks, projects, withdrawn announcements, the shares
a khoản had before an edit); screens still delete as before. Sign-ins, documents opened and notifications opened are
counted in `activity_events`, ids only. Periods (school year, term, recruitment, exams, a big event, other; they may
overlap) and export keys are `analytics.manage` ("Dữ liệu phân tích", given to no role by default: administrators hold
it). Thirteen CSV tables are built each night after midnight (and on "Dựng lại ngay") into R2 under `export/`, never a
key the public routes serve, and read at `/api/export/<table>.csv?key=…`: a key is shown once and kept as its SHA-256,
lives a year, can be revoked, and stops when its holder can no longer sign in or loses the permission; every read is
logged. No table carries an email, a phone number, a bank detail or a password. Times stay Vietnam time as stored.
Cố vấn are exported like any member, with their Ban, so a report leaves them out by filtering on it (the open point
of 27/10/2026 is left to the report, not fixed in the data).

## 2026-11-20: One set of words (Plan BE)

The six choices of Plan BE, accepted on 27/10/2026 in Plan BO, done on 20/11/2026 on top of what Plan BS began:
"việc" for task, "email" for an address and "mail" for what the system sends, "điểm danh" for check-in, the status
words of `labels.ts` (one source for every screen), money as "100.000 đ" (`formatMoney`), "liên kết" for link. Only
words changed: logic, addresses, error codes, permission keys and stored content stay. The public pages keep their own
voice. Two tests refuse the retired words.
## 2026-11-20: Bills tightened (Plan AR)

Approved on 27/10/2026 in Plan BO, done on 20/11/2026. Option (c) of 01/10/2026: an approver's own khoản is not stopped,
the other approvers are told at once. Paying the club's money back is its own permission, "Chi quỹ CLB" (`fund.pay`),
always with the transfer attached; every role that could pay back keeps doing so (migration 0047). A re-split of an
open khoản goes back to approval whoever edits it. Overdue counts from the day a khoản opened. A confirmation is the
payer's to take back for 30 days, an approver's after. An approver records shares for a payer whose account is locked,
always with a reason (an exception to "only the payer confirms", 28/09/2026). Dropped on the user's word: the large
amount threshold (5.000.000 đ) and the 90-day limit on a khoản's date. Trưởng ban approves bills; Phó ban does not;
paying the fund back stays with Ban Chủ nhiệm and Thủ quỹ.
## 2026-10-27: The system always keeps at least one administrator who can sign in (Plan BU)

Asked by the user ("hệ thống phải luôn có 1 admin", "ít nhất 1"). An administrator is one definition,
used everywhere: holds the system role, is not locked out, is a current member (not alumni) and has a
password (someone invited who never set one cannot sign in). Taking the role, locking, making someone
alumni and the gen wizard all refuse a change that would leave none, with one message. The check is the
last statement of the write batch (`adminGuardStatement`, table `admin_guard`, migration 0046 (written as 0041 on 27/10/2026, merged 20/11/2026)): it
inserts NULL when nobody valid remains, the NOT NULL fails and D1 rolls the whole batch back, so two
requests that each remove "the other" administrator cannot both succeed (the friendly pre-check alone
could not promise that). Cài đặt → Vai trò says "Chỉ còn 1 quản trị viên, nên giao thêm một người" to
holders of `roles.manage` when only one is left. A hand-made SQL change is not stopped; the runbook in
`.agents/rules/deploy.md` says how to restore one.

## 2026-11-05: Paying from a phone opens the bank's app; no public privacy page for now (Plan BZ)

- A phone cannot scan its own screen, so the transfer dialog opens the bank's app through VietQR's deeplink, saves
  the QR as a PNG and offers each detail to copy. The app list is written in the code (`lib/bank-apps.ts`), not read
  at run time: no new address in the CSP and nothing to fail while paying; autofill support grows, so read it again now and then.
- The user's word: the system is internal and not public, so a public privacy page and onboarding wait. What was
  found stays known: member bank details go to `img.vietqr.io` to draw each QR, and there is no notice or consent.
- Not changed: the board stays the default on Công việc. The analysis proposed the list, but a phone's board is already one column at a time.

## 2026-11-05: Every setting in one popup, and a phone kept to the list (Plan BY)

- **Cài đặt is one popup over the screen, holding every setting** (the user's word, as Claude's settings,
  "kết hợp với modal"): the member's own and the club's, Thành viên and Nội dung trang included, a modal over it
  for what a section does beyond its fields. This replaces the full-page Cài đặt of 18/10/2026, and it is
  against the guidance read (Nuxeo, Infor: a big table and nested modals belong on a page), said to the user
  and decided by them; the cost is kept down by a wide popup and never a third layer.
- Everyone has Cài đặt in the menu, since it is the one place for their own account too.
- **☰ stays apart from the account picture.** First proposed merged; research on hidden navigation turned it
  round: screens hidden behind a picture are harder to find.
- **A phone's short choices are bottom sheets, its filters one button with a chip, "+" what can be created**
  (sources in Plan BY of implementation-plan.md). NN/g also says the reach argument for sheets is largely wrong,
  so it is not the reason here: the reasons are the context kept in view, room for a title and larger rows.
- **Actions used constantly stay on the row** (Check-in hộ): a sheet would slow what is done dozens of times in a row.
- Not done: Vietnamese names for the log's action codes, swipes and long presses.

## 2026-11-05: Pages only where a list really grows; a list that fits has no bar (Plan BX)

- The user's report from a phone: a list of one row still showed the rows-per-page choice, and the bar took
  too much room. Pages had been put on every list (Plan BK), short ones included.
- **No pages:** Duyệt (the user's word: few khoản wait on anyone), Điểm danh of one event, Thông báo
  đã gửi. **Pages stay** on Thu/Chi, Cá nhân, Sự kiện, Thống kê, Bài viết, Cài đặt Thành viên, Thư viện ảnh,
  Nhật ký, a campaign's recipients and Gửi mail's campaign list (kept on the user's word, 05/11/2026). Those
  were sorted by what each list is, not by counts: reading production's numbers was not available then.
- **A list that fits one page has no bar.** On a computer the rows-per-page choice stays only when it is a
  choice (several pages, or a larger size the member picked, so they can go back).
- **A phone has no rows-per-page choice** and always 10 rows a page (approved 05/11/2026), ignoring a size
  remembered or in the address: with no choice to go back with, someone who once picked 100 would stay there.
- Duyệt reads the server's most (100 at once). Past that it says so and points at the search, which reaches
  every khoản, so nothing is hidden in silence; the API did not change.

## 2026-10-28: The khoản dialog has no foot of buttons, one light "Xác nhận" per waiting row, and Chọn is a bar at the head of the list (Plan BW)

- After a review of screenshots (the main work sat below the fold, four filled buttons at once, a floating bar
  stacked on a foot) and the BKO document dialog as reference: Sửa and Nhắc N người chưa trả (the user's word,
  28/10/2026) go in the khoản's ⋯ menu with Gửi lại thông báo and Huỷ khoản; the record sits in a tabbed panel
  at the right; each waiting row has one light "Xác nhận" (the user chose it over Chọn only).
- Choosing several is a bar that takes the list head's place and sticks to the top, with the tick in the
  picture's place; no floating bar, none at a dialog's foot. Done for the khoản's dialog first (the user's word);
  done 28/10/2026 also for Cài đặt → Thành viên and for Duyệt "Cần xử lý" (Duyệt N khoản, Từ chối N khoản, Đã hoàn N khoản, one kind
  at a time, one question for the whole choice, each khoản through the same server rules as one); confirming shares is not chosen
  in bulk there, it is done person by person in the khoản's own Chọn. Also done the same day, as the user asked to finish the plan: Thông báo
  ("Đánh dấu đã đọc N"; an announcement asking for confirmation is never chosen) and Bài viết (Gỡ N bài xuống nháp, which also ends a
  schedule, Chuyển N bài sang a category, Xoá N bài, in the ⋯). Then also Thu/Chi, Của tôi ("Nhắc N khoản", each through the same once-a-day rule) and the Gửi mail campaign list
  (Tạm dừng N đợt or Gửi tiếp N đợt, one kind at a time). And a campaign's recipient table ("Gửi lại N người lỗi"): no new action, `retryCampaign` takes an optional list of recipient
  ids (at most 50) and puts exactly those failed ones back, a paused campaign keeping them held; without the list it retries the whole campaign as before.
  Left out on purpose: the member pickers of forms (Ban, Sự kiện, Gen & bàn giao), which choose a value for a form, not rows to act on.

## 2026-10-27: Taking a confirmation back needs a reason, and the khoản's history is whole (Plan BV)

- The payer may take back a confirmation, a reported one or a cash one, in every case; the reason is
  required (at most 300 characters), goes to the history and to the member.
- History is recorded step by step (migration 0043, `bill_events`, back-filled from the log) and every member
  on the khoản reads all of it, reasons included. Cá nhân opens the khoản's dialog for that.

## 2026-10-27: Duyệt is Cần xử lý and Đã xử lý, one row per khoản, work done in the khoản's dialog (Plan BV)

Decided with the user, replacing the tab layout of Plan BT:

- Duyệt has exactly two tabs. Every action on a khoản (approve or reject a new one, confirm a share,
  pay a reimbursement back) happens in its dialog, and its badge changes there.
- Paying a share is one flow: the member reports, the advancer confirms. The advancer cannot confirm
  before the report; recording a cash payment nobody reported is kept in the person's ⋯ menu behind a
  warning. The QR is an aid to paying, not a step or a state.
- "Chưa thu" moves to Thu/Chi as the chip "Còn người chưa thanh toán" (khoản the member created or
  fronted). "Khoản người khác" becomes "Toàn CLB" on Thu/Chi, view only, for holders of
  `bills.viewAll`; other members never see another member's khoản.
- Đã xử lý counts only what the person did themselves, from migration 0042 (`bills.approved_by`),
  back-filled from the log where the name is unambiguous.
- The red dot on Duyệt carries no number; the number is on the tab.
- No coloured vertical bar on rows or notes: the "Chi từ quỹ" chip says it.
- Why: members could not tell where to act or whether a share was theirs to confirm; the dialog now
  shows what to do, the people and the history in one place.

## 2026-10-27: Duyệt has two tabs, the member's khoản live on Thu/Chi, a permission for the club-wide view (Plan BT)

Asked by the user ("Lược bớt", then settled in parts). Duyệt is **Chờ tôi** and **Đang thu**; a fund
reimbursement is a khoản like any other, drawn differently (violet edge, "Chi từ quỹ"), not a tab. The list
of what a member created moved to Thu/Chi (`/bills`, "Khoản của tôi"); the menu opens it, or the form at
once for someone with nothing created and no draft; the "+" buttons open the form; creating returns to the
list. Former members keep the list, not the form. The club-wide pending payments (92 rows on production)
are a permission, `bills.viewAll`, not a role's name: the system role holds it, nobody else is granted it at
deploy, and `getClubBills` needs it (it was `getAllPendingPayments` until Plan DK, 30/11/2026, which lists every khoản). Approvers still see Duyệt khoản mới and Quỹ trả người ứng by
`bills.approve`. Where a khoản stands reads one way everywhere (`bill-stage.ts`): Chờ duyệt, Đang thu, Đã thu
đủ for a shared khoản; Chờ duyệt, Chờ hoàn ứng, Đã hoàn ứng for a fund payment; "duyệt" only ever means
approving a new khoản. The six old `?tab=` names still work (`legacyTabTarget`).

---

## 2026-10-27: "Nợ" and "bill" are retired from what people read; the create button is "Thu/Chi" (Plan BS)

Asked by the user, then approved ("Duyệt"). "Nợ" is gone: a member's side is "khoản cần thanh toán", the
other side "khoản chưa thanh toán" ("Chưa thanh toán cho bạn" on Cá nhân), a reminder is "nhắc thanh toán".
"Bill" is "khoản" everywhere a reader sees it (screens, mail, in-app notifications, server messages), and
the button and menu that create one read "Thu/Chi" (the user's pick over "Tạo khoản thanh toán"; the submit
button says "Tạo khoản"). Code, tables, addresses (`/create-bill`, `?bill=`) and test ids keep `bill`.
Toasts no longer start with "Lỗi:" or end with "!". Tests hold all of it; the table is `docs/wording.md`.
"Khoản" already counted a person's part of a bill ("3 khoản"); a part of a khoản is "phần của khoản".

---

## 2026-10-27: A visible way back to the home page, "Tỷ lệ điểm danh", one width for Thông báo (Plan BR)

Asked by the user. (1) Every public page reached from the home page shows "Về trang chủ" (arrow, text, the
shared `BackHome`): the news list, an article, `/join`, and the HBAAC header, menu and footer. This
supersedes the 30/09/2026 decision that the club logo alone is the way back from HBAAC; the logo stays.
The wording is the one already used on the sign-in screen and the closed recruitment page, not "Về HBAC"
(it reads like a trip to HBAAC). (2) Cá nhân says "Tỷ lệ điểm danh", not "Điểm danh gen này". (3) Hộp thư,
Gửi thông báo and Tự động share `ui.page.manage`, so the tab bar and cards do not jump between tabs.

---

## 2026-10-27: The sign-in screen swims the home page's school of dolphins (Plan BP)

Asked by the user: the dolphins on the sign-in screen should be the ones on the landing page. The 3D video
loop of Plan BG is replaced by `DolphinSchool` on the left half (and on the phone's navy band, in place of
the faint CSS dolphin); same boids, pointer and click as the home page. The user then chose this canvas school
over a three.js trial (water shader and a CC0 3D model, Plan BQ, dropped) and asked for the stop button to go:
the school keeps swimming (still under reduced motion), as on the home page. The video files stay in the repo,
unused.

Same day, also asked: no explanatory filler in the sign-in messages. `LOGIN_FAILED` no longer says to wait 15 minutes;
`LOGIN_LOCKED`, `OTP_EXPIRED`, `OTP_LOCKED` and the "code sent" toast lose their trailing "try again later / ask for a new
code / check your inbox" sentences (the buttons say it). Messages that carry the only way forward (`NO_PASSWORD_SET`,
`RESET_LINK_INVALID`, `BOT_CHECK_FAILED`) keep theirs.

## 2026-10-27: Handover notes are removed, table included (Plan BO)

The note a role holder wrote for their successor (profile, Gen screen, `getHandoverNotes` and
`saveHandoverNote`, the "role changes hands without a note" warning of the gen wizard) is gone, and migration
0039 drops `handover_notes`. Decided by the user (asked which of: keep the data, drop the table, or hide only):
drop the table. What was written cannot be restored except from a backup or D1 Time Travel, so take one before
the migration reaches production (`deploy.md`). The gen wizard itself and `role_history` are untouched.

## 2026-10-24: The home page's news section shows one row of the newest, then "Xem thêm"

Asked by the user: the covers of the home page's news loaded slowly. The section now shows
one full row at each width, two cards on a phone and a tablet, three from lg
(`public/sections/latest-news.ts`), never a card left alone on a last row; the server still
sends the three newest (`LATEST_NEWS_LIMIT`, the filter seo.ts writes into the HTML), and the
card a width does not show is hidden with CSS, so its lazy cover is never fetched. A centred
"Xem thêm" under the cards goes to /news, always shown (the full list is more than these
cards: every article, by category), and replaces the "Tất cả bài viết" link beside the title.
A card's cover offers only 480 and 800 px copies (`srcSetUpTo`): a phone at 3x took the 1280
copy for a 358 px card. Covers fade in once loaded and fall back to the club's placeholder if
neither copy nor original loads.

## 2026-10-19: Rows per page are a fixed number for the window's size, not measured (Plan BL)

Plan BK offered "Tự động" in the rows-per-page select and made it the default: the page
measured the screen under the list's top and fitted as many rows as it held. Decided by the
user: drop it. The select offers 10, 20, 50 and 100 only, and until a member picks one the
number comes from a fixed table in `defaultPageSize` (`lib/paging.ts`): 10 on a phone, a
tablet and a short laptop screen (under 800 px tall), 20 on a computer screen (1024 px wide,
800 px tall and up), 50 on a large display (2560 x 1300 and up). A member's own pick still
wins and is still remembered per list. An old `?size=auto` or a saved `auto` is not an error:
it is not a size any more, so the default of the window applies.

## 2026-10-17: Switching the recruitment round off closes /join, not only its links

Before, switching the round off hid the menu, footer and home-page links, but /join
still showed the whole page (benefits, audience, FAQ) with a "no round now" line, and
stayed in the sitemap. Decided by the user: an old link to /join now shows only that
the round is closed ("Đợt tuyển thành viên đã đóng"), where to follow the club and the
way home; no content of the round, no form. The page answers 200 with
`X-Robots-Tag: noindex` and its own title, and the sitemap leaves /join out, reading the
switch through `getSiteContent` (site_content only). Switching it back on restores the
page; public pages are cached 60 s at the edge, so either change shows within a minute.

## 2026-09-30: The HBAAC page is rebuilt from the Claude Design mock; people's photos on it are an exception (Plan AN)

- **Only the HBAAC page** (`/hbaac`) is rebuilt now; the club home page and
  /join keep their design until a later plan.
- **Photos of judges and competing teams may appear on the HBAAC page.** They
  are the organisers' own published material (the posters and cards already on
  the club's Fanpage), uploaded to the library by an editor for the page. They are
  never members' avatars and never joined to an account, and the page still reads
  `site_content` only. "No public page shows a member's picture" keeps meaning
  account avatars.
- **Registration stays a Google Form** and the recap stays a YouTube or Facebook
  link, played only when pressed: no public write, no 235 MB video on R2.
- The reach figures (views, interactions, sign-ups, audience) replace the
  dataset figures in the sketch.

## 2026-09-30: Live notifications, articles independent of the library, mail templates (Plan AM)

- **Every notification pops up at once** (top right) for its recipient, over one
  live channel the app opens when signed in; the task board uses the same one.
  Alumni get a channel for their own notifications, never the board.
- **An article keeps its pictures.** Deleting a picture from the library takes it
  out of the library only; the file stays while an article or unsaved draft shows
  it, and goes once nothing does. The same bytes are one file (content-addressed),
  so "the article's own copy" costs no extra storage. Supersedes "an image a post
  uses cannot be deleted".
- **Mail templates are the club's**, edited on the web; the four fixed in code are
  rows now. A mail's frame (colour, top line, own line) is edited with it; the
  footer's "why you get this" line always stays.

## 2026-09-30: Roles carry permissions; a Ban (group) is only a filter

- A member may hold several roles; each role carries its permissions, and a
  member's permissions are the union of their roles'. Nothing else grants access.
- A **Ban** (group) classifies members so that features acting on many people
  can pick them quickly (recipients, adding to a project, filters). It grants no
  permission and narrows none. The club's ban today: Chuyên môn, Đối ngoại & Sự
  kiện, Truyền thông, Chủ nhiệm, Cố vấn.
- This supersedes "the committee structure (ban theo khoá) is roles by nature"
  (25/09/2026) and "Trưởng/Phó ban will see their team" (28/09/2026). Details and
  open questions: Plan AL.

## 2026-09-29: Tasks in real time, simplified (Plan AJ)

- Others' task changes and comments reach every open board in under a second,
  through one Durable Object for the club (`TaskHub`), carrying the change itself.
  Pushing content is allowed because every current member reads every project
  (27/09/2026); alumni and locked members get no ticket and are disconnected.
- The person acting sees comments, moves and deletes at once; edits and new
  tasks wait for the server (about 0.3 s) so a refusal never loses what was typed.
- Left out on purpose: who is viewing or typing, simultaneous editing of a
  description (the last save wins, as before), offline editing, instant nav
  counts (the 60 s poll stays). A project change only asks boards to read again.
- Why: the board polled every 15 s and a write took 1.2 to 2 s, so people pressed
  F5 all day and the feature was unusable with several people at once.

## 2026-09-29: The check-in QR lives until the presentation is closed

- The code shown on `/events/:id/present` works for as long as that screen is
  open and dies only when it is closed. The 30 s life after the last keep-alive
  is gone, and so is the keep-alive: the screen reads the list when it opens,
  when its live socket (re)opens and when the code changes, and polls every 5 s
  only while it has no live channel.
- Why: a projector laptop that slept or lost Wi-Fi for half a minute silently
  killed the code in front of a room of people, and the keep-alive was a
  request every 5 to 15 s per open screen for nothing else.
- Accepted: a tab that dies without closing (crash, battery) leaves its code
  working until the screen is opened and closed again; a forwarded link works
  for as long as the screen is up. A push lost in transit is no longer healed by
  the next keep-alive; it shows on the next reconnect or reopen.

## 2026-09-29: Members in Cài đặt, password-reset links, CSV import (Plan AG)

- **"Gửi mã đặt mật khẩu" became "Gửi mail đặt lại mật khẩu".** The mail holds a
  link; the member types a new password twice and is signed in. Needed a seventh
  public action (`resetPasswordWithLink`), accepted on purpose.
- **Only administrators send it**, always after a confirmation: a link that sets
  someone's password is a way into their account. An admin-only permission
  (`members.resetPassword`), so no custom role can carry it.
- **The link lives 15 minutes** and works once.
- **CSV only, fixed shape**: two columns, "Họ và tên" and "Mail". A file shaped
  otherwise is refused whole. No XLSX.
- Importing sends no mail (a 15-minute link would expire in an inbox); the people
  added come back selected, and the administrator sends the links when ready.
- Several members can be selected and acted on at once.

## 2026-09-29: Mail to people outside the club, from lists and forms

The club mails event registrants, partners and sponsors, applicants and HBAAC
teams, under 300 people a time, so Gmail's daily limit is enough. Lists are
pasted, CSV, or read from a Google Sheet; a watched Google Form sends a
confirmation to whoever filled it and/or tells the organisers. The system reads
the Sheet itself every five minutes (a service account) rather than an Apps
Script webhook: each new form is set up by sharing the Sheet, with no code and
no public endpoint; a few minutes' delay is accepted (Plan AB).

## 2026-09-29: A better article editor, alignment without HTML

Approved: alignment (a `:::center` block, never raw HTML, which stays off on
the public pages), undo that works after toolbar edits, paste from Google Docs
and Word keeping the formatting, tables/strikethrough/checklists, a link
dialog, captions, word count, scheduled publishing on the hour, and drafts
saved on the server as one types. A WYSIWYG editor storing HTML was rejected:
heavy, and it would reopen the injection risk that disabling HTML closes
(Plan Z).

## 2026-09-29: No account-wide cap on sign-in codes

- **The 30-codes-an-hour cap for the whole system is gone.** Once a year a whole
  intake is added at once and everyone sets a password the same day; the cap
  would have refused everyone after the thirtieth.
- What still limits it: one code per address every 60 seconds, the bot check on
  the sign-in screen (production), codes only ever sent to existing, unlocked
  members, and the mail provider's own daily quota. The trade accepted: someone
  getting past the bot check could spend that daily quota by asking for codes for
  many members' addresses.

## 2026-09-28: Tools and automatic jobs moved to where they are used

Out of Cài đặt: the debt report went to Thống kê → Quỹ (reports.view); resend
and remind went onto the bill and the overdue list (bills.approve); the
automatic jobs went to Thông báo → Tự động (settings.manage). No permission was
widened, with one deliberate addition: a bill's **payer** may remind its unpaid
people once per Vietnam day, since the money is theirs; the rule is checked on
the record in the handler (Plan Y).

## 2026-09-28: Thống kê for everyone; the members directory removed

Thống kê has two tabs: Thành viên and Quỹ. Everyone sees their own figures;
members.manage or reports.view see the whole club; the fund needs reports.view.
With teams (Plan U part 1), Trưởng/Phó ban will see their team and Ban chủ
nhiệm the whole club: a position narrows the figures one may read, it grants no
action. The directory tab had little value and was removed; profiles stay, and
member management stays in Cài đặt → Thành viên (Plan X2).

## 2026-09-28: Articles are written on a page with a full preview

The dialog editor, whose preview showed only the Markdown body, became a page
with a live preview of the whole article exactly as the site renders it (the
same component), in desktop and phone frames, plus the news card and the link
preview seen on Facebook and Zalo (Plan X5).

## 2026-09-28: Automatic jobs at the hour set in Cài đặt; site copy inside Cài đặt

The fixed 09:00 and 20:00 crons became one hourly cron; each job (debt
reminders, approval digest, tasks coming due) has a switch, an hour and its
rhythm in Cài đặt → Hệ thống, and shows its last run. Changing them needs no
deploy. "Nội dung trang" left the menu and is a tab of Cài đặt
(`/settings?tab=site`); the old addresses redirect (Plan X1, X4).

## 2026-09-28: Receipts in any picture format, but no HEIC decoder

Receipts accept any picture the browser can read, converted to WebP/JPEG as
they are picked, plus a camera tile on phones. HEIC (iPhone photos) works in
Safari, which reads it natively; in Chrome and Edge it is refused with a
"convert to JPG" message. Every browser HEIC decoder found (heic2any, libheif)
needs `unsafe-eval` or a blob worker; the user chose not to loosen the CSP nor
to isolate the decoder in a sandboxed frame.

## 2026-09-28: The workers.dev address is switched off

`workers_dev = false` (and `preview_urls = false`) for production and staging,
to save Cloudflare bandwidth. Safe because no member was ever sent a link to the
old address: before the Gen 5 import only test mail went out, and email links
use `PUBLIC_APP_URL` (`https://hbac.io.vn` since 27/09). Accepted cost: the
custom domain is the only way in; if it breaks, turning `workers_dev` back on
and deploying restores the old address.

## 2026-09-28: The bot check is always on show

The user asked for Cloudflare's checkbox to be required on sign-in and on the
forgotten-password screens. Turnstile has no mode that makes every visitor
click (Cloudflare decides who is challenged), so the nearest thing was chosen:
the widget is always visible, directly above the button, and the button (and
Enter) waits until it holds a token. A suspected bot must tick; a person usually
sees the box tick itself. The server check was already on for all three
actions and is unchanged.

## 2026-09-28: A staging copy, and no bill without a bank account

**Staging** (`staging.hbac.io.vn`, Worker `hbac-staging`) runs the same code as
production on its own database, KV, bucket and Durable Objects, so members can
try a change before it ships. **Every change is deployed to staging first**; the
user then decides whether it goes to production, which only ever runs code
already running on staging. Staging's data was emptied to one account (member
#1) the same day. `npm run staging:refresh` adds synthetic QA fixtures. On request,
`npm run staging:refresh -- --from-production` also uses common bill workflow shapes
filtered in production D1 to select additional synthetic scenarios. See the
[deployment runbook](../.agents/rules/deploy.md). By the user’s choice, **every
email goes to one address** (`MAIL_REDIRECT_TO`, a secret), its subject naming
the real recipient, and a staging Worker without that address sends nothing.
Sign-in codes land there too, so whoever holds that inbox passes them on.
**Staging has no bot check** (no widget on the screen, no `TURNSTILE_SECRET`):
the user does not want it there.

**Creating a bill needs a complete bank account** (bank, number, owner;
`bankComplete` in the contract), for its creator and for its payer, since every
transfer on the bill goes into the payer's account. Without one the create-bill
screen shows only a link to Cài đặt; the server refuses the same, and a bill's
payer cannot be changed to someone without one. Paying and approving are not
affected.

## 2026-09-28: One timezone: Vietnam time, stored

- Every time the system records is stored in **Vietnam time**, not only shown
  or exported in it: the club analyses its year in Looker Studio and Power BI,
  and one timezone end to end removes a whole class of off-by-7-hours errors
  (a bill made at 01:00 dated yesterday, a month's first hours counted in the
  previous month).
- Done by rebuilding every table in one migration (0021) while production still
  held almost no data; UTC instants were shifted by +7 hours.

## 2026-09-28: Documents page and activity statistics

- Tài liệu lists up to 20 accessible documents per page, with the query, category
  and page in the URL. Pinned documents on the default first page count toward 20.
- **Tài liệu** (`/docs`): the club's processes, forms, guides and rules, for
  current members only, never public (not in the sitemap, not read by any
  public handler). Separate from the news posts on purpose.
- `docs.manage` creates, edits, pins and deletes any document. Each document
  may also name **editor roles**, so a team keeps its own process up to date;
  they change the content only, never who reads or edits it.
- A document may be **limited to some roles**; anyone else gets a 404, as if it
  did not exist. Its editors and `docs.manage` always read it.
- Forms are **links** (Google Form, Doc, Sheet, Drive), never uploaded files.
  Version history is left for later.
- Activity statistics: your own numbers always; other members' and the club
  table only with `members.manage` or `reports.view`.

## 2026-09-28: Reimbursements from the club fund

- A member who spends for the club asks the **club fund** to pay back, from the
  create-bill screen ("Quỹ CLB hoàn ứng"). Approved like any bill; a holder of
  `bills.approve` then transfers the money and marks it paid back.
- **Never self-approved, never self-paid**, and never skipping the queue, even
  for an approver: money leaving the fund gets a second pair of eyes.
- To pay it back, approvers see the requester's **bank details and QR**. This is
  the one exception to "bank details are the owner's only", on purpose.
- Receipts are optional, private (not the public media route), and kept once
  the money has been paid back.

## 2026-09-27: RBAC review: acting on people, bills after approval, leaving

From a full review of access control:

- **Acting on a person needs every permission they hold**, as granting a role
  does. `members.manage` alone could otherwise change an administrator's email
  and take the account through "Quên mật khẩu".
- **An approved bill that is re-split goes back to approval** unless the editor
  could approve it; a new payer must be a current member; alumni cannot re-split.
- **Announcements are their sender's** (and the administrators'): withdraw,
  receipts and emailing.
- **Leaving is a soft delete and a revocation, nothing more.** The leaving
  itself happens off the system: no reason shown, no task summary, no notices.
  Alumni status, every role gone, out of every project and off unfinished tasks.
  A self-service "xin rời CLB" is not wanted; an admin does it.
- **Members' emails are for those who manage membership** (`members.manage`,
  `generations.manage`); the directory shows names, gens and roles. This
  overrides Plan D's directory, which showed emails to everyone.

## 2026-09-27: Dự án theo năm, lưu trữ, analytics, triển khai từ main

- **Team projects live one year.** When the gen changes, a team's project is
  archived (read-only, hidden under "Đã lưu trữ", still readable) and a new one
  is created for the next gen, so newcomers do not inherit last year's work.
- **"Thêm cả ban" adds once.** It adds everyone currently holding a role; after
  that members are adjusted by hand. No automatic sync with roles: a role
  change must never pull someone with unfinished tasks out of a project.
- **Cloudflare Web Analytics is allowed** in the CSP (script from
  static.cloudflareinsights.com, beacon to cloudflareinsights.com). Cookie-free
  visit counts; no inline script is allowed for it.
- **Bot Fight Mode is off.** Its injected inline script would need
  `'unsafe-inline'` for scripts site-wide; Turnstile already guards sign-in.
- **`main` is what runs.** All branches were merged into `main` and deploys go
  from `main`.

## 2026-09-26: Gen, cựu thành viên và chuyển gen một lần

The club changes gen once a year: newcomers join, some members stay (maybe in
new roles), some leave. Modelled explicitly instead of by hand-editing members.

- **Leaving is not locking.** A leaver becomes *alumni*: still able to sign in,
  because they may still owe money or be owed it. Off new bills, no roles, out
  of club-wide news. `active = 0` remains "locked out" and is a separate act.
- **One batch.** The whole change (archive the gen, add newcomers, turn leavers
  into alumni, move roles, write history) commits together or not at all; the
  wizard's review step calls a preview that runs the very same rule function.
- **Newcomers do not count as the remaining administrator**: they have no
  password yet. The system role must stay with someone who can sign in today.
- **Handover notes** are per role per gen, written by the outgoing holder
  before the change; the wizard warns when a role changes hands without one.
- **Invites carry no code.** An OTP expires in 10 minutes and is capped per
  hour; a welcome email opened days later must still work.
- **Bank details are the owner's only** in the bootstrap payload: nothing in
  the app shows another member's account, and alumni still sign in.

## 2026-09-26 — Đường dẫn tiếng Anh

Pages moved from Vietnamese to English paths (`/tin-tuc` → `/news`,
`/dang-nhap` → `/login`, `/create` → `/create-bill`, …), anchors and the news
filter too. The home page stays at `/`, as on most sites, and the competition
page keeps its own name `/hbaac`.

Old addresses are permanent redirects (301), not removed: articles are already
shared on Facebook and Zalo, and reminder emails already sit in inboxes.

## 2026-09-25 — Nội dung trang công khai lưu trong D1, sửa trên web

Landing and HBAAC copy moved from constants in code to the `site_content`
table, edited under the new permission `site.manage` (given to the system role
and "Ban truyền thông").

- **A sixth public action**, `GET /public/site-content`, added deliberately.
  It reads only `site_content`; the member count stays a typed-in number so the
  public surface still never touches `members`.
- **Dates are full Vietnam wall-clock times**, and milestone state and the
  register button are computed from them at view time. Nobody flips a "done"
  or "open" flag by hand any more, so a page left alone cannot claim
  applications are open after the deadline.
- **Recruitment has an on/off switch.** It happens once a year; outside the
  season the section and its menu link disappear instead of showing an old
  calendar. The switch saves on its own, on top of the saved copy, so it never
  publishes half-finished edits.
- One JSON document per section, saved per section, so two editors on
  different tabs do not overwrite each other.

## 2026-09-25 — Ảnh bài viết lưu trên R2, upload qua contract

Replaces relying on pasted links (Drive hotlinks get rate-limited exactly when
an article is popular). External links keep working alongside.

- **Upload is a normal contract action** carrying base64 JSON, not a separate
  multipart endpoint: the contract stays the only place the API is declared.
  The ~33 % base64 overhead is paid on an image the browser already shrank.
- **Served by the Worker** at `/api/public/media/*` (not an r2.dev URL, which
  is rate-limited and meant for development). Keeps images same-origin, so the
  CSP `img-src 'self'` covers them.
- **Content-addressed keys**: dedupe for free and a safe immutable cache.
- **No SVG**: served from our origin it could run script.

## 2026-09-25 — Thông báo trong app: fan-out lúc gửi

One inbox per member, fed by system events and by hand-written announcements
(permission `notifications.send`).

- **Fan-out at write time** (a row per recipient) rather than a shared
  broadcast row joined at read time: with tens to hundreds of members the row
  count is trivial, and read / mark-read / delete stay single-table queries
  scoped by `member_id`. Cost accepted: someone joining later does not see
  older announcements.
- **In-app only for announcements**, no email: SMTP quota is shared with the
  debt reminders, which matter more.
- **In-app is independent of email.** A reminder that fails to send by email
  still lands in the inbox.
- Unread count piggybacks on the existing 60 s pending-counts poll; no push.

## 2026-09-25 — Phân quyền theo vai trò tuỳ biến (RBAC)

`admin | member` replaced by roles the club composes itself. The permission
catalogue stays fixed in code (a permission only means something if code
checks it); admins bundle permissions into roles and give members any number
of roles.

- **Why roles rather than per-user permissions:** the planned committee
  structure (ban theo khoá) is roles by nature — "Thủ quỹ", "Ban truyền thông".
- **Access is read from D1 per request**, not carried in the token: a role
  change applies on the next call, and the old "bump token_version on role
  change" logout is gone.
- **Escalation guard:** you can only create, edit, delete, grant or revoke a
  role whose permissions you hold. Without it `members.manage` alone would be a
  path to administrator.
- **Lockout guard:** at least one active member always holds the system role.
- `members.role` is kept but unread; dropping it needs a table rebuild.

## 2026-09-24 — Cloudflare, and no more Sheets or Apps Script

Everything runs on one Worker: SPA via `[assets]`, API via Hono on `/api/*`,
scheduled jobs via Cron Triggers, data in D1, short-lived state in KV.

The decision hinged on email. Apps Script cannot open a TCP socket, which is
why the previous architecture needed a separate Node service purely to speak
SMTP. Workers can, so that service was deleted rather than ported.

Ports: **465 (implicit TLS)**, not 587. `startTls()` is unreliable on workerd
(workerd#2712), and Cloudflare's own SMTP endpoint is 465 for the same reason.

## 2026-09-24 — Kept Tailwind; did not adopt MUI from ediploma-v5

We took the reference project's *patterns* — React Query, react-router,
react-hook-form, and the `pages/ services/ routes/` layout — but not its design
system. HBAC has its own visual identity (the `brand`/`navy` palette from the
club's logo) and replacing it would be a large, risky change serving none of
the stated goals.

## 2026-09-24 — Password hashes are not migrated

The Apps Script hashing scheme was built from `Utilities.computeDigest`, the
only primitive available there, and cannot be converted to PBKDF2. Every member
re-sets their password through the OTP flow.

This made working email a hard prerequisite for cutover (the cutover notes, `docs/migration.md`, were removed
on 29/11/2026 once the move was long done).

## 2026-09-24 — The Google Sheet is kept, read-only

The migration tool reads exported CSVs and never touches the spreadsheet. The
old Apps Script deployment stays available until the new system is trusted. It
costs nothing and it is the only copy of history predating the import.

## 2026-09-24 — Monorepo, npm workspaces, flat layout

`frontend/`, `backend/`, `mailer/`, `shared/contract/` as sibling workspaces
rather than `apps/` + `packages/`. Fewer levels, and it matches the layout the
team already uses on eDiploma. A new app is a new sibling directory.

npm workspaces, not pnpm/Turborepo/Nx: four packages does not justify a task
graph or a remote cache, and Node 22+/npm 11 is already on every machine.

## 2026-09-24 — The API contract is generated, not hand-maintained

`shared/contract` declares all 30 actions once. The frontend client and the
backend dispatch table are both derived from it; CI fails on drift.

Reason: the frontend `api` object and the backend `switch(action)` used to list
the same actions independently. Writing the contract surfaced **six** places
where the two sides already disagreed about response shapes — none of which had
caused a visible bug yet, but all of which could.

## 2026-09-24 — Frontend: Vite + React + TypeScript, Tailwind v3

Babel-in-browser is gone; a JSX syntax error is now a build failure rather than
a blank page in production.

Tailwind stays on **v3**, not v4: the Play CDN that was in use *is* v3, so v3
keeps class semantics identical. v4 would mean rewriting the palette as CSS
`@theme` during the same change that restructures everything — two risks at
once for no gain. Upgrading is a separate, later task.

## 2026-09-24 — ~~Email goes through a Node SMTP service~~ (SUPERSEDED)

> Superseded the same day by the Cloudflare move: Workers can open TCP sockets,
> so the separate service was unnecessary and was deleted. Kept here because the
> reasoning explains why the seam exists at all.


Apps Script **cannot** speak SMTP: `UrlFetchApp` is HTTP-only and there are no
raw sockets. Real SMTP therefore requires a Node runtime, which is the `mailer`
workspace.

`MAIL_TRANSPORT` in the `SystemConfig` sheet selects the channel and defaults to
`mailapp`, so deploying the backend does not change mail delivery. Switching to
SMTP is a sheet edit, and so is rolling back — no redeploy on the incident path.

## 2026-09-24 — ~~Apps Script `doGet` no longer serves the UI~~ (MOOT)

> Apps Script is gone entirely.


Emails already link to `PUBLIC_APP_URL` (Vercel), so the in-Sheet web app mode
was effectively unused, and a hashed-asset Vite bundle cannot be served through
`HtmlService` without a second single-file build. Kept as a redirect.

## A member can be deleted for good, only with no history (19/11/2026)

Asked for on 19/11/2026. Leaving the club stays what it was decided to be on 27/09/2026: a soft delete (alumni,
roles and projects taken). Deleting for good is for someone who should never have been there: added by
mistake, twice, a test account.

- Only a member the club keeps no record of: no khoản, share, payment step, receipt, bill mail, article,
  document, picture, page edit, announcement, event, campaign, form, project, task, comment, nor anything done
  to someone else (a check-in, a Ban move, a role). Otherwise it is refused with what holds them, and rời CLB
  is offered. The foreign keys refuse what the list did not foresee, whole.
- What is theirs alone goes with them, and is listed before: their check-ins, inbox, roles and role history,
  Ban history, places in projects and tasks, drafts.
- `members.delete` is administrators only (`adminOnly`), never oneself, never the last administrator, the
  escalation guard as for any act on a person, the email typed back, one `DELETE_MEMBER` line in the log.

## Campaigns have no unsubscribe link (06/11/2026)

The club sends no promotional mail: its campaigns are requests and notices to people it is
working with. So no unsubscribe link, no `List-Unsubscribe` header and no suppression list. It
also keeps the public surface as it is: such a link would have been a public route that writes.
The line at the foot of every campaign still says who sent it and how to reach them. Reconsider
if the club ever sends marketing, or a provider starts to require the header.

## CI/CD kept lean (Plan DH, 30/11/2026)

A change that only touches `**.md`, `docs/**` or `.agents/**` runs no CI and no deploy, on a pull request or a
push. A push to `staging` no longer runs the check (this changes Plan CQ 1): the pull request ran it on the same
code. The bundle budget is checked on the pull request only, and the e2e tests are typechecked once, in `check`.
Kept: the two e2e halves, `main` must equal `staging`, no migration that drops or rebuilds a table, the Time
Travel bookmark. Cost: a direct push to `staging` deploys unchecked, unless "Require a pull request" is on for
that branch (the owner's setting).

## The advisors are not counted in attendance (Plan DI C, 30/11/2026)

A Ban carries one flag, `teams.counts_attendance` (Cài đặt → Ban, "Tính điểm danh"; off for Cố vấn). It grants and
narrows no permission, so "a Ban only groups" stands. It changes attendance only: who is expected at an event
(`attendanceExpected`), who may check in (an advisor scanning, or added by hand, is refused with "Ban Cố vấn không cần
điểm danh"), and the statistics ("Không tính", out of the averages, no attendance card on their profile). Mail, tasks,
announcements, bills and event notices reach advisors as before (`resolveAudience`). Lists already taken
(`event_invitees`) are not rewritten.

## Open — needs the user's call

- **Normalising `tokenArg` positions.** The token sits first, last, or inside
  the payload depending on the endpoint's age. The contract records the real
  positions; normalising them is a breaking wire change and has not been done.
