import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { attendanceFor, sanitizePeriod, taskStatsFor, type CheckinFacts, type EventFacts } from '../src/domain/activity';

// Wall clock in Vietnam; check-ins are UTC (7 hours behind).
const events: EventFacts[] = [
  { id: 1, kind: 'meeting', starts_at: '2026-09-01T19:00', late_minutes: 15 },
  { id: 2, kind: 'meeting', starts_at: '2026-09-08T19:00', late_minutes: 15 },
  { id: 3, kind: 'event', starts_at: '2026-09-20T08:00', late_minutes: 30 },
  { id: 4, kind: 'event', starts_at: '2026-09-25T08:00', late_minutes: 30 },
];
const expected = new Map([
  [1, new Set([5, 6])],
  [2, new Set([5, 6])],
  [3, new Set([5])],
  [4, new Set([6])],
]);
const checkins: CheckinFacts[] = [
  { event_id: 1, member_id: 5, checked_in_at: '2026-09-01 19:05:00' }, // on time (stored in Vietnam time)
  { event_id: 2, member_id: 5, checked_in_at: '2026-09-08 19:40:00' }, // late
  { event_id: 4, member_id: 5, checked_in_at: '2026-09-25 08:00:00' }, // not expected, came anyway
];

describe('attendance', () => {
  it('counts events a member was expected at, or came to anyway', () => {
    const a = attendanceFor(5, events, expected, checkins);
    expect(a).toMatchObject({ invited: 4, present: 2, late: 1, absent: 1 });
    expect(a.rate).toBeCloseTo(0.75);
  });
  it('counts meetings on their own', () => {
    expect(attendanceFor(5, events, expected, checkins, 'meeting')).toMatchObject({ invited: 2, present: 1, late: 1, absent: 0, rate: 1 });
    expect(attendanceFor(6, events, expected, checkins, 'meeting')).toMatchObject({ invited: 2, absent: 2, rate: 0 });
  });
  it('has no rate when there is nothing to count', () => {
    expect(attendanceFor(99, events, expected, checkins).rate).toBeNull();
  });
});

describe('tasks', () => {
  it('counts finished on time against the deadline in Vietnam, and open overdue ones', () => {
    const s = taskStatsFor(
      [
        { status: 'done', due_date: '2026-09-10', done_at: '2026-09-10 23:30:00' }, // 23:30 on the 10th: on time
        { status: 'done', due_date: '2026-09-10', done_at: '2026-09-11 00:30:00' }, // 00:30 on the 11th: late
        { status: 'done', due_date: null, done_at: '2026-09-12 08:00:00' },
        { status: 'doing', due_date: '2026-09-20', done_at: null },
        { status: 'todo', due_date: '2026-10-20', done_at: null },
      ],
      '2026-09-28',
      3,
    );
    expect(s).toEqual({ assigned: 5, done: 3, doneWithDue: 2, doneOnTime: 1, open: 2, overdue: 1, projects: 3 });
  });
});

describe('who sees what', () => {
  it('defaults to the current gen', () => {
    expect(sanitizePeriod('6m')).toBe('6m');
    expect(sanitizePeriod('forever')).toBe('gen');
  });
  it('lets a member see their own, managers see others and the club table, reports.team only their own Ban', () => {
    const src = readFileSync(new URL('../src/domain/activity.ts', import.meta.url), 'utf8');
    expect(src).toContain("const seesOthers = (me: Me) => can(me, 'members.manage') || can(me, 'reports.view');");
    // Someone else's activity: a manager, or a reports.team holder whose Ban is the same (Plan AL).
    expect(src).toContain("const teammate = can(me, 'reports.team') && me.teamId !== null && member?.team_id === me.teamId;");
    expect(src).toContain("if (String(memberId) !== me.memberId && !seesOthers(me) && !teammate) throw forbidden(");
    expect(src).toContain("if (!seesOthers(me)) throw forbidden('club activity');");
    // The Ban table reads the caller's own team, never one they name.
    expect(src).toContain('return activityRows(env, periodRaw, me.teamId, nowMs);');
  });
});

describe('a Ban left out of attendance reads "Không tính" (Plan DI C)', async () => {
  const { empty } = await import('../src/domain/activity');
  it('has nothing counted, so no rate and no weight in an average', () => {
    expect(empty()).toEqual({ invited: 0, present: 0, late: 0, absent: 0, rate: null });
  });
  it('is applied to their rows and profile', () => {
    const code = readFileSync(new URL('../src/domain/activity.ts', import.meta.url), 'utf8');
    expect(code).toContain('exempt.has(r.id) ? empty()');
    expect(code).toContain('counts ? attendanceFor(');
  });
});
