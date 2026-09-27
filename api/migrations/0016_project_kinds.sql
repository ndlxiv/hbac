-- Kinds of project and archiving (Plan O, 27/09/2026).
--
-- A team project ('team') runs for one gen: when the gen changes it is
-- archived and the next gen gets a new one. An event or joint project
-- ('event') may carry dates. An archived project is read-only for everyone,
-- drops out of "Việc của tôi", reminders and counts, and can be reopened.
ALTER TABLE projects ADD COLUMN kind TEXT NOT NULL DEFAULT 'event' CHECK (kind IN ('team', 'event'));
-- The gen a team project belongs to; null for events.
ALTER TABLE projects ADD COLUMN gen_id INTEGER REFERENCES generations (id);
-- Vietnam calendar dates 'YYYY-MM-DD', optional, events only.
ALTER TABLE projects ADD COLUMN starts_on TEXT;
ALTER TABLE projects ADD COLUMN ends_on TEXT;
-- UTC instant it was archived; null while open.
ALTER TABLE projects ADD COLUMN archived_at TEXT;
