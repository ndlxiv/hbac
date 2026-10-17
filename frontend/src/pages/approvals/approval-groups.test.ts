import { describe, expect, it } from 'vitest';
import { claimedWhen, groupByBill, matchShares } from './approval-groups';

const row = (billId: number, memberName: string, amount: number, description = `Bill ${billId}`) => ({
  billId, memberId: memberName, memberName, description, amount,
});

describe('groupByBill', () => {
  it('gathers rows under their bill, in the order bills first appear, with the total', () => {
    const g = groupByBill([row(48, 'Bình', 100_000), row(45, 'Dung', 180_000), row(48, 'Huy', 100_000)]);
    expect(g.map((x) => x.billId)).toEqual([48, 45]);
    expect(g[0]!.rows.map((r) => r.memberName)).toEqual(['Bình', 'Huy']);
    expect(g[0]!.total).toBe(200_000);
    expect(g[1]!.total).toBe(180_000);
  });

  it('is empty for no rows', () => {
    expect(groupByBill([])).toEqual([]);
  });
});

describe('matchShares', () => {
  const rows = [row(48, 'Trần Thị Bình', 1, 'Tiền sân bóng tuần 3'), row(45, 'Phạm Thu Dung', 1, 'Áo đồng phục gen 7')];

  it('finds a name or a description without accents', () => {
    expect(matchShares(rows, 'binh').map((r) => r.billId)).toEqual([48]);
    expect(matchShares(rows, 'ao dong phuc').map((r) => r.billId)).toEqual([45]);
  });

  it('finds a bill by its number, with or without #', () => {
    expect(matchShares(rows, '45').map((r) => r.billId)).toEqual([45]);
    expect(matchShares(rows, '#48').map((r) => r.billId)).toEqual([48]);
  });

  it('keeps everything for an empty search', () => {
    expect(matchShares(rows, '  ')).toHaveLength(2);
  });
});

describe('claimedWhen', () => {
  const now = Date.parse('2026-10-17T10:00:00+07:00');
  it('today, yesterday, another day, as the canvas writes them', () => {
    expect(claimedWhen('2026-10-17T09:12:00+07:00', now)).toBe('09:12 hôm nay');
    expect(claimedWhen('2026-10-16T21:05:00+07:00', now)).toBe('hôm qua 21:05');
    expect(claimedWhen('2026-10-15T10:02:00+07:00', now)).toBe('15/10, 10:02');
  });
  it('shorter on a phone', () => {
    expect(claimedWhen('2026-10-17T09:12:00+07:00', now, true)).toBe('09:12');
    expect(claimedWhen('2026-10-16T21:05:00+07:00', now, true)).toBe('hôm qua');
    expect(claimedWhen('2026-10-15T10:02:00+07:00', now, true)).toBe('15/10');
  });
  it('is the Vietnam day, not UTC: 00:30 on the 17th is today', () => {
    expect(claimedWhen('2026-10-17T00:30:00+07:00', now)).toBe('00:30 hôm nay');
  });
  it('says nothing without a time', () => {
    expect(claimedWhen(null, now)).toBe('');
  });
});
