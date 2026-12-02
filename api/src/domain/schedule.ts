import type { ScheduleJob } from '@hbac/contract';
import { VN_OFFSET_MS } from '@hbac/contract';

/**
 * When the automatic jobs run (Plan X1).
 *
 * One cron fires every hour; each job has its own hour (Vietnam time) and on/off
 * switch in system_config, so an admin changes them from Cài đặt with no
 * deploy. Which jobs are due is decided here, purely, so it can be tested
 * without a clock or a database.
 */

export const HOURLY_CRON = '0 * * * *';
/** Every minute: the mail queue and the watched forms (Plan CI, 27/11/2026; every five minutes before). */
export const MAIL_CRON = '* * * * *';

interface JobKeys {
  job: ScheduleJob;
  enabled: string;
  hour: string;
}

export const JOBS: readonly JobKeys[] = [
  { job: 'reminder', enabled: 'AUTO_REMINDER_ENABLED', hour: 'AUTO_REMINDER_TIME' },
  { job: 'tasks', enabled: 'TASK_REMINDER_ENABLED', hour: 'TASK_REMINDER_TIME' },
];

/** Jobs the minute cron runs (`mailTick`), not the hourly one: a reminder a fixed time before an event. */
export const MINUTE_JOBS: readonly ScheduleJob[] = ['events'];

/** The hour of the day in Vietnam, 0 to 23. */
export function vnHour(nowMs: number): number {
  return new Date(nowMs + VN_OFFSET_MS).getUTCHours();
}

/** The jobs switched on whose hour it is. A missing or broken hour means the job does not run. */
export function jobsDue(hour: number, cfg: ReadonlyMap<string, string>): ScheduleJob[] {
  return JOBS.filter((j) => cfg.get(j.enabled) === 'true' && Number(cfg.get(j.hour)) === hour && /^\d{1,2}$/.test(cfg.get(j.hour) ?? '')).map((j) => j.job);
}

/**
 * How long a bill reminded by the sweep waits before the next one: `everyDays`
 * days, less 4 hours so a cron that fires a little early the next day still
 * counts (1 day = the 20 hours the sweep always waited).
 */
export function remindGapHours(everyDays: number): number {
  const days = Number.isInteger(everyDays) && everyDays >= 1 ? everyDays : 1;
  return days * 24 - 4;
}

/** The in-app title for a task due in `daysBefore` days. */
export function taskDueTitle(title: string, daysBefore: number): string {
  if (daysBefore <= 0) return `Hạn hôm nay: ${title}`;
  if (daysBefore === 1) return `Hạn ngày mai: ${title}`;
  return `Còn ${daysBefore} ngày đến hạn: ${title}`;
}
