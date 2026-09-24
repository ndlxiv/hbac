import type { TooltipProps } from 'recharts';

const fmt = (n: number) => `${Number(n || 0).toLocaleString('vi-VN')} đ`;

/**
 * Shared tooltip.
 *
 * Text wears text tokens; the series colour appears only as a small mark
 * beside the label, never as the label's own colour.
 */
export function VizTooltip({ active, payload, label }: TooltipProps<number, string>) {
  if (!active || !payload?.length) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-xs shadow-lg backdrop-blur dark:border-navy-600 dark:bg-navy-900/95">
      <p className="mb-1 font-semibold text-slate-700 dark:text-slate-100">{label}</p>
      {payload.map((entry) => (
        <div key={String(entry.dataKey)} className="flex items-center gap-2">
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: entry.color }}
            aria-hidden
          />
          <span className="text-slate-500 dark:text-slate-400">{entry.name}</span>
          <span className="ml-auto font-bold tabular-nums text-slate-800 dark:text-slate-100">
            {fmt(Number(entry.value))}
          </span>
        </div>
      ))}
    </div>
  );
}

/** Compact axis money: 1.250.000 → "1,25 tr". Keeps tick labels from colliding. */
export function compactVnd(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr`;
  if (Math.abs(n) >= 1_000) return `${Math.round(n / 1_000)}k`;
  return String(n);
}

export const formatVnd = fmt;
