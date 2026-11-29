# Rule — API contract

**Applies to:** adding, removing or changing any call between the SPA and the API.

## The rule

`shared/contract/src/actions.ts` is the only place the API is declared. The
frontend client and the Worker's routes are both derived from it; no route
table is maintained by hand.

## Adding an endpoint

1. Add the entry to `ACTIONS`: `method`, `path`, `args`, `auth`.
2. Add the matching line to `ApiSignatures`. Omitting it fails the build with a
   message naming the action — that is the guard.
3. Add the handler to `api/src/routes/handlers.ts`. `api/test/contract.test.ts`
   fails if an action has no handler, or a handler no action.

## Rules the tests enforce

- **Path parameters must be the leading `args`, in order.** The router fills
  `:params` from the first arguments; a mismatch would pass a body value as a
  path segment.
- **No two actions may share a method and path.** One would silently shadow the
  other at startup.
- **Exactly six actions are `public`**: four for authentication (the fourth,
  `resetPasswordWithLink`, is the link in an administrator's password-reset mail,
  added 29/09/2026) and two for reading published articles; the landing/HBAAC copy read went
  with Plan CJ (27/11/2026), those words are fixed in the code. The list is asserted by name, so adding one
  fails the build. Anything else marked public is unauthenticated on the open
  internet; see [`public-surface.md`](public-surface.md).

## Auth

The session token travels in `Authorization: Bearer`, never as an argument.
Handlers receive an already-resolved `member` (a `Me`: profile + roles +
permissions); they do not re-check the token.

`auth` is `'public'`, `'session'` or a permission from
`shared/contract/src/permissions.ts`. The router refuses a caller lacking it
with 403. Pick the narrowest permission that fits; add a permission to the
catalogue only when there is code that checks it. A rule that depends on the
record (only the bill's payer may approve its payment) stays in the handler.

The Apps Script version had to pass the token positionally — first for most
actions, last for the older admin ones, inside the payload for createBill —
because `doPost` could not read request headers. That is gone; do not
reintroduce a token argument.

**What may be done is a list the server hands out (Plan CY 1, 29/11/2026, after eoffice's available actions).** A screen
offering actions on a record draws a list the server computed with the same rules the actions check
(`BillDetail.actions`, `BillSplitDetail.actions`: code, label, `reason`, `blocked` with why), never booleans it puts
together itself. The words live once in the contract (`bill-actions.ts`). The server still refuses on its own; the
e2e `bill-actions.spec.ts` holds that what is out of the list is refused. A record's flags (`can*`) are kept one release
after its list arrives, then removed.
