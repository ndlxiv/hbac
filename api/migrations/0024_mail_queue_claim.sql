-- Plan AD: a queued mail is claimed before it is sent, so a click and the 5-minute cron
-- running at the same moment never send one person the same mail twice. A claim older
-- than 10 minutes (the Worker died mid-send) is taken again. Adding a column rebuilds nothing.
ALTER TABLE mail_recipients ADD COLUMN claimed_at TEXT;

-- The rolling 24-hour count of mail sent (the Gmail budget) reads only that day's rows.
CREATE INDEX idx_mail_recipients_sent ON mail_recipients (status, sent_at);
