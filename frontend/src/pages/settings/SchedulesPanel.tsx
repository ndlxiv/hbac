import { friendlyError, parseReminderOffsets, REMINDER_OFFSET_CHOICES, storeReminderOffsets, type NotificationKind, type ScheduleJob, type ScheduleRun, type Settings } from '@hbac/contract';
import { Clock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as ui from '../../components/ui/styles';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useScheduleRuns, useUpdateSettings } from '../../services/queries';
import { formatRun, scheduleForm, scheduleChanges, type ScheduleForm } from './schedule-form';
import { Select } from '../../components/ui/Select';
import { SaveBar, SettingsCard } from './settings-ui';
import { Switch } from '../../components/ui/Switch';
import { useMailedKinds } from './use-mailed-kinds';

const HOURS = Array.from({ length: 24 }, (_, h) => h);

function HourSelect({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={`${ui.field} pr-9`}>
      {HOURS.map((h) => (
        <option key={h} value={String(h)}>{`${String(h).padStart(2, '0')}:00`}</option>
      ))}
    </Select>
  );
}

function NumberField({ id, label, value, min, max, onChange }: { id: string; label: string; value: string; min: number; max: number; onChange: (v: string) => void }) {
  return (
    <div>
      <label htmlFor={id} className={ui.label}>{label}</label>
      <input id={id} type="number" inputMode="numeric" min={min} max={max} value={value} onChange={(e) => onChange(e.target.value)} className={ui.field} />
    </div>
  );
}

/** Each job's fields side by side from sm. */
const COLS = { 1: '', 2: 'sm:grid-cols-2', 4: 'sm:grid-cols-2 lg:grid-cols-4' } as const;

/** The switches are saved as pressed; only the hours and days wait for the save bar. */
const SWITCHES = ['reminderOn', 'tasksOn', 'eventsOn'] as const;
type SwitchField = (typeof SWITCHES)[number];
const SWITCH_KEY: Record<SwitchField, string> = {
  reminderOn: 'AUTO_REMINDER_ENABLED',
  tasksOn: 'TASK_REMINDER_ENABLED',
  eventsOn: 'EVENT_REMINDER_ENABLED',
};

/** The moments before the start a reminder is sent at: ticks, saved with the bar. */
function OffsetChoices({ testId, value, onChange }: { testId: string; value: string; onChange: (v: string) => void }) {
  const chosen = parseReminderOffsets(value);
  return (
    <fieldset>
      <legend className={ui.label}>Nhắc trước</legend>
      <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1" data-testid={testId}>
        {REMINDER_OFFSET_CHOICES.map((c) => (
          <label key={c.minutes} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={chosen.includes(c.minutes)}
              onChange={(e) => onChange(storeReminderOffsets(e.target.checked ? [...chosen, c.minutes] : chosen.filter((m) => m !== c.minutes)))}
              className="h-5 w-5 accent-brand-700"
            />
            {c.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * One job as a row of Cài đặt (Plan DN, after Claude's Thông báo): its name, what it does and its switch at the right;
 * when on, its hour and days under it and when it last ran.
 */
function Job({ job, title, about, on, busy, onToggle, run, cols, mail, children }: {
  job: ScheduleJob;
  title: string;
  about: string;
  on: boolean;
  busy: boolean;
  onToggle: (v: boolean) => void;
  run: ScheduleRun | undefined;
  cols: keyof typeof COLS;
  /** The mail switch of the notification this reminder raises; off with the reminder. */
  mail?: { on: boolean; busy: boolean; onToggle: (v: boolean) => void };
  children: React.ReactNode;
}) {
  return (
    <div className="border-b border-slate-100 px-4 py-4 last:border-b-0 sm:px-6 sm:py-5 dark:border-navy-700" data-testid={`job-${job}`}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 lg:gap-6">
        <div>
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</p>
          <p className="mt-1 text-[13px] leading-5 text-slate-500 dark:text-slate-400">{about}</p>
        </div>
        <Switch on={on} label={title} disabled={busy} onChange={onToggle} />
      </div>
      {on && <div className={`mt-4 grid gap-3 ${COLS[cols]}`}>{children}</div>}
      {mail && (
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Gửi kèm mail</p>
            <p className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{on ? 'Mail đi cùng thông báo trong app.' : 'Bật nhắc để gửi mail.'}</p>
          </div>
          <Switch on={mail.on && on} label={`Gửi kèm mail: ${title}`} disabled={!on || mail.busy} onChange={mail.onToggle} />
        </div>
      )}
      <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
        <Clock size={14} className="shrink-0" aria-hidden /> {on ? formatRun(run) : 'Đang tắt'}
      </p>
    </div>
  );
}

/**
 * The automatic jobs (Plan X1), in Cài đặt → Thông báo tự động since Plan DN: a switch saves at once, the hours
 * (Vietnam time) and days through the card's save bar. The server checks every hour and starts each job at its hour,
 * so a change takes effect without a deploy.
 */
export function SchedulesPanel({ settings }: { settings: Settings }) {
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const { data: runs } = useScheduleRuns();
  const save = useUpdateSettings();
  const mailed = useMailedKinds(settings);
  const mailOf = (kind: NotificationKind, title: string) => ({ on: mailed.chosen.includes(kind), busy: mailed.saving, onToggle: (v: boolean) => mailed.toggle(kind, title, v) });
  const [saved, setSaved] = useState<ScheduleForm>(() => scheduleForm(settings.configs));
  const [form, setForm] = useState<ScheduleForm>(saved);
  const [toggling, setToggling] = useState<SwitchField | null>(null);
  // Fresh settings from the server (after a save, or a refetch) become the saved values; the fields follow them only
  // when nothing is being edited, so a refetch never overwrites typing. The switches always follow.
  const latest = useRef({ saved, form });
  latest.current = { saved, form };
  useEffect(() => {
    const fresh = scheduleForm(settings.configs);
    const editing = Object.keys(fieldChanges(latest.current.saved, latest.current.form)).length > 0;
    setSaved(fresh);
    setForm((f) => (editing ? { ...f, ...pickSwitches(fresh) } : fresh));
  }, [settings]);

  const changes = fieldChanges(saved, form);
  const dirty = Object.keys(changes).length > 0;
  const set = (patch: Partial<ScheduleForm>) => setForm((f) => ({ ...f, ...patch }));
  const run = (job: ScheduleJob) => runs?.find((r) => r.job === job);

  const toggle = (field: SwitchField, title: string) => async (on: boolean) => {
    set({ [field]: on });
    setToggling(field);
    try {
      await save.mutateAsync({ [SWITCH_KEY[field]]: on });
      toast.success(on ? `Đã bật ${title.toLowerCase()}` : `Đã tắt ${title.toLowerCase()}`);
    } catch (e) {
      set({ [field]: !on });
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setToggling(null);
    }
  };
  const job = (field: SwitchField, title: string) => ({ title, on: form[field], busy: toggling !== null, onToggle: (v: boolean) => void toggle(field, title)(v) });

  const submit = async () => {
    try {
      await save.mutateAsync(changes);
      toast.success('Đã lưu giờ chạy');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  return (
    <SettingsCard
      label="Nhắc theo lịch"
      title="Nhắc theo lịch"
      footer={<SaveBar dirty={dirty} saving={save.isPending && toggling === null} onSave={() => void submit()} onReset={() => setForm((f) => ({ ...saved, ...pickSwitches(f) }))} testId="jobs-save" />}
    >
      <p className="border-b border-slate-100 px-4 py-3 text-[13px] text-slate-500 sm:px-6 dark:border-navy-700 dark:text-slate-400">
        Giờ Việt Nam. Hệ thống kiểm tra mỗi giờ, mỗi tác vụ chạy một lần mỗi ngày vào giờ đã chọn.
      </p>

      <Job job="reminder" about="Gửi mail cho người chưa thanh toán quá hạn, kèm mã QR chuyển khoản. Gmail cho gửi khoảng 500 mail mỗi ngày, tính chung với đợt gửi mail." run={run('reminder')} cols={4} {...job('reminderOn', 'Nhắc thanh toán qua email')}>
        <div>
          <label htmlFor="reminder-hour" className={ui.label}>Giờ gửi</label>
          <HourSelect id="reminder-hour" value={form.reminderHour} onChange={(v) => set({ reminderHour: v })} />
        </div>
        <NumberField id="reminder-after" label="Quá hạn sau (ngày)" value={form.reminderAfter} min={0} max={60} onChange={(v) => set({ reminderAfter: v })} />
        <NumberField id="reminder-every" label="Nhắc lại mỗi (ngày)" value={form.reminderEvery} min={1} max={30} onChange={(v) => set({ reminderEvery: v })} />
        <NumberField id="reminder-max" label="Tối đa (lần, 0 = không giới hạn)" value={form.reminderMax} min={0} max={20} onChange={(v) => set({ reminderMax: v })} />
      </Job>

      <Job job="tasks" about="Thông báo cho người được giao: việc có giờ nhắc trước giờ hạn, việc chỉ có ngày nhắc vào giờ đã chọn." run={run('tasks')} cols={2} mail={mailOf('TASK_DUE', 'Nhắc hạn công việc')} {...job('tasksOn', 'Nhắc hạn công việc')}>
        <div className="sm:col-span-2">
          <OffsetChoices testId="tasks-offsets" value={form.tasksOffsets} onChange={(v) => set({ tasksOffsets: v })} />
        </div>
        <div>
          <label htmlFor="tasks-hour" className={ui.label}>Việc chỉ có ngày: giờ nhắc</label>
          <HourSelect id="tasks-hour" value={form.tasksHour} onChange={(v) => set({ tasksHour: v })} />
        </div>
        <NumberField id="tasks-before" label="Việc chỉ có ngày: nhắc trước (ngày)" value={form.tasksBefore} min={0} max={14} onChange={(v) => set({ tasksBefore: v })} />
      </Job>

      <Job job="events" about="Nhắc người được mời, trừ người đã điểm danh, vào mốc chọn trước giờ bắt đầu." run={run('events')} cols={1} mail={mailOf('EVENT_REMINDER', 'Nhắc trước sự kiện')} {...job('eventsOn', 'Nhắc trước sự kiện')}>
        <OffsetChoices testId="events-offsets" value={form.eventsOffsets} onChange={(v) => set({ eventsOffsets: v })} />
      </Job>
    </SettingsCard>
  );
}

const pickSwitches = (f: ScheduleForm): Pick<ScheduleForm, SwitchField> =>
  ({ reminderOn: f.reminderOn, tasksOn: f.tasksOn, eventsOn: f.eventsOn });

/** What the save bar saves: the hours and days changed, never a switch (saved as pressed). */
function fieldChanges(saved: ScheduleForm, form: ScheduleForm): Record<string, string | boolean> {
  const all = scheduleChanges(saved, form);
  for (const f of SWITCHES) delete all[SWITCH_KEY[f]];
  return all;
}
