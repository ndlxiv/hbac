import type { BillDetail, BillSplitDetail, BillTimelineEntry, PaidStatus } from '@hbac/contract';
import { formatCurrency } from '../../lib/format';

/**
 * What a khoản's dialog asks of the person looking at it (Plan BV). The server says what the caller
 * may do (the `can*` flags); this only words it and gathers it. "Duyệt" is for a new khoản; a share
 * the payer has been told is paid is "xác nhận".
 */

/** A share's state in words (the payer reads "Chờ xác nhận" as: they said they paid, I have not confirmed). */
export const SHARE_LABEL: Record<PaidStatus, string> = {
  PAID: 'Đã thanh toán',
  PENDING: 'Chờ xác nhận',
  UNPAID: 'Chưa thanh toán',
};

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

export function workOf(bill: Pick<BillDetail, 'canApprove' | 'canReject' | 'approveBlocked' | 'canMarkReimbursed' | 'reimburseNeedsProof' | 'splits'>): BillWork {
  return {
    approve: bill.canApprove,
    ...(bill.approveBlocked ? { approveBlocked: bill.approveBlocked } : {}),
    reject: bill.canReject,
    toConfirm: bill.splits.filter((s) => s.canReview),
    refund: bill.canMarkReimbursed,
    ...(bill.canMarkReimbursed && bill.reimburseNeedsProof ? { needsProof: true } : {}),
  };
}

export const hasWork = (w: BillWork): boolean => w.approve || w.reject || w.toConfirm.length > 0 || w.refund;

/** The one sentence at the head of "Việc của bạn" for each kind of work. */
export function workSentence(bill: Pick<BillDetail, 'total' | 'payerName' | 'createdByName'>, w: BillWork): string[] {
  const out: string[] = [];
  if (w.approve || w.reject) {
    out.push(`${bill.createdByName} tạo khoản này và đang chờ bạn duyệt. Duyệt thì khoản có hiệu lực, tiền được chia và mọi người trên khoản nhận thông báo.`);
  }
  if (w.toConfirm.length > 0) {
    const sum = w.toConfirm.reduce((t, s) => t + s.amount, 0);
    out.push(`${w.toConfirm.length} phần chờ bạn xác nhận, tổng ${formatCurrency(sum)}. Chỉ xác nhận khi tiền đã về tài khoản của bạn.`);
  }
  if (w.refund) out.push(`Quỹ CLB cần hoàn ${formatCurrency(bill.total)} cho ${bill.payerName}. Chuyển khoản xong thì bấm Đã hoàn tiền.`);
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
export const shareKind = (s: Pick<BillSplitDetail, 'canReview' | 'canSettle'>): ShareKind | null => (s.canReview ? 'report' : s.canSettle ? 'cash' : null);

/** One line of the khoản's history. */
export function timelineText(e: BillTimelineEntry): string {
  const by = e.byName ?? '';
  const who = e.subjectName ?? '';
  switch (e.kind) {
    case 'created': return `${by} tạo khoản`.trim();
    case 'approved': return by ? `${by} duyệt khoản` : 'Khoản được duyệt';
    case 'rejected': return `${by ? `${by} từ chối khoản` : 'Khoản bị từ chối'}${e.note ? `: ${e.note}` : ''}`;
    case 'claimed': return `${who} báo đã thanh toán`;
    case 'confirmed': return `${by ? `${by} xác nhận` : 'Đã xác nhận'} đã nhận tiền của ${who}`;
    case 'refused': return `${by ? `${by} chưa nhận được tiền` : 'Chưa nhận được tiền'} của ${who}, phần này trở lại chưa thanh toán`;
    case 'recorded': return `${by ? `${by} ghi nhận` : 'Ghi nhận'} đã nhận tiền của ${who} (người này chưa báo thanh toán)`;
    case 'revoked': return `${by ? `${by} thu hồi` : 'Thu hồi'} xác nhận đã nhận tiền của ${who}${e.note ? `. Lý do: ${e.note}` : ''}`;
    case 'edited': return `${by ? `${by} sửa khoản` : 'Khoản được sửa'}${e.note ? `: ${e.note}` : ''}`;
    case 'reimbursed': return by ? `${by} đã hoàn tiền từ quỹ` : 'Đã hoàn tiền từ quỹ';
    case 'cancelled': return `${by ? `${by} huỷ khoản` : 'Khoản bị huỷ'}${e.note ? `: ${e.note}` : ''}`;
  }
}

/** "dd/MM HH:mm" for an instant, "dd/MM" for a day. Read from the text: the instants carry +07:00. */
export function timelineWhen(e: BillTimelineEntry): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(e.at);
  if (!m) return '';
  return e.day || !m[4] ? `${m[3]}/${m[2]}/${m[1]}` : `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}`;
}
