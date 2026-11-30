import { describe, expect, it } from 'vitest';
import { dayLabel, daysInMonth, firstColumn, marksByDay, monthFromParam, monthGrid, shiftMonth } from './calendar';

describe('calendar', () => {
  it('knows February, leap or not', () => {
    expect(daysInMonth('2026-02')).toBe(28);
    expect(daysInMonth('2028-02')).toBe(29);
    expect(daysInMonth('2026-12')).toBe(31);
  });

  it('starts weeks on Monday', () => {
    expect(firstColumn('2026-11')).toBe(6); // 1 Nov 2026 is a Sunday
    expect(firstColumn('2026-12')).toBe(1); // a Tuesday
    expect(firstColumn('2026-06')).toBe(0); // a Monday
  });

  it('draws a month starting on Sunday with six blanks before it', () => {
    const g = monthGrid('2026-11');
    expect(g[0]!.slice(0, 6)).toEqual(Array(6).fill(null));
    expect(g[0]![6]).toBe('2026-11-01');
    expect(g.every((r) => r.length === 7)).toBe(true);
    expect(g.flat().filter(Boolean)).toHaveLength(30);
  });

  it('fits February 2027 in four exact weeks', () => {
    const g = monthGrid('2027-02'); // starts on a Monday, 28 days
    expect(g).toHaveLength(4);
    expect(g.flat().every(Boolean)).toBe(true);
  });

  it('moves across years', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-05', 0)).toBe('2026-05');
  });

  it('reads the month in Vietnam time, and ignores a bad address', () => {
    // 31 Oct 2026 20:00 UTC is already 1 Nov in Vietnam
    expect(monthFromParam(null, Date.parse('2026-10-31T20:00:00Z'))).toBe('2026-11');
    expect(monthFromParam('2026-13', Date.parse('2026-10-15T00:00:00Z'))).toBe('2026-10');
    expect(monthFromParam('2026-12')).toBe('2026-12');
  });

  it('counts events and deadlines per day', () => {
    const m = marksByDay([{ startsAt: '2026-12-03T18:30' }, { startsAt: '2026-12-03T20:00' }], [{ dueDate: '2026-12-03' }, { dueDate: '2026-12-09' }]);
    expect(m.get('2026-12-03')).toEqual({ events: 2, tasks: 1 });
    expect(m.get('2026-12-09')).toEqual({ events: 0, tasks: 1 });
    expect(m.get('2026-12-04')).toBeUndefined();
  });

  it('says counts in words', () => {
    expect(dayLabel('2026-12-03', { events: 2, tasks: 1 }, true)).toBe('Ngày 3 tháng 12, hôm nay: 2 sự kiện, 1 hạn việc');
    expect(dayLabel('2026-12-04', undefined, false)).toBe('Ngày 4 tháng 12, không có gì');
  });
});
