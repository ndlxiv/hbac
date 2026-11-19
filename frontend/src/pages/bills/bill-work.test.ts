import type { BillDetail, BillSplitDetail } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { SHARE_LABEL, hasWork, settleWarning, timelineText, timelineWhen, workOf, workSentence } from './bill-work';

const split = (o: Partial<BillSplitDetail>): BillSplitDetail => ({ memberId: '2', memberName: 'An', amount: 100, paidStatus: 'UNPAID', ...o });
const bill = (o: Partial<BillDetail> = {}) => ({
  canApprove: false, canReject: false, canMarkReimbursed: false, splits: [], total: 300, payerName: 'Ứng', createdByName: 'Bình', ...o,
}) as unknown as BillDetail;

describe('what a khoản asks of the viewer', () => {
  it('nothing for a viewer with no flag set', () => {
    const w = workOf(bill({ splits: [split({ paidStatus: 'PENDING' })] }));
    expect(hasWork(w)).toBe(false);
    expect(workSentence(bill(), w)).toEqual([]);
  });

  it('gathers only the shares the server lets the viewer confirm', () => {
    const w = workOf(bill({ splits: [split({ memberId: '2', paidStatus: 'PENDING', canReview: true }), split({ memberId: '3', paidStatus: 'UNPAID', canSettle: true }), split({ memberId: '4', paidStatus: 'PENDING', canReview: true, amount: 50 })] }));
    expect(w.toConfirm.map((s) => s.memberId)).toEqual(['2', '4']);
    expect(workSentence(bill(), w)).toEqual(['2 phần chờ bạn xác nhận, tổng 150 đ. Chỉ xác nhận khi tiền đã về tài khoản của bạn.']);
    // A share only the payer may record by hand is not "work waiting": it hides in the row's menu.
    expect(hasWork(workOf(bill({ splits: [split({ canSettle: true })] })))).toBe(false);
  });

  it('words the approval and the reimbursement', () => {
    expect(workSentence(bill(), workOf(bill({ canApprove: true, canReject: true }))).join(' ')).toMatch(/Bình tạo khoản này và đang chờ bạn duyệt/);
    expect(workSentence(bill(), workOf(bill({ canMarkReimbursed: true })))[0]).toBe('Quỹ CLB cần hoàn 300 đ cho Ứng. Chuyển khoản xong thì bấm Đã hoàn tiền.');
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

  it('reads each line of the history', () => {
    expect(timelineText({ kind: 'created', at: 'x', byName: 'An' })).toBe('An tạo khoản');
    expect(timelineText({ kind: 'approved', at: 'x' })).toBe('Khoản được duyệt');
    expect(timelineText({ kind: 'rejected', at: 'x', byName: 'Thủ quỹ', note: 'Thiếu hoá đơn' })).toBe('Thủ quỹ từ chối khoản: Thiếu hoá đơn');
    expect(timelineText({ kind: 'claimed', at: 'x', subjectName: 'Bình' })).toBe('Bình báo đã thanh toán');
    expect(timelineText({ kind: 'confirmed', at: 'x', byName: 'Ứng', subjectName: 'Bình' })).toBe('Ứng xác nhận đã nhận tiền của Bình');
    expect(timelineText({ kind: 'cancelled', at: 'x', byName: 'An', note: 'Nhập sai' })).toBe('An huỷ khoản: Nhập sai');
    expect(timelineText({ kind: 'refused', at: 'x', byName: 'Ứng', subjectName: 'Bình' })).toBe('Ứng chưa nhận được tiền của Bình, phần này trở lại chưa thanh toán');
    expect(timelineText({ kind: 'recorded', at: 'x', byName: 'Ứng', subjectName: 'Bình' })).toBe('Ứng ghi nhận đã nhận tiền của Bình (người này chưa báo thanh toán)');
    expect(timelineText({ kind: 'revoked', at: 'x', byName: 'Ứng', subjectName: 'Bình', note: 'Bấm nhầm' })).toBe('Ứng thu hồi xác nhận đã nhận tiền của Bình. Lý do: Bấm nhầm');
    expect(timelineText({ kind: 'edited', at: 'x', byName: 'An', note: 'Đổi số tiền' })).toBe('An sửa khoản: Đổi số tiền');
  });

  it('dates an instant with its hour and a day without one', () => {
    expect(timelineWhen({ kind: 'claimed', at: '2026-10-02T10:05:00+07:00' })).toBe('02/10/2026 10:05');
    expect(timelineWhen({ kind: 'confirmed', at: '2026-10-02', day: true })).toBe('02/10/2026');
  });
});
