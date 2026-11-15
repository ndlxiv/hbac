import type { MemberStatus, RoleRef } from '@hbac/contract';
import { GraduationCap, ShieldCheck, Tag } from 'lucide-react';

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

export function GenChip({ name }: { name: string | null }) {
  if (!name) return null;
  return (
    <span className="shrink-0 whitespace-nowrap rounded-full bg-navy-50 px-2 py-0.5 text-xs font-bold text-navy-600 ring-1 ring-navy-100 dark:bg-white/5 dark:text-navy-200 dark:ring-white/10">
      {name}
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
