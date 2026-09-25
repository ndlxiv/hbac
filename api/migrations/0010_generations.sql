-- Generations ("gen") and the membership lifecycle across them.
--
-- A member now carries the gen they joined in and a status: 'active' (a
-- current member) or 'alumni' (left the club). Alumni keep signing in to
-- settle old debts; `active = 0` remains the separate "locked out" switch.

CREATE TABLE generations (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  term        TEXT    NOT NULL DEFAULT '',
  started_at  TEXT    NOT NULL,
  ended_at    TEXT,
  status      TEXT    NOT NULL CHECK (status IN ('current', 'archived')),
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Exactly one current gen at a time; a handover archives before it inserts.
CREATE UNIQUE INDEX idx_generations_one_current ON generations (status) WHERE status = 'current';

-- The existing club becomes the first gen; an admin renames it on the web.
INSERT INTO generations (name, term, started_at, status) VALUES ('Gen hiện tại', '', date('now'), 'current');

ALTER TABLE members ADD COLUMN gen_id INTEGER REFERENCES generations (id);
ALTER TABLE members ADD COLUMN status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'alumni'));
ALTER TABLE members ADD COLUMN left_at TEXT;
ALTER TABLE members ADD COLUMN left_reason TEXT NOT NULL DEFAULT '';

UPDATE members SET gen_id = (SELECT id FROM generations WHERE status = 'current');

CREATE INDEX idx_members_status ON members (status, active);
CREATE INDEX idx_members_gen ON members (gen_id);

-- Who held which role in which gen. Events, oldest first: 'grant' (took the
-- role), 'keep' (carried it into a new gen), 'revoke' (gave it up). role_name
-- is a snapshot: the role may be renamed or deleted later, the history stays.
CREATE TABLE role_history (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id     INTEGER NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  role_id       INTEGER NOT NULL,
  role_name     TEXT    NOT NULL,
  gen_id        INTEGER REFERENCES generations (id),
  action        TEXT    NOT NULL CHECK (action IN ('grant', 'keep', 'revoke')),
  by_member_id  INTEGER REFERENCES members (id),
  at            TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_role_history_member ON role_history (member_id, id);

-- Today's role holders start the history in the first gen.
INSERT INTO role_history (member_id, role_id, role_name, gen_id, action)
SELECT mr.member_id, r.id, r.name, (SELECT id FROM generations WHERE status = 'current'), 'grant'
FROM member_roles mr JOIN roles r ON r.id = mr.role_id;

-- One handover note per role per gen, written by whoever holds the role, read
-- by their successors.
CREATE TABLE handover_notes (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  role_id     INTEGER NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
  gen_id      INTEGER NOT NULL REFERENCES generations (id),
  content     TEXT    NOT NULL DEFAULT '',
  updated_by  INTEGER REFERENCES members (id),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE (role_id, gen_id)
);
