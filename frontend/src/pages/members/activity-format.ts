import type { ActivityPeriod, AttendanceStats, TaskStats } from '@hbac/contract';

/** The activity screens' small formatting rules, pure so they are tested without rendering. */

/** 0.756 → "76%"; nothing to count → "–". */
export const pct = (rate: number | null | undefined) => (rate === null || rate === undefined ? '–' : `${Math.round(rate * 100)}%`);

/** Finished on time among finished tasks that had a deadline; null with none. */
export const onTimeRate = (t: Pick<TaskStats, 'doneWithDue' | 'doneOnTime'>) => (t.doneWithDue ? t.doneOnTime / t.doneWithDue : null);

export const vnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')}đ`;

/** "2026-09" → "T9". */
export const monthLabel = (m: string) => `T${Number(m.slice(5, 7))}`;

/** A tone for a rate: good from 80%, fair from 50%. */
export function rateTone(rate: number | null): 'good' | 'fair' | 'low' | 'none' {
  if (rate === null) return 'none';
  return rate >= 0.8 ? 'good' : rate >= 0.5 ? 'fair' : 'low';
}

export type SortKey = 'name' | 'attendance' | 'meetings' | 'tasksDone' | 'onTime' | 'overdue' | 'sharePaid' | 'owes';

interface Sortable {
  fullName: string;
  attendance: AttendanceStats;
  meetings: AttendanceStats;
  tasks: TaskStats;
  sharePaid: number;
  /** What they owe right now, and in how many shares (Plan BF). */
  owesNow?: number;
  owesCount?: number;
}

/** Sorts the club table; rates with nothing to count go last whichever way. */
export function sortRows<T extends Sortable>(rows: readonly T[], key: SortKey, desc: boolean): T[] {
  const value = (r: T): number | string | null => {
    switch (key) {
      case 'name':
        return r.fullName;
      case 'attendance':
        return r.attendance.rate;
      case 'meetings':
        return r.meetings.rate;
      case 'tasksDone':
        return r.tasks.done;
      case 'onTime':
        return onTimeRate(r.tasks);
      case 'overdue':
        return r.tasks.overdue;
      case 'sharePaid':
        return r.sharePaid;
      case 'owes':
        return r.owesNow ?? 0;
    }
  };
  return [...rows].sort((a, b) => {
    const va = value(a);
    const vb = value(b);
    if (va === null && vb === null) return 0;
    if (va === null) return 1;
    if (vb === null) return -1;
    const c = typeof va === 'string' ? va.localeCompare(vb as string, 'vi') : va - (vb as number);
    return desc ? -c : c;
  });
}

/**
 * The club in four figures, over the rows on screen (Plan BD, above the table): attendance
 * pooled (everyone's present + late over everyone's invitations, so one person invited once
 * weighs as little as that), meetings the same, tasks finished on time over those finished with
 * a deadline, and tasks still open past their deadline.
 */
export function clubSummary(rows: ReadonlyArray<Pick<Sortable, 'attendance' | 'meetings' | 'tasks' | 'owesNow' | 'owesCount'>>) {
  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + f(r), 0);
  const rate = (came: number, of: number) => (of ? came / of : null);
  const invited = sum((r) => r.attendance.invited);
  const meetings = sum((r) => r.meetings.invited);
  const withDue = sum((r) => r.tasks.doneWithDue);
  return {
    attendance: rate(sum((r) => r.attendance.present + r.attendance.late), invited),
    invited,
    meetings: rate(sum((r) => r.meetings.present + r.meetings.late), meetings),
    meetingsInvited: meetings,
    onTime: rate(sum((r) => r.tasks.doneOnTime), withDue),
    onTimeOf: withDue,
    onTimeDone: sum((r) => r.tasks.doneOnTime),
    overdue: sum((r) => r.tasks.overdue),
    owed: sum((r) => r.owesNow ?? 0),
    owedPeople: rows.filter((r) => (r.owesNow ?? 0) > 0).length,
    owedShares: sum((r) => r.owesCount ?? 0),
  };
}

const BEFORE: Record<ActivityPeriod, string> = { gen: 'gen trước', '3m': '3 tháng trước', '6m': '6 tháng trước', all: '' };

/**
 * Attendance against the period before, in points, as drawn (Plan BF): "↑ 6 điểm so với gen
 * trước", green up, red down; null with nothing to compare.
 */
export function compareLine(rate: number | null, previous: number | null, period: ActivityPeriod): { text: string; tone: 'success' | 'danger' | undefined } | null {
  if (rate === null || previous === null || period === 'all') return null;
  const d = Math.round(rate * 100) - Math.round(previous * 100);
  if (d === 0) return { text: `Bằng ${BEFORE[period]}`, tone: undefined };
  return { text: `${d > 0 ? '↑' : '↓'} ${Math.abs(d)} điểm so với ${BEFORE[period]}`, tone: d > 0 ? 'success' : 'danger' };
}
