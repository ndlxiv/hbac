import type { AttendanceStats, TaskStats } from '@hbac/contract';

/** The activity screens' small formatting rules, pure so they are tested without rendering. */

/** 0.756 → "76%"; nothing to count → "–". */
export const pct = (rate: number | null | undefined) => (rate === null || rate === undefined ? '–' : `${Math.round(rate * 100)}%`);

/** Finished on time among finished tasks that had a deadline; null with none. */
export const onTimeRate = (t: Pick<TaskStats, 'doneWithDue' | 'doneOnTime'>) => (t.doneWithDue ? t.doneOnTime / t.doneWithDue : null);

export const vnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} đ`;

/** "2026-09" → "T9". */
export const monthLabel = (m: string) => `T${Number(m.slice(5, 7))}`;

/** A tone for a rate: good from 80%, fair from 50%. */
export function rateTone(rate: number | null): 'good' | 'fair' | 'low' | 'none' {
  if (rate === null) return 'none';
  return rate >= 0.8 ? 'good' : rate >= 0.5 ? 'fair' : 'low';
}

export type SortKey = 'name' | 'attendance' | 'meetings' | 'tasksDone' | 'onTime' | 'overdue' | 'sharePaid';

interface Sortable {
  fullName: string;
  attendance: AttendanceStats;
  meetings: AttendanceStats;
  tasks: TaskStats;
  sharePaid: number;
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
