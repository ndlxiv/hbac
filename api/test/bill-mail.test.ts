import { describe, expect, it } from 'vitest';
import { billMailRule } from '../src/domain/bills';

const bill = { status: 'OPEN', kind: 'split', paid_by_member_id: 7, reminder_sent_at: null as string | null };
const payer = { memberId: '7', approver: false };
const other = { memberId: '8', approver: false };
const approver = { memberId: '9', approver: true };
const TODAY = '2026-09-28';

describe('billMailRule (Plan Y)', () => {
  it('lets approvers resend and remind at any time', () => {
    expect(billMailRule(approver, { ...bill, reminder_sent_at: `${TODAY} 09:00:00` }, 'REMIND_UNPAID', TODAY)).toEqual({});
    expect(billMailRule(approver, bill, 'RESEND_ALL', TODAY)).toEqual({});
  });
  it('lets the payer remind their own bill once a Vietnam day', () => {
    expect(billMailRule(payer, bill, 'REMIND_UNPAID', TODAY)).toEqual({});
    expect(billMailRule(payer, { ...bill, reminder_sent_at: '2026-09-27 23:59:00' }, 'REMIND_UNPAID', TODAY)).toEqual({});
    expect(billMailRule(payer, { ...bill, reminder_sent_at: `${TODAY} 00:05:00` }, 'REMIND_UNPAID', TODAY).wait).toMatch(/đã được nhắc hôm nay/);
  });
  it('never lets the payer resend, nor anyone else remind', () => {
    expect(billMailRule(payer, bill, 'RESEND_ALL', TODAY).forbidden).toBeTruthy();
    expect(billMailRule(other, bill, 'REMIND_UNPAID', TODAY).forbidden).toBeTruthy();
  });
  it('has nothing to send for a reimbursement', () => {
    expect(billMailRule(approver, { ...bill, kind: 'reimburse' }, 'REMIND_UNPAID', TODAY).forbidden).toBeTruthy();
  });
});
