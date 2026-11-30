import { friendlyError, type ScheduleJob, type ScheduleRun, type Settings } from '@hbac/contract';
import { Clock, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as ui from '../../components/ui/styles';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useScheduleRuns, useUpdateSettings } from '../../services/queries';
import { formatRun, scheduleForm, scheduleChanges, type ScheduleForm } from './schedule-form';
import { Select } from '../../components/ui/Select';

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

/** One job: what it does, its switch, its settings when on, and when it last ran. */
const COLS = { 1: '', 2: 'sm:grid-cols-2', 4: 'sm:grid-cols-2 lg:grid-cols-4' } as const;

/** One job, as drawn (Plan BF): a white tile, its switch, its settings in a row when on, when it last ran under a line. */
function Job({ job, title, about, on, onToggle, run, cols, children }: {
  job: ScheduleJob;
  title: string;
  about: string;
  on: boolean;
  onToggle: (v: boolean) => void;
  run: ScheduleRun | undefined;
  cols: keyof typeof COLS;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-navy-700 dark:bg-navy-800" data-testid={`job-${job}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">{title}</h3>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{about}</p>
        </div>
        <Switch on={on} label={title} onChange={onToggle} />
      </div>
      {on && <div className={`grid gap-3 ${COLS[cols]}`}>{children}</div>}
      <p className="flex items-center gap-1.5 border-t border-slate-100 pt-2.5 text-xs text-slate-500 dark:border-navy-700 dark:text-slate-400">
        <Clock size={14} className="shrink-0" aria-hidden /> {on ? formatRun(run) : 'Đang tắt'}
      </p>
    </section>
  );
}

/**
 * The automatic jobs (Plan X1): each one's switch, hour (Vietnam time) and
 * rhythm, saved together. The server runs a check every hour and starts each
 * job at its hour, so a change takes effect without a deploy.
 */
export function SchedulesPanel({ settings }: { settings: Settings }) {
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const { data: runs } = useScheduleRuns();
  const save = useUpdateSettings();
  const [saved, setSaved] = useState<ScheduleForm>(() => scheduleForm(settings.configs));
  const [form, setForm] = useState<ScheduleForm>(saved);
  // Fresh settings from the server (after a save, or a refetch) become the saved values; the form
  // follows them only when nothing is being edited, so a refetch never overwrites typing.
  const latest = useRef({ saved, form });
  latest.current = { saved, form };
  useEffect(() => {
    const fresh = scheduleForm(settings.configs);
    const editing = Object.keys(scheduleChanges(latest.current.saved, latest.current.form)).length > 0;
    setSaved(fresh);
    if (!editing) setForm(fresh);
  }, [settings]);

  const changes = scheduleChanges(saved, form);
  const dirty = Object.keys(changes).length > 0;
  const set = (patch: Partial<ScheduleForm>) => setForm((f) => ({ ...f, ...patch }));
  const run = (job: ScheduleJob) => runs?.find((r) => r.job === job);

  const submit = async () => {
    try {
      await save.mutateAsync(changes);
      toast.success('Đã lưu lịch tác vụ');
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  return (
    <section aria-labelledby="jobs-title" className={`${ui.card} !p-0 overflow-hidden`}>
      <div className="border-b border-slate-100 px-5 py-4 dark:border-navy-700">
        <h2 id="jobs-title" className="text-sm font-bold text-slate-800 dark:text-slate-100">Tác vụ tự động</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">Giờ Việt Nam. Hệ thống kiểm tra mỗi giờ, tác vụ chạy một lần mỗi ngày vào giờ đã chọn.</p>
      </div>
      <div className="space-y-4 p-5">

      <Job job="reminder" title="Nhắc thanh toán qua email" about="Gửi mail cho người chưa thanh toán quá hạn, kèm mã QR chuyển khoản." on={form.reminderOn} onToggle={(v) => set({ reminderOn: v })} run={run('reminder')} cols={4}>
        <div>
          <label htmlFor="reminder-hour" className={ui.label}>Giờ gửi</label>
          <HourSelect id="reminder-hour" value={form.reminderHour} onChange={(v) => set({ reminderHour: v })} />
        </div>
        <NumberField id="reminder-after" label="Quá hạn sau (ngày)" value={form.reminderAfter} min={0} max={60} onChange={(v) => set({ reminderAfter: v })} />
        <NumberField id="reminder-every" label="Nhắc lại mỗi (ngày)" value={form.reminderEvery} min={1} max={30} onChange={(v) => set({ reminderEvery: v })} />
        <NumberField id="reminder-max" label="Tối đa (lần, 0 = không giới hạn)" value={form.reminderMax} min={0} max={20} onChange={(v) => set({ reminderMax: v })} />
      </Job>
      <p className="-mt-1 text-xs text-slate-500 dark:text-slate-400">Gmail cho gửi khoảng 500 mail mỗi ngày, tính chung với đợt gửi mail.</p>

      <Job job="digest" title="Báo thanh toán chờ duyệt" about="Mỗi người ứng nhận một mail tóm tắt các khoản đang chờ họ xác nhận." on={form.digestOn} onToggle={(v) => set({ digestOn: v })} run={run('digest')} cols={1}>
        <div>
          <label htmlFor="digest-hour" className={ui.label}>Giờ gửi</label>
          <HourSelect id="digest-hour" value={form.digestHour} onChange={(v) => set({ digestHour: v })} />
        </div>
      </Job>

      <Job job="tasks" title="Nhắc hạn công việc" about="Thông báo trong app cho người được giao trước khi đến hạn." on={form.tasksOn} onToggle={(v) => set({ tasksOn: v })} run={run('tasks')} cols={2}>
        <div>
          <label htmlFor="tasks-hour" className={ui.label}>Giờ nhắc</label>
          <HourSelect id="tasks-hour" value={form.tasksHour} onChange={(v) => set({ tasksHour: v })} />
        </div>
        <NumberField id="tasks-before" label="Nhắc trước hạn (ngày)" value={form.tasksBefore} min={0} max={14} onChange={(v) => set({ tasksBefore: v })} />
      </Job>

      <Job job="events" title="Mail nhắc sự kiện" about="Mail và thông báo cho người được mời, trừ người đã điểm danh, trước sự kiện có bật ô Gửi mail nhắc trước." on={form.eventsOn} onToggle={(v) => set({ eventsOn: v })} run={run('events')} cols={2}>
        <div>
          <label htmlFor="events-hour" className={ui.label}>Giờ gửi</label>
          <HourSelect id="events-hour" value={form.eventsHour} onChange={(v) => set({ eventsHour: v })} />
        </div>
        <NumberField id="events-before" label="Nhắc trước sự kiện (ngày)" value={form.eventsBefore} min={0} max={14} onChange={(v) => set({ eventsBefore: v })} />
      </Job>

      <button type="button" onClick={() => void submit()} disabled={!dirty || save.isPending} className={`${ui.button.primary} w-full`}>
        {save.isPending && <Loader2 size={16} className="animate-spin" aria-hidden />} {dirty ? 'Lưu lịch tác vụ' : 'Đã lưu'}
      </button>
      </div>
    </section>
  );
}
