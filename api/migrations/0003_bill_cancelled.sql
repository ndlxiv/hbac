-- Adds CANCELLED to bills.status.
--
-- SQLite cannot ALTER a CHECK constraint, so bills has to be rebuilt.
--
-- ⚠️ THE TRAP: `splits` references bills(id) ON DELETE CASCADE. Dropping the
-- old bills table fires that cascade and deletes EVERY SPLIT — the entire debt
-- ledger — while leaving the bills themselves intact. A first version of this
-- migration did exactly that: 26 splits went to 0 on the test database.
--
-- The usual SQLite recipe turns foreign keys off around the rebuild, but D1
-- does not expose `PRAGMA foreign_keys`. So instead the child rows are copied
-- aside first and restored afterwards, which needs no pragma and is verifiable:
-- the row count before and after must match.

CREATE TABLE splits_migration_backup AS SELECT * FROM splits;

CREATE TABLE bills_new (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  description        TEXT    NOT NULL,
  total_amount       INTEGER NOT NULL CHECK (total_amount > 0),
  paid_by_member_id  INTEGER NOT NULL REFERENCES members (id),
  split_type         INTEGER NOT NULL CHECK (split_type IN (1, 2)),
  bill_date          TEXT    NOT NULL,
  -- CANCELLED: voided after going live. Distinct from REJECTED, which only
  -- ever applies to a bill refused before it went live.
  status             TEXT    NOT NULL CHECK (status IN ('OPEN', 'DONE', 'PENDING_APPROVAL', 'REJECTED', 'CANCELLED')),
  reminder_sent_at   TEXT,
  created_by         INTEGER NOT NULL REFERENCES members (id),
  created_at         TEXT    NOT NULL DEFAULT (datetime('now')),
  -- Why it was cancelled and by whom: a voided bill with no explanation is
  -- the first thing anyone will ask about.
  cancelled_at       TEXT,
  cancelled_by       INTEGER REFERENCES members (id),
  cancel_reason      TEXT
);

INSERT INTO bills_new (id, description, total_amount, paid_by_member_id, split_type, bill_date, status, reminder_sent_at, created_by, created_at)
SELECT id, description, total_amount, paid_by_member_id, split_type, bill_date, status, reminder_sent_at, created_by, created_at
FROM bills;

-- This empties `splits` via the cascade. The backup above is what makes that
-- survivable.
DROP TABLE bills;

ALTER TABLE bills_new RENAME TO bills;

CREATE INDEX idx_bills_status     ON bills (status);
CREATE INDEX idx_bills_created_by ON bills (created_by);
CREATE INDEX idx_bills_date       ON bills (bill_date);

INSERT INTO splits (bill_id, member_id, amount, transfer_content, paid_status, paid_date, reminder_count)
SELECT bill_id, member_id, amount, transfer_content, paid_status, paid_date, reminder_count
FROM splits_migration_backup;

DROP TABLE splits_migration_backup;
