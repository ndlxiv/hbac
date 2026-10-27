# Rule: Git, GitHub and the road to production

**Applies to:** every change, by a person or by Claude: commit, push, pull request, merge, deploy.

Why this is strict: on 24/10/2026 production and staging were running a build whose source
was on no GitHub branch (the bill mail queue, built and deployed from another session, pushed
only days later). Until it was found, `main` on one machine was behind what members were
using, and deploying from it would have removed a feature. Everything below exists so that
**what runs is always a commit that GitHub holds**.

## The five laws

1. **Nothing is deployed that is not pushed.** A deploy (staging or production) is made from a
   clean working tree, at a commit that already exists on `origin`. No uncommitted edits, no
   local-only commits.
2. **One plan, one branch, one pull request.** The branch starts from the latest `origin/main`.
   Plans never share a branch, and a branch never carries a finished plan's leftovers.
3. **Production gets only a commit that already runs on staging**, byte for byte the same SHA
   (`deploy.md`). A build made after the staging test is a different build.
4. **`main` moves only by fast-forward, and only on the user's word** ("duyệt", "lên prod").
   No merge commits, no squash, no rebase-and-merge button: each rewrites the SHA, and then
   production would not be the commit staging ran.
5. **Finished parts are not touched.** A branch changes only what its plan names. If `main`
   moved under it, the branch is rebased onto `main`; `main` is never rebased onto a branch.

## What may be done without asking, and what may not

| Without asking | Only on the user's explicit word |
|---|---|
| Create a branch from `origin/main` | Merge into `main` (fast-forward push) |
| Commit on the plan's branch | Deploy to **production** |
| Push that branch, open or update its (draft) PR | Apply a migration to **production** |
| Rebase that branch onto `origin/main` | Delete a branch (local or remote) |
| Deploy that branch to **staging**, migrate staging | `push --force` of anything (see below) |
| Comment on its PR with the staging result | Touch another plan's branch or PR |

Approval in one context is not approval in another: "duyệt plan" is not "lên prod".

## Branches

- Name: `<type>/<slug>`, type one of `feat`, `fix`, `perf`, `docs`, `chore`, `refactor`;
  slug in English kebab-case naming the plan or the thing (`feat/bill-draft`,
  `fix/page-height`). The plan's letters (Plan BO) go in the commit and PR titles, not the name.
- Created with `git fetch origin && git switch -c <name> origin/main`. Never from a local
  `main` that was not just fast-forwarded.
- Stacking (a branch started from another unmerged branch) is allowed only when the second
  needs the first's code, and the PR description says so in its first line. The base merges
  first; the other is then rebased onto `main` before it goes to staging.
- A merged branch is not reused. A new request is a new branch.

## Commits

- **Commit at every step that leaves the tree green** (`npm run typecheck` and the tests of
  what changed pass), not at the end of the day. A commit that does not build is not made.
- One idea per commit: code and the tests that hold it together; docs, a rename or a
  formatting pass apart.
- Message: `type(PLAN): what changed`, imperative, English, subject at most 100 characters,
  the reason in the body when it is not obvious. Examples from this repo: `fix(BL): rows-per-page
  select leaves room for its chevron`, `feat(BO): bill draft kept on the account`. The
  attribution line the tool provides ends the message.
- A migration, a change to `shared/contract` or to a rule file is named in the subject or
  body, so a reader of `git log` sees the irreversible parts.
- Never commit: `.dev.vars`, any secret, `node_modules`, `dist`, files under `scratchpad`,
  database dumps, personal data. If one slips in, stop and tell the user before pushing.
- Never `--no-verify`, never bypass signing, never amend a commit that is already pushed.

## Pushing

- **Push the branch at the end of every working block and before every deploy.** Unpushed work
  exists on one disk only; the 24/10 build is what that costs.
- First push: `git push -u origin <branch>` and open the PR at once, as a **draft**.
- A rebase changes SHAs, so the branch is then pushed with
  `git push --force-with-lease origin <branch>`. That is the **only** force allowed, only on
  the plan's own branch, and only after the user has been told the branch was rebased. Never on
  `main`, never plain `--force`.
- Never push to `main` directly except the fast-forward of the Merge step below.

## Pull requests

- Opened as draft on the first push, with `gh pr create --draft --base main`. Marked ready when
  the branch is on staging and the checks are green.
- Title: `type(PLAN): what it does for the user`. Body from `.github/pull_request_template.md`:
  plan and why, what changed, migrations (number, reversible or not, backup needed), how to try it
  on staging (steps and account), what is not touched, rollback.
- The PR is where the plan's status lives: staging SHA deployed, the user's test notes, the
  approval. Update it as the plan moves; do not leave it stale.
- CI (`.github/workflows/ci.yml`: contract build, typecheck, tests, frontend build, migration
  tool) must be green before "ready". Red CI is fixed on the branch, never merged over.
- The repo cannot enforce branch protection (private, free plan). **The rules here are the
  protection.** Do not use the GitHub merge button; see below.

## Staging, then the user, then production

1. Branch is committed, pushed, rebased onto the current `origin/main`, typecheck and tests pass.
2. `npm run db:migrate:staging` if it has a migration, then `npm run deploy:staging`.
   Note the deployed SHA in the PR.
3. The user tests on https://staging.hbac.io.vn and answers. Changes requested are new commits on
   the branch, pushed, redeployed to staging; the user is told the SHA that is now there.
4. **If `origin/main` moved while the branch waited,** rebase, rerun the checks, push with
   `--force-with-lease`, redeploy staging and tell the user, because the SHA they approved is gone.
5. On the user's word only, the Merge step, then production.

## Merge (fast-forward, on the user's word)

```bash
git fetch origin
git switch main && git merge --ff-only origin/main      # main is current
git merge --ff-only <branch>                            # fails if the branch is not on top of main
git push origin main                                    # the PR shows "Merged" by itself
```

If `--ff-only` refuses, `main` moved: go back to step 4 above. Do not merge with a commit.

Pushing the branch's exact commits to `main` is what makes GitHub mark the PR merged; the SHA that
ran on staging is now `main`'s head.

## Production

Only after the merge, from `main`, at the SHA staging ran:

1. `git status` clean, `git rev-parse HEAD` equals `git rev-parse origin/main`.
2. A migration that rebuilds or drops a table: backup and Time Travel bookmark first
   (`deploy.md`, "Migrations that rebuild tables"); say the row counts before and after.
3. `npm run db:migrate:remote` if needed, then `npm run deploy`.
4. Record it in `STATUS.md` (date, SHA, migrations) in a `docs(status)` commit on a small branch
   and PR of its own, so production's SHA is always findable.
5. Delete the merged branch only if the user asks.

## Migration numbers

Migrations are numbered in order of arrival on `origin/main`. Before opening a PR, and again
after every rebase, run `ls api/migrations` on the rebased tree: if another plan took your
number, renumber yours (file name, the comment inside, docs) in the same branch. Never edit or
renumber a migration that has reached staging or production; add a new one.

## Plan names

Plan letters are unique in `implementation-plan.md`. Before naming a plan, read the index there
and `git log origin/main` for the highest letters in use. The same letters on two branches
(Plan BM was claimed by two sessions on 27/10/2026) collide in the plan file, the commit
history and `decisions.md`.

## Several machines or sessions

- Start every session with `git fetch --prune` and `git status -sb`. If `main` or the branch is
  behind `origin`, pull before writing anything.
- Before a deploy, compare the SHA running with `main`'s (`STATUS.md` says what it is). If a
  deploy came from a session whose branch is not on GitHub, stop and ask the user for it.
- Never edit the same branch from two sessions at once.
