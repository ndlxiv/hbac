-- Keep the account IDs and hourly usage when removing the legacy six-slot limit.
CREATE TABLE mail_accounts_new (
  id INTEGER PRIMARY KEY CHECK (id >= 1),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  provider TEXT NOT NULL DEFAULT '',
  from_address TEXT NOT NULL DEFAULT '',
  from_name TEXT NOT NULL DEFAULT '',
  smtp_host TEXT NOT NULL DEFAULT '',
  smtp_port TEXT NOT NULL DEFAULT '',
  smtp_user TEXT NOT NULL DEFAULT '',
  smtp_password_enc TEXT NOT NULL DEFAULT '',
  resend_api_key_enc TEXT NOT NULL DEFAULT '',
  daily_budget TEXT NOT NULL DEFAULT ''
);
INSERT INTO mail_accounts_new SELECT * FROM mail_accounts;
DROP TABLE mail_accounts;
ALTER TABLE mail_accounts_new RENAME TO mail_accounts;

CREATE TABLE mail_account_hours_new (
  hour TEXT NOT NULL,
  account INTEGER NOT NULL CHECK (account >= 1),
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (hour, account)
);
INSERT INTO mail_account_hours_new SELECT * FROM mail_account_hours;
DROP TABLE mail_account_hours;
ALTER TABLE mail_account_hours_new RENAME TO mail_account_hours;
