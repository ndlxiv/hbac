# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

HBAC Finance Hub — a club bill-splitting / debt-tracking app (Vietnamese UI),
running entirely on Cloudflare.

## Monorepo Layout

```
frontend/          React 18 + Vite + TS + Tailwind v3 → served by the Worker
api/               Cloudflare Worker: Hono API + D1 + KV + Cron Triggers
shared/contract/   THE API CONTRACT: 30 actions, domain types, error codes
tools/             migrate-sheets-to-d1.mjs (one-time import from the old app)
docs/              decisions.md (highest-priority source), architecture, migration
.claude/rules/     rules per kind of change (not auto-loaded)
```

npm workspaces. Node ≥ 20. **One Worker serves everything** — the SPA, the API
and the scheduled jobs — so there is a single deploy and no CORS.

## Dev Onboarding

```bash
npm ci
npm run build -w @hbac/contract     # other packages type against its output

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
node --test tools/migrate.test.mjs   # the migration tool
npm run deploy           # build + wrangler deploy

npm run db:migrate:local
npm run db:migrate:remote
npx wrangler d1 execute hbac-finance --local --command "SELECT ..."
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

Not auto-loaded; this table is the only pointer to them.

| Rule | Applies to |
|---|---|
| [`.claude/rules/api-contract.md`](.claude/rules/api-contract.md) | Any call between SPA and API. The contract generates both sides; tests enforce its invariants |
| [`.claude/rules/deploy.md`](.claude/rules/deploy.md) | Shipping, secrets, and the two SMTP-on-Workers constraints |
| [`.claude/rules/ui-conventions.md`](.claude/rules/ui-conventions.md) | Anything in `frontend/src` |

## Architecture

Full diagram: [`docs/architecture.md`](docs/architecture.md).

### Why Cloudflare works here

The blocking question was email. Apps Script could not open a TCP socket, which
is why the previous design needed a separate Node service just to reach an SMTP
server. **Workers can** (`cloudflare:sockets`), so SMTP is spoken directly and
that service is gone.

### The contract is the centre

`shared/contract/src/actions.ts` declares all 30 actions once: HTTP method,
path, argument names, auth level. The frontend's typed client and the Worker's
route registration are both derived from it.

The session token travels in `Authorization: Bearer`. Do not reintroduce a
token argument.

### Layer rules

```
frontend/src/
  pages/         screens. Use hooks from services/, NEVER the api client directly
  services/      React Query hooks; the only place queries and mutations live
  routes/        router config, role guard, nav table
  components/    shared widgets, no data fetching
  api/           transport implementations + the generated client
  lib/           pure helpers, unit-tested

api/src/
  index.ts       Hono app: route registration from the contract, error boundary
  routes/        one handler per action; auth already resolved by the router
  domain/        auth, members, bills, queries, approvals, notify
  db/            D1 access; the only place SQL lives
  mail/          provider strategy, templates, quota detection
  lib/           crypto (PBKDF2 + HMAC), QR, errors
  scheduled.ts   Cron Triggers
```

### Database

D1 (SQLite). Constraints live in the schema, not only in code: `UNIQUE(email)`,
`FOREIGN KEY`, `CHECK(total_amount > 0)`, `ON DELETE CASCADE`.

Money-touching writes use `db.batch()` so a bill and its splits commit together
— a partial write used to leave an "orphan bill".

Runtime behaviour is read from the `system_config` table (`CLUB_NAME`,
`MAX_REMINDERS`, `MAIL_PROVIDER`, …). **Change behaviour there, not in code.**

### Auth

Stateless HMAC tokens carrying member id, role and a version. Bumping a
member's `token_version` revokes every token they hold — which is what a
password change, a role change and a deactivation all do.

Passwords are PBKDF2-SHA256, 100k iterations, per-password salt.

OTP codes and login throttling live in KV, which has native TTL.

### Email

`api/src/mail/send.ts` is the single seam. It picks a `MailProvider` from the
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
| `tools` (node:test) | The migration tool: CSV edge cases, SQL escaping, and every refusal path |

The split-arithmetic property test is the one to keep: it asserts the parts
always sum back to the total, which is the bug the old `Math.floor` version had.

## Deployment

See [`.claude/rules/deploy.md`](.claude/rules/deploy.md). One `npm run deploy`.
Migrating existing data: [`docs/migration.md`](docs/migration.md).
