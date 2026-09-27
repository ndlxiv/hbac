import { PERMISSIONS, PERMISSION_NAMES, isGrantable, isPermission, type Me, type Permission, type RoleInput } from '@hbac/contract';
import { badRequest, forbidden } from '../lib/errors';

/**
 * The pure half of access control: no D1, so every rule here is unit-tested.
 *
 * The D1 half (loading roles, counting holders) lives in db/roles.ts and
 * domain/roles.ts; they call into these functions for every decision.
 */

export interface RoleGrant {
  isSystem: boolean;
  permissions: readonly string[];
}

/**
 * Union of what a set of roles allows.
 *
 * The system role is expanded to the whole catalogue HERE, not stored as
 * rows, so a permission added to the catalogue later is held by every
 * administrator without a data migration. Stored strings that are no longer
 * in the catalogue are dropped rather than trusted.
 */
export function effectivePermissions(roles: readonly RoleGrant[]): Permission[] {
  if (roles.some((r) => r.isSystem)) return [...PERMISSION_NAMES];
  const held = new Set<Permission>();
  for (const r of roles) for (const p of r.permissions) if (isPermission(p) && isGrantable(p)) held.add(p);
  // Catalogue order, so the list is stable for the UI and for tests.
  return PERMISSION_NAMES.filter((p) => held.has(p));
}

export function can(me: Pick<Me, 'permissions'> | null | undefined, permission: Permission): boolean {
  return Boolean(me?.permissions.includes(permission));
}

/**
 * The escalation guard: you may only hand out, take away, create or reshape a
 * role whose every permission you already hold.
 *
 * Without it, anyone with members.manage could assign themselves the
 * administrator role, and anyone with roles.manage could add settings.manage
 * to a role they hold.
 */
export function assertCanGrant(actor: Pick<Me, 'permissions' | 'fullName'>, role: RoleGrant & { name: string }): void {
  const needed = role.isSystem ? PERMISSION_NAMES : role.permissions.filter(isPermission);
  const missing = needed.filter((p) => !actor.permissions.includes(p));
  if (missing.length > 0) {
    throw forbidden(`${actor.fullName} thiếu quyền [${missing.join(', ')}] của vai trò "${role.name}"`);
  }
}

/** The permissions `actor` lacks to grant or revoke `role`; empty when allowed. The non-throwing twin of assertCanGrant. */
export function missingToGrant(actorPermissions: readonly Permission[], role: RoleGrant): Permission[] {
  const needed = role.isSystem ? PERMISSION_NAMES : role.permissions.filter(isPermission);
  return needed.filter((p) => !actorPermissions.includes(p));
}

/** The roles that differ between two assignments: added ∪ removed. */
export function changedRoleIds(current: readonly number[], next: readonly number[]): number[] {
  const a = new Set(current);
  const b = new Set(next);
  return [...new Set([...current.filter((id) => !b.has(id)), ...next.filter((id) => !a.has(id))])];
}

const NAME_MAX = 50;
const DESCRIPTION_MAX = 200;

/** Validates role input into a clean shape, or throws with a reason someone can act on. */
export function sanitizeRoleInput(input: unknown): RoleInput {
  const data = (input ?? {}) as Partial<Record<keyof RoleInput, unknown>>;
  const name = String(data.name ?? '').trim().replace(/\s+/g, ' ');
  const description = String(data.description ?? '').trim();

  if (!name) throw badRequest('Tên vai trò không được để trống.');
  if (name.length > NAME_MAX) throw badRequest(`Tên vai trò tối đa ${NAME_MAX} ký tự.`);
  if (description.length > DESCRIPTION_MAX) throw badRequest(`Mô tả tối đa ${DESCRIPTION_MAX} ký tự.`);

  const raw = Array.isArray(data.permissions) ? data.permissions : [];
  const unknown = raw.filter((p) => !isPermission(p));
  if (unknown.length > 0) throw badRequest(`Quyền không tồn tại: ${unknown.map(String).join(', ')}`);

  const adminOnly = (raw as Permission[]).filter((p) => !isGrantable(p));
  if (adminOnly.length > 0) {
    throw badRequest(`Chỉ Quản trị viên có quyền: ${adminOnly.map((p) => PERMISSIONS[p].label).join(', ')}.`);
  }

  const chosen = new Set(raw as Permission[]);
  return { name, description, permissions: PERMISSION_NAMES.filter((p) => chosen.has(p)) };
}

/** Role ids from the wire: positive integers, de-duplicated. */
export function sanitizeRoleIds(input: unknown): number[] {
  if (!Array.isArray(input)) throw badRequest('Danh sách vai trò không hợp lệ.');
  const ids = input.map(Number);
  if (ids.some((n) => !Number.isInteger(n) || n <= 0)) throw badRequest('Danh sách vai trò không hợp lệ.');
  return [...new Set(ids)];
}
