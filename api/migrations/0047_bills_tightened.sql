-- 0047 (Plan AR): bills tightened.
-- When a khoản began to be owed: the moment it opened (created open, or approved), not the day the money was spent.
-- Reminders and "quá hạn" count from it. Those open today keep counting from their date, so no reminder moves.
ALTER TABLE bills ADD COLUMN opened_at TEXT;
UPDATE bills SET opened_at = bill_date || ' 00:00:00' WHERE status IN ('OPEN', 'DONE');

-- Paying the club's money back is its own permission, "Chi quỹ CLB" (fund.pay), apart from approving. Every role that
-- could pay back until now (it went with bills.approve) keeps doing so; an administrator moves it afterwards.
INSERT OR IGNORE INTO role_permissions (role_id, permission)
SELECT role_id, 'fund.pay' FROM role_permissions WHERE permission = 'bills.approve';
