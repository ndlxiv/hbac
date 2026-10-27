import type { MyApprovalRow } from '@hbac/contract';
import { useConfirm } from '../../contexts/confirm';
import { useBulkRun } from '../../hooks/use-bulk-run';
import { formatCurrency } from '../../lib/format';
import { useApproveBill, useBillMailSender, useMarkReimbursed, useRejectBill } from '../../services/queries';

/**
 * Doing the same thing to several khoản of Duyệt at once (Plan BW). Each khoản goes through the same
 * action and the same server rules as one (`useBulkRun`). One question is asked for the whole choice.
 * True once it ran.
 */
export function useBulkApprovals() {
  const confirm = useConfirm();
  const sendRounds = useBillMailSender();
  const approveMut = useApproveBill();
  const rejectMut = useRejectBill();
  const reimbursedMut = useMarkReimbursed();
  const { busy, each } = useBulkRun();
  const name = (r: MyApprovalRow) => `#${r.billId}`;

  const approveMany = async (rows: MyApprovalRow[]): Promise<boolean> => {
    if (rows.length === 0) return false;
    const ok = await confirm(`Duyệt ${rows.length} khoản mới? Mỗi khoản có hiệu lực, tiền được chia và mọi người trên khoản nhận thông báo.`, {
      title: `Duyệt ${rows.length} khoản?`,
      confirmText: `Duyệt ${rows.length} khoản`,
    });
    if (!ok) return false;
    return each(
      rows,
      name,
      async (r) => {
        const res = await approveMut.mutateAsync(r.billId);
        // The notice to everyone owing was queued with the approval (Plan BM): its progress shows in the corner.
        if (res.mailToSend) void sendRounds(r.billId, 'notice');
      },
      (n) => `Đã duyệt ${n} khoản`,
    );
  };

  const rejectMany = async (rows: MyApprovalRow[]): Promise<boolean> => {
    if (rows.length === 0) return false;
    const reason = await confirm(`Từ chối ${rows.length} khoản? Mỗi người tạo nhận email kèm lý do, và các khoản rời khỏi danh sách chờ.`, {
      title: `Từ chối ${rows.length} khoản?`,
      danger: true,
      confirmText: `Từ chối ${rows.length} khoản`,
      withInput: true,
      inputLabel: 'Lý do từ chối',
      inputPlaceholder: 'VD: Trùng khoản / sai số tiền',
      inputRequired: true,
    });
    if (reason == null) return false;
    return each(rows, name, (r) => rejectMut.mutateAsync({ billId: r.billId, reason: String(reason) }), (n) => `Đã từ chối ${n} khoản`);
  };

  const payBackMany = async (rows: MyApprovalRow[]): Promise<boolean> => {
    if (rows.length === 0) return false;
    const total = rows.reduce((t, r) => t + r.amount, 0);
    const ok = await confirm(`Xác nhận đã chuyển khoản hoàn ${formatCurrency(total)} cho ${rows.length} khoản? Mỗi người ứng tiền nhận thông báo đã được hoàn.`, {
      title: `Đã hoàn tiền ${rows.length} khoản?`,
      confirmText: `Đã hoàn ${rows.length} khoản`,
    });
    if (!ok) return false;
    return each(rows, name, (r) => reimbursedMut.mutateAsync(r.billId), (n) => `Đã ghi nhận hoàn tiền ${n} khoản`);
  };

  return { busy, approveMany, rejectMany, payBackMany };
}
