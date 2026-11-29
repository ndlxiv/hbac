/**
 * The role every current member holds, Thành viên (Plan DG B, 29/11/2026): found by `MEMBER_ROLE_ID` in system_config
 * (migration 0067), so renaming it on the web changes nothing. These statements give it to every current member who
 * lacks it, with a line of history for each, and go at the end of a batch that adds or brings back members: someone
 * added by hand, by a list, as a newcomer of a gen change, or returning. A club that deleted the role gets nothing.
 */
const HOLDERS_MISSING = `
  FROM members m
  JOIN system_config c ON c.key = 'MEMBER_ROLE_ID'
  JOIN roles r ON r.id = CAST(c.value AS INTEGER) AND r.is_system = 0
  WHERE m.active = 1 AND m.status = 'active'
    AND NOT EXISTS (SELECT 1 FROM member_roles mr WHERE mr.member_id = m.id AND mr.role_id = r.id)`;

export function memberRoleStatements(db: D1Database): D1PreparedStatement[] {
  return [
    db.prepare(
      `INSERT INTO role_history (member_id, role_id, role_name, gen_id, action)
       SELECT m.id, r.id, r.name, (SELECT id FROM generations WHERE status = 'current'), 'grant' ${HOLDERS_MISSING}`,
    ),
    db.prepare(`INSERT OR IGNORE INTO member_roles (member_id, role_id) SELECT m.id, r.id ${HOLDERS_MISSING}`),
  ];
}
