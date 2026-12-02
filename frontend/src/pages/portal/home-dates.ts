import { vnDate } from '@hbac/contract';

const vnOptions = { timeZone: 'Asia/Ho_Chi_Minh' } as const;
const hourFormat = new Intl.DateTimeFormat('vi-VN', { ...vnOptions, hour: 'numeric', hourCycle: 'h23' });
const dateFormat = new Intl.DateTimeFormat('vi-VN', { ...vnOptions, weekday: 'long', day: 'numeric', month: 'long' });

export function homeDate(now: number) {
  const label = dateFormat.format(now);
  return label.charAt(0).toLocaleUpperCase('vi-VN') + label.slice(1);
}

export function greetingFor(now: number) {
  const hour = Number(hourFormat.formatToParts(now).find((part) => part.type === 'hour')?.value);
  return hour < 12 ? 'Chào buổi sáng' : hour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar day as YYYY-MM-DD, or null. */
export function asDay(value: string | null | undefined): string | null {
  if (!value || !DAY.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : value;
}

/** The seven days of the week (Monday first, as the calendar is read in Vietnam) holding `day`. */
export function weekFrom(day: string): string[] {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  return Array.from({ length: 7 }, (_, index) => {
    const next = new Date(date);
    next.setUTCDate(date.getUTCDate() + index);
    return next.toISOString().slice(0, 10);
  });
}

export const weekOf = (now: number): string[] => weekFrom(vnDate(now));

/** The Monday `weeks` weeks after (or before, negative) the week holding `day`. */
export function shiftWeek(day: string, weeks: number): string {
  const date = new Date(`${weekFrom(day)[0]}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + weeks * 7);
  return date.toISOString().slice(0, 10);
}
