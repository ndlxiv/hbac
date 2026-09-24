import type { LogEntry } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { filterLogs } from './filter-logs';

const rows = [
  { timestamp: 't1', level: 'INFO', action: 'LOGIN', details: 'an@example.com', user: 'An' },
  { timestamp: 't2', level: 'ERROR', action: 'MAIL_SEND', details: 'SMTP timeout', user: 'System' },
] satisfies LogEntry[];

describe('filterLogs', () => {
  it('matches on details, action or user, case-insensitively', () => {
    expect(filterLogs(rows, 'smtp', 'ALL')).toHaveLength(1);
    expect(filterLogs(rows, 'login', 'ALL')).toHaveLength(1);
    expect(filterLogs(rows, 'system', 'ALL')).toHaveLength(1);
  });

  it('combines search with the level filter', () => {
    expect(filterLogs(rows, '', 'ERROR')).toHaveLength(1);
    expect(filterLogs(rows, 'smtp', 'INFO')).toHaveLength(0);
  });

  it('survives non-string cells, which the Sheet really returns', () => {
    // A numeric memberId in Details used to crash the whole tab via toLowerCase.
    const odd = [{ timestamp: 't', level: 'INFO', action: 'X', details: 42, user: null }];
    expect(() => filterLogs(odd, 'x', 'ALL')).not.toThrow();
    expect(filterLogs(odd, '42', 'ALL')).toHaveLength(1);
  });

  it('treats a non-array response as empty instead of throwing', () => {
    expect(filterLogs(null, '', 'ALL')).toEqual([]);
    expect(filterLogs({ logs: [] }, '', 'ALL')).toEqual([]);
  });
});
