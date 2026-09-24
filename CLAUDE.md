# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

HBAC Finance Hub — a club bill-splitting / debt-tracking app (Vietnamese UI).

## Monorepo Layout

```
frontend/          ← React app (Vite, React 18, TypeScript, Tailwind v3) → Vercel
backend/           ← Google Apps Script API + the Google Sheet that is the database → clasp
mailer/            ← SMTP service (Node, nodemailer) → Vercel, separate project
shared/contract/   ← THE API CONTRACT: 30 actions, domain types, error codes
docs/              ← decisions.md (highest-priority source), architecture, roadmap, deploy
.claude/rules/     ← rules that apply to specific kinds of change (not auto-loaded)
.claude/tools/     ← gen-router.mjs
```

npm workspaces. Node ≥ 20.

## Dev Onboarding

```bash
npm ci
npm run build -w @hbac/contract     # other packages type against its output

# Frontend, against the live backend
npm run dev

# Frontend, fully offline (fixtures, no network, no real data)
VITE_USE_MOCK=1 npm run dev

# Backend: needs a scriptId
cd backend && cp .clasp.json.example .clasp.json && npx clasp login

# Mailer: needs SMTP credentials
cd mailer && cp .env.example .env
```

## Commands

```bash
npm run build            # contract, then frontend
npm run typecheck        # tsc -b across every workspace
npm run test             # all workspaces (56 tests)
npm run check:contract   # fails if the generated dispatch table is stale
npm run gen:router       # regenerate it

npm run test -w @hbac/backend    # runs the real Apps Script sources in a mocked VM
npm run deploy:backend           # clasp push && clasp deploy
npm run deploy:mailer            # vercel --prod
vercel --prod                    # frontend, from the repo root
```

There is no linter configured yet.

## Implementation Plan Discipline

Before implementing any non-trivial task, write a plan to `implementation-plan.md`
and stop — wait for approval before proceeding. Clearing the old content of that
file is fine.

## Precedence when sources disagree

```
1. docs/decisions.md     what the user has already settled
2. .claude/rules/*.md    rules for a specific kind of change
3. This file             general orientation
4. The code              what is, which may be what decisions.md is overriding
```

## Rules — read the relevant one before touching that area

They are **not** auto-loaded; this table is the only pointer to them.

| Rule | Applies to |
|---|---|
| [`.claude/rules/api-contract.md`](.claude/rules/api-contract.md) | Any change to a call between frontend and backend. The contract is generated — never hand-edit `98_actions.generated.js` or the frontend `api` object |
| [`.claude/rules/deploy.md`](.claude/rules/deploy.md) | Shipping. Three pieces deploy separately, order matters, and **never edit in the Apps Script web editor** |
| [`.claude/rules/ui-conventions.md`](.claude/rules/ui-conventions.md) | Anything in `frontend/src`. Toast/confirm instead of alert, brand/navy palette, `dark:` on every surface, per-action loading |

## Architecture

Full diagram: [`docs/architecture.md`](docs/architecture.md).

### The contract is the centre

`shared/contract/src/actions.ts` declares all 30 actions once: name, argument
order, auth level, and **where the session token sits** (`tokenArg` — first for
most, last for the older admin endpoints, inside the payload for `createBill`).

Three consumers read it: the frontend's typed client, the backend's generated
dispatch table, and CI. Adding an endpoint means editing that one file and
running `npm run gen:router`.

### Layer rules

```
frontend/src/
  features/      screens. Import getApi(), NEVER a transport
  components/    shared widgets, no data fetching
  api/           transport implementations + the generated client
  lib/           pure helpers, unit-tested

backend/src/     numeric prefixes pin the concatenation order clasp uses
  00_config      CONFIG, enums, DEFAULT_CONFIG
  10_sheets      the only module that talks to SpreadsheetApp for member/config/log rows
  20_auth        hashing, HMAC tokens, OTP, login
  30..50         domain: members, bills, queries, approvals
  60/61_mail     templates + the transport seam
  70_triggers    scheduled jobs
  99_router      doGet/doPost, dispatch + auth from 98_actions.generated.js
```

### Backend structure notes

Apps Script shares one global scope and concatenates files in project order, so
`filePushOrder` in `backend/.clasp.json.example` pins that order and a test
fails if a source file is missing from it.

`CONFIG` in `00_config.js` holds sheet names, 1-based column maps and enums.
Runtime behaviour is read from the `SystemConfig` sheet via
`getConfigValue(key, default)` — **change behaviour there, not in code**.

### Email

`sendMail_()` in `61_mail_transport.js` is the only place `MailApp` is
referenced; a test fails if another module calls it directly.

**Apps Script cannot speak SMTP** — `UrlFetchApp` is HTTP-only, there are no raw
sockets. Real SMTP goes through the `mailer` workspace over an HMAC-signed POST.
`MAIL_TRANSPORT` in `SystemConfig` picks the channel (`mailapp` default, `smtp`
opt-in) and is read at call time, so switching back needs no redeploy.

## Testing

| Suite | What it covers |
|---|---|
| `frontend` (Vitest) | Pure logic: CSV export (formula-injection defusing), log filtering |
| `backend` (Vitest + VM) | Loads the **real** sources via `filePushOrder` into a mocked Apps Script global scope. Proves every contract action resolves to a function, and that the router enforces auth from the contract |
| `mailer` (Vitest) | Signature verification, payload validation, and `signature-compat.test.ts` — signs with the real Apps Script code and verifies with the real mailer code |

`signature-compat` is the one to keep working: the two sides are independent
implementations of the same HMAC scheme, and drift would surface in production
only as "all email stopped".

## Deployment

See [`.claude/rules/deploy.md`](.claude/rules/deploy.md). Short version: three
separate deploys; backend first when the contract changed; `clasp deploy` keeps
the `/exec` URL stable; never edit in the Apps Script web editor.
