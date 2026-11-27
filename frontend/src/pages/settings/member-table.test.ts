import type { Member } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { DEFAULT_QUERY, readQuery, stateOf, tableRows, writeQuery } from './member-table';

const admin = { id: 1, name: 'Quản trị viên', isSystem: true };
const treasurer = { id: 2, name: 'Thủ quỹ', isSystem: false };
const m = (memberId: string, fullName: string, extra: Partial<Member> = {}): Member => ({
  memberId, publicId: memberId, fullName, email: `${memberId}@x.vn`, bankCode: '', bankNumber: '', bankOwner: '', roles: [],
  active: true, status: 'active', genName: 'Gen 5', genIds: ['5'], bankReady: false, avatarUrl: null, teamId: null, ...extra,
});

const all = [
  m('1', 'Nguyễn Văn An', { roles: [admin], teamId: 1 }),
  m('2', 'Lê Minh Cường', { roles: [treasurer], genName: 'Gen 4', genIds: ['4', '5'], teamId: 2 }),
  m('3', 'Trần Thị Bình', { status: 'alumni', genName: 'Gen 10', genIds: ['10'] }),
  m('4', 'Phạm Thu Dung', { active: false }),
];
const names = (list: Member[]) => list.map((x) => x.fullName.split(' ').pop());

describe('stateOf', () => {
  it('is locked before anything else', () => {
    expect(stateOf({ active: false, status: 'alumni' })).toBe('locked');
    expect(stateOf({ active: true, status: 'alumni' })).toBe('alumni');
    expect(stateOf({ active: true, status: 'active' })).toBe('active');
  });
});

describe('tableRows', () => {
  it('sorts by the given name, Vietnamese order, by default', () => {
    expect(names(tableRows(all, DEFAULT_QUERY))).toEqual(['An', 'Bình', 'Cường', 'Dung']);
    expect(names(tableRows(all, { ...DEFAULT_QUERY, desc: true }))).toEqual(['Dung', 'Cường', 'Bình', 'An']);
  });

  it('filters by state, role, no role and gen', () => {
    expect(names(tableRows(all, { ...DEFAULT_QUERY, state: 'locked' }))).toEqual(['Dung']);
    expect(names(tableRows(all, { ...DEFAULT_QUERY, state: 'alumni' }))).toEqual(['Bình']);
    expect(names(tableRows(all, { ...DEFAULT_QUERY, role: '2' }))).toEqual(['Cường']);
    expect(names(tableRows(all, { ...DEFAULT_QUERY, role: 'none' }))).toEqual(['Bình', 'Dung']);
    expect(names(tableRows(all, { ...DEFAULT_QUERY, gen: '4' }))).toEqual(['Cường']);
    // Plan CD: Gen 5 is everyone who was in it, Cường joined in 4 and stayed.
    expect(names(tableRows(all, { ...DEFAULT_QUERY, gen: '5' }))).toEqual(['An', 'Cường', 'Dung']);
  });

  it('filters by Ban, and by no Ban', () => {
    expect(names(tableRows(all, { ...DEFAULT_QUERY, team: '2' }))).toEqual(['Cường']);
    expect(names(tableRows(all, { ...DEFAULT_QUERY, team: 'none' }))).toEqual(['Bình', 'Dung']);
  });

  it('searches name or email without accents', () => {
    expect(names(tableRows(all, { ...DEFAULT_QUERY, q: 'cuong' }))).toEqual(['Cường']);
    expect(names(tableRows(all, { ...DEFAULT_QUERY, q: '4@x' }))).toEqual(['Dung']);
  });

  it('sorts by gen numerically, by state, newest first, and administrators first', () => {
    expect(names(tableRows(all, { ...DEFAULT_QUERY, sort: 'gen' }))).toEqual(['Cường', 'An', 'Dung', 'Bình']);
    expect(names(tableRows(all, { ...DEFAULT_QUERY, sort: 'status' }))).toEqual(['An', 'Cường', 'Bình', 'Dung']);
    expect(names(tableRows(all, { ...DEFAULT_QUERY, sort: 'newest' }))).toEqual(['Dung', 'Bình', 'Cường', 'An']);
    expect(names(tableRows(all, { ...DEFAULT_QUERY, sort: 'roles' }))).toEqual(['An', 'Cường', 'Bình', 'Dung']);
  });
});

describe('the query in the address', () => {
  it('round-trips and keeps other parameters', () => {
    const q = { q: 'an', state: 'alumni' as const, role: '2', gen: 'Gen 5', team: '3', sort: 'gen' as const, desc: true };
    const params = writeQuery(new URLSearchParams('settings=members'), q);
    expect(params.get('settings')).toBe('members');
    expect(readQuery(params)).toEqual(q);
  });

  it('writes nothing for the defaults, and ignores values it does not know', () => {
    expect(writeQuery(new URLSearchParams('settings=members'), DEFAULT_QUERY).toString()).toBe('settings=members');
    expect(readQuery(new URLSearchParams('mstate=x&msort=y&mrole=drop&mteam=drop'))).toEqual(DEFAULT_QUERY);
  });
});
