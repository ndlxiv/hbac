import { type Permission, type RoleRef, type RoleSummary } from '@hbac/contract';
import { effectivePermissions } from '../domain/rbac';

/**
 * D1 access for roles. Every decision about what a role set ALLOWS is made by
 * domain/rbac.ts; this file only reads and writes rows.
 */

interface RoleRow {
  id: number;
  name: string;
  description: string;
  is_system: number;
}

/** Every role, with its permissions and how many members hold it. */
export async function listRoleSummaries(db: D1Database): Promise<RoleSummary[]> {
  const [roles, perms, counts] = (await db.batch([
    db.prepare('SELECT id, name, description, is_system FROM roles ORDER BY is_system DESC, name'),
    db.prepare('SELECT role_id, permission FROM role_permissions'),
    db.prepare('SELECT role_id, COUNT(*) AS n FROM member_roles GROUP BY role_id'),
  ])) as [D1Result, D1Result, D1Result];

  const permsBy = new Map<number, string[]>();
  for (const r of perms.results as Array<{ role_id: number; permission: string }>) {
    permsBy.set(r.role_id, [...(permsBy.get(r.role_id) ?? []), r.permission]);
  }
  const countBy = new Map((counts.results as Array<{ role_id: number; n: number }>).map((r) => [r.role_id, r.n]));

  return (roles.results as RoleRow[]).map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    isSystem: r.is_system === 1,
    permissions: effectivePermissions([{ isSystem: r.is_system === 1, permissions: permsBy.get(r.id) ?? [] }]),
    memberCount: countBy.get(r.id) ?? 0,
  }));
}

export async function getRoleSummary(db: D1Database, id: number): Promise<RoleSummary | null> {
  return (await listRoleSummaries(db)).find((r) => r.id === id) ?? null;
}

/** Role chips for every member, keyed by member id. One query, not one per member. */
export async function roleRefsByMember(db: D1Database): Promise<Map<number, RoleRef[]>> {
  const { results } = await db
    .prepare(
      `SELECT mr.member_id, r.id, r.name, r.is_system
       FROM member_roles mr JOIN roles r ON r.id = mr.role_id
       ORDER BY r.is_system DESC, r.name`,
    )
    .all<{ member_id: number } & RoleRow>();

  const out = new Map<number, RoleRef[]>();
  for (const r of results) {
    out.set(r.member_id, [...(out.get(r.member_id) ?? []), { id: r.id, name: r.name, isSystem: r.is_system === 1 }]);
  }
  return out;
}

/** One member's roles and the permissions they add up to. Runs on every request. */
const ACCESS_SQL = `SELECT r.id, r.name, r.is_system, rp.permission
       FROM member_roles mr
       JOIN roles r ON r.id = mr.role_id
       LEFT JOIN role_permissions rp ON rp.role_id = r.id
       WHERE mr.member_id = ?
       ORDER BY r.is_system DESC, r.name`;

export type AccessRow = RoleRow & { permission: string | null };

/** The statement behind accessOf, so a caller can batch it with others (requireSession, Plan AE 3.1). */
export const accessStatement = (db: D1Database, memberId: number): D1PreparedStatement => db.prepare(ACCESS_SQL).bind(memberId);

/** A member's roles and effective permissions from the rows of accessStatement. Pure. */
export function accessFromRows(results: AccessRow[]): { roles: RoleRef[]; permissions: Permission[] } {
  const roles = new Map<number, RoleRef & { permissions: string[] }>();
  for (const r of results) {
    const role = roles.get(r.id) ?? { id: r.id, name: r.name, isSystem: r.is_system === 1, permissions: [] };
    if (r.permission) role.permissions.push(r.permission);
    roles.set(r.id, role);
  }

  const list = [...roles.values()];
  return {
    roles: list.map(({ id, name, isSystem }) => ({ id, name, isSystem })),
    permissions: effectivePermissions(list),
  };
}

export async function accessOf(db: D1Database, memberId: number): Promise<{ roles: RoleRef[]; permissions: Permission[] }> {
  const { results } = await accessStatement(db, memberId).all<AccessRow>();
  return accessFromRows(results);
}

export async function roleIdsOf(db: D1Database, memberId: number): Promise<number[]> {
  const { results } = await db
    .prepare('SELECT role_id FROM member_roles WHERE member_id = ?')
    .bind(memberId)
    .all<{ role_id: number }>();
  return results.map((r) => r.role_id);
}

/**
 * Active members holding the system role, other than `excludeMemberId`.
 *
 * Zero means the change being checked would leave nobody able to administer
 * the system — the lockout every role change must refuse.
 */
export async function otherActiveAdministrators(db: D1Database, excludeMemberId: number): Promise<number> {
  const row = await db
    .prepare(
      `SELECT COUNT(DISTINCT m.id) AS n
       FROM members m
       JOIN member_roles mr ON mr.member_id = m.id
       JOIN roles r ON r.id = mr.role_id
       WHERE r.is_system = 1 AND m.active = 1 AND m.status = 'active' AND m.id != ?`,
    )
    .bind(excludeMemberId)
    .first<{ n: number }>();
  return row?.n ?? 0;
}
