/**
 * The gens each member has been in (Plan CD, table `member_gens`). Statements only, to go in the batch of the
 * write that changes membership, so the gens never disagree with it.
 */

const CURRENT_GEN = "(SELECT id FROM generations WHERE status = 'current')";

/** Everyone with no gen recorded yet gets the one they joined in: after members are added, by hand or by list. */
export const joinGensStatement = (db: D1Database): D1PreparedStatement =>
  db.prepare(
    `INSERT OR IGNORE INTO member_gens (member_id, gen_id)
     SELECT m.id, m.gen_id FROM members m
     WHERE m.gen_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM member_gens mg WHERE mg.member_id = m.id)`,
  );

/** Every current member is in the current gen: at the end of a gen change, its newcomers and those staying. */
export const currentGenForMembersStatement = (db: D1Database): D1PreparedStatement =>
  db.prepare(`INSERT OR IGNORE INTO member_gens (member_id, gen_id) SELECT id, ${CURRENT_GEN} FROM members WHERE status = 'active' AND ${CURRENT_GEN} IS NOT NULL`);

/** One member is in the current gen: a former member who returns. */
export const currentGenForStatement = (db: D1Database, memberId: number): D1PreparedStatement =>
  db.prepare(`INSERT OR IGNORE INTO member_gens (member_id, gen_id) SELECT ?, ${CURRENT_GEN} WHERE ${CURRENT_GEN} IS NOT NULL`).bind(memberId);

/** A member's gens set by an administrator, correcting what was inferred: exactly these, the old ones gone. */
export function setMemberGensStatements(db: D1Database, memberId: number, genIds: readonly number[]): D1PreparedStatement[] {
  return [
    db.prepare('DELETE FROM member_gens WHERE member_id = ?').bind(memberId),
    ...(genIds.length
      ? [db.prepare(`INSERT OR IGNORE INTO member_gens (member_id, gen_id) SELECT ?, id FROM generations WHERE id IN (${genIds.map(() => '?').join(', ')})`).bind(memberId, ...genIds)]
      : []),
  ];
}

/** A member's gens, oldest first, as a column of a member read: "3,5,6". */
export const GEN_IDS_COLUMN = '(SELECT group_concat(gen_id) FROM (SELECT mg.gen_id FROM member_gens mg WHERE mg.member_id = m.id ORDER BY mg.gen_id)) AS gen_ids';
