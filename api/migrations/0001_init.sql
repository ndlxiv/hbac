-- Initial schema. Replaces the seven Google Sheets tabs with real tables.
--
-- Constraints that used to live only in JavaScript (or nowhere) are expressed
-- here, so bad data cannot be written at all rather than being caught by
-- whichever code path happened to check.

-- Members. `Data` sheet.
CREATE TABLE members (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name      TEXT    NOT NULL,
  -- UNIQUE replaces assertEmailUsable_(), which scanned the whole sheet and
  -- could still race two concurrent inserts.
  email          TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  bank_code      TEXT    NOT NULL DEFAULT '',
  bank_number    TEXT    NOT NULL DEFAULT '',
  bank_owner     TEXT    NOT NULL DEFAULT '',
  role           TEXT    NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  active         INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  -- NULL until the member sets one via the OTP flow.
  password_hash  TEXT,
  -- Bumped to revoke every token that member holds. Changing a password does this.
  token_version  INTEGER NOT NULL DEFAULT 1,
  created_at     TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_members_active ON members (active);

-- Bills. `Bill` sheet.
CREATE TABLE bills (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  description        TEXT    NOT NULL,
  total_amount       INTEGER NOT NULL CHECK (total_amount > 0),
  paid_by_member_id  INTEGER NOT NULL REFERENCES members (id),
  split_type         INTEGER NOT NULL CHECK (split_type IN (1, 2)),
  bill_date          TEXT    NOT NULL,
  status             TEXT    NOT NULL CHECK (status IN ('OPEN', 'DONE', 'PENDING_APPROVAL', 'REJECTED')),
  reminder_sent_at   TEXT,
  created_by         INTEGER NOT NULL REFERENCES members (id),
  created_at         TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- The three hot queries: the approval queue, "bills I created", and the
-- reminder sweep over open bills by date.
CREATE INDEX idx_bills_status      ON bills (status);
CREATE INDEX idx_bills_created_by  ON bills (created_by);
CREATE INDEX idx_bills_date        ON bills (bill_date);

-- One member's share of one bill. `SplitDetail` sheet.
CREATE TABLE splits (
  bill_id           INTEGER NOT NULL REFERENCES bills (id) ON DELETE CASCADE,
  member_id         INTEGER NOT NULL REFERENCES members (id),
  amount            INTEGER NOT NULL CHECK (amount >= 0),
  transfer_content  TEXT    NOT NULL DEFAULT '',
  paid_status       TEXT    NOT NULL DEFAULT 'UNPAID' CHECK (paid_status IN ('PAID', 'UNPAID', 'PENDING')),
  paid_date         TEXT,
  reminder_count    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (bill_id, member_id)
);

-- ON DELETE CASCADE above replaces deleteSplitsForBill_(), which deleted rows
-- one at a time and could leave orphans if it failed midway.
CREATE INDEX idx_splits_member ON splits (member_id, paid_status);
CREATE INDEX idx_splits_status ON splits (paid_status);

-- VietQR bank list. `Bank` sheet.
CREATE TABLE banks (
  code       TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  vietqr_id  TEXT
);

-- Runtime configuration. `SystemConfig` sheet.
-- Still a key/value table on purpose: operators change behaviour here without a
-- deploy, exactly as before.
CREATE TABLE system_config (
  key    TEXT PRIMARY KEY,
  value  TEXT NOT NULL
);

-- Audit log. `SystemLog` sheet.
CREATE TABLE system_log (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  ts       TEXT NOT NULL DEFAULT (datetime('now')),
  level    TEXT NOT NULL CHECK (level IN ('INFO', 'WARN', 'ERROR')),
  action   TEXT NOT NULL,
  details  TEXT NOT NULL DEFAULT '',
  actor    TEXT NOT NULL DEFAULT 'System'
);

-- Logs are read newest-first and filtered by level.
CREATE INDEX idx_log_ts    ON system_log (id DESC);
CREATE INDEX idx_log_level ON system_log (level, id DESC);

-- Why a bill was rejected. `RejectionHistory` sheet.
CREATE TABLE rejection_history (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  bill_id      INTEGER NOT NULL,
  reason       TEXT    NOT NULL,
  rejected_by  INTEGER NOT NULL REFERENCES members (id),
  rejected_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_rejection_bill ON rejection_history (bill_id);
