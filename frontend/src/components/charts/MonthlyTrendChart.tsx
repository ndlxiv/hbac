import type { MonthlyPoint, ReportGroup } from '@hbac/contract';
import {
  Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { ChartCard, ChartTable } from './ChartCard';
import { compactVnd, formatVnd, VizTooltip } from './tooltip';

/**
 * Billed vs collected, by month.
 *
 * Grouped bars on ONE axis — both series are đồng, so they share a scale. A
 * second y-axis would invent a relationship the data does not contain.
 *
 * This answers the question the dashboard could not: not "how much is owed"
 * but "are we actually collecting it".
 */
export function MonthlyTrendChart({ data, isFetching, group = 'month' }: { data: MonthlyPoint[]; isFetching?: boolean; group?: ReportGroup }) {
  const unit = { day: 'ngày', week: 'tuần', month: 'tháng' }[group];
  const label = (month: string) => {
    if (group !== 'month') return `${month.slice(8, 10)}/${month.slice(5, 7)}`;
    const [y, m] = month.split('-');
    return `T${Number(m)}/${String(y).slice(2)}`;
  };

  const rows = data.map((d) => ({ ...d, label: label(d.month) }));

  return (
    <ChartCard
      title={`Lập và thu theo ${unit}`}
      isFetching={isFetching}
      table={
        <ChartTable head={['Kỳ', 'Đã lập', 'Đã thu']}>
          {rows.map((r) => (
            <tr key={r.month} className="border-t border-slate-50 dark:border-navy-700/50">
              <td className="py-1.5 text-slate-600 dark:text-slate-300">{r.label}</td>
              <td className="py-1.5 text-right text-slate-700 dark:text-slate-200">{formatVnd(r.billed)}</td>
              <td className="py-1.5 text-right text-slate-700 dark:text-slate-200">{formatVnd(r.collected)}</td>
            </tr>
          ))}
        </ChartTable>
      }
    >
      {/* Height includes the x-axis band and the legend, so the card never
          grows a nested scrollbar. */}
      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={rows} margin={{ top: 4, right: 4, bottom: 0, left: -12 }} barGap={2}>
          {/* Horizontal hairlines only, solid. Vertical grid adds noise to a
              categorical axis. */}
          <CartesianGrid vertical={false} stroke="var(--viz-grid)" strokeWidth={1} />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={{ stroke: 'var(--viz-grid)' }}
            tick={{ fill: 'var(--viz-ink-muted)', fontSize: 11 }}
            dy={4}
          />
          <YAxis
            tickFormatter={compactVnd}
            tickLine={false}
            axisLine={false}
            width={52}
            tick={{ fill: 'var(--viz-ink-muted)', fontSize: 11 }}
          />
          <Tooltip
            content={<VizTooltip />}
            cursor={{ fill: 'var(--viz-grid)', fillOpacity: 0.35 }}
          />
          <Legend
            verticalAlign="top"
            align="right"
            height={28}
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: 12, color: 'var(--viz-ink-muted)' }}
          />
          {/* 4px rounded data-end, anchored to the baseline. */}
          <Bar dataKey="billed" name="Đã lập" fill="var(--viz-series-1)" radius={[4, 4, 0, 0]} maxBarSize={22} />
          <Bar dataKey="collected" name="Đã thu" fill="var(--viz-series-2)" radius={[4, 4, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
