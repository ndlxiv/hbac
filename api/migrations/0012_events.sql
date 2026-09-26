-- Events and meetings with QR check-in (Plan J, 27/09/2026).
--
-- `audience` is the same JSON as an announcement's: who is expected, resolved
-- when asked, so a role change is reflected. The presentation is a random code
-- that exists only while the screen showing it keeps checking in: it is nulled
-- when the screen closes and treated as dead once `present_seen_ms` is older
-- than 30 seconds (a laptop that sleeps or loses the network).
CREATE TABLE events (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  title            TEXT    NOT NULL,
  location         TEXT    NOT NULL DEFAULT '',
  -- Vietnam wall-clock time, 'YYYY-MM-DDTHH:mm', like the site content.
  starts_at        TEXT    NOT NULL,
  late_minutes     INTEGER NOT NULL DEFAULT 15 CHECK (late_minutes BETWEEN 0 AND 240),
  audience         TEXT    NOT NULL,
  present_code     TEXT,
  present_seen_ms  INTEGER,
  created_by       INTEGER NOT NULL REFERENCES members (id),
  created_at       TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_events_starts ON events (starts_at DESC);

CREATE TABLE event_checkins (
  event_id       INTEGER NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  member_id      INTEGER NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  checked_in_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  method         TEXT    NOT NULL CHECK (method IN ('qr', 'manual')),
  -- Who checked them in by hand; null for a QR scan.
  by_member_id   INTEGER REFERENCES members (id),
  -- One check-in per member per event, enforced here, not only in code.
  PRIMARY KEY (event_id, member_id)
);
CREATE INDEX idx_checkins_member ON event_checkins (member_id);
