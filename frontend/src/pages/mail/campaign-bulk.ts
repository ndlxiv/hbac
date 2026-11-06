import type { CampaignSummary } from '@hbac/contract';
import { leftToSend } from './campaign-list';

/**
 * What Chọn can do on the campaign list (Plan BW): stop the ones sending, or send the paused ones on. One
 * kind at a time, so a choice never mixes the two. A draft or a finished campaign has nothing to do this way.
 */
export type CampaignBulkKind = 'pause' | 'resume';

type Row = Pick<CampaignSummary, 'status' | 'total' | 'sent' | 'failed'>;

export const campaignKind = (c: Row): CampaignBulkKind | null => (c.status === 'sending' ? 'pause' : c.status === 'paused' && leftToSend(c) > 0 ? 'resume' : null);

/** The short reason a campaign cannot be ticked now. */
export const campaignWhy = (c: Row, lock: CampaignBulkKind | null): string =>
  campaignKind(c) === null ? (c.status === 'draft' ? 'Nháp, mở ra để soạn và gửi' : c.status === 'paused' ? 'Không còn ai để gửi tiếp' : 'Đã gửi xong, không còn gì để làm') : lock === 'pause' ? 'Đang chọn đợt đang gửi, không chọn cùng' : 'Đang chọn đợt tạm dừng, không chọn cùng';
