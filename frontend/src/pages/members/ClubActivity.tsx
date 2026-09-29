import type { ActivityPeriod } from '@hbac/contract';
import { ArrowDown, ArrowUp, Download, Loader2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import * as ui from '../../components/ui/styles';
import { dateStamp, downloadCsv } from '../../lib/csv';
import { Avatar } from '../../components/ui/Avatar';
import { useAvatarOf, useClubActivity } from '../../services/queries';
import { onTimeRate, pct, rateTone, sortRows, vnd, type SortKey } from './activity-format';
import { PeriodPicker } from './ActivityPanel';

const TONE: Record<ReturnType<typeof rateTone>, string> = {
  good: 'text-emerald-600 dark:text-emerald-400',
  fair: 'text-amber-600 dark:text-amber-400',
  low: 'text-rose-600 dark:text-rose-400',
  none: 'text-slate-400',
};

const COLUMNS: Array<{ key: SortKey; label: string; right?: boolean }> = [
  { key: 'name', label: 'Thành viên' },
  { key: 'attendance', label: 'Có mặt', right: true },
  { key: 'meetings', label: 'Họp', right: true },
  { key: 'tasksDone', label: 'Task xong', right: true },
  { key: 'onTime', label: 'Đúng hạn', right: true },
  { key: 'overdue', label: 'Quá hạn', right: true },
  { key: 'sharePaid', label: 'Đã góp', right: true },
];

/** Every current member side by side, for managers (members.manage or reports.view). */
export function ClubActivity() {
  const [period, setPeriod] = useState<ActivityPeriod>('gen');
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'attendance', desc: true });
  const { data, isPending } = useClubActivity(period);
  const avatarOf = useAvatarOf();
  const rows = useMemo(() => sortRows(data ?? [], sort.key, sort.desc), [data, sort]);

  const exportCsv = () =>
    downloadCsv(`hoat-dong-${period}-${dateStamp()}.csv`, [
      ['Thành viên', 'Gen', 'Có mặt', 'Được mời', 'Muộn', 'Vắng', 'Tỉ lệ có mặt', 'Họp có mặt', 'Họp được mời', 'Task được giao', 'Task xong', 'Đúng hạn', 'Có hạn', 'Quá hạn', 'Đã góp (đ)'],
      ...rows.map((r) => [
        r.fullName, r.genName ?? '', r.attendance.present + r.attendance.late, r.attendance.invited, r.attendance.late, r.attendance.absent,
        pct(r.attendance.rate), r.meetings.present + r.meetings.late, r.meetings.invited, r.tasks.assigned, r.tasks.done,
        r.tasks.doneOnTime, r.tasks.doneWithDue, r.tasks.overdue, r.sharePaid,
      ]),
    ]);

  return (
    <div className="space-y-4" data-testid="club-activity">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PeriodPicker value={period} onChange={setPeriod} />
        <button onClick={exportCsv} disabled={!rows.length} className={ui.button.secondarySm}>
          <Download size={15} /> Xuất CSV
        </button>
      </div>
      {isPending ? (
        <Loader2 size={22} className="mx-auto my-8 animate-spin text-brand-500" />
      ) : (
        <div className={`${ui.card} !p-0 overflow-x-auto`}>
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b border-slate-100 text-left text-xs text-slate-400 dark:border-navy-700">
              <tr>
                {COLUMNS.map((c) => (
                  <th key={c.key} className={`whitespace-nowrap px-3 py-2.5 font-semibold ${c.right ? 'text-right' : ''}`}>
                    <button
                      type="button"
                      onClick={() => setSort((s) => ({ key: c.key, desc: s.key === c.key ? !s.desc : c.key !== 'name' }))}
                      className={`inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200 ${sort.key === c.key ? 'text-slate-700 dark:text-slate-200' : ''}`}
                    >
                      {c.label}
                      {sort.key === c.key && (sort.desc ? <ArrowDown size={12} /> : <ArrowUp size={12} />)}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {rows.map((r) => (
                <tr key={r.memberId} className="border-b border-slate-50 last:border-0 hover:bg-slate-50 dark:border-navy-700/50 dark:hover:bg-navy-700/40">
                  <td className="px-3 py-2">
                    <span className="flex items-center gap-2">
                      <Avatar name={r.fullName} url={avatarOf(r.memberId)} className="h-7 w-7 text-xs" />
                      <span className="min-w-0">
                        <Link to={`/members/${r.memberId}?tab=activity`} className="font-semibold text-slate-700 hover:text-brand-600 dark:text-slate-200">
                          {r.fullName}
                        </Link>
                        {r.genName && <span className="ml-1.5 whitespace-nowrap text-xs text-slate-400">{r.genName}</span>}
                      </span>
                    </span>
                  </td>
                  <td className={`px-3 py-2 text-right font-semibold ${TONE[rateTone(r.attendance.rate)]}`} title={`${r.attendance.present + r.attendance.late}/${r.attendance.invited}`}>
                    {pct(r.attendance.rate)}
                  </td>
                  <td className={`px-3 py-2 text-right ${TONE[rateTone(r.meetings.rate)]}`}>{pct(r.meetings.rate)}</td>
                  <td className="px-3 py-2 text-right text-slate-700 dark:text-slate-200">{r.tasks.done}/{r.tasks.assigned}</td>
                  <td className={`px-3 py-2 text-right ${TONE[rateTone(onTimeRate(r.tasks))]}`}>{pct(onTimeRate(r.tasks))}</td>
                  <td className={`px-3 py-2 text-right ${r.tasks.overdue ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-slate-400'}`}>{r.tasks.overdue}</td>
                  <td className="px-3 py-2 text-right text-slate-700 dark:text-slate-200">{vnd(r.sharePaid)}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={COLUMNS.length} className="py-8 text-center text-slate-400">Chưa có dữ liệu</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
