import type { ReportRange } from '@hbac/contract';
import { ACTIVITY_PERIOD_LABEL, type ActivityPeriod, type MemberActivity } from '@hbac/contract';
import { useState } from 'react';
import * as ui from '../../components/ui/styles';
import { useMemberActivity } from '../../services/queries';
import { monthLabel, onTimeRate, pct, rateTone, vnd } from './activity-format';
import { ErrorState } from '../../components/ui/StatePanel';
import { Spinner } from '../../components/ui/Spinner';

const PERIODS = Object.keys(ACTIVITY_PERIOD_LABEL) as ActivityPeriod[];

const TONE: Record<ReturnType<typeof rateTone>, string> = {
  good: 'text-emerald-700 dark:text-emerald-400',
  fair: 'text-amber-700 dark:text-amber-400',
  low: 'text-rose-600 dark:text-rose-400',
  none: 'text-slate-500 dark:text-slate-400',
};

/** Period chips, shared by the member panel and the club table. */
export function PeriodPicker({ value, onChange }: { value: ActivityPeriod; onChange: (p: ActivityPeriod) => void }) {
  return (
    // A segmented bar, as the app's tabs (Plan BD).
    <div role="radiogroup" aria-label="Khoảng thời gian" className="no-scrollbar flex max-w-full gap-1 self-start overflow-x-auto rounded-xl bg-slate-100 p-1 dark:bg-navy-800">
      {PERIODS.map((p) => (
        <button
          key={p}
          type="button"
          role="radio"
          aria-checked={value === p}
          onClick={() => onChange(p)}
          className={`min-h-9 shrink-0 whitespace-nowrap rounded-lg px-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 ${
            value === p ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-brand-300' : 'text-slate-600 hover:text-slate-800 dark:text-slate-300 dark:hover:text-slate-100'
          }`}
        >
          {ACTIVITY_PERIOD_LABEL[p]}
        </button>
      ))}
    </div>
  );
}

function Line({ label, value, tone }: { label: string; value: string | number; tone?: string }) {
  return (
    <p className="flex items-baseline justify-between gap-3 text-sm">
      <span className="min-w-0 text-slate-500 dark:text-slate-400">{label}</span>
      <span className={`shrink-0 whitespace-nowrap font-semibold tabular-nums ${tone ?? 'text-slate-700 dark:text-slate-200'}`}>{value}</span>
    </p>
  );
}

/** One of the three, as drawn (Plan BF): a small title, the figure with what it counts beside it, a bar, then the lines. */
function Card({ title, big, bigTone, sub, subUnder = false, bar, children }: {
  title: string;
  big: string;
  bigTone?: string;
  sub: string;
  /** The words under the figure rather than beside it (a sum of money is too wide to share its line). */
  subUnder?: boolean;
  /** 0..1, green from 80% when `good`; none for money. */
  bar?: { value: number; good?: boolean };
  children: React.ReactNode;
}) {
  return (
    <section className={`${ui.card} space-y-2.5`}>
      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{title}</p>
      <p className={subUnder ? '' : 'flex flex-wrap items-baseline gap-x-2'}>
        <span className={`text-[32px] font-extrabold leading-10 tabular-nums ${bigTone ?? 'text-slate-900 dark:text-white'}`}>{big}</span>
        <span className={`text-sm text-slate-500 dark:text-slate-400 ${subUnder ? 'block' : ''}`}>{sub}</span>
      </p>
      {bar && (
        <div aria-hidden className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-navy-700">
          <div className={`h-full rounded-full ${bar.good && bar.value >= 0.8 ? 'bg-emerald-500' : 'bg-brand-600'}`} style={{ width: `${Math.round(Math.min(1, bar.value) * 100)}%` }} />
        </div>
      )}
      <div className="space-y-1.5">{children}</div>
    </section>
  );
}

/** Six months at a glance: how many expected events were attended, and tasks finished. */
function Months({ a, range }: { a: MemberActivity; range?: ReportRange }) {
  const maxTasks = Math.max(1, ...a.months.map((m) => m.tasksDone));
  return (
    <section className={ui.card}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">{range ? ({ day: 'Theo ngày', week: 'Theo tuần', month: 'Theo tháng' }[range.group ?? 'month']) : '6 tháng gần nhất'}</h2>
        <p className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-brand-500" /> Tỉ lệ có mặt</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-emerald-500" /> Việc xong</span>
        </p>
      </div>
      <div className={range ? "flex gap-3 overflow-x-auto" : "grid grid-cols-6 gap-2"}>
        {a.months.map((m) => {
          const rate = m.invited ? m.attended / m.invited : 0;
          return (
            <div key={m.month} className="flex min-w-10 flex-col items-center gap-1.5" title={`${m.attended}/${m.invited} buổi, ${m.tasksDone} task`}>
              <div className="flex h-24 w-full items-end justify-center gap-1">
                <div className="w-3 rounded-t bg-brand-500/90 sm:w-4" style={{ height: `${Math.max(m.invited ? 4 : 0, rate * 100)}%` }} />
                <div className="w-3 rounded-t bg-emerald-500/90 sm:w-4" style={{ height: `${Math.max(m.tasksDone ? 4 : 0, (m.tasksDone / maxTasks) * 100)}%` }} />
              </div>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{m.month.length === 10 ? m.month.slice(5).split('-').reverse().join('/') : monthLabel(m.month)}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** "Hoạt động": attendance, tasks and money for one member (Plan R part 2). */
export function ActivityPanel({ memberId, period: given, onPeriod, range }: {
  memberId: string;
  /** Held by the page when it shows the period beside its own tabs (a profile, Plan BF). */
  period?: ActivityPeriod;
  range?: ReportRange;
  onPeriod?: (p: ActivityPeriod) => void;
}) {
  const [own, setOwn] = useState<ActivityPeriod>('gen');
  const period = given ?? own;
  const setPeriod = onPeriod ?? setOwn;
  const { data: a, isPending, isError, refetch } = useMemberActivity(memberId, period, true, range);

  return (
    <div className="space-y-4" data-testid="activity-panel">
      {!range && !onPeriod && <PeriodPicker value={period} onChange={setPeriod} />}
      {isPending && <Spinner />}
      {isError && <ErrorState detail="Chưa tải được hoạt động của thành viên." retry={() => void refetch()} />}
      {a && (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <Card
              title="Tham gia"
              big={pct(a.attendance.rate)}
              sub={`có mặt ${a.attendance.present + a.attendance.late}/${a.attendance.invited} buổi`}
              bar={{ value: a.attendance.rate ?? 0, good: true }}
            >
              <Line label="Đúng giờ" value={a.attendance.present} />
              <Line label="Muộn" value={a.attendance.late} tone={a.attendance.late ? 'text-amber-700 dark:text-amber-400' : undefined} />
              <Line label="Vắng" value={a.attendance.absent} tone={a.attendance.absent ? 'text-rose-600 dark:text-rose-400' : undefined} />
              <Line label={`Họp (${a.meetings.present + a.meetings.late}/${a.meetings.invited})`} value={pct(a.meetings.rate)} tone={TONE[rateTone(a.meetings.rate)]} />
            </Card>
            <Card
              title="Công việc"
              big={String(a.tasks.done)}
              sub={`trên ${a.tasks.assigned} việc đã xong`}
              bar={{ value: a.tasks.assigned ? a.tasks.done / a.tasks.assigned : 0 }}
            >
              <Line
                label="Đúng hạn"
                value={a.tasks.doneWithDue ? `${pct(onTimeRate(a.tasks))} (${a.tasks.doneOnTime}/${a.tasks.doneWithDue})` : '–'}
                tone={TONE[rateTone(onTimeRate(a.tasks))]}
              />
              <Line label="Đang làm" value={a.tasks.open} />
              <Line label="Quá hạn" value={a.tasks.overdue} tone={a.tasks.overdue ? 'text-rose-600 dark:text-rose-400' : undefined} />
              <Line label="Dự án tham gia" value={a.tasks.projects} />
            </Card>
            <Card title="Chi tiêu" big={vnd(a.money.sharePaid)} sub="đã góp trong các khoản chung" subUnder>
              <Line label="Ứng cho người khác" value={vnd(a.money.frontedForOthers)} />
              <Line label="CLB hoàn / duyệt" value={`${vnd(a.money.reimbursePaid)} / ${vnd(a.money.reimburseApproved)}`} />
              <Line label="Cần thanh toán" value={vnd(a.money.owesNow)} tone={a.money.owesNow ? 'text-rose-600 dark:text-rose-400' : undefined} />
              <Line label="Trả sau trung bình" value={a.money.avgDaysToPay === null ? '–' : `${a.money.avgDaysToPay} ngày`} />
            </Card>
          </div>
          <Months a={a} range={range} />
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {range ? `${range.from.split('-').reverse().join('/')} đến ${range.to.split('-').reverse().join('/')}` : period === 'all' ? 'Toàn bộ thời gian' : `Tính từ ${a.from.split('-').reverse().join('/')}`}. Chỉ bạn và ban quản lý xem được.
          </p>
        </>
      )}
    </div>
  );
}
