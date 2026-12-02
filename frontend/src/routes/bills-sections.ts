import type { ApprovalDone, MyApprovalsQuery } from '@hbac/contract';
import { legacyTabTarget } from '../pages/approvals/approval-tabs';
import { isDoneChip } from '../pages/approvals/approval-rows';
import { APPROVALS_SHOWN } from '../services/screen-queries';

export type BillsSection = 'bills' | 'payments' | 'work';

export function billsSection(params: URLSearchParams): BillsSection {
  const section = params.get('section');
  if (section === 'work' || section === 'payments') return section;
  return params.get('payment') === '1' ? 'payments' : 'bills';
}

export function legacyApprovalsParams(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params);
  const tab = next.get('tab');
  const target = legacyTabTarget(tab);
  next.delete('tab');
  next.delete('payment');
  next.delete('section');
  if (target && 'bills' in target) {
    next.delete('chip');
    for (const [key, value] of Object.entries(target.query ?? {})) next.set(key, value);
    return next;
  }
  next.set('section', 'work');
  if (tab === 'done') next.set('tab', 'done');
  else next.delete('chip');
  return next;
}

export function approvalsQueryFor(params: URLSearchParams): MyApprovalsQuery & { chip?: ApprovalDone } {
  const view = params.get('tab') === 'done' ? 'done' : 'todo';
  const chip = params.get('chip');
  const search = (params.get('q') ?? '').trim();
  return {
    view, ...(view === 'done' && isDoneChip(chip) ? { chip } : {}), ...(search ? { search } : {}), pageSize: APPROVALS_SHOWN,
  };
}

export const approvalsCountQuery: MyApprovalsQuery = { view: 'todo', pageSize: 1 };
