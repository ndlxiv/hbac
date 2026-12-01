import type { Team } from '@hbac/contract';
import { ArrowDown, ArrowUp, Search } from 'lucide-react';
import { FilterPopover, ViewTabs } from '../../components/ui/FilterBar';
import { Select } from '../../components/ui/Select';
import * as ui from '../../components/ui/styles';
import { SORT_LABEL, STATES, STATE_SHORT } from './member-bits';
import { STATE_LABEL, type MemberState, type SortKey, type TableQuery } from './member-table';

const STATE_TAB_DOT: Record<MemberState, string> = {
  active: 'bg-emerald-500 dark:bg-emerald-400',
  alumni: 'bg-slate-400 dark:bg-slate-500',
  locked: 'bg-rose-500 dark:bg-rose-400',
};

/**
 * The members list's head (Plan DM): single-row header with colour-dot ViewTabs (desktop) and
 * search + FilterPopover (indicator dot when active; filter details stay inside the popover/sheet).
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
  const narrowed = [query.team, query.role, query.gen].filter((v) => v !== 'all').length;
  const mobileNarrowed = narrowed + (query.state !== 'all' ? 1 : 0);
  const clearAll = () => setQuery({ state: 'all', team: 'all', role: 'all', gen: 'all' });

  return (
    <div className="border-b border-slate-100 dark:border-navy-700">
      <div className="flex flex-col gap-2 px-3 py-2 sm:px-4 sm:py-2.5 lg:flex-row lg:items-center lg:justify-between">
        <ViewTabs
          label="Lọc theo trạng thái"
          className="-ml-2.5 hidden sm:flex"
          value={query.state}
          onChange={(state) => setQuery({ state })}
          items={[
            { key: 'all', label: 'Tất cả', count: loading ? undefined : stateCounts.all },
            ...STATES.map((k) => ({
              key: k,
              label: STATE_LABEL[k],
              short: STATE_SHORT[k],
              dot: STATE_TAB_DOT[k],
              count: loading ? undefined : stateCounts[k],
            })),
          ]}
        />
        <div className="flex items-center gap-2 lg:shrink-0">
          <div className="relative min-w-0 flex-1 lg:w-56 lg:flex-none">
            <label htmlFor="member-filter-q" className="sr-only">Tìm thành viên</label>
            <Search size={14} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 sm:left-3 dark:text-slate-400" />
            <input
              id="member-filter-q"
              type="search"
              value={query.q}
              onChange={(e) => setQuery({ q: e.target.value })}
              placeholder="Tìm tên, email…"
              className={`${ui.field} h-8 py-0 pl-8 sm:h-9 sm:pl-9`}
            />
          </div>
          <FilterPopover label="Lọc thành viên" count={mobileNarrowed} onClear={clearAll} testId="member-filter-button">
            <div className="sm:hidden">
              <label htmlFor="member-filter-state" className={ui.label}>Trạng thái</label>
              <Select
                id="member-filter-state"
                value={query.state}
                onChange={(e) => setQuery({ state: e.target.value as TableQuery['state'] })}
                className={`${ui.field} pr-9`}
              >
                <option value="all">Tất cả</option>
                {STATES.map((k) => (
                  <option key={k} value={k}>{STATE_LABEL[k]}</option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor="member-filter-team" className={ui.label}>Ban</label>
              <Select id="member-filter-team" value={query.team} onChange={(e) => setQuery({ team: e.target.value })} className={`${ui.field} pr-9`}>
                <option value="all">Mọi ban</option>
                <option value="none">Chưa có ban</option>
                {teams.map((t) => (
                  <option key={t.id} value={String(t.id)}>{t.name}{t.archivedAt ? ' (đã lưu trữ)' : ''}</option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor="member-filter-role" className={ui.label}>Vai trò</label>
              <Select id="member-filter-role" value={query.role} onChange={(e) => setQuery({ role: e.target.value })} className={`${ui.field} pr-9`}>
                <option value="all">Mọi vai trò</option>
                <option value="none">Không có vai trò</option>
                {roles.map(([id, name]) => (
                  <option key={id} value={String(id)}>{name}</option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor="member-filter-gen" className={ui.label}>Gen</label>
              <Select id="member-filter-gen" value={query.gen} onChange={(e) => setQuery({ gen: e.target.value })} className={`${ui.field} pr-9`}>
                <option value="all">Mọi gen</option>
                {gens.map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </Select>
            </div>
            {/* Sort control below xl, where the table's column headings are hidden. */}
            <div className="border-t border-slate-100 pt-3 xl:hidden dark:border-navy-700">
              <label htmlFor="member-sort" className={ui.label}>Sắp xếp</label>
              <div className="flex items-center gap-1.5">
                <Select id="member-sort" value={query.sort} onChange={(e) => setQuery({ sort: e.target.value as SortKey })} className={`${ui.field} min-w-0 flex-1 pr-9`}>
                  {(Object.keys(SORT_LABEL) as SortKey[]).map((k) => (
                    <option key={k} value={k}>{SORT_LABEL[k]}</option>
                  ))}
                </Select>
                <button type="button" onClick={() => setQuery({ desc: !query.desc })} aria-label={query.desc ? 'Xếp xuôi' : 'Xếp ngược'} className={`${ui.iconButton} shrink-0`}>
                  {query.desc ? <ArrowDown size={16} /> : <ArrowUp size={16} />}
                </button>
              </div>
            </div>
          </FilterPopover>
        </div>
      </div>
    </div>
  );
}
