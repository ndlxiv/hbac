import { PERMISSION_NAMES, isGrantable, type Permission } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import {
  assertCanGrant, can, changedRoleIds, effectivePermissions, sanitizeRoleIds, sanitizeRoleInput,
} from '../src/domain/rbac';

const actor = (permissions: Permission[]) => ({ fullName: 'Tester', permissions });

describe('effectivePermissions', () => {
  it('is empty for a member with no roles', () => {
    expect(effectivePermissions([])).toEqual([]);
  });

  it('is the union across roles, in catalogue order, without duplicates', () => {
    const got = effectivePermissions([
      { isSystem: false, permissions: ['reports.view', 'bills.approve'] },
      { isSystem: false, permissions: ['posts.manage', 'bills.approve'] },
    ]);
    expect(got).toEqual(PERMISSION_NAMES.filter((p) => ['reports.view', 'bills.approve', 'posts.manage'].includes(p)));
  });

  it('gives the system role the whole catalogue even with no stored rows', () => {
    // So a permission added to the catalogue later is held by every
    // administrator without a data migration.
    expect(effectivePermissions([{ isSystem: true, permissions: [] }])).toEqual(PERMISSION_NAMES);
  });

  it('ignores stored strings that are no longer in the catalogue', () => {
    expect(effectivePermissions([{ isSystem: false, permissions: ['admin', 'bills.approve', 'drop.tables'] }])).toEqual([
      'bills.approve',
    ]);
  });
});

describe('can', () => {
  it('answers from the permission list and fails closed on a missing profile', () => {
    expect(can({ permissions: ['logs.view'] }, 'logs.view')).toBe(true);
    expect(can({ permissions: ['logs.view'] }, 'settings.manage')).toBe(false);
    expect(can(null, 'logs.view')).toBe(false);
  });
});

describe('assertCanGrant — the escalation guard', () => {
  it('allows a role whose permissions the actor holds', () => {
    expect(() =>
      assertCanGrant(actor(['members.manage', 'posts.manage']), { name: 'Truyền thông', isSystem: false, permissions: ['posts.manage'] }),
    ).not.toThrow();
  });

  it('refuses a role carrying a permission the actor lacks', () => {
    expect(() =>
      assertCanGrant(actor(['members.manage']), { name: 'Thủ quỹ', isSystem: false, permissions: ['bills.approve'] }),
    ).toThrow('AUTH_FORBIDDEN');
  });

  it('refuses the system role to anyone short of every permission', () => {
    // members.manage alone must not be a path to self-promotion.
    const almostAll = PERMISSION_NAMES.filter((p) => p !== 'logs.view');
    expect(() => assertCanGrant(actor(almostAll), { name: 'Quản trị viên', isSystem: true, permissions: [] })).toThrow(
      'AUTH_FORBIDDEN',
    );
    expect(() =>
      assertCanGrant(actor([...PERMISSION_NAMES]), { name: 'Quản trị viên', isSystem: true, permissions: [] }),
    ).not.toThrow();
  });

  it('allows an empty role to anyone', () => {
    expect(() => assertCanGrant(actor([]), { name: 'Thành viên ban', isSystem: false, permissions: [] })).not.toThrow();
  });
});

describe('changedRoleIds', () => {
  it('returns added and removed ids, which are both checked', () => {
    expect(changedRoleIds([1, 2], [2, 3]).sort()).toEqual([1, 3]);
  });

  it('is empty when nothing changes, regardless of order', () => {
    expect(changedRoleIds([1, 2], [2, 1])).toEqual([]);
  });
});

describe('sanitizeRoleInput', () => {
  it('trims, collapses whitespace and orders permissions by the catalogue', () => {
    expect(sanitizeRoleInput({ name: '  Ban   nội dung ', description: ' x ', permissions: ['posts.manage', 'reports.view', 'posts.manage'] })).toEqual({
      name: 'Ban nội dung',
      description: 'x',
      permissions: PERMISSION_NAMES.filter((p) => p === 'posts.manage' || p === 'reports.view'),
    });
  });

  it.each([
    [{ name: '', permissions: [] }, 'Tên vai trò'],
    [{ name: 'x'.repeat(51), permissions: [] }, 'tối đa'],
    [{ name: 'A', description: 'd'.repeat(201), permissions: [] }, 'Mô tả'],
    [{ name: 'A', permissions: ['admin'] }, 'Quyền không tồn tại'],
  ])('refuses %j', (input, message) => {
    expect(() => sanitizeRoleInput(input)).toThrow(message);
  });

  it('treats a missing permission list as none', () => {
    expect(sanitizeRoleInput({ name: 'A' }).permissions).toEqual([]);
  });
});

describe('sanitizeRoleIds', () => {
  it('de-duplicates and coerces', () => {
    expect(sanitizeRoleIds([1, '2', 2])).toEqual([1, 2]);
  });

  it.each([[null], ['1,2'], [[0]], [[-1]], [[1.5]], [['x']]])('refuses %j', (input) => {
    expect(() => sanitizeRoleIds(input)).toThrow('vai trò');
  });
});

describe('logs are for administrators only', () => {
  it('is admin-only in the catalogue, with password-reset links, and nothing else is', () => {
    expect(PERMISSION_NAMES.filter((p) => !isGrantable(p))).toEqual(['members.resetPassword', 'members.delete', 'bills.delete', 'logs.view']);
  });

  it('comes only with the system role, never through a custom role that carries it', () => {
    expect(effectivePermissions([{ isSystem: false, permissions: ['logs.view', 'posts.manage'] }])).toEqual(['posts.manage']);
    expect(effectivePermissions([{ isSystem: true, permissions: [] }])).toContain('logs.view');
  });

  it('cannot be put in a role', () => {
    expect(() => sanitizeRoleInput({ name: 'Kiểm soát viên', permissions: ['logs.view'] })).toThrow('Chỉ Quản trị viên');
  });
});

describe('bills.viewAll (Plan BT)', () => {
  it('is held by the system role and by nobody who was not given it', () => {
    expect(effectivePermissions([{ isSystem: true, permissions: [] }])).toContain('bills.viewAll');
    // An approver (Thủ quỹ, Ban Chủ nhiệm) approves and refunds but does not see the club's pending payments.
    const approver = effectivePermissions([{ isSystem: false, permissions: ['bills.approve'] }]);
    expect(approver).toContain('bills.approve');
    expect(approver).not.toContain('bills.viewAll');
  });

  it('is grantable like any other, and only by someone who holds it', () => {
    expect(isGrantable('bills.viewAll')).toBe(true);
    const role = { name: 'Xem khoản', isSystem: false, permissions: ['bills.viewAll'] };
    expect(() => assertCanGrant(actor(['roles.manage', 'bills.approve']), role)).toThrow();
    expect(() => assertCanGrant(actor(['roles.manage', 'bills.viewAll']), role)).not.toThrow();
  });
});
