import { dueOf } from '@hbac/contract';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// 09:00 on 20 November 2026 in Vietnam.
const NOW = Date.parse('2026-11-20T02:00:00Z');

describe('when a share is due (Plan CE A4)', () => {
  it('is due REMINDER_DAYS_THRESHOLD days after the khoản, and late by the days past that', () => {
    expect(dueOf('2026-11-11', 2, NOW)).toEqual({ dueDate: '2026-11-13', daysPastDue: 7 });
    expect(dueOf('2026-11-18', 2, NOW)).toEqual({ dueDate: '2026-11-20', daysPastDue: 0 });
    expect(dueOf('2026-11-20', 3, NOW)).toEqual({ dueDate: '2026-11-23', daysPastDue: 0 });
  });

  it('crosses months and years, and takes 0 as "due the same day"', () => {
    expect(dueOf('2026-10-30', 3, NOW)).toEqual({ dueDate: '2026-11-02', daysPastDue: 18 });
    expect(dueOf('2025-12-30', 3, Date.parse('2026-01-01T02:00:00Z'))).toEqual({ dueDate: '2026-01-02', daysPastDue: 0 });
    expect(dueOf('2026-11-19', 0, NOW)).toEqual({ dueDate: '2026-11-19', daysPastDue: 1 });
  });

  it('never fails on a date or threshold it cannot read', () => {
    expect(dueOf('không rõ', 2, NOW)).toEqual({ dueDate: 'không rõ', daysPastDue: 0 });
    expect(dueOf('2026-11-11', Number.NaN, NOW)).toEqual({ dueDate: '2026-11-11', daysPastDue: 9 });
  });

  it('is what the reminder mail counts from, not the khoản date', () => {
    const src = readFileSync(new URL('../src/domain/bill-mail.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/daysOverdue: vnDaysSince\(/);
    expect(src).toMatch(/dueOf\(/);
  });
});
