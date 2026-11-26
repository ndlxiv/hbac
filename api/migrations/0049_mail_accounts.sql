-- Plan CG 3 to 5 (26/11/2026): a second sending account the queue moves to when the first is out, each counted
-- on its own; who a campaign or a template is from and how it ends. Nothing is rebuilt: one new table, new columns.
-- The accounts' settings stay in system_config (the second one's keys end in _2), so no secret is moved.

-- Mails sent per hour and account: each account's rolling 24 hours. What mail_sent_hours counted was account 1's.
CREATE TABLE mail_account_hours (
  hour     TEXT    NOT NULL,
  account  INTEGER NOT NULL CHECK (account IN (1, 2)),
  n        INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (hour, account)
);
INSERT INTO mail_account_hours (hour, account, n) SELECT hour, 1, n FROM mail_sent_hours;

-- The account a recipient's mail went out from (NULL before this, or not sent yet).
ALTER TABLE mail_recipients ADD COLUMN account INTEGER;

-- Who a campaign is from and how it ends: account NULL is the first with room.
ALTER TABLE mail_campaigns ADD COLUMN account INTEGER;
ALTER TABLE mail_campaigns ADD COLUMN from_name TEXT NOT NULL DEFAULT '';
ALTER TABLE mail_campaigns ADD COLUMN reply_to TEXT NOT NULL DEFAULT '';
ALTER TABLE mail_campaigns ADD COLUMN signature TEXT NOT NULL DEFAULT '';
ALTER TABLE mail_campaigns ADD COLUMN reason_enabled INTEGER NOT NULL DEFAULT 1;
ALTER TABLE mail_campaigns ADD COLUMN reason_line TEXT NOT NULL DEFAULT '';

ALTER TABLE mail_templates ADD COLUMN account INTEGER;
ALTER TABLE mail_templates ADD COLUMN from_name TEXT NOT NULL DEFAULT '';
ALTER TABLE mail_templates ADD COLUMN reply_to TEXT NOT NULL DEFAULT '';
ALTER TABLE mail_templates ADD COLUMN signature TEXT NOT NULL DEFAULT '';
ALTER TABLE mail_templates ADD COLUMN reason_enabled INTEGER NOT NULL DEFAULT 1;
ALTER TABLE mail_templates ADD COLUMN reason_line TEXT NOT NULL DEFAULT '';
