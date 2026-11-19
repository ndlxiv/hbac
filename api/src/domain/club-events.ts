import type {
  AttendanceRow, Audience, CheckInResult, ClubEvent, EventDetail, EventKind, Me, MyAttendanceRow, MyUpcoming, Ok, PresentState,
} from '@hbac/contract';
import { vnDate, vnIso, vnStamp } from '@hbac/contract';
import {
  deleteCheckin, deleteEventRow, getEventRow, insertCheckin, insertEvent, listCheckins, listCheckinsOf, listEventRows,
  memberDirectory, setPresentation, updateEventRow, type EventRow,
} from '../db/events';
import { logEvent } from '../db/log';
import { listMyDueTasks } from '../db/tasks';
import { resolveAudience } from '../db/notification-delivery';
import { listRoleSummaries } from '../db/roles';
import { listTeams } from '../db/teams';
import type { Env } from '../env';
import { badRequest, notFound } from '../lib/errors';
import { signLiveTicket } from '../lib/crypto';
import { liveEnabled, pushLive } from '../live/push';
import { attendanceStatus, codeIsLive, inAudience, newPresentCode, sanitizeEvent } from './checkin';
import { audienceLabel } from './inbox';

/**
 * Events and QR check-in (Plan J). The rules are in checkin.ts; this file
 * reads, decides with them, and writes.
 */

const iso = (utc: string) => vnIso(utc);

function toEvent(r: EventRow, roles: Array<{ id: number; name: string }>, teams: Array<{ id: number; name: string }>, invited: number): ClubEvent {
  const audience = JSON.parse(r.audience) as Audience;
  return {
    id: r.id,
    title: r.title,
    kind: r.kind,
    location: r.location,
    startsAt: r.starts_at,
    lateMinutes: r.late_minutes,
    audience,
    audienceLabel: audienceLabel(audience, roles, teams),
    checkedInCount: r.checked_in_count,
    invitedCount: invited,
    live: r.present_code !== null,
    createdByName: r.created_by_name,
  };
}

async function mustGet(env: Env, id: number): Promise<EventRow> {
  const row = await getEventRow(env.DB, id);
  if (!row) throw notFound('Không tìm thấy sự kiện.');
  return row;
}

/** How many each audience reaches, each different audience resolved once (most events share "Cả CLB"). */
async function reach(env: Env, rows: EventRow[]): Promise<Map<string, number>> {
  const audiences = [...new Set(rows.map((r) => r.audience))];
  const counts = await Promise.all(audiences.map(async (a) => [a, (await resolveAudience(env.DB, JSON.parse(a) as Audience)).length] as const));
  return new Map(counts);
}

export async function listEvents(env: Env): Promise<ClubEvent[]> {
  const [rows, roles, teams] = await Promise.all([listEventRows(env.DB), listRoleSummaries(env.DB), listTeams(env.DB)]);
  const invited = await reach(env, rows);
  return rows.map((r) => toEvent(r, roles, teams, invited.get(r.audience) ?? 0));
}

async function one(env: Env, id: number): Promise<ClubEvent> {
  const [row, roles, teams] = await Promise.all([mustGet(env, id), listRoleSummaries(env.DB), listTeams(env.DB)]);
  const invited = await reach(env, [row]);
  return toEvent(row, roles, teams, invited.get(row.audience) ?? 0);
}

export async function createEvent(env: Env, me: Me, raw: unknown): Promise<ClubEvent> {
  const input = sanitizeEvent(raw);
  const id = await insertEvent(env.DB, { ...input, createdBy: Number(me.memberId) });
  await logEvent(env.DB, 'INFO', 'CREATE_EVENT', `"${input.title}" ${input.startsAt}`, me.fullName);
  return one(env, id);
}

export async function updateEvent(env: Env, me: Me, id: number, raw: unknown): Promise<ClubEvent> {
  const input = sanitizeEvent(raw);
  if (!(await updateEventRow(env.DB, id, input))) throw notFound('Không tìm thấy sự kiện.');
  await logEvent(env.DB, 'INFO', 'UPDATE_EVENT', `#${id} "${input.title}"`, me.fullName);
  return one(env, id);
}

export async function deleteEvent(env: Env, me: Me, id: number): Promise<Ok> {
  const row = await deleteEventRow(env.DB, id);
  if (!row) throw notFound('Không tìm thấy sự kiện.');
  await logEvent(env.DB, 'INFO', 'DELETE_EVENT', `"${row.title}"`, me.fullName);
  return { success: true };
}

/** The report: everyone expected, plus anyone checked in who has since left the audience. */
export async function getEvent(env: Env, id: number): Promise<EventDetail> {
  const [row, roles, teams] = await Promise.all([mustGet(env, id), listRoleSummaries(env.DB), listTeams(env.DB)]);
  const audience = JSON.parse(row.audience) as Audience;
  const [expected, checkins, people, liveOn] = await Promise.all([
    resolveAudience(env.DB, audience),
    listCheckins(env.DB, id),
    memberDirectory(env.DB),
    liveEnabled(env),
  ]);
  const event = toEvent(row, roles, teams, expected.length);
  const byMember = new Map(checkins.map((c) => [c.member_id, c]));
  const ids = [...new Set([...expected, ...checkins.map((c) => c.member_id)])];
  const rows: AttendanceRow[] = ids.map((mid) => {
    const c = byMember.get(mid);
    const at = c ? iso(c.checked_in_at) : null;
    const who = people.get(mid);
    return {
      memberId: String(mid),
      fullName: who?.fullName ?? c?.full_name ?? `#${mid}`,
      genName: who?.genName ?? null,
      status: attendanceStatus(at ? Date.parse(at) : null, event.startsAt, event.lateMinutes),
      checkedInAt: at,
      method: c?.method ?? null,
    };
  });
  const order = { late: 1, present: 0, absent: 2 } as const;
  rows.sort((a, b) => order[a.status] - order[b.status] || a.fullName.localeCompare(b.fullName, 'vi'));
  // The report listens to the same channel as the projector (Plan AE 4.2); events.manage, like presentEvent.
  return { event, rows, liveTicket: liveOn ? await signLiveTicket(env.AUTH_SECRET, id, Date.now()) : null };
}

/**
 * The presentation screen's keep-alive. live=true opens it (a new code) or
 * keeps it (same code, fresh timestamp) and returns what the screen shows;
 * live=false closes it, and the code stops working at once.
 */
export async function presentEvent(env: Env, id: number, live: boolean): Promise<PresentState> {
  const row = await mustGet(env, id);
  const now = Date.now();
  if (!live) {
    await setPresentation(env.DB, id, null, null);
    // Another screen of this event may still be up: it fetches its new code now, not at its next keep-alive.
    pushLive(env, id, { type: 'refresh' });
    return { code: null, checkedInCount: row.checked_in_count, expectedCount: 0, recent: [], liveTicket: null };
  }
  // Open until closed: a screen reopened (or a second one) shows the same code.
  const code = row.present_code ?? newPresentCode();
  await setPresentation(env.DB, id, code, now);
  const [expected, recent, liveOn] = await Promise.all([
    resolveAudience(env.DB, JSON.parse(row.audience) as Audience),
    // The whole list for the screen's right-hand column; 200 covers any club event.
    listCheckins(env.DB, id, 200),
    liveEnabled(env),
  ]);
  return {
    code,
    checkedInCount: row.checked_in_count,
    expectedCount: expected.length,
    recent: recent.map((c) => presentLine(c.member_id, c.full_name, c.checked_in_at, row)),
    // A fresh ticket with every keep-alive, so a reconnect always has a valid one.
    liveTicket: liveOn ? await signLiveTicket(env.AUTH_SECRET, id, now) : null,
  };
}

/** One line of the screen's list, the same whether it comes with the keep-alive or is pushed. */
function presentLine(memberId: number, fullName: string, checkedInAt: string, row: { starts_at: string; late_minutes: number }) {
  return {
    memberId: String(memberId),
    fullName,
    checkedInAt: iso(checkedInAt),
    late: attendanceStatus(Date.parse(iso(checkedInAt)), row.starts_at, row.late_minutes) === 'late',
  };
}

/** Pushes a new check-in to the event's presentation screens (Plan T); never delays or fails the check-in. */
async function pushCheckin(env: Env, eventId: number, memberId: number, row: { starts_at: string; late_minutes: number }) {
  const mine = (await listCheckinsOf(env.DB, memberId)).find((c) => c.event_id === eventId);
  if (mine) pushLive(env, eventId, { type: 'checkin', ...presentLine(memberId, mine.full_name, mine.checked_in_at, row) });
}

export async function checkIn(env: Env, me: Me, id: number, code: unknown): Promise<CheckInResult> {
  const row = await mustGet(env, id);
  if (!codeIsLive(String(code ?? ''), row.present_code)) {
    throw badRequest('Mã điểm danh đã hết hiệu lực. Quét lại mã đang chiếu trên màn hình.');
  }
  const memberId = Number(me.memberId);
  // Rules of this event, not permissions: a 400 keeps the exact reason on the member's screen
  // (the UI turns any 403 into a generic 'not allowed').
  if (me.status !== 'active') throw badRequest('Cựu thành viên không điểm danh được.');
  const audience = JSON.parse(row.audience) as Audience;
  if (!inAudience(audience, { id: memberId, status: me.status, active: me.active, roleIds: me.roles.map((r) => r.id), teamId: me.teamId })) {
    throw badRequest('Bạn không thuộc danh sách tham dự sự kiện này.');
  }
  const fresh = await insertCheckin(env.DB, id, memberId, 'qr', null);
  const mine = (await listCheckinsOf(env.DB, memberId)).find((c) => c.event_id === id);
  const at = mine ? iso(mine.checked_in_at) : vnIso(vnStamp());
  // Straight to the projector (Plan T). A second scan changes nothing on it.
  if (fresh && mine) pushLive(env, id, { type: 'checkin', ...presentLine(memberId, mine.full_name, mine.checked_in_at, row) });
  return {
    eventTitle: row.title,
    checkedInAt: at,
    late: attendanceStatus(Date.parse(at), row.starts_at, row.late_minutes) === 'late',
    startsAt: row.starts_at,
    lateMinutes: row.late_minutes,
    already: !fresh,
  };
}

/** Check someone in by hand, or undo a check-in. Only people in the audience can be added. */
export async function setAttendance(env: Env, me: Me, id: number, memberIdRaw: unknown, present: unknown): Promise<Ok> {
  const row = await mustGet(env, id);
  const memberId = Number(memberIdRaw);
  if (!Number.isInteger(memberId) || memberId <= 0) throw badRequest('Thành viên không hợp lệ.');
  if (present === true) {
    const expected = await resolveAudience(env.DB, JSON.parse(row.audience) as Audience);
    if (!expected.includes(memberId)) throw badRequest('Người này không thuộc danh sách tham dự.');
    const fresh = await insertCheckin(env.DB, id, memberId, 'manual', Number(me.memberId));
    await logEvent(env.DB, 'INFO', 'CHECKIN_MANUAL', `#${id} member ${memberId}`, me.fullName);
    if (fresh) await pushCheckin(env, id, memberId, row);
  } else {
    await deleteCheckin(env.DB, id, memberId);
    await logEvent(env.DB, 'INFO', 'CHECKIN_UNDO', `#${id} member ${memberId}`, me.fullName);
    pushLive(env, id, { type: 'undo', memberId: String(memberId) });
  }
  return { success: true };
}

/** A member's own history: events they are expected at, and any they checked in to. */
export async function getMyAttendance(env: Env, me: Me): Promise<MyAttendanceRow[]> {
  const memberId = Number(me.memberId);
  const [events, mine] = await Promise.all([listEventRows(env.DB), listCheckinsOf(env.DB, memberId)]);
  const checkedAt = new Map(mine.map((c) => [c.event_id, Date.parse(iso(c.checked_in_at))]));
  const self = { id: memberId, status: me.status, active: me.active, roleIds: me.roles.map((r) => r.id), teamId: me.teamId };
  return events
    .filter((e) => checkedAt.has(e.id) || inAudience(JSON.parse(e.audience) as Audience, self))
    .map((e) => ({
      eventId: e.id,
      title: e.title,
      startsAt: e.starts_at,
      status: attendanceStatus(checkedAt.get(e.id) ?? null, e.starts_at, e.late_minutes),
    }));
}

/**
 * What is coming for the caller (Plan BF): their next three events (expected at, starting today or
 * later) and their three unfinished tasks with the nearest deadlines. Their own only.
 */
export async function getMyUpcoming(env: Env, me: Me, nowMs = Date.now()): Promise<MyUpcoming> {
  const memberId = Number(me.memberId);
  const today = vnDate(nowMs);
  const self = { id: memberId, status: me.status, active: me.active, roleIds: me.roles.map((r) => r.id), teamId: me.teamId };
  const [events, tasks] = await Promise.all([listEventRows(env.DB), listMyDueTasks(env.DB, memberId)]);
  return {
    events: events
      .filter((e) => e.starts_at.slice(0, 10) >= today && inAudience(JSON.parse(e.audience) as Audience, self))
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
      .slice(0, 3)
      .map((e) => ({ eventId: e.id, title: e.title, startsAt: e.starts_at, location: e.location, kind: e.kind as EventKind })),
    tasks: tasks.map((t) => ({ taskId: t.id, title: t.title, projectName: t.project_name, dueDate: t.due_date })),
  };
}
