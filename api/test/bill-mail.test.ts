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

describe('the first notice of a new bill (NOTIFY_NEW, 17/10/2026)', () => {
  const at = '2026-10-17 09:00:00';
  const now = Date.parse('2026-10-17T09:05:00+07:00');
  const fresh = { status: 'OPEN', kind: 'split', paid_by_member_id: 2, reminder_sent_at: null, created_by: 7, created_at: at };

  it('lets the creator send it within 15 minutes', () => {
    expect(billMailRule({ memberId: '7', approver: false }, fresh, 'NOTIFY_NEW', '2026-10-17', now)).toEqual({});
  });
  it('refuses anyone else but an approver', () => {
    expect(billMailRule({ memberId: '2', approver: false }, fresh, 'NOTIFY_NEW', '2026-10-17', now).forbidden).toBeTruthy();
    expect(billMailRule({ memberId: '2', approver: true }, fresh, 'NOTIFY_NEW', '2026-10-17', now)).toEqual({});
  });
  it('refuses it once the bill is older than 15 minutes', () => {
    const later = Date.parse('2026-10-17T09:16:00+07:00');
    expect(billMailRule({ memberId: '7', approver: false }, fresh, 'NOTIFY_NEW', '2026-10-17', later).forbidden).toMatch(/quá lúc/);
  });
  it('never for a reimbursement', () => {
    expect(billMailRule({ memberId: '7', approver: false }, { ...fresh, kind: 'reimburse' }, 'NOTIFY_NEW', '2026-10-17', now).forbidden).toBeTruthy();
  });
});
