-- A task with a time is reminded a fixed time before it (the minute job); one row per task, member and moment stops a repeat.
CREATE TABLE task_reminder_marks (
  task_id        INTEGER NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
  member_id      INTEGER NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  offset_minutes INTEGER NOT NULL,
  sent_at        TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours')),
  PRIMARY KEY (task_id, member_id, offset_minutes)
);
INSERT OR IGNORE INTO system_config (key, value) VALUES ('TASK_REMINDER_OFFSETS', '60');
