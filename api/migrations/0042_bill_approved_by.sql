-- Plan BV (27/10/2026): who approved a khoản and when, so Duyệt can list "Đã xử lý" for the
-- person who did it. Vietnam time like every stored instant (0021). A khoản that never waited
-- for approval (made by an approver, straight to OPEN) has neither.
ALTER TABLE bills ADD COLUMN approved_by INTEGER REFERENCES members (id);
ALTER TABLE bills ADD COLUMN approved_at TEXT;

-- Back-fill from the audit log, once. The log keeps the approver's name as text, so a name that
-- belongs to exactly one member is matched and any other (renamed, shared, gone) is left empty:
-- those khoản show "Không rõ người duyệt" and belong to nobody's Đã xử lý.
UPDATE bills SET approved_at = (
  SELECT l.ts FROM system_log l
  WHERE l.action = 'APPROVE_BILL' AND l.details = '#' || bills.id
  ORDER BY l.id DESC LIMIT 1
)
WHERE EXISTS (SELECT 1 FROM system_log l WHERE l.action = 'APPROVE_BILL' AND l.details = '#' || bills.id);

UPDATE bills SET approved_by = (
  SELECT m.id FROM members m
  WHERE m.full_name = (
    SELECT l.actor FROM system_log l
    WHERE l.action = 'APPROVE_BILL' AND l.details = '#' || bills.id
    ORDER BY l.id DESC LIMIT 1
  )
)
WHERE approved_at IS NOT NULL
  AND (
    SELECT COUNT(*) FROM members m
    WHERE m.full_name = (
      SELECT l.actor FROM system_log l
      WHERE l.action = 'APPROVE_BILL' AND l.details = '#' || bills.id
      ORDER BY l.id DESC LIMIT 1
    )
  ) = 1;
