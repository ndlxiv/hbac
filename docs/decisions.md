# Decisions

Business and architectural decisions that have been settled. **This file
outranks the code and every other document** when they disagree — the code
shows what is, this shows what was chosen and why.

Add to the top. Include the date and the reasoning, not just the outcome.

---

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

## 2026-09-24 — Email goes through a Node SMTP service

Apps Script **cannot** speak SMTP: `UrlFetchApp` is HTTP-only and there are no
raw sockets. Real SMTP therefore requires a Node runtime, which is the `mailer`
workspace.

`MAIL_TRANSPORT` in the `SystemConfig` sheet selects the channel and defaults to
`mailapp`, so deploying the backend does not change mail delivery. Switching to
SMTP is a sheet edit, and so is rolling back — no redeploy on the incident path.

## 2026-09-24 — Apps Script `doGet` no longer serves the UI

Emails already link to `PUBLIC_APP_URL` (Vercel), so the in-Sheet web app mode
was effectively unused, and a hashed-asset Vite bundle cannot be served through
`HtmlService` without a second single-file build. Kept as a redirect.

## Open — needs the user's call

- **Staging Sheet + deployment.** There is currently one Apps Script deployment
  and one Sheet, both live. Nothing in this refactor has been deployed. Until a
  staging pair exists, the first backend deploy is also the first test.
- **Normalising `tokenArg` positions.** The token sits first, last, or inside
  the payload depending on the endpoint's age. The contract records the real
  positions; normalising them is a breaking wire change and has not been done.
