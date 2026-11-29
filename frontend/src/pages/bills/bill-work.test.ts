import { billActions, shareActions, type BillDetail, type BillSplitDetail } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { SHARE_LABEL, hasWork, settleWarning, workOf, workSentence } from './bill-work';

// The lists are built as the server builds them (Plan CY 1), from the flags each case sets.
const split = (o: Partial<BillSplitDetail>): BillSplitDetail => {
  const s = { memberId: '2', memberName: 'An', amount: 100, paidStatus: 'UNPAID' as const, ...o };
  return { ...s, actions: shareActions(s) };
};
const bill = (o: Partial<BillDetail> = {}) => {
  const b = { canApprove: false, canReject: false, canMarkReimbursed: false, splits: [], total: 300, payerName: 'Ứng', createdByName: 'Bình', ...o } as unknown as BillDetail;
  return { ...b, actions: billActions(b, { canDelete: false }) };
};

describe('what a khoản asks of the viewer', () => {
  it('nothing for a viewer with no flag set', () => {
    const w = workOf(bill({ splits: [split({ paidStatus: 'PENDING' })] }));
    expect(hasWork(w)).toBe(false);
    expect(workSentence(bill(), w)).toEqual([]);
  });

  it('gathers only the shares the server lets the viewer confirm', () => {
    const w = workOf(bill({ splits: [split({ memberId: '2', paidStatus: 'PENDING', canReview: true }), split({ memberId: '3', paidStatus: 'UNPAID', canSettle: true }), split({ memberId: '4', paidStatus: 'PENDING', canReview: true, amount: 50 })] }));
    expect(w.toConfirm.map((s) => s.memberId)).toEqual(['2', '4']);
    expect(workSentence(bill(), w)).toEqual(['2 người chờ bạn xác nhận, 150 đ.']);
    // A share only the payer may record by hand is not "work waiting": it hides in the row's menu.
    expect(hasWork(workOf(bill({ splits: [split({ canSettle: true })] })))).toBe(false);
  });

  it('words the approval and the reimbursement', () => {
    expect(workSentence(bill(), workOf(bill({ canApprove: true, canReject: true }))).join(' ')).toBe('Bình tạo khoản này, chờ bạn duyệt.');
    expect(workSentence(bill(), workOf(bill({ canMarkReimbursed: true })))[0]).toBe('Quỹ CLB cần hoàn 300 đ cho Ứng.');
  });

  it('keeps the reason an approval is blocked', () => {
    expect(workOf(bill({ canReject: true, approveBlocked: 'Cần người khác' })).approveBlocked).toBe('Cần người khác');
  });
});

describe('words', () => {
  it('"duyệt" is only for a new khoản: a share is "xác nhận"', () => {
    expect(Object.values(SHARE_LABEL)).toEqual(['Đã thanh toán', 'Chờ xác nhận', 'Chưa thanh toán']);
    expect(Object.values(SHARE_LABEL).join(' ')).not.toMatch(/duyệt/i);
  });

  it('warns that the member has not reported paying', () => {
    expect(settleWarning('An')).toBe('An chưa báo đã thanh toán khoản này. Chỉ ghi nếu bạn chắc đã nhận được tiền.');
  });

  // The history's lines and dates: bill-history.test.ts (Plan CP 1).

});
