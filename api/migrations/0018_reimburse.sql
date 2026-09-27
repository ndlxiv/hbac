-- Reimbursements from the club fund, receipts, and linking a bill to an event
-- or a project (Plan R, 28/09/2026).
--
-- kind = 'split': the bill is shared among members (as before).
-- kind = 'reimburse': a member paid for the club; the club fund pays them back.
--   It has no splits, so every member-debt query (all of which join splits)
--   ignores it. Its life: PENDING_APPROVAL → OPEN (approved, to be paid back)
--   → DONE (reimbursed_at / reimbursed_by set), or REJECTED / CANCELLED.
ALTER TABLE bills ADD COLUMN kind TEXT NOT NULL DEFAULT 'split' CHECK (kind IN ('split', 'reimburse'));
ALTER TABLE bills ADD COLUMN event_id INTEGER REFERENCES events (id) ON DELETE SET NULL;
ALTER TABLE bills ADD COLUMN project_id INTEGER REFERENCES projects (id) ON DELETE SET NULL;
ALTER TABLE bills ADD COLUMN reimbursed_at TEXT;
ALTER TABLE bills ADD COLUMN reimbursed_by INTEGER REFERENCES members (id);
CREATE INDEX idx_bills_kind_status ON bills (kind, status);

-- Receipts and other proof, on any bill. Private: the bytes live in R2 under
-- receipt/…, which the public media route (img/… only) never serves; they are
-- read through an authenticated action that checks who may see the bill.
CREATE TABLE bill_attachments (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  bill_id       INTEGER NOT NULL REFERENCES bills (id) ON DELETE CASCADE,
  key           TEXT    NOT NULL,
  content_type  TEXT    NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf')),
  size          INTEGER NOT NULL CHECK (size > 0),
  name          TEXT    NOT NULL DEFAULT '',
  uploaded_by   INTEGER NOT NULL REFERENCES members (id),
  created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_bill_attachments_bill ON bill_attachments (bill_id);
