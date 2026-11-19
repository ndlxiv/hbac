import type { MyApprovalRow } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { DONE_CHIPS, doneWhen, rowSentence } from './approval-rows';

const row = (o: Partial<MyApprovalRow>): MyApprovalRow => ({
  billId: 12, kind: 'split', status: 'OPEN', description: 'Ăn uống', date: '2026-10-01', payerName: 'Lê Minh Cường', createdByName: 'An', what: 'approve', amount: 300000, ...o,
});
const now = Date.parse('2026-10-27T10:00:00+07:00');

describe('the sentence on a row', () => {
  it('says what waits on the viewer', () => {
    expect(rowSentence(row({ what: 'approve' }), now)).toBe('Duyệt khoản mới 300.000 đ của An');
    expect(rowSentence(row({ what: 'confirm', shares: 3, amount: 900000 }), now)).toBe('3 phần chờ bạn xác nhận, 900.000 đ');
    expect(rowSentence(row({ what: 'refund', amount: 350000 }), now)).toBe('Hoàn 350.000 đ cho Lê Minh Cường');
  });

  it('says what the viewer did, and when', () => {
    expect(rowSentence(row({ what: 'approved', at: '2026-10-12T09:15:00+07:00' }), now)).toBe('Bạn đã duyệt 12/10, 09:15');
    expect(rowSentence(row({ what: 'rejected', at: '2026-10-27T08:00:00+07:00' }), now)).toBe('Bạn đã từ chối 08:00 hôm nay');
    expect(rowSentence(row({ what: 'confirmed', shares: 2, amount: 200000, at: '2026-10-12' }), now)).toBe('Bạn đã xác nhận 2 phần, 200.000 đ, 12/10');
    expect(rowSentence(row({ what: 'reimbursed' }), now)).toBe('Bạn đã hoàn tiền');
  });

  it('never uses a middle dot or an em dash', () => {
    for (const what of ['approve', 'confirm', 'refund', 'approved', 'rejected', 'confirmed', 'reimbursed'] as const) {
      expect(rowSentence(row({ what, shares: 1, at: '2026-10-12T09:15:00+07:00' }), now)).not.toMatch(/[·—]/);
    }
  });
});

describe('the chips of Đã xử lý', () => {
  it('are the four kinds of work, and reading a bare day does not need a time', () => {
    expect(DONE_CHIPS.map((c) => c.key)).toEqual(['approved', 'rejected', 'confirmed', 'reimbursed']);
    expect(doneWhen('2026-10-02', now)).toBe('02/10');
    expect(doneWhen(undefined, now)).toBe('');
  });
});
