import type { ActivityPeriod } from '@hbac/contract';
import { ArrowDown, ArrowUp, Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import * as ui from '../../components/ui/styles';
import { dateStamp, downloadCsv } from '../../lib/csv';
import { Avatar } from '../../components/ui/Avatar';
import { useAppData, useAvatarOf, useClubActivity, useTeamActivity } from '../../services/queries';
import { clubSummary, onTimeRate, pct, rateTone, sortRows, vnd, type SortKey } from './activity-format';
import { StatCard } from '../../components/ui/StatCard';
import { PeriodPicker } from './ActivityPanel';
import { Spinner } from '../../components/ui/Spinner';

const TONE: Record<ReturnType<typeof rateTone>, string> = {
  good: 'text-emerald-700 dark:text-emerald-400',
  fair: 'text-amber-700 dark:text-amber-400',
  low: 'text-rose-700 dark:text-rose-400',
  none: 'text-slate-500 dark:text-slate-400',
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

/**
 * Current members side by side. `club`: everyone, for members.manage or
 * reports.view, with a Ban filter. `team`: the caller's own Ban, for reports.team
 * (Plan AL): the permission is a role's, the team only narrows the rows.
 */
export function ClubActivity({ scope = 'club' }: { scope?: 'club' | 'team' }) {
  const [period, setPeriod] = useState<ActivityPeriod>('gen');
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'attendance', desc: true });
  const [team, setTeam] = useState<string>('all');
  const club = useClubActivity(period, scope === 'club');
  const own = useTeamActivity(period, scope === 'team');
  const { data, isPending } = scope === 'club' ? club : own;
  const teams = useAppData().data?.teams ?? [];
  const avatarOf = useAvatarOf();
  const rows = useMemo(() => {
    const picked = (data ?? []).filter((r) => team === 'all' || (team === 'none' ? r.teamId === null : String(r.teamId) === team));
    return sortRows(picked, sort.key, sort.desc);
  }, [data, sort, team]);
  const summary = useMemo(() => clubSummary(rows), [rows]);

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
      {/* The period on its own row below lg; the Ban filter and the export share the next, so
          the filter arriving with the app's data never wraps the row (CLS 0.12 at 768 px). */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <PeriodPicker value={period} onChange={setPeriod} />
        <div className="flex items-center gap-2">
          {scope === 'club' && teams.length > 0 && (
            <select value={team} onChange={(e) => setTeam(e.target.value)} aria-label="Lọc theo ban" className={`${ui.fieldBox} min-h-9 py-1.5 pr-8 text-sm`}>
              <option value="all">Mọi ban</option>
              <option value="none">Chưa có ban</option>
              {teams.map((t) => (
                <option key={t.id} value={String(t.id)}>{t.name}</option>
              ))}
            </select>
          )}
          <button onClick={exportCsv} disabled={!rows.length} className={`${ui.button.secondarySm} ml-auto`}>
            <Download size={15} /> Xuất CSV
          </button>
        </div>
      </div>
      {/* The club in four figures, over the rows on screen (as drawn, Plan BD). */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="club-summary">
        <StatCard label="Có mặt trung bình" value={isPending ? '…' : pct(summary.attendance)} sub={`${rows.length} thành viên`} />
        <StatCard label="Họp" value={isPending ? '…' : pct(summary.meetings)} sub={`${summary.meetingsInvited} lượt được mời`} />
        <StatCard label="Task xong đúng hạn" value={isPending ? '…' : pct(summary.onTime)} sub={`${summary.onTimeDone} trên ${summary.onTimeOf} task có hạn`} />
        <StatCard label="Task quá hạn" value={isPending ? '…' : summary.overdue} sub="chưa xong, đã quá hạn" tone={summary.overdue ? 'danger' : 'plain'} />
      </div>
      {isPending ? (
        <Spinner />
      ) : (
        <>
        {/* A phone: one card per member, every figure labelled, sorted from a list (UX audit,
            17/10/2026: six columns scrolled sideways and names broke over two lines). */}
        <div className="space-y-2 sm:hidden">
          <div className="flex items-center gap-1">
            <select
              value={sort.key}
              onChange={(e) => setSort({ key: e.target.value as SortKey, desc: e.target.value !== 'name' })}
              aria-label="Sắp xếp theo"
              className={`${ui.fieldBox} min-h-10 flex-1 py-1.5 pr-8 text-sm`}
            >
              {COLUMNS.map((c) => (
                <option key={c.key} value={c.key}>Xếp: {c.label}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setSort((s) => ({ ...s, desc: !s.desc }))}
              aria-label={sort.desc ? 'Đang xếp giảm dần, bấm để xếp tăng dần' : 'Đang xếp tăng dần, bấm để xếp giảm dần'}
              className={`${ui.iconButton} h-10 w-10`}
            >
              {sort.desc ? <ArrowDown size={16} /> : <ArrowUp size={16} />}
            </button>
          </div>
          <ul className="space-y-2">
            {rows.map((r) => (
              <li key={r.memberId} className={`${ui.card} !p-3`}>
                <Link to={`/members/${r.memberId}?tab=activity`} className="-m-1 flex min-h-11 items-center gap-2 rounded-xl p-1 hover:bg-slate-50 dark:hover:bg-navy-700/40">
                  <Avatar name={r.fullName} url={avatarOf(r.memberId)} className="h-8 w-8 text-xs" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-slate-800 dark:text-slate-100">{r.fullName}</span>
                    {r.genName && <span className="block text-xs text-slate-500 dark:text-slate-400">{r.genName}</span>}
                  </span>
                </Link>
                <dl className="mt-2 grid grid-cols-3 gap-x-2 gap-y-1.5 text-center tabular-nums">
                  {[
                    ['Có mặt', pct(r.attendance.rate), TONE[rateTone(r.attendance.rate)]],
                    ['Họp', pct(r.meetings.rate), TONE[rateTone(r.meetings.rate)]],
                    ['Task xong', `${r.tasks.done}/${r.tasks.assigned}`, 'text-slate-700 dark:text-slate-200'],
                    ['Đúng hạn', pct(onTimeRate(r.tasks)), TONE[rateTone(onTimeRate(r.tasks))]],
                    ['Quá hạn', String(r.tasks.overdue), r.tasks.overdue ? 'text-rose-700 dark:text-rose-300' : 'text-slate-600 dark:text-slate-300'],
                    ['Đã góp', vnd(r.sharePaid), 'text-slate-700 dark:text-slate-200'],
                  ].map(([k, v, tone]) => (
                    <div key={k} className="min-w-0 rounded-lg bg-slate-50 px-1 py-1.5 dark:bg-navy-900">
                      <dt className="text-xs font-semibold text-slate-600 dark:text-slate-300">{k}</dt>
                      <dd className={`truncate text-sm font-bold ${tone}`}>{v}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
            {rows.length === 0 && <li className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">Chưa có dữ liệu</li>}
          </ul>
        </div>
        <div className={`${ui.card} !p-0 hidden overflow-x-auto sm:block`}>
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-400">
              <tr>
                {COLUMNS.map((c) => (
                  <th key={c.key} aria-sort={sort.key === c.key ? (sort.desc ? 'descending' : 'ascending') : undefined} className={`whitespace-nowrap px-3 py-2.5 font-bold ${c.right ? 'text-right' : ''}`}>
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
                  <td className="px-3 py-2.5">
                    <span className="flex items-center gap-2">
                      <Avatar name={r.fullName} url={avatarOf(r.memberId)} className="h-7 w-7 text-xs" />
                      <span className="min-w-0">
                        <Link to={`/members/${r.memberId}?tab=activity`} className="font-semibold text-slate-700 hover:text-brand-600 dark:text-slate-200">
                          {r.fullName}
                        </Link>
                        {r.genName && <span className="ml-1.5 whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">{r.genName}</span>}
                      </span>
                    </span>
                  </td>
                  <td className="px-3 py-2" title={`${r.attendance.present + r.attendance.late}/${r.attendance.invited}`}>
                    {/* The rate with its bar (as drawn): green from 80%. */}
                    <span className="flex items-center justify-end gap-2">
                      {r.attendance.rate !== null && (
                        <span aria-hidden className="hidden h-2 w-20 overflow-hidden rounded-full bg-slate-100 lg:block dark:bg-navy-700">
                          <span className={`block h-full rounded-full ${r.attendance.rate >= 0.8 ? 'bg-emerald-500' : 'bg-brand-600'}`} style={{ width: `${Math.round(r.attendance.rate * 100)}%` }} />
                        </span>
                      )}
                      <span className={`w-10 text-right font-semibold ${TONE[rateTone(r.attendance.rate)]}`}>{pct(r.attendance.rate)}</span>
                    </span>
                  </td>
                  <td className={`px-3 py-2 text-right ${TONE[rateTone(r.meetings.rate)]}`}>{pct(r.meetings.rate)}</td>
                  <td className="px-3 py-2 text-right text-slate-700 dark:text-slate-200">{r.tasks.done}/{r.tasks.assigned}</td>
                  <td className={`px-3 py-2 text-right ${TONE[rateTone(onTimeRate(r.tasks))]}`}>{pct(onTimeRate(r.tasks))}</td>
                  <td className={`px-3 py-2 text-right ${r.tasks.overdue ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-slate-500'}`}>{r.tasks.overdue}</td>
                  <td className="px-3 py-2 text-right text-slate-700 dark:text-slate-200">{vnd(r.sharePaid)}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={COLUMNS.length} className="py-8 text-center text-slate-500 dark:text-slate-400">Chưa có dữ liệu</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  );
}
