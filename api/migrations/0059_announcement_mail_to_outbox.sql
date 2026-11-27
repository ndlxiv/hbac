-- Plan CL 3, part 3: an announcement's mail is sent by the outbox. Mail still waiting when this runs (email_status
-- 'pending', e.g. held by the day's limit until "Gửi tiếp email") gets its outbox row, so it goes on as before.
INSERT INTO mail_outbox (kind, ref_id, member_id)
SELECT 'notification', n.id, n.member_id FROM notifications n
WHERE n.announcement_id IS NOT NULL AND n.email_status = 'pending'
ON CONFLICT (kind, ref_id, member_id) DO NOTHING;
