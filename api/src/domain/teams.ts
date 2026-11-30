import type { Me, Ok, Team, TeamInput, TeamMoveResult } from '@hbac/contract';
import { logEvent } from '../db/log';
import { nameTaken } from '../db/names';
import { deleteTeamRow, getTeamRow, insertTeam, listTeams, moveToTeamStatements, setTeamArchived, updateTeamRow } from '../db/teams';
import type { Env } from '../env';
import { teamMoved } from './events';
import { badRequest, notFound } from '../lib/errors';

/**
 * Ban (teams, Plan AL, decided 30/09/2026): grouping members so features
 * acting on many people pick them quickly. Managed with teams.manage; being in
 * one grants and narrows nothing (api/test/teams.test.ts holds that).
 */

const NAME_MAX = 60;
const DESCRIPTION_MAX = 200;
/** Members moved in one call: the members screen selects at most a page of them. */
export const TEAM_MOVE_MAX = 300;

export function sanitizeTeam(raw: unknown): TeamInput {
  const d = (raw ?? {}) as Partial<Record<keyof TeamInput, unknown>>;
  const name = String(d.name ?? '').trim().replace(/\s+/g, ' ');
  const description = String(d.description ?? '').trim();
  const sortOrder = d.sortOrder === undefined || d.sortOrder === null ? 0 : Number(d.sortOrder);
  if (!name) throw badRequest('Ban cần có tên.');
  if (name.length > NAME_MAX) throw badRequest(`Tên ban tối đa ${NAME_MAX} ký tự.`);
  if (description.length > DESCRIPTION_MAX) throw badRequest(`Mô tả tối đa ${DESCRIPTION_MAX} ký tự.`);
  if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 999) throw badRequest('Thứ tự phải từ 0 đến 999.');
  if (d.countsAttendance !== undefined && typeof d.countsAttendance !== 'boolean') throw badRequest('Yêu cầu không hợp lệ.');
  return d.countsAttendance === undefined ? { name, description, sortOrder } : { name, description, sortOrder, countsAttendance: d.countsAttendance };
}

/** Member ids for a move: positive integers, each once, at most TEAM_MOVE_MAX. */
export function sanitizeMemberIds(raw: unknown): number[] {
  if (!Array.isArray(raw) || raw.length === 0) throw badRequest('Chọn ít nhất một thành viên.');
  const ids = [...new Set(raw.map(Number))];
  if (ids.some((n) => !Number.isInteger(n) || n <= 0)) throw badRequest('Thành viên không hợp lệ.');
  if (ids.length > TEAM_MOVE_MAX) throw badRequest(`Tối đa ${TEAM_MOVE_MAX} người một lần.`);
  return ids;
}

async function one(env: Env, id: number): Promise<Team> {
  const team = (await listTeams(env.DB)).find((t) => t.id === id);
  if (!team) throw notFound('Không tìm thấy ban.');
  return team;
}

async function mustGet(env: Env, id: number) {
  if (!Number.isInteger(id) || id <= 0) throw badRequest('Ban không hợp lệ.');
  const row = await getTeamRow(env.DB, id);
  if (!row) throw notFound('Không tìm thấy ban.');
  return row;
}

export async function createTeam(env: Env, me: Me, raw: unknown): Promise<Team> {
  const input = sanitizeTeam(raw);
  if (await nameTaken(env.DB, 'teams', input.name, null)) throw badRequest('Đã có ban cùng tên.');
  const id = await insertTeam(env.DB, input);
  await logEvent(env.DB, 'INFO', 'CREATE_TEAM', `#${id} "${input.name}"`, me.fullName);
  return one(env, id);
}

export async function updateTeam(env: Env, me: Me, id: number, raw: unknown): Promise<Team> {
  await mustGet(env, id);
  const input = sanitizeTeam(raw);
  if (await nameTaken(env.DB, 'teams', input.name, id)) throw badRequest('Đã có ban cùng tên.');
  await updateTeamRow(env.DB, id, input);
  await logEvent(env.DB, 'INFO', 'UPDATE_TEAM', `#${id} "${input.name}"`, me.fullName);
  return one(env, id);
}

/** An archived team keeps its history, takes nobody new, and leaves the pickers; its current members stay in it. */
export async function archiveTeam(env: Env, me: Me, id: number, archived: unknown): Promise<Team> {
  if (typeof archived !== 'boolean') throw badRequest('Yêu cầu không hợp lệ.');
  const row = await mustGet(env, id);
  if (Boolean(row.archived_at) !== archived) {
    await setTeamArchived(env.DB, id, archived);
    await logEvent(env.DB, 'INFO', archived ? 'ARCHIVE_TEAM' : 'REOPEN_TEAM', `#${id} "${row.name}"`, me.fullName);
  }
  return one(env, id);
}

/** Only a team nobody was ever in can be deleted; one with a history is archived. */
export async function deleteTeam(env: Env, me: Me, id: number): Promise<Ok> {
  const row = await mustGet(env, id);
  if (row.ever > 0) throw badRequest('Ban đã từng có thành viên nên không xoá được; hãy lưu trữ để giữ lịch sử.');
  await deleteTeamRow(env.DB, id);
  await logEvent(env.DB, 'INFO', 'DELETE_TEAM', `#${id} "${row.name}"`, me.fullName);
  return { success: true };
}

/**
 * Moves members into a team, or out of any (teamId null), in one batch.
 * Current members only: someone who has left is out of every team (Plan AL 6);
 * advisors (Ban Cố vấn) are current members, decided 30/09/2026.
 */
export async function setMembersTeam(env: Env, me: Me, memberIdsRaw: unknown, teamIdRaw: unknown): Promise<TeamMoveResult> {
  const ids = sanitizeMemberIds(memberIdsRaw);
  const teamId = teamIdRaw === null || teamIdRaw === undefined ? null : Number(teamIdRaw);
  let teamName = '';
  if (teamId !== null) {
    const team = await mustGet(env, teamId);
    if (team.archived_at) throw badRequest('Ban đã lưu trữ nên không nhận thêm người.');
    teamName = team.name;
  }
  const { results } = await env.DB
    // One JSON parameter, not one per person: up to TEAM_MOVE_MAX people, and D1 takes 100 at most.
    .prepare('SELECT id, full_name, status FROM members WHERE id IN (SELECT value FROM json_each(?))')
    .bind(JSON.stringify(ids))
    .all<{ id: number; full_name: string; status: string }>();
  const found = new Map(results.map((r) => [r.id, r]));
  const movable = ids.filter((id) => found.get(id)?.status === 'active');
  const skipped = ids
    .filter((id) => !movable.includes(id))
    .map((id) => (found.has(id) ? `${found.get(id)!.full_name} (cựu thành viên)` : `#${id} (không tồn tại)`));
  // Who is really moving: not those already in the Ban asked for, nor out of any when taken out.
  const current = movable.length
    ? (await env.DB
        .prepare('SELECT member_id, team_id FROM team_members WHERE left_at IS NULL AND member_id IN (SELECT value FROM json_each(?))')
        .bind(JSON.stringify(movable))
        .all<{ member_id: number; team_id: number }>()).results
    : [];
  const was = new Map(current.map((r) => [r.member_id, r.team_id]));
  const changed = movable.filter((id) => (teamId === null ? was.has(id) : was.get(id) !== teamId));
  if (movable.length) await env.DB.batch(moveToTeamStatements(env.DB, movable, teamId, Number(me.memberId)));
  await logEvent(env.DB, 'INFO', 'MOVE_TO_TEAM', `${movable.length} người → ${teamId === null ? 'không ban' : `"${teamName}"`}`, me.fullName);
  if (changed.length) await teamMoved(env, changed, teamId === null ? null : teamName, me.memberId);
  return { moved: movable.length, skipped };
}
