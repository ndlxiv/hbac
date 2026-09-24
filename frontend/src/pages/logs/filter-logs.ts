import type { LogEntry, LogLevel } from '@hbac/contract';

export type LevelFilter = LogLevel | 'ALL';

/**
 * Filters log rows by free-text search and level.
 *
 * Every field is coerced to a string first: Sheet cells come back as numbers or
 * Dates (a numeric memberId stored in Details, for instance), and calling
 * .toLowerCase() on a non-string used to throw and take down the whole Logs
 * tab. A non-array `logs` is tolerated for the same reason.
 */
export function filterLogs(
  logs: LogEntry[] | unknown,
  search: string,
  level: LevelFilter,
): LogEntry[] {
  const s = String(search ?? '').toLowerCase();
  return (Array.isArray(logs) ? (logs as LogEntry[]) : []).filter((log) => {
    const matchesSearch =
      String(log.details ?? '').toLowerCase().includes(s) ||
      String(log.action ?? '').toLowerCase().includes(s) ||
      String(log.user ?? '').toLowerCase().includes(s);
    const matchesLevel = level === 'ALL' || log.level === level;
    return matchesSearch && matchesLevel;
  });
}
