import { vnDate } from '@hbac/contract';

/** The month calendar on Cá nhân (Plan DI E): pure, in Vietnam time, weeks starting on Monday. */

export const monthOf = (day: string): string => day.slice(0, 7);

const ym = (s: string): [number, number, number] => {
  const [y = 0, m = 0, d = 0] = s.split('-').map(Number);
  return [y, m, d];
};

/** `YYYY-MM` shifted by whole months. */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = ym(month);
  const i = y * 12 + (m - 1) + by;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}

export const daysInMonth = (month: string): number => {
  const [y, m] = ym(month);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

/** Monday = 0 ... Sunday = 6, for the first day of the month. */
export const firstColumn = (month: string): number => {
  const [y, m] = ym(month);
  return (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
};

/** The month's grid, rows of seven: a day as `YYYY-MM-DD`, null for the blanks before and after. */
export function monthGrid(month: string): Array<Array<string | null>> {
  const cells: Array<string | null> = Array(firstColumn(month)).fill(null);
  for (let d = 1; d <= daysInMonth(month); d++) cells.push(`${month}-${String(d).padStart(2, '0')}`);
  while (cells.length % 7 !== 0) cells.push(null);
  const rows: Array<Array<string | null>> = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}

/** A month from the address, else the month Vietnam is in now. */
export function monthFromParam(param: string | null, nowMs: number = Date.now()): string {
  return param && /^\d{4}-(0[1-9]|1[0-2])$/.test(param) ? param : monthOf(vnDate(nowMs));
}

export interface DayMarks {
  events: number;
  tasks: number;
}

/** Counts per day from the answer's events (`startsAt`) and tasks (`dueDate`). */
export function marksByDay(events: Array<{ startsAt: string }>, tasks: Array<{ dueDate: string }>): Map<string, DayMarks> {
  const out = new Map<string, DayMarks>();
  const at = (day: string) => {
    let m = out.get(day);
    if (!m) out.set(day, (m = { events: 0, tasks: 0 }));
    return m;
  };
  for (const e of events) at(e.startsAt.slice(0, 10)).events++;
  for (const t of tasks) at(t.dueDate.slice(0, 10)).tasks++;
  return out;
}

/** What a screen reader says about a day: the number and the counts, never colour alone. */
export function dayLabel(day: string, marks: DayMarks | undefined, today: boolean): string {
  const [, m, d] = ym(day);
  const parts: string[] = [];
  if (marks?.events) parts.push(`${marks.events} sự kiện`);
  if (marks?.tasks) parts.push(`${marks.tasks} hạn việc`);
  return `Ngày ${d} tháng ${m}${today ? ', hôm nay' : ''}${parts.length ? `: ${parts.join(', ')}` : ', không có gì'}`;
}
