import type { Member } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { filterDirectory, fold } from './directory-filter';

const m = (fullName: string, extra: Partial<Member> = {}): Member => ({
  memberId: fullName, publicId: fullName, fullName, email: `${fold(fullName).replace(/\s/g, '')}@x.vn`, bankCode: '', bankNumber: '', bankOwner: '',
  roles: [], active: true, status: 'active', genName: 'Gen 7', genIds: ['7'], bankReady: false, avatarUrl: null, teamId: null, ...extra,
});

const all = [m('Lê Minh Cường'), m('Trần Thị Bình', { genName: 'Gen 6' }), m('Hoàng Văn Em', { status: 'alumni', genName: 'Gen 6' }), m('Khoá Tài Khoản', { active: false })];

describe('filterDirectory', () => {
  it('finds names without accents and sorts Vietnamese names', () => {
    expect(filterDirectory(all, 'cuong', '', 'all').map((x) => x.fullName)).toEqual(['Lê Minh Cường']);
    expect(filterDirectory(all, '', '', 'all').map((x) => x.fullName)).toEqual(['Hoàng Văn Em', 'Lê Minh Cường', 'Trần Thị Bình']);
  });
  it('filters by gen and by member vs alumni, and never lists locked accounts', () => {
    expect(filterDirectory(all, '', 'Gen 6', 'active').map((x) => x.fullName)).toEqual(['Trần Thị Bình']);
    expect(filterDirectory(all, '', '', 'alumni').map((x) => x.fullName)).toEqual(['Hoàng Văn Em']);
    expect(filterDirectory(all, 'khoa', '', 'all')).toEqual([]);
  });
});
