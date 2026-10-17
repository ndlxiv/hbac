import type { ReactNode } from 'react';

const TONE = {
  plain: 'text-slate-900 dark:text-white',
  danger: 'text-rose-700 dark:text-rose-300',
  success: 'text-emerald-700 dark:text-emerald-400',
  warning: 'text-amber-700 dark:text-amber-300',
} as const;

/**
 * One figure in a row of figures (Plan BD, as on the canvas): a short label, the number large, one
 * line under it. The tone colours the number only; the line under it stays grey unless it carries
 * the meaning itself ("↑ 6 điểm").
 */
export function StatCard({ label, value, sub, tone = 'plain', subTone, className = '' }: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: keyof typeof TONE;
  subTone?: keyof typeof TONE;
  className?: string;
}) {
  return (
    <div className={`flex min-w-0 flex-col gap-1 rounded-2xl border border-slate-100 bg-white px-5 py-4 shadow-sm dark:border-navy-700 dark:bg-navy-800 ${className}`}>
      <p className="truncate text-xs font-semibold text-slate-600 dark:text-slate-300">{label}</p>
      <p className={`truncate text-2xl font-bold tabular-nums ${TONE[tone]}`}>{value}</p>
      {sub !== undefined && (
        <p className={`truncate text-xs ${subTone ? `font-semibold ${TONE[subTone]}` : 'text-slate-500 dark:text-slate-400'}`}>{sub}</p>
      )}
    </div>
  );
}
