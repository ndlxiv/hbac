# Rule — API contract

**Applies to:** adding, removing or changing any call between frontend and backend.

## The rule

`shared/contract/src/actions.ts` is the only place the API is declared. Never
edit `backend/src/98_actions.generated.js`, and never add a method to the
frontend `api` object by hand — it is generated.

## Adding an endpoint

1. Add the entry to `ACTIONS` in `shared/contract/src/actions.ts`
   (`args`, `auth`, `tokenArg`).
2. Add the matching line to `ApiSignatures` in the same file. Skipping this
   fails the build with a message naming the action — that is the guard.
3. `npm run build -w @hbac/contract && npm run gen:router`, then commit the
   regenerated `98_actions.generated.js`.
4. Write the handler as a top-level function in the right `backend/src/*.js`
   module. The router finds it by name.
5. Add the file to `filePushOrder` in `backend/.clasp.json.example` if it is new
   — `test/router.test.js` fails otherwise.

## `tokenArg`

Records where the session token actually sits. The positions are inconsistent
for historical reasons: most endpoints take it first, the older admin endpoints
take it last (that slot used to hold a password), and `createBill` carries it
inside the payload object.

Recording the real position is what lets the router enforce auth generically.
**Do not "tidy" the positions** without changing both sides in the same commit
— it is a breaking wire change.

## Why it is set up this way

Before this, the frontend `api` object and the backend `switch(action)` listed
the same 30 actions independently and were kept in step by hand. A typo in
either was invisible until a user hit it. `npm run check:contract` in CI now
fails the PR instead.
