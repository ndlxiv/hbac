# Architecture

```
                    ┌──────────────────────────────┐
                    │  shared/contract             │
                    │  30 actions: name, arity,    │
                    │  auth level, token position  │
                    └───────┬──────────────┬───────┘
                   generates│              │generates
                            ▼              ▼
   ┌───────────────────────────┐   ┌──────────────────────────────┐
   │ frontend  (Vercel)        │   │ backend  (Apps Script)       │
   │                           │   │                              │
   │ features/ ─▶ api client   │   │ 99_router.js                 │
   │              │            │   │   dispatch + auth from       │
   │              ▼            │   │   98_actions.generated.js    │
   │           Transport ──────┼──▶│   │                          │
   │           (gas | mock)    │   │   ▼                          │
   └───────────────────────────┘   │ domain modules ─▶ Sheet      │
                                   │        │                     │
                                   │        ▼                     │
                                   │  61_mail_transport.js        │
                                   └────────┬─────────────────────┘
                                   HMAC POST│ (or MailApp fallback)
                                            ▼
                                   ┌──────────────────────┐
                                   │ mailer  (Vercel)     │
                                   │ nodemailer ─▶ SMTP   │
                                   └──────────────────────┘
```

## The two seams that matter

**`shared/contract`** — the frontend and backend never describe the API to each
other; they both read it from one place. Adding an endpoint is one edit plus a
codegen run.

**`Transport`** (`frontend/src/api/transport.ts`) — no screen knows that the
backend is Google Apps Script. Screens import `getApi()`; `main.tsx` is the only
file that picks a transport. Replacing Apps Script with a REST or Supabase
backend later means writing one new transport and changing one line, not
rewriting `features/`.

There is a third, smaller seam: **`sendMail_()`** in
`backend/src/61_mail_transport.js`, the only place `MailApp` is referenced. A
test fails if any other module calls it directly.

## Data model

The Google Sheet *is* the database. `CONFIG.COLS` in `backend/src/00_config.js`
maps 1-based columns; `shared/contract/src/types.ts` describes the same rows as
they cross the wire. When a column moves, both change together.

Sheets: `Bill`, `SplitDetail`, `Data` (members), `Bank`, `SystemLog`,
`SystemConfig`, `RejectionHistory`.

## Auth

Stateless HMAC session tokens signed by the backend, carrying a member id, role
and a version. Bumping a member's version revokes every token they hold —
that is what a password change does, which is why `changePassword` hands back a
freshly signed token so the current session survives.

Passwords are salted and hashed with `Utilities.computeDigest` (Apps Script has
no crypto library beyond that), and the hash column is never read by
`getAllMembers`.
