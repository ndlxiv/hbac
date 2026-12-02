import { describe, expect, it } from 'vitest';
import { asDay, greetingFor, shiftWeek, weekFrom, weekOf } from './home-dates';

describe('member home dates', () => {
  it('starts the week on Monday in Vietnam even before Monday UTC', () => {
    expect(weekOf(Date.parse('2026-11-01T18:00:00Z'))).toEqual([
      '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08',
    ]);
  });

  it('includes both years in a week crossing New Year', () => {
    const days = weekOf(Date.parse('2026-01-01T09:00:00+07:00'));
    expect([days[0], days[6]]).toEqual(['2025-12-29', '2026-01-04']);
  });

  it('moves by whole weeks and keeps Monday first', () => {
    expect(shiftWeek('2026-12-02', 1)).toBe('2026-12-07');
    expect(shiftWeek('2026-12-02', -1)).toBe('2026-11-23');
    expect(shiftWeek('2026-12-30', 1)).toBe('2027-01-04');
    expect(weekFrom('2026-12-06')[0]).toBe('2026-11-30');
  });

  it('accepts only a real day', () => {
    expect(asDay('2026-02-29')).toBeNull();
    expect(asDay('2026-12-02x')).toBeNull();
    expect(asDay(null)).toBeNull();
    expect(asDay('2028-02-29')).toBe('2028-02-29');
  });

  it.each([
    ['00:00', 'Chào buổi sáng'], ['11:59', 'Chào buổi sáng'], ['12:00', 'Chào buổi chiều'],
    ['17:59', 'Chào buổi chiều'], ['18:00', 'Chào buổi tối'],
  ])('greets at %s Vietnam time', (time, label) => {
    expect(greetingFor(Date.parse(`2026-12-02T${time}:00+07:00`))).toBe(label);
  });
});
