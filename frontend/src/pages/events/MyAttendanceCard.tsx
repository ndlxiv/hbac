import { ATTENDANCE_LABEL } from '@hbac/contract';
import type { AttendanceStatus } from '@hbac/contract';
import { CalendarCheck } from 'lucide-react';
import { wallTime } from '../../lib/format';
import { useMyAttendance } from '../../services/queries';

const CHIP: Record<AttendanceStatus, { label: string; cls: string }> = {
  present: { label: ATTENDANCE_LABEL.present, cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  late: { label: ATTENDANCE_LABEL.late, cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  absent: { label: ATTENDANCE_LABEL.absent, cls: 'bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-300' },
};

/** The member's own attendance, on their profile (no separate page). Hidden until there is any. */
export function MyAttendanceCard() {
  const { data } = useMyAttendance();
  if (!data || data.length === 0) return null;
  const attended = data.filter((r) => r.status !== 'absent').length;

  return (
    <div className="rounded-2xl border border-slate-100 bg-white p-5 dark:border-navy-700 dark:bg-navy-800" data-testid="my-attendance">
      <h3 className="flex items-center justify-between gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
        <span className="flex items-center gap-2">
          <CalendarCheck size={16} className="text-brand-700 dark:text-brand-400" /> Điểm danh
        </span>
        <span className="text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
          Tham gia {attended}/{data.length}
        </span>
      </h3>
      <ul className="mt-3 divide-y divide-slate-100 dark:divide-navy-700/60">
        {data.map((r) => (
          <li key={r.eventId} className="flex items-center gap-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-700 dark:text-slate-200">{r.title}</p>
              <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">{wallTime(r.startsAt)}</p>
            </div>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${CHIP[r.status].cls}`}>{CHIP[r.status].label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
