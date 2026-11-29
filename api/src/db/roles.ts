import { type Permission, type RoleRef, type RoleSummary } from '@hbac/contract';
import { effectivePermissions } from '../domain/rbac';
import { badRequest } from '../lib/errors';
import { ROLE_IN_BAN_ACCESS, roleTeamPermissions } from './role-ban';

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
  const byBan = await roleTeamPermissions(db);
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
    teamPermissions: byBan.get(r.id) ?? [],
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
// Plus what a role adds for holders in a given Ban now (Plan DG C, `role-ban.ts`, the one place a Ban touches access).
const ACCESS_SQL = `SELECT r.id, r.name, r.is_system, rp.permission
       FROM member_roles mr
       JOIN roles r ON r.id = mr.role_id
       LEFT JOIN role_permissions rp ON rp.role_id = r.id
       WHERE mr.member_id = ?1
       UNION ALL ${ROLE_IN_BAN_ACCESS}
       ORDER BY 3 DESC, 2`;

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
 * The one definition of an administrator who keeps the system alive (Plan BU): holds the system
 * role, is not locked out, is still a current member, and has a password (someone invited who
 * never set one cannot sign in). Every guard below and in domain/ reads this and nothing else.
 */
const VALID_ADMIN = `SELECT m.id FROM members m
       JOIN member_roles mr ON mr.member_id = m.id
       JOIN roles r ON r.id = mr.role_id
       WHERE r.is_system = 1 AND m.active = 1 AND m.status = 'active'
         AND m.password_hash IS NOT NULL AND m.password_hash != ''`;

/**
 * Valid administrators other than `excludeMemberId`.
 *
 * Zero means the change being checked would leave nobody able to administer
 * the system: the lockout every role change must refuse. This is the friendly pre-check that
 * names the reason; `adminGuardStatement` is the one that cannot be raced.
 */
export async function otherActiveAdministrators(db: D1Database, excludeMemberId: number): Promise<number> {
  const row = await db
    .prepare(`SELECT COUNT(DISTINCT id) AS n FROM (${VALID_ADMIN}) WHERE id != ?`)
    .bind(excludeMemberId)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

/** What a refused batch says, in one place so every path answers the same. */
export const LAST_ADMIN_MESSAGE = 'Hệ thống phải luôn còn ít nhất một quản trị viên đăng nhập được. Giao vai trò cho người khác trước.';

/**
 * The last statement of every write batch that can take an administrator away. It inserts a value
 * that is NULL when no valid administrator remains once the batch's earlier statements have run,
 * so the NOT NULL on `admin_guard.ok` fails and D1 rolls the WHOLE batch back. Checked inside the
 * transaction, so two requests that each remove "the other" administrator cannot both pass.
 */
export function adminGuardStatement(db: D1Database): D1PreparedStatement {
  return db.prepare(`INSERT OR REPLACE INTO admin_guard (id, ok) SELECT 1, CASE WHEN EXISTS (${VALID_ADMIN}) THEN 1 END`);
}

/** True when `e` is the guard refusing a batch. */
export function isAdminGuardFailure(e: unknown): boolean {
  return /admin_guard/.test(String((e as { message?: unknown })?.message ?? e));
}

/** Runs a batch with the guard as its last statement; a refusal becomes the plain message. */
export async function batchKeepingAnAdmin(db: D1Database, statements: D1PreparedStatement[]): Promise<void> {
  try {
    await db.batch([...statements, adminGuardStatement(db)]);
  } catch (e) {
    if (isAdminGuardFailure(e)) throw badRequest(LAST_ADMIN_MESSAGE);
    throw e;
  }
}

