# Architecture

```
                         ┌───────────────────────────────┐
                         │  shared/contract              │
                         │  72 actions: method, path,     │
                         │  args, auth level              │
                         └──────┬───────────────┬─────────┘
                        generates│               │generates
                                 ▼               ▼
   ┌─────────────────────────────────────────────────────────────────┐
   │  ONE CLOUDFLARE WORKER                                          │
   │                                                                 │
   │   [assets] ── frontend/dist  (SPA, single-page-application      │
   │                               fallback so deep links survive)   │
   │                                                                 │
   │   run_worker_first = ["/api/*"]                                 │
   │        │                                                        │
   │        ▼                                                        │
   │   Hono ── auth (Bearer) ── handlers ── domain ──┬── D1  (data)   │
   │                                                 ├── KV  (OTP,   │
   │                                                 │      throttle)│
   │                                                 └── mail/       │
   │                                                       │         │
   │   scheduled() ── Cron Triggers ───────────────────────┘         │
   └───────────────────────────────────────────────┬─────────────────┘
                                                   │ TCP :465
                                                   ▼
                                          ┌──────────────────┐
                                          │  SMTP provider   │
                                          └──────────────────┘
```

## Why one Worker

The SPA and the API share an origin, which removes two things at once: CORS,
and the `Content-Type: text/plain` workaround the Apps Script version needed to
avoid a preflight it could not answer. It also means one deploy instead of
three.

Every request reaches the Worker first: `[assets]` sets `run_worker_first = true`
together with `html_handling = "none"` and `not_found_handling = "none"`. All
three are needed. Otherwise the assets layer answers navigation requests
itself, and `seo.ts` never gets to write the meta tags for a shared article.

## The seams

**`shared/contract`** — the frontend and the API never describe the API to each
other; both read it from one file. Tests assert the invariants the router
relies on (path params are the leading args, no duplicate routes, exactly six
public actions).

**`Transport`** (`frontend/src/api/transport.ts`) — no screen knows what the
backend is. Screens use hooks from `services/`, which use the generated client,
which uses a transport chosen once in `main.tsx`. This is what made replacing
Apps Script with a Worker a change to one file rather than to every screen.

**`mail/send.ts`** — the only place a `MailProvider` is constructed. Swapping
email vendor is a `system_config` value.

## Why SMTP works here and did not before

Apps Script offers `UrlFetchApp` (HTTP only) and no raw sockets, so port 587 or
465 was simply unreachable; that is why the previous architecture had a
separate Node service whose only job was to speak SMTP on Apps Script's behalf.

Workers expose `connect()` from `cloudflare:sockets`. Two constraints apply:
port 25 is blocked, and `startTls()` is unreliable on workerd
([workerd#2712](https://github.com/cloudflare/workerd/issues/2712)) — so the
code uses **465 with implicit TLS** and closes the socket in a `finally`,
because an instance has a cap on concurrent connections.

## Data model

D1 (SQLite). One table per old sheet tab:

| Table | Was | Notable constraint |
|---|---|---|
| `members` | `Data` | `UNIQUE(email)`, `token_version` for revocation |
| `bills` | `Bill` | `CHECK(total_amount > 0)`, FK to members |
| `splits` | `SplitDetail` | `PK(bill_id, member_id)`, `ON DELETE CASCADE` |
| `banks` | `Bank` | |
| `system_config` | `SystemConfig` | runtime behaviour, client-safe keys allowlisted |
| `system_log` | `SystemLog` | indexed for newest-first + level filter |
| `rejection_history` | `RejectionHistory` | |

Reads are indexed queries. Every one of them used to be a full-sheet read
followed by a linear scan in JavaScript, which is the largest behavioural
difference of the migration: cost no longer grows with the size of history.

## Auth

Stateless HMAC-SHA256 tokens: `base64url(payload).base64url(signature)`, where
the payload carries member id, `token_version` and an expiry. It says nothing
about access.

Verification checks the signature and expiry locally, then compares
`token_version` against the database: that second half is the revocation
mechanism, bumped by a password change and by locking an account. Roles and
permissions are **not** in the token; they are read from D1 on every request,
so a role change (or becoming alumni) applies on the next call without anyone
being logged out.

Passwords: PBKDF2-SHA256, 100k iterations, 16-byte salt, stored as
`pbkdf2$<iterations>$<salt>$<hash>`. A successful login with an older hash
upgrades it in place — the only moment the plaintext is available.
