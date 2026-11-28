# Rule — The public surface

**Applies to:** anything reachable without signing in. Read this before adding
a `public` action, a page under the public layout, or a query in
`api/src/domain/posts.ts`.

## Why this rule exists

Until recently every endpoint required a session. The site now has a public
half — a landing page, a news section and a competition page — and that half is
reachable by anyone on the internet with no credential at all.

The same database holds member emails, bank account numbers and the club's
debt ledger. The boundary between those two facts is the most important
invariant in this codebase.

## The rules

1. **`posts` is the only table a public handler may read** (`site_content` went with Plan CJ, 27/11/2026: the
   pages' own words are fixed in the code). Not `members`, not
   `bills`, not `splits`. The author's display name is joined from `members`
   and that is the entire permitted overlap.

2. **Every public read lives under `/public/`.** A shared prefix means the
   boundary is visible in a routing table, a log line and a CDN rule — not only
   in the contract file.

3. **Never select an email, bank column or password hash into a public
   response.** The `PublicPost` type is the boundary: if a field is not on it,
   it cannot reach an anonymous visitor.

4. **A draft is a 404, not a 403.** Distinguishing them tells a stranger that
   an unpublished article exists at that address.

5. **Uploaded images are the public byte routes outside the contract.**
   `GET /api/public/media/<key>` (`api/src/media-serve.ts`) returns bytes, not
   JSON, so it is registered by hand. It reads **R2 only — never D1** — and
   serves only keys matching `MEDIA_KEY_PATTERN` (content-addressed hashes),
   with `nosniff` and a sandboxing CSP. Uploads are sniffed by magic bytes;
   SVG is refused because it can carry script. Uploading is `posts.manage`.
   Bill receipts share the bucket under `receipt/…` and must never match
   `MEDIA_KEY_PATTERN`; a test in `reimburse.test.ts` holds that.
   **Member pictures** (Plan AA, decided 29/09/2026) are served the same way at
   `GET /api/public/avatars/<key>`, only keys matching `AVATAR_KEY_PATTERN`
   (`avatar/…`): unguessable content hashes, and which member owns one is told
   only by signed-in APIs. Neither pattern matches the other's folder or
   `receipt/…` (`avatars.test.ts`). No public page shows a member's picture.
   The one exception (decided 30/09/2026, Plan AN): the HBAAC page shows photos of
   judges and teams that editors upload to the library from the organisers' published
   material, named as `img/…` keys in the pages' fixed words (`SITE_CONTENT`), never avatars or accounts.

6. **`/robots.txt` and `/sitemap.xml` are the other hand-registered public
   routes** (`api/src/sitemap.ts`, text not JSON). The sitemap reads `posts`
   and nothing else, published rows only, and only slugs and dates; a test
   asserts its only `FROM` is `posts`. Whether /join is listed follows the
   recruitment switch in the pages' fixed words (`SITE_CONTENT`, Plan CJ; before it `site_content` only,
   decided 17/10/2026).

7. **The password-reset link is the one public action that writes** (Plan AG,
   decided 29/09/2026): `resetPasswordWithLink` reads KV by the link's hash and
   that one member by id, sets a password, and nothing else. Links are sent only
   by administrators (`members.resetPassword`, admin-only), live 15 minutes and
   work once; KV holds their hash, never the link. A test pins what it reads.

8. **Public pages take no user input that writes.** Registration for the
   competition points at an external form precisely so there is no
   unauthenticated write path to protect.

8. **Article drafts (`post_drafts`) and `posts.scheduled_at` are editor-only**:
   no public query, `seo.ts` or the sitemap reads them; `api/test/post-plan-z.test.ts`
   holds that. A scheduled article is a DRAFT (a 404) until the hourly job
   publishes it.

9. **Club documents (`docs`) are members only.** They may hold internal
   processes limited to some roles; no public handler, `seo.ts` or the sitemap
   reads them (`api/test/docs.test.ts` reads those files).

10. **Anonymous reads are cached at the edge** (`api/src/edge-cache.ts`, Plan AE 2.1): public GET
    actions and the pages `seo.ts` writes for 60 s (pages keyed by the shell's ETag, so a deploy
    never serves a page pointing at removed scripts), images for a year. Only GET, only 200, and
    **never a request carrying `Authorization`**: a member's own answer must not be stored where
    another visitor could be served it. An edit reaches visitors within 60 s.
    `api/test/edge-cache.test.ts` holds that.

11. **A public page's HTML carries its first data** (`PublicBoot`, Plan AE 4.1): `seo.ts` calls the
    very functions the public actions use (`listPublishedPosts`,
    `getPublishedPost`) and writes their answer into a `<script type="application/json">` block,
    `<` escaped. Nothing else goes in it; a draft adds nothing (it stays a 404). Which list a URL
    shows is one shared rule (`postsFilterFor` in the contract), so server and page agree.

12. **The export tables are not public** (Plan U, 20/11/2026): `/api/export/<table>.csv` is hand-registered and
    answers only an export key whose holder still holds `analytics.manage`; it is never cached at the edge, its R2 keys
    (`export/…`) match neither `MEDIA_KEY_PATTERN` nor `AVATAR_KEY_PATTERN`, and no column carries an email, phone,
    bank detail or password. `api/test/export.test.ts` holds all of it.

12. **Mail to the club's inbox is the one write that comes in without an account** (Plan CG 7, decided 26/11/2026;
    widened by Plan CL 4, decided 27/11/2026). The Worker's `email()` handler (`domain/mail-replies.ts`, fed by
    Cloudflare Email Routing) writes `mail_threads`, `mail_messages` and R2 under `inbox/` and nothing else, and only
    for two addresses: the inbox address with a token this system signed (`replyToken`, HMAC over `reply.` and the
    recipient row: a reply to a campaign), or the inbox address itself (`MAIL_REPLY_INBOX`: Thư đến, one conversation
    per sender). A "+" with a bad token, or any other address, is only forwarded. Everything is size-limited and sanitized like
    outgoing mail; a mail failing SPF with no DKIM pass is dropped; it never throws, so nothing bounces. Files are
    read back only through `getMailThreadFile` (`mail.campaigns`); `inbox/` never matches `MEDIA_KEY_PATTERN`.
    `api/test/mail-replies.test.ts` holds it.

## The tests that enforce it

`api/test/contract.test.ts`, suite `public endpoints`:

- the list of public actions is asserted **in full**, so adding one fails the
  build and forces a deliberate decision
- every public GET must start with `/public/`
- `posts.ts` may not mention `bills` or `splits`
- `posts.ts` may not mention `email`, `bank_number`, `bank_owner` or
  `password_hash`

`api/test/media.test.ts`, suite `public media route`: `media-serve.ts` may not
touch the database, must check the key pattern, and must send `nosniff`.

If you are changing any of those tests, you are changing the security boundary.
That is allowed, but it should be a decision someone made on purpose.

## Content on public pages

Landing, Tuyển thành viên and HBAAC copy (figures, activities, recruitment round, competition schedule, prizes, FAQ) is
**fixed in the code** since Plan CJ (27/11/2026): `SITE_CONTENT` in `shared/contract/src/site-content-data.ts`, taken
from what production showed that day. It is no longer edited on the web: no table, no permission (`site.manage` went),
no public action reads it. To change it, edit the file and deploy.

- The member count is **written in that file**, never counted from `members`; counting it live is exactly the
  public-to-members path this rule forbids.
- It is rendered as text, never as HTML.
