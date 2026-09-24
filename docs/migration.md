# Migrating from Google Sheets to D1

Written for whoever performs the cutover.

The Sheet holds real money owed between real people, so this procedure is built
so that every step can be checked and nothing is destroyed.

## What does not happen

- **The Google Sheet is never modified.** The tool reads exported CSVs. The
  Sheet stays exactly as it is and remains the source of truth until you say
  otherwise.
- **Nothing is deleted.** Keep the old Apps Script deployment running until
  you are satisfied; it is your fallback.

## What does not come across, and why

**Password hashes.** The old scheme was built from the only primitive Apps
Script offered and is not convertible to PBKDF2. Every member sets a new
password through "Quên mật khẩu", which emails them a code.

That makes email delivery a **hard prerequisite**. Verify it works before
cutting over, or nobody — including you — can sign in.

**Anything that looks like a secret.** Config keys matching
`PASSWORD|SECRET|TOKEN` are dropped. The old sheet had a plaintext
`ADMIN_PASSWORD`; it must not survive.

## Procedure

### 1. Export

In the spreadsheet, **File → Download → Comma Separated Values** for each tab,
into one directory, keeping the tab names:

```
export/
  Data.csv  Bill.csv  SplitDetail.csv  Bank.csv  SystemConfig.csv
```

### 2. Generate and reconcile

```bash
node tools/migrate-sheets-to-d1.mjs ./export > migration.sql
```

The SQL goes to stdout; a **reconciliation report goes to stderr**:

```
=== RECONCILIATION — compare these against the live app BEFORE importing ===
members=24 bills=131 splits=612 banks=8 config=6
--- outstanding per member ---
     7 Lê Minh Cường                 700.000 đ
     ...
       TOTAL                       4.250.000 đ
```

**Open the old app's Thống kê screen and compare the total.** If they differ,
stop — the export is incomplete or a tab is stale. Do not import.

The tool refuses outright on anything the schema would reject: a split whose
bill is missing, a duplicate email, a non-positive total. It reports the
offending row rather than importing a partial dataset.

### 3. Import

```bash
npm run db:migrate:remote                                    # schema first
npx wrangler d1 execute hbac-finance --remote --file=migration.sql
```

### 4. Reconcile again

The generated file ends with the query to run and the number to expect:

```sql
SELECT SUM(s.amount) FROM splits s JOIN bills b ON b.id = s.bill_id
  WHERE s.paid_status != 'PAID' AND b.status IN ('OPEN','DONE');
```

**It must equal the TOTAL from step 2.** If it does not, the import was
partial: drop the data and start again rather than reconciling by hand.

### 5. Cut over

1. Confirm mail works: request a password code for yourself and receive it.
2. Set your own password, sign in, check Thống kê against the old app.
3. Point the domain at the Worker.
4. Set `PUBLIC_APP_URL` in `system_config` to the new URL, so links in
   reminder emails go to the right place.
5. **Only then** disable the Apps Script triggers, so reminders are not sent
   twice from two systems.

Keep the Sheet read-only for a few weeks. It costs nothing and it is the only
copy of history that predates the import.

## Old links keep working

Reminder emails already in people's inboxes contain `#/portal?bill=12` from the
hash router. The SPA translates that to a real route on load — those inboxes
cannot be rewritten, so the app accommodates them.
