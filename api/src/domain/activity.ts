import { vnTime, type ActivityMonth, type ActivityOverview, type ActivityPeriod, type AttendanceStats, type Audience, type ClubActivityRow, type Me, type MemberActivity, type TaskStats, vnMs } from '@hbac/contract';
import { resolveRecordId } from '../db/public-ids';
import { resolveAudience } from '../db/notification-delivery';
import { attendanceExemptIds } from '../db/teams';
import type { Env } from '../env';
import { badRequest, forbidden, notFound } from '../lib/errors';
import { attendanceStatus, withoutExempt } from './checkin';
import { recentMonths } from './queries';
import { can } from './rbac';
import { vnDate } from './task-rules';

/**
 * A member's activity (Plan R part 2), computed from what is already recorded:
 * check-ins, tasks and bills. Nothing is stored for it.
 *
 * The pure parts (attendance, tasks) take plain rows so they are tested
 * without a database; the rest reads, then calls them.
 */

export interface EventFacts {
  id: number;
  kind: 'meeting' | 'event' | 'other';
  starts_at: string;
  late_minutes: number;
}

export interface CheckinFacts {
  event_id: number;
  member_id: number;
  /** UTC 'YYYY-MM-DD HH:MM:SS', as D1 stores it. */
  checked_in_at: string;
}

export const empty = (): AttendanceStats => ({ invited: 0, present: 0, late: 0, absent: 0, rate: null });

/**
 * Attendance over past events: expected (in the audience) or checked in anyway.
 * `expected` maps an event to the ids its audience resolves to.
 */
export function attendanceFor(
  memberId: number,
  events: readonly EventFacts[],
  expected: ReadonlyMap<number, ReadonlySet<number>>,
  checkins: readonly CheckinFacts[],
  onlyKind?: EventFacts['kind'],
): AttendanceStats {
  const out = empty();
  const mine = new Map(checkins.filter((c) => c.member_id === memberId).map((c) => [c.event_id, c]));
  for (const e of events) {
    if (onlyKind && e.kind !== onlyKind) continue;
    const c = mine.get(e.id);
    if (!c && !expected.get(e.id)?.has(memberId)) continue;
    out.invited += 1;
    const status = attendanceStatus(c ? vnMs(c.checked_in_at) : null, e.starts_at, e.late_minutes);
    out[status] += 1;
  }
  out.rate = out.invited ? (out.present + out.late) / out.invited : null;
  return out;
}

export interface TaskFacts {
  status: 'todo' | 'doing' | 'review' | 'done';
  due_date: string | null;
  /** UTC, as D1 stores it. */
  done_at: string | null;
}

/** `today` and deadlines are Vietnam calendar dates, 'YYYY-MM-DD'. */
export function taskStatsFor(rows: readonly TaskFacts[], today: string, projects: number): TaskStats {
  const out: TaskStats = { assigned: rows.length, done: 0, doneWithDue: 0, doneOnTime: 0, open: 0, overdue: 0, projects };
  for (const t of rows) {
    if (t.status === 'done') {
      out.done += 1;
      if (t.due_date && t.done_at) {
        out.doneWithDue += 1;
        if (vnDate(vnMs(t.done_at)) <= t.due_date) out.doneOnTime += 1;
      }
    } else {
      out.open += 1;
      if (t.due_date && t.due_date < today) out.overdue += 1;
    }
  }
  return out;
}

export function sanitizePeriod(raw: unknown): ActivityPeriod {
  return raw === '3m' || raw === '6m' || raw === 'all' ? raw : 'gen';
}

/** Where a period starts, as a Vietnam calendar date. */
async function periodStart(env: Env, period: ActivityPeriod, nowMs: number): Promise<string> {
  if (period === '3m') return vnDate(nowMs, -91);
  if (period === '6m') return vnDate(nowMs, -182);
  if (period === 'all') return '2000-01-01';
  const gen = await env.DB.prepare("SELECT started_at FROM generations WHERE status = 'current'").first<{ started_at: string }>();
  return gen?.started_at?.slice(0, 10) ?? vnDate(nowMs, -365);
}

/** Past events since `from`, who was expected at each, and every check-in. */
async function eventsSince(env: Env, from: string, nowMs: number, exempt: ReadonlySet<number>) {
  const { results } = await env.DB.prepare(
    'SELECT id, kind, starts_at, late_minutes, audience, invitees_taken_at FROM events WHERE starts_at >= ? ORDER BY starts_at',
  )
    .bind(`${from}T00:00`)
    .all<EventFacts & { audience: string; invitees_taken_at: string | null }>();
  const events = results.filter((e) => vnTime(e.starts_at) <= nowMs);

  // Who was expected (Plan U): the list taken at the start where there is one; today's audience for an event the
  // hourly job has not reached yet. Events with the same audience resolve once, all at the same time (Plan AE 3.4).
  const untaken = events.filter((e) => !e.invitees_taken_at);
  const audiences = [...new Set(untaken.map((e) => e.audience))];
  const resolved = await Promise.all(audiences.map(async (a) => [a, new Set(withoutExempt(await resolveAudience(env.DB, JSON.parse(a) as Audience), exempt))] as const));
  const byAudience = new Map(resolved);
  const expected = new Map<number, Set<number>>();
  for (const e of untaken) expected.set(e.id, byAudience.get(e.audience)!);

  // Check-ins and taken lists in chunks of 90 ids (D1's 100 bound parameters), one round trip for all of them.
  const chunked = (ids: number[]) => {
    const out: number[][] = [];
    for (let i = 0; i < ids.length; i += 90) out.push(ids.slice(i, i + 90));
    return out;
  };
  const inList = (chunk: number[]) => chunk.map(() => '?').join(', ');
  const checkinChunks = chunked(events.map((e) => e.id));
  const takenChunks = chunked(events.filter((e) => e.invitees_taken_at).map((e) => e.id));
  const answers = checkinChunks.length + takenChunks.length
    ? await env.DB.batch<unknown>([
        ...checkinChunks.map((c) => env.DB.prepare(`SELECT event_id, member_id, checked_in_at FROM event_checkins WHERE event_id IN (${inList(c)})`).bind(...c)),
        ...takenChunks.map((c) => env.DB.prepare(`SELECT event_id, member_id FROM event_invitees WHERE event_id IN (${inList(c)})`).bind(...c)),
      ])
    : [];
  const checkins: CheckinFacts[] = answers.slice(0, checkinChunks.length).flatMap((a) => a.results as CheckinFacts[]);
  for (const e of events) if (e.invitees_taken_at) expected.set(e.id, new Set());
  for (const r of answers.slice(checkinChunks.length).flatMap((a) => a.results as Array<{ event_id: number; member_id: number }>)) {
    expected.get(r.event_id)?.add(r.member_id);
  }
  return { events, expected, checkins };
}

const TASKS_SQL = `
  SELECT ta.member_id, t.status, t.due_date, t.done_at, t.created_at
  FROM tasks t JOIN task_assignees ta ON ta.task_id = t.id
  WHERE (t.created_at >= ? OR t.done_at >= ? OR t.status != 'done')`;

/** Yourself; anyone's for members.manage or reports.view. */
const seesOthers = (me: Me) => can(me, 'members.manage') || can(me, 'reports.view');

export async function getMemberActivity(env: Env, me: Me, memberIdRaw: string, periodRaw: unknown, nowMs = Date.now()): Promise<MemberActivity> {
  // A profile's address carries the member's UUID since PR #44; an old one carries the number. Both are read.
  const memberId = await resolveRecordId(env.DB, 'members', memberIdRaw);
  if (memberId === null) throw badRequest('Thành viên không hợp lệ.');
  const member = await env.DB
    .prepare('SELECT full_name, (SELECT team_id FROM team_members WHERE member_id = members.id AND left_at IS NULL) AS team_id FROM members WHERE id = ?')
    .bind(memberId)
    .first<{ full_name: string; team_id: number | null }>();
  // Yourself; anyone for members.manage / reports.view; someone in your own Ban for reports.team (Plan AL).
  const teammate = can(me, 'reports.team') && me.teamId !== null && member?.team_id === me.teamId;
  if (String(memberId) !== me.memberId && !seesOthers(me) && !teammate) throw forbidden(`activity of member ${memberId}`);
  if (!member) throw notFound('Không tìm thấy thành viên.');

  const period = sanitizePeriod(periodRaw);
  const from = await periodStart(env, period, nowMs);
  const today = vnDate(nowMs);
  const exempt = await attendanceExemptIds(env.DB);
  const counts = !exempt.has(memberId);
  const { events, expected, checkins } = await eventsSince(env, from, nowMs, exempt);
  // A Ban left out of attendance reads "Không tính" (Plan DI C): nothing is counted, so nothing is 0%.
  const attendanceOf = (id: number, evs: readonly EventFacts[], kind?: EventFacts['kind']) => (counts ? attendanceFor(id, evs, expected, checkins, kind) : empty());

  const [tasks, projects, money] = await env.DB.batch<any>([
    env.DB.prepare(`${TASKS_SQL} AND ta.member_id = ?`).bind(from, from, memberId),
    env.DB.prepare(
      'SELECT COUNT(*) AS n FROM project_members pm JOIN projects p ON p.id = pm.project_id AND p.archived_at IS NULL WHERE pm.member_id = ?',
    ).bind(memberId),
    env.DB.prepare(
      `SELECT
         (SELECT COALESCE(SUM(s.amount), 0) FROM splits s JOIN bills b ON b.id = s.bill_id
           WHERE s.member_id = ?1 AND b.paid_by_member_id != ?1 AND b.status IN ('OPEN','DONE') AND s.paid_status = 'PAID' AND b.bill_date >= ?2) AS share_paid,
         (SELECT COALESCE(SUM(s.amount), 0) FROM splits s JOIN bills b ON b.id = s.bill_id
           WHERE s.member_id = ?1 AND s.paid_status != 'PAID' AND b.status IN ('OPEN','DONE')) AS owes_now,
         (SELECT COALESCE(SUM(s.amount), 0) FROM splits s JOIN bills b ON b.id = s.bill_id
           WHERE b.paid_by_member_id = ?1 AND s.member_id != ?1 AND b.status IN ('OPEN','DONE') AND b.bill_date >= ?2) AS fronted,
         (SELECT COALESCE(SUM(total_amount), 0) FROM bills
           WHERE kind = 'reimburse' AND paid_by_member_id = ?1 AND status IN ('OPEN','DONE') AND bill_date >= ?2) AS reimburse_approved,
         (SELECT COALESCE(SUM(total_amount), 0) FROM bills
           WHERE kind = 'reimburse' AND paid_by_member_id = ?1 AND status = 'DONE' AND bill_date >= ?2) AS reimburse_paid,
         (SELECT AVG(julianday(s.paid_date) - julianday(COALESCE(substr(b.opened_at, 1, 10), b.bill_date))) FROM splits s JOIN bills b ON b.id = s.bill_id
           WHERE s.member_id = ?1 AND b.paid_by_member_id != ?1 AND s.paid_status = 'PAID' AND s.paid_date IS NOT NULL AND b.bill_date >= ?2) AS avg_days`,
    ).bind(memberId, from),
  ]);

  const taskRows = (tasks?.results ?? []) as Array<TaskFacts & { created_at: string }>;
  const m = ((money?.results ?? [])[0] ?? {}) as Record<string, number | null>;
  const months: ActivityMonth[] = recentMonths(6, new Date(nowMs)).map((month) => {
    const inMonth = events.filter((e) => e.starts_at.startsWith(month));
    const att = attendanceOf(memberId, inMonth);
    return {
      month,
      invited: att.invited,
      attended: att.present + att.late,
      tasksDone: taskRows.filter((t) => t.status === 'done' && t.done_at && vnDate(vnMs(t.done_at)).startsWith(month)).length,
    };
  });

  return {
    memberId: String(memberId),
    fullName: member.full_name,
    period,
    from,
    countsAttendance: counts,
    attendance: attendanceOf(memberId, events),
    meetings: attendanceOf(memberId, events, 'meeting'),
    tasks: taskStatsFor(taskRows, today, Number(((projects?.results ?? [])[0] as { n?: number } | undefined)?.n ?? 0)),
    money: {
      sharePaid: Number(m.share_paid ?? 0),
      owesNow: Number(m.owes_now ?? 0),
      frontedForOthers: Number(m.fronted ?? 0),
      reimburseApproved: Number(m.reimburse_approved ?? 0),
      reimbursePaid: Number(m.reimburse_paid ?? 0),
      avgDaysToPay: m.avg_days === null || m.avg_days === undefined ? null : Math.round(Number(m.avg_days) * 10) / 10,
    },
    months,
  };
}

/** Every current member, for the managers' table. */
export async function getClubActivity(env: Env, me: Me, periodRaw: unknown, nowMs = Date.now()): Promise<ClubActivityRow[]> {
  if (!seesOthers(me)) throw forbidden('club activity');
  return activityRows(env, periodRaw, null, nowMs);
}

/**
 * reports.team (Plan AL, decided 30/09/2026): the same table, for the members of
 * the caller's own Ban. The permission comes from a role like any other; the
 * team only narrows which rows are read.
 */
export async function getTeamActivity(env: Env, me: Me, periodRaw: unknown, nowMs = Date.now()): Promise<ClubActivityRow[]> {
  if (me.teamId === null) throw badRequest('Bạn chưa thuộc ban nào.');
  return activityRows(env, periodRaw, me.teamId, nowMs);
}

async function activityRows(env: Env, periodRaw: unknown, teamId: number | null, nowMs: number): Promise<ClubActivityRow[]> {
  const period = sanitizePeriod(periodRaw);
  const from = await periodStart(env, period, nowMs);
  const today = vnDate(nowMs);
  const exempt = await attendanceExemptIds(env.DB);
  const { events, expected, checkins } = await eventsSince(env, from, nowMs, exempt);

  const [members, tasks, projects, shares, owes] = await env.DB.batch<any>([
    env.DB.prepare(
      `SELECT m.id, m.full_name, g.name AS gen_name, tm.team_id FROM members m LEFT JOIN generations g ON g.id = m.gen_id
       LEFT JOIN team_members tm ON tm.member_id = m.id AND tm.left_at IS NULL
       WHERE m.active = 1 AND m.status = 'active' ${teamId === null ? '' : 'AND tm.team_id = ?'} ORDER BY m.full_name`,
    ).bind(...(teamId === null ? [] : [teamId])),
    env.DB.prepare(TASKS_SQL).bind(from, from),
    env.DB.prepare(
      'SELECT pm.member_id, COUNT(*) AS n FROM project_members pm JOIN projects p ON p.id = pm.project_id AND p.archived_at IS NULL GROUP BY pm.member_id',
    ),
    env.DB.prepare(
      `SELECT s.member_id, SUM(s.amount) AS total FROM splits s JOIN bills b ON b.id = s.bill_id
       WHERE b.paid_by_member_id != s.member_id AND b.status IN ('OPEN','DONE') AND s.paid_status = 'PAID' AND b.bill_date >= ?
       GROUP BY s.member_id`,
    ).bind(from),
    // What each owes right now, as on their own page (owes_now in getMemberActivity).
    env.DB.prepare(
      `SELECT s.member_id, SUM(s.amount) AS total, COUNT(*) AS n FROM splits s JOIN bills b ON b.id = s.bill_id
       WHERE s.paid_status != 'PAID' AND b.status IN ('OPEN','DONE') GROUP BY s.member_id`,
    ),
  ]);

  const owesBy = new Map(((owes?.results ?? []) as Array<{ member_id: number; total: number; n: number }>).map((r) => [r.member_id, r]));
  const tasksBy = new Map<number, TaskFacts[]>();
  for (const t of (tasks?.results ?? []) as Array<TaskFacts & { member_id: number }>) tasksBy.set(t.member_id, [...(tasksBy.get(t.member_id) ?? []), t]);
  const projectsBy = new Map(((projects?.results ?? []) as Array<{ member_id: number; n: number }>).map((r) => [r.member_id, r.n]));
  const sharesBy = new Map(((shares?.results ?? []) as Array<{ member_id: number; total: number }>).map((r) => [r.member_id, r.total]));

  return ((members?.results ?? []) as Array<{ id: number; full_name: string; gen_name: string | null; team_id: number | null }>).map((r) => ({
    memberId: String(r.id),
    fullName: r.full_name,
    genName: r.gen_name,
    teamId: r.team_id ?? null,
    countsAttendance: !exempt.has(r.id),
    attendance: exempt.has(r.id) ? empty() : attendanceFor(r.id, events, expected, checkins),
    meetings: exempt.has(r.id) ? empty() : attendanceFor(r.id, events, expected, checkins, 'meeting'),
    tasks: taskStatsFor(tasksBy.get(r.id) ?? [], today, projectsBy.get(r.id) ?? 0),
    sharePaid: Number(sharesBy.get(r.id) ?? 0),
    owesNow: Number(owesBy.get(r.id)?.total ?? 0),
    owesCount: Number(owesBy.get(r.id)?.n ?? 0),
  }));
}

/**
 * Where the period before this one starts: the previous gen for 'gen', as many days before for
 * '3m' and '6m', none for 'all'.
 */
async function previousStart(env: Env, period: ActivityPeriod, from: string): Promise<string | null> {
  if (period === 'all') return null;
  if (period !== 'gen') return new Date(Date.parse(`${from}T00:00:00Z`) - (period === '3m' ? 91 : 182) * 86_400_000).toISOString().slice(0, 10);
  const prev = await env.DB
    .prepare("SELECT started_at FROM generations WHERE status != 'current' AND substr(started_at, 1, 10) < ? ORDER BY started_at DESC LIMIT 1")
    .bind(from)
    .first<{ started_at: string }>();
  return prev?.started_at?.slice(0, 10) ?? null;
}

/**
 * The figures above the club table (Plan BF): meetings held in the period and attendance in the
 * period before, over the same people as the table: the club, one Ban ('none': no Ban), or, for
 * reports.team alone, one's own Ban whatever is asked.
 */
export async function getActivityOverview(env: Env, me: Me, periodRaw: unknown, teamRaw: unknown, nowMs = Date.now()): Promise<ActivityOverview> {
  let team: number | 'none' | null;
  if (seesOthers(me)) team = teamRaw === 'none' ? 'none' : Number(teamRaw) > 0 ? Number(teamRaw) : null;
  else if (can(me, 'reports.team') && me.teamId !== null) team = me.teamId;
  else throw forbidden('club activity');

  const period = sanitizePeriod(periodRaw);
  const from = await periodStart(env, period, nowMs);
  const prevFrom = await previousStart(env, period, from);
  const exempt = await attendanceExemptIds(env.DB);
  const [{ events, expected, checkins }, members, gen] = await Promise.all([
    eventsSince(env, prevFrom ?? from, nowMs, exempt),
    env.DB.prepare(
      `SELECT m.id FROM members m LEFT JOIN team_members tm ON tm.member_id = m.id AND tm.left_at IS NULL
       WHERE m.active = 1 AND m.status = 'active' ${team === null ? '' : team === 'none' ? 'AND tm.team_id IS NULL' : 'AND tm.team_id = ?'}`,
    ).bind(...(typeof team === 'number' ? [team] : [])).all<{ id: number }>(),
    env.DB.prepare("SELECT name FROM generations WHERE status = 'current'").first<{ name: string }>(),
  ]);
  const inPeriod = events.filter((e) => e.starts_at.slice(0, 10) >= from);
  const before = events.filter((e) => e.starts_at.slice(0, 10) < from);
  let invited = 0;
  let came = 0;
  for (const m of members.results) {
    if (exempt.has(m.id)) continue;
    const a = attendanceFor(m.id, before, expected, checkins);
    invited += a.invited;
    came += a.present + a.late;
  }
  return {
    from,
    genName: period === 'gen' ? (gen?.name ?? null) : null,
    meetingsHeld: inPeriod.filter((e) => e.kind === 'meeting').length,
    previousRate: prevFrom !== null && invited > 0 ? came / invited : null,
  };
}
