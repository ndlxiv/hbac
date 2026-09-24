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
export declare function filterLogs(logs: LogEntry[] | unknown, search: string, level: LevelFilter): LogEntry[];
//# sourceMappingURL=filter-logs.d.ts.map