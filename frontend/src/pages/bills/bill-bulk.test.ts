import { describe, expect, it } from 'vitest';
import { remindable, remindWhy } from './bill-bulk';

// Chọn on Thu/Chi, Của tôi (Plan BW): remind the people who have not paid, on several khoản at once.
describe('which khoản can be reminded in a choice', () => {
  it('is an open shared khoản with someone still owing', () => {
    expect(remindable({ kind: 'split', status: 'OPEN', unpaid: 2 })).toBe(true);
  });

  it('is not a fund payment, a khoản not yet open, or one everyone has paid', () => {
    expect(remindable({ kind: 'reimburse', status: 'OPEN', unpaid: 0 })).toBe(false);
    expect(remindable({ kind: 'split', status: 'PENDING_APPROVAL', unpaid: 3 })).toBe(false);
    expect(remindable({ kind: 'split', status: 'OPEN', unpaid: 0 })).toBe(false);
    expect(remindable({ kind: 'split', status: 'DONE', unpaid: 0 })).toBe(false);
  });

  it('says why a khoản has no tick', () => {
    expect(remindWhy({ kind: 'reimburse', status: 'OPEN', unpaid: 0 })).toContain('hoàn ứng');
    expect(remindWhy({ kind: 'split', status: 'PENDING_APPROVAL', unpaid: 3 })).toContain('Chưa mở thu');
    expect(remindWhy({ kind: 'split', status: 'OPEN', unpaid: 0 })).toContain('đã trả');
  });
});
