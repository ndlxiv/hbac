import type { AttendanceStats, TaskStats } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { clubSummary, compareLine, monthLabel, onTimeRate, pct, rateTone, sortRows } from './activity-format';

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

describe('clubSummary', () => {
  const a = (present: number, late: number, invited: number) => ({ invited, present, late, absent: invited - present - late, rate: invited ? (present + late) / invited : null });
  const t = (doneWithDue: number, doneOnTime: number, overdue: number) => ({ assigned: 0, done: doneWithDue, doneWithDue, doneOnTime, open: 0, overdue, projects: 0 });
  it('pools attendance, meetings and tasks over the rows', () => {
    const s = clubSummary([
      { attendance: a(8, 1, 10), meetings: a(4, 0, 4), tasks: t(4, 3, 1) },
      { attendance: a(1, 0, 2), meetings: a(0, 0, 0), tasks: t(0, 0, 2) },
    ]);
    expect(s.attendance).toBeCloseTo(10 / 12);
    expect(s.invited).toBe(12);
    expect(s.meetings).toBe(1);
    expect(s.onTime).toBe(0.75);
    expect(s.overdue).toBe(3);
  });
  it('says nothing to count as null', () => {
    const s = clubSummary([]);
    expect(s.attendance).toBeNull();
    expect(s.onTime).toBeNull();
    expect(s.overdue).toBe(0);
  });
});

describe('compareLine', () => {
  it('says how many points up or down against the period before', () => {
    expect(compareLine(0.78, 0.72, 'gen')).toEqual({ text: '↑ 6 điểm so với gen trước', tone: 'success' });
    expect(compareLine(0.6, 0.65, '3m')).toEqual({ text: '↓ 5 điểm so với 3 tháng trước', tone: 'danger' });
    expect(compareLine(0.5, 0.5, '6m')).toEqual({ text: 'Bằng 6 tháng trước', tone: undefined });
  });
  it('says nothing without both, or for all time', () => {
    expect(compareLine(null, 0.5, 'gen')).toBeNull();
    expect(compareLine(0.5, null, 'gen')).toBeNull();
    expect(compareLine(0.5, 0.4, 'all')).toBeNull();
  });
});

describe('clubSummary money', () => {
  it('adds up what is owed, by how many people and in how many shares', () => {
    const z = { invited: 0, present: 0, late: 0, absent: 0, rate: null };
    const t = { assigned: 0, done: 0, doneWithDue: 0, doneOnTime: 0, open: 0, overdue: 0, projects: 0 };
    const s = clubSummary([
      { attendance: z, meetings: z, tasks: t, owesNow: 45_000, owesCount: 2 },
      { attendance: z, meetings: z, tasks: t, owesNow: 0, owesCount: 0 },
      { attendance: z, meetings: z, tasks: t, owesNow: 100_000, owesCount: 1 },
    ]);
    expect([s.owed, s.owedPeople, s.owedShares]).toEqual([145_000, 2, 3]);
  });
});
