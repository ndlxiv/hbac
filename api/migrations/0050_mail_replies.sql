-- Plan CG 7 (26/11/2026): replies to a campaign read and answered on the web. Cloudflare Email Routing hands a
-- reply to the Worker's email() handler; it is kept here, its files in R2 under inbox/, for 90 days.

-- One conversation per campaign recipient, made by their first reply.
CREATE TABLE mail_threads (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id   INTEGER REFERENCES mail_campaigns (id) ON DELETE SET NULL,
  recipient_id  INTEGER UNIQUE,
  email         TEXT    NOT NULL,
  name          TEXT    NOT NULL DEFAULT '',
  subject       TEXT    NOT NULL DEFAULT '',
  unread        INTEGER NOT NULL DEFAULT 0,
  last_at       TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours')),
  created_at    TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours'))
);
CREATE INDEX idx_mail_threads_last ON mail_threads (last_at DESC);

CREATE TABLE mail_messages (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  thread_id    INTEGER NOT NULL REFERENCES mail_threads (id) ON DELETE CASCADE,
  direction    TEXT    NOT NULL CHECK (direction IN ('in', 'out')),
  from_addr    TEXT    NOT NULL,
  subject      TEXT    NOT NULL DEFAULT '',
  -- What a reader may see: sanitized HTML, and the plain text beside it.
  html         TEXT    NOT NULL DEFAULT '',
  text         TEXT    NOT NULL DEFAULT '',
  message_id   TEXT,
  -- [{ key, name, type, size }] in R2 under inbox/.
  files        TEXT    NOT NULL DEFAULT '[]',
  -- Who answered from the web (direction 'out').
  sent_by      INTEGER REFERENCES members (id) ON DELETE SET NULL,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours'))
);
CREATE INDEX idx_mail_messages_thread ON mail_messages (thread_id, id);
