import { vnIso, type LogEntry, type LogFilter, type LogLevel, type LogsResult, type ScheduleJob, type ScheduleRun } from '@hbac/contract';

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
  if (filter.from && /^\d{4}-\d{2}-\d{2}$/.test(filter.from)) {
    where.push('ts >= ?');
    binds.push(filter.from);
  }
  if (filter.to && /^\d{4}-\d{2}-\d{2}$/.test(filter.to)) {
    where.push("ts < date(?, '+1 day')");
    binds.push(filter.to);
  }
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

  const total = await db.prepare(`SELECT COUNT(*) AS n FROM system_log ${clause}`).bind(...binds).first<{ n: number }>();

  const logs: LogEntry[] = results.map((r) => ({
    timestamp: r.ts,
    level: r.level,
    action: r.action,
    details: r.details,
    user: r.actor,
  }));

  return { logs, statistics: { totalLogs: total?.n ?? logs.length } };
}

const JOB_NAMES: readonly ScheduleJob[] = ['reminder', 'digest', 'tasks'];

/**
 * The last run of each automatic job, for Cài đặt (Plan X1). Reads only the
 * CRON_RUN lines, which carry counts and never a name.
 */
export async function listScheduleRuns(db: D1Database): Promise<ScheduleRun[]> {
  const { results } = await db
    .prepare("SELECT ts, level, details FROM system_log WHERE action = 'CRON_RUN' ORDER BY id DESC LIMIT 60")
    .all<{ ts: string; level: string; details: string }>();
  const runs: ScheduleRun[] = [];
  for (const job of JOB_NAMES) {
    const row = results.find((r) => r.details.startsWith(`${job}: `));
    if (row) runs.push({ job, at: vnIso(row.ts), ok: row.level === 'INFO', summary: row.details.slice(job.length + 2) });
  }
  return runs;
}
