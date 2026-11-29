import { actionOf, friendlyError, type BillDetail, type BillSplitDetail } from '@hbac/contract';
import { useState } from 'react';
import { useConfirm } from '../../contexts/confirm';
import { useToast } from '../../contexts/toast';
import { useAuthGuard } from '../../hooks/use-auth-guard';
import { formatCurrency } from '../../lib/format';
import { claimedWhen } from '../approvals/approval-groups';
import { useApproveBill, useBillMailSender, useMarkReimbursed, useRejectBill, useReviewPayment, useRevokePayment, useSettleOnBehalf, useSettlePayment, useUndoReimbursed } from '../../services/queries';
import { settleManyWarning, settleWarning } from './bill-work';

/**
 * The things a khoản's dialog lets its viewer do about it (Plan BV): approve or refuse a new khoản,
 * confirm or refuse a share reported as paid, record a share nobody reported (cash), pay a
 * reimbursement back. Each asks first, goes through the action the server already guards, and the
 * dialog reads the khoản again, so the badges change where they stand. Only one runs at a time.
 */
export function useBillWork(bill: BillDetail | undefined) {
  const confirm = useConfirm();
  const toast = useToast();
  const handleAuthError = useAuthGuard();
  const sendRounds = useBillMailSender();
  const approveMut = useApproveBill();
  const rejectMut = useRejectBill();
  const reviewMut = useReviewPayment();
  const settleMut = useSettlePayment();
  const revokeMut = useRevokePayment();
  const reimbursedMut = useMarkReimbursed();
  const undoReimbursedMut = useUndoReimbursed();
  const onBehalfMut = useSettleOnBehalf();
  const [busy, setBusy] = useState<string | null>(null);

  const run = async (key: string, job: () => Promise<void>) => {
    setBusy(key);
    try {
      await job();
    } catch (e) {
      if (!handleAuthError(e)) toast.error(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  const approve = async () => {
    if (!bill) return;
    const ok = await confirm(
      `Duyệt Khoản #${bill.billId} (${bill.description})? Khoản có hiệu lực, tiền được chia và mọi người trên khoản nhận thông báo.`,
      { title: 'Duyệt khoản', confirmText: 'Duyệt khoản' },
    );
    if (!ok) return;
    await run('approve', async () => {
      const res = await approveMut.mutateAsync(bill.billId);
      toast.success(`Đã duyệt Khoản #${bill.billId}`);
      // The notice to everyone owing was queued with the approval (Plan BM): its progress shows in the corner.
      if (res.mailToSend) void sendRounds(bill.billId, 'notice');
    });
  };

  const reject = async () => {
    if (!bill) return;
    const entered = await confirm(
      `Từ chối Khoản #${bill.billId} (${bill.description})? Người tạo nhận email kèm lý do, và khoản rời khỏi danh sách chờ.`,
      {
        title: 'Từ chối khoản', danger: true, confirmText: 'Từ chối khoản',
        withInput: true, inputLabel: 'Lý do từ chối',
        inputPlaceholder: 'VD: Trùng khoản / sai số tiền...', inputRequired: true,
      },
    );
    if (entered == null) return;
    await run('reject', async () => {
      await rejectMut.mutateAsync({ billId: bill.billId, reason: String(entered) });
      toast.success('Đã từ chối khoản');
    });
  };

  const confirmShare = async (s: BillSplitDetail) => {
    if (!bill) return;
    const money = formatCurrency(s.amount);
    const firstName = s.memberName.trim().split(/\s+/).pop() ?? s.memberName;
    const ok = await confirm(`Chỉ xác nhận khi tiền đã về tài khoản của bạn. ${firstName} sẽ nhận thông báo đã thanh toán xong.`, {
      title: `Xác nhận đã nhận tiền của ${s.memberName}?`,
      subtitle: `${money} cho khoản "${bill.description}".`,
      details: [['Người trả', s.memberName], ['Số tiền', money], ['Báo thanh toán', claimedWhen(s.claimedAt, Date.now()) || 'không ghi giờ']],
      success: true,
      confirmText: `Xác nhận ${money}`,
    });
    if (!ok) return;
    await run(`ok:${s.memberId}`, async () => {
      await reviewMut.mutateAsync({ billId: bill.billId, memberId: s.memberId, approve: true });
      toast.success(`Đã xác nhận phần của ${s.memberName}\n${money}, ${bill.description}`);
    });
  };

  const refuseShare = async (s: BillSplitDetail) => {
    if (!bill) return;
    // A reason may go with it (Plan AR): the member reads it in their notification.
    const reason = await confirm(
      `Chưa nhận được ${formatCurrency(s.amount)} ${s.memberName} báo đã thanh toán cho khoản #${bill.billId}? Phần này trở lại chưa thanh toán, ${s.memberName} cần báo lại.`,
      {
        title: 'Chưa nhận được tiền', danger: true, confirmText: 'Chưa nhận được',
        withInput: true, inputLabel: 'Lý do (không bắt buộc)', inputPlaceholder: 'VD: Chưa thấy giao dịch trong tài khoản',
      },
    );
    if (reason == null) return;
    await run(`no:${s.memberId}`, async () => {
      await reviewMut.mutateAsync({ billId: bill.billId, memberId: s.memberId, approve: false, reason: String(reason).trim() || undefined });
      toast.success(`Đã trả phần của ${s.memberName} về chưa thanh toán`);
    });
  };

  /** Several shares one after the other, each through the same action as one; a refusal is listed with its reason and never stops the rest. True once it ran. */
  const eachShare = async (key: string, shares: BillSplitDetail[], one: (s: BillSplitDetail) => Promise<unknown>, done: (n: number) => string): Promise<boolean> => {
    let ran = false;
    await run(key, async () => {
      ran = true;
      const failed: string[] = [];
      for (const s of shares) {
        try {
          await one(s);
        } catch (e) {
          if (handleAuthError(e)) return;
          failed.push(`${s.memberName}: ${friendlyError(e)}`);
        }
      }
      const n = shares.length - failed.length;
      if (failed.length === 0) toast.success(done(n));
      else toast.error(`Làm được ${n}/${shares.length} phần. ${failed.join('; ')}`);
    });
    return ran;
  };

  /** The shares chosen with Chọn that were reported: one question naming how many and how much. */
  const confirmMany = async (shares: BillSplitDetail[]): Promise<boolean> => {
    if (!bill || shares.length === 0) return false;
    const total = shares.reduce((t, s) => t + s.amount, 0);
    const ok = await confirm(
      `Chỉ xác nhận khi tiền đã về tài khoản của bạn. ${shares.length} người đã chuyển tổng ${formatCurrency(total)} cho khoản #${bill.billId} (${bill.description}) sẽ được ghi là đã thanh toán.`,
      { title: `Xác nhận đã nhận tiền của ${shares.length} người?`, success: true, confirmText: `Xác nhận ${shares.length} phần` },
    );
    if (!ok) return false;
    return eachShare('many:ok', shares, (s) => reviewMut.mutateAsync({ billId: bill.billId, memberId: s.memberId, approve: true }), (n) => `Đã xác nhận ${n} phần của khoản #${bill.billId}`);
  };

  const refuseMany = async (shares: BillSplitDetail[]): Promise<boolean> => {
    if (!bill || shares.length === 0) return false;
    const ok = await confirm(
      `Chưa nhận được tiền của ${shares.length} người báo đã thanh toán khoản #${bill.billId}? Các phần này trở lại chưa thanh toán, mỗi người cần báo lại.`,
      { title: 'Chưa nhận được tiền', danger: true, confirmText: `Chưa nhận được ${shares.length} phần` },
    );
    if (!ok) return false;
    return eachShare('many:no', shares, (s) => reviewMut.mutateAsync({ billId: bill.billId, memberId: s.memberId, approve: false }), (n) => `Đã trả ${n} phần về chưa thanh toán`);
  };

  /** Shares nobody reported (cash), several at once: the same warning, naming everyone. */
  const settleMany = async (shares: BillSplitDetail[]): Promise<boolean> => {
    if (!bill || shares.length === 0) return false;
    const ok = await confirm(settleManyWarning(shares.map((s) => s.memberName)), {
      title: `Ghi đã nhận tiền của ${shares.length} người?`,
      danger: true,
      confirmText: `Ghi đã nhận ${shares.length} phần`,
    });
    if (!ok) return false;
    return eachShare('many:cash', shares, (s) => settleMut.mutateAsync({ billId: bill.billId, memberId: s.memberId, settled: true }), (n) => `Đã ghi nhận ${n} phần thanh toán`);
  };

  /** A share nobody reported (cash): allowed, but asked with a warning that the member has not said they paid. */
  const settleShare = async (s: BillSplitDetail) => {
    if (!bill) return;
    const money = formatCurrency(s.amount);
    const ok = await confirm(settleWarning(s.memberName), {
      title: 'Ghi đã nhận tiền?',
      subtitle: `${money} của ${s.memberName} cho khoản #${bill.billId}.`,
      danger: true,
      confirmText: 'Ghi đã nhận',
    });
    if (!ok) return;
    await run(`cash:${s.memberId}`, async () => {
      await settleMut.mutateAsync({ billId: bill.billId, memberId: s.memberId, settled: true });
      toast.success('Đã ghi nhận thanh toán');
    });
  };

  /**
   * The payer takes back a confirmation they gave (a mistake, a payment that never arrived): the reason is
   * required, goes in the khoản's history and is sent to the member. Offered on any confirmed share.
   */
  const revokeShare = async (s: BillSplitDetail) => {
    if (!bill) return;
    const money = formatCurrency(s.amount);
    const reason = await confirm(
      `Phần ${money} của ${s.memberName} trở lại "Chờ xác nhận" nếu họ đã báo thanh toán, hoặc "Chưa thanh toán" nếu chưa. Lý do được ghi vào lịch sử khoản và gửi cho ${s.memberName}.`,
      {
        title: `Thu hồi xác nhận của ${s.memberName}?`, danger: true, confirmText: 'Thu hồi xác nhận',
        withInput: true, inputLabel: 'Lý do thu hồi',
        inputPlaceholder: 'VD: Bấm xác nhận nhầm khi chưa nhận được tiền', inputRequired: true,
      },
    );
    if (reason == null) return;
    await run(`revoke:${s.memberId}`, async () => {
      await revokeMut.mutateAsync({ billId: bill.billId, memberId: s.memberId, reason: String(reason) });
      toast.success(`Đã thu hồi xác nhận của ${s.memberName}`);
    });
  };

  /** For a payer whose account is locked (Plan AR): an approver records the share, saying why. */
  const settleOnBehalf = async (s: BillSplitDetail) => {
    if (!bill) return;
    const money = formatCurrency(s.amount);
    const reason = await confirm(
      `Tài khoản của ${bill.payerName} đang bị khoá nên họ không tự xác nhận được. Phần ${money} của ${s.memberName} sẽ được ghi là đã thanh toán; lý do vào lịch sử khoản và gửi cho cả hai người.`,
      {
        title: `Ghi nhận thay ${bill.payerName}?`, danger: true, confirmText: 'Ghi nhận thay',
        withInput: true, inputLabel: 'Lý do', inputPlaceholder: 'VD: Đã đối chiếu sao kê, người ứng xác nhận qua điện thoại', inputRequired: true,
      },
    );
    if (reason == null) return;
    await run(`behalf:${s.memberId}`, async () => {
      await onBehalfMut.mutateAsync({ billId: bill.billId, memberId: s.memberId, reason: String(reason) });
      toast.success(`Đã ghi nhận thay phần của ${s.memberName}`);
    });
  };

  /** A payment back taken back within 24 hours (Plan AR), always saying why. */
  const undoPayBack = async () => {
    if (!bill) return;
    const reason = await confirm(
      `Khoản hoàn ứng quay lại "chờ hoàn". Lý do được ghi vào lịch sử và gửi cho ${bill.payerName}.`,
      {
        title: 'Hoàn tác đã hoàn tiền?', danger: true, confirmText: 'Hoàn tác',
        withInput: true, inputLabel: 'Lý do', inputPlaceholder: 'VD: Bấm nhầm, chưa chuyển tiền', inputRequired: true,
      },
    );
    if (reason == null) return;
    await run('unrefund', async () => {
      await undoReimbursedMut.mutateAsync({ billId: bill.billId, reason: String(reason) });
      toast.success('Đã hoàn tác, khoản trở lại chờ hoàn');
    });
  };

  const payBack = async () => {
    if (!bill) return;
    // The transfer goes in the record first (Plan AR): said here, the server refuses too.
    if (actionOf(bill.actions, 'payBack')?.needsProof) {
      toast.info('Đính kèm ảnh giao dịch chuyển tiền ở mục Minh chứng trước, rồi bấm Đã hoàn tiền.');
      return;
    }
    const ok = await confirm(`Xác nhận đã chuyển khoản hoàn ${formatCurrency(bill.total)} cho ${bill.payerName}?`, { title: 'Đã hoàn tiền', confirmText: 'Đã hoàn' });
    if (!ok) return;
    await run('refund', async () => {
      await reimbursedMut.mutateAsync(bill.billId);
      toast.success('Đã ghi nhận hoàn tiền');
    });
  };

  return { busy, approve, reject, confirmShare, refuseShare, confirmMany, refuseMany, settleShare, settleMany, revokeShare, settleOnBehalf, payBack, undoPayBack };
}
