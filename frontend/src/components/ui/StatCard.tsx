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
    <div className={`flex min-w-0 flex-col gap-1 rounded-2xl border border-slate-100 bg-white px-4 py-3.5 sm:px-5 sm:py-4 dark:border-navy-700 dark:bg-navy-800 ${className}`}>
      {/* A label and its line wrap rather than cut (Plan DP: "Thành viên hiện tại ch…" on a 360 px phone). */}
      <p className="text-pretty text-xs font-semibold leading-snug text-slate-600 dark:text-slate-300">{label}</p>
      {/* A figure is never cut ("7.795.7…" on a phone, 18/10/2026): smaller there, and it may wrap. */}
      {/* Nothing to count is said in small grey words: a dash at the figure's size reads as still loading. */}
      {value === '–' ? (
        <p className="text-base font-medium leading-tight text-slate-500 sm:text-lg dark:text-slate-400">Chưa có</p>
      ) : (
        <p className={`break-words text-xl font-bold leading-tight tabular-nums sm:text-2xl ${TONE[tone]}`}>{value}</p>
      )}
      {sub !== undefined && (
        <p className={`text-pretty break-words text-xs leading-snug ${subTone ? `font-semibold ${TONE[subTone]}` : 'text-slate-500 dark:text-slate-400'}`}>{sub}</p>
      )}
    </div>
  );
}
