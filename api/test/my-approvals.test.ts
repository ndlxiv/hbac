import type { Me, MyApprovalRow } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { getMyApprovals, shapeApprovals } from '../src/domain/my-approvals';
import type { Env } from '../src/env';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

function setup() {
  const db = sqliteD1();
  const env = { DB: db, CACHE: memoryKv() } as unknown as Env;
  const sql = (q: string) => db.raw.exec(q);
  sql(`INSERT INTO members (id, full_name, email, active, bank_code, bank_number, bank_owner) VALUES
    (1, 'Người Ứng', 'p@x.vn', 1, '', '', ''), (2, 'An', 'an@x.vn', 1, '', '', ''), (3, 'Bình', 'binh@x.vn', 1, '', '', ''),
    (4, 'Chi', 'chi@x.vn', 1, '', '', ''), (5, 'Thủ quỹ', 't@x.vn', 1, '', '', '')`);
  const bill = (id: number, o: { status?: string; kind?: string; payer?: number; creator?: number; date?: string; desc?: string; extra?: string } = {}) =>
    sql(`INSERT INTO bills (id, description, total_amount, paid_by_member_id, split_type, bill_date, status, created_by, kind) VALUES
      (${id}, '${o.desc ?? `Khoản ${id}`}', 300, ${o.payer ?? 1}, 1, '${o.date ?? '2026-10-01'}', '${o.status ?? 'OPEN'}', ${o.creator ?? 2}, '${o.kind ?? 'split'}')`);
  const share = (billId: number, memberId: number, status: string, o: { claimed?: string; paid?: string; amount?: number } = {}) =>
    sql(`INSERT INTO splits (bill_id, member_id, amount, transfer_content, paid_status, claimed_at, paid_date) VALUES
      (${billId}, ${memberId}, ${o.amount ?? 100}, 'x', '${status}', ${o.claimed ? `'${o.claimed}'` : 'NULL'}, ${o.paid ? `'${o.paid}'` : 'NULL'})`);
  return { env, sql, bill, share };
}
const who = (id: string, permissions: string[] = [], system = false) =>
  ({ memberId: id, fullName: 'x', permissions, roles: system ? [{ id: 1, name: 'Quản trị viên', isSystem: true }] : [] }) as unknown as Me;
const todo = (env: Env, me: Me, extra = {}) => getMyApprovals(env, me, { view: 'todo', ...extra });
const done = (env: Env, me: Me, extra = {}) => getMyApprovals(env, me, { view: 'done', ...extra });
const brief = (r: { rows: MyApprovalRow[] }) => r.rows.map((x) => `${x.what}:${x.billId}`);

describe('getMyApprovals, to do', () => {
  it('an approver sees new khoản and reimbursements to pay back, one row each', async () => {
    const { env, bill } = setup();
    bill(10, { status: 'PENDING_APPROVAL' });
    bill(11, { status: 'OPEN', kind: 'reimburse', payer: 2, creator: 2 });
    bill(12, { status: 'OPEN' }); // nothing to do
    const r = await todo(env, who('5', ['bills.approve', 'fund.pay']));
    expect(brief(r)).toEqual(['approve:10', 'refund:11']);
    expect(r.rows[1]).toMatchObject({ amount: 300, payerName: 'An', kind: 'reimburse' });
  });

  it('a call without a query reads the to-do list, never a 500 (found probing staging, 28/11/2026)', async () => {
    const { env, bill } = setup();
    bill(10, { status: 'PENDING_APPROVAL' });
    const me = who('5', ['bills.approve']);
    expect(brief(await getMyApprovals(env, me, undefined))).toEqual(['approve:10']);
    expect(brief(await getMyApprovals(env, me, 'nonsense' as never))).toEqual(['approve:10']);
  });

  it('a member without bills.approve sees none of that', async () => {
    const { env, bill } = setup();
    bill(10, { status: 'PENDING_APPROVAL' });
    bill(11, { status: 'OPEN', kind: 'reimburse' });
    expect((await todo(env, who('3'))).rows).toEqual([]);
  });

  it('the payer sees a khoản once, with the shares waiting on them, not one row per person', async () => {
    const { env, bill, share } = setup();
    bill(10);
    share(10, 1, 'PAID'); share(10, 2, 'PENDING', { claimed: '2026-10-02 10:00:00' }); share(10, 3, 'PENDING', { claimed: '2026-10-02 09:00:00' });
    share(10, 4, 'UNPAID');
    const r = await todo(env, who('1'));
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]).toMatchObject({ what: 'confirm', billId: 10, shares: 2, amount: 200, at: '2026-10-02T09:00:00+07:00' });
    // Nobody else on the khoản is asked.
    expect((await todo(env, who('2'))).rows).toEqual([]);
  });

  it('a share nobody reported, or a khoản that is not live, asks nothing of the payer', async () => {
    const { env, bill, share } = setup();
    bill(10); share(10, 2, 'UNPAID');
    bill(11, { status: 'CANCELLED' }); share(11, 2, 'PENDING');
    expect((await todo(env, who('1'))).rows).toEqual([]);
  });

  it('an approver\'s own reimbursement is not their to-do, unless they hold the system role', async () => {
    const { env, bill } = setup();
    bill(10, { status: 'PENDING_APPROVAL', kind: 'reimburse', payer: 5, creator: 5 });
    bill(11, { status: 'OPEN', kind: 'reimburse', payer: 5, creator: 5 });
    expect((await todo(env, who('5', ['bills.approve', 'fund.pay']))).rows).toEqual([]);
    expect(brief(await todo(env, who('5', ['bills.approve', 'fund.pay'], true)))).toEqual(['approve:10', 'refund:11']);
  });

  it('one person can have the approval and the confirmation of the same khoản', async () => {
    const { env, bill, share } = setup();
    bill(10, { status: 'OPEN', payer: 5 });
    share(10, 2, 'PENDING', { claimed: '2026-10-02 10:00:00' });
    bill(11, { status: 'PENDING_APPROVAL', payer: 5 });
    expect(brief(await todo(env, who('5', ['bills.approve'])))).toEqual(['confirm:10', 'approve:11']);
  });
});

describe('getMyApprovals, done', () => {
  it('lists only what this person did, newest first', async () => {
    const { env, sql, bill, share } = setup();
    bill(10); sql("UPDATE bills SET approved_by = 5, approved_at = '2026-10-02 09:00:00' WHERE id = 10");
    bill(11, { status: 'REJECTED' });
    sql("INSERT INTO rejection_history (bill_id, reason, rejected_by, rejected_at) VALUES (11, 'Thiếu', 5, '2026-10-04 09:00:00')");
    bill(12, { kind: 'reimburse', status: 'DONE', payer: 2 });
    sql("UPDATE bills SET reimbursed_by = 5, reimbursed_at = '2026-10-03 09:00:00' WHERE id = 12");
    bill(13, { payer: 5 }); share(13, 2, 'PAID', { paid: '2026-10-05' }); share(13, 5, 'PAID', { paid: '2026-10-01' }); share(13, 3, 'UNPAID');
    bill(14); sql("UPDATE bills SET approved_by = 3, approved_at = '2026-10-06 09:00:00' WHERE id = 14"); // someone else's

    const r = await done(env, who('5', ['bills.approve']));
    expect(brief(r)).toEqual(['confirmed:13', 'rejected:11', 'reimbursed:12', 'approved:10']);
    expect(r.rows[0]).toMatchObject({ shares: 1, amount: 100, at: '2026-10-05' });
    expect(r.counts).toEqual({ confirmed: 1, rejected: 1, reimbursed: 1, approved: 1 });
    expect((await done(env, who('3'))).rows.map((x) => x.billId)).toEqual([14]);
  });

  it('a khoản approved before the migration with no known approver belongs to nobody', async () => {
    const { env, sql, bill } = setup();
    bill(10); sql("UPDATE bills SET approved_at = '2026-10-02 09:00:00' WHERE id = 10");
    for (const id of ['1', '2', '3', '5']) expect((await done(env, who(id, ['bills.approve']))).rows).toEqual([]);
  });

  it('the payer\'s own share and a cancelled khoản do not count as confirmed', async () => {
    const { env, bill, share } = setup();
    bill(10); share(10, 1, 'PAID', { paid: '2026-10-01' });
    bill(11, { status: 'CANCELLED' }); share(11, 2, 'PAID', { paid: '2026-10-01' });
    expect((await done(env, who('1'))).rows).toEqual([]);
  });
});

describe('shapeApprovals', () => {
  const row = (billId: number, what: MyApprovalRow['what'], description: string, at?: string): MyApprovalRow => ({
    billId, what, description, kind: 'split', status: 'OPEN', date: `2026-10-${String(billId).padStart(2, '0')}`,
    payerName: 'Người Ứng', createdByName: 'An', amount: 100, ...(at ? { at } : {}),
  });
  const rows = [row(1, 'approved', 'Mượn phòng', '2026-10-02T09:00:00+07:00'), row(2, 'rejected', 'Ăn uống', '2026-10-02'), row(3, 'approved', 'Mua nước')];

  it('searches without accents, on the number and on the people', () => {
    expect(shapeApprovals('done', rows, { search: 'muon phong' }).rows.map((r) => r.billId)).toEqual([1]);
    expect(shapeApprovals('done', rows, { search: '#3' }).rows.map((r) => r.billId)).toEqual([3]);
    expect(shapeApprovals('done', rows, { search: 'nguoi ung an' }).total).toBe(3);
  });

  it('counts the chips under the search, filters by chip, and orders done newest first (a bare day ends its day)', () => {
    const r = shapeApprovals('done', rows, { chip: 'approved' });
    expect(r.rows.map((x) => x.billId)).toEqual([1, 3]);
    expect(r.counts).toEqual({ approved: 2, rejected: 1 });
    expect(r.all).toBe(3);
    expect(shapeApprovals('done', rows, {}).rows.map((x) => x.billId)).toEqual([2, 1, 3]);
  });

  it('pages, clamps the page size, and keeps the total', () => {
    const many = Array.from({ length: 45 }, (_, i) => row(i + 1, 'approve', `Khoản ${i + 1}`));
    const p2 = shapeApprovals('todo', many, { page: 2, pageSize: 20 });
    expect(p2.rows).toHaveLength(20);
    expect(p2.rows[0]!.billId).toBe(21);
    expect(p2.total).toBe(45);
    expect(shapeApprovals('todo', many, { pageSize: 9999 }).rows).toHaveLength(45);
    expect(shapeApprovals('todo', many, { page: 99 }).rows).toEqual([]);
  });
});

describe('paying the fund back is its own permission (Plan AR)', () => {
  it('an approver without fund.pay approves but does not see reimbursements to pay; fund.pay alone sees only those', async () => {
    const { env } = setup();
    const approverOnly = brief(await todo(env, who('5', ['bills.approve'])));
    expect(approverOnly.some((r) => r.startsWith('refund:'))).toBe(false);
    const funderOnly = brief(await todo(env, who('5', ['fund.pay'])));
    expect(funderOnly.every((r) => r.startsWith('refund:') || r.startsWith('confirm:'))).toBe(true);
  });
});
