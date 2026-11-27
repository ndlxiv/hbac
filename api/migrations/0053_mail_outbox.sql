-- Plan CL 3, option A (27/11/2026): one outbox for the system's own mail. A row is one recipient, one kind, one record:
--   notification  ref_id = notifications.id (a khoản waiting for approval, an announcement, other notices)
--   bill_notice   ref_id = bills.id        (the khoản's notice to each person on it; bill_mails moves here)
--   bill_remind   ref_id = bills.id        (a reminder to pay)
-- Sent at once in the background after the change that queued it, swept and retried by the minute job; claimed by one
-- UPDATE … RETURNING so nobody gets a mail twice. Campaigns keep mail_recipients (their own rules).
CREATE TABLE mail_outbox (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  kind        TEXT    NOT NULL CHECK (kind IN ('notification', 'bill_notice', 'bill_remind')),
  ref_id      INTEGER NOT NULL,
  member_id   INTEGER NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  status      TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'skipped')),
  attempts    INTEGER NOT NULL DEFAULT 0,
  error       TEXT,
  claimed_at  TEXT,
  sent_at     TEXT,
  queued_at   TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours')),
  UNIQUE (kind, ref_id, member_id)
);
CREATE INDEX idx_mail_outbox_queue ON mail_outbox (status, id);
CREATE INDEX idx_mail_outbox_ref ON mail_outbox (kind, ref_id);
