-- Announcements can also go out by email (Plan K, 27/09/2026).
--
-- Each inbox copy of an announcement records its email: NULL = not asked for,
-- 'pending' = still to send, 'sent', 'failed'. The screen sends in rounds of a
-- few recipients (one request must stay under Cloudflare's 100 s), each round
-- taking the next 'pending' rows, so a stopped run (quota, no mail settings)
-- carries on later with only the people not yet emailed.
ALTER TABLE notifications ADD COLUMN email_status TEXT CHECK (email_status IN ('pending', 'sent', 'failed'));
CREATE INDEX idx_notifications_email_pending ON notifications (announcement_id) WHERE email_status = 'pending';
