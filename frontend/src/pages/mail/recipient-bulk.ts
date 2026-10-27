import type { CampaignRecipient } from '@hbac/contract';

/**
 * What Chọn can do on a campaign's recipient table (Plan BW): send again to the ones whose mail failed.
 * The server puts exactly the ones named back in the queue (`retryCampaign` with their ids), so only a
 * failed row can be ticked.
 */
export const retryable = (r: Pick<CampaignRecipient, 'status'>): boolean => r.status === 'failed';

/** The short reason a recipient cannot be ticked. */
export const retryWhy = (r: Pick<CampaignRecipient, 'status'>): string =>
  r.status === 'sent' ? 'Đã gửi, không cần gửi lại' : r.status === 'pending' ? 'Đang chờ gửi' : 'Chưa gửi, sẽ gửi cùng đợt';
