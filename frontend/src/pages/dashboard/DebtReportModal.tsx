import type { UnpaidDebtSummaryRow } from '@hbac/contract';
import { FileText, Inbox, PartyPopper, Save, X } from 'lucide-react';
import { downloadDebtCsv } from './debt-csv';

interface Props {
  rows: UnpaidDebtSummaryRow[];
  onClose: () => void;
  onDownloaded: () => void;
}

export function DebtReportModal({ rows, onClose, onDownloaded }: Props) {
  const total = rows.reduce((s, r) => s + (Number(r.totalDebt) || 0), 0);

  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="overlay-in absolute inset-0 bg-navy-950/50 backdrop-blur-sm" onClick={onClose} />
      <div className="modal-in relative flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl dark:bg-navy-800 sm:rounded-3xl">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-4 dark:border-navy-700">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-800 dark:text-slate-100">
              <FileText size={18} className="text-brand-700 dark:text-brand-400" /> Báo cáo thanh toán
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {rows.length} người, tổng {total.toLocaleString()}đ
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 dark:text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-navy-700 dark:hover:text-slate-200"
          >
            <X size={18} />
          </button>
        </div>

        {/* No top padding, so the sticky header sits flush and rows cannot peek above it. */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-3">
          {rows.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 text-slate-500 dark:text-slate-400">
              <PartyPopper size={32} strokeWidth={1.5} aria-hidden />
              <p className="text-sm">Không có khoản cần thanh toán nào</p>
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-10 bg-white text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400 shadow-[0_1px_0_0_rgb(241,245,249)] dark:bg-navy-800 dark:shadow-[0_1px_0_0_rgb(30,41,59)]">
                <tr>
                  <th className="py-2.5 font-semibold">Thành viên</th>
                  <th className="py-2.5 text-right font-semibold">Tổng chưa thanh toán</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.memberId} className="border-t border-slate-50 dark:border-navy-700/50">
                    <td className="py-2 pr-2 text-slate-700 dark:text-slate-200">{r.fullName}</td>
                    <td className="py-2 text-right font-bold text-rose-600 dark:text-rose-400">
                      {r.totalDebt.toLocaleString()}đ
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="border-t border-slate-100 px-5 py-4 dark:border-navy-700">
          <button
            onClick={() => {
              downloadDebtCsv(rows);
              onDownloaded();
            }}
            disabled={rows.length === 0}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-3 text-sm font-bold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 disabled:opacity-50"
          >
            <Save size={16} /> Tải về CSV
          </button>
        </div>
      </div>
    </div>
  );
}
