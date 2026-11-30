import type { Team, TeamInput } from '@hbac/contract';
import { vnIso } from '@hbac/contract';

/**
 * Ban (teams, Plan AL): the only place their SQL lives. A team groups members;
 * nothing here, or anywhere that decides access, turns membership into a
 * permission (a test holds that).
 */

interface TeamRow {
  id: number;
  name: string;
  description: string;
  sort_order: number;
  archived_at: string | null;
  member_count: number;
  counts_attendance: number;
}

const toTeam = (r: TeamRow): Team => ({
  id: r.id,
  name: r.name,
  description: r.description,
  sortOrder: r.sort_order,
  archivedAt: r.archived_at ? vnIso(r.archived_at) : null,
  memberCount: r.member_count,
  countsAttendance: r.counts_attendance === 1,
});

/** Every team, in order, with how many current members each has. */
export async function listTeams(db: D1Database): Promise<Team[]> {
  const { results } = await db
    .prepare(
      `SELECT t.id, t.name, t.description, t.sort_order, t.archived_at, t.counts_attendance,
              (SELECT COUNT(*) FROM team_members tm WHERE tm.team_id = t.id AND tm.left_at IS NULL) AS member_count
       FROM teams t ORDER BY t.archived_at IS NOT NULL, t.sort_order, t.name`,
    )
    .all<TeamRow>();
  return results.map(toTeam);
}

export async function getTeamRow(db: D1Database, id: number): Promise<{ id: number; name: string; archived_at: string | null; ever: number } | null> {
  return db
    .prepare('SELECT id, name, archived_at, (SELECT COUNT(*) FROM team_members WHERE team_id = teams.id) AS ever FROM teams WHERE id = ?')
    .bind(id)
    .first();
}

export async function insertTeam(db: D1Database, t: TeamInput): Promise<number> {
  const res = await db.prepare('INSERT INTO teams (name, description, sort_order, counts_attendance) VALUES (?, ?, ?, ?)').bind(t.name, t.description, t.sortOrder, t.countsAttendance === false ? 0 : 1).run();
  return Number(res.meta.last_row_id);
}

export async function updateTeamRow(db: D1Database, id: number, t: TeamInput): Promise<void> {
  // countsAttendance left out (a reorder) keeps what the Ban has.
  await db
    .prepare('UPDATE teams SET name = ?, description = ?, sort_order = ?, counts_attendance = COALESCE(?, counts_attendance) WHERE id = ?')
    .bind(t.name, t.description, t.sortOrder, t.countsAttendance === undefined ? null : t.countsAttendance ? 1 : 0, id)
    .run();
}

export async function setTeamArchived(db: D1Database, id: number, archived: boolean): Promise<void> {
  await db.prepare(`UPDATE teams SET archived_at = ${archived ? "datetime('now', '+7 hours')" : 'NULL'} WHERE id = ?`).bind(id).run();
}

/** Deletes a team nobody was ever in (a typo); one with history is archived instead. */
export async function deleteTeamRow(db: D1Database, id: number): Promise<void> {
  await db.prepare('DELETE FROM teams WHERE id = ? AND NOT EXISTS (SELECT 1 FROM team_members WHERE team_id = ?)').bind(id, id).run();
}

/**
 * Current members of a Ban left out of attendance (Plan DI C). Read by what decides who is expected at an event
 * and by the statistics; never by anything that decides access (teams.test.ts).
 */
export async function attendanceExemptIds(db: D1Database): Promise<Set<number>> {
  const { results } = await db
    .prepare('SELECT tm.member_id FROM team_members tm JOIN teams t ON t.id = tm.team_id WHERE tm.left_at IS NULL AND t.counts_attendance = 0')
    .all<{ member_id: number }>();
  return new Set(results.map((r) => r.member_id));
}

/** 90 ids per statement: under D1's 100-parameter limit. */
const CHUNK = 90;

/**
 * Moves members into a team (or out of any, `teamId` null), as statements for
 * one batch: the current row of anyone elsewhere is closed, and a row is opened
 * for anyone not already in that team. Already there: nothing changes, so the
 * date they joined stays true.
 */
export function moveToTeamStatements(db: D1Database, memberIds: number[], teamId: number | null, by: number): D1PreparedStatement[] {
  const out: D1PreparedStatement[] = [];
  for (let i = 0; i < memberIds.length; i += CHUNK) {
    const ids = memberIds.slice(i, i + CHUNK);
    const list = ids.map(() => '?').join(', ');
    out.push(
      db
        .prepare(
          `UPDATE team_members SET left_at = datetime('now', '+7 hours')
           WHERE left_at IS NULL AND member_id IN (${list}) ${teamId === null ? '' : 'AND team_id != ?'}`,
        )
        .bind(...ids, ...(teamId === null ? [] : [teamId])),
    );
    if (teamId !== null) {
      out.push(
        db
          .prepare(
            `INSERT INTO team_members (team_id, member_id, by_member_id)
             SELECT ?, m.id, ? FROM members m
             WHERE m.id IN (${list}) AND NOT EXISTS (SELECT 1 FROM team_members tm WHERE tm.member_id = m.id AND tm.left_at IS NULL)`,
          )
          .bind(teamId, by, ...ids),
      );
    }
  }
  return out;
}

/** Someone leaving the club leaves their team too (the row is closed, the history stays). */
export const leaveTeamStatements = (db: D1Database, memberIds: number[], by: number) => moveToTeamStatements(db, memberIds, null, by);

/** Current members of these teams who are current club members: who "Theo ban" reaches. */
export async function teamMemberIds(db: D1Database, teamIds: number[]): Promise<number[]> {
  if (teamIds.length === 0) return [];
  const { results } = await db
    .prepare(
      `SELECT DISTINCT m.id FROM members m JOIN team_members tm ON tm.member_id = m.id AND tm.left_at IS NULL
       WHERE m.active = 1 AND m.status = 'active' AND tm.team_id IN (${teamIds.map(() => '?').join(', ')})`,
    )
    .bind(...teamIds)
    .all<{ id: number }>();
  return results.map((r) => r.id);
}
