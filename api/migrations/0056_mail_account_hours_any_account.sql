-- Plan CL 1: up to six sending accounts. mail_account_hours (0049) only allowed accounts 1 and 2, so a third account's
-- mail was never counted against its budget. Rebuilt with the wider check; every row is kept.
-- A rebuild: apply by hand with a Time Travel bookmark first (deploy.md, "Migrations that rebuild tables").
CREATE TABLE mail_account_hours_new (
  hour     TEXT    NOT NULL,
  account  INTEGER NOT NULL CHECK (account BETWEEN 1 AND 6),
  n        INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (hour, account)
);
INSERT INTO mail_account_hours_new (hour, account, n) SELECT hour, account, n FROM mail_account_hours;
DROP TABLE mail_account_hours;
ALTER TABLE mail_account_hours_new RENAME TO mail_account_hours;
