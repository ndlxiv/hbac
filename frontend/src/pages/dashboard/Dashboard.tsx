import { friendlyError } from '@hbac/contract';
import { AlertTriangle, Bell, FileText, HandCoins, Loader2, PieChart, RefreshCw, Tag, TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AgingChart } from '../../components/charts/AgingChart';
import { MonthlyTrendChart } from '../../components/charts/MonthlyTrendChart';
import { TopDebtorsChart } from '../../components/charts/TopDebtorsChart';
import * as ui from '../../components/ui/styles';
import { useAuth } from '../../contexts/auth';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { useBillAction, useDashboard, useUnpaidDebtSummary } from '../../services/queries';
import { DebtReportModal } from './DebtReportModal';

/** The fund's figures. `embedded`: the Quỹ tab of Thống kê, which already names the page (Plan X2). */
export function Dashboard({ embedded = false }: { embedded?: boolean }) {
  // React Query keeps the previous data on screen while refetching, so the
  // refresh button no longer blanks the page.
  const { data, isPending: loading, isFetching, refetch } = useDashboard();

  const topDebtors = useMemo(() => (data?.byMember ?? []).filter((m) => m.totalDebt > 0), [data]);
  const { can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const handleAuthError = useAuthGuard();
  // The per-person debt report and the reminders by bill, moved here from Cài đặt → Công cụ (Plan Y).
  const [reportOpen, setReportOpen] = useState(false);
  const report = useUnpaidDebtSummary(reportOpen);
  const mail = useBillAction();
  const [reminded, setReminded] = useState<Set<number>>(new Set());
  const remind = async (billId: number) => {
    if (!(await confirm(`Gửi email nhắc những người chưa trả Bill #${billId}?`, { title: 'Nhắc nợ', confirmText: 'Gửi' }))) return;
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

  if (loading) {
    return (
      <div className={`${ui.page.manage} animate-pulse space-y-4`}>
        <div className="mb-2 flex items-end justify-between">
          <div className="h-6 w-32 rounded bg-slate-200 dark:bg-navy-800" />
          <div className="h-8 w-8 rounded-full bg-slate-200 dark:bg-navy-800" />
        </div>
        <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 xl:grid-cols-4 [&>*]:min-w-0">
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

  if (!data) return <div className="p-10 text-center text-slate-500 dark:text-slate-400">Lỗi tải dữ liệu</div>;

  return (
    <div className={`${ui.page.manage} space-y-5`}>
      <div className="mb-2 flex items-end justify-between">
        <div>
          {!embedded && (
            <h2 className="flex items-center gap-2 text-xl font-bold text-slate-800 dark:text-slate-100">
              <PieChart size={20} className="text-brand-700 dark:text-brand-400" /> Tổng quan
            </h2>
          )}
          <p className="text-xs text-slate-500 dark:text-slate-400">Số liệu tài chính quỹ</p>
        </div>
        <div className="flex items-center gap-2">
        <button type="button" onClick={() => setReportOpen(true)} disabled={report.isFetching} className={ui.button.secondarySm}>
          {report.isFetching ? <Loader2 size={15} className="animate-spin" /> : <FileText size={15} />} Báo cáo nợ
        </button>
        <button
          onClick={() => void refetch()}
          disabled={isFetching}
          aria-label="Tải lại"
          className="rounded-full bg-white p-2 text-brand-700 shadow-sm transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 disabled:opacity-60 dark:bg-navy-800 dark:text-brand-400 dark:hover:bg-navy-700"
        >
          <RefreshCw size={16} className={isFetching ? 'animate-spin' : ''} />
        </button>
        </div>
      </div>

      {/* Four stat tiles — one row on desktop, 2x2 on mobile. */}
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 xl:grid-cols-4 [&>*]:min-w-0">
        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Tổng nợ</p>
          <p className="mt-1 text-lg font-bold text-slate-800 dark:text-slate-100">
            {data.stats.totalDebt.toLocaleString()}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
          <p className="text-[11px] font-bold uppercase tracking-wide text-rose-600 dark:text-rose-400">Quá hạn</p>
          <p className="mt-1 text-lg font-bold text-rose-600 dark:text-rose-400">{data.stats.overdueCount} khoản</p>
        </div>
        <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4 dark:border-emerald-500/20 dark:bg-emerald-500/10">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
            <TrendingUp size={13} /> Đã thu (Tháng này)
          </p>
          <p className="mt-1 text-lg font-bold text-emerald-700 dark:text-emerald-300">
            {data.stats.paidAmount.toLocaleString()} đ
          </p>
        </div>
        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
          <p className="text-[11px] font-bold uppercase tracking-wide text-brand-700 dark:text-brand-400">
            Người còn nợ
          </p>
          <p className="mt-1 text-lg font-bold text-slate-800 dark:text-slate-100">{topDebtors.length}</p>
        </div>
      </div>

      {/* The club fund (reimbursements) and money per event or project (Plan R). */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start [&>*]:min-w-0">
        <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 lg:col-span-5 [&>*]:min-w-0">
          <div className="rounded-2xl border border-amber-100 bg-amber-50 p-4 dark:border-amber-500/20 dark:bg-amber-500/10">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400">
              <HandCoins size={13} /> Quỹ CLB cần hoàn
            </p>
            <p className="mt-1 text-lg font-bold text-amber-700 dark:text-amber-300">{data.reimburse.owed.toLocaleString('vi-VN')} đ</p>
            <p className="text-xs text-amber-700 dark:text-amber-300/70">{data.reimburse.owedCount} khoản</p>
          </div>
          <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Đã hoàn (tháng này)</p>
            <p className="mt-1 text-lg font-bold text-slate-800 dark:text-slate-100">{data.reimburse.paidThisMonth.toLocaleString('vi-VN')} đ</p>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm lg:col-span-7 dark:border-navy-700 dark:bg-navy-800" data-testid="by-tag">
          <h2 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-700 dark:text-slate-200">
            <Tag size={14} className="text-brand-700 dark:text-brand-300" /> Chi theo sự kiện, dự án
          </h2>
          {data.byTag.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">Chưa có bill nào gắn với sự kiện hoặc dự án</p>
          ) : (
            <ul className="space-y-2.5">
              {data.byTag.map((t) => (
                <li key={`${t.kind}-${t.id}`}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate font-semibold text-slate-700 dark:text-slate-200">
                      {t.name} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">· {t.kind === 'event' ? 'sự kiện' : 'dự án'}, {t.bills} khoản</span>
                    </span>
                    <span className="shrink-0 font-bold tabular-nums text-slate-800 dark:text-slate-100">{t.total.toLocaleString('vi-VN')} đ</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-navy-700">
                    <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.max(3, (t.total / data.byTag[0]!.total) * 100)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Charts. Two comparably-weighted panels, then the roster split. */}
      <div className="grid gap-4 lg:grid-cols-2">
        <MonthlyTrendChart data={data.monthly} isFetching={isFetching} />
        <AgingChart data={data.aging} isFetching={isFetching} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start [&>*]:min-w-0">
        <div className="lg:col-span-7">
          <TopDebtorsChart data={topDebtors} isFetching={isFetching} />
        </div>

        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
            <h2 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-700 dark:text-slate-200">
              <AlertTriangle size={14} className="text-rose-600 dark:text-rose-400" /> Cần nhắc nhở
            </h2>
            <div className="max-h-[300px] space-y-2 overflow-y-auto">
              {data.overdueDebts.map((d, i) => (
                <div
                  key={`${d.billId}-${d.memberName}-${i}`}
                  className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 dark:border-rose-500/40 dark:bg-rose-500/15"
                >
                  <div className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    {d.memberName || 'Unknown'}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {d.description} • {d.amount.toLocaleString('vi-VN')} đ
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 text-xs font-bold text-rose-600 dark:text-rose-400">
                      <AlertTriangle size={12} /> Quá hạn {d.daysOverdue} ngày
                    </span>
                    {can('bills.approve') && (
                      <button
                        type="button"
                        onClick={() => void remind(d.billId)}
                        disabled={mail.isPending || reminded.has(d.billId)}
                        className="-my-1 flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:text-rose-300 dark:hover:bg-rose-500/20"
                      >
                        <Bell size={12} /> {reminded.has(d.billId) ? 'Đã nhắc' : `Nhắc bill #${d.billId}`}
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {data.overdueDebts.length === 0 && (
                <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">Không có khoản quá hạn 🎉</div>
              )}
            </div>
          </div>
        </div>
      </div>
      {reportOpen && report.data && (
        <DebtReportModal rows={report.data} onClose={() => setReportOpen(false)} onDownloaded={() => toast.success('Đã tải file báo cáo (.csv)')} />
      )}
    </div>
  );
}
