-- Plan BV (27/10/2026): the khoản's history, complete. Until now it was rebuilt from what the khoản is
-- today, so a report that was refused, or a confirmation later taken back, left no trace. Each step of a
-- payment (reported, confirmed, refused, recorded by the payer, taken back with its reason) and each
-- edit is now a row here, with who did it, whom it concerns and when (Vietnam time like every stored
-- instant, 0021). Every member on the khoản may read it.
CREATE TABLE bill_events (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  bill_id   INTEGER NOT NULL REFERENCES bills (id) ON DELETE CASCADE,
  kind      TEXT NOT NULL CHECK (kind IN ('claimed', 'confirmed', 'refused', 'recorded', 'revoked', 'edited')),
  -- Whom it concerns (the member whose share it is); empty for an edit of the khoản itself.
  member_id INTEGER REFERENCES members (id),
  actor_id  INTEGER NOT NULL REFERENCES members (id),
  note      TEXT,
  at        TEXT NOT NULL DEFAULT (datetime('now', '+7 hours')),
  -- Taking a confirmation back always says why.
  CHECK (kind != 'revoked' OR length(trim(coalesce(note, ''))) > 0)
);
CREATE INDEX idx_bill_events_bill ON bill_events (bill_id, id);

-- Back-fill from the audit log, once, so khoản made before this keep their story. A report is logged
-- under the member's name only, so it is matched when exactly one member bears that name; the payer's
-- own steps carry the member in the log line, and the payer is the khoản's own.
INSERT INTO bill_events (bill_id, kind, member_id, actor_id, at)
SELECT CAST(substr(l.details, 2) AS INTEGER), 'claimed', m.id, m.id, l.ts
FROM system_log l JOIN members m ON m.full_name = l.actor
WHERE l.action = 'CONFIRM_PAYMENT' AND l.details GLOB '#[0-9]*' AND l.details NOT LIKE '% %'
  AND (SELECT COUNT(*) FROM members x WHERE x.full_name = l.actor) = 1
  AND EXISTS (SELECT 1 FROM bills b WHERE b.id = CAST(substr(l.details, 2) AS INTEGER));

INSERT INTO bill_events (bill_id, kind, member_id, actor_id, note, at)
SELECT b.id,
       CASE l.action WHEN 'APPROVE_PAYMENT' THEN 'confirmed' WHEN 'REJECT_PAYMENT' THEN 'refused'
                     WHEN 'SETTLE_DIRECT' THEN 'recorded' ELSE 'revoked' END,
       CAST(substr(l.details, instr(l.details, 'member=') + 7) AS INTEGER),
       b.paid_by_member_id,
       CASE l.action WHEN 'UNSETTLE_DIRECT' THEN 'Không ghi lý do (thu hồi trước khi có ô lý do)' ELSE NULL END,
       l.ts
FROM system_log l JOIN bills b ON b.id = CAST(substr(l.details, 2, instr(l.details, ' ') - 2) AS INTEGER)
WHERE l.action IN ('APPROVE_PAYMENT', 'REJECT_PAYMENT', 'SETTLE_DIRECT', 'UNSETTLE_DIRECT')
  AND l.details GLOB '#[0-9]* member=[0-9]*'
  AND EXISTS (SELECT 1 FROM members m WHERE m.id = CAST(substr(l.details, instr(l.details, 'member=') + 7) AS INTEGER));
