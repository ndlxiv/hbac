# Historical cutover: Google Sheets to D1

The one-time import from Google Sheets is complete. The CSV-to-SQL converter and the old Apps Script deployment guide were removed after cutover because they target the original schema and cannot safely initialize the current system.

At cutover, the exported member, bill, split, bank, and configuration rows were reconciled against the old app before and after import. Password hashes were excluded because the old Apps Script scheme could not be converted to PBKDF2; members set new passwords through the email code flow. Secret-looking configuration keys were also excluded. The old Sheet was kept read-only as a historical copy.

For current database maintenance, use the D1 migrations and backup procedure in [the deployment rules](../.agents/rules/deploy.md). Google Sheets integration still exists for mail recipient imports and Google Form responses; it is unrelated to the completed database migration.

## Old links

Reminder emails sent before cutover may contain `#/portal?bill=12`. The app translates these hash links to real routes and accepts the old numeric bill reference, so previously delivered mail keeps working.
