import { archiveStatement, batchKeepingCopy } from './archive';
import type { Audience, ProjectInput } from '@hbac/contract';
import { eventProjectStatements, NEW_EVENT_ID, projectInserts } from './tasks';

/** Events and their check-ins: the only place their SQL lives. */

export interface EventRow {
  id: number;
  public_id: string;
  title: string;
  kind: 'meeting' | 'event' | 'other';
  location: string;
  starts_at: string;
  late_minutes: number;
  audience: string;
  present_code: string | null;
  present_seen_ms: number | null;
  created_by_name: string;
  checked_in_count: number;
  ends_at: string | null;
  team_id: number | null;
  /** "3,5" (GROUP_CONCAT), or null. */
  partner_team_ids: string | null;
  /** Set once the list of who was invited has been taken (Plan U). */
  invitees_taken_at: string | null;
  invitee_count: number;
  remind_by_mail: number;
  /** The project linked to it (Plan DI D). */
  project_id: number | null;
  project_public_id: string | null;
  project_name: string | null;
}

const SELECT_EVENT = `
  SELECT e.id, e.public_id, e.title, e.kind, e.location, e.starts_at, e.late_minutes, e.audience, e.present_code, e.present_seen_ms,
         m.full_name AS created_by_name,
         (SELECT COUNT(*) FROM event_checkins c WHERE c.event_id = e.id) AS checked_in_count,
         e.ends_at, e.team_id, e.invitees_taken_at, e.remind_by_mail,
         (SELECT group_concat(pt.team_id) FROM event_partner_teams pt WHERE pt.event_id = e.id) AS partner_team_ids,
         (SELECT COUNT(*) FROM event_invitees i WHERE i.event_id = e.id) AS invitee_count,
         pr.id AS project_id, pr.public_id AS project_public_id, pr.name AS project_name
  FROM events e JOIN members m ON m.id = e.created_by LEFT JOIN projects pr ON pr.event_id = e.id`;

/** Latest start first. */
export async function listEventRows(db: D1Database, limit = 100): Promise<EventRow[]> {
  const { results } = await db.prepare(`${SELECT_EVENT} ORDER BY e.starts_at DESC, e.id DESC LIMIT ?`).bind(limit).all<EventRow>();
  return results;
}

/** Only calendar fields, bounded by stored wall-clock time so the starts_at index can be used. */
export async function listCalendarEvents(db: D1Database, month: string) {
  const { results } = await db.prepare(`
    SELECT id, title, kind, location, starts_at, audience
      FROM events WHERE starts_at >= ? AND starts_at < ?
      ORDER BY starts_at, id
  `).bind(`${month}-01`, `${month}-32`).all<Pick<EventRow, 'id' | 'title' | 'kind' | 'location' | 'starts_at' | 'audience'>>();
  return results;
}

export async function getEventRow(db: D1Database, id: number): Promise<EventRow | null> {
  return db.prepare(`${SELECT_EVENT} WHERE e.id = ?`).bind(id).first<EventRow>();
}

export interface EventWrite {
  title: string; kind: string; location: string; startsAt: string; lateMinutes: number; audience: Audience;
  endsAt: string | null; teamId: number | null; partnerTeamIds: number[]; remindByMail: boolean;
}

const partnerInserts = (db: D1Database, eventId: number | string, ids: number[]) =>
  ids.length === 0 ? [] : [db.prepare(`INSERT INTO event_partner_teams (event_id, team_id) VALUES ${ids.map(() => `(${eventId}, ?)`).join(', ')}`).bind(...ids)];

/** What a write does to the event's project (Plan DI D): leave it, free it, tie an existing one, or make a new one. */
export type ProjectWrite =
  | { mode: 'keep' }
  | { mode: 'none' }
  | { mode: 'link'; projectId: number }
  | { mode: 'new'; project: ProjectInput; createdBy: number };

export async function insertEvent(db: D1Database, e: EventWrite & { createdBy: number }, project: ProjectWrite = { mode: 'keep' }): Promise<number> {
  const NEW_ID = NEW_EVENT_ID;
  const res = await db.batch([
    db
      .prepare('INSERT INTO events (title, kind, location, starts_at, late_minutes, audience, created_by, ends_at, team_id, remind_by_mail) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(e.title, e.kind, e.location, e.startsAt, e.lateMinutes, JSON.stringify(e.audience), e.createdBy, e.endsAt, e.teamId, e.remindByMail ? 1 : 0),
    ...partnerInserts(db, NEW_ID, e.partnerTeamIds),
    ...(project.mode === 'link' ? eventProjectStatements(db, NEW_ID, { projectId: project.projectId, free: false }) : []),
    ...(project.mode === 'new' ? projectInserts(db, project.project, project.createdBy, NEW_EVENT_ID) : []),
  ]);
  return Number(res[0]?.meta.last_row_id);
}

/**
 * Writes an edit. A new audience lets go of the list of who was invited, so the next read takes it again from the
 * audience as it now is (an organiser fixing the audience after the start fixes the rates too).
 */
export async function updateEventRow(db: D1Database, id: number, e: EventWrite, audienceChanged = false, project: ProjectWrite = { mode: 'keep' }): Promise<boolean> {
  const res = await db.batch([
    db
      .prepare('UPDATE events SET title = ?, kind = ?, location = ?, starts_at = ?, late_minutes = ?, audience = ?, ends_at = ?, team_id = ?, remind_by_mail = ? WHERE id = ?')
      .bind(e.title, e.kind, e.location, e.startsAt, e.lateMinutes, JSON.stringify(e.audience), e.endsAt, e.teamId, e.remindByMail ? 1 : 0, id),
    db.prepare('DELETE FROM event_partner_teams WHERE event_id = ?').bind(id),
    ...partnerInserts(db, id, e.partnerTeamIds),
    ...(audienceChanged
      ? [db.prepare('DELETE FROM event_invitees WHERE event_id = ?').bind(id), db.prepare('UPDATE events SET invitees_taken_at = NULL WHERE id = ?').bind(id)]
      : []),
    ...(project.mode === 'none' ? eventProjectStatements(db, id, { projectId: null, free: true }) : []),
    ...(project.mode === 'link' ? eventProjectStatements(db, id, { projectId: project.projectId, free: true }) : []),
    ...(project.mode === 'new' ? [...eventProjectStatements(db, id, { projectId: null, free: true }), ...projectInserts(db, project.project, project.createdBy, id)] : []),
  ]);
  return (res[0]?.meta.changes ?? 0) > 0;
}

/** The events a member was on the taken list of (Plan U). */
export async function listInvitedEventsOf(db: D1Database, memberId: number): Promise<Set<number>> {
  const { results } = await db.prepare('SELECT event_id FROM event_invitees WHERE member_id = ?').bind(memberId).all<{ event_id: number }>();
  return new Set(results.map((r) => r.event_id));
}

/** Who was invited, as taken (Plan U). */
export async function listInvitees(db: D1Database, eventId: number): Promise<number[]> {
  const { results } = await db.prepare('SELECT member_id FROM event_invitees WHERE event_id = ?').bind(eventId).all<{ member_id: number }>();
  return results.map((r) => r.member_id);
}

/**
 * Keeps who was invited (Plan U): `memberIds` are added (never removed), and the time it was first taken is set once.
 * Multi-row inserts, 90 ids a statement (D1 binds at most 100).
 */
export async function addInvitees(db: D1Database, eventId: number, memberIds: number[]): Promise<void> {
  // The whole list as one JSON parameter (json_each), so the club's size never meets D1's 100 bound parameters:
  // chunks of 90 people bound two each (180) broke every event for the whole club on 27/11/2026.
  const ids = memberIds.filter((m) => Number.isInteger(m) && m > 0);
  await db.batch([
    ...(ids.length
      ? [db.prepare('INSERT OR IGNORE INTO event_invitees (event_id, member_id) SELECT ?, value FROM json_each(?)').bind(eventId, JSON.stringify(ids))]
      : []),
    db.prepare("UPDATE events SET invitees_taken_at = datetime('now', '+7 hours') WHERE id = ? AND invitees_taken_at IS NULL").bind(eventId),
  ]);
}

/** Events that have started and whose list of who was invited is not taken yet (the hourly job takes them). */
export async function eventsToSnapshot(db: D1Database, nowWall: string, limit = 20): Promise<EventRow[]> {
  const { results } = await db.prepare(`${SELECT_EVENT} WHERE e.invitees_taken_at IS NULL AND e.starts_at <= ? ORDER BY e.starts_at LIMIT ?`).bind(nowWall, limit).all<EventRow>();
  return results;
}

/** Removes the event and, by cascade, its check-ins; a copy of both stays for the reports (Plan U). */
export async function deleteEventRow(db: D1Database, id: number, actorId: number | null = null): Promise<{ title: string } | null> {
  const row = await db.prepare('SELECT title FROM events WHERE id = ?').bind(id).first<{ title: string }>();
  if (!row) return null;
  const copy = await archiveStatement(db, 'event', id, {
    event: { sql: 'SELECT * FROM events WHERE id = ?', bind: [id] },
    checkins: { sql: 'SELECT * FROM event_checkins WHERE event_id = ?', bind: [id] },
    invitees: { sql: 'SELECT member_id FROM event_invitees WHERE event_id = ?', bind: [id] },
    partners: { sql: 'SELECT team_id FROM event_partner_teams WHERE event_id = ?', bind: [id] },
  }, actorId);
  await batchKeepingCopy(db, copy, [db.prepare('DELETE FROM events WHERE id = ?').bind(id)]);
  return row;
}

/** Sets or clears the code being shown, and when the screen was last seen. */
export async function setPresentation(db: D1Database, id: number, code: string | null, seenMs: number | null): Promise<void> {
  await db.prepare('UPDATE events SET present_code = ?, present_seen_ms = ? WHERE id = ?').bind(code, seenMs, id).run();
}

/** One row per member; returns false when they were already checked in. */
export async function insertCheckin(
  db: D1Database,
  eventId: number,
  memberId: number,
  method: 'qr' | 'manual',
  byMemberId: number | null,
): Promise<boolean> {
  const res = await db
    .prepare('INSERT OR IGNORE INTO event_checkins (event_id, member_id, method, by_member_id) VALUES (?, ?, ?, ?)')
    .bind(eventId, memberId, method, byMemberId)
    .run();
  return res.meta.changes > 0;
}

/** Undoes a check-in; the one undone stays in the copies for the reports (Plan U). */
export async function deleteCheckin(db: D1Database, eventId: number, memberId: number, actorId: number | null = null): Promise<void> {
  const copy = await archiveStatement(db, 'checkin', eventId, {
    checkin: { sql: 'SELECT * FROM event_checkins WHERE event_id = ? AND member_id = ?', bind: [eventId, memberId] },
  }, actorId);
  await batchKeepingCopy(db, copy, [db.prepare('DELETE FROM event_checkins WHERE event_id = ? AND member_id = ?').bind(eventId, memberId)]);
}

export interface CheckinRow {
  event_id: number;
  member_id: number;
  full_name: string;
  checked_in_at: string;
  method: 'qr' | 'manual';
}

/** An event's check-ins, most recent first. */
export async function listCheckins(db: D1Database, eventId: number, limit = 1000): Promise<CheckinRow[]> {
  const { results } = await db
    .prepare(
      `SELECT c.event_id, c.member_id, m.full_name, c.checked_in_at, c.method
       FROM event_checkins c JOIN members m ON m.id = c.member_id
       WHERE c.event_id = ? ORDER BY c.checked_in_at DESC, c.rowid DESC LIMIT ?`,
    )
    .bind(eventId, limit)
    .all<CheckinRow>();
  return results;
}

/** One member's check-ins across events. */
export async function listCheckinsOf(db: D1Database, memberId: number): Promise<CheckinRow[]> {
  const { results } = await db
    .prepare(
      `SELECT c.event_id, c.member_id, m.full_name, c.checked_in_at, c.method
       FROM event_checkins c JOIN members m ON m.id = c.member_id WHERE c.member_id = ?`,
    )
    .bind(memberId)
    .all<CheckinRow>();
  return results;
}

/** Name and gen of every member, for turning ids into report rows in one query. */
export async function memberDirectory(db: D1Database): Promise<Map<number, { fullName: string; genName: string | null }>> {
  const { results } = await db
    .prepare('SELECT m.id, m.full_name, g.name AS gen_name FROM members m LEFT JOIN generations g ON g.id = m.gen_id')
    .all<{ id: number; full_name: string; gen_name: string | null }>();
  return new Map(results.map((r) => [r.id, { fullName: r.full_name, genName: r.gen_name }]));
}
