-- 0045 (Plan CD): every gen a member has been in, not only the one they joined in. Someone who joined in Gen 5
-- and stayed into Gen 6 carries both labels, and filtering by Gen 6 finds them. A row is "this person was in
-- this gen": added when they join, for everyone staying when the gen changes, and when a former member returns.
-- Leaving changes nothing. Deleting a member (or, never in practice, a gen) takes its rows with it.
CREATE TABLE member_gens (
  member_id  INTEGER NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  gen_id     INTEGER NOT NULL REFERENCES generations (id) ON DELETE CASCADE,
  PRIMARY KEY (member_id, gen_id)
);
CREATE INDEX idx_member_gens_gen ON member_gens (gen_id);

-- What was there before can only be inferred: every gen from the one each member joined in (gens are numbered in
-- the order they were made) up to the last they were still in. Someone still a member is in every gen since.
-- Someone who left is in the gens made before they left: a gen change marks its leavers alumni in the same
-- second the new gen is made, so `created_at < left_at` stops at the old gen. Their joining gen always counts.
-- Administrators can correct a person by hand afterwards (Cài đặt, Thành viên, Sửa).
INSERT OR IGNORE INTO member_gens (member_id, gen_id)
SELECT m.id, g.id
FROM members m
JOIN generations g ON g.id >= m.gen_id
WHERE m.gen_id IS NOT NULL
  AND (
    g.id = m.gen_id
    OR m.status = 'active'
    OR m.left_at IS NULL
    OR g.created_at < m.left_at
  );
