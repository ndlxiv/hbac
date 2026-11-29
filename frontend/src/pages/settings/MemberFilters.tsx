import type { Team } from '@hbac/contract';
import { ArrowDown, ArrowUp, Search, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { FilterPills } from '../../components/ui/FilterPills';
import * as ui from '../../components/ui/styles';
import { FILTER, SORT_LABEL, STATES, STATE_SHORT } from './member-bits';
import { STATE_LABEL, type SortKey, type TableQuery } from './member-table';
import { Select } from '../../components/ui/Select';

/**
 * The members list's head (Plan BJ, as drawn; its own file since Plan CC): the state as pills with their
 * counts, then Ban, Vai trò, Gen and the search. On a phone the pills take short names, the search stands
 * alone with a Lọc button, and the rest (with the order) folds behind it.
 */
export function MemberFilters({ query, setQuery, stateCounts, loading, teams, roles, gens }: {
  query: TableQuery;
  setQuery: (patch: Partial<TableQuery>) => void;
  stateCounts: { all: number; active: number; alumni: number; locked: number };
  loading: boolean;
  teams: Team[];
  roles: Array<[number, string]>;
  /** Every gen, oldest first: "Gen 6" lists everyone who was in it, joined in 5 and stayed included (Plan CD). */
  gens: Array<{ id: string; name: string }>;
}) {
  // A phone keeps Ban, Vai trò, Gen and the order folded behind one button (Plan BJ, 18/10/2026).
  const [moreFilters, setMoreFilters] = useState(false);
  const filtered = query.q !== '' || query.state !== 'all' || query.role !== 'all' || query.gen !== 'all' || query.team !== 'all';
  // How many of the folded filters narrow the list, shown on a phone's Lọc button.
  const narrowed = [query.role, query.gen, query.team].filter((v) => v !== 'all').length;
  return (
    <>
      {/* The card's head (as drawn, Plan BJ): the state as pills with their counts on their own line, then the search
          growing to the left of Ban, Vai trò and Gen (28/11/2026: it wrapped alone under them). On a phone the
          pills take short names so the row fits, the search stands alone with a Lọc button, and the
          rest (with the order) folds behind it: a first screen of filters had held one and a half members. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 border-b border-slate-100 px-3 py-3 sm:px-4 sm:py-3.5 dark:border-navy-700">
        <FilterPills
          label="Lọc theo trạng thái"
          value={query.state}
          onChange={(state) => { setQuery({ state }); }}
          items={[
            { key: 'all', label: 'Tất cả', count: loading ? undefined : stateCounts.all },
            ...STATES.map((k) => ({ key: k, label: STATE_LABEL[k], short: STATE_SHORT[k], count: loading ? undefined : stateCounts[k] })),
          ]}
          className="min-w-0 max-w-full sm:w-full"
        />
        <div className="flex w-full items-center gap-2 sm:w-auto sm:min-w-[14rem] sm:flex-1">
          <span className="relative block min-w-0 flex-1">
            <label htmlFor="member-filter-q" className="sr-only">Tìm thành viên</label>
            <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
            <input id="member-filter-q" type="search" value={query.q} onChange={(e) => { setQuery({ q: e.target.value }); }} placeholder="Tìm tên hoặc email" className={`${FILTER} w-full pl-9 pr-3 placeholder:text-slate-500 dark:placeholder:text-slate-400`} />
          </span>
          <button
            type="button"
            onClick={() => setMoreFilters((v) => !v)}
            aria-expanded={moreFilters}
            aria-controls="member-more-filters"
            className={`relative flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold sm:hidden ${
              moreFilters || narrowed > 0
                ? 'border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-brand-200'
                : 'border-slate-200 bg-white text-slate-700 dark:border-navy-600 dark:bg-navy-800 dark:text-slate-200'
            }`}
          >
            <SlidersHorizontal size={16} aria-hidden /> Lọc{narrowed > 0 && <span className="tabular-nums"> ({narrowed})</span>}
          </button>
        </div>
        <div id="member-more-filters" className={`${moreFilters ? 'grid' : 'hidden'} w-full grid-cols-2 gap-2 sm:ml-auto sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:justify-end`}>
          <label htmlFor="member-filter-team" className="sr-only">Lọc theo ban</label>
          <Select id="member-filter-team" value={query.team} onChange={(e) => { setQuery({ team: e.target.value }); }} className={`${FILTER} sm:w-32`}>
            <option value="all">Mọi ban</option>
            <option value="none">Chưa có ban</option>
            {teams.map((t) => (
              <option key={t.id} value={String(t.id)}>{t.name}{t.archivedAt ? ' (đã lưu trữ)' : ''}</option>
            ))}
          </Select>
          <label htmlFor="member-filter-role" className="sr-only">Lọc theo vai trò</label>
          <Select id="member-filter-role" value={query.role} onChange={(e) => { setQuery({ role: e.target.value }); }} className={`${FILTER} sm:w-36`}>
            <option value="all">Mọi vai trò</option>
            <option value="none">Không có vai trò</option>
            {roles.map(([id, name]) => (
              <option key={id} value={String(id)}>{name}</option>
            ))}
          </Select>
          <label htmlFor="member-filter-gen" className="sr-only">Lọc theo gen</label>
          <Select id="member-filter-gen" value={query.gen} onChange={(e) => { setQuery({ gen: e.target.value }); }} className={`${FILTER} sm:w-28`}>
            <option value="all">Mọi gen</option>
            {gens.map((g) => (
              <option key={g.id} value={g.id}>{g.name}</option>
            ))}
          </Select>
          {/* The order, on a phone only: from xl the table's headings sort. */}
          <span className="flex items-center gap-1 xl:hidden">
            <label htmlFor="member-sort" className="sr-only">Sắp xếp theo</label>
            <Select id="member-sort" value={query.sort} onChange={(e) => setQuery({ sort: e.target.value as SortKey })} className={`${FILTER} min-w-0 flex-1`}>
              {(Object.keys(SORT_LABEL) as SortKey[]).map((k) => (
                <option key={k} value={k}>Xếp: {SORT_LABEL[k]}</option>
              ))}
            </Select>
            <button type="button" onClick={() => setQuery({ desc: !query.desc })} aria-label={query.desc ? 'Xếp xuôi' : 'Xếp ngược'} className={`${ui.iconButton} shrink-0`}>
              {query.desc ? <ArrowDown size={16} /> : <ArrowUp size={16} />}
            </button>
          </span>
          {filtered && (
            <button type="button" onClick={() => { setQuery({ q: '', state: 'all', role: 'all', gen: 'all', team: 'all' }); }} className="col-span-2 -my-2 justify-self-start py-2 text-[13px] font-semibold text-brand-700 hover:underline dark:text-brand-300">
              Xoá bộ lọc
            </button>
          )}
        </div>
      </div>
    </>
  );
}
