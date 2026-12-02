import { MAILABLE_KINDS, type NotificationKind } from './notifications.js';
/**
 * The automatic jobs (Plan X1): each has an on/off switch and an hour in
 * system_config, and the settings screen shows when each last ran.
 */
export type ScheduleJob = 'reminder' | 'tasks' | 'events';

/** The last run of one job, from the log (counts only, never names). */
export interface ScheduleRun {
  job: ScheduleJob;
  /** Vietnam time, ISO with +07:00. */
  at: string;
  ok: boolean;
  summary: string;
}

/**
 * The reminders that run on a schedule, and the notification each one raises (null: it only ever mails).
 * Cài đặt → Thông báo tự động shows one row per job here and one row per other mailable kind, so a kind is never
 * set in two places (Plan notification rules, 02/12/2026).
 */
export const SCHEDULED_RULES: ReadonlyArray<{ job: ScheduleJob; kind: NotificationKind | null }> = [
  { job: 'reminder', kind: null },
  { job: 'tasks', kind: 'TASK_DUE' },
  { job: 'events', kind: 'EVENT_REMINDER' },
];

/** The kinds mailed with the action that raises them: every mailable kind a schedule does not own. */
export function instantMailKinds(): NotificationKind[] {
  const owned = new Set(SCHEDULED_RULES.map((r) => r.kind));
  return (Object.keys(MAILABLE_KINDS) as NotificationKind[]).filter((k) => k !== 'ANNOUNCEMENT' && !owned.has(k));
}
