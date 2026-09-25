import type { Member } from '@hbac/contract';

export type StatusFilter = 'active' | 'alumni' | 'all';

/** Accent-insensitive lower-case, so "cuong" finds "Cường". */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
}

/** Directory filtering: name/email search, gen, and member vs alumni. Locked accounts are never listed. */
export function filterDirectory(members: readonly Member[], q: string, gen: string, status: StatusFilter): Member[] {
  const needle = fold(q.trim());
  return members
    .filter((m) => m.active)
    .filter((m) => status === 'all' || m.status === status)
    .filter((m) => !gen || m.genName === gen)
    .filter((m) => !needle || fold(m.fullName).includes(needle) || m.email.toLowerCase().includes(needle))
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
}
