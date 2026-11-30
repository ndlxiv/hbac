-- Plan DI F (30/11/2026): the mail that reminds people of an event the day before.
-- events.remind_by_mail: each event chooses (the form defaults it on for a Họp, off for the rest).
ALTER TABLE events ADD COLUMN remind_by_mail INTEGER NOT NULL DEFAULT 0 CHECK (remind_by_mail IN (0, 1));

-- One row per member and event once reminded: the primary key is what stops a rerun of the job from reminding twice.
CREATE TABLE event_reminders (
  event_id  INTEGER NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  member_id INTEGER NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  sent_at   TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours')),
  PRIMARY KEY (event_id, member_id)
);

-- Switched off until the club turns it on in Thông báo, Tự động.
INSERT OR IGNORE INTO system_config (key, value) VALUES ('EVENT_REMINDER_ENABLED', 'false');
INSERT OR IGNORE INTO system_config (key, value) VALUES ('EVENT_REMINDER_TIME', '20');
INSERT OR IGNORE INTO system_config (key, value) VALUES ('EVENT_REMINDER_DAYS_BEFORE', '1');
