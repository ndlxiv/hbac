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

// --- Reminders at a fixed time before the start (events now, tasks with a time later) --------------------------

/** The moments a reminder can be set to, in minutes before the start; the club picks any of them. */
export const REMINDER_OFFSET_CHOICES: ReadonlyArray<{ minutes: number; label: string }> = [
  { minutes: 1440, label: '1 ngày' },
  { minutes: 180, label: '3 giờ' },
  { minutes: 60, label: '1 giờ' },
  { minutes: 30, label: '30 phút' },
  { minutes: 15, label: '15 phút' },
];
/** What a reminder uses until the club chooses: one hour before. */
export const DEFAULT_REMINDER_OFFSETS: readonly number[] = [60];
/** Stored when every moment was turned off ('' or missing means the default). */
export const REMINDER_OFFSETS_NONE = 'none';

/** The offsets from the stored value (`'1440,60'`), largest first; unknown values are dropped. */
export function parseReminderOffsets(raw: string | null | undefined): number[] {
  const s = String(raw ?? '').trim();
  if (!s) return [...DEFAULT_REMINDER_OFFSETS];
  if (s === REMINDER_OFFSETS_NONE) return [];
  const allowed = new Set(REMINDER_OFFSET_CHOICES.map((c) => c.minutes));
  const list = [...new Set(s.split(',').map((x) => Number(x.trim())))].filter((n) => allowed.has(n));
  return list.sort((a, b) => b - a);
}
/** The value to store for a choice. */
export function storeReminderOffsets(minutes: readonly number[]): string {
  const list = parseReminderOffsets(minutes.join(','));
  return minutes.length === 0 ? REMINDER_OFFSETS_NONE : list.join(',');
}
