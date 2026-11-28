import type { BillDetail } from '@hbac/contract';
import { Lock } from 'lucide-react';
import { NameList } from '../../components/ui/NameList';

/** Why a khoản cannot be edited or cancelled, in one short line, and who it is about, a few names then the rest (Plan CP 2). */
export function LockedReason({ bill, className = '' }: { bill: Pick<BillDetail, 'lockedReason' | 'lockedNames'>; className?: string }) {
  if (!bill.lockedReason) return null;
  return (
    <p className={`flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200 ${className}`} data-testid="bill-locked">
      <Lock size={14} className="mt-0.5 shrink-0" aria-hidden />
      <span>
        {bill.lockedReason}
        {bill.lockedNames && bill.lockedNames.length > 0 && <span className="block text-slate-600 dark:text-slate-300">Gồm <NameList names={bill.lockedNames} /></span>}
      </span>
    </p>
  );
}
