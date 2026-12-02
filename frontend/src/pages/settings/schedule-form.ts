import type { ConfigEntry, ScheduleRun } from '@hbac/contract';

/** The automatic jobs as the settings form holds them (Plan X1). */
export interface ScheduleForm {
  reminderOn: boolean;
  reminderHour: string;
  reminderAfter: string;
  reminderEvery: string;
  reminderMax: string;
  tasksOn: boolean;
  tasksHour: string;
  tasksBefore: string;
  /** Minutes before a task's time, as stored: '1440,60'. */
  tasksOffsets: string;
  eventsOn: boolean;
  /** Minutes before the start, as stored: '1440,60'. */
  eventsOffsets: string;
}

/** Form field → system_config key. */
const KEYS: Record<keyof ScheduleForm, string> = {
  reminderOn: 'AUTO_REMINDER_ENABLED',
  reminderHour: 'AUTO_REMINDER_TIME',
  reminderAfter: 'REMINDER_DAYS_THRESHOLD',
  reminderEvery: 'REMINDER_REPEAT_DAYS',
  reminderMax: 'MAX_REMINDERS',
  tasksOn: 'TASK_REMINDER_ENABLED',
  tasksHour: 'TASK_REMINDER_TIME',
  tasksBefore: 'TASK_REMINDER_DAYS_BEFORE',
  tasksOffsets: 'TASK_REMINDER_OFFSETS',
  eventsOn: 'EVENT_REMINDER_ENABLED',
  eventsOffsets: 'EVENT_REMINDER_OFFSETS',
};

/** Defaults the server uses when a key was never saved. */
const DEFAULTS: ScheduleForm = {
  reminderOn: false, reminderHour: '9', reminderAfter: '2', reminderEvery: '1', reminderMax: '3',
  tasksOn: true, tasksHour: '9', tasksBefore: '1', tasksOffsets: '60',
  eventsOn: true, eventsOffsets: '60',
};

export function scheduleForm(configs: readonly ConfigEntry[]): ScheduleForm {
  const get = (k: string) => configs.find((c) => c.key === k)?.value;
  const out = { ...DEFAULTS };
  for (const [field, key] of Object.entries(KEYS) as Array<[keyof ScheduleForm, string]>) {
    const v = get(key);
    if (v === undefined || v === '') continue;
    (out as Record<string, unknown>)[field] = typeof DEFAULTS[field] === 'boolean' ? String(v) === 'true' : String(v);
  }
  return out;
}

/** Only what differs from what is saved, keyed as the server expects. */
export function scheduleChanges(saved: ScheduleForm, form: ScheduleForm): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (const [field, key] of Object.entries(KEYS) as Array<[keyof ScheduleForm, string]>) {
    if (String(saved[field]) !== String(form[field])) out[key] = form[field];
  }
  return out;
}

/** "Lần chạy gần nhất: 28/09 09:00 (gửi 12 mail)", or that it has not run yet. */
export function formatRun(run: ScheduleRun | undefined): string {
  if (!run) return 'Chưa chạy lần nào';
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(run.at);
  const when = m ? `${m[3]}/${m[2]} ${m[4]}:${m[5]}` : run.at;
  return `Lần chạy gần nhất: ${when} (${run.summary}${run.ok ? '' : ', có lỗi'})`;
}
