-- Plan CL 3, part 2: a khoản's mail moves to the outbox (0053). Every row is copied as it stands (sent, failed with its
-- tries, pending), so a bill's mail status reads the same and nothing is mailed again. bill_mails is left in place,
-- unused, and dropped by a later migration once this has run everywhere (a migration that drops a table is applied
-- by hand, deploy.md).
INSERT INTO mail_outbox (kind, ref_id, member_id, status, attempts, error, claimed_at, sent_at, queued_at)
SELECT CASE kind WHEN 'notice' THEN 'bill_notice' ELSE 'bill_remind' END, bill_id, member_id, status, attempts, error, claimed_at, sent_at, queued_at
FROM bill_mails
WHERE true
ON CONFLICT (kind, ref_id, member_id) DO NOTHING;
