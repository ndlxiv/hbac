-- 0038 (Plan BM, 24/10/2026): every mail about a bill is a row, one per member and kind, so the
-- system knows who got it and sends the rest by itself. Bill #18 lost its notice when its creator's
-- tab closed before asking for it; now the rows are written with the bill, the screen sends them in
-- rounds while it is open, and the 5-minute job sends whatever is left and retries what failed.
--
-- kind: 'notice' (a bill went live: what you owe and to whom), 'remind' (you are overdue).
-- status: 'pending' (to send; claimed_at set while a run holds it), 'sent', 'failed' (attempts < 3
-- is retried, claimed_at being when it last failed), 'skipped' (nothing to tell any more: paid,
-- the bill closed, the account locked; error says which).
-- A new round of the same kind (Gửi lại thông báo, another reminder) resets the member's row.
CREATE TABLE bill_mails (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  bill_id     INTEGER NOT NULL REFERENCES bills (id) ON DELETE CASCADE,
  member_id   INTEGER NOT NULL REFERENCES members (id),
  kind        TEXT    NOT NULL CHECK (kind IN ('notice', 'remind')),
  status      TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'skipped')),
  attempts    INTEGER NOT NULL DEFAULT 0,
  error       TEXT,
  claimed_at  TEXT,
  sent_at     TEXT,
  queued_at   TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours')),
  UNIQUE (bill_id, member_id, kind)
);
-- The 5-minute job looks for work across every bill: rows still to send come first by id.
CREATE INDEX idx_bill_mails_queue ON bill_mails (status, id);
