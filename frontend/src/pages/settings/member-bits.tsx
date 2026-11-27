import type { Member } from '@hbac/contract';
import { STATE_LABEL, stateOf, type MemberState, type SortKey } from './member-table';

/** The state as a dot and a word (Plan BJ, as drawn). */
const STATE_DOT: Record<MemberState, string> = {
  active: 'bg-emerald-500 dark:bg-emerald-400',
  alumni: 'bg-slate-400 dark:bg-slate-500',
  locked: 'bg-rose-500 dark:bg-rose-400',
};
const STATE_TEXT: Record<MemberState, string> = {
  active: 'text-emerald-700 dark:text-emerald-300',
  alumni: 'text-slate-600 dark:text-slate-300',
  locked: 'text-rose-700 dark:text-rose-300',
};

export const SORT_LABEL: Record<SortKey, string> = {
  name: 'Tên',
  newest: 'Mới thêm nhất',
  gen: 'Gen',
  status: 'Trạng thái',
  roles: 'Vai trò',
};

export const STATES: MemberState[] = ['active', 'alumni', 'locked'];

/** The state's name on a phone's pill, so the four fit in one row. */
export const STATE_SHORT: Record<MemberState, string> = { active: 'Hoạt động', alumni: 'Cựu', locked: 'Khoá' };

/** The head's filters (as drawn): 36px, 13px text. */
export const FILTER =
  'h-9 min-w-0 truncate rounded-[10px] border border-slate-200 bg-white pl-2.5 pr-8 text-[13px] text-slate-700 outline-none focus:border-brand-600 focus:ring-1 focus:ring-brand-600 dark:border-navy-600 dark:bg-navy-900 dark:text-slate-100 dark:focus:border-brand-400 dark:focus:ring-brand-400';

export function StateText({ m, quiet = false }: { m: Member; quiet?: boolean }) {
  const s = stateOf(m);
  // In the table an active member is the rule, so only the exceptions (cựu, bị khoá) are drawn.
  if (quiet && s === 'active') return <span className="sr-only">{STATE_LABEL[s]}</span>;
  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap text-[13px] font-semibold ${STATE_TEXT[s]}`}>
      <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${STATE_DOT[s]}`} />
      {STATE_LABEL[s]}
    </span>
  );
}

const PILL = 'inline-flex h-6 items-center whitespace-nowrap rounded-full bg-slate-100 px-2.5 text-xs font-semibold text-slate-700 dark:bg-navy-700 dark:text-slate-200';

/** A current member's roles as grey pills, "Thành viên" when none; alumni hold none. */
export function RolePills({ m, quiet = false }: { m: Member; quiet?: boolean }) {
  if (m.status !== 'active') return <span className={`${quiet ? 'text-[13px]' : 'text-sm'} text-slate-500 dark:text-slate-400`}>Không còn</span>;
  // No role reads as what it is, quietly (28/11/2026): an empty cell looked like data that failed to load.
  if (m.roles.length === 0) return <span className={quiet ? 'text-[13px] text-slate-500 dark:text-slate-400' : 'text-sm text-slate-500 dark:text-slate-400'}>Thành viên</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {m.roles.map((r) => (
        <span key={r.id} className={PILL}>{r.name}</span>
      ))}
    </span>
  );
}
