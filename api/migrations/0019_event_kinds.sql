-- What kind of gathering an event is (Plan R, 28/09/2026), so the activity
-- statistics can show meeting attendance on its own. Existing events are 'event'.
ALTER TABLE events ADD COLUMN kind TEXT NOT NULL DEFAULT 'event' CHECK (kind IN ('meeting', 'event', 'other'));
