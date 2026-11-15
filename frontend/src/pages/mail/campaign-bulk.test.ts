import { describe, expect, it } from 'vitest';
import { campaignKind, campaignWhy } from './campaign-bulk';

const c = (status: 'draft' | 'sending' | 'paused' | 'done', left = 1) => ({ status, total: left + 2, sent: 1, failed: 1 });

// Chọn on the campaign list (Plan BW): stop the ones sending, send the paused ones on, one kind at a time.
describe('what Chọn can do on the campaign list', () => {
  it('stops a campaign that is sending and sends a paused one on', () => {
    expect(campaignKind(c('sending'))).toBe('pause');
    expect(campaignKind(c('paused'))).toBe('resume');
  });

  it('has nothing to do on a draft or a finished campaign', () => {
    expect(campaignKind(c('draft'))).toBeNull();
    expect(campaignKind(c('done'))).toBeNull();
  });

  it('has nothing to send on when a paused one has nobody left', () => {
    expect(campaignKind(c('paused', 0))).toBeNull();
    expect(campaignWhy(c('paused', 0), null)).toContain('Không còn ai');
  });

  it('says why a campaign cannot be ticked now', () => {
    expect(campaignWhy(c('draft'), 'pause')).toContain('Nháp');
    expect(campaignWhy(c('done'), 'pause')).toContain('Đã gửi xong');
    expect(campaignWhy(c('paused'), 'pause')).toContain('đang gửi');
    expect(campaignWhy(c('sending'), 'resume')).toContain('tạm dừng');
  });
});
