-- Plan AL (decided 30/09/2026): a Ban (team) groups members so features acting
-- on many people can pick them quickly. It carries NO permission: roles alone
-- do. One current team per member; the history (joined, left) is kept for the
-- club's reports (Plan U), so a move closes one row and opens another.
CREATE TABLE teams (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  description  TEXT    NOT NULL DEFAULT '',
  sort_order   INTEGER NOT NULL DEFAULT 0,
  archived_at  TEXT,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours'))
);

CREATE TABLE team_members (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id       INTEGER NOT NULL REFERENCES teams (id) ON DELETE CASCADE,
  member_id     INTEGER NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  joined_at     TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours')),
  left_at       TEXT,
  by_member_id  INTEGER REFERENCES members (id)
);

-- One current team per member.
CREATE UNIQUE INDEX idx_team_members_current ON team_members (member_id) WHERE left_at IS NULL;
CREATE INDEX idx_team_members_team ON team_members (team_id, left_at);

INSERT INTO teams (name, sort_order) VALUES
  ('Chủ nhiệm', 1),
  ('Chuyên môn', 2),
  ('Đối ngoại & Sự kiện', 3),
  ('Truyền thông', 4),
  ('Cố vấn', 5);
