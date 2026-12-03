-- Plan DV: the club's notifications pushed out to chat channels (ntfy, Discord, Telegram, a generic webhook).
-- One row per channel; its secret (a webhook URL, a bot token, a signing key) is encrypted by the Worker and never read back.
CREATE TABLE webhook_channels (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  name            TEXT    NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  provider        TEXT    NOT NULL CHECK (provider IN ('ntfy', 'discord', 'telegram', 'generic')),
  target_json     TEXT    NOT NULL DEFAULT '{}',
  secret_enc      TEXT    NOT NULL DEFAULT '',
  kinds           TEXT    NOT NULL DEFAULT '',
  enabled         INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  failures        INTEGER NOT NULL DEFAULT 0,
  paused_until    TEXT,
  disabled_reason TEXT,
  last_sent_at    TEXT,
  last_error      TEXT,
  created_by      INTEGER REFERENCES members (id) ON DELETE SET NULL,
  created_at      TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours')),
  updated_at      TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours'))
);

-- What waits to go out, like mail_outbox: claimed by one UPDATE ... RETURNING, retried, never sent twice.
CREATE TABLE webhook_outbox (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id   INTEGER NOT NULL REFERENCES webhook_channels (id) ON DELETE CASCADE,
  event_key    TEXT    NOT NULL,
  payload_json TEXT    NOT NULL,
  status       TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  attempts     INTEGER NOT NULL DEFAULT 0,
  next_at      TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours')),
  claimed_at   TEXT,
  sent_at      TEXT,
  error        TEXT,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours')),
  UNIQUE (channel_id, event_key)
);
CREATE INDEX idx_webhook_outbox_due ON webhook_outbox (status, next_at);

INSERT OR IGNORE INTO system_config (key, value) VALUES ('WEBHOOKS_ENABLED', 'true');
