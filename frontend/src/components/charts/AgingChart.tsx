import type { AgingBucket } from '@hbac/contract';
import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartCard, ChartTable } from './ChartCard';
import { compactVnd, formatVnd, VizTooltip } from './tooltip';

const RAMP = ['var(--viz-ord-1)', 'var(--viz-ord-2)', 'var(--viz-ord-3)', 'var(--viz-ord-4)'];

/**
 * Outstanding money by how overdue it is.
 *
 * The buckets are ORDERED (age bands), which is the one case where a colour
 * ramp on bars is correct rather than a double-encoding of bar length — a
 * single-hue ordinal ramp, validated with --ordinal.
 *
 * One series, so no legend: the title names it.
 */
export function AgingChart({ data, isFetching }: { data: AgingBucket[]; isFetching?: boolean }) {
  const total = data.reduce((s, d) => s + d.amount, 0);
  const worst = data[data.length - 1];

  return (
    <ChartCard
      title="Chưa thanh toán theo độ quá hạn"
      subtitle={
        worst && worst.amount > 0
          ? `${formatVnd(worst.amount)} đã quá hạn trên 30 ngày`
          : 'Không có khoản nào quá hạn trên 30 ngày'
      }
      isFetching={isFetching}
      table={
        <ChartTable head={['Nhóm', 'Số khoản', 'Số tiền']}>
          {data.map((d) => (
            <tr key={d.key} className="border-t border-slate-50 dark:border-navy-700/50">
              <td className="py-1.5 text-slate-600 dark:text-slate-300">{d.label}</td>
              <td className="py-1.5 text-right text-slate-500 dark:text-slate-400">{d.count}</td>
              <td className="py-1.5 text-right font-semibold text-slate-700 dark:text-slate-200">
                {formatVnd(d.amount)}
              </td>
            </tr>
          ))}
          <tr className="border-t border-slate-200 dark:border-navy-600">
            <td className="py-1.5 font-bold text-slate-700 dark:text-slate-200">Tổng</td>
            <td />
            <td className="py-1.5 text-right font-bold text-slate-800 dark:text-slate-100">{formatVnd(total)}</td>
          </tr>
        </ChartTable>
      }
    >
      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 56, bottom: 0, left: 0 }}>
          <XAxis type="number" hide />
          <YAxis
            type="category"
            dataKey="label"
            tickLine={false}
            axisLine={false}
            width={118}
            tick={{ fill: 'var(--viz-ink-muted)', fontSize: 11 }}
          />
          <Tooltip content={<VizTooltip />} cursor={{ fill: 'var(--viz-grid)', fillOpacity: 0.35 }} />
          <Bar dataKey="amount" name="Số tiền" radius={[0, 4, 4, 0]} maxBarSize={20}>
            {data.map((d, i) => (
              <Cell key={d.key} fill={RAMP[i] ?? RAMP[RAMP.length - 1]} />
            ))}
            {/* Four bars, so every one is directly labelled — the reader never
                needs the tooltip to get a value. */}
            <LabelList
              dataKey="amount"
              position="right"
              offset={8}
              formatter={(v: number) => (v > 0 ? compactVnd(v) : '')}
              style={{ fill: 'var(--viz-ink-muted)', fontSize: 11, fontVariantNumeric: 'tabular-nums' }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
