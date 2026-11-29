import { SHARE_STATUS_LABEL, actionOf, mayDo } from '@hbac/contract';
import type { BillDetail, BillSplitDetail, PaidStatus } from '@hbac/contract';
import { formatCurrency } from '../../lib/format';

/**
 * What a khoản's dialog asks of the person looking at it (Plan BV). The server says what the caller
 * may do (its `actions` list, Plan CY 1); this only words it and gathers it. "Duyệt" is for a new khoản; a share
 * the payer has been told is paid is "xác nhận".
 */

/** A share's state in words (the payer reads "Chờ xác nhận" as: they said they paid, I have not confirmed). */
export const SHARE_LABEL: Record<PaidStatus, string> = SHARE_STATUS_LABEL;

export interface BillWork {
  /** A new khoản the caller may approve or refuse. */
  approve: boolean;
  /** Why they cannot approve it, when that is the only reason. */
  approveBlocked?: string;
  reject: boolean;
  /** Shares reported as paid, waiting for the caller (the payer) to confirm or refuse. */
  toConfirm: BillSplitDetail[];
  /** Money to pay back from the club's fund. */
  refund: boolean;
  /** Paying it back needs the transfer attached first (Plan AR). */
  needsProof?: boolean;
}

export function workOf(bill: Pick<BillDetail, 'actions' | 'splits'>): BillWork {
  const approve = actionOf(bill.actions, 'approve');
  const payBack = actionOf(bill.actions, 'payBack');
  return {
    approve: mayDo(bill.actions, 'approve'),
    ...(approve?.blocked ? { approveBlocked: approve.blocked } : {}),
    reject: mayDo(bill.actions, 'reject'),
    toConfirm: bill.splits.filter((s) => mayDo(s.actions, 'confirm')),
    refund: mayDo(bill.actions, 'payBack'),
    ...(payBack?.needsProof ? { needsProof: true } : {}),
  };
}

export const hasWork = (w: BillWork): boolean => w.approve || w.reject || w.toConfirm.length > 0 || w.refund;

/** The one sentence at the head of "Việc của bạn" for each kind of work. */
export function workSentence(bill: Pick<BillDetail, 'total' | 'payerName' | 'createdByName'>, w: BillWork): string[] {
  const out: string[] = [];
  if (w.approve || w.reject) {
    out.push(`${bill.createdByName} tạo khoản này, chờ bạn duyệt.`);
  }
  if (w.toConfirm.length > 0) {
    const sum = w.toConfirm.reduce((t, s) => t + s.amount, 0);
    // "Only when the money is in" is asked where it helps, in the question after Xác nhận (Plan CP 3).
    out.push(`${w.toConfirm.length} người chờ bạn xác nhận, ${formatCurrency(sum)}.`);
  }
  if (w.refund) out.push(`Quỹ CLB cần hoàn ${formatCurrency(bill.total)} cho ${bill.payerName}.`);
  return out;
}

/** The question before the payer records a share nobody reported (cash): the warning the plan asks for. */
export const settleWarning = (name: string): string =>
  `${name} chưa báo đã thanh toán khoản này. Chỉ ghi nếu bạn chắc đã nhận được tiền.`;

/** The same question for several people: who has not reported, and the condition for recording them anyway. */
export const settleManyWarning = (names: string[]): string =>
  `${names.join(', ')} chưa báo đã thanh toán khoản này. Chỉ ghi nếu bạn chắc đã nhận được tiền của từng người.`;

/** The kind of action a share can take part in when several are chosen, or null when it has none: reported shares are confirmed, unreported ones recorded as cash. */
export type ShareKind = 'report' | 'cash';
export const shareKind = (s: Pick<BillSplitDetail, 'actions'>): ShareKind | null => (mayDo(s.actions, 'confirm') ? 'report' : mayDo(s.actions, 'settle') ? 'cash' : null);

