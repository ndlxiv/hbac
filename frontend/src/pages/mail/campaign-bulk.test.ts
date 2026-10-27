import { describe, expect, it } from 'vitest';
import { campaignKind, campaignWhy } from './campaign-bulk';

// Chọn on the campaign list (Plan BW): stop the ones sending, send the paused ones on, one kind at a time.
describe('what Chọn can do on the campaign list', () => {
  it('stops a campaign that is sending and sends a paused one on', () => {
    expect(campaignKind({ status: 'sending' })).toBe('pause');
    expect(campaignKind({ status: 'paused' })).toBe('resume');
  });

  it('has nothing to do on a draft or a finished campaign', () => {
    expect(campaignKind({ status: 'draft' })).toBeNull();
    expect(campaignKind({ status: 'done' })).toBeNull();
  });

  it('says why a campaign cannot be ticked now', () => {
    expect(campaignWhy({ status: 'draft' }, 'pause')).toContain('Nháp');
    expect(campaignWhy({ status: 'done' }, 'pause')).toContain('Đã gửi xong');
    expect(campaignWhy({ status: 'paused' }, 'pause')).toContain('đang gửi');
    expect(campaignWhy({ status: 'sending' }, 'resume')).toContain('tạm dừng');
  });
});
