## Plan and why

<!-- Plan letters (unique in implementation-plan.md), what the user asked, what changes for the members. -->

## What changed

-

## Migrations

<!-- None, or: number, what it does, reversible or not, backup + Time Travel bookmark needed (deploy.md). -->

## Try it on staging

<!-- https://staging.hbac.io.vn, which account, which steps. Staging SHA: -->

## Not touched

<!-- Finished parts this change must leave alone. -->

## Rollback

<!-- How to go back if production misbehaves. -->

## Checks

- [ ] Branch started from the latest `origin/main`, rebased, migration numbers re-checked
- [ ] `npm run typecheck` and `npm run test` pass; CI is green
- [ ] On staging at the SHA above; the user's approval is noted here
- [ ] Merge is a fast-forward push to `main` (not the merge button)
