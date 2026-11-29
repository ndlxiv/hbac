import type { Permission } from '@hbac/contract';

/**
 * The one place a Ban touches access (Plan DG C, 29/11/2026): a role may add a permission for those of its holders who
 * are in a given Ban now (`role_team_permissions`). A Ban never grants anything by itself: every row here needs the
 * role, and the holder's current Ban row (`team_members.left_at IS NULL`). Leaving the Ban or the role takes it away at
 * the next request, since access is read on every request.
 */

/** The rows a member's roles add through their Ban, in the shape of the access query; `?1` is the member. */
export const ROLE_IN_BAN_ACCESS = `SELECT r.id, r.name, r.is_system, rtp.permission
       FROM member_roles mr
       JOIN roles r ON r.id = mr.role_id
       JOIN role_team_permissions rtp ON rtp.role_id = r.id
       JOIN team_members tm ON tm.member_id = mr.member_id AND tm.team_id = rtp.team_id AND tm.left_at IS NULL
       WHERE mr.member_id = ?1`;

/** Every role's additions by Ban, for the roles list. */
export async function roleTeamPermissions(db: D1Database): Promise<Map<number, Array<{ teamId: number; permission: Permission }>>> {
  const { results } = await db.prepare('SELECT role_id, team_id, permission FROM role_team_permissions ORDER BY team_id, permission').all<{ role_id: number; team_id: number; permission: Permission }>();
  const out = new Map<number, Array<{ teamId: number; permission: Permission }>>();
  for (const r of results) out.set(r.role_id, [...(out.get(r.role_id) ?? []), { teamId: r.team_id, permission: r.permission }]);
  return out;
}

/** Replaces a role's additions by Ban (the role editor saves them whole). */
export function setRoleTeamPermissionsStatements(db: D1Database, roleId: number, entries: Array<{ teamId: number; permission: Permission }>): D1PreparedStatement[] {
  return [
    db.prepare('DELETE FROM role_team_permissions WHERE role_id = ?').bind(roleId),
    ...entries.map((e) => db.prepare('INSERT OR IGNORE INTO role_team_permissions (role_id, team_id, permission) SELECT ?, id, ? FROM teams WHERE id = ?').bind(roleId, e.permission, e.teamId)),
  ];
}

/** The member's current Ban, or null: who a lead may lend to (Plan DG C). */
export async function currentTeamOf(db: D1Database, memberId: number): Promise<number | null> {
  const r = await db.prepare('SELECT team_id FROM team_members WHERE member_id = ? AND left_at IS NULL').bind(memberId).first<{ team_id: number }>();
  return r?.team_id ?? null;
}
