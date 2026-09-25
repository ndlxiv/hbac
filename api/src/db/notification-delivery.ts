import type { Announcement, Audience, NotificationKind, Permission } from '@hbac/contract';

/**
 * Writing notifications INTO inboxes, and the announcement records behind the
 * hand-written ones. Reading an inbox is db/notifications.ts, which is
 * member-scoped by construction; nothing here returns inbox contents.
 */

export interface NewNotification {
  kind: NotificationKind;
  title: string;
  body: string;
  link: string | null;
  announcementId?: number;
}

/**
 * D1 binds at most 100 parameters per statement and counts every statement
 * toward a per-request query limit, so rows go in as multi-row INSERTs of 16
 * (16 × 6 = 96 parameters): a club-wide message to 300 people is 19
 * statements, not 300.
 */
const ROWS_PER_INSERT = 16;
const COLUMNS = '(member_id, kind, title, body, link, announcement_id)';

function insertRows(db: D1Database, rows: Array<[number, string, string, string, string | null, number | null]>): D1PreparedStatement[] {
  const out: D1PreparedStatement[] = [];
  for (let i = 0; i < rows.length; i += ROWS_PER_INSERT) {
    const chunk = rows.slice(i, i + ROWS_PER_INSERT);
    out.push(
      db
        .prepare(`INSERT INTO notifications ${COLUMNS} VALUES ${chunk.map(() => '(?, ?, ?, ?, ?, ?)').join(', ')}`)
        .bind(...chunk.flat()),
    );
  }
  return out;
}

/** One row per recipient, in a single atomic batch. */
export async function insertNotifications(db: D1Database, memberIds: number[], n: NewNotification): Promise<void> {
  const unique = [...new Set(memberIds)];
  if (unique.length === 0) return;
  await db.batch(insertRows(db, unique.map((id) => [id, n.kind, n.title, n.body, n.link, n.announcementId ?? null])));
}

/** Different content per recipient (e.g. each member's own amount), one batch. */
export async function insertNotificationsEach(
  db: D1Database,
  items: Array<{ memberId: number } & NewNotification>,
): Promise<void> {
  if (items.length === 0) return;
  await db.batch(insertRows(db, items.map((n) => [n.memberId, n.kind, n.title, n.body, n.link, n.announcementId ?? null])));
}

/** Retention: read notifications older than `days` go. Unread ones stay until read. */
export async function purgeReadNotifications(db: D1Database, days: number): Promise<number> {
  const res = await db
    .prepare("DELETE FROM notifications WHERE read_at IS NOT NULL AND read_at < datetime('now', ?)")
    .bind(`-${days} days`)
    .run();
  return res.meta.changes;
}

/** Active members who hold `permission` through any role, the system role included. */
export async function activeHoldersOf(db: D1Database, permission: Permission): Promise<number[]> {
  const { results } = await db
    .prepare(
      `SELECT DISTINCT m.id FROM members m
       JOIN member_roles mr ON mr.member_id = m.id
       JOIN roles r ON r.id = mr.role_id
       LEFT JOIN role_permissions rp ON rp.role_id = r.id AND rp.permission = ?
       WHERE m.active = 1 AND m.status = 'active' AND (r.is_system = 1 OR rp.permission IS NOT NULL)`,
    )
    .bind(permission)
    .all<{ id: number }>();
  return results.map((r) => r.id);
}

/** Resolves an audience to active member ids. Inactive members never receive anything. */
export async function resolveAudience(db: D1Database, audience: Audience): Promise<number[]> {
  if (audience.kind === 'all') {
    // Alumni are out of club-wide news; they still get what concerns their own money.
    const { results } = await db.prepare("SELECT id FROM members WHERE active = 1 AND status = 'active'").all<{ id: number }>();
    return results.map((r) => r.id);
  }
  const ids = audience.kind === 'members' ? audience.memberIds.map(Number) : audience.roleIds;
  if (ids.length === 0) return [];
  const marks = ids.map(() => '?').join(',');
  const sql =
    audience.kind === 'members'
      ? `SELECT id FROM members WHERE active = 1 AND status = 'active' AND id IN (${marks})`
      : `SELECT DISTINCT m.id FROM members m JOIN member_roles mr ON mr.member_id = m.id
         WHERE m.active = 1 AND m.status = 'active' AND mr.role_id IN (${marks})`;
  const { results } = await db.prepare(sql).bind(...ids).all<{ id: number }>();
  return results.map((r) => r.id);
}

export async function insertAnnouncement(
  db: D1Database,
  a: { title: string; body: string; audience: Audience; recipientCount: number; createdBy: number },
): Promise<number> {
  const res = await db
    .prepare('INSERT INTO announcements (title, body, audience, recipient_count, created_by) VALUES (?, ?, ?, ?, ?)')
    .bind(a.title, a.body, JSON.stringify(a.audience), a.recipientCount, a.createdBy)
    .run();
  return Number(res.meta.last_row_id);
}

interface AnnouncementRow {
  id: number;
  title: string;
  body: string;
  audience: string;
  recipient_count: number;
  read_count: number;
  created_by_name: string;
  created_at: string;
}

/** Newest first, with how many recipients have read each. */
export async function listAnnouncementRows(db: D1Database, limit = 100): Promise<Array<Omit<Announcement, 'audienceLabel'>>> {
  const { results } = await db
    .prepare(
      `SELECT a.id, a.title, a.body, a.audience, a.recipient_count, a.created_at,
              m.full_name AS created_by_name,
              (SELECT COUNT(*) FROM notifications n WHERE n.announcement_id = a.id AND n.read_at IS NOT NULL) AS read_count
       FROM announcements a JOIN members m ON m.id = a.created_by
       ORDER BY a.id DESC LIMIT ?`,
    )
    .bind(limit)
    .all<AnnouncementRow>();
  return results.map((r) => ({
    id: r.id,
    title: r.title,
    body: r.body,
    audience: JSON.parse(r.audience) as Audience,
    recipientCount: r.recipient_count,
    readCount: r.read_count,
    createdByName: r.created_by_name,
    createdAt: `${r.created_at.replace(' ', 'T')}Z`,
  }));
}

/** Removes the announcement and, by cascade, every inbox copy of it. */
export async function deleteAnnouncementRow(db: D1Database, id: number): Promise<{ title: string } | null> {
  const row = await db.prepare('SELECT title FROM announcements WHERE id = ?').bind(id).first<{ title: string }>();
  if (!row) return null;
  await db.prepare('DELETE FROM announcements WHERE id = ?').bind(id).run();
  return row;
}
