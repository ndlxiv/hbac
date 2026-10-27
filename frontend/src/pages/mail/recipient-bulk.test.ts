import { describe, expect, it } from 'vitest';
import { retryable, retryWhy } from './recipient-bulk';

// Chọn on the recipient table (Plan BW): send again to the failed ones.
describe('what Chọn can do on the recipient table', () => {
  it('can send again only to a recipient whose mail failed', () => {
    expect(retryable({ status: 'failed' })).toBe(true);
    for (const status of ['sent', 'pending', 'held'] as const) expect(retryable({ status })).toBe(false);
  });

  it('says why anyone else cannot be ticked', () => {
    expect(retryWhy({ status: 'sent' })).toContain('Đã gửi');
    expect(retryWhy({ status: 'pending' })).toContain('chờ gửi');
    expect(retryWhy({ status: 'held' })).toContain('Chưa gửi');
  });
});
