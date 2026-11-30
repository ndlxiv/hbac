-- Plan DI C (30/11/2026): a Ban may be left out of attendance (the advisors). One flag of the Ban: it grants and
-- narrows no permission, and mail and notifications still reach every member of it. Only who is expected at an event
-- (invitees, the report, the statistics) reads it. Lists already taken (event_invitees) are left as they were.
ALTER TABLE teams ADD COLUMN counts_attendance INTEGER NOT NULL DEFAULT 1 CHECK (counts_attendance IN (0, 1));

UPDATE teams SET counts_attendance = 0 WHERE name = 'Cố vấn' COLLATE NOCASE OR name = 'Ban Cố vấn' COLLATE NOCASE;
