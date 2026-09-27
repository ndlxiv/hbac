import type { AttendanceStats, TaskStats } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { monthLabel, onTimeRate, pct, rateTone, sortRows } from './activity-format';

const att = (rate: number | null): AttendanceStats => ({ invited: 0, present: 0, late: 0, absent: 0, rate });
const tasks = (done: number, doneWithDue = 0, doneOnTime = 0, overdue = 0): TaskStats => ({
  assigned: done, done, doneWithDue, doneOnTime, open: 0, overdue, projects: 0,
});
const row = (fullName: string, rate: number | null, done: number) => ({ fullName, attendance: att(rate), meetings: att(null), tasks: tasks(done), sharePaid: 0 });

describe('formatting', () => {
  it('shows rates as whole percentages, a dash with nothing to count', () => {
    expect(pct(0.756)).toBe('76%');
    expect(pct(null)).toBe('–');
    expect(onTimeRate(tasks(3, 2, 1))).toBe(0.5);
    expect(onTimeRate(tasks(3))).toBeNull();
    expect(monthLabel('2026-09')).toBe('T9');
    expect(rateTone(0.9)).toBe('good');
    expect(rateTone(0.6)).toBe('fair');
    expect(rateTone(0.2)).toBe('low');
  });
});

describe('club table sorting', () => {
  const rows = [row('Bình', 0.5, 2), row('An', null, 5), row('Cường', 0.9, 0)];
  it('sorts by a rate, with members who have nothing to count last either way', () => {
    expect(sortRows(rows, 'attendance', true).map((r) => r.fullName)).toEqual(['Cường', 'Bình', 'An']);
    expect(sortRows(rows, 'attendance', false).map((r) => r.fullName)).toEqual(['Bình', 'Cường', 'An']);
  });
  it('sorts names the Vietnamese way', () => {
    expect(sortRows(rows, 'name', false).map((r) => r.fullName)).toEqual(['An', 'Bình', 'Cường']);
    expect(sortRows(rows, 'tasksDone', true).map((r) => r.fullName)).toEqual(['An', 'Bình', 'Cường']);
  });
});
