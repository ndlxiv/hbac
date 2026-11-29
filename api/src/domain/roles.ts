import { setRoleTeamPermissionsStatements } from '../db/role-ban';
import { sanitizeBanAdditions } from './role-ban';
import type { Me, Ok, RoleSummary } from '@hbac/contract';
import { logEvent } from '../db/log';
import { nameTaken } from '../db/names';
import { batchKeepingAnAdmin, getRoleSummary, listRoleSummaries, otherActiveAdministrators, roleIdsOf } from '../db/roles';
import type { Env } from '../env';
import { badRequest, notFound } from '../lib/errors';
import { deliver } from './inbox';
import { assertCanGrant, changedRoleIds, sanitizeRoleIds, sanitizeRoleInput } from './rbac';

/**
 * Role administration.
 *
 * Two invariants are enforced on every path, because breaking either one has
 * no way back through the UI:
 *
 *   1. No escalation — you cannot create, reshape, delete, grant or revoke a
 *      role holding a permission you lack (assertCanGrant).
 *   2. No lockout — at least one ACTIVE member always holds the system role.
 */

/**
 * The escalation guard applied to a person rather than a role: you may not
 * edit, lock or send a sign-in code for someone holding a permission you lack.
 * Without it, members.manage could change an administrator's email to its
 * holder's own and take the account over through "Quên mật khẩu".
 */
export async function assertMayManageMember(env: Env, actor: Me, memberId: number): Promise<{ full_name: string }> {
  const target = await env.DB.prepare('SELECT full_name FROM members WHERE id = ?').bind(memberId).first<{ full_name: string }>();
  if (!target) throw notFound('Không tìm thấy thành viên.');
  const [held, all] = await Promise.all([roleIdsOf(env.DB, memberId), listRoleSummaries(env.DB)]);
  for (const role of all) if (held.includes(role.id)) assertCanGrant(actor, role);
  return target;
}

export function listRoles(env: Env): Promise<RoleSummary[]> {
  return listRoleSummaries(env.DB);
}

async function assertNameFree(env: Env, name: string, exceptId: number | null): Promise<void> {
  if (await nameTaken(env.DB, 'roles', name, exceptId)) throw badRequest('Đã có vai trò trùng tên.');
}

function uniqueNameError(e: unknown): never {
  if (String(e).includes('UNIQUE')) throw badRequest('Đã có vai trò trùng tên.');
  throw e;
}

async function mustGetRole(env: Env, roleId: number): Promise<RoleSummary> {
  const role = await getRoleSummary(env.DB, roleId);
  if (!role) throw notFound('Không tìm thấy vai trò.');
  return role;
}

export async function createRole(env: Env, actor: Me, data: unknown): Promise<RoleSummary> {
  const input = sanitizeRoleInput(data);
  // What it adds for holders in a given Ban (Plan DG C) goes through the same guard as what it grants.
  const byBan = sanitizeBanAdditions((data as { teamPermissions?: unknown } | null)?.teamPermissions) ?? [];
  assertCanGrant(actor, { ...input, permissions: [...input.permissions, ...byBan.map((e) => e.permission)], isSystem: false });
  await assertNameFree(env, input.name, null);

  let id: number;
  try {
    const res = await env.DB.prepare('INSERT INTO roles (name, description) VALUES (?, ?)')
      .bind(input.name, input.description)
      .run();
    id = Number(res.meta.last_row_id);
  } catch (e) {
    uniqueNameError(e);
  }

  if (input.permissions.length > 0 || byBan.length > 0) {
    await env.DB.batch([
      ...input.permissions.map((p) =>
        env.DB.prepare('INSERT INTO role_permissions (role_id, permission) VALUES (?, ?)').bind(id, p),
      ),
      ...setRoleTeamPermissionsStatements(env.DB, id, byBan),
    ]);
  }

  await logEvent(env.DB, 'INFO', 'CREATE_ROLE', `${input.name} [${input.permissions.join(', ')}]`, actor.fullName);
  return mustGetRole(env, id);
}

export async function updateRole(env: Env, actor: Me, roleId: number, data: unknown): Promise<RoleSummary> {
  const current = await mustGetRole(env, roleId);
  const input = sanitizeRoleInput(data);
  const byBan = sanitizeBanAdditions((data as { teamPermissions?: unknown } | null)?.teamPermissions);

  // Reshaping a role changes what every holder may do, so the actor must
  // cover both what it grants now and what it will grant after, by Ban too (Plan DG C).
  assertCanGrant(actor, { ...current, permissions: [...current.permissions, ...current.teamPermissions.map((e) => e.permission)] });
  assertCanGrant(actor, { ...input, permissions: [...input.permissions, ...(byBan ?? []).map((e) => e.permission)], isSystem: current.isSystem });
  await assertNameFree(env, input.name, roleId);

  try {
    const statements = [
      env.DB.prepare('UPDATE roles SET name = ?, description = ? WHERE id = ?').bind(input.name, input.description, roleId),
    ];
    // The system role's permissions are the whole catalogue by definition;
    // only its name and description are editable.
    if (!current.isSystem) {
      statements.push(env.DB.prepare('DELETE FROM role_permissions WHERE role_id = ?').bind(roleId));
      for (const p of input.permissions) {
        statements.push(env.DB.prepare('INSERT INTO role_permissions (role_id, permission) VALUES (?, ?)').bind(roleId, p));
      }
    }
    if (byBan) statements.push(...setRoleTeamPermissionsStatements(env.DB, roleId, byBan));
    await env.DB.batch(statements);
  } catch (e) {
    uniqueNameError(e);
  }

  await logEvent(
    env.DB, 'INFO', 'UPDATE_ROLE',
    current.isSystem ? `${current.name} → ${input.name}` : `${current.name} → ${input.name} [${input.permissions.join(', ')}]`,
    actor.fullName,
  );
  return mustGetRole(env, roleId);
}

export async function deleteRole(env: Env, actor: Me, roleId: number): Promise<Ok> {
  const role = await mustGetRole(env, roleId);
  if (role.isSystem) throw badRequest('Không thể xoá vai trò hệ thống.');
  assertCanGrant(actor, role);

  // Holders lose it: record that in their history before the cascade removes
  // the assignments, or their profiles would show a deleted role as still held.
  // member_roles and role_permissions go with the role (ON DELETE CASCADE).
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO role_history (member_id, role_id, role_name, gen_id, action, by_member_id)
       SELECT mr.member_id, r.id, r.name, (SELECT id FROM generations WHERE status = 'current'), 'revoke', ?
       FROM member_roles mr JOIN roles r ON r.id = mr.role_id WHERE mr.role_id = ?`,
    ).bind(Number(actor.memberId), roleId),
    env.DB.prepare('DELETE FROM roles WHERE id = ?').bind(roleId),
  ]);

  await logEvent(env.DB, 'INFO', 'DELETE_ROLE', `${role.name} (${role.memberCount} người đang mang)`, actor.fullName);
  return { success: true };
}

export async function setMemberRoles(env: Env, actor: Me, memberId: string, roleIdsInput: unknown): Promise<Ok> {
  const id = Number(memberId);
  const target = await env.DB.prepare('SELECT id, public_id, full_name, active, status FROM members WHERE id = ?')
    .bind(id)
    .first<{ id: number; public_id: string; full_name: string; active: number; status: string }>();
  if (!target) throw notFound('Không tìm thấy thành viên.');
  if (target.status === 'alumni') throw badRequest(`${target.full_name} là cựu thành viên nên không giữ vai trò được. Kích hoạt lại trước.`);

  const next = sanitizeRoleIds(roleIdsInput);
  const all = new Map((await listRoleSummaries(env.DB)).map((r) => [r.id, r]));
  if (next.some((rid) => !all.has(rid))) throw badRequest('Có vai trò không tồn tại.');

  const current = await roleIdsOf(env.DB, id);
  const changed = changedRoleIds(current, next);
  if (changed.length === 0) return { success: true };

  // Revoking is checked as strictly as granting: otherwise someone with only
  // members.manage could strip the administrators.
  for (const rid of changed) assertCanGrant(actor, all.get(rid)!);

  const systemId = [...all.values()].find((r) => r.isSystem)?.id;
  const losesSystem = systemId !== undefined && current.includes(systemId) && !next.includes(systemId);
  if (losesSystem && target.active === 1 && (await otherActiveAdministrators(env.DB, id)) === 0) {
    throw badRequest('Không thể bỏ vai trò Quản trị viên của người cuối cùng đang giữ nó.');
  }

  const granted = next.filter((rid) => !current.includes(rid));
  const revoked = current.filter((rid) => !next.includes(rid));
  const history = (rid: number, action: 'grant' | 'revoke') =>
    env.DB.prepare(
      `INSERT INTO role_history (member_id, role_id, role_name, gen_id, action, by_member_id)
       SELECT ?, r.id, r.name, (SELECT id FROM generations WHERE status = 'current'), ?, ? FROM roles r WHERE r.id = ?`,
    ).bind(id, action, Number(actor.memberId), rid);

  // The last statement checks an administrator is still left once this batch has run (Plan BU),
  // so two requests removing "the other" administrator at once cannot both pass the check above.
  await batchKeepingAnAdmin(env.DB, [
    env.DB.prepare('DELETE FROM member_roles WHERE member_id = ?').bind(id),
    ...next.map((rid) => env.DB.prepare('INSERT INTO member_roles (member_id, role_id) VALUES (?, ?)').bind(id, rid)),
    ...granted.map((rid) => history(rid, 'grant')),
    ...revoked.map((rid) => history(rid, 'revoke')),
  ]);

  const names = next.map((rid) => all.get(rid)!.name);
  await logEvent(env.DB, 'INFO', 'SET_ROLES', `${target.full_name} → [${names.join(', ') || 'không có'}]`, actor.fullName);

  if (granted.length) {
    await deliver(env, [id], {
      kind: 'ROLE_GRANTED',
      title: `Bạn nhận vai trò ${granted.map((rid) => all.get(rid)!.name).join(', ')}`,
      body: `${actor.fullName} vừa gán. Xem vai trò của bạn trong hồ sơ.`,
      link: `/members/${target.public_id}`,
    });
  }
  if (revoked.length) {
    await deliver(env, [id], {
      kind: 'ROLE_REVOKED',
      title: `Bạn thôi giữ vai trò ${revoked.map((rid) => all.get(rid)!.name).join(', ')}`,
      body: `${actor.fullName} vừa cập nhật vai trò của bạn.`,
      link: `/members/${target.public_id}`,
    });
  }
  return { success: true };
}
