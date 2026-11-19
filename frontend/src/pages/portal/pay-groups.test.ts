import type { DebtItem } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { TRANSFER_CONTENT_MAX, debtSummary, dueText, groupQrUrl, groupTransferContent, payGroups } from './pay-groups';

const BANK = { bankCode: 'TCB', bankNumber: '1903', bankOwner: 'NGUYỄN MINH ANH' };
const share = (o: Partial<DebtItem> & Pick<DebtItem, 'billId' | 'payerId' | 'amount'>): DebtItem => ({
  description: `Khoản ${o.billId}`,
  qrUrl: '',
  transferContent: `HBAC ${o.billId} BAO`,
  payerName: o.payerId === '1' ? 'Quản trị' : 'Minh Anh',
  date: '2026-11-01',
  daysOverdue: 0,
  dueDate: '2026-11-03',
  daysPastDue: 0,
  pending: false,
  ...o,
});

// Bảo's week, as seen in the audit: two khoản to Quản trị (one already reported), one to Minh Anh.
const BAO = [
  share({ billId: 2, payerId: '1', amount: 150000, pending: true }),
  share({ billId: 6, payerId: '1', amount: 120000, dueDate: '2026-11-10', daysPastDue: 10 }),
  share({ billId: 3, payerId: '3', amount: 240000, payerBank: BANK, dueDate: '2026-11-13', daysPastDue: 7 }),
];

describe('what a member owes (Plan CE A1)', () => {
  it('keeps what was reported apart from what is still to pay', () => {
    expect(debtSummary(BAO)).toEqual({ toPay: 360000, toPayCount: 2, reported: 150000, reportedCount: 1, people: 2, late: 2, mostDaysLate: 10 });
  });

  it('owes nothing once everything is reported', () => {
    const s = debtSummary(BAO.map((d) => ({ ...d, pending: true })));
    expect(s.toPay).toBe(0);
    expect(s.people).toBe(0);
    expect(s.reported).toBe(510000);
  });
});

describe('one transfer per person (Plan CE A2)', () => {
  it('groups by who fronted it, the latest to pay first, those only waiting last', () => {
    const groups = payGroups(BAO);
    expect(groups.map((g) => [g.payerName, g.toPay, g.reported, g.daysLate])).toEqual([
      ['Quản trị', 120000, 150000, 10],
      ['Minh Anh', 240000, 0, 7],
    ]);
    expect(groups[0]!.open.map((d) => d.billId)).toEqual([6]);
    expect(groups[1]!.payerBank).toEqual(BANK);
    const waiting = payGroups([share({ billId: 9, payerId: '7', amount: 1, pending: true }), ...BAO]);
    expect(waiting.at(-1)!.payerId).toBe('7');
  });

  it('writes one transfer content naming every khoản, and a count when they do not fit', () => {
    expect(groupTransferContent([BAO[1]!])).toBe('HBAC 6 BAO');
    expect(groupTransferContent([BAO[1]!, share({ billId: 4, payerId: '1', amount: 1 })])).toBe('HBAC 4 6 BAO');
    const many = Array.from({ length: 12 }, (_, i) => share({ billId: 1000 + i, payerId: '1', amount: 1 }));
    const text = groupTransferContent(many);
    expect(text).toBe('HBAC 12 KHOAN BAO');
    expect(text.length).toBeLessThanOrEqual(TRANSFER_CONTENT_MAX);
  });

  it("builds the same QR address as the server's, without accents in the name", () => {
    const url = groupQrUrl(BANK, 360000, 'HBAC 4 6 BAO');
    expect(url.startsWith('https://img.vietqr.io/image/TCB-1903-compact2.png?')).toBe(true);
    const q = new URL(url).searchParams;
    expect(q.get('amount')).toBe('360000');
    expect(q.get('addInfo')).toBe('HBAC 4 6 BAO');
    expect(q.get('accountName')).toBe('NGUYEN MINH ANH');
    expect(groupQrUrl(undefined, 1, 'x')).toBe('');
  });
});

describe('the due date in words (Plan CE A4)', () => {
  it('says the day, and how late from it', () => {
    expect(dueText({ dueDate: '2026-11-13', daysPastDue: 7 }, '2026-11-20')).toBe('Hạn 13/11, quá 7 ngày');
    expect(dueText({ dueDate: '2026-11-20', daysPastDue: 0 }, '2026-11-20')).toBe('Hạn hôm nay');
    expect(dueText({ dueDate: '2026-11-23', daysPastDue: 0 }, '2026-11-20')).toBe('Hạn 23/11');
  });
});
