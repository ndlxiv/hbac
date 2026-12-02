import type { ApprovalDone, ApprovalTodo, MyApprovalRow } from '@hbac/contract';
import { formatCurrency } from '../../lib/format';
import { claimedWhen } from './approval-groups';

/** The chips of "Đã xử lý": the kinds of work a person has done, in the order they read. */
export const DONE_CHIPS: Array<{ key: ApprovalDone; label: string; short?: string }> = [
  { key: 'approved', label: 'Đã duyệt' },
  { key: 'rejected', label: 'Từ chối' },
  { key: 'confirmed', label: 'Đã xác nhận' },
  { key: 'reimbursed', label: 'Đã hoàn tiền', short: 'Hoàn tiền' },
];

/** When a done row happened, as a person says it: "09:15 hôm nay", "hôm qua 09:15", "12/10, 09:15"; a bare day as "12/10". */
export function doneWhen(at: string | undefined, nowMs: number): string {
  if (!at) return '';
  if (at.length === 10) {
    const [y, m, d] = at.split('-');
    return d && m && y ? `${d}/${m}` : '';
  }
  return claimedWhen(at, nowMs);
}

/** The one sentence on a row of Duyệt: what the viewer has to do about the khoản, or what they did. */
export function rowSentence(r: MyApprovalRow, nowMs: number): string {
  const money = formatCurrency(r.amount);
  const when = doneWhen(r.at, nowMs);
  const what: ApprovalTodo | ApprovalDone = r.what;
  switch (what) {
    case 'approve': return `Duyệt khoản mới ${money} của ${r.createdByName}`;
    case 'confirm': return `${r.shares ?? 0} phần chờ bạn xác nhận, ${money}`;
    case 'refund': return `Hoàn ${money} cho ${r.payerName}`;
    case 'approved': return `Bạn đã duyệt${when ? ` ${when}` : ''}`;
    case 'rejected': return `Bạn đã từ chối${when ? ` ${when}` : ''}`;
    case 'confirmed': return `Bạn đã xác nhận ${r.shares ?? 0} phần, ${money}${when ? `, ${when}` : ''}`;
    case 'reimbursed': return `Bạn đã hoàn tiền${when ? ` ${when}` : ''}`;
  }
}

export const isDoneChip = (value: string | null): value is ApprovalDone => DONE_CHIPS.some((chip) => chip.key === value);
