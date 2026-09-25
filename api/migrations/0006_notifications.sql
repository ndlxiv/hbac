-- Per-member notifications.
--
-- Fan-out at write time: each recipient gets their own row. The club has tens
-- to a few hundred members, so a broadcast is a few hundred rows, and in
-- exchange reading, marking read and deleting are all one indexed query per
-- member with no joins. The cost: someone who joins later does not see
-- announcements sent before they joined.

-- Hand-written notifications. The per-recipient rows point back here so that
-- deleting an announcement withdraws it from every inbox (ON DELETE CASCADE).
CREATE TABLE announcements (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  title            TEXT    NOT NULL,
  body             TEXT    NOT NULL DEFAULT '',
  -- JSON: {"kind":"all"} | {"kind":"members","memberIds":[..]} | {"kind":"roles","roleIds":[..]}
  audience         TEXT    NOT NULL,
  recipient_count  INTEGER NOT NULL DEFAULT 0,
  created_by       INTEGER NOT NULL REFERENCES members (id),
  created_at       TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE notifications (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id        INTEGER NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  kind             TEXT    NOT NULL,
  title            TEXT    NOT NULL,
  body             TEXT    NOT NULL DEFAULT '',
  -- In-app path only; validated before insert (safeInternalLink).
  link             TEXT,
  announcement_id  INTEGER REFERENCES announcements (id) ON DELETE CASCADE,
  created_at       TEXT    NOT NULL DEFAULT (datetime('now')),
  read_at          TEXT
);

-- The inbox, newest first, and the unread badge.
CREATE INDEX idx_notifications_inbox  ON notifications (member_id, id DESC);
CREATE INDEX idx_notifications_unread ON notifications (member_id) WHERE read_at IS NULL;
-- Read counts per announcement, and the cascade on delete.
CREATE INDEX idx_notifications_announcement ON notifications (announcement_id);
-- The retention sweep.
CREATE INDEX idx_notifications_read_at ON notifications (read_at) WHERE read_at IS NOT NULL;
