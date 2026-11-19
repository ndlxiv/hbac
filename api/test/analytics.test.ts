import { bridgeRows, dayRange, dimDateRow, periodProblem, toCsv } from '@hbac/contract';
import { describe, expect, it } from 'vitest';

/** Plan U, parts 2 and 3: periods, the calendar and the CSV the BI tools read. */

describe('periods the club declares', () => {
  const ok = { name: 'Năm học 2026–2027', kind: 'school_year' as const, startsOn: '2026-09-01', endsOn: '2027-08-31' };
  it('keeps a sane one', () => expect(periodProblem(ok)).toBeNull());
  it('says what is wrong', () => {
    expect(periodProblem({ ...ok, name: ' ' })).toMatch(/tên/);
    expect(periodProblem({ ...ok, kind: 'x' as never })).toMatch(/loại/);
    expect(periodProblem({ ...ok, startsOn: '2026-02-30' })).toMatch(/bắt đầu/);
    expect(periodProblem({ ...ok, endsOn: '2026-08-31' })).toMatch(/từ ngày bắt đầu/);
    expect(periodProblem({ ...ok, endsOn: '2028-12-31' })).toMatch(/tối đa/);
  });
});

describe('the calendar and the bridge', () => {
  it('lists every day of a range, across a month', () => {
    expect(dayRange('2026-01-30', '2026-02-02')).toEqual(['2026-01-30', '2026-01-31', '2026-02-01', '2026-02-02']);
  });

  it('names a day: weekday from Monday, ISO week, quarter', () => {
    expect(dimDateRow('2026-11-20')).toEqual({ date: '2026-11-20', year: 2026, quarter: 4, month: 11, iso_week: 47, weekday: 5, weekday_name: 'Thứ sáu' });
    // 1 January 2027 is a Friday in ISO week 53 of 2026.
    expect(dimDateRow('2027-01-01')).toMatchObject({ iso_week: 53, weekday: 5 });
  });

  it('puts a day in every period it falls in, and in none when it falls in none', () => {
    const rows = bridgeRows([{ id: 1, startsOn: '2026-09-01', endsOn: '2026-09-03' }, { id: 2, startsOn: '2026-09-03', endsOn: '2026-09-04' }]);
    expect(rows).toEqual([
      { date: '2026-09-01', period_id: 1 }, { date: '2026-09-02', period_id: 1 }, { date: '2026-09-03', period_id: 1 },
      { date: '2026-09-03', period_id: 2 }, { date: '2026-09-04', period_id: 2 },
    ]);
  });
});

describe('CSV for Power BI and Sheets', () => {
  it('quotes what needs it and defuses a formula', () => {
    expect(toCsv([{ a: 'Nguyễn, An', b: 'nói "chào"', c: 3 }, { a: '=HYPERLINK("x")', b: '-1', c: -1 }])).toBe(
      'a,b,c\r\n"Nguyễn, An","nói ""chào""",3\r\n"\'=HYPERLINK(""x"")",\'-1,-1\r\n',
    );
  });
  it('writes the header even with no rows, when told the columns', () => {
    expect(toCsv([], ['date', 'period_id'])).toBe('date,period_id\r\n');
  });
});
