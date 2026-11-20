-- 0048 (Plan U, parts 1 and 2): what the club's analysis needs kept, so what happens today is never lost.

-- Which Ban leads an event or a project, and which others take part (decided 28/09/2026: one leads, others partner).
ALTER TABLE events ADD COLUMN team_id INTEGER REFERENCES teams (id);
ALTER TABLE projects ADD COLUMN team_id INTEGER REFERENCES teams (id);
CREATE TABLE event_partner_teams (
  event_id  INTEGER NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  team_id   INTEGER NOT NULL REFERENCES teams (id),
  PRIMARY KEY (event_id, team_id)
);
CREATE TABLE project_partner_teams (
  project_id  INTEGER NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  team_id     INTEGER NOT NULL REFERENCES teams (id),
  PRIMARY KEY (project_id, team_id)
);

-- When an event ends (optional, Vietnam wall clock like starts_at).
ALTER TABLE events ADD COLUMN ends_at TEXT;

-- Who was invited, taken once when the event starts or at its first check-in: from then on attendance is counted
-- against this list, not recomputed from today's audience (someone who changed Ban or left no longer moves old rates).
CREATE TABLE event_invitees (
  event_id   INTEGER NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  member_id  INTEGER NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  PRIMARY KEY (event_id, member_id)
);
ALTER TABLE events ADD COLUMN invitees_taken_at TEXT;

-- When someone was given a task, and when someone joined a project; and who left a project, when.
ALTER TABLE task_assignees ADD COLUMN assigned_at TEXT;
ALTER TABLE project_members ADD COLUMN joined_at TEXT;
CREATE TABLE project_member_history (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id  INTEGER NOT NULL,
  member_id   INTEGER NOT NULL,
  role        TEXT    NOT NULL,
  joined_at   TEXT,
  left_at     TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours'))
);
CREATE INDEX idx_project_member_history ON project_member_history (project_id, member_id);

-- What the screens delete stays for the reports: a copy of the row (and what went with it) is kept here before it goes.
-- Events and their check-ins, tasks and their history, projects, withdrawn announcements, a removed check-in, and the
-- shares of a khoản before an edit replaced them. Read only by the export; no screen shows it.
CREATE TABLE archived_records (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  kind         TEXT    NOT NULL CHECK (kind IN ('event', 'checkin', 'task', 'project', 'announcement', 'bill_splits')),
  record_id    INTEGER NOT NULL,
  data         TEXT    NOT NULL,
  archived_at  TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours')),
  archived_by  INTEGER
);
CREATE INDEX idx_archived_records ON archived_records (kind, record_id);

-- What members do that the analysis counts: signing in, opening a document, opening a notification. Ids only, never
-- what was read. The log (system_log) stays the audit trail.
CREATE TABLE activity_events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id  INTEGER NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  action     TEXT    NOT NULL CHECK (action IN ('login', 'open_doc', 'open_notification')),
  object_id  INTEGER,
  at         TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours'))
);
CREATE INDEX idx_activity_events_at ON activity_events (at);

-- Part 2: periods the club declares (school year, term, recruitment round, exam season, a big event, its own kind).
-- They may overlap; a day can be in several.
CREATE TABLE periods (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  kind        TEXT    NOT NULL CHECK (kind IN ('school_year', 'term', 'recruitment', 'exams', 'event', 'other')),
  starts_on   TEXT    NOT NULL,
  ends_on     TEXT    NOT NULL,
  created_by  INTEGER REFERENCES members (id) ON DELETE SET NULL,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours')),
  CHECK (ends_on >= starts_on)
);

-- Part 3: keys that read the exported data, one per person and purpose, stored as a hash, revocable, with an end.
CREATE TABLE export_keys (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id     INTEGER NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  name          TEXT    NOT NULL,
  key_hash      TEXT    NOT NULL UNIQUE,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours')),
  expires_at    TEXT    NOT NULL,
  revoked_at    TEXT,
  last_used_at  TEXT
);
