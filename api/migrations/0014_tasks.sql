-- Tasks on a Kanban board (Plan L, 27/09/2026).
--
-- One board for the club. A task is created by a holder of `tasks.manage`,
-- assigned to one or more members, and reviewed by its creator: assignees
-- submit it ('review'), the creator approves ('done') or sends it back.
-- Links are stored as JSON [{url, title}], https only, validated on write.
CREATE TABLE tasks (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  title        TEXT    NOT NULL,
  description  TEXT    NOT NULL DEFAULT '',
  status       TEXT    NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'doing', 'review', 'done')),
  priority     TEXT    NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high')),
  -- Vietnam calendar date 'YYYY-MM-DD'; the task is due by the end of that day.
  due_date     TEXT,
  links        TEXT    NOT NULL DEFAULT '[]',
  created_by   INTEGER NOT NULL REFERENCES members (id),
  created_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  done_at      TEXT
);
-- The daily due-date reminder.
CREATE INDEX idx_tasks_due ON tasks (due_date) WHERE status != 'done';

CREATE TABLE task_assignees (
  task_id    INTEGER NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
  member_id  INTEGER NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, member_id)
);
-- "My tasks" and the nav count.
CREATE INDEX idx_task_assignees_member ON task_assignees (member_id);

-- Comments and history in one timeline.
CREATE TABLE task_activity (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id      INTEGER NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
  member_id    INTEGER NOT NULL REFERENCES members (id),
  kind         TEXT    NOT NULL CHECK (kind IN ('created', 'comment', 'status', 'edit')),
  body         TEXT    NOT NULL DEFAULT '',
  from_status  TEXT,
  to_status    TEXT,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_task_activity_task ON task_activity (task_id, id);
