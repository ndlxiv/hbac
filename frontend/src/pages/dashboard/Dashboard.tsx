import { AlertTriangle, PieChart, RefreshCw, TrendingUp } from 'lucide-react';
import { useMemo } from 'react';
import { useDashboard } from '../../services/queries';

export function Dashboard() {
  // React Query keeps the previous data on screen while refetching, so the
  // refresh button no longer blanks the page.
  const { data, isPending: loading, isFetching, refetch } = useDashboard();

  const topDebtors = useMemo(() => (data?.byMember ?? []).filter((m) => m.totalDebt > 0), [data]);
  /** Bar scale reference; >= 1 so an empty list cannot divide by zero. */
  const maxDebt = useMemo(() => topDebtors.reduce((mx, m) => Math.max(mx, m.totalDebt), 1), [topDebtors]);

  if (loading) {
    return (
      <div className="w-full animate-pulse space-y-4">
        <div className="mb-2 flex items-end justify-between">
          <div className="h-6 w-32 rounded bg-slate-200 dark:bg-navy-800" />
          <div className="h-8 w-8 rounded-full bg-slate-200 dark:bg-navy-800" />
        </div>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <div className="h-20 rounded-2xl border border-slate-100 bg-white dark:border-navy-700 dark:bg-navy-800" />
          <div className="h-20 rounded-2xl border border-slate-100 bg-white dark:border-navy-700 dark:bg-navy-800" />
          <div className="col-span-2 h-20 rounded-2xl border border-slate-100 bg-white dark:border-navy-700 dark:bg-navy-800" />
        </div>
        <div className="mt-4 space-y-2">
          <div className="mb-2 h-4 w-32 rounded bg-slate-200 dark:bg-navy-800" />
          <div className="h-16 rounded-2xl border border-slate-100 bg-white dark:border-navy-700 dark:bg-navy-800" />
          <div className="h-16 rounded-2xl border border-slate-100 bg-white dark:border-navy-700 dark:bg-navy-800" />
        </div>
      </div>
    );
  }

  if (!data) return <div className="p-10 text-center text-slate-400">Lỗi tải dữ liệu</div>;

  return (
    <div className="w-full space-y-5">
      <div className="mb-2 flex items-end justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold text-slate-800 dark:text-slate-100">
            <PieChart size={20} className="text-brand-600 dark:text-brand-400" /> Tổng quan
          </h2>
          <p className="text-xs text-slate-400 dark:text-slate-500">Số liệu tài chính quỹ</p>
        </div>
        <button
          onClick={() => void refetch()}
          disabled={isFetching}
          aria-label="Tải lại"
          className="rounded-full bg-white p-2 text-brand-600 shadow-sm transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-60 dark:bg-navy-800 dark:text-brand-400 dark:hover:bg-navy-700"
        >
          <RefreshCw size={16} className={isFetching ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* Four stat tiles — one row on desktop, 2x2 on mobile. */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Tổng nợ</p>
          <p className="mt-1 text-lg font-bold text-slate-800 dark:text-slate-100">
            {data.stats.totalDebt.toLocaleString()}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
          <p className="text-[11px] font-bold uppercase tracking-wide text-rose-400">Quá hạn</p>
          <p className="mt-1 text-lg font-bold text-rose-500">{data.stats.overdueCount} khoản</p>
        </div>
        <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4 dark:border-emerald-500/20 dark:bg-emerald-500/10">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
            <TrendingUp size={13} /> Đã thu (Tháng này)
          </p>
          <p className="mt-1 text-lg font-bold text-emerald-700 dark:text-emerald-300">
            {data.stats.paidAmount.toLocaleString()} đ
          </p>
        </div>
        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
          <p className="text-[11px] font-bold uppercase tracking-wide text-brand-500 dark:text-brand-400">
            Người còn nợ
          </p>
          <p className="mt-1 text-lg font-bold text-slate-800 dark:text-slate-100">{topDebtors.length}</p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-7">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">Top nợ</h3>
          <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
            {topDebtors.slice(0, 8).map((m) => (
              <div key={m.memberId} className="flex items-center gap-3">
                <span className="w-24 shrink-0 truncate text-sm font-medium text-slate-700 dark:text-slate-200 sm:w-32">
                  {m.memberName}
                </span>
                <div className="h-3.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-navy-900">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-brand-500 to-brand-400"
                    style={{ width: `${Math.max(4, Math.round((m.totalDebt / maxDebt) * 100))}%` }}
                  />
                </div>
                <span className="w-20 shrink-0 text-right text-sm font-bold text-slate-800 dark:text-slate-100 sm:w-24">
                  {m.totalDebt.toLocaleString()}
                </span>
              </div>
            ))}
            {topDebtors.length === 0 && (
              <div className="py-6 text-center text-xs text-slate-400">Không có khoản nợ nào 🎉</div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5">
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
            <AlertTriangle size={14} className="text-rose-500" /> Cần nhắc nhở
          </h3>
          <div className="max-h-[440px] space-y-2 overflow-y-auto rounded-2xl border border-slate-100 bg-white p-2 shadow-sm dark:border-navy-700 dark:bg-navy-800">
            {data.overdueDebts.map((d, i) => (
              <div
                key={`${d.billId}-${d.memberName}-${i}`}
                className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 dark:border-rose-500/40 dark:bg-rose-500/15"
              >
                <div className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  {d.memberName || 'Unknown'}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {d.description} • {d.amount.toLocaleString()} đ
                </div>
                <div className="mt-0.5 flex items-center gap-1 text-xs font-bold text-rose-600 dark:text-rose-400">
                  <AlertTriangle size={12} /> Quá hạn {d.daysOverdue} ngày
                </div>
              </div>
            ))}
            {data.overdueDebts.length === 0 && (
              <div className="py-6 text-center text-xs text-slate-400">Không có khoản quá hạn 🎉</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
