# AGENTS.md

This file guides the coding agents working in this repository: Claude Code and Codex. Codex reads `AGENTS.md` as it is;
`CLAUDE.md` only imports it for Claude Code.

## Where agent material lives

| Path | What | Who reads it |
|---|---|---|
| `AGENTS.md` | This file: orientation, architecture, rules of work | Codex, and Claude Code through `CLAUDE.md` |
| `.agents/rules/*.md` | Rules per kind of change (table below) | read on purpose before touching that area |
| `.agents/skills/` | Skills, each a folder with `SKILL.md` (modern-web-guidance) | Codex reads `.agents/skills`; `.claude/skills` links here for Claude Code |
| `docs/decisions.md` | What the user has settled; wins over everything else | everyone |
| `implementation-plan.md` | Plans, written before non-trivial work and approved first | everyone |

Agent-specific folders hold nothing of their own: `.claude/skills` is a link to `.agents/skills`. On Windows, clone with
`git clone -c core.symlinks=true …`, or the link is checked out as a small text file and Claude Code finds no skill
(`CONTRIBUTING.md`).

## What this is

The HBAC club website and internal system, Vietnamese UI, running entirely on
Cloudflare as **one Worker**.

Three things live here, and they are governed by different rules:

| | | |
|---|---|---|
| 1 | **Member management** and the features around it (finance is one module, not the whole system) | signed in |
| 2 | **Club landing page** + news | public |
| 3 | **HBAAC competition** landing page | public |

Pillar 1 is the extensible core: richer member profiles, attendance and
committee structure are **planned direction, not yet built**. When they arrive
they belong beside the finance module, not inside it.

**Live:** https://hbac.io.vn (địa chỉ workers.dev đã tắt 28/09/2026) · **Staging:** https://staging.hbac.io.vn (cùng code, dữ liệu riêng, mọi mail về một địa chỉ) · trạng thái và việc tiếp theo: [STATUS.md](STATUS.md)

## Monorepo Layout

```
frontend/          React 18 + Vite + TS + Tailwind v3 → served by the Worker
  src/public/      the PUBLIC half: landing, news, HBAAC. No auth anywhere here
  src/pages/       the MEMBER half: portal, bills, approvals, settings, posts CMS
api/               Cloudflare Worker: Hono API + D1 + KV + Cron Triggers
shared/contract/   THE API CONTRACT: 180 actions, domain types, error codes
e2e/               Playwright against the real Worker, D1 and KV, no mail account
tools/             maintenance scripts for the current D1 system
docs/              decisions.md (highest-priority source), architecture, migration
.agents/rules/     rules per kind of change (not auto-loaded)
```

npm workspaces. Node ≥ 20. **One Worker serves everything** — the SPA, the API
and the scheduled jobs — so there is a single deploy and no CORS.

## Dev Onboarding

```bash
npm ci
npm run build -w @hbac/contract && npm run build -w @hbac/article   # other packages type against their output

cp api/.dev.vars.example api/.dev.vars   # fill in AUTH_SECRET (>= 32 chars)
npm run db:migrate:local
npm run build                        # the Worker serves frontend/dist
npm run dev                          # wrangler dev on :8787 — SPA + API together

VITE_USE_MOCK=1 npm run dev:frontend # UI alone, fixtures, no Worker, no DB
```

## Commands

```bash
npm run build            # contract, then frontend
npm run typecheck        # tsc -b across every workspace
npm run test             # all workspaces
npm run build && npm run e2e         # end to end; E2E_CHANNEL=chrome uses the installed browser
npm run deploy           # build + wrangler deploy
npm run deploy:staging   # the same, to staging.hbac.io.vn
npm run staging:refresh  # add synthetic QA fixtures to staging

npm run db:migrate:local
npm run db:migrate:remote
npx wrangler d1 execute hbac --local --command "SELECT ..."
```

`npm run lint` is ESLint (`eslint.config.js`, Plan CC): the rules of hooks (an error), exhaustive-deps (a warning:
a dependency left out on purpose says why on the line above), typescript-eslint's recommended set. Its warnings may only
go down (`--max-warnings`). TypeScript refuses unused locals, imports and parameters (`noUnusedLocals`,
`noUnusedParameters` in `tsconfig.base.json`, Plan CB), so dead code fails the build.

## Implementation Plan Discipline

Before implementing any non-trivial task, write a plan to `implementation-plan.md`
and stop — wait for approval before proceeding. Clearing the old content of that
file is fine.

## Precedence when sources disagree

```
1. docs/decisions.md     what the user has already settled
2. .agents/rules/*.md    rules for a specific kind of change
3. This file             general orientation
4. The code              what is, which may be what decisions.md is overriding
```

## Working here (Plan CB, 16/11/2026)

- **Branches:** `staging` is what https://staging.hbac.io.vn runs, `main` what https://hbac.io.vn runs. Feature
  branch → PR into `staging` → tried there → PR `staging` → `main`. `.github/workflows/deploy.yml` migrates and
  deploys on each push to either, and refuses `main` unless it holds exactly what `staging` holds. A pull request
  runs the whole CI, a push to `staging` only builds and deploys, `main` checks nothing (it is staging's code; Plan CQ 1, DH,
  `.agents/rules/deploy.md`).
- **New people:** `CONTRIBUTING.md`.
- **UI work:** `.agents/skills/modern-web-guidance` (Google Chrome's guidance, Apache-2.0) is in the repo: search it
  before building a dialog, a form, a table or a performance fix (`npx modern-web-guidance search "<2-5 words>"`).
- **Dead code fails the typecheck** (`noUnusedLocals`, `noUnusedParameters`).

## Rules — read the relevant one before touching that area

Not auto-loaded; this table is the only pointer to them.

| Rule | Applies to |
|---|---|
| [`.agents/rules/public-surface.md`](.agents/rules/public-surface.md) | **Read first.** Anything reachable without signing in. The same database holds member bank details and the public news feed |
| [`.agents/rules/api-contract.md`](.agents/rules/api-contract.md) | Any call between SPA and API. The contract generates both sides; tests enforce its invariants |
| [`.agents/rules/deploy.md`](.agents/rules/deploy.md) | Shipping, secrets, and the two SMTP-on-Workers constraints |
| [`.agents/rules/ui-conventions.md`](.agents/rules/ui-conventions.md) | Anything in `frontend/src` |

## Architecture

Full diagram: [`docs/architecture.md`](docs/architecture.md).

### Why Cloudflare works here

The blocking question was email. Apps Script could not open a TCP socket, which
is why the previous design needed a separate Node service just to reach an SMTP
server. **Workers can** (`cloudflare:sockets`), so SMTP is spoken directly and
that service is gone.

### The contract is the centre

`shared/contract/src/actions.ts` declares every action once: HTTP method,
path, argument names, auth level. The frontend's typed client and the Worker's
route registration are both derived from it.

The session token travels in `Authorization: Bearer`. Do not reintroduce a
token argument.

### Public vs member

The router splits in two. `frontend/src/routes/router.tsx`:

- **Public branch** wrapped in `PublicLayout` — no auth anywhere in it. A
  visitor reading the news has no account and must never meet a login wall.
- **Member branch** wrapped in `RequireAuth` — redirects to `/login`,
  carrying the attempted path so signing in returns you there.

`AppLayout` no longer renders the login screen inline. It did before the split,
which is why signing in used to work without any navigation; `LoginScreen` now
navigates itself.

### Paths

Page paths are English: `/`, `/news`, `/news/pages/:n`, `/news/:slug`, `/hbaac`, `/login`, and in
the member area `/home` (Trang chủ; `/portal` answers 301 to it, 02/12/2026), `/bills` (Thu/Chi, the list), `/create-bill`, `/approvals`, `/notifications`, `/dashboard` (Thống kê),
`/posts`, `/settings` (only redirects: Cài đặt is the dialog `?settings=<section>` over any screen, Plan BY; `/settings?tab=` and `/site-content`, in mail and links already out, land in it over Cá nhân), `/dashboard`, `/logs`, `/events`, `/tasks`, `/docs`. Landing anchors
are `#about #activities #news #contact` (the Tuyển thành viên page and `#join` were removed by Plan DF, 29/11/2026: `/join` answers 301 to `/`, `#join` stays home); the news filter is
`/news?category=news|announcements|events`.

The Vietnamese paths used before 26/09/2026 are still out there (shared links,
sent emails). `legacyPath()` in `shared/contract/src/legacy-paths.ts` is the one
table of old → new: the Worker answers old paths with a 301, and the SPA's
catch-all route and landing page map them the same way. Renaming a page again
means adding a row there, never dropping one.

### Layer rules

```
frontend/src/
  public/        public pages + their own header/footer. Read posts only
  pages/         member screens. Use hooks from services/, NEVER the api client directly
  services/      React Query hooks; the only place queries and mutations live
  routes/        router config, role guard, nav table
  components/    shared widgets, no data fetching
  api/           transport implementations + the generated client
  services/      React Query hooks. public-queries.ts is separate on purpose:
                 everything in queries.ts is gated on useAuth
  lib/           pure helpers, unit-tested

api/src/
  index.ts       Hono app: route registration from the contract, error boundary
  routes/        one handler per action; auth already resolved by the router
  domain/        auth, rbac (pure access rules), roles, members, bills, queries, approvals,
                 notify (email), events + inbox (in-app notifications)
  db/            D1 access; the only place SQL lives
  mail/          provider strategy, templates, quota detection
  lib/           crypto (PBKDF2 + HMAC), QR, errors
  scheduled.ts   Cron Triggers
  seo.ts         writes <title> and og: tags into the shell for public pages
```

### Why `seo.ts` exists, and the trap in it

The app is a SPA, so a crawler that does not run JavaScript sees an empty
shell — which is how a link shared to Facebook or Zalo ends up as a blank card.
`seo.ts` looks the article up in D1 and rewrites the shell's meta tags.

It also writes the canonical link and schema.org JSON-LD (Organization and
WebSite on the home page, NewsArticle on an article), always on
`PUBLIC_ORIGIN` (`https://hbac.io.vn`), whichever address was asked.
`/robots.txt` and `/sitemap.xml` come from `sitemap.ts`. Everything that is
not a public page (member area, `/login`, unknown paths, missing articles, and
any page on another address, such as staging) is sent with `X-Robots-Tag: noindex`.
A test fails if a member page in `routes/paths.ts` is missing from robots.txt.

**It only works because `[assets]` in `wrangler.toml` sets BOTH
`html_handling = "none"` and `not_found_handling = "none"`.** The assets layer
special-cases navigation requests and answers them itself, which skips the
Worker entirely. `run_worker_first` alone is not enough. If shared links ever
start previewing blank again, check those two settings first.

**An article's text is in the HTML (Plan DL 1).** For `/news/<slug>`, `seo.ts` also renders the article with
`renderArticleHtml` (`api/src/article-ssr.tsx`) into `#root`: the very components of `shared/article` (`@hbac/article`:
`ArticleFrame`, react-markdown + GFM, raw HTML off, aligned blocks, captions, resized covers) that the browser uses, so
the two cannot drift. Only a published article is rendered (a draft is a 404 first), and one over 40,000 characters is
left to the browser (the Worker's CPU time: about 2 ms typical, 12 ms for 70 paragraphs). The page around it is not
rendered there, so React does not hydrate: `main.tsx` builds the app in a hidden host beside the markup and
`lib/ssr-handoff.ts` swaps when the article and the fonts are ready (6 s at most). `api/test/article-ssr.test.ts`
holds that the wrapper's classes and header height match `PublicLayout` / `PublicHeader`.
`@hbac/article` is imported by subpath (`/date`, `/image-variants`, `/aligned`) wherever the entry bundle is
concerned: its main holds the Markdown renderer.

**What a page needs is asked for with its HTML (Plan DL 2).** `seo.ts` adds `<link rel="preload" as="image">` for an
article's cover and for the first card of the news list's first page, with the same `srcset` and `sizes` as the page's
`<img>` (both from `@hbac/article/image-variants`). At build time `frontend/src/build/route-preload.ts` writes an
inline script into `index.html` (its hash pinned in the CSP) that adds `modulepreload` for the files of the screen at
this address, public and member alike. A new screen gets a row in `ROUTE_MODULES`; a test fails without one.

### Database

D1 (SQLite). Constraints live in the schema, not only in code: `UNIQUE(email)`,
`FOREIGN KEY`, `CHECK(total_amount > 0)`, `ON DELETE CASCADE`.

Money-touching writes use `db.batch()` so a bill and its splits commit together
— a partial write used to leave an "orphan bill".

A bill re-split (amount, people or payer) after approval goes back to
`PENDING_APPROVAL` whoever edits it (Plan AR, 20/11/2026; an approver's own re-split used to stay open); a new
payer must be a current member; alumni edit only the description and date; approving re-checks that nobody on
the bill has left or been locked.

**Bills tightened (Plan AR, 20/11/2026, migration 0047).** An approver's own khoản (created or fronted by them) is not
stopped, option (c) decided 01/10/2026: it opens, and every other approver gets `BILL_SELF_APPROVED`. A khoản is owed
from the day it opened (`bills.opened_at`, `db/owed.ts` `OWED_FROM`): due dates, "quá hạn", reminders and the overdue
figures count from it. No share of 0 đ (`zeroShareProblem`); the same creator, total and description within five
minutes is asked once (`DUPLICATE_BILL`, `allowDuplicate`); reasons are at most 500 characters. A khoản is not
cancelled while a share is reported and unanswered. Saying "not received" may carry a reason. A confirmation is the
payer's to take back for 30 days, an approver's after (`revokeRule`). A rejected khoản is edited and sent for approval
again. An approver records shares for a payer whose account is locked, always with a reason (`settleOnBehalf`,
`SETTLE_ON_BEHALF`). Paying a reimbursement back is its own permission, `fund.pay` ("Chi quỹ CLB"; the migration gave
it to every role holding `bills.approve`), always with the transfer attached by the one paying, and taken back within
24 hours with a reason (`undoReimbursed`). Trưởng ban approves bills (`tools/org-setup.mjs`), Phó ban does not.

**Time is Vietnam time, everywhere** (decided 28/09/2026, migration 0021). Every
instant is stored as `YYYY-MM-DD HH:MM:SS` in Vietnam time (defaults
`datetime('now', '+7 hours')`), next to the wall-clock and calendar-day columns
(event start, bill date, due date) that always were. The only conversions live
in `shared/contract/src/time.ts`: `vnIso` (stored → ISO with `+07:00`, what the
API sends), `vnMs`, `vnStamp`, `vnDate`, `vnDaysSince`. A test fails on any
`'now'` in SQL without `'+7 hours'`, on a stored time sent out with `Z`, and on
a migration from 0021 on that defaults to UTC. Epoch-based values (token expiry,
live tickets) are timezone-free and unaffected.

Creating a bill needs a complete bank account (`bankComplete`: bank, number,
owner) for its creator and its payer; the screen locks, the server refuses, and
`Member.bankReady` tells the payer picker who qualifies without sending anyone's
account number.

**The form is a step at a time on every screen (Plan BD, 17/10/2026; Plan AX did it
on a phone only)** (`bill-steps.ts`): Loại bill (two cards: shared among members, or
paid back by the club fund), Khoản chi, Người ứng tiền, Chia cho ai (a reimbursement
skips it), Hoá đơn, Xem lại và tạo (the read-back, `BillReviewBody`, with the button
that creates it; there is no read-back dialog any more). A step done folds into one
line with Sửa; the steps ahead are named, greyed, from lg; the summary sits on the
right from xl; back and next are in a bar at the bottom. The step is in the address
(`?step=4`) so Back goes back a step, a step whose earlier ones are not ready is never
shown (`reachableStep`), and a step that opens takes the focus (its first field with a
mouse, its title otherwise). The payer is picked from a list
with pictures and a search without accents, those without a complete bank account
greyed with the reason (`PayerPicker`); "Cả ban …" adds a Ban's current members
at once and takes them off again (`teamPicks`, `toggleTeam`; a Ban only groups);
a custom split offers "Chia nốt" for what is left (`fillRemainder`). The bill
being written is kept in the tab as it is typed (`bill-draft.ts`, sessionStorage per member) and on the account
(`bill_drafts`, Plan BO), so another device or the next day finds it; it has no expiry and goes once the khoản is
created, emptied or thrown away. No receipts, no bank detail in it.

**A bill's mail is a queue (Plan BM, 24/10/2026).** Bill #18's notice was lost when its creator's
tab closed before asking for it. Now every mail about a bill is a row of `bill_mails` (migration
0038), one per member and kind (`notice`, `remind`), written with the bill (`queueNoticeStatement`
in the splits' batch), the approval, Gửi lại thông báo, a reminder or Gửi lại cho người lỗi. The
screen that queued it sends it in rounds (`sendBillMail`, 8 a round) and shows the progress in one
note in the corner (`useBillMailSender`, the dialog closes at once); the minute job sends rows a
screen left for over a minute and retries a failure after 5 minutes, 3 tries in all
(`drainBillMails`, `domain/bill-mail.ts`). Each row is claimed by one `UPDATE … RETURNING`, so
nobody gets one twice; a quota answer puts the run back and holds every queue an hour
(`MAIL_PAUSE_KEY`); a share paid before its turn is skipped. The bill shows its mail to its
creator, payer and approvers (sent, sending, failed with the reason in plain words, skipped), Bill
tôi tạo marks failed mail, and a mail failing for good tells the creator in the app
(`BILL_MAIL_FAILED`). "Nhắc N người chưa trả" reminds those N; the daily job only the overdue.

**Every write on a bill reaches the open screens at once (Plan BM).** After any non-GET under
`/bills` the router pushes `{ kind: 'bill', billId, what }` over the live channel
(`live/bill-push.ts`) to the bill's creator, payer and members, approvers and the readers of the
club's money (the actor's other tabs too); each screen reads again what it shows
(`billStale`, `MONEY_KEYS` in `lib/live-notify.ts`: one's debts and bills, Duyệt, Thống kê). The
money is also read again when the channel comes back and when the tab is looked at after 30 s, so
two people never see two figures because one has not pressed F5.

**Huỷ khoản keeps the record; an administrator can delete one for good** (Plan CG 1, 26/11/2026, `bills.delete`
admin-only, `domain/bill-delete.ts`): a reason and the number typed back, everything of it goes in one batch, the log
keeps a `DELETE_BILL` line.

A bill's date must be a real calendar day and its description at most 500
characters (`sanitizeBillBasics`); a member's own bank number is digits (or
the letters of an alias account), spaces and dashes dropped
(`sanitizeMemberBank`), because it goes into every transfer QR built for them.

Role and project names are unique ignoring case **in Vietnamese** too
(`db/names.ts`): `COLLATE NOCASE` folds ASCII only, so "Đội" and "đội" slipped past it.

Runtime behaviour is read from the `system_config` table (`CLUB_NAME`,
`MAX_REMINDERS`, `MAIL_PROVIDER`, …). **Change behaviour there, not in code.**

### Auth

Stateless HMAC tokens carrying member id and a version — nothing about access.
Bumping a member's `token_version` revokes every token they hold, which is
what a password change and a deactivation do.

**A session ended elsewhere signs out at the next request (Plan CE, 20/11/2026).** The query and mutation
caches report every error to `lib/session-lost.ts`; on `AUTH_EXPIRED`, `AUTH_INVALID` or `ACCOUNT_INACTIVE`
the auth provider says why once (one signal per burst) and signs out, and `RequireAuth` carries the page back
after signing in. Before, only screens calling `useAuthGuard` did, and the rest sat on old data until F5.

**Access is role-based (RBAC).** Permissions are a fixed catalogue in
`shared/contract/src/permissions.ts`; admins compose them into roles and assign
roles to members (several per member, union of permissions). Every action's
`auth` is `public`, `session` or a permission name. Roles and permissions are
loaded from D1 on **every request**, so a role change takes effect immediately
with no re-login. The built-in "Quản trị viên" role holds every permission,
computed rather than stored. The same guard covers acting on a **person**
(`assertMayManageMember`): editing, locking or sending a sign-in code to
someone holding a permission you lack is refused, otherwise `members.manage`
could change an administrator's email and reset the password. `logs.view` is **admin-only** (`adminOnly` in the
catalogue, `isGrantable()`): it cannot be put in any other role, and a custom
role carrying it is ignored, so only "Quản trị viên" reads the log. Two
invariants, enforced in `domain/roles.ts`:
nobody can grant or revoke a role holding a permission they lack, and at least
one active member always holds the system role. `members.role` is legacy and
no longer read.

### Ban (teams, Plan AL)

**Roles carry permissions; a Ban only groups members** (decided 30/09/2026). A
Ban (table `teams`) lets features acting on many people pick them quickly:
recipients "Theo ban" (announcements, events), "Thêm cả ban" in a project, the
Ban filter in Cài đặt → Thành viên and Thống kê. It grants no permission and
narrows none, with one exception by design: `reports.team` ("Xem thống kê ban
mình", a role's permission) reads the table of the holder's own Ban.

- One current Ban per member (`team_members`, a partial unique index on the rows
  not left); a move closes the old row and opens a new one, so the history stays
  for the reports. Leaving the club (one person or the gen wizard) closes it too.
  Advisors (Ban Cố vấn) are current members, not alumni (decided 30/09/2026).
- Managed in Cài đặt → **Ban** (`teams.manage`): create, rename, reorder,
  archive (a team with a history is never deleted), add people; and in bulk from
  Cài đặt → Thành viên ("Chuyển vào ban…", "Bỏ khỏi ban"). Only current members.
- **Attendance flag (Plan DI C, 30/11/2026, migration 0069):** `teams.counts_attendance` (off for Cố vấn) leaves a Ban out
  of who is expected at an event, of check-in and of the statistics (`attendanceExpected`, `attendanceExemptIds`); mail and
  notices still use `resolveAudience`. It is read by attendance code only, never by what decides access.
- `Member.teamId` rides every member read; `AppData.teams` lists them.
- `api/test/teams.test.ts` holds that the code deciding access (rbac, roles,
  auth, the router, `docAccess`, `taskAccess`) never reads a Ban.
- The club's Ban: Chủ nhiệm, Chuyên môn, Đối ngoại & Sự kiện, Truyền thông, Cố vấn
  (migration 0029). The role once called "Ban truyền thông" became "Biên tập trang
  công khai" (0030), so it is not mistaken for the Ban, and is "Đăng bài" since Plan DG.
- **Roles without overlap (Plan DG A, 29/11/2026, migration 0066)**: outside the core (Quản trị viên, Ban Chủ nhiệm,
  Thủ quỹ) every permission is in one role: Trưởng ban and Phó ban by position; Đăng bài (`posts.manage`, given to a
  few people by hand), Phụ trách sự kiện (`events.manage`), Phụ trách tài liệu (`docs.manage`), Gửi mail
  (`mail.campaigns`) by job. Ban Chủ nhiệm no longer carries `reports.team` (it reads the whole club); Thủ quỹ reads
  every khoản (`bills.viewAll`). `tools/org-setup.mjs` and its test hold the table.

Passwords are PBKDF2-SHA256, 100k iterations, per-password salt.

OTP codes and login throttling live in KV, which has native TTL.

**Password-reset links** (Plan AG): only administrators send them
(`members.resetPassword`, admin-only like `logs.view`), from Cài đặt → Thành
viên, for one member or a selection, after a confirmation. The mail's button
opens `/login?reset=<link>`: new password twice, then signed in. A link lives
**15 minutes**, works once, is voided by a newer link or any password change
(`token_version`), and KV stores only its SHA-256. It is the fourth auth public
action of six (`resetPasswordWithLink`, `domain/password-reset.ts`). The self-service
"Quên mật khẩu?" still sends a 6-digit code.

**Bot check (Cloudflare Turnstile)** on login, request-code and set-password:
the widget is always shown above the button it guards, and the button stays
disabled until it has a token (decided 28/09/2026). Cloudflare still decides who
must tick the box; everyone else sees it turn green by itself. The screen sends
the token as `captcha`; the widget is shown only on hostnames it lists
(`turnstileSiteKey`). **Staging has no bot check** (decided 28/09/2026): its
hostname is not in the widget and it has no `TURNSTILE_SECRET`;
`lib/turnstile.ts` verifies it with Cloudflare in the handler, before the
password, the lockout counter or any email. Off while `TURNSTILE_SECRET` is
unset; localhost uses Cloudflare's test keys (`.dev.vars`).

### Generations and the membership lifecycle

The club runs in **gens** (khoá), one `generations` row is `current`. A member
carries the gen they joined and a `status`: `active` or `alumni` (left the
club). `members.active = 0` stays the separate "locked out" switch.

**Every gen a member has been in (Plan CD, 20/11/2026, migration 0045):** `member_gens`, one row per member and
gen, written in the batch of what changes membership (`db/member-gens.ts`): joining (by hand, by list, as a
newcomer of a gen change), staying through a gen change, returning; leaving changes nothing. `Member.genIds` and
`AppData.generations` feed one widget, `GenChips` (`Gen [5] [6]`, the number when the name has one, the current
gen in brand; `lib/gen-chips.ts`, `useGenChipsOf`). The gen filter means "was in". An administrator corrects
someone's gens in "Sửa tên và email" (`updateMemberInfo`'s `genIds`). Gen & bàn giao counts everyone in a gen and
the newcomers apart. Grants nothing, like a Ban; no public read.

| | Sign in | New bills | Roles | Club-wide news | Settle old bills |
|---|---|---|---|---|---|
| member (`active`) | yes | yes | yes | yes | yes |
| alumni | yes | **no** | **no** | no | **yes** |
| locked (`active = 0`) | no | no | no | no | no |

- **Changing gen** is a 5-step wizard (`/generations/new`, permission
  `generations.manage`): new gen, new members (pasted list), who leaves,
  role handover, review. The rules live in `domain/membership.ts` as pure
  functions (`evaluateHandover`: errors + warnings, shared by preview and
  execute); `domain/generations.ts` applies the plan in **one `db.batch`**.
- Safety: at least one existing, staying, able-to-sign-in member keeps the
  system role (newcomers have no password yet, so they do not count); every
  role granted or taken goes through the escalation guard.
- `role_history` records grant / keep / revoke per gen (profiles show it). There are
  no handover notes any more: the feature and its table `handover_notes` were removed
  (decided 27/10/2026, migration 0039).
- **Leaving is a soft delete plus revocation, nothing more** (decided
  27/09/2026: the leaving itself happens off the system). Wizard or one person:
  alumni, every role gone, out of every project and off unfinished tasks in the
  same batch (finished tasks keep them). No reason is shown, no notice about
  their tasks is sent. Task notifications only ever reach current members.
- Other members' **emails** reach only holders of `members.manage` or
  `generations.manage` (`forCaller` in `domain/members.ts`); everyone sees their own.
- Invites for newcomers are a welcome email without a code (`templates.invite`),
  never an OTP: codes expire in 10 minutes and one address gets one a minute.
- D1 limits: 100 bound parameters per statement and a per-request query cap,
  so bulk inserts (notifications, new members) are multi-row statements.

### Deleting a member for good (19/11/2026)

`deleteMember` / `checkMemberDeletion` (`domain/member-delete.ts`, permission `members.delete`, administrators only):
only a member with no history, never oneself or the last administrator, their email typed back. What keeps their
name is listed and stops it (rời CLB is offered instead); what goes with them by CASCADE is listed before. One
`DELETE FROM members`, so a reference nobody listed makes D1 refuse it whole. `docs/decisions.md` has why.

### Members in Cài đặt (Plan AG)

`?settings=members` (`members.manage`): filters (state, role, Ban, gen,
search) and sort live in the address; pure rules in `pages/settings/member-table.ts`.
Columns: Thành viên | Vai trò | Ban | **Trạng thái** (active / alumni / locked) | ⋮.

- **Select several** and act at once: reset mail (administrators), add or remove
  a role, alumni, lock / unlock. Every member goes through the same action and
  server rules as one (escalation guard, last administrator), one at a time;
  refusals are listed with their reason. The caller is never locked or made
  alumni by their own bulk action.
- **CSV import** (`addMembers`, max 300): exactly two columns headed "Họ và tên",
  "Mail" (decided 29/09/2026; no XLSX). Preview with each left-out line and why;
  the server checks every row again and inserts in one batch, no roles, current
  gen, no mail. The people added come back selected for a reset mail.

### Notifications (in-app)

**Club channels (Plan DV, 03/12/2026).** Cài đặt → Kênh ngoài (`settings.manage`) configures ntfy, Discord,
Telegram and generic HTTPS. The inbox queues eligible deliveries into `webhook_outbox`, one per event and channel;
the request and the minute job drain it. Whole-club news can carry a short excerpt, and approval notices carry
fixed titles and links. `WEBHOOKS_ENABLED` pauses automatic delivery; channel credentials are encrypted with
`CONFIG_ENCRYPTION_KEY`. See `api/test/webhooks-queue.test.ts` and `e2e/tests/webhooks.spec.ts`.
A saved ntfy token is used or kept only for the server it was saved with (Plan DX, `ntfyServer`). Club news loses
phone numbers, links, email addresses, runs of 7 digits or more, space-grouped runs of 10 digits or more and dot-grouped amounts; years, dates, times and
room numbers stay. Withdrawing an announcement deletes its waiting messages. An event reminder's key is
`ev:<event>:<moment>:<start>`. Telegram's 409, "chat not found" and a group turned supergroup say what to do; the
queue treats them as before. Every request carries `User-Agent: HBAC-Webhook/1.0`, and a test that gets through to
exactly what is saved clears the channel's last error.

One inbox per member (`notifications` table, bell in the header, `/notifications`).
Two sources: `domain/events.ts` raises one after each bill/payment change
(the in-app twin of `notify.ts`, which does email), and members holding
`notifications.send` write announcements to everyone, to roles or to chosen
members. Fan-out at write time: one row per recipient.

- Events are delivered **after** the change commits and **never throw** — a
  failed notification must not look like a failed payment.
- `db/notifications.ts` is the inbox and every statement in it is scoped by
  `member_id = ?`; a test reads the file and enforces that. Writes into other
  people's inboxes live in `db/notification-delivery.ts`.
- `link` is an in-app path only (`safeInternalLink`).
- **Pushed at once (Plan AM).** Every notification is pushed to its recipient
  over their live channel as it is written (`deliver`, `deliverEach`,
  announcements; `notifyLive`): a pop-up top right (title, text, opens its link,
  `contexts/live.tsx`), except a task's comments (`popsUp`, decided 30/09/2026:
  only news with an action interrupts; comments reach the inbox and bell quietly), and the bell, the counts and what it concerns (money,
  one's access; `staleAfter`) are read again at once. The unread count also rides
  `getPendingCounts`, polled every 5 minutes while the channel is up and every
  60 s while it is not, and read on coming back to the tab. It also carries
  `profileStamp`, a fingerprint of the caller's profile and access: the profile
  has no poll of its own and is read again only when that changes (Plan AU 2).
- Alumni are excluded from announcements (every audience) and from approver
  notifications; they still get what concerns their own money.
- Withdrawing, reading receipts and emailing an announcement are its sender's
  and the administrators' only (`mustOwnAnnouncement`).
- Nothing deletes a notification: members cannot delete their own and there is
  no retention sweep (decided 27/09/2026), so the read list of an announcement
  stays. Withdrawing an announcement (its sender) removes its inbox copies.
- An announcement can require confirmation: "mark all as read" skips it, and so does opening
  it (17/10/2026: a press on its row, in the bell with its text cut to two lines, used to
  confirm it). Only "Xác nhận đã đọc", under its whole text on /notifications, reads it; the
  bell says "Mở để đọc và xác nhận", and once confirmed the row says when. Its sender sees who
  read it and when (`getAnnouncementReceipts`).
- "Gửi kèm email" also emails each recipient. Each inbox row carries its own
  `email_status` (pending/sent/failed); the browser calls `emailAnnouncement`
  in rounds of 15 (Worker subrequest limit) until nothing is pending, and a
  quota hit stops the round so the sender can press "Gửi tiếp email" later.

### Events and QR check-in

`/events` (permission `events.manage`): an event has a start time (Vietnam wall
clock), a late mark in minutes and an audience, the same `Audience` and
`sanitizeAudience` as announcements (the UI shares `components/AudiencePicker`).
Alumni are never in it.

- The QR is valid **for as long as the presentation screen is open**
  (`/events/:id/present`, decided 29/09/2026): opening it makes a random code,
  and only closing it (button, leaving, closing the tab: `presentEvent(id,
  false)`) kills it. There is no keep-alive and no 30 s life any more; a sleeping
  projector keeps its code. A tab that dies without saying so (crash, battery)
  leaves the code working until the screen is opened and closed again.
- Small writes are sent with `keepalive` (http-transport) so that close still
  reaches the server when the tab is closed.
- The QR is drawn in the browser (`qrcode-generator`, only in the present
  chunk); the code never goes to an outside QR service.
- **Live channel (Plan T).** A check-in reaches the screen in tens of
  milliseconds: one Durable Object per event
  (`EventLive`, binding `EVENT_LIVE`, `live/event-live.ts`) holds the screens'
  WebSockets (hibernation, pings auto-answered), and `checkIn` /
  `setAttendance` push to it after the write through `env.defer`
  (`ctx.waitUntil`), never delaying or failing the check-in. Closing one
  screen pushes `refresh`, so other screens of the event show the new code at
  once.
- The socket opens at `/api/live/events/:id?ticket=…`, hand-registered in
  `index.ts` (not JSON) and **not public**: the ticket is HMAC-signed over
  `live.` + body (never interchangeable with a session token), names one event,
  lives 2 minutes, and only `presentEvent` and `getEvent` (both `events.manage`)
  issue it, fresh with every read. Pushed lines carry id, name, time
  and "late" only.
- The event's report page (`/events/:id`) listens too (Plan AE 4.2,
  `use-live-channel.ts`): a pushed check-in turns its row present at once
  (`applyToReport`), and the report is polled every 30 s instead of 5 while the
  channel is up. The projector keeps its own socket code, untouched.
- The screen reads `presentEvent(id, true)` (code, whole list, fresh ticket)
  only on opening, when its socket (re)opens and on a `refresh` push; while the
  socket is up nothing is polled, pushes alone keep the list. A ping every 10 s
  with no pong in 5 s drops the socket at once (onclose never comes while the
  network is down): grey dot, the list polled every 5 s, reconnect with a fresh
  ticket (1, 2, 4, then every 5 s), full catch-up once it is back. One read at a
  time (a second waits for the first), since two at once crashed the screen
  ("reading 'reduce'", fixed 29/09/2026). Merging rules are pure in
  `pages/events/present-live.ts`.
- Switch: `system_config` `LIVE_CHECKIN_ENABLED = 'false'` turns the channel off
  with no deploy; screens fall back to polling every 5 s.
- The screen is QR | event and count | live list of everyone checked in
  (up to 200, newest on top, late ones marked); a new name slides in and the
  list returns to the top. The full-screen button turns into "Thu nhỏ".
- `event_checkins` has one row per member per event (primary key). Rules are pure
  functions in `domain/checkin.ts`; `domain/club-events.ts` applies them
  (`domain/events.ts` is the unrelated in-app notification events).
- An event has a `kind`: `meeting`, `event` or `other` (migration 0019).
  Meetings get their own attendance rate in the statistics.
- Members see their own attendance on their profile page, not a separate page.

### Documents, read and written (Plan CB)

**Written first, its information after (Plan CE, 20/11/2026).** A new document is two steps (`?part=info`): Viết, the
title and the body over the screen with the preview beside it and the toolbar sticking while scrolling, then Thông tin
và quyền (group, summary, links, readers, editors, pinned), where it is created. An existing one has the two as tabs.
A phone writes without its bottom bar (`actionScreen`), and what is typed is kept on the device per member and
document for a week and offered back (`doc-draft.ts`), forgotten once saved or deleted.

A document's Markdown is parsed once per body (`DocMarkdown` is memoised; its outline follows the reader through an
IntersectionObserver, never a scroll handler measuring every heading). The editor (`/docs/new`, `/docs/:slug/edit`)
shows the preview beside what is written from lg (`useDeferredValue`, so typing stays quick) and as a tab on a phone,
grows with the text (`field-sizing: content`), keeps Lưu in a bar pinned at the bottom, asks before work not saved is
lost (`hooks/use-leave-guard.ts`: closing the tab, and moving in the app through react-router's `useBlocker`), and has
Xoá in its ⋯ menu.

### Projects and tasks (Kanban)

`/tasks`: projects, each with a board of four columns (Cần làm, Đang làm, Chờ
duyệt, Hoàn thành). The page opens on "Việc của tôi" (assigned to me, across
projects); a searchable dropdown (`ProjectPicker`: mine, then the others
read-only) switches project. Modelled on OpenProject.

| | Read | Comment, be assigned, move own tasks, **create tasks** | Edit/delete a task | Review, edit members |
|---|---|---|---|---|
| Not in the project | yes (**read-only**, decided 27/09/2026) | no | no | no |
| Project member | yes | yes (assigning anyone in the project) | **their own, until submitted** | no |
| Project manager (its creator included), or `tasks.manage` | yes | yes | every task | yes |

Anyone in a project adds tasks, as in Trello, Asana or Jira (Plan AS, decided
01/10/2026); its creator edits or deletes one while it is in Cần làm or Đang
làm, and once submitted it is the reviewers' (`canCreateTask`, `canEditTask`).

**A task may have nobody yet (Plan DE A, 29/11/2026).** It is made or left without assignees and reads "Chưa giao";
Lọc offers "Chưa giao cho ai"; anyone in the project takes it with **Nhận việc** while it is to do or being done
(`claimProblem`, `claimTask`), and its creator is told; coming due, it reminds its creator. **A comment's writer edits it
within five minutes and deletes it at any time** (Plan DE B, `commentChangeProblem`, `editTaskComment`,
`deleteTaskComment`, migration 0065 `task_activity.edited_at`): "đã sửa" beside it, open screens apply both
(`TaskSaved.replaced`, `removedActivityId`), nobody is told, and a deleted comment is gone (comments are kept in no
archive copy, as an archived task's copy leaves them out).

- **A deadline may carry a time (03/12/2026, migrations 0075 and 0076).** `tasks.due_time` (`HH:MM`, Vietnam time, only with a
  `due_date`; the editor and the dialog's Hạn chót take both, Bỏ hạn clears both). A task **with** a time is reminded at the
  moments the club chose (`TASK_REMINDER_OFFSETS`, 1 hour until chosen) by the minute job (`remindTimedTasksDue`,
  `task_reminder_marks`), to its people or its creator while nobody has it; a task with **only a day** keeps the daily job
  (`remindTasksDue`, `TASK_REMINDER_TIME`, `TASK_REMINDER_DAYS_BEFORE`). The board, the week strip and Trang chủ still show the day only.
- A project is a **team's** ("Dự án ban": belongs to the gen it was made in)
  or an **event / joint project** (optional start and end dates). When the gen
  changes, or an event is over, its managers are offered **archiving**
  (`archiveProject`): read-only for everyone, managers included (`taskAccess`
  with `archived`), out of "Việc của tôi", the nav count and due reminders,
  folded under "Đã lưu trữ" in the picker, reopenable. The next gen gets a new
  team project (decided 27/09/2026).
- "Thêm cả ban" in the project editor adds every current member of a Ban (Plan
  AL; it used roles before) at once, as members; after that people are adjusted
  by hand. It never syncs (decided 27/09/2026).
- **Creating a project is `projects.create`** ("Tạo dự án", Plan AS, decided
  01/10/2026; Trưởng ban and Phó ban hold it): the creator becomes its manager
  and gets nothing on anyone else's project, as in OpenProject and Jira.
  `tasks.manage` ("Quản lý mọi dự án & công việc", Ban Chủ nhiệm) is a manager
  of every project, checked by the task handlers only (migration 0033 gave every
  role holding it `projects.create` too). Members are chosen one by one; a project keeps at
  least one manager; someone with unfinished tasks cannot be removed until they
  are reassigned; only an empty project can be deleted. Alumni see nothing.
- The rules are pure functions in the contract (`taskAccess`, `canCreateTask`,
  `canEditTask`, `canManageProject`, `taskMoveProblem`), used by the server to decide and by the
  UI to offer only what will succeed. Assignees must be project members.
- A move carries the column the caller saw (`from`); if the task has moved
  since, it is refused instead of applied to a state nobody saw.
- Links are https only; their icon (Sheet, Doc, Slides, Form, Drive) comes from
  the address alone (`taskLinkKind`). Files are never read.
- Comments and history share one table, `task_activity`.
- In-app notifications only, to the task's people (creator, assignees; managers
  too when a task is submitted) and, for comments, anyone who has commented;
  never to the person acting: added to a project, assigned,
  comment, submitted, approved, sent back, reopened, details edited, taken off,
  deleted, and due tomorrow (the 09:00 cron, at most once per task and person in
  20 hours, so a retried run does not repeat it). Starting or pausing work tells
  nobody. The nav count (`tasksForMe`) rides `getPendingCounts`.
- **Real time (Plan AJ part 3; one channel for the whole app since Plan AM).**
  Others' changes reach the board in well under a second, no F5: one Durable
  Object for the club (`TaskHub`, binding `TASK_HUB`, `live/task-hub.ts`) holds
  the WebSocket every signed-in member opens once in the app shell
  (`LiveChannel`, `hooks/use-live-socket.ts`), tagged with the member and `cur` or
  `alumni`. Each task write pushes its own answer to `cur` only (`pushTasks`, after
  the response); a project change pushes `{ kind: 'refresh', rev }`; notifications
  go to their one recipient (`/notify`). Everything pushed is what its reader may
  already read. The socket opens at `/api/live?ticket=…` (and `/api/live/tasks`;
  hand-registered in `index.ts`, not public): the ticket comes from `getLiveTicket`
  (and every board read), is signed over `tasks.` + body (never a session token or
  an event ticket), lives 2 minutes and is asked for at every (re)connect, and the
  member must still be able to sign in when it is used; locking a member or making
  them alumni closes their sockets (`kickFromTasks`). The page
  applies pushes like its own answers, reads again on a gap in revisions, and
  catches up when the socket opens or comes back, reading again only what was read
  before that connection began (Plan AU 1; a drop reads nothing). An open task has
  no poll of its own: the board's poll reads it again when the revision moves
  (Plan AU 2). Green / grey dot next to
  Công việc. Others' changes do not refresh the nav count (its 60 s poll does).
- **Free tier.** The board polls every 2 minutes while the channel is up, and
  every 30 s while it is not (15 s before Plan AV), so a poll must be nearly free: `task_board.rev` is
  bumped by every write batch, the client sends the rev it holds
  (`listTasks(since)`), and an unchanged board answers `{ rev, cards: null }` (1
  row, ~50 bytes, with the switch read in the same row) instead of the whole
  board. Any new write to tasks must bump it and push, or open boards will miss it
  (a test holds both).
- Switch: `system_config` `TASKS_LIVE_ENABLED = 'false'` turns the channel off
  with no deploy; boards fall back to polling every 30 s.
- **The board holds the work in progress (Plan AV, 01/10/2026)**: tasks not done,
  or done within `TASK_BOARD_DONE_DAYS` (30, in the contract, the same window the
  page shows), of projects not archived, found through `idx_tasks_board` (migration
  0034); the assignees read are only those cards'. A project's older finished tasks,
  and an archived project's, come on request ("Xem việc xong cũ hơn",
  `listProjectHistory`, 100 a page, its own `['task-history', id]` key). Names are
  joined in code from one read of the members, not row by row in SQL: measured on
  staging with 502 tasks, a full board read went from 4,865 D1 rows to 2,518 (a first
  version with `IN (subquery)` read 7,178, more than before), and it now grows with the
  work in progress, not with the club's history.
- **Opens at once (Plan AK).** The browser remembers the board and the last 30
  tasks opened (`lib/task-store.ts`, localStorage per member, never the live
  ticket, forgotten on sign-out and when someone else signs in; no email or bank
  detail is in it). They show at once and are read again at once (dated 0: the
  app's 30 s `staleTime` must not trust them). Pointing at, touching or tabbing to
  Công việc reads the board ahead; resting on a card 150 ms, pressing or focusing
  it reads that task (`usePrefetchTasks`, sharing `tasksQuery` / `taskQuery`).
- **A write is three D1 round trips (Plan AJ part 1)**: the session, one batch
  reading what the write decides with (`taskContext`, `projectContext`), and one
  batch that writes, bumps the revision and reads the result back. It answers a
  `TaskChange` (`{ kind: 'task', rev, task, activity }` or `{ kind: 'deleted', … }`);
  every write moves the revision by exactly one. Notifications and log lines run
  after the answer (`after()`, `env.defer`) and never fail the write. The comment
  count is a column (`tasks.comment_count`, migration 0028) moved by the comment's batch.
- **The page applies changes, it does not reload (Plan AJ part 2)**: a write's
  answer goes into the board and the open task through the pure
  `lib/task-changes.ts` (next revision applied, one already held ignored, one
  past a gap shown and the board read again). Comments show at once
  ("Đang gửi…", then Gửi lại if refused); moves and deletes show at once and
  undo only themselves; edits and new tasks wait for the answer so nothing typed
  is lost. A task opened from the board shows its card while the rest loads.
- Drag and drop is the browser's own (no library; OpenProject's board uses
  Pragmatic drag-and-drop, the same native API), from the `lg` breakpoint; only
  the layout that fits is rendered. While dragging, columns the rules refuse are
  dimmed and do not accept the drop. Below `lg` the columns are tabs and moves
  are buttons in the task. The open task is in the URL (`/tasks?task=12`), which
  is what notification links use.
- Comments: Enter sends; Ctrl+Enter, Cmd+Enter or Shift+Enter start a new line;
  Enter during IME composition (Telex, VNI) never sends.
- **The task dialog (Plan AT, 01/10/2026)** is laid out like Jira or OpenProject: from
  `lg` the task and its conversation on the left (comment box under it; the conversation
  follows its newest line like a chat while the reader is at its end, and stays put
  when they have scrolled up), status, moves and details on the right; on a phone two tabs, Chi tiết
  and Hoạt động, with the moves at the bottom of the details. Fields are **edited where
  they are shown** (`TaskInline.tsx`), each saving on its own through `updateTask`,
  one at a time so two quick edits never overwrite each other; delete is in a "⋯" menu.
  One person's consecutive comments read as one, as in a chat: their name comes back
  only after someone else's comment or an event (decided 01/10/2026); a comment on its
  way is grouped the same and its confirmed line replaces it in the same frame, so
  nothing flickers. Times read "11:41", "Hôm qua
  11:41", "30/09, 11:41" (`task-activity.ts`, tested), and a half-typed comment is
  kept per member and task for the tab's life (sessionStorage).

### The member area as drawn (Plan BF, 17/10/2026)

Every member screen was set beside its board on the design canvas at the same size and fixed until
it matched. It added: Cá nhân's Sắp tới (`getMyUpcoming`, the caller's own events and tasks due),
the time a share was said to be transferred (`splits.claimed_at`, migration 0037, shown on Duyệt
and in its approval dialog), `ClubEvent.invitedCount` ("37/42"), Thống kê's figures the rows cannot
give (`getActivityOverview`: meetings held, attendance in the period before; reports.team reads its
own Ban whatever it asks) and each member's debt in its table, the fund's counts, and the day's
sending budget over the campaign list (`getMailBudget`). Two page widths joined the three:
`ui.page.feed` (Thông báo, Gen) and `ui.page.article` (a document). Cài đặt's sections put their
buttons and their own line beside the title through `settings-actions.tsx`. The folded sidebar
still opens over the page on hover or focus (kept on the user's word).

### Choosing several rows (Plan BN, drawn by Plan BW, 28/10/2026)

One kit for every list that acts on several rows: `hooks/use-selection.ts` and `lib/selection.ts` (pure,
tested: choose, choose all of what is shown, drop what went away, lock to a kind), `SelectToggle` (the
"Chọn" button), `SelectionHeader` (the bar that takes the list head's place and sticks to the top),
`SelectBox` / `SelectAvatar` (the tick) and `hooks/use-bulk-run.ts` (each row through the same action and
server rules as one, refusals listed in one toast). While choosing a row is a plain element, never a button
or link holding a tick; a row that cannot be chosen has no tick and says why in readable text, never faded;
one kind at a time (`pickable(lock, kind)`); one question for the whole choice. Where it is: the khoản's
dialog, Cài đặt → Thành viên, Duyệt Cần xử lý, Thông báo, Bài viết, Thu/Chi Của tôi (Nhắc N khoản), Gửi mail
campaign list (Tạm dừng / Gửi tiếp N đợt) and a campaign's recipient table (Gửi lại N người lỗi:
`retryCampaign` takes the ids named, up to 50, and puts exactly those failed ones back; held ones stay held,
and a paused campaign keeps them held until Gửi tiếp). `selection-lists.test.ts` holds the pattern.

### One dialog frame (Plan CY 2, 29/11/2026)

After eoffice's "Common Component First": every dialog is the native `Modal` with a `size` (`.agents/rules/ui-conventions.md`).
The khoản's, the task's, Cài đặt, a receipt, the transfer QR, a mail template, the post editor's, the bulk pickers and
the phone's payer picker moved off the hand-made `useModal` overlays; `BottomSheet` is a native dialog (`size="sheet"`),
so a ⋯ on a phone stands above the dialog it was opened from. Esc and a click outside only ask a `Modal` to close.
`one-dialog.test.ts` holds it; `useModal` stays for two popovers anchored to their button.

### One table (Plan CY 3, 29/11/2026)

After eoffice's `AppTable`: every list of rows with columns is `DataTable` (`.agents/rules/ui-conventions.md`): Cài đặt →
Thành viên and Ngân hàng, Nhật ký, Thống kê's members, the debt report, Cá nhân's debts, the CSV import's preview, the task
list view. `one-table.test.ts` holds it; Markdown and a chart's figures keep their own tables.

### One select (Plan CZ, 29/11/2026)

Windows drew every `<select>`'s list as its own square box. Every choice from a list is now `Select`, whose list Chrome,
Edge and Safari draw in the club's look (`hb-select`, `appearance: base-select`, with a mouse only); a phone keeps its own
picker, Firefox the system list. `one-select.test.ts` holds it (`.agents/rules/ui-conventions.md`).

### Roles, mail and one-time grants (Plan DG, 29/11/2026)

Migrations 0066 to 0068, `docs/decisions.md`. Each permission outside the core in one role; Thành viên (every current
member, `mail.draft`, given on joining by `db/member-role.ts`); `mail.campaigns` approves and sends, hides a sent campaign
(`hidden_from_members`); every member reads sent campaigns (no recipients, `MailViewer` in `domain/campaigns.ts`) and the
articles' list. A role adds permissions by Ban (`role_team_permissions`, `db/role-ban.ts`, the one place a Ban touches
access, through a role held; `teams.test.ts` holds it). `grants.post` / `grants.campaign` lend one article or one
campaign to a member of one's Ban (Cài đặt → Cấp tạm, `domain/temp-grants.ts`, `temp_grants`): it ends once used, after 3
days, or taken back; the post and campaign handlers check it (`postAccess`, `sendCampaign`).

### The sign-in screen (Plan BG, 18/10/2026)

From lg the left half is the home page's own school of dolphins (`DolphinSchool`, Plan AP,
since Plan BP, 27/10/2026; the 3D loop of this plan is gone from the screen) swimming on navy with
two soft glows: it parts round the pointer and scatters on a click, the words above it let the
pointer through (only the logo and the footer link catch it). It loads after the form's first
paint in its own chunk (`lazyOptional`), is never started below lg, runs while the tab is shown,
and is a still picture under reduced motion. It has no stop button (decided 27/10/2026, as on the
home page). On a phone the same school, its calm
version, swims across the navy band behind the top of the form's card. (The 3D loop's video and
its renderer were deleted with the other dead code in Plan CB.)
The form's sizes are `ui.auth`; an error sits under the title with
the field it concerns outlined; Cloudflare's box is shown whole and centred, never clipped.

### Cài đặt, one dialog (Plan BI, 18/10/2026; every setting since Plan BY, 05/11/2026)

After Claude's settings, the user's word: Cài đặt in the menu (everyone has it) opens one popup over
the screen the member is on, holding the member's own sections and every club section they may open
(`visibleGroups`), Thành viên and Nội dung trang included; what a section does beyond its fields opens
a modal over it, never a third layer. The section is in the address (`?settings=<section>`, `menu` for
the phone's list; `account-dialog.ts`, `use-account-dialog.ts`), so Back closes it and a link opens it
where it should. From lg a column of sections beside the open one (80 rem wide, 60 for someone with no
club section); below it the whole screen, the list, then one section with a way back. **The page's head
(Plan DX part 5, 04/12/2026, after Kaneo, `settings-head.tsx`):** from lg a thin path bar ("Câu lạc bộ, Thành
viên, Ban" as steps, with Đóng), then, in what scrolls, the title, one line and the section's buttons at the
right, in a centred column (Thành viên and Dữ liệu phân tích, which are tables, take the width). A section's
tabs are sub-items indented under it in the column and in the phone's list; the phone keeps its own head, whose
back button leaves a service's page for the list of Kết nối. Every page starts at its top with the focus on its
title. Its own chunk
(`AccountDialog.tsx`), the club's sections another (`ClubSection.tsx`). `/settings?tab=…` lands in it
over Cá nhân (`SettingsRedirect`, `settingsFromOldAddress`). The members table's keys have a prefix
(`mq`, `mstate`, `memPage`, …: `MEMBER_PARAMS`) because the dialog lies over a screen with its own `q`
and `page`; they go with the section. `SaveBar` tells the dialog about unsaved changes
(`useSettingsDirty`), and it asks before leaving them. Giao diện offers Sáng, Tối and Theo máy
(`contexts/theme.tsx`: nothing stored is the device's, followed live).

**Six club sections (Plan DW, 03/12/2026).** The club's 11 sections became 6 and the member's 5 became 4:
Hồ sơ và đăng nhập (the password and Đăng xuất are cards of Hồ sơ), Thông tin CLB (`system`, with the banks list as a
card), Thành viên (Danh sách, Ban), Vai trò và quyền (Vai trò, Cấp tạm), Thông báo tự động and
**Kết nối** (`connections`, `ConnectionsPanel.tsx`): rows after Kaneo's Integrations in two groups, "Gửi mail và dữ
liệu" (Email gửi đi, Google Sheets) and "Chat và webhook" (ntfy, Discord, Telegram, Webhook), each with its state in
words and a dot (`connections.ts`, from data already read, no new action) and one button, the row being one stop for the
keyboard (a grid of cards until Plan DX part 5); a row opens its page in the section (`&connect=<id>`, a history entry,
so Back returns to the list), and an outside channel's page lists that provider's channels only with no platform to pick.
A tab (a sub-item since Plan DX part 5) follows its own permission (`SettingsSection.tabs`, `activeTab`); one who may
open a single one sees only the section. The
tab is `stab`, not `tab`, because the screens under the dialog own `tab`. Every address from before (`password`,
`banks`, `teams`, `grants`, `email`, `google`, `webhooks`, and `/settings?tab=…`) goes through `LEGACY_SETTINGS` in
`account-dialog.ts` and is replaced; the table never loses a row, since mail already sent carries them.

A service's page heads with its mark, name and state (Plan DX, `connection-logos.tsx`: inline paths, notices in
`THIRD_PARTY_NOTICES.md`). A provider with no channel shows numbered steps on the page itself (`ChannelSetup.tsx`,
the same fields as the dialog, `channel-form.tsx`); once it has one, the list with the guide folded under it
(`connect-guides.tsx`). The webhook samples in `connect-samples.ts` are run against the adapter by
`api/test/webhooks-guide.test.ts`, so a change to the payload, headers or signature changes the guide too.


### Paying from a phone (Plan BZ, 05/11/2026)

A phone cannot scan its own screen. The transfer dialog in Thu/Chi (`/bills?payment=1`), and a reimbursement on the khoản's dialog, offer
below `md` the bank's app through VietQR's deeplink (`dl.vietqr.io/pay`, `lib/bank-apps.ts`, the list in the code; the
app used last, else the member's own bank's, comes first; five fill in by themselves and are marked, the others only
open) and the QR saved as a PNG (`BankAppActions`, a canvas fed the service's `.svg`, the one form it allows to be read).
Each detail can be copied (`CopyValue`, `DebtItem.payerBank`, what `qrUrl` already carries). A payer with no account says
so, not a broken picture. Tạo khoản opens on step 2 (`OPENING_STEP`): the kind is already chosen, and step 1 has to say `?step=1`.

### A phone, kept to the list (Plan BY, 05/11/2026)

After NN/g on bottom sheets, Baymard on applied filters, and Apple and Material on action sheets and
floating buttons. `components/ui/BottomSheet`: short choices rising from the foot, title, visible Đóng,
Back closes it (it stands on a history entry of its own), never stacked; what a choice does runs after
it has gone (`afterSheetClosed`), since a navigation or filter written sooner would be undone by the
step back. `MoreMenu` is one below `sm`. A list's filter below `sm` is `FilterButton` beside the search
and `AppliedFilter`, a chip taking it off with one press (`PhoneFilter.tsx`); the pills stay from `sm`.
The bar's "+" offers what the member may create, the screen's own first (`routes/create-menu.ts`), and
goes straight to the form when that is only a khoản, so the screens' Tạo buttons start at `md`. The
header is 56 px: no second line, no theme button (it is in Cài đặt). ☰ stays apart from the picture,
since hiding the screens behind an account picture makes them harder to find. Điểm danh's figures,
which the filters already say, are one line there, and Thông báo opens on what was sent.

### Requests kept few (Plan AU, 01/10/2026)

Measured with Playwright on staging (`perf@hbac.test`, staging only): signing in
7 → 5 requests and 38.8 → 19.9 KB (it already returns the app data, which goes
straight into the cache); a comment or a field edit 2 → 1 (the
counts are read again only when a task's status or people change, `countsMayMove`);
marking notifications read updates the lists in place with the unread count the
server returns; money news (`staleAfter`) reads the money lists only, never the
profile or a receipt's bytes; a bill edit invalidates the bill exactly, not its
receipts. **A reload no longer shows a stored copy of the app data:** only the session token
is kept in the browser (`lib/auth-session.ts`), so after F5 `RequireAuth` shows a skeleton until `getMyProfile` answers,
then the app data is read; the old sessionStorage copy (`app-data-cache.ts`) is removed and scrubbed. The price is one
read before a member screen shows. Every interaction answers in 5–330 ms on a 4x slower CPU.

**A screen opened directly (Plan DL 4 to 7, 30/11/2026).** `routes/screen-prefetch.ts` starts the first reads of
`/posts`, `/mail`, `/bills`, `/approvals`, `/tasks` and `/notifications` as the app shell mounts, beside the screen's
chunk, with the options the screen's own hooks use (`services/screen-queries.ts`), only what the member may read. The
other screens are warmed only once the open one has shown and the network is quiet, never on a saving or 2G
connection. Chunks under 3 KB are merged (`experimentalMinChunkSize`). Gửi mail reads the tab in view and warms the
others when pointed at, touched or focused, so a tab's count shows once it has been read. The first live connection
treats what was read since the page started as fresh, so the counts are asked once per load.

### What a member owes (Plan CE, 20/11/2026)

Thu/Chi shows what remains to transfer and what was reported and waits for the payer. Trang chủ (`/home`) shows a finance summary alongside club work. What is owed is grouped
by who fronted it (`pages/portal/pay-groups.ts`, `PayGroups.tsx`): one QR for the sum (its transfer content names
every khoản, `groupTransferContent`) and one "Đã chuyển" reporting them all through the same action. Each share says
its due date, the khoản's date plus `REMINDER_DAYS_THRESHOLD` (`dueOf` in the contract, `DebtItem.dueDate` and
`daysPastDue`), and the reminders and Thống kê count "quá hạn" from it. Thu/Chi heads with "Tôi cần trả"
(`OwedCard`), and a member who owes is not sent to the form; the one who fronted a khoản sees "N người chờ bạn xác
nhận" in its dialog (`MyCreatedBill.toConfirm`).

### Reimbursements and receipts (Plan R)

A bill has a `kind`: `split` (shared among members, as always) or
`reimburse` (a member spent for the club; **the club fund pays them back**).
A reimbursement has no splits, so every member-debt query, all of which join
`splits`, ignores it. Its life: PENDING_APPROVAL → OPEN ("chờ hoàn") → DONE
("đã hoàn", `reimbursed_at`/`reimbursed_by`), or REJECTED / CANCELLED.

- It **never skips the queue**, and **nobody approves or pays back their own**
  (`ownReimbursementProblem`); the system role is the escape hatch for a club
  whose only approver spent the money.
- **Thu/Chi → Xử lý (`/bills?section=work`, Plan DU) keeps the two tabs and one row per khoản of Plan BV**: **Cần xử lý** (what waits on the
  viewer: approve a new khoản, confirm the shares reported as paid, pay a club reimbursement back) and
  **Đã xử lý** (what the viewer did: Đã duyệt, Từ chối, Đã xác nhận, Đã hoàn tiền). `getMyApprovals`
  (`domain/my-approvals.ts`) decides the rows from the record and the viewer's permissions
  (`bills.approve`); the screen asks no permission itself (a test holds it). A row opens the khoản's
  dialog, where the work is done ("Việc của bạn", `BillWork.tsx`, `use-bill-work.ts`) and its badge
  changes; `?bill=` still opens it. Tabs are in the address (`?tab=todo|done`, `&chip=`); the old six
  names arrive in mail already sent and go through `legacyTabTarget` (`approval-tabs.ts`): Chưa thu
  to Thu/Chi `?stage=unpaid`, Khoản người khác to Thu/Chi `?scope=club`, `mine` to `/bills`.
  The Thu/Chi menu shows a red dot when work is waiting. The Xử lý tab has a red dot in its corner while khoản wait (Plan EA; the number is read out, not shown). Old /approvals links retain these destinations.
- **Paying a share is one flow (Plan BV)**: the member reports having paid, then the advancer (người
  ứng) confirms having received it. Confirming is offered only after the report (`canReview`); a
  share nobody reported (cash) is recorded from the person's ⋯ menu, "Ghi đã nhận tiền" (`canSettle`),
  behind a warning that they have not reported. The QR only helps to pay, it is no step or state.
  Share words: Chưa thanh toán, Chờ xác nhận, Đã thanh toán (`SHARE_LABEL`).
- **The khoản's history is complete, and every member on it reads it (Plan BV, migration 0043)**: each step of a
  payment (reported, confirmed, refused, recorded by the payer, taken back) and each edit is a row of
  `bill_events` (who, whom, when, note), written by the action itself (`recordBillEvent`, never failing it);
  `getBillDetail` hands the same timeline to the creator, payer, every person on the khoản and approvers
  (`buildTimeline` fills in from the state only where nothing was recorded, so older khoản still read). Cá nhân's
  rows open the khoản's dialog. **The payer may take back a confirmation in every case, always with a reason**
  (`revokePayment`, `canRevoke`, the person's menu "Thu hồi xác nhận"): the share returns to Chờ xác nhận
  (it had been reported) or Chưa thanh toán, a done khoản reopens, the member is told with the reason.
  `settlePayment` only records now. Never the payer's own share.
- **Who approved is recorded (migration 0042)**: `bills.approved_by` and `approved_at`, back-filled
  from the log (`APPROVE_BILL`; the name only when exactly one member bears it). Đã xử lý counts only
  what the person did themselves. `getBillDetail` carries what the caller may do as a list (`actions` on the khoản and on
  each share, Plan CY 1: code, words, reason asked, blocked and why; `shared/contract/src/bill-actions.ts`), drawn by the
  dialog as it comes, the old `can*` flags beside it for one release, the approver, the refund
  account (only when the viewer may pay back) and a timeline (`domain/bill-timeline.ts`).
- **The khoản dialog (Plan BV, drawn again by Plan BW, 28/10/2026 after the BKO document dialog and
  Claude's own lists)** is wide (`lg:max-w-5xl`, a fixed height from lg so tabs never resize it). The title
  in the accent colour at the left, a round close and a ⋯ menu at the right: the menu holds Sửa khoản,
  Nhắc N người chưa trả, Gửi lại thông báo and, apart, Huỷ khoản, so there is **no foot of buttons**; the foot
  exists only to save an edit or to decide on the whole khoản (Từ chối, Duyệt, Đã hoàn tiền,
  `BillWorkFooter`). Left: one calm sentence of what waits on the viewer, one line of figures with a thin bar,
  then the people in groups (plain small headings with their sum), each row its picture, name, amount and,
  when the payer is to confirm, **one light "Xác nhận" button** with the rest ("Chưa nhận được", "Ghi đã nhận
  tiền", "Thu hồi xác nhận") in the row's ⋯. Right: a panel with underlined tabs, Thông tin, Lịch sử (open
  first), Minh chứng (`BillSidePanel`). **Chọn** replaces the list's head with a bar in the same height that
  sticks to the top (`SelectionHeader`: tick of all and "N đã chọn", the one action, a ⋯, Huỷ); the tick takes
  the picture's place (`SelectAvatar`), so nothing shifts, and a row that cannot be ticked is dimmed with why.
  No coloured side bar on rows or notes (decided 27/10/2026): a fund payment is told by its "Chi từ quỹ" chip
  alone.
- **/bills is Thu/Chi, the list (Plan BT, widened by Plan BV)**: Khoản của tôi, every khoản the member
  created or fronted (`getMyCreatedBills`), with state chips and counts (`bill-stage.ts`: one set of
  words for where a khoản stands, used by the list, Duyệt and the khoản's dialog; the chip "Còn người
  chưa thanh toán" is the old Chưa thu), a search without accents, pages, months. A holder of
  `bills.viewAll` also gets "Của tôi | Toàn CLB" (`?scope=club`, Plan DK, 30/11/2026; view only): every khoản of the
  club in any state (`getClubBills`, `GET /club/bills`, newest 500, no bank detail or email) in the same list, chips,
  search (creator and payer too), months and paging, opening on the chip "Chờ xác nhận" (shares reported and waiting
  on their payer; `?stage=all` for everything); other members never see another's khoản, and the server refuses them. A fund payment (`reimburse`) reads 'Chi từ quỹ',
  a shared one 'Thu từ thành viên'.
  The menu's Thu/Chi opens it; `landing()` (`bill-landing.ts`) sends a member with nothing created and
  no draft straight to `/create-bill` and waits while anything is unread, so a first khoản just
  created does not bounce back to the form. A draft shows as a line 'Đang soạn dở, Tiếp tục'. The
  "+" buttons (phone bar, Cá nhân) open the form directly; creating a khoản returns to the list.
  A former member keeps the list (no button, no form).
- Whoever pays the fund back sees "Quỹ CLB cần hoàn" on /approvals with a VietQR code into the
  requester's account: the one place a member's bank details reach someone else,
  and only holders of `fund.pay` (decided 28/09/2026 for `bills.approve`, moved to `fund.pay` by Plan AR).
- Any bill can carry up to 5 **receipts** (images shrunk in the browser, or
  PDF; sniffed by bytes). Any picture the browser can read is accepted (JPEG,
  PNG, WebP, GIF, AVIF, BMP, TIFF via a lazy decoder, HEIC in Safari) and
  converted to WebP/JPEG as it is picked, so it previews; the server still
  stores only JPEG/PNG/WebP/GIF/PDF. HEIC in Chrome/Edge is refused with a
  "convert to JPG" message: its decoders need eval (decided 28/09/2026). Phones
  get a "Chụp" tile that opens the rear camera and a link to an **event or a project** (costs per
  event on the dashboard).
- **Receipts are private**: R2 keys `receipt/<sha256>.<ext>`, which the public
  media route (`img/…` only) never serves; read through `getBillAttachment`
  (JSON, signed in, creator / payer / people on the bill / approvers). They are
  kept once a reimbursement is paid back.

### Data for analysis (Plan U, 20/11/2026, migration 0048)

Kept so what happens today is never lost, read by Power BI and Looker Studio, never shown on a screen as such.

- **Ban on events and projects**: `team_id` (leads) and `event_partner_teams` / `project_partner_teams` (take part),
  picked in both editors (`TeamLeadPicker`, `domain/team-lead.ts`). A label only: the audience and the members decide who
  is in. An archived Ban is refused unless the record already had it.
- **Who was invited** (`event_invitees`, `events.invitees_taken_at`): taken at the start, at the first check-in, or by the
  hourly job (`snapshotStartedEvents`); from then on the report, the projector, the statistics and a member's own
  attendance count against it (`expectedAt` in `club-events.ts`). Someone in the audience but not on the list is added
  when checked in; a changed audience lets the list go (it is taken again). `events.ends_at` is optional.
- **Copies of what is deleted** (`archived_records`, `db/archive.ts`): `archiveStatement` reads what is about to go and
  the copy goes first in the deleting batch (events with check-ins and list, a check-in undone, tasks with assignees and
  status history, projects, withdrawn announcements with who read them, a khoản's shares before an edit replaced them).
- `task_assignees.assigned_at`, `project_members.joined_at`, `project_member_history` (who left a project, when).
- `activity_events` (ids only): every sign-in (`issueSession`), a document opened (`getDoc`), one notification read.
- **Periods and export** (`analytics.manage`, Cài đặt → **Dữ liệu phân tích**, `AnalyticsPanel.tsx`): periods may
  overlap (`periodProblem` in `contract/analytics.ts`); 13 tables (`EXPORT_TABLES`, columns fixed in `COLUMNS`,
  `domain/export.ts`, SQL in `db/export.ts`, one batch) are built in the first minute tick after midnight and on
  "Dựng lại ngay", into R2 `export/<table>.csv` (UTF-8 with BOM). `GET /api/export/<table>.csv?key=…` (or Bearer) is
  hand-registered in `index.ts` and **not public**: an export key (`hbx_` + 64 hex, shown once, SHA-256 stored, a year,
  revocable), its holder still able to sign in and still holding `analytics.manage`; every read logs `EXPORT_READ`.
  No column is an email, phone, bank detail, password or token (`export.test.ts` reads the SQL and the columns).

### Live effects of every write (Plan LIVE, 20/11/2026)

`api/src/live/effects.ts` names, for each write action, what it does to other people's open screens: "read again"
topics (`members`, `events`, `docs`, `announcements`, `mail`, `posts`, `site`, `settings`, `analytics`), pushed by the
router after the answer (`pushStale`, `{ kind: 'stale', topics }` through `TaskHub` /notify to the topic's readers,
`TOPIC_READERS`); or an existing push (`bill`, `tasks`, `inbox`, `event`); or nobody, with the reason. A new write
missing from it fails `live-effects.test.ts`. The browser reads again the keys of `TOPIC_KEYS` (`lib/live-notify.ts`),
only those on screen. Off with `TASKS_LIVE_ENABLED = 'false'`.

### Statistics (Plan R part 2, Plan X2)

**Thống kê** (`/dashboard`) is open to every member and has two tabs:
**Thành viên** (attendance, tasks, money per member) and **Quỹ** (the fund's
figures, charts loaded only there; `reports.view`). Periods: current gen
(default), 3 months, 6 months, all time. The members directory was removed
(decided 28/09/2026); `/members` redirects here, profiles `/members/:id` stay.

- Computed on read from what already exists (check-ins, tasks, bills); no new
  table. The pure parts (`attendanceFor`, `taskStatsFor`) live in
  `domain/activity.ts` and are unit-tested.
- Attendance counts only events the member was in the audience of and that
  have started; "on time" counts only finished tasks that had a due date.
- **Who sees what** (decided 28/09/2026, Ban 30/09/2026): everyone sees their
  own; holders of `members.manage` or `reports.view` see the whole club (the
  server refuses the club table to anyone else), with a Ban filter; holders of
  `reports.team` see the table of their own Ban (`getTeamActivity`) and their
  teammates' activity, never another Ban's.

### Documents (Plan S)

`/docs`: processes, forms, guides and rules, written in Markdown (tables and
checklists via `remark-gfm`, raw HTML off) with a table of contents from the
`##`/`###` headings and a block of form links (icons from `taskLinkKind`).
Members only: alumni see nothing, and no public handler, the sitemap or
`seo.ts` touches the `docs` tables (a test reads those files).

- Who reads and who edits one document is `docAccess` in the contract, pure,
  used by the server to decide and by the UI to offer. `docs.manage` does
  everything; holders of a document's **editor roles** change its content
  only (pinning and the role lists are kept as they were); a document with
  **reader roles** is a 404 for anyone else.
- Adding or removing an editor role goes through the escalation guard
  (`assertCanGrant`), like every other place roles are handed out.
- The slug is made from the title once (`-2`, `-3` on a clash, `new` is
  reserved for the editor page) and kept, so shared links survive a rename.
- Search matches `search_text`, the title, summary, body and link titles
  folded to ASCII lower case on write (`foldText`), so "muon phong" finds
  "mượn phòng".

### Mail to a list (Plan AB, part 1)

`/mail` (permission `mail.campaigns`): a campaign is a subject and a Markdown
body with `{{Column}}` variables, sent to a pasted list or CSV (first row the
headers; the email column is found by name or by its values; duplicates and bad
addresses are dropped and reported). **Templates** (Plan AM) are the club's own,
in `mail_templates` (migration 0031; the four it started with, event, partner,
recruitment, HBAAC, are ordinary rows): a Mẫu mail tab to create, edit and delete
them, a new campaign or a form's confirmation starts from one, "Lưu thành mẫu"
keeps a campaign's content as one.

- **HTML only, edited on the mail itself (Plan AZ, 17/10/2026).** There is no Markdown
  way of writing any more: an old Markdown template, draft or form confirmation opens
  written out in HTML in the frame it was sent in (`useHtmlOnly`), and the server writes
  any Markdown it is sent out in HTML before saving (`htmlOnly`, `markdownMailAsHtml`);
  what was sent in Markdown stays as it was. The editor's default is **Sửa nhanh**
  (`MailVisualEditor.tsx`): the mail in a frame that runs nothing (`sandbox=allow-same-origin`),
  words edited where they stand, a button, link or picture picked and changed in a panel
  (unsafe addresses refused), variables put at the caret; every change is written back to
  the HTML without the editor's traces (`mail-visual.ts`). **Mã HTML** is one press away. Since Plan CG 6
  (26/11/2026) a toolbar aligns the line or picture picked (left, centre, right, justify; a picture also small,
  medium, full), written as inline styles (`withStyle`), and every mail is drawn in one `MailFrame`: the preview at
  1024 px (a phone 390) shrunk to its column with Xem cỡ thật beside it, the editor at the column's width, both as
  tall as the mail.
  Every campaign starts from a template (the club's own frame is the card "Khung CLB"),
  remembers it (`template_id`, migration 0036) and can save its changes back to it after
  asking ("Lưu vào mẫu").
- **Free HTML (Plan AY, 16/10/2026), the default on the mail screen.** A template,
  a campaign and a form's confirmation each have a `format` (migration 0035):
  `html`, the whole mail as the reader sees it, with no frame of ours (new ones start
  from `starterMailHtml`, the club's frame written in HTML), or `markdown`, as
  everything written before (kept, sent as always). An HTML body is stored as typed
  and made safe on every way out (`mail/render-html.ts`, `rehype-sanitize` with a
  mail allow-list): scripts, frames, forms, `on…` attributes, `javascript:`,
  `<base>`, `@import`, `expression()` and non-https CSS addresses go; tables, inline
  styles, a `<style>` block, pictures (https, or the club's own) and links stay.
  Variables fill in text and addresses, escaped, every address checked again once
  filled; the line saying why the reader gets it is always added at the end (decided
  16/10/2026), and a text part goes beside it (`htmlToText`). The editor
  (`MailBodyHtml.tsx`) shows what will be taken out and the size (`checkMailHtml`;
  Gmail clips past 102 KB), converts a Markdown mail to HTML (`convertMailToHtml`,
  never back), opens a `.html` file, and previews at a computer's or a phone's width.
  CSS in a `<style>` block is not moved inline (decided 16/10/2026): the checks warn.
  Before this, the queue read a campaign's subject and body only, so its own frame
  showed in the preview and test but not in what was sent; it reads it now.
- **The mail's frame** (Plan AM, `MailStyle`, `sanitizeMailStyle` in the
  contract): accent colour, top line (the club's name when empty) and the
  sender's own line above the footer, which always says why the reader gets it;
  on campaigns (migration 0032) and templates, edited under Khung mail with the
  content. A link titled "nút" (`[Đăng ký ngay](https://… "nút")`) is drawn as a
  button in the accent colour.

- The HTML is built on the server (`mail/render-markdown.ts`, unified with GFM,
  raw HTML dropped), styles written on each element for Gmail/Outlook, aligned
  blocks as on the site. Values fill the variables **after** rendering,
  HTML-escaped; every link and picture address is checked again once filled
  (http(s), mailto, tel only). The screen previews each recipient's mail in a
  sandboxed iframe and can send a test to oneself.
- `mail_recipients` is the queue for everything. Gửi answers at once and sends
  a first round of 20 in the background (`env.defer`); then, since Plan CI (27/11/2026), a screen showing a sending
  campaign (its page or the list) asks for the next round as soon as one ends (`sendCampaignRound`, `useCampaignPump`),
  and the `* * * * *` cron (`mailTick`, every five minutes before) sends what no screen is there for. A round stops at
  200 mails or about 22 seconds, so Gmail's pace (about a mail a second) is the limit. A quota answer holds the queue an
  hour (KV `mail:paused-until`) and marks campaigns paused; failed ones can be
  retried. Recipients (people outside the club) are deleted after 90 days.
- **Sending is batched (Plan AD)**: `openMailSession` in `mail/send.ts` reads
  the mail settings once and keeps **one SMTP connection** for a whole batch
  (reconnecting once if a used connection drops); `sendMail` is a one-mail
  session. A campaign's Markdown is rendered once per run (`compileMailBody`,
  then `fillMailBody` per recipient), and every mail carries a text/plain part.
- **Claims**: a run takes its rows with one `UPDATE … RETURNING`
  (`claimed_at`, migration 0024), so a click and the cron together never mail
  anyone twice; a claim older than 3 minutes (10 before Plan CI) is taken again. Sent rows are
  marked 5 at a time together with a check that they are still queued, so a
  pause is seen within 5 mails.
- **Two sending accounts (Plan CG 3 to 5, 26/11/2026).** Cài đặt → Email has a main and a backup account, the
  backup's keys in `system_config` ending in `_2` (`accountKey` in `db/mail-config.ts`); each counts its own
  rolling day in `mail_account_hours` (migration 0049) against `MAIL_DAILY_BUDGET` / `MAIL_DAILY_BUDGET_2`.
  `openMailSession` sends from the first with room; an account answering with its limit is held an hour
  (`mail:account-paused:<n>`) and the same mail goes from the other, so the queue stops only once both are out.
  Codes and a khoản's mail are never stopped by a budget. A campaign or template carries a `MailSender`: an
  account (null: either), a display name, a Reply-To, a plain-text signature and the closing line, on by default,
  reworded or off (changing the decision of 16/10/2026). Each recipient row says which account sent it.
- **Replies on the web (Plan CG 7, 26/11/2026).** With `MAIL_REPLY_INBOX` saved (Cài đặt → Email), a campaign mail's
  Reply-To is `inbox+<token>@domain` (`replyToken`, HMAC); Cloudflare Email Routing hands replies to the Worker's
  `email()` handler (`domain/mail-replies.ts`, `postal-mime`), which files them in `mail_threads` /
  `mail_messages` (migration 0050), files in R2 `inbox/`, tells the campaign's creator (`MAIL_REPLY`) and forwards
  the original to `MAIL_REPLY_FORWARD_TO`. Gửi mail → Phản hồi reads them (pictures off until asked) and answers in
  plain text from the campaign's account, threaded. Since Plan CL 4 (27/11/2026) mail sent straight to the inbox address is filed too, as
  Thư đến (`mail_threads.source = 'direct'`, one conversation per sender, the readers of `mail.campaigns` told), answered
  with the inbox address as Reply-To. Kept 90 days. Setup in `docs/mail-replies.md`; locally, POST a raw
  mail to `/cdn-cgi/handler/email`.
- **Limits it keeps by itself** (after listmonk and useSend): never more than
  `MAIL_DAILY_BUDGET` (default 500, Gmail's own limit since Plan CH, 27/11/2026; only mail sent from the web is
  counted) mails from the queue in a rolling 24 hours, paused with a reason until there is room; 5 failures in a
  row pause the campaign (a broken account or template must not burn the list).
- **The campaign list** (Plan AW): each campaign's status, progress bar and
  quick Tạm dừng / Gửi tiếp / Nhân bản; status chips with counts and a search
  without accents (`campaign-list.ts`). "Tạo đợt gửi" starts from a template card
  (or Trống); templates are read ahead so the dialog never opens on a blank list.
  Templates and forms are cards (a template's "Dùng mẫu này" makes a campaign).
- **A draft is five screens, one step each (Plan CE, 20/11/2026; `campaign-steps.ts`):** Mẫu (name, start again
  from another template, which `saveCampaign`'s `templateId` then remembers), Người nhận, Nội dung (the mail once,
  edited where it stands), Xem lại (each recipient at both widths, the checks, Gửi thử), Gửi (what goes, now or at an
  hour). The step is in the address (`?step=`), Quay lại and Tiếp in the bar say why one cannot go on, a step whose
  earlier ones are not done is never shown, and creating a campaign lands on Người nhận. Sent or scheduled, the page
  is its progress. What follows describes the parts each step uses.
- The campaign page (`pages/mail/`) walks three steps, Người nhận, Nội dung,
  Kiểm tra (`campaign-checks.ts`: blocking problems disable Gửi, advice does
  not), with a bar pinned at the bottom holding what comes next (Gửi thử cho
  tôi, Gửi N người, Tạm dừng, Gửi tiếp, Gửi lại người lỗi) and, when something
  blocks, a link to the step to fix. A loaded list folds into one line; variables
  are chips that insert; phones write and preview in two tabs and lose the bottom
  nav there (`actionScreen` in `AppLayout`). A recipient table (search, status,
  50 a page, `listCampaignRecipients`); the preview steps through every
  recipient at desktop or phone width, and "Gửi thử" uses the one on screen;
  Nhân bản (`duplicateCampaign`, content and list) is in the ⋯ menu.
- Locally, `MAIL_PROVIDER = 'log'` writes mail to the log instead of sending
  it; the code honours that only when `ENVIRONMENT` is `development`.

**The queue tells the truth (Plan CA, 06/11/2026).** A campaign's badge is read from its counts (`campaignBadge`:
Gửi lỗi, Xong, N lỗi), and nobody left to send to means it is done, however it got there (`settleCampaigns`, also
on the minute job). "Gửi lại" touches only the failed: on a campaign a person paused they wait with the held until
Gửi tiếp. No sending account: the screen blocks and the server refuses (`mailProblem`). A list's rows left out, its
likely typos (`emailTypo`, kept) and its empty cells (`blank_counts`, advice on the variables a mail uses) stay on
screen. Vietnamese written apart (NFD) matches. A run stops taking mails after `RUN_MS` so that what went is marked and
the rest is handed back before the platform cuts it off.

- **The budget is counted where every mail passes** (`openMailSession`, table `mail_sent_hours`, written every 10
  mails and on close): bill mail, codes and tests are in it, deleting a campaign gives nothing back. Only the queue
  stops at it; bill mail and codes never do.
- **Sửa nội dung cho người chưa nhận** (`moveCampaignRest`): from a paused campaign, those not yet mailed move to a new
  draft in one batch and it ends, so nobody can get both. Nhân bản says it includes those who already had it.
- **Hẹn giờ gửi** (`scheduleCampaign`, `unscheduleCampaign`, `mail_campaigns.scheduled_at`, as scheduled articles): a
  draft with a time, locked against edits so what was checked is what goes (`mustBeDraft`); the first thing `mailTick`
  does is `releaseDueCampaigns`, so it goes up to about 5 minutes late. Gửi ngay takes the time off; a copy does not
  carry it. No sending account when its time comes: it pauses with why and tells its creator (`CAMPAIGN_NOT_STARTED`).
- **No unsubscribe link** (decided 06/11/2026): `docs/decisions.md`.

### Google Sheets and forms that mail by themselves (Plan AB, part 2)

A campaign's list can come from a Google Sheet, and **Form tự động** watches a
Google Form's responses Sheet: every minute (every five before Plan CI; and on "Kiểm tra ngay") the
rows past `mail_forms.last_row` are new answers; each gets a confirmation (to
the email column, within `daily_cap`) and/or a note to the organisers, queued
like any mail (`kind` confirm / notify). Answers already there when a form is
added, or when its Sheet changes, are never mailed.

- Confirmations past `daily_cap` wait as `held` and go on later days, oldest first (`released_at`, Plan CA; they used to
  be lost). The card shows what waits, answers whose address could not be used (`bad_addresses`), and failed mail to see
  and send again (`listMailFormFailures`, `retryMailForm`).
- The system reads Sheets as a **service account** (`lib/google.ts`): a JWT
  signed RS256 with WebCrypto is exchanged for a token, kept in KV for 50
  minutes. The key is set on the web, **Cài đặt → Google** (`settings.manage`,
  Plan AF): the uploaded `.json` is checked with Google, then stored encrypted in
  `system_config` (`GOOGLE_SA_EMAIL`, `GOOGLE_SA_KEY_ENC`) like the SMTP
  password, and never sent back. The Worker secrets `GOOGLE_SA_EMAIL`,
  `GOOGLE_SA_KEY` (`node tools/google-key.mjs <key.json> [staging]`) are the
  fallback. Unset, the Sheet features say so. Guide: `docs/google-sheets.md`.
- No endpoint is opened to Google or anyone: the Worker only calls out. The
  pure rules (`newAnswerMails`, `tableFromRows`) are unit-tested; locally
  `GOOGLE_API_BASE` points at a stand-in, honoured only in development.

### Mail about one bill, by hand (Plan Y)

"Nhắc người chưa trả" and "Gửi lại thông báo" live on the bill itself (its
detail dialog) and next to each bill in Thống kê → Quỹ → Cần nhắc nhở; the
per-person debt report (CSV) is a button on the Quỹ tab. `triggerBillAction` is
`session` level and the record decides (`billMailRule`): approvers
(`bills.approve`) resend and remind at any time; the bill's payer may remind
the unpaid **once per Vietnam day** (a reminder that day by anyone, the
automatic job included, makes them wait), and never resends. Cài đặt has no
Công cụ tab any more.

### The HBAAC page (Plan AN)

`/hbaac` is rebuilt from the Claude Design mock (30/09/2026): its own night-and-neon
look (`hbaac` colours in Tailwind; dark in both themes on purpose), Michroma for
English words only (it has no Vietnamese letters) and Great Vibes, both loaded with
this page's code. Code in `frontend/src/public/hbaac/`.

- Everything is `SITE_CONTENT.competition`, fixed in `shared/contract/src/site-content-data.ts` since Plan CJ
  (27/11/2026; edited on the web before, in Cài đặt → Nội dung trang): intro, key visual, register poster, recap poster, reach figures, pictures,
  organisers, expert patrons, sponsor tiers, judges, training, finalists, moments,
  contact. Every part is optional and hides when empty; pictures are library keys
  (`img/…`, `MEDIA_KEY_PATTERN`), never URLs. The contact address is `mailbox`,
  not `email`, so the boundary tests stay strict.
- Built to the Claude Design mock (tab Cuộc thi HBAAC), word for word and to its
  sizes: its own header (menu of the page's parts, pink call to action) and footer
  line (`hbaac/Chrome.tsx`, loaded with the page only), 1280 px content.
- The phase (`hbaacPhase`: before, open, running, over) decides the order
  (`hbaacLayout`, tested): while open, the form and the sponsors follow the
  introduction; once over, the closing band with the recap, the finalists and the
  moments take their place. Rounds with a start time show their state.
- The competition's logo (three columns and the HBAAC wordmark, from `assets/LOGO ĐEN 1.png`,
  laid out flat: `/logo/hbaac-lockup.png` violet, `-white.png`) heads the HBAAC page and stands
  for HBAAC in the club's menu; the club's round logo stays for the club.
- The recap stays a YouTube/Facebook link, framed like a cinema screen, played only when
  pressed, with one press (01/10/2026): the player loads, without playing, once the recap is
  about a screen away, and the poster then lets presses through to it, since browsers start
  a video with sound only for a press in the player itself (`hbaac/Recap.tsx`).
- A picture the page shows keeps its file (`imageInUse` asks `siteContentUses`). New pictures are uploaded to the
  library as an article's are, and their keys written in `SITE_CONTENT`.

**The club pages beside it (Plan AO, 30/09/2026).** The club's header, home page, news
list and footer share the HBAAC page's 1280 px frame and header sizes (76 px from `md`,
40 px logo), so moving between the two keeps the logo, menu and button in place. The
two brands are not mixed (decided 30/09/2026): the club's pages stay blue, the home
page's HBAAC part included (`sections/HbaacSection.tsx`, loaded apart, the final's group
photo); only the menu's HBAAC pill and the HBAAC page itself wear HBAAC's colours. Links between the pages use React Router's
`viewTransition` (the logo glides, `.vt-logo`; off under reduced motion) and warm the
HBAAC page on pointer, touch or focus (`public/hbaac-warm.ts`).
Fonts are declared for Latin and Vietnamese only (`src/fonts.css`, `hbaac.css`): a Latin
Extended face overlaps the Vietnamese range and was downloaded on every page. The HBAAC
tech face is Saira made static at its one weight and width (`hbaac/fonts/`, OFL). Parts a
page can do without (the dolphins, the home page's HBAAC part, the HBAAC header) load with
`lazyOptional`: a file that fails to load leaves that part out, not the whole page.
Type on the club pages follows the Claude Design mock: Be Vietnam Pro for text
(self-hosted, Latin and Vietnamese, 400/600/700, `font-body` on `PublicLayout`),
Plus Jakarta Sans for headings, the wordmark and figures (`.club-site :where(h1…h4)`,
`font-display`); the member area and the HBAAC page keep their own faces.

**The school of dolphins (Plan AP, 30/09/2026).** Behind the home page's first screen a
school of the logo's dolphin (the vector shape, `public/dolphins/shape.ts`) swims on a
canvas, after chimai.io: boids, parting round a moving pointer, circling one left still,
scattering with bubbles on a click (on phones it only swims: no touch answers, 14 of them,
30 fps, 1.5× pixels, still while the page scrolls) (`dolphins/school.ts`, pure and tested). A swimmer turns at a limited rate
and rolls over gradually past a margin, so none flickers or snaps round. It
loads apart (~3 KB), takes no pointer events, runs only while the first screen is on
screen and the tab shown, and holds still under reduced motion. Every dolphin is the
logo's own shape, as drawn since 30/09. A computer's school swims as on production on
01/10/2026 (`bc482cb`; a simulation from the same seed matched it exactly on 02/10/2026).
A phone's is boids too, slower and gentler (`CALM`, 02/10/2026), each swimmer circling its own
way round (`curl`, as chimai.io's flock wheels): clockwise for one heading right at the top
of its circle, so the arched body follows the curve it swims, the other way for one heading
left; it rolls over as its circle takes it from left to right or back. It swims where its
head points, and its head turns with some weight (`steerTo`, `SPIN_EASE`): no sliding
sideways, no jerk (its turn changes by under 0.2° from one frame to the next), and at the
edge it is held in and turned round rather than bounced. No tail beat and no body sway there.
It answers no touch, keeps swimming while the
page scrolls, and its canvas only grows in height on a phone, since Safari's toolbar changes
the screen's height and a resized canvas is a cleared one. A window as narrow as a phone
(under 640 px) gets the phone's school, and a browser's device mode is followed live.
Resizing keeps each swimmer in its place in proportion and grows or shrinks the school to
the width (`resize`; clamping had piled the whole school against the edge of a narrowed
window).

### Writing articles (Plan X5)

The editor is a page, `/posts/new` and `/posts/:id/edit` (`posts.manage`), not a
dialog. From `lg` it is two columns: the form on the left, and on the right a
live preview of the **whole article** rendered by `public/components/ArticleView`,
the very component the public article page uses, inside an iframe carrying the
app's stylesheets so the phone and desktop frames get their real breakpoints.
Two more views show the news card and the Facebook/Zalo link preview (built
from the same fallbacks as `seo.ts`). Phones get Soạn / Xem trước tabs. A
Markdown toolbar (pure edits in `lib/markdown-edit.ts`), a copy kept on the
device while writing (`post-draft.ts`, offered back after a reload), and a
title bar pinned on top with Lưu nháp / Hẹn giờ / Đăng bài or Cập nhật
(below md the bar is one row, and those actions with the save state stand at the foot, where the app's bottom menu
is on other screens; Plan EB, 04/12/2026). After
publishing, a dialog (Plan AM) gives the article's address and Xem bài, which
opens it as visitors see it. An article is 896 px wide on a computer (max-w-4xl).

The list (`/posts`, Plan AW 7, 02/10/2026) is tabbed by category (Tất cả, Tin tức,
Thông báo, Sự kiện) with state chips (Đã đăng, Hẹn giờ, Nháp), each with its count,
and a search without accents; the filters live in the address in the news page's
English words (`?category=announcements&status=published`, `posts-list.ts`). An
article moves to another category from its ⋯ menu (`updatePost` with its own
content; a published one asks first, since the news page files it there).

Plan Z added, all tested end to end:
- **Alignment** without HTML: a block `:::center` … `:::` (left, center, right,
  justify, and `small`/`medium`/`full` for pictures). `lib/aligned-blocks.ts`
  splits the body; each part is still react-markdown with raw HTML off, in a
  div whose class comes from a fixed table; unknown, unclosed or fenced blocks
  stay text. Toolbar buttons wrap and unwrap (`alignLines`).
- **Undo**: toolbar edits go through `document.execCommand('insertText')` on the
  smallest changed stretch (`diffRange`), so Ctrl+Z / Ctrl+Shift+Z work.
- **Paste from Google Docs / Word** keeps headings, bold, italic,
  strikethrough, lists, safe links and tables (`lib/paste-markdown.ts`,
  turndown loaded on the first formatted paste); pictures are dropped.
- **GFM** in articles (tables, strikethrough, checklists), captions from a
  picture's title, a link dialog (https, mailto, tel only), word count.
- **Scheduled publishing**: `posts.scheduled_at` (migration 0022), on the hour;
  the hourly cron publishes due drafts (`publishDuePosts`) before the jobs.
- **Server drafts**: `post_drafts` (one per article per author, every statement
  scoped by `member_id`), saved 3 s after typing and offered back on another
  device; it never changes the article until Lưu nháp / Cập nhật. No public
  file reads it or `scheduled_at` (a test).

### Images (R2)

Article images upload to the R2 bucket `hbac-media` (binding `MEDIA`). The
browser shrinks them first (1600 px, WebP); the server sniffs magic bytes
(JPEG/PNG/WebP/GIF only, **no SVG**), caps at 5 MB and stores them under a
content-addressed key `img/<sha256>.<ext>`, so re-uploads dedupe and the URL is
cacheable forever. The `media` table is the library index. They are served
anonymously by `media-serve.ts` at `/api/public/media/*`, which reads R2 and
nothing else. **An article keeps its pictures whatever happens to the library**
(Plan AM): deleting a picture from the library always takes it out of the
library, and its file stays while any article, unsaved draft or public page
(the HBAAC page's pictures, Plan AN) shows it
(`imageInUse`, one SQL query); a picture an article stops using is let go once
nothing needs it (`releaseImages`). Uploads travel as multipart bytes, not base64
(the transport takes any Blob out of the arguments, `lib/multipart.ts` puts it
back as a Uint8Array for `decodeUpload`); a picture the library already holds is
reused by its key without a request; the editor gives each picture its place at
once and uploads them side by side. Pasting an external
https or Google Drive link as a cover still works.

Pictures reach the page through `srcSetFor` (`lib/image-variants.ts`): Cloudflare's
resized copies (AVIF/WebP) at the page's widths, a 1280 step and one at the original's
width; the camera original itself is never listed (it cost 3.4 MB on the HBAAC page on
phones and Retina screens) and is shown only if the copies fail (`dropVariants`).

### Avatars (Plan AA)

A member's own picture, `members.avatar_key` (migration 0027), on `Member.avatarUrl`.
**Only the member changes it** (`setMyAvatar` / `removeMyAvatar`, no member id
argument; the account dialog's Hồ sơ and their own profile). The browser crops it in a
circle (drag, slider, wheel, pinch; pure maths in `lib/avatar.ts`) to 512×512
WebP (`AVATAR_SIZE`; 256 before Plan CX, and those keep their size); the server sniffs JPEG/PNG/WebP only, caps at 1 MB, stores
`avatar/<sha256>.<ext>` and deletes a replaced picture from R2 once no member
points at it.

- Served **without a session** at `/api/public/avatars/*` (an `<img>` cannot send
  the token) by the same R2-only `media-serve.ts`, own prefix and
  `AVATAR_KEY_PATTERN`; the address is unguessable and who owns it is told only by
  signed-in APIs (decided 29/09/2026). A day in the browser, an hour at the edge,
  since a removed picture must stop being served.
- Screens get faces from the members list the app already holds
  (`useAvatarOf(memberId)`), not from each query. `components/ui/Avatar` falls
  back to the initial with no picture or a broken one (staging has production's
  rows but not its R2).
- Public pages never show member pictures. The HBAAC page may show photos of judges and teams uploaded
  for it by editors (decided 30/09/2026, Plan AN), never avatars.
- **A picture opens large, a name opens the profile (Plan CX, 29/11/2026).** On a profile, another member's picture
  opens large (`AvatarZoom`, at its own size, so an old 256 px one does not blur); one's own through "Xem ảnh", since
  pressing it changes it. `components/MemberLink` makes a name a link to `/members/<publicId>` from the members the
  app already holds (`useProfileHref`, no request), plain text for someone not in the list and while rows are chosen:
  a task's people, comments and history, a khoản's payer, creator, approver, shares and history (`BillDetail.createdById`,
  `approvedById`, `BillTimelineEntry.byId`, `subjectId`), an announcement's sender and readers, an event's attendance,
  Cài đặt → Thành viên. A profile shows what it always did; the email and Hoạt động keep their rules.

### Scheduled jobs

One cron fires **every hour** (`0 * * * *`, Plan X1). `scheduled.ts` runs each
job at the hour set for it in **Cài đặt → Thông báo tự động** (`?settings=automation`,
`settings.manage`; a row and a switch per job, a switch saved as pressed, back from Thông báo → Tự động with Plan DN;
the old `/notifications?tab=auto` opens it), Vietnam time, when switched on; which jobs are due is the pure `jobsDue` in `domain/schedule.ts`:

| Job | Keys in `system_config` |
|---|---|
| Debt reminders by email | `AUTO_REMINDER_ENABLED`, `AUTO_REMINDER_TIME`, `REMINDER_DAYS_THRESHOLD` (overdue after), `REMINDER_REPEAT_DAYS`, `MAX_REMINDERS` |
| Tasks coming due (in-app) | `TASK_REMINDER_ENABLED`, `TASK_REMINDER_TIME`, `TASK_REMINDER_DAYS_BEFORE` |

**Reminders a fixed time before the start (02/12/2026, migration 0074).** The reminder before an event is not an hourly job: the minute
job (`mailTick`, `remindEventsDue`) sends it while `EVENT_REMINDER_ENABLED` is on (on by default), at each moment the club chose
(`EVENT_REMINDER_OFFSETS`, minutes before the start, `60` until chosen; 1 day, 3 hours, 1 hour, 30 or 15 minutes, in the contract's
`REMINDER_OFFSET_CHOICES`), to everyone invited except those checked in. There is no per-event tick (`events.remind_by_mail` is
no longer written or read); the mail is the club's setting and a member turns it off for themselves. `event_reminder_marks` (one row
per event, member and moment) stops a second mail; an event made after a moment passed is reminded at the nearest moment still ahead.
The mail switch of a reminder (`EVENT_REMINDER`, `TASK_DUE`) sits on the reminder's row in Cài đặt → Thông báo tự động
(`SCHEDULED_RULES`), the other kinds under "Gửi kèm mail" (`instantMailKinds`), so no kind is set in two places. The daily approval
digest was removed (the mail sent at once for each report stays).

A cron run is not exactly-once: each job claims the day in KV (`job:<name>`)
before it starts, and the sweeps still skip what was reminded recently. Every
run writes one `CRON_RUN` log line (counts only); `getScheduleRuns`
(`settings.manage`) shows the last one per job on that tab. Locally, start with
`wrangler dev --test-scheduled` and call `/__scheduled?cron=0+*+*+*+*` (only the
jobs whose hour it is run).

### Email

`api/src/mail/send.ts` is the single seam. On staging, `routeMail` there sends
every message to `MAIL_REDIRECT_TO` instead, and nothing at all without it; a
test keeps any other path to a provider from appearing. It picks a `MailProvider` from the
`MAIL_PROVIDER` config value — the coordinator pattern taken from
`BKCLab/ediploma-v5`, so the email vendor stays a configuration choice.

`quota.ts` distinguishes "you have hit a sending limit" from an ordinary
delivery failure, because they need opposite responses: stop the batch versus
skip this address and continue.

## Testing

| Suite | What it covers |
|---|---|
| `api` (Vitest) | PBKDF2 and token round-trips, forgery and expiry; split arithmetic; quota detection; contract invariants |
| `frontend` (Vitest) | Pure logic: CSV export (formula-injection defusing), log filtering |
| `tools` (node:test) | Maintenance script behavior |
| `e2e` (Playwright) | The real Worker, D1 and KV from an empty database, no mail account (`MAIL_PROVIDER = 'log'`; `fail+…@` and `quota+…@` answer as a refusal and a limit, in development only): the mail queue, its screens, a form against a stand-in for Google (`server.mjs`), and every screen and main dialog at 390 and 1280 px, light and dark (axe, overflow, CSP). CI runs it |

The split-arithmetic property test is the one to keep: it asserts the parts
always sum back to the total, which is the bug the old `Math.floor` version had.

## Deployment

See [`.agents/rules/deploy.md`](.agents/rules/deploy.md). One `npm run deploy`.
