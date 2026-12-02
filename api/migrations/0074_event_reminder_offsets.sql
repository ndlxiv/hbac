-- Reminders before an event are a fixed moment before its start (1 day, 1 hour, 30 minutes...), sent by the minute job.
-- One row per member, event and moment once reminded: the primary key stops a rerun from reminding twice.
-- (event_reminders, which held one row per event and member, is no longer written; its rows stay.)
CREATE TABLE event_reminder_marks (
  event_id       INTEGER NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  member_id      INTEGER NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  offset_minutes INTEGER NOT NULL,
  sent_at        TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours')),
  PRIMARY KEY (event_id, member_id, offset_minutes)
);

-- On for the club by default (the administrator's setting; a member turns the mail off for themselves), one hour before.
INSERT OR IGNORE INTO system_config (key, value) VALUES ('EVENT_REMINDER_OFFSETS', '60');
UPDATE system_config SET value = 'true' WHERE key = 'EVENT_REMINDER_ENABLED';
