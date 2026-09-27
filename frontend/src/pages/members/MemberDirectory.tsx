import { ChevronRight, Search, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { GenChip, RoleChips, StatusBadge } from '../../components/ui/MemberBadges';
import { useAuth } from '../../contexts/auth';
import { useAppData, useGenerations } from '../../services/queries';
import { ClubActivity } from './ClubActivity';
import { filterDirectory, type StatusFilter } from './directory-filter';
import * as ui from '../../components/ui/styles';

const INPUT = ui.field;

/** Everyone in the club, current and former. Names, gens, roles, email; never bank details. */
export function MemberDirectory() {
  const { data: appData, isPending } = useAppData();
  const { data: gens } = useGenerations();
  const { can } = useAuth();
  // Others' emails reach only those who manage membership (the server leaves them out for everyone else).
  const byEmail = can('members.manage') || can('generations.manage');
  // The club's activity table is for those who manage members or read the reports.
  const seesActivity = can('members.manage') || can('reports.view');
  const [params, setParams] = useSearchParams();
  const tab = seesActivity && params.get('tab') === 'activity' ? 'activity' : 'list';
  const [q, setQ] = useState('');
  const [gen, setGen] = useState('');
  const [status, setStatus] = useState<StatusFilter>('active');

  const list = useMemo(() => filterDirectory(appData?.members ?? [], q, gen, status), [appData, q, gen, status]);

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800 dark:text-slate-100">
        <Users size={20} className="text-brand-600 dark:text-brand-400" /> Thành viên
      </h2>

      {seesActivity && (
        <div role="tablist" aria-label="Thành viên" className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-navy-800">
          {([
            ['list', 'Danh bạ'],
            ['activity', 'Hoạt động'],
          ] as const).map(([k, text]) => (
            <button
              key={k}
              role="tab"
              aria-selected={tab === k}
              onClick={() => setParams(k === 'activity' ? { tab: 'activity' } : {}, { replace: true })}
              className={`min-h-9 flex-1 rounded-lg px-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                tab === k ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-brand-300' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {text}
            </button>
          ))}
        </div>
      )}

      {tab === 'activity' ? (
        <ClubActivity />
      ) : (
        <>
      <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <label className="relative">
          <span className="sr-only">Tìm thành viên</span>
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={byEmail ? 'Tìm theo tên hoặc email' : 'Tìm theo tên'} className={`${INPUT} w-full pl-9`} />
        </label>
        <label>
          <span className="sr-only">Lọc theo gen</span>
          <select value={gen} onChange={(e) => setGen(e.target.value)} className={`${INPUT} w-full pr-9`}>
            <option value="">Mọi gen</option>
            {gens?.map((g) => (
              <option key={g.id} value={g.name}>
                {g.name}
                {g.status === 'current' ? ' (hiện tại)' : ''}
              </option>
            ))}
          </select>
        </label>
        {/* Same height and type size as the fields beside it (border + p-1 + py-1.5 = 42px). */}
        <div role="radiogroup" aria-label="Trạng thái" className="flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-navy-600 dark:bg-navy-900">
          {(
            [
              ['active', 'Thành viên'],
              ['alumni', 'Cựu'],
              ['all', 'Tất cả'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              role="radio"
              aria-checked={status === key}
              onClick={() => setStatus(key)}
              className={`flex-1 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                status === key ? 'bg-white text-brand-700 shadow-sm dark:bg-navy-700 dark:text-white' : 'text-slate-500 dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <p className="text-xs text-slate-400" aria-live="polite">
        {isPending ? 'Đang tải…' : `${list.length} người`}
      </p>

      <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm dark:divide-navy-700/60 dark:border-navy-700 dark:bg-navy-800">
        {list.map((m) => (
          <Link
            key={m.memberId}
            to={`/members/${m.memberId}`}
            data-testid="directory-row"
            className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none dark:hover:bg-navy-700/50 dark:focus-visible:bg-navy-700/50"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-bold text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
              {m.fullName.trim().split(/\s+/).pop()?.[0] ?? '?'}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold text-slate-800 dark:text-slate-100">{m.fullName}</span>
                <GenChip name={m.genName} />
                <StatusBadge status={m.status} active={m.active} />
              </span>
              {m.email && <span className="mt-0.5 block truncate text-xs text-slate-400">{m.email}</span>}
              {m.roles.length > 0 && (
                <span className="mt-1 block">
                  <RoleChips roles={m.roles} />
                </span>
              )}
            </span>
            <ChevronRight size={16} className="shrink-0 text-slate-300" />
          </Link>
        ))}
        {!isPending && list.length === 0 && <p className="px-4 py-10 text-center text-sm text-slate-400">Không có ai khớp bộ lọc.</p>}
      </div>
        </>
      )}
    </div>
  );
}
