import type { LogEntry, LogFilter, LogLevel, LogsResult } from '@hbac/contract';

/**
 * Audit log.
 *
 * Writes are fire-and-forget: a failure to log must never fail the operation
 * being logged. The Apps Script version swallowed these into console.error,
 * which had the same effect but hid that it was deliberate.
 */
export async function logEvent(
  db: D1Database,
  level: LogLevel,
  action: string,
  details = '',
  actor = 'System',
): Promise<void> {
  try {
    await db
      .prepare('INSERT INTO system_log (level, action, details, actor) VALUES (?, ?, ?, ?)')
      .bind(level, action, String(details).slice(0, 2000), actor)
      .run();
  } catch (e) {
    console.error('log write failed:', e);
  }
}

/** Upper bound on `limit`. Without it a caller could ask for the whole table. */
const MAX_LIMIT = 500;

export async function getLogs(db: D1Database, filter: LogFilter = {}): Promise<LogsResult> {
  const limit = Math.min(Math.max(Number(filter.limit) || 50, 1), MAX_LIMIT);

  const where: string[] = [];
  const binds: unknown[] = [];
  if (filter.level) {
    where.push('level = ?');
    binds.push(filter.level);
  }
  if (filter.search) {
    where.push('(details LIKE ? OR action LIKE ? OR actor LIKE ?)');
    const like = `%${filter.search}%`;
    binds.push(like, like, like);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const { results } = await db
    .prepare(`SELECT ts, level, action, details, actor FROM system_log ${clause} ORDER BY id DESC LIMIT ?`)
    .bind(...binds, limit)
    .all<{ ts: string; level: LogLevel; action: string; details: string; actor: string }>();

  const total = await db.prepare('SELECT COUNT(*) AS n FROM system_log').first<{ n: number }>();

  const logs: LogEntry[] = results.map((r) => ({
    timestamp: r.ts,
    level: r.level,
    action: r.action,
    details: r.details,
    user: r.actor,
  }));

  return { logs, statistics: { totalLogs: total?.n ?? logs.length } };
}
