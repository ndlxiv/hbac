import type { CampaignSummary } from '@hbac/contract';

/**
 * What Chọn can do on the campaign list (Plan BW): stop the ones sending, or send the paused ones on. One
 * kind at a time, so a choice never mixes the two. A draft or a finished campaign has nothing to do this way.
 */
export type CampaignBulkKind = 'pause' | 'resume';

export const campaignKind = (c: Pick<CampaignSummary, 'status'>): CampaignBulkKind | null => (c.status === 'sending' ? 'pause' : c.status === 'paused' ? 'resume' : null);

/** The short reason a campaign cannot be ticked now. */
export const campaignWhy = (c: Pick<CampaignSummary, 'status'>, lock: CampaignBulkKind | null): string =>
  campaignKind(c) === null ? (c.status === 'draft' ? 'Nháp, mở ra để soạn và gửi' : 'Đã gửi xong, không còn gì để làm') : lock === 'pause' ? 'Đang chọn đợt đang gửi, không chọn cùng' : 'Đang chọn đợt tạm dừng, không chọn cùng';
