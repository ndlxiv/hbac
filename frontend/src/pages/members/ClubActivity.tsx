import type { ReportRange } from '@hbac/contract';
import { foldText, type ActivityPeriod } from '@hbac/contract';
import { ArrowDown, ArrowUp, Download, Search } from 'lucide-react';
import { useMemo, useState, type MutableRefObject } from 'react';
import { Link } from 'react-router-dom';
import * as ui from '../../components/ui/styles';
import { dateStamp, downloadCsv } from '../../lib/csv';
import { Avatar } from '../../components/ui/Avatar';
import { useActivityOverview, useAppData, useAvatarOf, useClubActivity, useGenChipsOf, useTeamActivity } from '../../services/queries';
import { gensText } from '../../lib/gen-chips';
import { dayVN } from '../../lib/format';
import { clubSummary, compareLine, onTimeRate, pct, rateTone, sortRows, vnd, type SortKey } from './activity-format';
import { StatCard } from '../../components/ui/StatCard';
import { EmptyState, ErrorState } from '../../components/ui/StatePanel';
import { Spinner } from '../../components/ui/Spinner';
import { PageBar } from '../../components/ui/PageBar';
import { useMediaQuery } from '../../hooks/use-media-query';
import { usePaged } from '../../hooks/use-paged';
import { useTallest } from '../../hooks/use-tallest';

const TONE: Record<ReturnType<typeof rateTone>, string> = {
  good: 'text-emerald-700 dark:text-emerald-400',
  fair: 'text-amber-700 dark:text-amber-400',
  low: 'text-rose-700 dark:text-rose-400',
  none: 'text-slate-500 dark:text-slate-400',
};

const COLUMNS: Array<{ key: SortKey | null; label: string; right?: boolean }> = [
  { key: 'name', label: 'Thành viên' },
  { key: null, label: 'Ban' },
  { key: 'attendance', label: 'Điểm danh' },
  { key: 'tasksDone', label: 'Việc xong' },
  { key: 'onTime', label: 'Đúng hạn' },
  { key: 'owes', label: 'Chưa thanh toán', right: true },
];
const SORTS = COLUMNS.filter((c): c is { key: SortKey; label: string } => c.key !== null);

/**
 * Current members side by side, as drawn (Plan BF): four figures over the rows on screen, then
 * "Từng thành viên" with a search and the export. `club`: everyone, for members.manage or
 * reports.view, narrowed by the Ban chosen above. `team`: the caller's own Ban, for reports.team
 * (Plan AL): the permission is a role's, the team only narrows the rows.
 */
export function ClubActivity({ scope = 'club', period, team, range, onClearTeam }: { scope?: 'club' | 'team'; period: ActivityPeriod; team: string; range?: ReportRange; onClearTeam?: () => void }) {
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'attendance', desc: true });
  const [q, setQ] = useState('');
  const club = useClubActivity(period, scope === 'club', range);
  const own = useTeamActivity(period, scope === 'team', range);
  const overview = useActivityOverview(period, scope === 'club' ? team : 'all', true, range);
  const { data, isPending, isError, refetch } = scope === 'club' ? club : own;
  const appData = useAppData().data;
  const teamList = appData?.teams;
  const teamName = useMemo(() => new Map((teamList ?? []).map((t) => [t.id, t.name])), [teamList]);
  const profileIds = useMemo(() => new Map((appData?.members ?? []).map((m) => [m.memberId, m.publicId])), [appData?.members]);
  const avatarOf = useAvatarOf();
  const genLabels = useGenChipsOf();
  // The figures count the Ban chosen; the search only narrows the table under them.
  const inBan = useMemo(
    () => (data ?? []).filter((r) => team === 'all' || (team === 'none' ? r.teamId === null : String(r.teamId) === team)),
    [data, team],
  );
  const rows = useMemo(() => {
    const needle = foldText(q.trim());
    return sortRows(needle ? inBan.filter((r) => foldText(r.fullName).includes(needle)) : inBan, sort.key, sort.desc);
  }, [inBan, q, sort]);
  const summary = useMemo(() => clubSummary(inBan), [inBan]);
  // The rows in pages (Plan BK), one set for the phone's cards and the table, each with its
  // own row estimate. A new search, order, Ban or period starts at the first page; the export takes them all.
  const wide = useMediaQuery('(min-width: 640px)');
  const paged = usePaged(rows, { id: 'club-activity', prefix: 'act', rowEstimate: wide ? 49 : 148, resetKey: `${q.trim()}|${sort.key}|${sort.desc}|${team}|${period}|${scope}|${range?.from}|${range?.to}` });
  const tallest = useTallest(paged.pages > 1 && !wide, `${paged.per}|${q.trim()}|${sort.key}|${sort.desc}|${team}|${period}`);
  const cardsRef = (el: HTMLUListElement | null) => {
    tallest.ref.current = el;
    if (!wide) (paged.listRef as MutableRefObject<HTMLElement | null>).current = el;
  };
  const cardsMin = Math.max(paged.minHeight ?? 0, tallest.minHeight ?? 0) || undefined;
  const o = overview.data;
  const versus = compareLine(summary.attendance, o?.previousRate ?? null, period);
  const since = range ? `${dayVN(range.from)} đến ${dayVN(range.to)}` : o ? (period === 'all' ? 'từ trước đến nay' : `${o.genName ? `${o.genName}, ` : ''}từ ${dayVN(o.from)}`) : '…';

  const exportCsv = () =>
    downloadCsv(`hoat-dong-${period}-${dateStamp()}.csv`, [
      ['Thành viên', 'Gen', 'Ban', 'Có mặt', 'Được mời', 'Muộn', 'Vắng', 'Tỉ lệ có mặt', 'Họp có mặt', 'Họp được mời', 'Việc được giao', 'Việc xong', 'Đúng hạn', 'Có hạn', 'Quá hạn', 'Đã góp (đ)', 'Chưa thanh toán (đ)'],
      ...rows.map((r) => [
        r.fullName, gensText(genLabels.ofMember(r.memberId)) || (r.genName ?? ''), r.teamId ? (teamName.get(r.teamId) ?? '') : '', r.attendance.present + r.attendance.late, r.attendance.invited, r.attendance.late, r.attendance.absent,
        pct(r.attendance.rate), r.meetings.present + r.meetings.late, r.meetings.invited, r.tasks.assigned, r.tasks.done,
        r.tasks.doneOnTime, r.tasks.doneWithDue, r.tasks.overdue, r.sharePaid, r.owesNow,
      ]),
    ]);
  const owes = (n: number) => <span className={n > 0 ? 'font-semibold text-amber-700 dark:text-amber-300' : 'text-slate-500 dark:text-slate-400'}>{vnd(n)}</span>;
  const banTag = (id: number | null) =>
    id && teamName.get(id) ? <span className="inline-block max-w-full truncate rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-navy-700 dark:text-slate-300">{teamName.get(id)}</span> : <span className="text-xs text-slate-500 dark:text-slate-400">–</span>;

  if (isError || overview.isError) return <ErrorState detail="Chưa tải được thống kê thành viên." retry={() => {
    if (isError) void refetch();
    if (overview.isError) void overview.refetch();
  }} />;

  const clearFilters = () => {
    setQ('');
    onClearTeam?.();
  };
  const filtered = Boolean(q.trim()) || team !== 'all';
  return (
    <div className="space-y-4" data-testid="club-activity">
      {/* The club in four figures, over the Ban chosen (as drawn, Plan BF). */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="club-summary">
        <StatCard
          label="Điểm danh trung bình"
          value={isPending ? '…' : pct(summary.attendance)}
          sub={versus?.text ?? `${inBan.length} thành viên`}
          subTone={versus?.tone}
        />
        <StatCard label="Buổi họp đã diễn ra" value={o ? o.meetingsHeld : '…'} sub={since} />
        <StatCard label="Việc xong đúng hạn" value={isPending ? '…' : pct(summary.onTime)} sub={`${summary.onTimeDone} trên ${summary.onTimeOf} việc có hạn`} />
        <StatCard
          // Current members only, as the table under it; the fund's total counts everyone, and it says so (Plan BZ).
          label="Thành viên hiện tại chưa thanh toán"
          value={isPending ? '…' : vnd(summary.owed)}
          sub={`${summary.owedPeople} người, ${summary.owedShares} khoản`}
          subTone={summary.owed > 0 ? 'warning' : undefined}
        />
      </div>
      {range && o?.attendanceTrend && (
        <section className={ui.card} aria-labelledby="club-attendance-trend">
          <h2 id="club-attendance-trend" className="mb-3 text-sm font-bold text-slate-800 dark:text-slate-100">
            Tỉ lệ có mặt {range.group === 'day' ? 'theo ngày' : range.group === 'week' ? 'theo tuần' : 'theo tháng'}
          </h2>
          {o.attendanceTrend.some((point) => point.invited > 0) ? (
            <ul className="flex items-end gap-4 overflow-x-auto" aria-labelledby="club-attendance-trend">
              {o.attendanceTrend.filter((point) => point.invited > 0).map(({ period, attended, invited }) => {
                const rate = pct(attended / invited);
                const label = period.split('-').reverse().join('/');
                return (
                  <li key={period} className="flex min-w-12 flex-col items-center gap-1 text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-semibold">{rate}</span>
                    <span aria-hidden className="flex h-20 items-end">
                      <span className="w-4 rounded-t bg-brand-600 dark:bg-brand-400" style={{ height: rate }} />
                    </span>
                    <span>{label}</span>
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-sm text-slate-600 dark:text-slate-300">Chưa có lượt mời trong khoảng này. Chọn khoảng khác để xem điểm danh.</p>}
        </section>
      )}
      <section className={`${ui.card} !p-0 overflow-hidden`} aria-labelledby="club-rows">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-5 md:flex-row md:items-center md:justify-between dark:border-navy-700">
          <div>
            <h2 id="club-rows" className="text-sm font-bold text-slate-800 dark:text-slate-100">Từng thành viên</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Chỉ tính sự kiện họ được mời và đã bắt đầu</p>
          </div>
          <div className="flex items-center gap-2">
            <label className="relative block min-w-0 flex-1 md:w-60 md:flex-none">
              <span className="sr-only">Tìm thành viên</span>
              <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm thành viên" className={`${ui.field} pl-9`} />
            </label>
            <button onClick={exportCsv} disabled={!rows.length} className={`${ui.button.secondarySm} shrink-0 whitespace-nowrap`}>
              <Download size={15} aria-hidden /> Xuất CSV
            </button>
          </div>
        </div>
      {isPending ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <EmptyState title={filtered ? 'Không tìm thấy thành viên' : 'Chưa có thành viên để thống kê'}
          detail={filtered ? 'Không có thành viên khớp với tìm kiếm hoặc Ban đang chọn.' : 'Số liệu xuất hiện khi có thành viên đang hoạt động. Nhờ quản trị viên kiểm tra danh sách thành viên.'}
          action={filtered ? <button type="button" className={ui.button.secondarySm} onClick={clearFilters}>Bỏ lọc</button> : <Link className={ui.button.secondarySm} to="/portal">Về Cá nhân</Link>} />
      ) : (
        <>
        {/* A phone: one card per member, every figure labelled, sorted from a list (UX audit,
            17/10/2026: six columns scrolled sideways and names broke over two lines). */}
        <div className="space-y-2 p-3 sm:hidden">
          <div className="flex items-center gap-1">
            <select
              value={sort.key}
              onChange={(e) => setSort({ key: e.target.value as SortKey, desc: e.target.value !== 'name' })}
              aria-label="Sắp xếp theo"
              className={`${ui.fieldBox} min-h-10 flex-1 py-1.5 pr-8 text-sm`}
            >
              {SORTS.map((c) => (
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
          {/* Each card carries its gap below it, so the row estimate is a whole step. */}
          <ul ref={cardsRef} style={cardsMin ? { minHeight: cardsMin } : undefined}>
            {paged.rows.map((r) => (
              <li key={r.memberId} className="pb-2">
                <div className="rounded-xl border border-slate-100 p-3 dark:border-navy-700">
                <Link to={`/members/${profileIds.get(r.memberId) ?? r.memberId}?tab=activity`} className="-m-1 flex min-h-11 items-center gap-2 rounded-xl p-1 hover:bg-slate-50 dark:hover:bg-navy-700/40">
                  <Avatar name={r.fullName} url={avatarOf(r.memberId)} className="h-8 w-8 text-xs" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-slate-800 dark:text-slate-100">{r.fullName}</span>
                    <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{r.teamId ? (teamName.get(r.teamId) ?? '') : 'Chưa có ban'}</span>
                  </span>
                </Link>
                <dl className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1.5 text-center tabular-nums">
                  {[
                    ['Điểm danh', pct(r.attendance.rate), TONE[rateTone(r.attendance.rate)]],
                    ['Việc xong', `${r.tasks.done}/${r.tasks.assigned}`, 'text-slate-700 dark:text-slate-200'],
                    ['Đúng hạn', pct(onTimeRate(r.tasks)), TONE[rateTone(onTimeRate(r.tasks))]],
                    ['Chưa thanh toán', vnd(r.owesNow), r.owesNow > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-slate-600 dark:text-slate-300'],
                  ].map(([k, v, tone]) => (
                    <div key={k} className="min-w-0 rounded-lg bg-slate-50 px-1 py-1.5 dark:bg-navy-900">
                      <dt className="text-xs font-semibold text-slate-600 dark:text-slate-300">{k}</dt>
                      <dd className={`truncate text-sm font-bold ${tone}`}>{v}</dd>
                    </div>
                  ))}
                </dl>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="hidden overflow-x-auto sm:block" style={paged.minHeight ? { minHeight: paged.minHeight + 37 } : undefined}>
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-500 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-400">
              <tr>
                {COLUMNS.map((c) => (
                  <th key={c.label} scope="col" aria-sort={c.key && sort.key === c.key ? (sort.desc ? 'descending' : 'ascending') : undefined} className={`whitespace-nowrap px-4 py-2.5 font-medium ${c.right ? 'text-right' : ''}`}>
                    {c.key === null ? c.label : (
                    <button
                      type="button"
                      onClick={() => setSort((s) => ({ key: c.key!, desc: s.key === c.key ? !s.desc : c.key !== 'name' }))}
                      className={`inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200 ${sort.key === c.key ? 'text-slate-700 dark:text-slate-200' : ''}`}
                    >
                      {c.label}
                      {sort.key === c.key && (sort.desc ? <ArrowDown size={12} /> : <ArrowUp size={12} />)}
                    </button>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody ref={wide ? paged.listRef : undefined} className="tabular-nums">
              {paged.rows.map((r) => (
                <tr key={r.memberId} className="border-b border-slate-50 last:border-0 hover:bg-slate-50 dark:border-navy-700/50 dark:hover:bg-navy-700/40">
                  <td className="px-4 py-2.5">
                    <span className="flex items-center gap-2.5">
                      <Avatar name={r.fullName} url={avatarOf(r.memberId)} className="h-7 w-7 text-xs" />
                      <Link to={`/members/${profileIds.get(r.memberId) ?? r.memberId}?tab=activity`} className="font-semibold text-slate-800 hover:text-brand-700 dark:text-slate-100">
                        {r.fullName}
                      </Link>
                    </span>
                  </td>
                  <td className="px-4 py-2.5">{banTag(r.teamId)}</td>
                  <td className="px-4 py-2.5" title={`${r.attendance.present + r.attendance.late}/${r.attendance.invited}`}>
                    {/* The rate with its bar (as drawn): green from 80%. */}
                    <span className="flex items-center gap-2.5">
                      {/* No track while there is nothing to fill it; the space stays so the figures keep their column. */}
                      <span aria-hidden className={`hidden h-2 w-28 overflow-hidden rounded-full lg:block ${r.attendance.rate !== null ? 'bg-slate-100 dark:bg-navy-700' : ''}`}>
                        {r.attendance.rate !== null && <span className={`block h-full rounded-full ${r.attendance.rate >= 0.8 ? 'bg-emerald-500' : 'bg-brand-600'}`} style={{ width: `${Math.round(r.attendance.rate * 100)}%` }} />}
                      </span>
                      <span className={r.attendance.rate !== null ? 'text-sm font-semibold text-slate-800 dark:text-slate-100' : 'text-sm text-slate-500 dark:text-slate-400'}>{pct(r.attendance.rate)}</span>
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-700 dark:text-slate-200">{r.tasks.done}/{r.tasks.assigned}</td>
                  <td className="px-4 py-2.5 text-slate-700 dark:text-slate-200">{pct(onTimeRate(r.tasks))}</td>
                  <td className="px-4 py-2.5 text-right">{owes(r.owesNow)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <PageBar paged={paged} noun="thành viên" />
        </>
      )}
      </section>
    </div>
  );
}
