import type { CampaignSummary } from '@hbac/contract';
import { useConfirm } from '../../contexts/confirm';
import { useBulkRun } from '../../hooks/use-bulk-run';
import { useCampaignAction } from '../../services/mail-queries';

/**
 * Stopping or sending on several campaigns at once (Plan BW). Each goes through the same action and the
 * same server rules as one (`useBulkRun`); sending on asks once for the whole choice. True once it ran.
 */
export function useBulkCampaigns() {
  const confirm = useConfirm();
  const action = useCampaignAction();
  const { busy, each } = useBulkRun();
  const name = (c: CampaignSummary) => `"${c.name}"`;

  const pauseMany = (rows: CampaignSummary[]): Promise<boolean> =>
    rows.length === 0 ? Promise.resolve(false) : each(rows, name, (c) => action.mutateAsync({ id: c.id, action: 'pause' }), (n) => `Đã tạm dừng ${n} đợt gửi`);

  const resumeMany = async (rows: CampaignSummary[]): Promise<boolean> => {
    if (rows.length === 0) return false;
    const people = rows.reduce((t, c) => t + Math.max(0, c.total - c.sent - c.failed), 0);
    const ok = await confirm(`Gửi tiếp ${rows.length} đợt cho ${people} người chưa nhận? Hạn mức mail trong ngày vẫn áp dụng, đợt nào vượt sẽ tự tạm dừng.`, {
      title: `Gửi tiếp ${rows.length} đợt?`,
      confirmText: `Gửi tiếp ${rows.length} đợt`,
    });
    if (!ok) return false;
    return each(rows, name, (c) => action.mutateAsync({ id: c.id, action: 'send' }), (n) => `Đang gửi tiếp ${n} đợt gửi`);
  };

  return { busy, pauseMany, resumeMany };
}
