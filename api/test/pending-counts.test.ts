import type { Me } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { getPendingCounts, profileStamp } from '../src/domain/queries';
import type { Env } from '../src/env';

/** Plan AE 3.2: the club-wide counts run only for those who may see them, and each figure lands in its place. */

function env() {
  const seen: string[][] = [];
  const DB = {
    prepare: (sql: string) => {
      const s = { sql, bind: () => s };
      return s;
    },
    batch: async (stmts: Array<{ sql: string }>) => {
      seen.push(stmts.map((x) => x.sql));
      // Each statement answers a distinct number, so a figure in the wrong place shows.
      return stmts.map((x) => ({ results: [{ n: /PENDING_APPROVAL/.test(x.sql) ? 20 : /reimburse/.test(x.sql) ? 30 : /notifications/.test(x.sql) ? 3 : /task/i.test(x.sql) ? 4 : /paid_by_member_id/.test(x.sql) ? 1 : 10 }] }));
    },
  };
  return { e: { DB } as unknown as Env, seen };
}
const me = (permissions: string[], status: 'active' | 'alumni' = 'active') => ({ memberId: '7', permissions, status }) as unknown as Me;

describe('getPendingCounts', () => {
  it('an approver: six counts, each in its place', async () => {
    const { e, seen } = env();
    expect(await getPendingCounts(e, me(['bills.approve', 'fund.pay']))).toEqual({ ownerPending: 1, unpaidForMe: 0, acknowledgements: 0, campaignsToApprove: 0, unreadNotifications: 3, tasksForMe: 4, pendingBills: 20, adminPending: 10, reimbursePending: 30, profileStamp: expect.any(String) });
    expect(seen[0]).toHaveLength(6);
  });
  it('a member: three statements, and no club-wide figure', async () => {
    const { e, seen } = env();
    expect(await getPendingCounts(e, me([]))).toEqual({ ownerPending: 1, unpaidForMe: 0, acknowledgements: 0, campaignsToApprove: 0, unreadNotifications: 3, tasksForMe: 4, pendingBills: 0, adminPending: 0, reimbursePending: 0, profileStamp: expect.any(String) });
    expect(seen[0]).toHaveLength(3);
    expect(seen[0]!.join(' ')).not.toMatch(/PENDING_APPROVAL|reimburse/);
  });
  it('alumni: no board', async () => {
    const { e, seen } = env();
    expect(await getPendingCounts(e, me([], 'alumni'))).toMatchObject({ tasksForMe: 0, ownerPending: 1, unreadNotifications: 3 });
    expect(seen[0]).toHaveLength(2);
  });
});

describe('profileStamp (Plan AU 2)', () => {
  const base = {
    memberId: '7', fullName: 'An', email: 'a@x.vn', status: 'active', active: true, teamId: 2,
    roles: [{ id: 1, name: 'A', isSystem: false }, { id: 3, name: 'B', isSystem: false }],
    permissions: ['tasks.manage', 'bills.approve'],
  } as unknown as Me;

  it('is the same for the same profile, whatever the order of roles, permissions or fields', () => {
    const shuffled = { permissions: ['bills.approve', 'tasks.manage'], roles: [...base.roles].reverse(), ...base, ...{ roles: [...base.roles].reverse(), permissions: ['bills.approve', 'tasks.manage'] } } as unknown as Me;
    expect(profileStamp(shuffled)).toBe(profileStamp(base));
  });

  it('changes when a role, the access, the status or the Ban does', () => {
    const s = profileStamp(base);
    expect(profileStamp({ ...base, roles: [...base.roles, { id: 4, name: 'C', isSystem: false }] })).not.toBe(s);
    expect(profileStamp({ ...base, permissions: ['tasks.manage'] } as unknown as Me)).not.toBe(s);
    expect(profileStamp({ ...base, status: 'alumni' } as unknown as Me)).not.toBe(s);
    expect(profileStamp({ ...base, teamId: 3 } as unknown as Me)).not.toBe(s);
  });
});
