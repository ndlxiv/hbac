import { PartyPopper } from 'lucide-react';
import { Bar, BarChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartCard, ChartTable } from './ChartCard';
import { compactVnd, formatVnd, VizTooltip } from './tooltip';

interface Row {
  memberId: string;
  memberName: string;
  totalDebt: number;
}

/**
 * Who owes the most.
 *
 * Members are NOMINAL categories — they have no natural order — so every bar
 * gets the same colour. Shading each bar darker-where-bigger would encode bar
 * length twice and spend the only free channel on information the length
 * already carries.
 */
export function TopDebtorsChart({ data, isFetching }: { data: Row[]; isFetching?: boolean }) {
  // Cap the plot; the table twin keeps the full list reachable.
  const shown = data.slice(0, 8);

  if (data.length === 0) {
    return (
      <ChartCard title="Chưa thanh toán nhiều nhất" isFetching={isFetching} table={<p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">Không có khoản cần thanh toán nào</p>}>
        <div className="flex h-[260px] items-center justify-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <PartyPopper size={15} aria-hidden /> Không có khoản cần thanh toán nào
        </div>
      </ChartCard>
    );
  }

  return (
    <ChartCard
      title="Chưa thanh toán nhiều nhất"
      subtitle={data.length > shown.length ? `${shown.length} người chưa thanh toán nhiều nhất trong ${data.length}` : undefined}
      isFetching={isFetching}
      table={
        <ChartTable head={['Thành viên', 'Chưa thanh toán']}>
          {data.map((d) => (
            <tr key={d.memberId} className="border-t border-slate-50 dark:border-navy-700/50">
              <td className="py-1.5 text-slate-600 dark:text-slate-300">{d.memberName}</td>
              <td className="py-1.5 text-right font-semibold text-slate-700 dark:text-slate-200">
                {formatVnd(d.totalDebt)}
              </td>
            </tr>
          ))}
        </ChartTable>
      }
    >
      <ResponsiveContainer width="100%" height={Math.max(180, shown.length * 32 + 24)}>
        <BarChart data={shown} layout="vertical" margin={{ top: 4, right: 56, bottom: 0, left: 0 }}>
          <XAxis type="number" hide />
          <YAxis
            type="category"
            dataKey="memberName"
            tickLine={false}
            axisLine={false}
            width={118}
            tick={{ fill: 'var(--viz-ink-muted)', fontSize: 11 }}
          />
          <Tooltip content={<VizTooltip />} cursor={{ fill: 'var(--viz-grid)', fillOpacity: 0.35 }} />
          <Bar dataKey="totalDebt" name="Chưa thanh toán" fill="var(--viz-series-1)" radius={[0, 4, 4, 0]} maxBarSize={18}>
            <LabelList
              dataKey="totalDebt"
              position="right"
              offset={8}
              formatter={compactVnd}
              style={{ fill: 'var(--viz-ink-muted)', fontSize: 11, fontVariantNumeric: 'tabular-nums' }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
