-- 0023 (Plan AB): mail to a list, and mail when someone fills a Google Form.

-- A form watched through its responses Sheet (part 2): new rows get a confirmation
-- and/or tell the organisers. last_row = rows already seen, so enabling a form
-- never mails the answers it already had.
CREATE TABLE mail_forms (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  name             TEXT    NOT NULL,
  sheet_url        TEXT    NOT NULL,
  email_column     TEXT    NOT NULL DEFAULT '',
  name_column      TEXT    NOT NULL DEFAULT '',
  confirm_enabled  INTEGER NOT NULL DEFAULT 0,
  confirm_subject  TEXT    NOT NULL DEFAULT '',
  confirm_body     TEXT    NOT NULL DEFAULT '',
  notify_emails    TEXT    NOT NULL DEFAULT '',
  enabled          INTEGER NOT NULL DEFAULT 1,
  daily_cap        INTEGER NOT NULL DEFAULT 200 CHECK (daily_cap BETWEEN 1 AND 500),
  last_row         INTEGER NOT NULL DEFAULT 0,
  last_checked_at  TEXT,
  last_error       TEXT,
  created_by       INTEGER NOT NULL REFERENCES members (id),
  created_at       TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours'))
);

-- A mail sent by hand to a list (part 1).
CREATE TABLE mail_campaigns (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  name           TEXT    NOT NULL,
  subject        TEXT    NOT NULL DEFAULT '',
  body           TEXT    NOT NULL DEFAULT '',
  columns        TEXT    NOT NULL DEFAULT '[]',
  email_column   TEXT    NOT NULL DEFAULT '',
  status         TEXT    NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sending', 'paused', 'done')),
  paused_reason  TEXT,
  created_by     INTEGER NOT NULL REFERENCES members (id),
  created_at     TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours')),
  updated_at     TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours'))
);

-- Every mail to send, from a campaign or a form: the queue the 5-minute cron
-- drains. 'held' = loaded into a draft campaign, not asked to go yet. fields =
-- the row's columns (JSON), which fill the {{variables}}. People outside the
-- club are in here: rows older than 90 days are deleted.
CREATE TABLE mail_recipients (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id  INTEGER REFERENCES mail_campaigns (id) ON DELETE CASCADE,
  form_id      INTEGER REFERENCES mail_forms (id) ON DELETE CASCADE,
  kind         TEXT    NOT NULL DEFAULT 'list' CHECK (kind IN ('list', 'confirm', 'notify')),
  email        TEXT    NOT NULL,
  fields       TEXT    NOT NULL DEFAULT '{}',
  status       TEXT    NOT NULL DEFAULT 'held' CHECK (status IN ('held', 'pending', 'sent', 'failed')),
  error        TEXT,
  sent_at      TEXT,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours'))
);
CREATE INDEX idx_mail_recipients_queue ON mail_recipients (status, id);
CREATE INDEX idx_mail_recipients_campaign ON mail_recipients (campaign_id, status);
CREATE INDEX idx_mail_recipients_form ON mail_recipients (form_id, created_at);
