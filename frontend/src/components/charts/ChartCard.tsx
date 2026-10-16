import { BarChart3, Table2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';

interface Props {
  title: string;
  /** One line under the title saying what the reader should take from it. */
  subtitle?: string;
  /** The plot. */
  children: ReactNode;
  /**
   * The WCAG-clean twin. Every chart has one: colour alone must never be the
   * only way to read a value, and a tooltip must never be the only way either.
   */
  table: ReactNode;
  /** Held at reduced opacity during a refetch instead of flashing a skeleton. */
  isFetching?: boolean;
}

export function ChartCard({ title, subtitle, children, table, isFetching = false }: Props) {
  const [showTable, setShowTable] = useState(false);

  return (
    <div className="viz rounded-2xl border border-slate-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
        </div>
        <button
          onClick={() => setShowTable((v) => !v)}
          aria-pressed={showTable}
          title={showTable ? 'Xem biểu đồ' : 'Xem dạng bảng'}
          aria-label={showTable ? 'Xem biểu đồ' : 'Xem dạng bảng'}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:focus-visible:ring-brand-400 dark:hover:bg-navy-700 dark:hover:text-slate-200"
        >
          {showTable ? <BarChart3 size={16} /> : <Table2 size={16} />}
        </button>
      </div>

      {/* Hold the previous render rather than swapping in a skeleton: a
          skeleton flash on every refetch causes a layout jump. */}
      <div className={isFetching ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
        {showTable ? table : children}
      </div>
    </div>
  );
}

/** Shared table styling for the chart twins. Tabular figures so columns align. */
export function ChartTable({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="max-h-[260px] overflow-y-auto">
      <table className="w-full text-left text-sm tabular-nums">
        <thead className="sticky top-0 bg-white text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400 dark:bg-navy-800">
          <tr>
            {head.map((h, i) => (
              <th key={h} className={`py-2 font-semibold ${i > 0 ? 'text-right' : ''}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
