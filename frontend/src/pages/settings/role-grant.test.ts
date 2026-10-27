import { PERMISSION_NAMES, isGrantable } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { grantBlockedReason, missingFor, permissionGroups } from './role-grant';

describe('missingFor', () => {
  it('is empty when the caller holds every permission of the role', () => {
    expect(missingFor(['posts.manage', 'logs.view'], { isSystem: false, permissions: ['posts.manage'] })).toEqual([]);
  });

  it('lists what the caller lacks', () => {
    expect(missingFor(['posts.manage'], { isSystem: false, permissions: ['posts.manage', 'bills.approve'] })).toEqual([
      'bills.approve',
    ]);
  });

  it('treats the system role as needing the whole catalogue', () => {
    expect(missingFor(['members.manage'], { isSystem: true, permissions: [] })).toHaveLength(PERMISSION_NAMES.length - 1);
    expect(missingFor([...PERMISSION_NAMES], { isSystem: true, permissions: [] })).toEqual([]);
  });
});

describe('grantBlockedReason', () => {
  it('names the missing permissions in Vietnamese, or returns null', () => {
    expect(grantBlockedReason(['members.manage'], { isSystem: false, permissions: ['bills.approve'] })).toBe(
      'Bạn thiếu quyền: Duyệt khoản',
    );
    expect(grantBlockedReason(['bills.approve'], { isSystem: false, permissions: ['bills.approve'] })).toBeNull();
  });
});

describe('permissionGroups', () => {
  it('offers every grantable permission exactly once, and never an admin-only one', () => {
    const flat = permissionGroups().flatMap((g) => g.permissions);
    expect(flat.sort()).toEqual(PERMISSION_NAMES.filter(isGrantable).sort());
    expect(flat).not.toContain('logs.view');
  });
});
