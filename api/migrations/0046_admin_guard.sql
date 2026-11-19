-- 0046 (Plan BU, written as 0041 on 27/10/2026, merged 20/11/2026): the system always has at least one administrator who can sign in.
-- A write batch that could remove the last one ends with a statement that puts a
-- value into this table which is NULL when none is left; NOT NULL then fails and D1
-- rolls the whole batch back (domain code: adminGuardStatement in db/roles.ts).
-- The table holds at most one row and no data of its own; it can be dropped.
CREATE TABLE IF NOT EXISTS admin_guard (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  ok INTEGER NOT NULL
);
