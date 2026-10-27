-- 0039 (Plan BM): the bill being written, kept on the account, one per member. The member's own
-- reads and writes only; no public handler and no other member's request touches it. It never
-- becomes a bill by itself: creating one is still the create screen's button, which then deletes it.
CREATE TABLE bill_drafts (
  member_id  INTEGER PRIMARY KEY REFERENCES members (id) ON DELETE CASCADE,
  data       TEXT    NOT NULL,
  saved_at   TEXT    NOT NULL DEFAULT (datetime('now', '+7 hours'))
);
