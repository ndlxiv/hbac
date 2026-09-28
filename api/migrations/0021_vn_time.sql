-- Every instant is stored in Vietnam time (Plan U, part 0; decided 28/09/2026).
--
-- Before: instants were written by datetime('now'), which is UTC, while event times, bill dates and task
-- due dates were already Vietnam time. Now the whole database is one timezone: 'YYYY-MM-DD HH:MM:SS' in
-- Vietnam time, and every default is datetime('now', '+7 hours').
--
-- SQLite cannot change a column's default, so each table is rebuilt. Dropping a parent table fires its
-- ON DELETE CASCADE actions, so EVERY table in a foreign-key relationship is rebuilt together: the new
-- tables reference each other by their *_new names, the old ones are dropped (cascades reach only old
-- tables), then the new ones are renamed, which rewrites the references back to the plain names.
-- AUTOINCREMENT counters are carried over so a deleted row's id is never handed out again.
--
-- Generated from the live schema; existing UTC instants are shifted by +7 hours on the way.

PRAGMA defer_foreign_keys = true;

CREATE TABLE _seq_backup AS SELECT name, seq FROM sqlite_sequence;

-- All new tables exist before any row is copied: a row checks that its parent table exists.
-- announcements
CREATE TABLE announcements_new (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  title            TEXT    NOT NULL,
  body             TEXT    NOT NULL DEFAULT '',
  -- JSON: {"kind":"all"} | {"kind":"members","memberIds":[..]} | {"kind":"roles","roleIds":[..]}
  audience         TEXT    NOT NULL,
  recipient_count  INTEGER NOT NULL DEFAULT 0,
  created_by       INTEGER NOT NULL REFERENCES members_new (id),
  created_at       TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours'))
, require_ack INTEGER NOT NULL DEFAULT 0 CHECK (require_ack IN (0, 1)));

-- bill_attachments
CREATE TABLE bill_attachments_new (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  bill_id       INTEGER NOT NULL REFERENCES bills_new (id) ON DELETE CASCADE,
  key           TEXT    NOT NULL,
  content_type  TEXT    NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf')),
  size          INTEGER NOT NULL CHECK (size > 0),
  name          TEXT    NOT NULL DEFAULT '',
  uploaded_by   INTEGER NOT NULL REFERENCES members_new (id),
  created_at    TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours'))
);

-- bills
CREATE TABLE bills_new (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  description        TEXT    NOT NULL,
  total_amount       INTEGER NOT NULL CHECK (total_amount > 0),
  paid_by_member_id  INTEGER NOT NULL REFERENCES members_new (id),
  split_type         INTEGER NOT NULL CHECK (split_type IN (1, 2)),
  bill_date          TEXT    NOT NULL,
  -- CANCELLED: voided after going live. Distinct from REJECTED, which only
  -- ever applies to a bill refused before it went live.
  status             TEXT    NOT NULL CHECK (status IN ('OPEN', 'DONE', 'PENDING_APPROVAL', 'REJECTED', 'CANCELLED')),
  reminder_sent_at   TEXT,
  created_by         INTEGER NOT NULL REFERENCES members_new (id),
  created_at         TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours')),
  -- Why it was cancelled and by whom: a voided bill with no explanation is
  -- the first thing anyone will ask about.
  cancelled_at       TEXT,
  cancelled_by       INTEGER REFERENCES members_new (id),
  cancel_reason      TEXT
, kind TEXT NOT NULL DEFAULT 'split' CHECK (kind IN ('split', 'reimburse')), event_id INTEGER REFERENCES events_new (id) ON DELETE SET NULL, project_id INTEGER REFERENCES projects_new (id) ON DELETE SET NULL, reimbursed_at TEXT, reimbursed_by INTEGER REFERENCES members_new (id));

-- doc_editor_roles
CREATE TABLE doc_editor_roles_new (
  doc_id   INTEGER NOT NULL REFERENCES docs_new (id) ON DELETE CASCADE,
  role_id  INTEGER NOT NULL REFERENCES roles_new (id) ON DELETE CASCADE,
  PRIMARY KEY (doc_id, role_id)
);

-- doc_reader_roles
CREATE TABLE doc_reader_roles_new (
  doc_id   INTEGER NOT NULL REFERENCES docs_new (id) ON DELETE CASCADE,
  role_id  INTEGER NOT NULL REFERENCES roles_new (id) ON DELETE CASCADE,
  PRIMARY KEY (doc_id, role_id)
);

-- docs
CREATE TABLE docs_new (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  -- Made from the title once and kept: shared links must not break when the title changes.
  slug         TEXT    NOT NULL UNIQUE,
  title        TEXT    NOT NULL,
  category     TEXT    NOT NULL DEFAULT 'process' CHECK (category IN ('process', 'form', 'guide', 'rule', 'other')),
  summary      TEXT    NOT NULL DEFAULT '',
  body         TEXT    NOT NULL DEFAULT '',
  links        TEXT    NOT NULL DEFAULT '[]',
  pinned       INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  -- Title, summary and body without diacritics, lower case: what the search box matches.
  search_text  TEXT    NOT NULL DEFAULT '',
  created_by   INTEGER NOT NULL REFERENCES members_new (id),
  created_at   TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours')),
  updated_by   INTEGER NOT NULL REFERENCES members_new (id),
  updated_at   TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours'))
);

-- event_checkins
CREATE TABLE event_checkins_new (
  event_id       INTEGER NOT NULL REFERENCES events_new (id) ON DELETE CASCADE,
  member_id      INTEGER NOT NULL REFERENCES members_new (id) ON DELETE CASCADE,
  checked_in_at  TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours')),
  method         TEXT    NOT NULL CHECK (method IN ('qr', 'manual')),
  -- Who checked them in by hand; null for a QR scan.
  by_member_id   INTEGER REFERENCES members_new (id),
  -- One check-in per member per event, enforced here, not only in code.
  PRIMARY KEY (event_id, member_id)
);

-- events
CREATE TABLE events_new (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  title            TEXT    NOT NULL,
  location         TEXT    NOT NULL DEFAULT '',
  -- Vietnam wall-clock time, 'YYYY-MM-DDTHH:mm', like the site content.
  starts_at        TEXT    NOT NULL,
  late_minutes     INTEGER NOT NULL DEFAULT 15 CHECK (late_minutes BETWEEN 0 AND 240),
  audience         TEXT    NOT NULL,
  present_code     TEXT,
  present_seen_ms  INTEGER,
  created_by       INTEGER NOT NULL REFERENCES members_new (id),
  created_at       TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours'))
, kind TEXT NOT NULL DEFAULT 'event' CHECK (kind IN ('meeting', 'event', 'other')));

-- generations
CREATE TABLE generations_new (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  term        TEXT    NOT NULL DEFAULT '',
  started_at  TEXT    NOT NULL,
  ended_at    TEXT,
  status      TEXT    NOT NULL CHECK (status IN ('current', 'archived')),
  created_at  TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours'))
);

-- handover_notes
CREATE TABLE handover_notes_new (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  role_id     INTEGER NOT NULL REFERENCES roles_new (id) ON DELETE CASCADE,
  gen_id      INTEGER NOT NULL REFERENCES generations_new (id),
  content     TEXT    NOT NULL DEFAULT '',
  updated_by  INTEGER REFERENCES members_new (id),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours')),
  UNIQUE (role_id, gen_id)
);

-- media
CREATE TABLE media_new (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  key            TEXT    NOT NULL UNIQUE,
  content_type   TEXT    NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/gif', 'image/webp')),
  size           INTEGER NOT NULL CHECK (size > 0),
  original_name  TEXT    NOT NULL DEFAULT '',
  uploaded_by    INTEGER NOT NULL REFERENCES members_new (id),
  created_at     TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours'))
);

-- member_roles
CREATE TABLE member_roles_new (
  member_id  INTEGER NOT NULL REFERENCES members_new (id) ON DELETE CASCADE,
  role_id    INTEGER NOT NULL REFERENCES roles_new (id) ON DELETE CASCADE,
  PRIMARY KEY (member_id, role_id)
);

-- members
CREATE TABLE members_new (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name      TEXT    NOT NULL,
  -- UNIQUE replaces assertEmailUsable_(), which scanned the whole sheet and
  -- could still race two concurrent inserts.
  email          TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  bank_code      TEXT    NOT NULL DEFAULT '',
  bank_number    TEXT    NOT NULL DEFAULT '',
  bank_owner     TEXT    NOT NULL DEFAULT '',
  role           TEXT    NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  active         INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  -- NULL until the member sets one via the OTP flow.
  password_hash  TEXT,
  -- Bumped to revoke every token that member holds. Changing a password does this.
  token_version  INTEGER NOT NULL DEFAULT 1,
  created_at     TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours'))
, gen_id INTEGER REFERENCES generations_new (id), status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'alumni')), left_at TEXT, left_reason TEXT NOT NULL DEFAULT '');

-- notifications
CREATE TABLE notifications_new (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id        INTEGER NOT NULL REFERENCES members_new (id) ON DELETE CASCADE,
  kind             TEXT    NOT NULL,
  title            TEXT    NOT NULL,
  body             TEXT    NOT NULL DEFAULT '',
  -- In-app path only; validated before insert (safeInternalLink).
  link             TEXT,
  announcement_id  INTEGER REFERENCES announcements_new (id) ON DELETE CASCADE,
  created_at       TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours')),
  read_at          TEXT
, requires_ack INTEGER NOT NULL DEFAULT 0 CHECK (requires_ack IN (0, 1)), email_status TEXT CHECK (email_status IN ('pending', 'sent', 'failed')));

-- posts
CREATE TABLE posts_new (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  -- The public URL segment. UNIQUE because /tin-tuc/:slug must resolve to one
  -- article; a duplicate would silently shadow the older one.
  slug          TEXT    NOT NULL UNIQUE,
  title         TEXT    NOT NULL,
  excerpt       TEXT    NOT NULL DEFAULT '',
  -- Markdown, not HTML. Rendering user HTML on a public page means sanitising
  -- arbitrary markup, which is hard to get right; Markdown with raw HTML
  -- disabled sidesteps that entirely.
  body          TEXT    NOT NULL,
  cover_url     TEXT,
  category      TEXT    NOT NULL DEFAULT 'tin-tuc'
                  CHECK (category IN ('tin-tuc', 'thong-bao', 'su-kien')),
  status        TEXT    NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PUBLISHED')),
  -- Set when first published. Drives ordering and the displayed date, so it is
  -- separate from created_at: a draft written in June and published in August
  -- should read as August.
  published_at  TEXT,
  author_id     INTEGER NOT NULL REFERENCES members_new (id),
  created_at    TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours')),
  updated_at    TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours'))
);

-- project_members
CREATE TABLE project_members_new (
  project_id  INTEGER NOT NULL REFERENCES projects_new (id) ON DELETE CASCADE,
  member_id   INTEGER NOT NULL REFERENCES members_new (id) ON DELETE CASCADE,
  role        TEXT    NOT NULL CHECK (role IN ('manager', 'member')),
  PRIMARY KEY (project_id, member_id)
);

-- projects
CREATE TABLE projects_new (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  description  TEXT    NOT NULL DEFAULT '',
  created_by   INTEGER NOT NULL REFERENCES members_new (id),
  created_at   TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours'))
, kind TEXT NOT NULL DEFAULT 'event' CHECK (kind IN ('team', 'event')), gen_id INTEGER REFERENCES generations_new (id), starts_on TEXT, ends_on TEXT, archived_at TEXT);

-- rejection_history
CREATE TABLE rejection_history_new (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  bill_id      INTEGER NOT NULL,
  reason       TEXT    NOT NULL,
  rejected_by  INTEGER NOT NULL REFERENCES members_new (id),
  rejected_at  TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours'))
);

-- role_history
CREATE TABLE role_history_new (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id     INTEGER NOT NULL REFERENCES members_new (id) ON DELETE CASCADE,
  role_id       INTEGER NOT NULL,
  role_name     TEXT    NOT NULL,
  gen_id        INTEGER REFERENCES generations_new (id),
  action        TEXT    NOT NULL CHECK (action IN ('grant', 'keep', 'revoke')),
  by_member_id  INTEGER REFERENCES members_new (id),
  at            TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours'))
);

-- role_permissions
CREATE TABLE role_permissions_new (
  role_id     INTEGER NOT NULL REFERENCES roles_new (id) ON DELETE CASCADE,
  permission  TEXT    NOT NULL,
  PRIMARY KEY (role_id, permission)
);

-- roles
CREATE TABLE roles_new (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  description  TEXT    NOT NULL DEFAULT '',
  -- The built-in administrator role. It holds EVERY permission, computed from
  -- the catalogue rather than stored, so a permission added later is covered
  -- without a data migration. It cannot be deleted or narrowed.
  is_system    INTEGER NOT NULL DEFAULT 0 CHECK (is_system IN (0, 1)),
  created_at   TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours'))
);

-- site_content
CREATE TABLE site_content_new (
  section     TEXT    PRIMARY KEY CHECK (section IN ('about', 'activities', 'recruitment', 'competition')),
  data        TEXT    NOT NULL,
  updated_by  INTEGER REFERENCES members_new (id),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours'))
);

-- splits
CREATE TABLE splits_new (
  bill_id           INTEGER NOT NULL REFERENCES bills_new (id) ON DELETE CASCADE,
  member_id         INTEGER NOT NULL REFERENCES members_new (id),
  amount            INTEGER NOT NULL CHECK (amount >= 0),
  transfer_content  TEXT    NOT NULL DEFAULT '',
  paid_status       TEXT    NOT NULL DEFAULT 'UNPAID' CHECK (paid_status IN ('PAID', 'UNPAID', 'PENDING')),
  paid_date         TEXT,
  reminder_count    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (bill_id, member_id)
);

-- system_log
CREATE TABLE system_log_new (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  ts       TEXT NOT NULL DEFAULT (datetime('now', '+7 hours')),
  level    TEXT NOT NULL CHECK (level IN ('INFO', 'WARN', 'ERROR')),
  action   TEXT NOT NULL,
  details  TEXT NOT NULL DEFAULT '',
  actor    TEXT NOT NULL DEFAULT 'System'
);

-- task_activity
CREATE TABLE task_activity_new (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id      INTEGER NOT NULL REFERENCES tasks_new (id) ON DELETE CASCADE,
  member_id    INTEGER NOT NULL REFERENCES members_new (id),
  kind         TEXT    NOT NULL CHECK (kind IN ('created', 'comment', 'status', 'edit')),
  body         TEXT    NOT NULL DEFAULT '',
  from_status  TEXT,
  to_status    TEXT,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours'))
);

-- task_assignees
CREATE TABLE task_assignees_new (
  task_id    INTEGER NOT NULL REFERENCES tasks_new (id) ON DELETE CASCADE,
  member_id  INTEGER NOT NULL REFERENCES members_new (id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, member_id)
);

-- tasks
CREATE TABLE tasks_new (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  -- A project with tasks cannot be deleted (no cascade): the work is not thrown away.
  project_id   INTEGER NOT NULL REFERENCES projects_new (id),
  title        TEXT    NOT NULL,
  description  TEXT    NOT NULL DEFAULT '',
  status       TEXT    NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'doing', 'review', 'done')),
  priority     TEXT    NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high')),
  -- Vietnam calendar date 'YYYY-MM-DD'; the task is due by the end of that day.
  due_date     TEXT,
  links        TEXT    NOT NULL DEFAULT '[]',
  created_by   INTEGER NOT NULL REFERENCES members_new (id),
  created_at   TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours')),
  updated_at   TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours')),
  done_at      TEXT
);

-- Copy, shifting UTC instants to Vietnam time.
INSERT INTO announcements_new (id, title, body, audience, recipient_count, created_by, created_at, require_ack)
  SELECT id, title, body, audience, recipient_count, created_by, datetime(created_at, '+7 hours'), require_ack FROM announcements;
INSERT INTO bill_attachments_new (id, bill_id, key, content_type, size, name, uploaded_by, created_at)
  SELECT id, bill_id, key, content_type, size, name, uploaded_by, datetime(created_at, '+7 hours') FROM bill_attachments;
INSERT INTO bills_new (id, description, total_amount, paid_by_member_id, split_type, bill_date, status, reminder_sent_at, created_by, created_at, cancelled_at, cancelled_by, cancel_reason, kind, event_id, project_id, reimbursed_at, reimbursed_by)
  SELECT id, description, total_amount, paid_by_member_id, split_type, bill_date, status, datetime(reminder_sent_at, '+7 hours'), created_by, datetime(created_at, '+7 hours'), datetime(cancelled_at, '+7 hours'), cancelled_by, cancel_reason, kind, event_id, project_id, datetime(reimbursed_at, '+7 hours'), reimbursed_by FROM bills;
INSERT INTO doc_editor_roles_new (doc_id, role_id)
  SELECT doc_id, role_id FROM doc_editor_roles;
INSERT INTO doc_reader_roles_new (doc_id, role_id)
  SELECT doc_id, role_id FROM doc_reader_roles;
INSERT INTO docs_new (id, slug, title, category, summary, body, links, pinned, search_text, created_by, created_at, updated_by, updated_at)
  SELECT id, slug, title, category, summary, body, links, pinned, search_text, created_by, datetime(created_at, '+7 hours'), updated_by, datetime(updated_at, '+7 hours') FROM docs;
INSERT INTO event_checkins_new (event_id, member_id, checked_in_at, method, by_member_id)
  SELECT event_id, member_id, datetime(checked_in_at, '+7 hours'), method, by_member_id FROM event_checkins;
INSERT INTO events_new (id, title, location, starts_at, late_minutes, audience, present_code, present_seen_ms, created_by, created_at, kind)
  SELECT id, title, location, starts_at, late_minutes, audience, present_code, present_seen_ms, created_by, datetime(created_at, '+7 hours'), kind FROM events;
INSERT INTO generations_new (id, name, term, started_at, ended_at, status, created_at)
  SELECT id, name, term, started_at, ended_at, status, datetime(created_at, '+7 hours') FROM generations;
INSERT INTO handover_notes_new (id, role_id, gen_id, content, updated_by, updated_at)
  SELECT id, role_id, gen_id, content, updated_by, datetime(updated_at, '+7 hours') FROM handover_notes;
INSERT INTO media_new (id, key, content_type, size, original_name, uploaded_by, created_at)
  SELECT id, key, content_type, size, original_name, uploaded_by, datetime(created_at, '+7 hours') FROM media;
INSERT INTO member_roles_new (member_id, role_id)
  SELECT member_id, role_id FROM member_roles;
INSERT INTO members_new (id, full_name, email, bank_code, bank_number, bank_owner, role, active, password_hash, token_version, created_at, gen_id, status, left_at, left_reason)
  SELECT id, full_name, email, bank_code, bank_number, bank_owner, role, active, password_hash, token_version, datetime(created_at, '+7 hours'), gen_id, status, datetime(left_at, '+7 hours'), left_reason FROM members;
INSERT INTO notifications_new (id, member_id, kind, title, body, link, announcement_id, created_at, read_at, requires_ack, email_status)
  SELECT id, member_id, kind, title, body, link, announcement_id, datetime(created_at, '+7 hours'), datetime(read_at, '+7 hours'), requires_ack, email_status FROM notifications;
INSERT INTO posts_new (id, slug, title, excerpt, body, cover_url, category, status, published_at, author_id, created_at, updated_at)
  SELECT id, slug, title, excerpt, body, cover_url, category, status, datetime(published_at, '+7 hours'), author_id, datetime(created_at, '+7 hours'), datetime(updated_at, '+7 hours') FROM posts;
INSERT INTO project_members_new (project_id, member_id, role)
  SELECT project_id, member_id, role FROM project_members;
INSERT INTO projects_new (id, name, description, created_by, created_at, kind, gen_id, starts_on, ends_on, archived_at)
  SELECT id, name, description, created_by, datetime(created_at, '+7 hours'), kind, gen_id, starts_on, ends_on, datetime(archived_at, '+7 hours') FROM projects;
INSERT INTO rejection_history_new (id, bill_id, reason, rejected_by, rejected_at)
  SELECT id, bill_id, reason, rejected_by, datetime(rejected_at, '+7 hours') FROM rejection_history;
INSERT INTO role_history_new (id, member_id, role_id, role_name, gen_id, action, by_member_id, at)
  SELECT id, member_id, role_id, role_name, gen_id, action, by_member_id, datetime(at, '+7 hours') FROM role_history;
INSERT INTO role_permissions_new (role_id, permission)
  SELECT role_id, permission FROM role_permissions;
INSERT INTO roles_new (id, name, description, is_system, created_at)
  SELECT id, name, description, is_system, datetime(created_at, '+7 hours') FROM roles;
INSERT INTO site_content_new (section, data, updated_by, updated_at)
  SELECT section, data, updated_by, datetime(updated_at, '+7 hours') FROM site_content;
INSERT INTO splits_new (bill_id, member_id, amount, transfer_content, paid_status, paid_date, reminder_count)
  SELECT bill_id, member_id, amount, transfer_content, paid_status, paid_date, reminder_count FROM splits;
INSERT INTO system_log_new (id, ts, level, action, details, actor)
  SELECT id, datetime(ts, '+7 hours'), level, action, details, actor FROM system_log;
INSERT INTO task_activity_new (id, task_id, member_id, kind, body, from_status, to_status, created_at)
  SELECT id, task_id, member_id, kind, body, from_status, to_status, datetime(created_at, '+7 hours') FROM task_activity;
INSERT INTO task_assignees_new (task_id, member_id)
  SELECT task_id, member_id FROM task_assignees;
INSERT INTO tasks_new (id, project_id, title, description, status, priority, due_date, links, created_by, created_at, updated_at, done_at)
  SELECT id, project_id, title, description, status, priority, due_date, links, created_by, datetime(created_at, '+7 hours'), datetime(updated_at, '+7 hours'), datetime(done_at, '+7 hours') FROM tasks;

-- Old tables out, every child before its parents (a table whose parent is gone cannot be dropped),
-- then the new ones take the plain names.
DROP TABLE bill_attachments;
DROP TABLE doc_editor_roles;
DROP TABLE doc_reader_roles;
DROP TABLE event_checkins;
DROP TABLE handover_notes;
DROP TABLE media;
DROP TABLE member_roles;
DROP TABLE notifications;
DROP TABLE posts;
DROP TABLE project_members;
DROP TABLE rejection_history;
DROP TABLE role_history;
DROP TABLE role_permissions;
DROP TABLE site_content;
DROP TABLE splits;
DROP TABLE system_log;
DROP TABLE task_activity;
DROP TABLE task_assignees;
DROP TABLE announcements;
DROP TABLE bills;
DROP TABLE docs;
DROP TABLE roles;
DROP TABLE tasks;
DROP TABLE events;
DROP TABLE projects;
DROP TABLE members;
DROP TABLE generations;
ALTER TABLE announcements_new RENAME TO announcements;
ALTER TABLE bill_attachments_new RENAME TO bill_attachments;
ALTER TABLE bills_new RENAME TO bills;
ALTER TABLE doc_editor_roles_new RENAME TO doc_editor_roles;
ALTER TABLE doc_reader_roles_new RENAME TO doc_reader_roles;
ALTER TABLE docs_new RENAME TO docs;
ALTER TABLE event_checkins_new RENAME TO event_checkins;
ALTER TABLE events_new RENAME TO events;
ALTER TABLE generations_new RENAME TO generations;
ALTER TABLE handover_notes_new RENAME TO handover_notes;
ALTER TABLE media_new RENAME TO media;
ALTER TABLE member_roles_new RENAME TO member_roles;
ALTER TABLE members_new RENAME TO members;
ALTER TABLE notifications_new RENAME TO notifications;
ALTER TABLE posts_new RENAME TO posts;
ALTER TABLE project_members_new RENAME TO project_members;
ALTER TABLE projects_new RENAME TO projects;
ALTER TABLE rejection_history_new RENAME TO rejection_history;
ALTER TABLE role_history_new RENAME TO role_history;
ALTER TABLE role_permissions_new RENAME TO role_permissions;
ALTER TABLE roles_new RENAME TO roles;
ALTER TABLE site_content_new RENAME TO site_content;
ALTER TABLE splits_new RENAME TO splits;
ALTER TABLE system_log_new RENAME TO system_log;
ALTER TABLE task_activity_new RENAME TO task_activity;
ALTER TABLE task_assignees_new RENAME TO task_assignees;
ALTER TABLE tasks_new RENAME TO tasks;

-- Indexes, exactly as before.
CREATE INDEX idx_bill_attachments_bill ON bill_attachments (bill_id);
CREATE INDEX idx_bills_created_by ON bills (created_by);
CREATE INDEX idx_bills_date       ON bills (bill_date);
CREATE INDEX idx_bills_kind_status ON bills (kind, status);
CREATE INDEX idx_bills_status     ON bills (status);
CREATE INDEX idx_checkins_member ON event_checkins (member_id);
CREATE INDEX idx_events_starts ON events (starts_at DESC);
CREATE UNIQUE INDEX idx_generations_one_current ON generations (status) WHERE status = 'current';
CREATE INDEX idx_log_level ON system_log (level, id DESC);
CREATE INDEX idx_log_ts    ON system_log (id DESC);
CREATE INDEX idx_media_created ON media (id DESC);
CREATE INDEX idx_member_roles_role ON member_roles (role_id);
CREATE INDEX idx_members_active ON members (active);
CREATE INDEX idx_members_gen ON members (gen_id);
CREATE INDEX idx_members_status ON members (status, active);
CREATE INDEX idx_notifications_announcement ON notifications (announcement_id);
CREATE INDEX idx_notifications_email_pending ON notifications (announcement_id) WHERE email_status = 'pending';
CREATE INDEX idx_notifications_inbox  ON notifications (member_id, id DESC);
CREATE INDEX idx_notifications_read_at ON notifications (read_at) WHERE read_at IS NOT NULL;
CREATE INDEX idx_notifications_unread ON notifications (member_id) WHERE read_at IS NULL;
CREATE INDEX idx_posts_category ON posts (category, status, published_at DESC);
CREATE INDEX idx_posts_public ON posts (status, published_at DESC);
CREATE INDEX idx_project_members_member ON project_members (member_id);
CREATE INDEX idx_rejection_bill ON rejection_history (bill_id);
CREATE INDEX idx_role_history_member ON role_history (member_id, id);
CREATE UNIQUE INDEX idx_roles_single_system ON roles (is_system) WHERE is_system = 1;
CREATE INDEX idx_splits_member ON splits (member_id, paid_status);
CREATE INDEX idx_splits_status ON splits (paid_status);
CREATE INDEX idx_task_activity_task ON task_activity (task_id, id);
CREATE INDEX idx_task_assignees_member ON task_assignees (member_id);
CREATE INDEX idx_tasks_due ON tasks (due_date) WHERE status != 'done';
CREATE INDEX idx_tasks_project ON tasks (project_id, status);

-- AUTOINCREMENT counters as they were (copying rows sets them only to the highest id still present).
UPDATE sqlite_sequence SET seq = (SELECT b.seq FROM _seq_backup b WHERE b.name = sqlite_sequence.name)
  WHERE name IN (SELECT name FROM _seq_backup);
INSERT INTO sqlite_sequence (name, seq)
  SELECT name, seq FROM _seq_backup WHERE name NOT IN (SELECT name FROM sqlite_sequence);
DROP TABLE _seq_backup;
