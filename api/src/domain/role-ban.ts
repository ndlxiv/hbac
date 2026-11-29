import { isGrantable, isPermission, PERMISSIONS, type Permission } from '@hbac/contract';
import { badRequest } from '../lib/errors';

/**
 * A role's additions by Ban from the wire (Plan DG C): each a Ban id and a grantable permission, de-duplicated, at most
 * 50. Undefined when the input names none (the role keeps what it had).
 */
export function sanitizeBanAdditions(input: unknown): Array<{ teamId: number; permission: Permission }> | undefined {
  if (input === undefined || input === null) return undefined;
  if (!Array.isArray(input)) throw badRequest('Quyền theo Ban không hợp lệ.');
  if (input.length > 50) throw badRequest('Tối đa 50 quyền theo Ban.');
  const out = new Map<string, { teamId: number; permission: Permission }>();
  for (const raw of input as Array<Record<string, unknown>>) {
    const teamId = Number(raw?.teamId);
    const permission = raw?.permission;
    if (!Number.isInteger(teamId) || teamId <= 0) throw badRequest('Ban không hợp lệ.');
    if (!isPermission(permission)) throw badRequest(`Quyền không tồn tại: ${String(permission)}`);
    if (!isGrantable(permission)) throw badRequest(`Chỉ Quản trị viên có quyền: ${PERMISSIONS[permission].label}.`);
    out.set(`${teamId}:${permission}`, { teamId, permission });
  }
  return [...out.values()];
}
