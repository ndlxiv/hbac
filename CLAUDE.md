# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

HBAC Finance Hub — a club bill-splitting / debt-tracking app (Vietnamese UI). Two tiers:

- **Frontend** (`index.html`): a single self-contained file. React 18 + ReactDOM loaded as ESM from `esm.sh`, JSX transformed **in the browser** by `@babel/standalone`, styled with the **Tailwind Play CDN**, icons from `lucide-react`. There is **no build step, no `package.json`, no node_modules**.
- **Backend + database** (`Code.gs`): a Google Apps Script Web App bound to a Google Sheet. The Sheet *is* the database.

## Commands

There is no compiler, bundler, linter, or test suite. Workflows are manual:

```bash
# Serve the frontend locally (then open http://127.0.0.1:8000/index.html)
python -m http.server 8000 --bind 127.0.0.1
```

- **Validate before deploy (important):** because JSX is Babel-transformed at runtime, any syntax error produces a *blank page* with the error only in the browser console. To catch this without a browser, transform the inline script with the same engine: install `@babel/standalone` in a scratch dir, extract the `<script type="text/babel">…</script>` body from `index.html`, and run `Babel.transform(code, { presets: ['react'], parserOpts: { sourceType: 'module' } })`. A throw = syntax error.
- **Visual / behavior check:** drive the local server with Playwright (headless Chromium) and screenshot at 390 / 820 / 1440 px in both themes. The app needs network access (CDN + the live Apps Script API).

## Frontend ↔ backend contract

All calls go through `run(fnName, ...args)` in `index.html`:

- If `google.script.run` exists (page served by Apps Script `doGet`), it calls the function natively.
- Otherwise it `fetch`es `WEB_APP_URL` with `POST`, body `{ action, args }`, and **`Content-Type: text/plain`** — this is deliberate to avoid the CORS preflight that Apps Script can't answer. Response shape is `{ success, data | error }`.
- The `WEB_APP_URL` constant near the top of `index.html` must hold the deployed `…/exec` URL. **If empty, the app silently falls back to a Mock API** (no real data).
- The `api` object maps friendly names to backend action strings (e.g. `createBill` → `createBillFromFormImproved`). The `doPost` `switch` in `Code.gs` and this `api` object **must stay in sync** — adding an endpoint means editing both.
- The admin password is verified **server-side** (`requireAdmin_` / `verifyAdminPassword`) and never shipped to the client. The `PasswordGate` component gates the Create/Settings/Logs tabs.

## Backend structure (`Code.gs`)

- `doGet` serves `index.html` via `HtmlService` (for the in-Sheet Web App mode). `doPost` is the JSON API gateway — a `switch` on `action` dispatching to the real functions.
- `onOpen` adds a Spreadsheet menu for admin tasks run directly inside the Sheet.
- `CONFIG` at the top defines sheet names (`Bill`, `SplitDetail`, `Data` = members, `Bank`, `SystemLog`, `SystemConfig`), 1-based column maps (`CONFIG.COLS.*`), enum values, and `DEFAULT_CONFIG`. Runtime config is read from the `SystemConfig` sheet via `getConfigValue(key, default)` — change behavior there, not in code.
- Email is sent with `MailApp`. Links embedded in emails use the `PUBLIC_APP_URL` config value (the Vercel site), **not** the Apps Script `/exec` URL.

## Deployment

- **Frontend → Vercel** (`vercel --prod`). Repo is private; free GitHub Pages can't host a private repo, hence Vercel. `.vercelignore` keeps `Code.gs`, `README.md`, and the guide off the public CDN. `vercel --prod` uploads the local working tree, so deploy from a checkout that has the changes.
- **Backend → Apps Script:** paste `Code.gs` into the script editor, then **Deploy → Manage deployments → Edit → Version: New version**. The `/exec` URL stays the same across New Versions (so the frontend's `WEB_APP_URL` doesn't change); choosing "New deployment" instead mints a *new* URL and would require updating `WEB_APP_URL`. Web app settings: Execute as **Me**, Who has access **Anyone**. **Editing `Code.gs` has no effect until you redeploy a New Version.**

## UI conventions

- Responsive shell: desktop **sidebar from the `md` breakpoint**, mobile **bottom nav below `md`**. Per-screen content is width-capped (`max-w-md` … `max-w-5xl`) rather than one wide column.
- Theme: class-based dark mode (`darkMode: 'class'`), toggled via a `ThemeProvider`, persisted in `localStorage('hbac-theme')`, with a pre-paint inline script in `<head>` to avoid a flash. Every surface needs both light and `dark:` variants.
- Tailwind custom scales: `brand` (sky blue) and `navy` (deep blue) — the HBAC palette from `logo/`. Use these, not raw `blue-*`.
- Cross-cutting UX is provided via React context: `useToast()` (non-blocking notifications) and `useConfirm()` (Promise-based modal). **Do not use `alert()` / `window.confirm()`** — use these instead.
- Per-component loading state should be **per-action**, not a single shared `loading` flag (a shared flag previously made unrelated buttons show spinners).
