import type { Me } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { getPendingCounts } from '../src/domain/queries';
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
    expect(await getPendingCounts(e, me(['bills.approve']))).toEqual({ ownerPending: 1, unreadNotifications: 3, tasksForMe: 4, pendingBills: 20, adminPending: 10, reimbursePending: 30 });
    expect(seen[0]).toHaveLength(6);
  });
  it('a member: three statements, and no club-wide figure', async () => {
    const { e, seen } = env();
    expect(await getPendingCounts(e, me([]))).toEqual({ ownerPending: 1, unreadNotifications: 3, tasksForMe: 4, pendingBills: 0, adminPending: 0, reimbursePending: 0 });
    expect(seen[0]).toHaveLength(3);
    expect(seen[0]!.join(' ')).not.toMatch(/PENDING_APPROVAL|reimburse/);
  });
  it('alumni: no board', async () => {
    const { e, seen } = env();
    expect(await getPendingCounts(e, me([], 'alumni'))).toMatchObject({ tasksForMe: 0, ownerPending: 1, unreadNotifications: 3 });
    expect(seen[0]).toHaveLength(2);
  });
});
