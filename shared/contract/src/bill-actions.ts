import type { BillDetail, BillSplitDetail } from './types.js';

/**
 * What a member may do on a khoản, as a list the server hands out (Plan CY 1, 29/11/2026, after eoffice's
 * `useGetAvailableActions`): the screen draws what is in it and nothing else, so a button seen and an action
 * accepted cannot disagree. Each item is worded here once; `blocked` keeps it on screen, disabled, with why.
 */
export type BillActionCode =
  | 'approve'
  | 'reject'
  | 'payBack'
  | 'undoPayBack'
  | 'edit'
  | 'remind'
  | 'resend'
  | 'retryMail'
  | 'attach'
  | 'cancel'
  | 'delete';

/** What may be done on one person's share. */
export type ShareActionCode = 'confirm' | 'refuse' | 'settle' | 'revoke' | 'settleOnBehalf';

export interface BillActionItem<C extends string = BillActionCode> {
  code: C;
  /** The words of its button or menu row. */
  label: string;
  /** A reason is asked first: `required` (the action refuses without one) or `optional`. */
  reason?: 'required' | 'optional';
  /** Shown but not to be pressed now, and why, in one short sentence. */
  blocked?: string;
  /** A line under it that helps, while it can be pressed. */
  hint?: string;
  /** `edit`: amounts, payer and people may change (`full`), or only the description and date (`basics`). */
  scope?: 'full' | 'basics';
  /** `payBack`: the transfer is attached by the one paying back first (Plan AR). */
  needsProof?: boolean;
}

export type ShareActionItem = BillActionItem<ShareActionCode>;

/** The flags `getBillDetail` decides with (kept on the answer one release, then only the list). */
type Flags = Pick<
  BillDetail,
  | 'status'
  | 'canApprove'
  | 'canReject'
  | 'approveBlocked'
  | 'canMarkReimbursed'
  | 'reimburseNeedsProof'
  | 'canUndoReimburse'
  | 'canEditFully'
  | 'canEditBasics'
  | 'canCancel'
  | 'lockedReason'
  | 'canRemind'
  | 'remindBlocked'
  | 'canResend'
  | 'canRetryMail'
  | 'canAttach'
> & { splits: Array<Pick<BillSplitDetail, 'paidStatus'>> };

/** The khoản's own actions, in the order its screen shows them. `canDelete`: the caller holds `bills.delete`. */
export function billActions(b: Flags, opts: { canDelete: boolean }): BillActionItem[] {
  const out: BillActionItem[] = [];
  if (b.canApprove) out.push({ code: 'approve', label: 'Duyệt' });
  else if (b.canReject && b.approveBlocked) out.push({ code: 'approve', label: 'Duyệt', blocked: b.approveBlocked });
  if (b.canReject) out.push({ code: 'reject', label: 'Từ chối', reason: 'required' });
  if (b.canMarkReimbursed) out.push({ code: 'payBack', label: 'Đã hoàn tiền', ...(b.reimburseNeedsProof ? { needsProof: true } : {}) });
  if (b.canUndoReimburse) out.push({ code: 'undoPayBack', label: 'Hoàn tác đã hoàn tiền', reason: 'required' });
  // A rejected khoản is edited and sent for approval again (Plan AR).
  const editLabel = b.status === 'REJECTED' ? 'Sửa và gửi duyệt lại' : 'Sửa khoản';
  if (b.canEditBasics) {
    out.push({ code: 'edit', label: editLabel, scope: b.canEditFully ? 'full' : 'basics', ...(!b.canEditFully && b.lockedReason ? { hint: b.lockedReason } : {}) });
  } else if (b.lockedReason && b.status !== 'CANCELLED') {
    out.push({ code: 'edit', label: 'Sửa khoản', blocked: b.lockedReason });
  }
  if (b.canRemind) {
    const unpaid = b.splits.filter((s) => s.paidStatus === 'UNPAID').length;
    const blocked = b.remindBlocked ?? (unpaid === 0 ? 'Mọi người đã trả hoặc đã báo thanh toán' : undefined);
    out.push({ code: 'remind', label: unpaid > 0 ? `Nhắc ${unpaid} người chưa trả` : 'Nhắc người chưa trả', ...(blocked ? { blocked } : {}) });
  }
  if (b.canResend) out.push({ code: 'resend', label: 'Gửi lại thông báo' });
  if (b.canRetryMail) out.push({ code: 'retryMail', label: 'Gửi lại cho người lỗi' });
  if (b.canAttach) out.push({ code: 'attach', label: 'Thêm minh chứng' });
  if (b.canCancel) out.push({ code: 'cancel', label: 'Huỷ khoản', reason: 'required' });
  // Last, apart from Huỷ khoản: it cannot be undone.
  if (opts.canDelete) out.push({ code: 'delete', label: 'Xoá vĩnh viễn', hint: 'Xoá cả lịch sử, không khôi phục được' });
  return out;
}

/** One share's actions, from the flags the server set on it. */
export function shareActions(s: Pick<BillSplitDetail, 'canReview' | 'canSettle' | 'canRevoke' | 'canSettleOnBehalf'>): ShareActionItem[] {
  const out: ShareActionItem[] = [];
  if (s.canReview) out.push({ code: 'confirm', label: 'Xác nhận' }, { code: 'refuse', label: 'Chưa nhận được', reason: 'optional' });
  if (s.canSettle) out.push({ code: 'settle', label: 'Ghi đã nhận tiền' });
  if (s.canRevoke) out.push({ code: 'revoke', label: 'Thu hồi xác nhận', reason: 'required' });
  if (s.canSettleOnBehalf) out.push({ code: 'settleOnBehalf', label: 'Ghi nhận thay người ứng', reason: 'required' });
  return out;
}

/** The item of that code, if the list holds it. */
export const actionOf = <C extends string>(list: ReadonlyArray<BillActionItem<C>> | undefined, code: C): BillActionItem<C> | undefined =>
  list?.find((a) => a.code === code);

/** The list holds it and it can be pressed now. */
export const mayDo = <C extends string>(list: ReadonlyArray<BillActionItem<C>> | undefined, code: C): boolean => {
  const a = actionOf(list, code);
  return Boolean(a && !a.blocked);
};
