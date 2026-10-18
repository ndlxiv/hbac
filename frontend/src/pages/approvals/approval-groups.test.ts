import { describe, expect, it } from 'vitest';
import { claimedWhen, groupByBill, matchShares, mostBillsOnAPage, pageGroups, sharesOf } from './approval-groups';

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

describe('pageGroups', () => {
  const r = (billId: number, memberId: string) => ({ billId, memberId, memberName: memberId, description: `Bill ${billId}`, amount: 10 });
  const groups = groupByBill([r(1, 'a'), r(1, 'b'), r(1, 'c'), r(2, 'd'), r(2, 'e')]);
  const shares = sharesOf(groups);

  it('pages by share, a bill cut in two shows on both pages, the second marked as continued', () => {
    const one = pageGroups(shares.slice(0, 2));
    const two = pageGroups(shares.slice(2, 4));
    expect(one.map((g) => [g.group.billId, g.rows.map((x) => x.memberId), g.cont])).toEqual([[1, ['a', 'b'], false]]);
    expect(two.map((g) => [g.group.billId, g.rows.map((x) => x.memberId), g.cont])).toEqual([[1, ['c'], true], [2, ['d'], false]]);
  });

  it('keeps the whole bill for what acts on all of it', () => {
    const [g] = pageGroups(shares.slice(2, 3));
    expect(g!.group.rows).toHaveLength(3);
    expect(g!.group.total).toBe(30);
  });
});

describe('mostBillsOnAPage', () => {
  const r = (billId: number, memberId: string) => ({ billId, memberId, memberName: memberId, description: `Bill ${billId}`, amount: 10 });
  const shares = sharesOf(groupByBill([r(1, 'a'), r(1, 'b'), r(1, 'c'), r(2, 'd'), r(3, 'e'), r(3, 'f')]));

  it('counts the bills each page holds and keeps the most', () => {
    expect(mostBillsOnAPage(shares, 2)).toBe(2); // [1,1] [1,2] [3,3]
    expect(mostBillsOnAPage(shares, 3)).toBe(2); // [1,1,1] [2,3,3]
    expect(mostBillsOnAPage(shares, 6)).toBe(3);
    expect(mostBillsOnAPage([], 5)).toBe(0);
  });
});
