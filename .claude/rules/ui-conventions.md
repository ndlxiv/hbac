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

## Structure

- Screens live in `features/<area>/`. Shared widgets in `components/ui/`.
- Pure logic goes in its own file next to the screen (`debt-csv.ts`,
  `filter-logs.ts`) so it can be unit-tested without rendering.
- **No screen imports a transport.** Import `getApi()` from `../../api`.
  That is what keeps swapping the backend a one-file change in `main.tsx`.

## Layout

Desktop sidebar from the `md` breakpoint, mobile bottom nav below it. The mobile
bar holds at most 5 slots; anything else goes in the "Thêm" sheet. Per-screen
content is width-capped (`max-w-md` … `max-w-5xl`), not one full-width column.

## Tailwind

Class names must be **literal strings**. `bg-${color}-500` does not work: the
JIT compiler scans source text, so a dynamically built class is simply not
generated. Write the full class in each branch of a conditional.
