import type { TeamLead } from '@hbac/contract';
import { listTeams } from '../db/teams';
import { badRequest } from '../lib/errors';

/**
 * Which Ban leads an event or a project, and which others take part (Plan U, part 1). A Ban only groups: this is a
 * label for the reports, it grants nothing and narrows no audience.
 */
export const PARTNER_TEAMS_MAX = 10;

export function sanitizeTeamLead(teamIdRaw: unknown, partnersRaw: unknown): TeamLead {
  const teamId = teamIdRaw == null || teamIdRaw === '' ? null : Number(teamIdRaw);
  if (teamId !== null && (!Number.isInteger(teamId) || teamId <= 0)) throw badRequest('Ban chủ trì không hợp lệ.');
  if (partnersRaw != null && !Array.isArray(partnersRaw)) throw badRequest('Ban phối hợp không hợp lệ.');
  const partners = new Set<number>();
  for (const p of (partnersRaw as unknown[] | undefined) ?? []) {
    const id = Number(p);
    if (!Number.isInteger(id) || id <= 0) throw badRequest('Ban phối hợp không hợp lệ.');
    if (id !== teamId) partners.add(id);
  }
  if (partners.size > PARTNER_TEAMS_MAX) throw badRequest(`Tối đa ${PARTNER_TEAMS_MAX} ban phối hợp.`);
  return { teamId, partnerTeamIds: [...partners].sort((a, b) => a - b) };
}

/** Every Ban named exists; an archived one only if the record already had it (an edit keeps what it was given). */
export async function checkTeamLead(db: D1Database, lead: TeamLead, had: TeamLead | null = null): Promise<void> {
  const ids = [...(lead.teamId ? [lead.teamId] : []), ...lead.partnerTeamIds];
  if (ids.length === 0) return;
  const teams = new Map((await listTeams(db)).map((t) => [t.id, t]));
  const kept = new Set([...(had?.teamId ? [had.teamId] : []), ...(had?.partnerTeamIds ?? [])]);
  for (const id of ids) {
    const t = teams.get(id);
    if (!t) throw badRequest('Không tìm thấy ban đã chọn.');
    if (t.archivedAt && !kept.has(id)) throw badRequest(`Ban "${t.name}" đã lưu trữ.`);
  }
}

/** "3,5" from GROUP_CONCAT into [3, 5]. */
export const idList = (s: string | null | undefined): number[] =>
  (s ?? '').split(',').filter(Boolean).map(Number).sort((a, b) => a - b);
