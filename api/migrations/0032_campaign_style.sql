-- Plan AM: a campaign's mail frame (accent colour, top line, bottom line) as
-- JSON; '{}' keeps the defaults (the club's name on a sky-blue bar).
ALTER TABLE mail_campaigns ADD COLUMN style TEXT NOT NULL DEFAULT '{}';
