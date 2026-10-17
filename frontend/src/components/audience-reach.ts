import type { Audience } from '@hbac/contract';

/**
 * How many current members an audience reaches, as the server will resolve it (resolveAudience):
 * the whole club, the members of the Ban chosen, the holders of the roles chosen (each once), or
 * the people chosen. Alumni and locked accounts never count. Plan BF: "Gửi thông báo cho 48 người".
 */
export function audienceReach(
  a: Audience,
  members: ReadonlyArray<{ memberId: string; active: boolean; status: string; teamId?: number | null; roles: ReadonlyArray<{ id: number }> }>,
): number {
  const current = members.filter((m) => m.active && m.status === 'active');
  if (a.kind === 'all') return current.length;
  if (a.kind === 'teams') return current.filter((m) => m.teamId != null && a.teamIds.includes(m.teamId)).length;
  if (a.kind === 'roles') return current.filter((m) => m.roles.some((r) => a.roleIds.includes(r.id))).length;
  const chosen = new Set(a.memberIds);
  return current.filter((m) => chosen.has(m.memberId)).length;
}
