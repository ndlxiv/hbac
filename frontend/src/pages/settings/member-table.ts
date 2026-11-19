import type { Member } from '@hbac/contract';
import { fold } from '../members/directory-filter';
import { wasInGen } from '../../lib/gen-chips';

/**
 * The members table in Cài đặt (Plan AG): what is shown and in what order.
 * Pure, so it is tested without rendering; the view keeps it in the URL.
 */

export type MemberState = 'active' | 'alumni' | 'locked';
export type StateFilter = 'all' | MemberState;
export type SortKey = 'name' | 'newest' | 'gen' | 'status' | 'roles';

export interface TableQuery {
  q: string;
  state: StateFilter;
  /** 'all', 'none' (no role) or a role id. */
  role: string;
  /** 'all' or a gen name. */
  gen: string;
  /** 'all', 'none' (in no Ban) or a team id (Plan AL). */
  team: string;
  sort: SortKey;
  desc: boolean;
}

export const DEFAULT_QUERY: TableQuery = { q: '', state: 'all', role: 'all', gen: 'all', team: 'all', sort: 'name', desc: false };

export const STATE_LABEL: Record<MemberState, string> = {
  active: 'Đang hoạt động',
  alumni: 'Cựu thành viên',
  locked: 'Bị khoá',
};

/** Locked wins: a locked alumnus cannot sign in, which is what matters here. */
export function stateOf(m: Pick<Member, 'active' | 'status'>): MemberState {
  if (!m.active) return 'locked';
  return m.status === 'alumni' ? 'alumni' : 'active';
}

/** Vietnamese order: by the given name (last word), then the whole name. */
function byName(a: Member, b: Member): number {
  const given = (n: string) => n.trim().split(/\s+/).pop() ?? '';
  return given(a.fullName).localeCompare(given(b.fullName), 'vi') || a.fullName.localeCompare(b.fullName, 'vi');
}

const firstGen = (m: Member) => Number(m.genIds?.[0] ?? Number.MAX_SAFE_INTEGER);

const STATE_ORDER: Record<MemberState, number> = { active: 0, alumni: 1, locked: 2 };

const COMPARE: Record<SortKey, (a: Member, b: Member) => number> = {
  name: byName,
  newest: (a, b) => Number(b.memberId) - Number(a.memberId),
  // By the gen they joined in, then how many gens they have been in (Plan CD).
  gen: (a, b) => firstGen(a) - firstGen(b) || (a.genIds?.length ?? 0) - (b.genIds?.length ?? 0),
  status: (a, b) => STATE_ORDER[stateOf(a)] - STATE_ORDER[stateOf(b)],
  // Administrators first, then by the first role's name; no role last.
  roles: (a, b) => {
    const rank = (m: Member) => (m.roles.some((r) => r.isSystem) ? 0 : m.roles.length ? 1 : 2);
    return rank(a) - rank(b) || (a.roles[0]?.name ?? '').localeCompare(b.roles[0]?.name ?? '', 'vi');
  },
};

export function filterMembers(members: readonly Member[], query: TableQuery): Member[] {
  const needle = fold(query.q.trim());
  return members.filter((m) => {
    if (query.state !== 'all' && stateOf(m) !== query.state) return false;
    if (query.role === 'none' && m.roles.length > 0) return false;
    if (query.role !== 'all' && query.role !== 'none' && !m.roles.some((r) => String(r.id) === query.role)) return false;
    // Was in that gen, not only joined in it (Plan CD): joined in 5 and stayed counts for 6.
    if (query.gen !== 'all' && !wasInGen(m.genIds ?? [], query.gen)) return false;
    if (query.team === 'none' && m.teamId !== null) return false;
    if (query.team !== 'all' && query.team !== 'none' && String(m.teamId) !== query.team) return false;
    return !needle || fold(m.fullName).includes(needle) || m.email.toLowerCase().includes(needle);
  });
}

/** Sorted by the chosen key, ties by name, so the order never jumps between renders. */
export function sortMembers(list: readonly Member[], key: SortKey, desc: boolean): Member[] {
  const dir = desc ? -1 : 1;
  return [...list].sort((a, b) => dir * COMPARE[key](a, b) || byName(a, b));
}

export function tableRows(members: readonly Member[], query: TableQuery): Member[] {
  return sortMembers(filterMembers(members, query), query.sort, query.desc);
}

const SORT_KEYS: SortKey[] = ['name', 'newest', 'gen', 'status', 'roles'];
const STATES: StateFilter[] = ['all', 'active', 'alumni', 'locked'];

/** The table's state from the address (?settings=members&mstate=alumni&msort=gen&mdir=desc): its keys have a prefix, the dialog lies over a screen with its own. */
export function readQuery(params: URLSearchParams): TableQuery {
  const pick = <T extends string>(v: string | null, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);
  return {
    q: params.get('mq') ?? '',
    state: pick(params.get('mstate'), STATES, 'all'),
    role: /^(all|none|\d+)$/.test(params.get('mrole') ?? '') ? params.get('mrole')! : 'all',
    gen: params.get('mgen') || 'all',
    team: /^(all|none|\d+)$/.test(params.get('mteam') ?? '') ? params.get('mteam')! : 'all',
    sort: pick(params.get('msort'), SORT_KEYS, 'name'),
    desc: params.get('mdir') === 'desc',
  };
}

/** Writes only what differs from the default, onto the other parameters (the dialog's stays). */
export function writeQuery(params: URLSearchParams, query: TableQuery): URLSearchParams {
  const out = new URLSearchParams(params);
  const set = (k: string, v: string, def: string) => (v && v !== def ? out.set(k, v) : out.delete(k));
  set('mq', query.q, '');
  set('mstate', query.state, 'all');
  set('mrole', query.role, 'all');
  set('mgen', query.gen, 'all');
  set('mteam', query.team, 'all');
  set('msort', query.sort, 'name');
  set('mdir', query.desc ? 'desc' : '', '');
  return out;
}
