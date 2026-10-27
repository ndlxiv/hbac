/**
 * The automatic jobs (Plan X1): each has an on/off switch and an hour in
 * system_config, and the settings screen shows when each last ran.
 */
export type ScheduleJob = 'reminder' | 'digest' | 'tasks';

export const SCHEDULE_JOB_LABEL: Record<ScheduleJob, string> = {
  reminder: 'Nhắc thanh toán qua email',
  digest: 'Báo thanh toán chờ duyệt',
  tasks: 'Nhắc hạn công việc',
};

/** The last run of one job, from the log (counts only, never names). */
export interface ScheduleRun {
  job: ScheduleJob;
  /** Vietnam time, ISO with +07:00. */
  at: string;
  ok: boolean;
  summary: string;
}
