import type {
  AttendanceRow, Audience, CheckInResult, ClubEvent, EventDetail, EventKind, Me, MyAttendanceRow, MyCalendar, MyUpcoming, Ok, PresentState,
} from '@hbac/contract';
import { isCalendarMonth, vnDate, vnIso, vnStamp, vnTime } from '@hbac/contract';
import {
  addInvitees, deleteCheckin, deleteEventRow, eventsToSnapshot, getEventRow, insertCheckin, insertEvent, type ProjectWrite, listCheckins, listCheckinsOf,
  listCalendarEvents, listEventRows, listInvitedEventsOf, listInvitees, memberDirectory, setPresentation, updateEventRow, type EventRow, type EventWrite,
} from '../db/events';
import { logEvent } from '../db/log';
import { listMyDueTasks, listMyTasksDueBetween } from '../db/tasks';
import { resolveAudience } from '../db/notification-delivery';
import { listRoleSummaries } from '../db/roles';
import { attendanceExemptIds, listTeams } from '../db/teams';
import type { Env } from '../env';
import { badRequest, notFound } from '../lib/errors';
import { signLiveTicket } from '../lib/crypto';
import { liveEnabled, pushLive } from '../live/push';
import { NO_ATTENDANCE_MESSAGE, attendanceStatus, codeIsLive, inAudience, newPresentCode, sanitizeEvent, withoutExempt } from './checkin';
import { attendanceSet, eventCancelled, eventChanged, eventCreated } from './events';
import { audienceLabel } from './inbox';
import { checkTeamLead, idList } from './team-lead';
import { checkProjectToLink, eventProjectDraft, refreshBoards } from './tasks';

/**
 * Events and QR check-in (Plan J). The rules are in checkin.ts; this file
 * reads, decides with them, and writes.
 */

const iso = (utc: string) => vnIso(utc);

function toEvent(r: EventRow, roles: Array<{ id: number; name: string }>, teams: Array<{ id: number; name: string }>, invited: number): ClubEvent {
  const audience = JSON.parse(r.audience) as Audience;
  return {
    id: r.id,
    publicId: r.public_id,
    title: r.title,
    kind: r.kind,
    location: r.location,
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    lateMinutes: r.late_minutes,
    audience,
    teamId: r.team_id,
    partnerTeamIds: idList(r.partner_team_ids),
    audienceLabel: audienceLabel(audience, roles, teams),
    checkedInCount: r.checked_in_count,
    invitedCount: invited,
    live: r.present_code !== null,
    createdByName: r.created_by_name,
    projectId: r.project_id,
    projectPublicId: r.project_public_id,
    projectName: r.project_name,
  };
}

async function mustGet(env: Env, id: number): Promise<EventRow> {
  const row = await getEventRow(env.DB, id);
  if (!row) throw notFound('Không tìm thấy sự kiện.');
  return row;
}

/**
 * Who is expected at an event by an audience: those it reaches without the Ban left out of attendance (Plan DI C).
 * Mail and notices about the event keep `resolveAudience`: advisors are told like everyone.
 */
export async function attendanceExpected(db: D1Database, audience: Audience): Promise<number[]> {
  const [ids, exempt] = await Promise.all([resolveAudience(db, audience), attendanceExemptIds(db)]);
  return withoutExempt(ids, exempt);
}

/** How many each audience reaches, each different audience resolved once (most events share "Cả CLB"). */
async function reach(env: Env, rows: EventRow[]): Promise<Map<string, number>> {
  const audiences = [...new Set(rows.filter((r) => !r.invitees_taken_at).map((r) => r.audience))];
  const counts = await Promise.all(audiences.map(async (a) => [a, (await attendanceExpected(env.DB, JSON.parse(a) as Audience)).length] as const));
  return new Map(counts);
}

/** Invited: the list taken at the start once it is taken (Plan U), today's audience before. */
const invitedOf = (r: EventRow, byAudience: Map<string, number>) => (r.invitees_taken_at ? r.invitee_count : byAudience.get(r.audience) ?? 0);

/** Has the event started (Vietnam wall clock against now)? */
const started = (r: EventRow, nowMs = Date.now()) => vnTime(r.starts_at) <= nowMs;

/**
 * Who is expected at an event (Plan U, part 1). Until it starts, its audience as it is now; from its start (or its
 * first check-in), the list taken then, so a member who changes Ban or leaves later does not move its rates. Taking
 * it is idempotent: a second read, the hourly job and a check-in all find it already there.
 */
export async function expectedAt(env: Env, row: EventRow, nowMs = Date.now(), takeNow = false): Promise<number[]> {
  if (row.invitees_taken_at) return listInvitees(env.DB, row.id);
  const expected = await attendanceExpected(env.DB, JSON.parse(row.audience) as Audience);
  if (takeNow || started(row, nowMs)) await addInvitees(env.DB, row.id, expected);
  return expected;
}

/** The hourly job (Plan U): takes the list of every event that has started without one. Returns how many. */
export async function snapshotStartedEvents(env: Env, nowMs = Date.now()): Promise<number> {
  const rows = await eventsToSnapshot(env.DB, vnStamp(nowMs).slice(0, 16).replace(' ', 'T'));
  for (const r of rows) await expectedAt(env, r, nowMs, true);
  return rows.length;
}

export async function listEvents(env: Env): Promise<ClubEvent[]> {
  const [rows, roles, teams] = await Promise.all([listEventRows(env.DB), listRoleSummaries(env.DB), listTeams(env.DB)]);
  const invited = await reach(env, rows);
  return rows.map((r) => toEvent(r, roles, teams, invitedOf(r, invited)));
}

async function one(env: Env, id: number): Promise<ClubEvent> {
  const [row, roles, teams] = await Promise.all([mustGet(env, id), listRoleSummaries(env.DB), listTeams(env.DB)]);
  const invited = await reach(env, [row]);
  return toEvent(row, roles, teams, invitedOf(row, invited));
}

const toWrite = (input: ReturnType<typeof sanitizeEvent>): EventWrite => ({
  ...input,
  endsAt: input.endsAt ?? null,
  teamId: input.teamId ?? null,
  partnerTeamIds: input.partnerTeamIds ?? [],
});

/**
 * What the form asked of the event's project (Plan DI D), checked again here: left out means untouched; link and new
 * are decided by the same rules as the project's own screens. `eventId` is null while the event is being created.
 */
async function projectWrite(env: Env, me: Me, raw: unknown, input: EventWrite, eventId: number | null): Promise<ProjectWrite> {
  const choice = (raw as { project?: { mode?: unknown; projectId?: unknown } } | null)?.project;
  if (choice === undefined || choice === null) return { mode: 'keep' };
  if (choice.mode === 'none') return { mode: 'none' };
  if (choice.mode === 'link') return (await checkProjectToLink(env, me, choice.projectId, eventId)) ? { mode: 'link', projectId: Number(choice.projectId) } : { mode: 'keep' };
  if (choice.mode === 'new') return { mode: 'new', project: await eventProjectDraft(env, me, input), createdBy: Number(me.memberId) };
  throw badRequest('Cách gắn dự án không hợp lệ.');
}

export async function createEvent(env: Env, me: Me, raw: unknown): Promise<ClubEvent> {
  const input = toWrite(sanitizeEvent(raw));
  await checkTeamLead(env.DB, input);
  const project = await projectWrite(env, me, raw, input, null);
  const id = await insertEvent(env.DB, { ...input, createdBy: Number(me.memberId) }, project);
  if (project.mode !== 'keep' && project.mode !== 'none') refreshBoards(env);
  await logEvent(env.DB, 'INFO', 'CREATE_EVENT', `"${input.title}" ${input.startsAt}`, me.fullName);
  // Plan CN 2: the people invited hear of it (after the commit, never failing the create).
  await eventCreated(env, { title: input.title, startsAt: input.startsAt, location: input.location ?? null, audience: input.audience }, await invitedNow(env, input.audience), me.memberId);
  return one(env, id);
}

export async function updateEvent(env: Env, me: Me, id: number, raw: unknown): Promise<ClubEvent> {
  const input = toWrite(sanitizeEvent(raw));
  const before = await mustGet(env, id);
  await checkTeamLead(env.DB, input, { teamId: before.team_id, partnerTeamIds: idList(before.partner_team_ids) });
  const audienceChanged = before.audience !== JSON.stringify(input.audience);
  const project = await projectWrite(env, me, raw, input, id);
  if (!(await updateEventRow(env.DB, id, input, audienceChanged, project))) throw notFound('Không tìm thấy sự kiện.');
  if (project.mode !== 'keep') refreshBoards(env);
  await logEvent(env.DB, 'INFO', 'UPDATE_EVENT', `#${id} "${input.title}"`, me.fullName);
  if (before.starts_at !== input.startsAt || (before.location ?? '') !== (input.location ?? '')) {
    await eventChanged(env, { title: input.title, startsAt: input.startsAt, location: input.location ?? null, audience: input.audience }, await invitedNow(env, input.audience), me.memberId);
  }
  return one(env, id);
}

/** Who an event reaches by an audience now (alumni are never in one). A failure here must not fail the write. */
async function invitedNow(env: Env, audience: Audience): Promise<number[]> {
  try {
    return await resolveAudience(env.DB, audience);
  } catch {
    return [];
  }
}

export async function deleteEvent(env: Env, me: Me, id: number): Promise<Ok> {
  // Read before the delete: afterwards neither the row nor its list is there.
  const before = await getEventRow(env.DB, id);
  const invited = before ? (before.invitees_taken_at ? await listInvitees(env.DB, id) : await invitedNow(env, JSON.parse(before.audience) as Audience)) : [];
  const row = await deleteEventRow(env.DB, id, Number(me.memberId));
  if (!row) throw notFound('Không tìm thấy sự kiện.');
  await logEvent(env.DB, 'INFO', 'DELETE_EVENT', `"${row.title}"`, me.fullName);
  if (before) await eventCancelled(env, { title: before.title, startsAt: before.starts_at, location: before.location, audience: JSON.parse(before.audience) as Audience }, invited, me.memberId);
  return { success: true };
}

/** The report: everyone expected, plus anyone checked in who has since left the audience. */
export async function getEvent(env: Env, id: number): Promise<EventDetail> {
  const [row, roles, teams] = await Promise.all([mustGet(env, id), listRoleSummaries(env.DB), listTeams(env.DB)]);
  const [expected, checkins, people, liveOn] = await Promise.all([
    expectedAt(env, row),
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
    expectedAt(env, row, now),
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
  if ((await attendanceExemptIds(env.DB)).has(memberId)) throw badRequest(NO_ATTENDANCE_MESSAGE);
  const audience = JSON.parse(row.audience) as Audience;
  const invited = await expectedAt(env, row, Date.now(), true);
  if (!invited.includes(memberId)) {
    if (!inAudience(audience, { id: memberId, status: me.status, active: me.active, roleIds: me.roles.map((r) => r.id), teamId: me.teamId })) {
      throw badRequest('Bạn không thuộc danh sách tham dự sự kiện này.');
    }
    // In the audience now but not when the list was taken (joined a Ban since): invited after all.
    await addInvitees(env.DB, id, [memberId]);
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
    if ((await attendanceExemptIds(env.DB)).has(memberId)) throw badRequest(NO_ATTENDANCE_MESSAGE);
    const expected = await expectedAt(env, row, Date.now(), true);
    if (!expected.includes(memberId)) {
      const now = await attendanceExpected(env.DB, JSON.parse(row.audience) as Audience);
      if (!now.includes(memberId)) throw badRequest('Người này không thuộc danh sách tham dự.');
      await addInvitees(env.DB, id, [memberId]);
    }
    const fresh = await insertCheckin(env.DB, id, memberId, 'manual', Number(me.memberId));
    await logEvent(env.DB, 'INFO', 'CHECKIN_MANUAL', `#${id} member ${memberId}`, me.fullName);
    if (fresh) {
      await pushCheckin(env, id, memberId, row);
      await attendanceSet(env, { title: row.title, startsAt: row.starts_at, location: row.location }, memberId, true, me.memberId);
    }
  } else {
    const had = await env.DB.prepare('SELECT 1 FROM event_checkins WHERE event_id = ? AND member_id = ?').bind(id, memberId).first();
    await deleteCheckin(env.DB, id, memberId, Number(me.memberId));
    await logEvent(env.DB, 'INFO', 'CHECKIN_UNDO', `#${id} member ${memberId}`, me.fullName);
    pushLive(env, id, { type: 'undo', memberId: String(memberId) });
    if (had) await attendanceSet(env, { title: row.title, startsAt: row.starts_at, location: row.location }, memberId, false, me.memberId);
  }
  return { success: true };
}

/** A member's own history: events they are expected at, and any they checked in to. */
export async function getMyAttendance(env: Env, me: Me): Promise<MyAttendanceRow[]> {
  const memberId = Number(me.memberId);
  // A Ban left out of attendance has no history to show (Plan DI C).
  if ((await attendanceExemptIds(env.DB)).has(memberId)) return [];
  const [events, mine, invited] = await Promise.all([listEventRows(env.DB), listCheckinsOf(env.DB, memberId), listInvitedEventsOf(env.DB, memberId)]);
  const checkedAt = new Map(mine.map((c) => [c.event_id, Date.parse(iso(c.checked_in_at))]));
  const self = { id: memberId, status: me.status, active: me.active, roleIds: me.roles.map((r) => r.id), teamId: me.teamId };
  return events
    // Once an event's list is taken, it says who was expected (Plan U); before, its audience as it is now.
    .filter((e) => checkedAt.has(e.id) || (e.invitees_taken_at ? invited.has(e.id) : inAudience(JSON.parse(e.audience) as Audience, self)))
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
    tasks: tasks.map((t) => ({ taskId: t.id, publicId: t.public_id, title: t.title, projectName: t.project_name, dueDate: t.due_date })),
  };
}

/** The caller's own events and task deadlines in one month (Plan DI E). */
export async function getMyCalendar(env: Env, me: Me, month: string): Promise<MyCalendar> {
  if (!isCalendarMonth(month)) throw badRequest('Tháng không hợp lệ.');
  const memberId = Number(me.memberId);
  const self = { id: memberId, status: me.status, active: me.active, roleIds: me.roles.map((r) => r.id), teamId: me.teamId };
  const [events, tasks] = await Promise.all([listCalendarEvents(env.DB, month), listMyTasksDueBetween(env.DB, memberId, `${month}-01`, `${month}-31`)]);
  return {
    month,
    events: events
      .filter((e) => e.starts_at.slice(0, 7) === month && inAudience(JSON.parse(e.audience) as Audience, self))
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
      .map((e) => ({ eventId: e.id, title: e.title, startsAt: e.starts_at, kind: e.kind as EventKind, location: e.location })),
    tasks: tasks.map((t) => ({ taskId: t.id, publicId: t.public_id, title: t.title, dueDate: t.due_date })),
  };
}
