import type { Audience } from '@hbac/contract';

/** Events and their check-ins: the only place their SQL lives. */

export interface EventRow {
  id: number;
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
}

const SELECT_EVENT = `
  SELECT e.id, e.title, e.kind, e.location, e.starts_at, e.late_minutes, e.audience, e.present_code, e.present_seen_ms,
         m.full_name AS created_by_name,
         (SELECT COUNT(*) FROM event_checkins c WHERE c.event_id = e.id) AS checked_in_count
  FROM events e JOIN members m ON m.id = e.created_by`;

/** Latest start first. */
export async function listEventRows(db: D1Database, limit = 100): Promise<EventRow[]> {
  const { results } = await db.prepare(`${SELECT_EVENT} ORDER BY e.starts_at DESC, e.id DESC LIMIT ?`).bind(limit).all<EventRow>();
  return results;
}

export async function getEventRow(db: D1Database, id: number): Promise<EventRow | null> {
  return db.prepare(`${SELECT_EVENT} WHERE e.id = ?`).bind(id).first<EventRow>();
}

export async function insertEvent(
  db: D1Database,
  e: { title: string; kind: string; location: string; startsAt: string; lateMinutes: number; audience: Audience; createdBy: number },
): Promise<number> {
  const res = await db
    .prepare('INSERT INTO events (title, kind, location, starts_at, late_minutes, audience, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(e.title, e.kind, e.location, e.startsAt, e.lateMinutes, JSON.stringify(e.audience), e.createdBy)
    .run();
  return Number(res.meta.last_row_id);
}

export async function updateEventRow(
  db: D1Database,
  id: number,
  e: { title: string; kind: string; location: string; startsAt: string; lateMinutes: number; audience: Audience },
): Promise<boolean> {
  const res = await db
    .prepare('UPDATE events SET title = ?, kind = ?, location = ?, starts_at = ?, late_minutes = ?, audience = ? WHERE id = ?')
    .bind(e.title, e.kind, e.location, e.startsAt, e.lateMinutes, JSON.stringify(e.audience), id)
    .run();
  return res.meta.changes > 0;
}

/** Removes the event and, by cascade, its check-ins. */
export async function deleteEventRow(db: D1Database, id: number): Promise<{ title: string } | null> {
  const row = await db.prepare('SELECT title FROM events WHERE id = ?').bind(id).first<{ title: string }>();
  if (!row) return null;
  await db.prepare('DELETE FROM events WHERE id = ?').bind(id).run();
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

export async function deleteCheckin(db: D1Database, eventId: number, memberId: number): Promise<void> {
  await db.prepare('DELETE FROM event_checkins WHERE event_id = ? AND member_id = ?').bind(eventId, memberId).run();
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
