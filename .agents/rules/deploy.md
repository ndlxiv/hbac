# Rule — Deployment

**Applies to:** shipping anything.

One Worker serves the whole system: the SPA from `[assets]`, the API from
`/api/*`, and the scheduled jobs from Cron Triggers.

```bash
npm run deploy        # builds the frontend, then `wrangler deploy`
```

## Branches and CI/CD (Plan CB, 16/11/2026)

| Branch | Deploys to | How |
|---|---|---|
| `staging` | https://staging.hbac.io.vn | every push that changes more than docs (`.github/workflows/deploy.yml`) |
| `main` | https://hbac.io.vn | every push, **only if `main` holds exactly what `staging` holds** |

**What runs where (Plan CQ 1, 28/11/2026).** A pull request into `staging` runs everything: `check`
(typecheck, lint, unit tests, build, bundle budget) and the e2e suite in two halves side by side, each on
its own empty database. A push to `staging` runs no check, only build and deploy (Plan DH, 30/11/2026): the pull
request ran all of it on the code already merged with staging. Turn on "Require a pull request" for `staging`
(Settings → Branches), or a direct push deploys unchecked. The pull request `staging` → `main` runs nothing, and
a push to `main` only compares its tree with `staging` before migrating and deploying: staging already passed
on exactly that code. A pull request or push that only touches `**.md`, `docs/**` or `.agents/**` runs and deploys nothing.

Work goes feature branch → PR into `staging` → tried there → PR `staging` → `main`
(`CONTRIBUTING.md`). Each deploy builds (the bundle budget is checked on the pull request), writes a Time Travel
bookmark into the job summary, applies pending migrations, then deploys. A pending
migration that drops or rebuilds a table stops the job: apply it by hand (below), then
re-run it. Deploying by hand (`npm run deploy`, `npm run deploy:staging`) still works.

- **Deploy credentials.** The workflow reads `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`
  after the build. The current repository secrets continue to work during migration. In GitHub
  Settings → Environments, restrict `staging` to the `staging` branch and `production` to `main`.
  Add an environment secret named `CLOUDFLARE_API_TOKEN` to each environment to override the repository
  secret. Set `CLOUDFLARE_ACCOUNT_ID` per environment if the accounts differ.
  Use separate least-privilege tokens with expiry, restricted to the account and zone needed for the deployment.
  Workers deploy and D1 migration require their corresponding write permissions. Check the
  [Workers resource scopes](https://developers.cloudflare.com/workers/authorization/workers/) and
  [Cloudflare permission catalogue](https://developers.cloudflare.com/fundamentals/api/reference/permissions/)
  before granting more. Distinct tokens permit independent rotation and attribution. Account-wide D1 or
  Workers permissions can still reach both environments in this shared account. Separate accounts provide
  that boundary if the required permissions cannot be narrowed. After both deployments are verified,
  remove the former repository-level deploy credential and revoke its Cloudflare token.
- **GitHub policy.** The repository is public and `main` and `staging` had `protected=false` in this review.
  Check active rulesets and bypasses in Settings, then enforce PRs, no force-push or deletion, and CI on
  non-doc PRs into `staging`. The checked-in ruleset is a draft with admin bypass and no required CI.
  Because docs-only PRs skip the workflow and promotion skips CI, configure required checks with those cases
  in mind before enforcement. Use required reviewers on `production` and disallow self-review where available.
  Public repositories can use branch and environment protections on GitHub Free.
  Review write access, enforce MFA for operators, and audit GitHub environment and Cloudflare
  account access quarterly. Workflows currently refer to GitHub Actions by major tags, so review
  those dependencies and pin reviewed full commit SHAs when updating them.
  [Protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) ·
  [Environments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)
- **Actions runs** (it failed to start until November 2026, an account problem since fixed; first green
  deploy through it: PR #49, 28/11/2026). If it ever stops again, deploy by hand (`npm run deploy:staging`,
  `npm run deploy`, after `npm run db:migrate:staging` / `db:migrate:remote`).

## First-time setup

```bash
npx wrangler login

# Create the resources, then paste the returned ids into api/wrangler.toml.
npx wrangler d1 create hbac-finance
npx wrangler kv namespace create CACHE

npm run db:migrate:remote

# Secrets. Never in wrangler.toml — that file is committed.
openssl rand -hex 32 | npx wrangler secret put AUTH_SECRET --config api/wrangler.toml
npx wrangler secret put SMTP_HOST   --config api/wrangler.toml
npx wrangler secret put SMTP_PORT   --config api/wrangler.toml   # 465
npx wrangler secret put SMTP_USER   --config api/wrangler.toml
npx wrangler secret put SMTP_PASS   --config api/wrangler.toml
npx wrangler secret put MAIL_FROM   --config api/wrangler.toml
```

`AUTH_SECRET` must be at least 32 characters; the code refuses to sign with
anything shorter and says so, rather than failing with an opaque SubtleCrypto
error.

**Rotating `AUTH_SECRET` logs everyone out**, because every existing token was
signed with the old key. That is the emergency revocation lever.

## SMTP on Workers — the two constraints

- **Port 25 is blocked.** Only 587 and 465 are reachable.
- **Use 465 (implicit TLS).** `startTls()` is unreliable on workerd
  ([workerd#2712](https://github.com/cloudflare/workerd/issues/2712)), so 587
  is the fragile path. Cloudflare's own `smtp.mx.cloudflare.net:465` is
  implicit TLS for exactly this reason.

Switching provider is a config change, not a deploy: set `MAIL_PROVIDER` in the
`system_config` table to `smtp` or `resend`.

```bash
npx wrangler d1 execute hbac-finance --remote \
  --command "UPDATE system_config SET value='resend' WHERE key='MAIL_PROVIDER'"
```

## Staging (staging.hbac.io.vn)

`[env.staging]` in `api/wrangler.toml`: Worker `hbac-staging`, same code and
crons, its own D1 (`hbac-staging`), KV, R2 (`hbac-media-staging`) and Durable
Objects. Every email goes to `MAIL_REDIRECT_TO`; without it staging sends none.

```bash
npm run deploy:staging      # build + wrangler deploy --env staging
npm run db:migrate:staging  # after a new migration, before deploying it to production
npm run staging:refresh    # seed synthetic QA data in staging, using the staging migration schema
```

Generate independent random `AUTH_SECRET` and `CONFIG_ENCRYPTION_KEY` values for each Worker.
For staging set them with `wrangler secret put <NAME> --config api/wrangler.toml --env staging`.
Verify separation with synthetic accounts and tokens in both directions. Rotating `AUTH_SECRET` ends sessions
for that Worker. When replacing the configuration encryption key, re-enter that environment’s encrypted
configuration through Cài đặt, including its mail provider credentials. Use a staging-only mail account,
a designated `MAIL_REDIRECT_TO` mailbox with restricted access, and separate Google test forms, credentials
and grants if testing that integration. Restrict staging accounts to QA staff using dedicated passwords and
synthetic profiles. **Staging has no bot check, by decision (28/09/2026)**: keep
`TURNSTILE_SECRET` unset there and keep its hostname off the widget and out of `WIDGET_HOSTS`.

**Every change goes to staging first** (decided 28/09/2026): code, deploy to
staging, try it there, and only then does the user decide whether it goes to
production. Production and staging run exactly the same code: production only
ever gets a commit that is already running on staging, never a build made
after it.

Promote only after confirming the staging deploy succeeded and QA passed on the tree being promoted.
The production workflow compares Git trees. Confirm the staging deploy and smoke-test result separately.

### QA fixtures and old copies

The former `staging:refresh` exported production D1 as plaintext SQL, removed staging tables, then
loaded the dump and copied article media. The dump contained password hashes, contacts, bank data,
financial records, free text, media metadata and integrations. Staging mail settings were restored
after import, so encrypted production mail credentials also traveled through the dump and could
remain in staging history. The script copied article media bodies. Receipt and avatar metadata could
refer to objects absent from the staging bucket. A process interruption could leave the temporary
export on disk or staging partially replaced.

`npm run staging:refresh` adds two synthetic members, an open shared bill, an open reimbursement,
and the one-pixel receipt used in E2E. It preserves staging configuration and application data.
Reserve `payer@hbac-fixture.invalid` and `member@hbac-fixture.invalid` for this tool. Use the normal
sign-in code flow through the restricted staging mailbox to set dedicated QA passwords. The seed
creates neither passwords nor privileged roles. Use an existing staging admin to review reimbursements.
Bank fields are synthetic. Exercise banking screens without initiating transfers.

The receipt object is written first under a stable content-addressed key. If a write is interrupted, run
the same command again. Stable fixture identities prevent duplicates across retries. Changes to existing
fixture bill status or splits are preserved. Keep the fixture names, email addresses and bill descriptions
intact when retrying. Reimbursements get the synthetic receipt if it is missing. The migrations must
already be applied to hosted staging. Run with an authorized staging operator credential.

When the owner explicitly requests refresh from production under the 28/09/2026 decision, use
`npm run staging:refresh -- --from-production`. Production D1 returns only allowlisted bill kind/status
combinations with at least five rows. That projection takes place in D1 before any data leaves production.
The tool uses the combinations to choose additional synthetic scenarios with fixed amounts and invented
profiles. The production credential needs D1 read. The destination credential needs staging D1 and R2 write.
The current CLI uses the same Wrangler session for both, so this mode needs an authorized operator with
both grants. The default command needs only staging grants and does not query production.

Validate against an isolated local database and bucket:

```bash
npm run staging:refresh -- --local /path/to/disposable-qa-state
node --test tools/staging-refresh.test.mjs
npm run build
npm run e2e -w @hbac/e2e -- tests/bills-ar.spec.ts
```

The local fixture command applies migrations to the supplied state. The CLI test checks idempotence,
receipt bytes and the allowlist with synthetic inputs. E2E creates a fresh local Worker, generates separate
keys and uses a local mail sink.

The old command required an operator credential with production D1/R2 read and staging D1/R2 write.
Review who has Cloudflare data access, who can sign into staging and who controls its mail sink.
Have the infrastructure owner inventory any existing staging copy, including D1 Time Travel, R2
`img/`, `avatar/`, `receipt/` and `export/` objects, KV auth/export state, mail and old
`hbac-staging-*` temp directories. Contain access first if real data is found. Coordinate cleanup
and any credential rotation with the system owner, including resets if copied password hashes were
exposed. Restore staging from synthetic data only and verify the replacement with synthetic
identifiers. On D1 Free, Time Travel retains up to seven days. Limit access to that history until
the contaminated restore points age out. [D1 limits](https://developers.cloudflare.com/d1/platform/limits/)

### Cloudflare Free and verification

The zone is Free. The WAF and TLS configuration API returned HTTP 403 during the review, so an
authorized owner needs to check the current settings in the dashboard. Free offers the
Free Managed Ruleset, five incoming WAF custom rules and one IP rate limiting rule with path
and verified-bot matching. Use the dashboard to review Security Rules and sampled Security Events.
Review SSL/TLS → Edge Certificates for a zone-wide minimum TLS version, targeting TLS 1.2 or newer
after checking both hosts and any integrations. Per-hostname minimum TLS requires Advanced
Certificate Manager. Check application throttling and session separation with synthetic data.
[WAF availability](https://developers.cloudflare.com/waf/) ·
[Custom rules](https://developers.cloudflare.com/waf/custom-rules/) ·
[Rate limiting limits](https://developers.cloudflare.com/waf/rate-limiting-rules/) ·
[Minimum TLS](https://developers.cloudflare.com/ssl/edge-certificates/additional-options/minimum-tls/)

## Local development

```bash
cp api/.dev.vars.example api/.dev.vars   # then fill in AUTH_SECRET
npm run db:migrate:local
npm run build          # the Worker serves frontend/dist, so build first
npm run dev            # wrangler dev on :8787, SPA + API together
```

`VITE_USE_MOCK=1 npm run dev:frontend` runs the UI alone against fixtures, with
no Worker and no database.

## Custom domain (hbac.io.vn)

Bought at Mắt Bão; DNS lives on Cloudflare (nameservers changed at Mắt Bão), in
the same account as the Worker. `routes` in `api/wrangler.toml` attaches
`hbac.io.vn` and `www.hbac.io.vn`; Cloudflare makes the DNS records and the
certificate. A deploy with those routes fails until the zone is Active.

- `http` → `https` and `www` → bare domain, always, in production only
  (`src/host.ts`; local runs set `ENVIRONMENT=development` in `.dev.vars`,
  because wrangler dev presents requests as `http://hbac.io.vn` and would loop).
- **The `*.workers.dev` address is off** (`workers_dev = false`, and
  `preview_urls = false`, for production and staging; decided 28/09/2026 to save
  bandwidth). The custom domains are the only way in: if `hbac.io.vn` ever
  breaks (DNS, the domain lapsing at Mắt Bão), turning `workers_dev` back on and
  deploying is the emergency door. `CANONICAL_ORIGIN` stays commented out;
  nothing else answers for the Worker.
- `PUBLIC_APP_URL` is `https://hbac.io.vn` (set 27/09/2026): email links are
  built from it.
- Sessions are per origin, so members sign in once more on the new domain.

## TLS and HTTPS

- The Worker sends everyone to https (production and staging; `src/host.ts`) and
  adds `Strict-Transport-Security: max-age=31536000; includeSubDomains` to every
  https response. Not preloaded on purpose (hard to leave); to withdraw, send
  `max-age=0` for a while before removing it.
- Certificates (checked 29/09/2026 in the CT logs, Cert Spotter): Universal SSL
  covers `hbac.io.vn` and `*.hbac.io.vn` since 26/09 (Google Trust Services, with
  Let's Encrypt and SSL.com backups Cloudflare keeps); each Worker custom domain
  (`www`, `staging`) also has its own, which is the one it presents. All renewed
  by Cloudflare.
- SSL/TLS → Edge Certificates (dashboard, set 29/09/2026): Minimum TLS 1.2 (1.0
  and 1.1 are refused), TLS 1.3 on, Always Use HTTPS on (plain http, `/api`
  included, is redirected at the edge), Automatic HTTPS Rewrites on. The wrangler
  login cannot read or change these (zone settings are outside its scopes).
- Image transformations are on for the zone (29/09/2026): news covers ask for
  smaller copies at `/cdn-cgi/image/…` (Plan AE 2.2).

## Bot check (Turnstile)

The widget is "HBAC" in the Cloudflare dashboard (Turnstile), Managed mode,
hostname `hbac.io.vn` (the workers.dev one listed there is unused since 28/09/2026). Its site key is public
and lives in `frontend/src/lib/turnstile.ts`; the secret is
`npx wrangler secret put TURNSTILE_SECRET --config api/wrangler.toml` (set
27/09/2026). Unset, the check is off. CSP allows `challenges.cloudflare.com`
for script and frame; a test pins that.

Bot Fight Mode stays **off** (Security → Bots): it injects an inline script
the CSP rightly refuses.

JavaScript detections are still injected (`/cdn-cgi/challenge-platform/scripts/jsd/main.js`
and an inline loader that changes on every request): on the Free plan the new
dashboard (Security → Settings → Bot traffic) offers no way to switch them off
alone (checked 29/09/2026). The CSP blocks the loader, so it never runs; the only
trace is one CSP error in the browser console. Never answer it with
`'unsafe-inline'`: the loader cannot be hashed, and that would let any injected
script run. Turnstile covers bots where it matters (sign-in, password reset). Cloudflare Web Analytics stays on; the CSP allows
`static.cloudflareinsights.com` (script) and `cloudflareinsights.com` (connect).

## Migrations that rebuild tables (0021 and any like it)

A failed migration is **not** rolled back reliably (seen locally: a half-applied
file left tables missing). Before applying one to production:

1. Export a backup (`wrangler d1 export hbac --remote --output …`) and restore
   it once locally with `sqlite3` (D1 local import can refuse the dump's table
   order because of foreign keys).
2. Note a Time Travel bookmark: `npx wrangler d1 time-travel info hbac`. If the
   migration fails, `npx wrangler d1 time-travel restore hbac --bookmark=<it>`
   puts the whole database back to that instant.
3. Apply, then check row counts per table against the backup.

## Restoring an administrator (Plan BU)

The app refuses any change that would leave no administrator who can sign in (`admin_guard`, migration
0046). Only a hand-made SQL change or a data import can get past it. If it happened, check, then give the
system role back to a member who is active, current and has a password:

```bash
# Who counts today (empty means the system is locked out)
npx wrangler d1 execute hbac --remote --command \
  "SELECT m.id, m.full_name FROM members m JOIN member_roles mr ON mr.member_id = m.id JOIN roles r ON r.id = mr.role_id WHERE r.is_system = 1 AND m.active = 1 AND m.status = 'active' AND m.password_hash IS NOT NULL AND m.password_hash != ''"

# Give the system role to member <ID> (check the member first)
npx wrangler d1 execute hbac --remote --command \
  "INSERT OR IGNORE INTO member_roles (member_id, role_id) SELECT <ID>, id FROM roles WHERE is_system = 1"
```

Roles are read on every request, so it takes effect at once. Run the first query read-only before
migrating production to 0046: the migration only creates a table and never refuses, but the next role
change would.

## The live channel (Durable Object, Plans AJ and AM)

`TASK_HUB` → class `TaskHub`, `[[migrations]]` tag `v2` (production and
staging). One object for the club (`idFromName('club')`); the first deploy
creates it, no D1 migration. It carries the task board and, since Plan AM, every
member's notifications (the pop-ups). If it misbehaves, switch it off without a
deploy (boards poll every 30 s, the counts and bell every 60 s, no pop-ups):

```bash
npx wrangler d1 execute hbac --remote --command \
  "INSERT INTO system_config (key, value) VALUES ('TASKS_LIVE_ENABLED', 'false') ON CONFLICT(key) DO UPDATE SET value = 'false'"
```

A deploy drops every member's socket; they come back by themselves within a few
seconds (backoff with spread) and read the board and counts once.

## Live check-in channel (Durable Object)

`api/wrangler.toml` binds `EVENT_LIVE` to the class `EventLive` (SQLite-backed,
the kind the Free plan allows) with a `[[migrations]]` tag `v1`. The first
deploy after adding it creates the class; there is no D1 migration. Renaming or
removing the class needs a new `[[migrations]]` entry (`renamed_classes` /
`deleted_classes`), never an edit of `v1`.

If the channel misbehaves, switch it off without a deploy (screens fall back
to polling every 5 s):

```bash
npx wrangler d1 execute hbac --remote --command \
  "INSERT INTO system_config (key, value) VALUES ('LIVE_CHECKIN_ENABLED', 'false') ON CONFLICT(key) DO UPDATE SET value = 'false'"
```

`wrangler dev` hot-reloading a change to the Durable Object setup can crash
with "Class extends value undefined"; restart it.

## Search engines

`PUBLIC_ORIGIN` in `[vars]` is the address that gets indexed (sitemap,
canonical links); it redirects nothing. After a deploy that changes public
pages nothing needs doing: `/sitemap.xml` is generated from the posts table.
Google Search Console: property `hbac.io.vn` (Domain), verified by a DNS TXT
record on Cloudflare, sitemap `https://hbac.io.vn/sitemap.xml` submitted.

The name above a Google result is the home page's WebSite `name` ("HBAC",
alternate names include "HBAC HUST"; `seo.ts`), and its picture is the favicon.
Favicons (29/09/2026) are `/favicon.ico`, `/logo/icon-{32,48,96,192,512}.png`,
`/apple-touch-icon.png` and `/site.webmanifest`, all real files (a test holds
it). A darker badge brings back the white plate Chrome and Safari put behind a
favicon too dark for a dark tab strip. After a change to either, ask Search
Console to re-index `https://hbac.io.vn/` (URL inspection → Request indexing);
Google refreshes the favicon on its own schedule, days to weeks.
