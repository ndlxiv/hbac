import type { MemberStatus, RoleRef } from '@hbac/contract';
import { GraduationCap, ShieldCheck, Tag } from 'lucide-react';
import { gensText, type GenChip } from '../../lib/gen-chips';

/** "Cựu thành viên" / "Bị khoá" chip; nothing for an ordinary active member. */
export function StatusBadge({ status, active }: { status: MemberStatus; active: boolean }) {
  if (!active) {
    return <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-bold text-slate-600 dark:bg-navy-700 dark:text-slate-300">Bị khoá</span>;
  }
  if (status === 'alumni') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
        <GraduationCap size={11} /> Cựu thành viên
      </span>
    );
  }
  return null;
}

/**
 * Every gen a member has been in (Plan CD): "Gen" once, then a small label per gen, `Gen [5] [6]`, the current one
 * in the brand colour. A screen reader hears "Gen 5, Gen 6". Nothing when no gen is known. The labels come from
 * `useGenChipsOf` (services), which reads the gens the app already holds.
 */
export function GenChips({ chips, className = '' }: { chips: readonly GenChip[]; className?: string }) {
  if (chips.length === 0) return null;
  return (
    <span className={`inline-flex shrink-0 flex-wrap items-center gap-1 ${className}`} data-testid="gen-chips">
      <span className="sr-only">{gensText(chips)}</span>
      <span aria-hidden className="text-xs font-semibold text-slate-500 dark:text-slate-400">Gen</span>
      {chips.map((c) => (
        <span
          key={c.id}
          aria-hidden
          title={c.name}
          className={`min-w-[1.5rem] whitespace-nowrap rounded-md px-1.5 py-0.5 text-center text-xs font-bold tabular-nums ${
            c.current ? 'bg-brand-50 text-brand-700 ring-1 ring-brand-200 dark:bg-brand-500/15 dark:text-brand-200 dark:ring-brand-500/30' : 'bg-slate-100 text-slate-600 dark:bg-navy-700 dark:text-slate-300'
          }`}
        >
          {c.label}
        </span>
      ))}
    </span>
  );
}

export function RoleChips({ roles }: { roles: ReadonlyArray<Pick<RoleRef, 'id' | 'name' | 'isSystem'>> }) {
  if (roles.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {roles.map((r) => (
        <span
          key={r.id}
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${
            r.isSystem ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' : 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300'
          }`}
        >
          {r.isSystem ? <ShieldCheck size={11} /> : <Tag size={11} />} {r.name}
        </span>
      ))}
    </span>
  );
}
