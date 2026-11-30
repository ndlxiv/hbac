import type { TempGrant } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { filterLendPeople, openGrantOf, openGrants, recentGrants } from './lend-list';

const people = [
  { memberId: 'a', fullName: 'Nguyễn Văn An', teamName: 'Truyền thông' },
  { memberId: 'b', fullName: 'Đỗ Thị Bình', teamName: null },
];
const g = (id: number, memberName: string, kind: TempGrant['kind'], state: TempGrant['state']): TempGrant => ({
  id, memberId: String(id), memberName, kind, grantedByName: 'X', createdAt: '', expiresAt: '', objectId: null, usedAt: null, revokedAt: null, state,
});
const grants = [g(1, 'Nguyễn Văn An', 'post', 'open'), g(2, 'Đỗ Thị Bình', 'campaign', 'open'), g(3, 'Đỗ Thị Bình', 'post', 'used')];

describe('lend list', () => {
  it('finds people without accents, by name or Ban', () => {
    expect(filterLendPeople(people, 'nguyen').map((p) => p.memberId)).toEqual(['a']);
    expect(filterLendPeople(people, 'do thi').map((p) => p.memberId)).toEqual(['b']);
    expect(filterLendPeople(people, 'truyen thong').map((p) => p.memberId)).toEqual(['a']);
    expect(filterLendPeople(people, '  ')).toHaveLength(2);
  });
  it('splits open from recent, by kind and search', () => {
    expect(openGrants(grants, ['post'], '').map((x) => x.id)).toEqual([1]);
    expect(openGrants(grants, ['post', 'campaign'], 'binh').map((x) => x.id)).toEqual([2]);
    expect(recentGrants(grants, ['post', 'campaign'], '').map((x) => x.id)).toEqual([3]);
    expect(recentGrants(grants, ['campaign'], '')).toEqual([]);
    expect(openGrantOf(grants, '1', 'post')?.id).toBe(1);
    expect(openGrantOf(grants, '3', 'post')).toBeUndefined();
  });
});
