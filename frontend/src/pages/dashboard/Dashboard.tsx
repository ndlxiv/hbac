import { ErrorState } from '../../components/ui/StatePanel';
import { useSearchParams } from 'react-router-dom';
import { RangeFilter, readDateRange, reportGroup } from '../../components/ui/RangeFilter';
import { friendlyError } from '@hbac/contract';
import { PartyPopper } from 'lucide-react';
import { Link } from 'react-router-dom';
import { paths } from '../../routes/paths';
import { useMemo, useState } from 'react';
import { AgingChart } from '../../components/charts/AgingChart';
import { MonthlyTrendChart } from '../../components/charts/MonthlyTrendChart';
import { TopDebtorsChart } from '../../components/charts/TopDebtorsChart';
import * as ui from '../../components/ui/styles';
import { StatCard } from '../../components/ui/StatCard';
import { formatCurrency } from '../../lib/format';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useBillAction, useDashboard } from '../../services/queries';

/** The fund's figures: the Quỹ tab of Thống kê (Plan X2), as drawn (Plan BF). */
export function Dashboard(_: { embedded?: boolean }) {
  // React Query keeps the previous data on screen while refetching, so the
  // refresh button no longer blanks the page.
  const [params] = useSearchParams();
  const range = readDateRange(params.get('range'));
  const group = range ? reportGroup(params.get('group')) : 'month';
  const { data, isPending: loading, isFetching, refetch } = useDashboard(range ? { ...range, group } : undefined);

  const topDebtors = useMemo(() => (data?.byMember ?? []).filter((m) => m.totalDebt > 0), [data]);
  const { can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  // The reminders by bill, moved here from Cài đặt → Công cụ (Plan Y); the debt report is on Thống kê's row.
  const mail = useBillAction();
  const [reminded, setReminded] = useState<Set<number>>(new Set());
  const remind = async (billId: number) => {
    if (!(await confirm(`Gửi email nhắc những người chưa trả Khoản #${billId}?`, { title: 'Nhắc thanh toán', confirmText: 'Gửi' }))) return;
    try {
      const r = await mail.mutateAsync({ billId, action: 'REMIND_UNPAID' });
      if (r.success) {
        toast.success(r.message);
        setReminded((s) => new Set(s).add(billId));
      } else toast.error(r.message);
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    }
  };

  const tiles = 'grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 xl:grid-cols-4 [&>*]:min-w-0';
  if (loading) {
    // The tiles' places are kept the same size, so nothing below moves when the figures arrive
    // (CLS 0.40 at 320 px, 17/10/2026).
    return (
      <div className="space-y-5" aria-busy="true">
        <RangeFilter grouping defaultLabel="Mặc định" />
        <div className={`${tiles} animate-pulse`}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-[106px] rounded-2xl border border-slate-100 bg-white dark:border-navy-700 dark:bg-navy-800" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) return (
    <div className="space-y-4">
      <RangeFilter grouping defaultLabel="Mặc định" />
      <ErrorState detail="Chưa tải được số liệu quỹ." retry={() => void refetch()} />
    </div>
  );
  const s = data.stats;

  return (
    <div className="space-y-5" data-fetching={isFetching || undefined}>
      <RangeFilter grouping defaultLabel="Mặc định" />
      {/* Four figures, as drawn (Plan BF): one row on a computer, 2x2 on a phone. */}
      <div className={tiles}>
        <StatCard label="Tổng chưa thanh toán" value={formatCurrency(s.totalDebt)} sub={`${s.debtCount} khoản, gồm cả người đã rời hoặc bị khoá`} />
        <StatCard label="Quá hạn" value={formatCurrency(s.overdueAmount)} tone={s.overdueCount ? 'danger' : 'plain'} sub={`${s.overdueCount} khoản`} />
        <StatCard label={range ? "Đã thu trong kỳ" : "Đã thu tháng này"} value={formatCurrency(s.paidAmount)} tone="success" sub={`${s.paidCount} khoản`} />
        <StatCard label="Người chưa thanh toán" value={topDebtors.length} sub={`trên ${s.members} người`} />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start [&>*]:min-w-0">
        <MonthlyTrendChart group={group} data={data.monthly} isFetching={isFetching} />
        <section className={`${ui.card} !p-0 overflow-hidden`} aria-labelledby="fund-remind">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-navy-700">
            <h2 id="fund-remind" className="text-sm font-bold text-slate-800 dark:text-slate-100">Cần nhắc nhở</h2>
            {s.overdueCount > 0 && <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">{s.overdueCount} khoản</span>}
          </div>
          <ul className="max-h-[22rem] divide-y divide-slate-100 overflow-y-auto dark:divide-navy-700">
            {data.overdueDebts.map((d, i) => (
              <li key={`${d.billId}-${d.memberName}-${i}`} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-800 dark:text-slate-100">{d.memberName || 'Không rõ'}</p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">{d.description}, {formatCurrency(d.amount)}</p>
                  <p className="text-xs font-semibold text-rose-700 dark:text-rose-400">Quá hạn {d.daysOverdue} ngày</p>
                </div>
                {can('bills.approve') && (
                  <button
                    type="button"
                    onClick={() => void remind(d.billId)}
                    disabled={mail.isPending || reminded.has(d.billId)}
                    className={`${ui.button.secondarySm} shrink-0 whitespace-nowrap`}
                  >
                    {reminded.has(d.billId) ? 'Đã nhắc' : `Nhắc khoản #${d.billId}`}
                  </button>
                )}
              </li>
            ))}
            {data.overdueDebts.length === 0 && (
              <li className="flex items-center justify-center gap-1.5 py-8 text-sm text-slate-500 dark:text-slate-400"><PartyPopper size={15} aria-hidden /> Không có khoản quá hạn</li>
            )}
          </ul>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start [&>*]:min-w-0">
        {/* The club fund (reimbursements, Plan R): what it still owes, and where to pay it back. */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 dark:border-amber-500/30 dark:bg-amber-500/10">
          <div>
            <p className="text-xs font-bold text-amber-800 dark:text-amber-300">Quỹ CLB cần hoàn</p>
            <p className="text-2xl font-extrabold tabular-nums text-amber-800 dark:text-amber-200">{formatCurrency(data.reimburse.owed)}</p>
            <p className="text-xs text-amber-800 dark:text-amber-300">
              {data.reimburse.owedCount} khoản{data.reimburse.paidThisMonth > 0 ? `, đã hoàn ${formatCurrency(data.reimburse.paidThisMonth)} tháng này` : ''}
            </p>
          </div>
          <Link to={`${paths.approvals}?tab=refunds`} className={ui.button.secondarySm}>Mở Quỹ cần hoàn</Link>
        </div>
        <section className={`${ui.card} !p-0 overflow-hidden`} aria-labelledby="fund-tags" data-testid="by-tag">
          <div className="border-b border-slate-100 px-5 py-4 dark:border-navy-700">
            <h2 id="fund-tags" className="text-sm font-bold text-slate-800 dark:text-slate-100">Chi theo sự kiện, dự án</h2>
          </div>
          {data.byTag.length === 0 ? (
            <p className="px-5 py-6 text-center text-sm text-slate-500 dark:text-slate-400">Chưa có khoản nào gắn với sự kiện hoặc dự án</p>
          ) : (
            <ul className="space-y-3 px-5 py-4">
              {data.byTag.map((t) => (
                <li key={`${t.kind}-${t.id}`}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate">
                      <b className="text-slate-800 dark:text-slate-100">{t.name}</b>{' '}
                      <span className="text-slate-500 dark:text-slate-400">({t.kind === 'event' ? 'sự kiện' : 'dự án'}, {t.bills} khoản)</span>
                    </span>
                    <span className="shrink-0 font-bold tabular-nums text-slate-800 dark:text-slate-100">{formatCurrency(t.total)}</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-navy-700">
                    <div className="h-full rounded-full bg-brand-600" style={{ width: `${Math.max(3, (t.total / data.byTag[0]!.total) * 100)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Below the drawn part: how old the debts are, and who owes most. */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start [&>*]:min-w-0">
        <AgingChart data={data.aging} isFetching={isFetching} />
        <TopDebtorsChart data={topDebtors} isFetching={isFetching} />
      </div>
    </div>
  );
}
