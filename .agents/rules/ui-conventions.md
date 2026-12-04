# Rule — UI conventions

**Applies to:** anything under `frontend/src`.

## Non-negotiable

- **No `alert()` / `window.confirm()`.** Use `useToast()` and `useConfirm()`.
  `useConfirm` is promise-based; with `withInput` it resolves to the entered
  string, or `null` when cancelled — which is how callers tell "cancelled" from
  "submitted empty".
- **Colours come from the `brand` (sky) and `navy` scales**, not raw `blue-*`.
  They are the HBAC palette from `frontend/public/logo/`.
- **Every surface needs a `dark:` variant.** Dark mode is class-based and
  pre-applied before paint by an inline script in `index.html`.
- **Loading state is per action, not per screen.** A single shared `loading`
  flag previously made unrelated buttons spin. Keep a busy id (`roleBusyId`,
  `payBusy`, …) when several rows can act independently.

## Accessibility (Plan BA, 17/10/2026, WCAG 2.2 AA)

An independent audit against WCAG 2.2 and the WAI-ARIA patterns found 1,043 contrast
failures and dialogs that let the keyboard wander; these hold what fixed them. axe found
nothing on the 39 member screens afterwards.

- **Contrast.** Text on white or light grey is `slate-500` at the lightest (4.8:1), never
  `slate-400` (2.6:1); in dark mode `slate-400`. Text and buttons in colour are a 700
  (`brand-700`, `emerald-700`, `amber-700`, `rose-700`; white on `brand-600` is 4.1:1).
  On a grey bar (`bg-slate-100`) unselected words are `slate-600`.
- **Focus.** Rings are solid: `focus-visible:ring-2 ring-brand-600 dark:ring-brand-400`
  (fields: border and `ring-1` in `brand-600`). A ring at 60 % opacity was 1.9:1.
- **Every dialog is `Modal`** (`components/ui/Modal.tsx`, Plan CC; every one since Plan CY 2, 29/11/2026): the
  browser's own `<dialog>` opened with `showModal()`, which makes the page behind inert, keeps focus inside, closes
  on Esc and the back gesture and gives focus back to the opener (modern-web-guidance "dialog"). Write none of that
  by hand: no `role="dialog"`, no `aria-modal`, no focus trap, no Esc handler, no overlay `div`. `data-autofocus`
  picks where focus starts; a confirmation of something that cannot be undone starts on Huỷ. `closedBy`: `any` (Esc
  and a click outside, the default), `closerequest` (Esc only: a form with typed work), `none` (only the page closes
  it, e.g. while sending). Esc and a click outside only **ask** (`onClose`): the owner closes it by rendering it
  closed, so one that asks first (Cài đặt with unsaved changes) can stay. Toasts are a manual popover, so they show
  above it.
- **Every `Modal` says its `size`** (Plan CW: `confirm`, `short`, `list`, `form`, `work`, `screen`, `sheet`) and sets no
  width of its own; a dialog that needs another one says why beside it (Cài đặt keeps Plan BI's 52rem and 60rem).
  `one-dialog.test.ts` reads the source: a `Modal` without `size`, a hand-made `aria-modal` overlay, or `useModal`
  outside the two popovers anchored to their button (the sidebar's Thêm, a task's people) fails it.
- **Inside a dialog, an Esc handled in place calls `preventDefault`** (an inline edit cancelled, a menu closed), or the
  native dialog closes too. A sheet or popover opened from a dialog is a native dialog itself (`BottomSheet`), or it
  is written inside the dialog: anything put in `document.body` lies under the top layer, covered and inert. A
  dialog's list choosing rows passes `useSelection` the `dialogRef` of its `Modal`.
- **Every list of rows with columns is `DataTable`** (`components/ui/DataTable.tsx`, Plan CY 3, 29/11/2026, after eoffice's
  `AppTable`): columns declared (`header`, `cell`, `align`, `width`, `hideBelow`, `sortKey`), a name read as its caption,
  the head sticking while the page scrolls, sorting by a button in the header with `aria-sort` on the sorted column only,
  loading, error and empty, and below a breakpoint the same rows as cards (`cards.render`). Choosing rows stays with the
  selection kit: a column draws `SelectAvatar`, `rowProps` says chosen. `one-table.test.ts` refuses a hand-written
  `<table>` outside content tables (a chart's figures, Markdown).
- **Every choice from a list is `Select`** (`components/ui/Select.tsx`, Plan CZ, 29/11/2026): the browser's `<select>`, its
  open list drawn in the club's look by `hb-select` in `index.css` (`appearance: base-select`, with a mouse or a pen only, so
  a phone keeps its own picker; Firefox keeps the system list). The closed field takes `ui.field` or a filter's classes as
  any field. Space opens it, Enter picks. `one-select.test.ts` refuses a bare `<select>`. A choice with search, pictures or
  actions (the payer, the project, ⋯) is its own picker, not this.
- **Filter pills never hide behind what stands beside them** (Plan DE C, 29/11/2026): from `sm` they wrap. A list with
  many states may leave out the empty ones (`hideEmpty`: never the first nor the chosen) and read short names with the
  long one as `title`, as Thu/Chi does.
- **Never put a `transform` animation on a wrapper of the page**: it becomes the box every
  `position: fixed` dialog inside is placed in (a task opened from its link sat at the foot
  of the board, CLS 1.0). `.tab-fade` is opacity only.
- **One h1 per screen, the shell's.** `AppLayout` names the screen (header h1 and the tab
  title "X | HBAC"); `PageHeader` drops a title equal to it. Card titles under it are h2,
  a dialog's title h2 and its sections h3.
- **Tabs** (`components/ui/Tabs`) are one Tab stop, arrows and Home/End move; a bar wider
  than the screen fades where tabs hide. **The ⋯ menu** opens on its first item and moves
  with the arrows; on a phone it is a `BottomSheet` (Plan BY).
- **No status dots on tabs** (decided 04/12/2026, Plan EA). A tab with work waiting carries one red dot in its top right
  corner and no number (`Tabs`, `alert` with `count`; the number is read out); with nothing waiting it carries nothing.
- **Every field has a label tied to it** (`htmlFor`/`id` or wrapping); a placeholder is an
  example, never the label. Errors that stop a form show in the form (`role="alert"`), not
  only in a toast; error toasts stay 10 s.
- **A list still loading says so**, never "no members".
- **Nothing moves when data arrives** (CLS under 0.1 on every screen): what needs no data
  (a title row, filter bars) stands from the first frame, a placeholder keeps the size of
  what replaces it, and parts read later go below what is already there.
- **A short choice on a phone is a `BottomSheet`** (Plan BY, after NN/g): a title, a visible Đóng, Back closes it, never one over another, and what a choice does goes through `afterSheetClosed`. Nothing long: that is a screen.
- **Multi-filter screens use `ViewTabs` + `FilterPopover`** (`components/ui/FilterBar.tsx`, Plan DM, 01/12/2026):
  mutually-exclusive primary view tabs, words only (no numeric count badges), sit on the same row as search and a
  single `Lọc` button. Secondary criteria open on demand in a native `popover="auto"` anchored via CSS Anchor
  Positioning (`hb-filter-popover` in `index.css`, viewport-clamped fallback) on `sm+` and a `BottomSheet` on phones
  (`< sm`, where `ViewTabs` fold into the sheet). Active filter conditions are not printed as chips outside the toolbar:
  only a subtle dot on `Lọc` indicates active filters, and clicking `Lọc` reveals the details and `Xoá bộ lọc`. Initial
  loads apply no filters by default, and live filtered counts/totals stay in sync with the visible rows. Older single-row
  filter screens still use `PhoneFilter.tsx` / `FilterPills`. A table longer than a screen keeps its head (`sticky`, on a
  scroller with no top padding: a sticky head stops at it).
- **A screen's Tạo button starts at `md`** (Plan BY): below it the bar's "+" offers it (`routes/create-menu.ts`, add a new kind of thing there). A line under a title is hidden on a phone, so it may never be the only place something is said.
- **A dialog that fills the screen may sit inside a `space-y-*` list**: `index.css` takes the margin off `.fixed.inset-0` (its dim started 16 px down before Plan BZ).
- **Cài đặt's sections are built from `settings-ui.tsx`** (Plan BJ): `SettingsCard`, `SettingsRow` (name and a
  line at the left, the field at the right), `SaveBar` (off until something changed). A card never
  clips: a row's ⋯ menu opens past its edge.
- **Only a list that really grows pages, with `usePaged` and `PageBar`** (Plan BK, narrowed by Plan BX, 05/11/2026): Duyệt, Tài liệu, Điểm danh and Thông báo đã gửi read as one list (`page-bar-screens.test.ts` holds it). **A list that fits one page has no bar.** No count at the left (taken off 24/10/2026; screen readers still hear "Hiện 21 đến 40 trên 117", and a warning such as rows hidden by the filters stays there, even with one page). On a phone only "2/6" between two arrows, in the middle, 45 px, always 10 rows a page. From `sm` rows per page
  (10, 20, 50 or 100, remembered per list; until picked, a fixed number for the window's size,
  `defaultPageSize`, Plan BL; offered only when there is a choice, `offersPageSize`), numbered pages;
  the page in the address, back to page 1 on new filters; the list keeps the tallest page seen as its least
  height so the bar never rides up, except the last page when it is not full (`isPartialLast`: held at a full
  page it left a blank under its rows, 27/10/2026). Small bounded lists and the notification inbox (Xem thêm) do not page.
- **A dialog has no foot of routine buttons** (Plan BW, 28/10/2026): what is done now and then (edit, remind, resend,
  cancel) is its ⋯ menu, cancelling apart and red. A foot exists to save an edit or to decide on the whole record
  (approve, refuse, mark paid back). A row waiting on someone has at most one light button; its other actions are the row's ⋯.
- **Choosing several rows is a bar in the list's head** (`SelectionHeader`, Plan BW): it replaces the head in the same
  height and sticks to the top of the scrolling list; the tick takes the picture's place (`SelectAvatar`), so rows do
  not shift; one action filled, the rest in a ⋯, Huỷ at the end; a row that cannot be ticked has no tick and says why, its words never faded (a half-opaque row failed contrast, axe 28/10/2026).
  Never a bar floating over rows or stacked on a dialog's foot (`bill-modal.test.ts` holds it for the khoản's dialog). A row
  with no picture (Duyệt, Bài viết) opens a 40 px tick slot only while choosing; while choosing a row is a plain element, never a button holding the
  tick. A choice runs each row through the same action as one (`useBulkRun`), one question for the whole choice. The old `SelectionBar` is gone; a list that chooses
  several rows uses `useSelection` and `SelectionHeader`, and its card clips with `overflow-clip`, since `overflow-hidden` stops `sticky`
  (`approval-bulk.test.ts` holds both).
- **The ⋯ menu stands fixed to the screen** (`MoreMenu`, Plan CH, 27/11/2026): below its button, above it when there is
  no room below, so a card that clips (`overflow-clip` for a sticky head) never cuts it off. A list's last rows were losing it.
- **A destructive action goes in the ⋯ menu**, never beside a routine one; a disabled button
  says why next to it, or stays enabled and says what is missing when pressed.

## No middle dots, no em dashes (decided 18/10/2026)

- **Neither `·` nor `—` appears in anything a person reads**: screens, the tab title,
  toasts, dialogs, placeholders, `title` tooltips, the public pages, emails, log lines
  shown in Nhật ký, exported files, and design previews (artifacts) made for this app.
- Say it another way: a comma (`Người ứng An, 12/10/2026`), a colon, parentheses, a line
  break, or facts set side by side as separate elements with a gap between them (no glyph
  in the gap).
- Code comments and docs are not UI and may keep them.
- The browser tab title is the one place a separator stands between parts: `Duyệt | HBAC`.
- `frontend/src/no-separators.test.ts` and `api/test/no-separators.test.ts` read every string and
  JSX text (comments aside) and fail on either glyph (Plan BH).

## Shared styles (Plan Q, 28/09/2026)

- **Fields, labels, buttons, cards and dropdown panels come from
  `components/ui/styles.ts`** (`ui.field`, `ui.fieldBox` for a field with its own
  width, `ui.label`, `ui.button.primary` …, `ui.iconButton`, `ui.card`, `ui.popover`).
  Do not declare a local `FIELD`/`INPUT` string: that is how 10 kinds of input crept in.
  The sign-in screen's larger form (46px fields, 48px button, as drawn in Plan BG) is `ui.auth`,
  for the sign-in, code and new-password forms only.
- Sizes: fields about 42px, buttons 44px (`min-h-11`), 36px only in toolbars (44px on a
  phone: `primarySm`, `secondarySm`, `iconButton`); text 14px, labels 12px.
- **Checkboxes and radios are drawn in `index.css`** (18px, brand colour, dark
  variant). Put no size or colour classes on them: without `@tailwindcss/forms`
  such classes did nothing, and `h-4 w-4` would now shrink the drawn box.

## The redesign's widgets (Plan BD, 17/10/2026)

The member area follows the canvas "HBAC: Thiết kế lại giao diện" and the HBAC design
system (both artifacts, built from this code's own tokens).

- **Filters by state or kind are `FilterPills`** (`components/ui/FilterPills`): single-choice buttons with counts on the shared segmented surface (Plan DT). The selected item has a raised background and a forced-colors outline. Use the shared surface for custom view controls.
- **A row of figures is `StatCard`s** (`components/ui/StatCard`): label, the number large, one
  line under it; `tone` colours the number only.
- **A screen's tabs sit at the left**, its main action at the right of the same row (put the
  tabs in `PageHeader`'s children, not its `actions`).
- **A list's filters and search go in its card's head**, above the rows, not floating above it.
- A navy band (`bg-navy-900`) summarises a screen's state (Cá nhân, Gen & bàn giao); a light
  button on it is `brand-700` in dark mode, never white.
- The sidebar's group headings are small capitals; what waits on the member is a count at the
  end of the row (a dot on the icon when folded).

## Structure

- Screens live in `features/<area>/`. Shared widgets in `components/ui/`.
- Pure logic goes in its own file next to the screen (`debt-csv.ts`,
  `filter-logs.ts`) so it can be unit-tested without rendering.
- **No screen imports a transport.** Import `getApi()` from `../../api`.
  That is what keeps swapping the backend a one-file change in `main.tsx`.

## Layout

Desktop sidebar from the `md` breakpoint, mobile bottom nav below it. **As Cloudflare's
dashboard (decided 17/10/2026):** the screens in three groups under small headings
(Hoạt động, Nội dung, Quản trị; `NAV_GROUPS` in `AppLayout`), the button that folds the
sidebar at its foot (icon only); folded it is 64 px of icons only, and it **opens over
the page while the pointer or keyboard focus is on it, folding again when they leave** (kept
on the user's word, 17/10/2026: the tooltip-only version replaced it for a day and was asked
back; the page never moves, the sidebar lies over it). Since Plan CF (26/11/2026) only a mouse or a pen opens it (a tap fires mouseenter too), focus only from the keyboard (`:focus-visible`), it folds 300 ms after the pointer leaves and at once on Esc. Never a name under the icon. It is folded below 1280px and on the task board below 1920px, full
otherwise (`routes/sidebar-state.ts`); a click on its toggle is kept for that width band
and kind of page only. **Who is signed in sits top right** (`components/AccountMenu`): the
picture opens name, email, roles, Hồ sơ của tôi, Cài đặt tài khoản and Đăng xuất, on every
screen size; the sidebar holds no profile. The mobile bar holds at most 5 slots; anything
else goes in the ☰ menu. On a phone the header holds only the name, the bell, the picture and ☰, 56 px (Plan BY).

**Three page widths (Plan AW, 01/10/2026)**, `ui.page` in `components/ui/styles.ts`;
every screen takes one, never its own `max-w-*`:

| | Width | For |
|---|---|---|
| `ui.page.read` | 768 px | a profile, a document, a one-column form: lines stay readable |
| `ui.page.manage` | 1024 px, 1152 from `xl`, 1280 from 1800 px | lists, tables, settings, statistics, approvals, mail |
| `ui.page.work` | the whole area (the main area stops at 1536 px; only the task board goes edge to edge, `fullWidth` in `AppLayout`) | the task board, the article and campaign editors |

A screen's title row is `PageHeader` (icon, title, a line under it, its actions on
the right, under the title on a phone). Tabs are `Tabs` (`components/ui/Tabs`): a
segmented bar, as wide as its tabs from `sm`, the whole width on a phone, scrolling
sideways when it must and bringing the chosen tab into view; `short` labels for
phones, `stretch` for a choice inside a card. The ⋯ menu is `MoreMenu`. The task
board and the task dialog keep their own tab bars (columns, counts).

## Tailwind

Class names must be **literal strings**. `bg-${color}-500` does not work: the
JIT compiler scans source text, so a dynamically built class is simply not
generated. Write the full class in each branch of a conditional.

## Responsive and iPhone

Checked at 360, 390, 768, 1280 and 1920 px wide, plus laptops with a short
viewport (1366x657, the visible area of a 1366x768 screen).

- **Full-height layouts use `h-app` / `min-h-app`** (index.css), never
  `h-screen`. On iPhone 100vh is the height with Safari's toolbar hidden, so a
  100vh layout runs under the toolbar; `dvh` follows it.
- **Fields are 16px on mobile** (global rule in index.css). Below 16px iOS
  zooms the page when the field takes focus.
- Fixed bars at the bottom take `pb-safe`; `body` pads the landscape notch.
- **Tap targets at least 24px tall on mobile**, 44px for primary controls. A
  small text link gets `-my-2 py-2`: a bigger hit area, same layout.
- **Text sizes:** 12px (`text-xs`) is the floor in the member area, badges and nav labels
  included (Plan BA, 17/10/2026: 11px always came with a pale grey and failed contrast).
- The sidebar has to fit 13 items (an admin's full menu) on a 1366x768 laptop;
  items tighten below 800px of height (`[@media(max-height:800px)]:py-2`) and
  again below 700px (`!py-1.5`, `space-y-0.5`; the `!` because the 800px rule is emitted later).

## Hover (Plan CF, 26/11/2026)

- `hover:` applies only where a real pointer hovers (`future.hoverOnlyWhenSupported` in `tailwind.config.ts`, as Tailwind v4 does): a tapped button no longer keeps its hover colour. Press feedback on a touch screen is `active:`.
- Anything shown only on hover is also shown on keyboard focus and is always visible on a touch screen (`[@media(hover:none)]:opacity-100 [@media(pointer:coarse)]:opacity-100`).
- Opening on hover is for a mouse or a pen only (`pointerType`), never `onMouseEnter`: a tap fires it too. Content opened by hover or focus closes on Esc and stays while the pointer is on it (WCAG 1.4.13); something that disappears by itself holds while the pointer or the keyboard is in it (WCAG 2.2.1).
- A disclosure or popover closed with Esc gives the focus back to its button. `frontend/src/float-nav.test.ts` and `e2e/tests/float-nav.spec.ts` hold these.

## Motion (public site)

Just enough, never decorative. Helpers in `frontend/src/public/components/motion.tsx`.

- Only `opacity` and `translate` move, so nothing shifts layout (CLS stays 0).
- Everything switches off under `prefers-reduced-motion`.
- **Hover lift only on things you can click** (news cards). A card that lifts
  but goes nowhere reads as broken.
- Fade-in on scroll (`data-reveal`) is for a few static groups only
  (activities, HBAAC highlights and prizes, the About image). Never on lists
  that change with navigation, like the news pages: those must appear at once.
- A text effect keeps the real text in the DOM (hide letters, never duplicate
  them), so headings stay correct for SEO and screen readers.

## Rows of services and Cài đặt's page head (Plan DX part 5, 04/12/2026)

- A list of services (Cài đặt → Kết nối) is rows after Kaneo's Integrations, in named groups, each group a card: mark,
  name, state, one line, the action at the end. A row is one `button`, so it is one stop for the keyboard; the action
  is only drawn inside it.
- State is words plus a dot, never the colour alone (`connections.ts` says it from data the screen already has). Icons
  come from lucide; a service's own mark is an inline SVG path (`connection-logos.tsx`, notices in
  `THIRD_PARTY_NOTICES.md`), nothing is loaded from outside.
- A service's page is in the address and a history entry, so Back returns to the list.
- Over each page of Cài đặt, from lg: a path bar (`Breadcrumb`, a `nav` whose last step has `aria-current`; only a step
  with a page to go back to is a button), then in what scrolls the title row (`PageHead`: the `h3`, one line, the
  section's `SettingsActions` at the right). The page keeps to `ui.page.read`; a section that is a table takes the width
  (`FULL_WIDTH`). A phone keeps its own head with the back button.
- A section's tabs are sub-items indented under it in the column (and in the phone's list), always open, not a tab bar;
  `aria-current` sits on the sub-item. One who may open only one sees just the section.
