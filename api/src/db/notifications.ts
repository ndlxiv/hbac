import type { AppNotification, NotificationKind } from '@hbac/contract';

/**
 * The caller's own inbox.
 *
 * EVERY statement in this file is scoped by `member_id = ?`, bound to the
 * signed-in member by the caller. A test reads this file and fails if one is
 * not: an inbox query without that clause is someone else's inbox.
 *
 * Writes that are not about one member's inbox (fan-out inserts, retention,
 * announcements) live in db/notification-delivery.ts.
 */

interface NotificationRow {
  id: number;
  kind: NotificationKind;
  title: string;
  body: string;
  link: string | null;
  created_at: string;
  read_at: string | null;
}

const toNotification = (r: NotificationRow): AppNotification => ({
  id: r.id,
  kind: r.kind,
  title: r.title,
  body: r.body,
  link: r.link,
  // D1 returns 'YYYY-MM-DD HH:MM:SS' in UTC; make it unambiguous for the client.
  createdAt: `${r.created_at.replace(' ', 'T')}Z`,
  read: r.read_at !== null,
});

export async function listInbox(
  db: D1Database,
  memberId: number,
  opts: { before?: number; unreadOnly: boolean; limit: number },
): Promise<{ items: AppNotification[]; hasMore: boolean }> {
  const { results } = await db
    .prepare(
      `SELECT id, kind, title, body, link, created_at, read_at FROM notifications
       WHERE member_id = ? AND id < ? AND (? = 0 OR read_at IS NULL)
       ORDER BY id DESC LIMIT ?`,
    )
    // Fetch one extra to know whether another page exists.
    .bind(memberId, opts.before ?? Number.MAX_SAFE_INTEGER, opts.unreadOnly ? 1 : 0, opts.limit + 1)
    .all<NotificationRow>();
  return { items: results.slice(0, opts.limit).map(toNotification), hasMore: results.length > opts.limit };
}

export async function countUnread(db: D1Database, memberId: number): Promise<number> {
  const row = await db
    .prepare('SELECT COUNT(*) AS n FROM notifications WHERE member_id = ? AND read_at IS NULL')
    .bind(memberId)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

export async function markRead(db: D1Database, memberId: number, ids: number[] | 'all'): Promise<void> {
  if (ids === 'all') {
    await db
      .prepare("UPDATE notifications SET read_at = datetime('now') WHERE member_id = ? AND read_at IS NULL")
      .bind(memberId)
      .run();
    return;
  }
  if (ids.length === 0) return;
  await db
    .prepare(
      `UPDATE notifications SET read_at = datetime('now')
       WHERE member_id = ? AND read_at IS NULL AND id IN (${ids.map(() => '?').join(',')})`,
    )
    .bind(memberId, ...ids)
    .run();
}

/** Returns false when there was nothing of this member's to delete. */
export async function deleteOne(db: D1Database, memberId: number, id: number): Promise<boolean> {
  const res = await db.prepare('DELETE FROM notifications WHERE member_id = ? AND id = ?').bind(memberId, id).run();
  return res.meta.changes > 0;
}
