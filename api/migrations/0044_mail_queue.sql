-- 0044 (Plan CA): the mail queue finishes what it starts. The 5-minute job looks for campaigns
-- left with nobody to send to, on this index rather than through every campaign ever sent.
CREATE INDEX idx_mail_campaigns_active ON mail_campaigns (status) WHERE status IN ('sending', 'paused');

-- How many of a list's cells are empty, per column (JSON): a variable filled from them leaves a hole in the mail.
ALTER TABLE mail_campaigns ADD COLUMN blank_counts TEXT NOT NULL DEFAULT '{}';

-- Mails sent per hour (Vietnam time), counted where every mail passes (openMailSession): what the rolling
-- day's budget reads. Counting sent rows of mail_recipients missed bill mail, codes and tests, and deleting a
-- campaign gave its mails back. Starts from what the old count saw.
CREATE TABLE mail_sent_hours (
  hour  TEXT    PRIMARY KEY,
  n     INTEGER NOT NULL DEFAULT 0
);
INSERT INTO mail_sent_hours (hour, n)
  SELECT strftime('%Y-%m-%d %H:00:00', sent_at), COUNT(*) FROM mail_recipients
  WHERE status = 'sent' AND sent_at > datetime('now', '+7 hours', '-1 day')
  GROUP BY 1;

-- A form's confirmation past the day's cap waits as 'held' and goes on a later day: when it joined the queue.
ALTER TABLE mail_recipients ADD COLUMN released_at TEXT;
-- Answers whose email cell could not be used, so the card can say so.
ALTER TABLE mail_forms ADD COLUMN bad_addresses INTEGER NOT NULL DEFAULT 0;

-- Sending at a chosen time (Plan CA, part 4): a campaign waiting for its hour is still a draft with this set,
-- like a scheduled article (Plan Z), in Vietnam time. The index holds only those waiting, so the 5-minute job
-- costs almost nothing when none is.
ALTER TABLE mail_campaigns ADD COLUMN scheduled_at TEXT;
CREATE INDEX idx_mail_campaigns_scheduled ON mail_campaigns (scheduled_at) WHERE scheduled_at IS NOT NULL;
