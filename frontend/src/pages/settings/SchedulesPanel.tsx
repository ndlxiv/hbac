import { friendlyError, type ScheduleJob, type ScheduleRun, type Settings } from '@hbac/contract';
import { Clock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as ui from '../../components/ui/styles';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useScheduleRuns, useUpdateSettings } from '../../services/queries';
import { formatRun, scheduleForm, scheduleChanges, type ScheduleForm } from './schedule-form';
import { Select } from '../../components/ui/Select';
import { SaveBar, SettingsCard } from './settings-ui';

const HOURS = Array.from({ length: 24 }, (_, h) => h);

export function Switch({ on, label, onChange, disabled = false }: { on: boolean; label: string; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${on ? 'bg-brand-700' : 'bg-slate-300 dark:bg-navy-600'}`}
    >
      <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : 'translate-x-0.5'}`} />
    </button>
  );
}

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
const SWITCHES = ['reminderOn', 'digestOn', 'tasksOn', 'eventsOn'] as const;
type SwitchField = (typeof SWITCHES)[number];
const SWITCH_KEY: Record<SwitchField, string> = {
  reminderOn: 'AUTO_REMINDER_ENABLED',
  digestOn: 'ADMIN_REPORT_ENABLED',
  tasksOn: 'TASK_REMINDER_ENABLED',
  eventsOn: 'EVENT_REMINDER_ENABLED',
};

/**
 * One job as a row of Cài đặt (Plan DN, after Claude's Thông báo): its name, what it does and its switch at the right;
 * when on, its hour and days under it and when it last ran.
 */
function Job({ job, title, about, on, busy, onToggle, run, cols, children }: {
  job: ScheduleJob;
  title: string;
  about: string;
  on: boolean;
  busy: boolean;
  onToggle: (v: boolean) => void;
  run: ScheduleRun | undefined;
  cols: keyof typeof COLS;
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
      label="Tác vụ tự động"
      title="Tác vụ tự động"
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

      <Job job="digest" about="Mỗi người ứng nhận một mail tóm tắt các khoản đang chờ họ xác nhận." run={run('digest')} cols={1} {...job('digestOn', 'Báo thanh toán chờ duyệt')}>
        <div>
          <label htmlFor="digest-hour" className={ui.label}>Giờ gửi</label>
          <HourSelect id="digest-hour" value={form.digestHour} onChange={(v) => set({ digestHour: v })} />
        </div>
      </Job>

      <Job job="tasks" about="Thông báo trong app cho người được giao trước khi đến hạn." run={run('tasks')} cols={2} {...job('tasksOn', 'Nhắc hạn công việc')}>
        <div>
          <label htmlFor="tasks-hour" className={ui.label}>Giờ nhắc</label>
          <HourSelect id="tasks-hour" value={form.tasksHour} onChange={(v) => set({ tasksHour: v })} />
        </div>
        <NumberField id="tasks-before" label="Nhắc trước hạn (ngày)" value={form.tasksBefore} min={0} max={14} onChange={(v) => set({ tasksBefore: v })} />
      </Job>

      <Job job="events" about="Mail và thông báo cho người được mời, trừ người đã điểm danh, trước sự kiện có bật ô Gửi mail nhắc trước." run={run('events')} cols={2} {...job('eventsOn', 'Mail nhắc sự kiện')}>
        <div>
          <label htmlFor="events-hour" className={ui.label}>Giờ gửi</label>
          <HourSelect id="events-hour" value={form.eventsHour} onChange={(v) => set({ eventsHour: v })} />
        </div>
        <NumberField id="events-before" label="Nhắc trước sự kiện (ngày)" value={form.eventsBefore} min={0} max={14} onChange={(v) => set({ eventsBefore: v })} />
      </Job>
    </SettingsCard>
  );
}

const pickSwitches = (f: ScheduleForm): Pick<ScheduleForm, SwitchField> =>
  ({ reminderOn: f.reminderOn, digestOn: f.digestOn, tasksOn: f.tasksOn, eventsOn: f.eventsOn });

/** What the save bar saves: the hours and days changed, never a switch (saved as pressed). */
function fieldChanges(saved: ScheduleForm, form: ScheduleForm): Record<string, string | boolean> {
  const all = scheduleChanges(saved, form);
  for (const f of SWITCHES) delete all[SWITCH_KEY[f]];
  return all;
}
