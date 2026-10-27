import type { MyCreatedBill } from '@hbac/contract';
import { useConfirm } from '../../contexts/confirm';
import { useBulkRun } from '../../hooks/use-bulk-run';
import { useBillAction, useBillMailSender } from '../../services/queries';

/**
 * Reminding the people who have not paid on several khoản at once (Plan BW). Each khoản goes through the
 * same action and the same server rules as one (`useBulkRun`): the payer once per Vietnam day, an approver
 * any time; a refusal is listed with its reason. One question for the whole choice. True once it ran.
 */
export function useBulkBills() {
  const confirm = useConfirm();
  const mail = useBillAction();
  const sendRounds = useBillMailSender();
  const { busy, each } = useBulkRun();

  const remindMany = async (bills: MyCreatedBill[]): Promise<boolean> => {
    if (bills.length === 0) return false;
    const people = bills.reduce((t, b) => t + b.unpaid, 0);
    const ok = await confirm(`Gửi email nhắc ${people} người chưa trả trên ${bills.length} khoản? Mỗi khoản chỉ nhắc được một lần mỗi ngày.`, {
      title: `Nhắc thanh toán ${bills.length} khoản?`,
      confirmText: `Nhắc ${bills.length} khoản`,
    });
    if (!ok) return false;
    return each(
      bills,
      (b) => `#${b.billId}`,
      async (b) => {
        const r = await mail.mutateAsync({ billId: Number(b.billId), action: 'REMIND_UNPAID' });
        if (!r.success || !r.queued) throw new Error(r.message);
        // Queued with the action (Plan BM): the corner note shows the sending and then how it went.
        void sendRounds(Number(b.billId), 'remind');
      },
      (n) => `Đã xếp mail nhắc cho ${n} khoản`,
    );
  };

  return { busy, remindMany };
}
