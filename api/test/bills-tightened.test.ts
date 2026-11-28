import type { Me } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { approveBill, revokeRule, settleOnBehalf } from '../src/domain/approvals';
import { cancelBill, getBillDetail, updateBill } from '../src/domain/bill-edit';
import { createBill, zeroShareProblem } from '../src/domain/bills';
import { getMyDebts } from '../src/domain/queries';
import { markReimbursed, undoReimbursed, undoReimburseOpen } from '../src/domain/reimburse';
import type { Env } from '../src/env';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

/** Plan AR: bills tightened, on a real SQLite. */

function setup() {
  const db = sqliteD1();
  const env = { DB: db, CACHE: memoryKv() } as unknown as Env;
  const sql = (q: string) => db.raw.exec(q);
  const rows = <T>(q: string) => db.raw.prepare(q).all() as T[];
  // 1 and 5 approve (5 also pays the fund back); 2, 3 are members; 1 fronts with a complete account.
  sql(`INSERT INTO members (id, full_name, email, active, bank_code, bank_number, bank_owner) VALUES
    (1, 'Thủ quỹ', 'q@x.vn', 1, 'VCB', '1111', 'THU QUY'), (2, 'An', 'an@x.vn', 1, 'TCB', '2222', 'AN'),
    (3, 'Bình', 'binh@x.vn', 1, '', '', ''), (5, 'Chủ nhiệm', 'cn@x.vn', 1, 'MB', '5555', 'CHU NHIEM')`);
  sql(`INSERT INTO roles (id, name, is_system) VALUES (40, 'Duyệt', 0)`);
  sql(`INSERT INTO role_permissions (role_id, permission) VALUES (40, 'bills.approve')`);
  sql(`INSERT INTO member_roles (member_id, role_id) VALUES (1, 40), (5, 40)`);
  return { env, sql, rows };
}
const who = (id: string, permissions: string[] = [], bank = true) =>
  ({ memberId: id, fullName: `Người ${id}`, status: 'active', permissions, roles: [], bankCode: bank ? 'VCB' : '', bankNumber: bank ? '1234' : '', bankOwner: bank ? 'X' : '' }) as unknown as Me;
const today = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const split = (over: Record<string, unknown> = {}) => ({
  kind: 'split' as const, description: 'Nước họp', totalAmount: 300, date: today(), paidByMemberId: '1',
  selectedMembers: ['1', '2', '3'], splitType: 1 as const, sendEmail: false, customAmounts: {}, ...over,
});
const inbox = (rows: <T>(q: string) => T[], kind: string) =>
  rows<{ member_id: number }>(`SELECT member_id FROM notifications WHERE kind = '${kind}' ORDER BY member_id`).map((r) => r.member_id);

describe('an approver\'s own khoản is not stopped, the others are told (option c)', () => {
  it('created by an approver: open at once, owed from now, the other approver told', async () => {
    const { env, rows } = setup();
    const r = await createBill(env, who('1', ['bills.approve']), split());
    expect(r.status).toBe('OPEN');
    expect(rows<{ opened_at: string | null }>(`SELECT opened_at FROM bills WHERE id = ${r.billId}`)[0]!.opened_at).toMatch(/^\d{4}-\d{2}-\d{2} /);
    expect(inbox(rows, 'BILL_SELF_APPROVED')).toEqual([5]);
  });

  it('approved by the one who fronted it: opened, and the other approver told', async () => {
    const { env, rows, sql } = setup();
    const r = await createBill(env, who('2'), split({ paidByMemberId: '2' }));
    expect(r.status).toBe('PENDING_APPROVAL');
    expect(rows<{ opened_at: string | null }>(`SELECT opened_at FROM bills WHERE id = ${r.billId}`)[0]!.opened_at).toBeNull();
    sql(`UPDATE bills SET paid_by_member_id = 1 WHERE id = ${r.billId}`);
    await approveBill(env, who('1', ['bills.approve']), r.billId);
    expect(rows<{ opened_at: string | null }>(`SELECT opened_at FROM bills WHERE id = ${r.billId}`)[0]!.opened_at).not.toBeNull();
    expect(inbox(rows, 'BILL_SELF_APPROVED')).toEqual([5]);
  });

  it('an approver changing the money of an open khoản sends it back to approval too', async () => {
    const { env, rows } = setup();
    const r = await createBill(env, who('1', ['bills.approve']), split());
    await updateBill(env, who('1', ['bills.approve']), r.billId, { description: 'Nước họp', date: today(), totalAmount: 600, selectedMembers: ['1', '2', '3'], splitType: 1, paidByMemberId: '1', customAmounts: {} });
    expect(rows<{ status: string }>(`SELECT status FROM bills WHERE id = ${r.billId}`)[0]!.status).toBe('PENDING_APPROVAL');
  });
});

describe('clean data', () => {
  it('refuses a share of 0 đ, typed or from splitting too little', async () => {
    const { env } = setup();
    await expect(createBill(env, who('1', ['bills.approve']), split({ splitType: 2, customAmounts: { 1: 300, 2: 0, 3: 0 } }))).rejects.toThrow(/lớn hơn 0/);
    await expect(createBill(env, who('1', ['bills.approve']), split({ totalAmount: 2 }))).rejects.toThrow(/lớn hơn 0/);
    expect(zeroShareProblem(new Map([['1', 1]]))).toBeNull();
  });

  it('asks once about the same khoản within five minutes, and makes it when told to', async () => {
    const { env } = setup();
    await createBill(env, who('1', ['bills.approve']), split());
    await expect(createBill(env, who('1', ['bills.approve']), split({ description: '  nước HỌP ' }))).rejects.toThrow(/DUPLICATE_BILL/);
    await expect(createBill(env, who('1', ['bills.approve']), split({ allowDuplicate: true }))).resolves.toMatchObject({ status: 'OPEN' });
    // Another amount is another khoản.
    await expect(createBill(env, who('1', ['bills.approve']), split({ totalAmount: 301 }))).resolves.toBeTruthy();
  });

  it('keeps reasons to 500 characters', async () => {
    const { env } = setup();
    const r = await createBill(env, who('1', ['bills.approve']), split());
    await expect(cancelBill(env, who('1', ['bills.approve']), r.billId, 'x'.repeat(501))).rejects.toThrow(/500/);
  });
});

describe('the ledger stays right', () => {
  it('a khoản is not cancelled while someone says they paid', async () => {
    const { env, sql } = setup();
    const r = await createBill(env, who('1', ['bills.approve']), split());
    sql(`UPDATE splits SET paid_status = 'PENDING', claimed_at = datetime('now', '+7 hours') WHERE bill_id = ${r.billId} AND member_id = 2`);
    await expect(cancelBill(env, who('1', ['bills.approve']), r.billId, 'nhầm')).rejects.toThrow(/báo chuyển/);
    const d = await getBillDetail(env, who('1', ['bills.approve']), r.billId);
    expect(d.canCancel).toBe(false);
    // Why, in one short sentence, and who apart (Plan CP 2): forty names never go into the sentence.
    expect(d.lockedReason).toBe('1 người đã báo chuyển, chờ xác nhận: chưa đổi được số tiền hay huỷ khoản.');
    expect(d.lockedNames).toHaveLength(1);
  });

  it('a confirmation is the payer\'s to take back for 30 days, an approver\'s after', () => {
    const now = Date.parse('2026-11-20T02:00:00Z');
    expect(revokeRule({ isPayer: true, approver: false }, '2026-11-01', now)).toBeNull();
    expect(revokeRule({ isPayer: true, approver: false }, '2026-10-01', now)).toMatch(/30 ngày/);
    expect(revokeRule({ isPayer: false, approver: true }, '2026-10-01', now)).toBeNull();
    expect(revokeRule({ isPayer: false, approver: true }, '2026-11-15', now)).toMatch(/người ứng/);
  });

  it('overdue counts from the day a khoản opened, not the day the money was spent', async () => {
    const { env, sql } = setup();
    const r = await createBill(env, who('1', ['bills.approve']), split({ date: '2026-01-01' }));
    const debt = (await getMyDebts(env, who('2'))).debts.find((d) => d.billId === r.billId)!;
    expect(debt.date).toBe('2026-01-01');
    expect(debt.daysPastDue).toBe(0);
    sql(`UPDATE bills SET opened_at = NULL WHERE id = ${r.billId}`);
    expect((await getMyDebts(env, who('2'))).debts.find((d) => d.billId === r.billId)!.daysPastDue).toBeGreaterThan(300);
  });

  it('a rejected khoản is edited and sent for approval again, its rejection kept', async () => {
    const { env, sql, rows } = setup();
    const r = await createBill(env, who('2'), split({ paidByMemberId: '2' }));
    sql(`UPDATE bills SET status = 'REJECTED' WHERE id = ${r.billId}; INSERT INTO rejection_history (bill_id, reason, rejected_by) VALUES (${r.billId}, 'Thiếu hoá đơn', 1)`);
    const d = await getBillDetail(env, who('2'), r.billId);
    expect(d).toMatchObject({ canEditFully: true, canCancel: false });
    await updateBill(env, who('2'), r.billId, { description: 'Nước họp, có hoá đơn', date: today() });
    expect(rows<{ status: string }>(`SELECT status FROM bills WHERE id = ${r.billId}`)[0]!.status).toBe('PENDING_APPROVAL');
    expect(rows(`SELECT 1 FROM rejection_history WHERE bill_id = ${r.billId}`)).toHaveLength(1);
  });
});

describe('unblocking a locked payer', () => {
  it('an approver records a share only while the payer is locked, always with a reason, told to both', async () => {
    const { env, sql, rows } = setup();
    const r = await createBill(env, who('5', ['bills.approve']), split({ paidByMemberId: '1' }));
    await expect(settleOnBehalf(env, who('5', ['bills.approve']), r.billId, '2', 'x')).rejects.toThrow(/vẫn đăng nhập/);
    sql('UPDATE members SET active = 0 WHERE id = 1');
    expect((await getBillDetail(env, who('5', ['bills.approve']), r.billId)).splits.find((s) => s.memberId === '2')).toMatchObject({ canSettleOnBehalf: true });
    await expect(settleOnBehalf(env, who('5', ['bills.approve']), r.billId, '2', ' ')).rejects.toThrow(/lý do/);
    await expect(settleOnBehalf(env, who('2'), r.billId, '2', 'x')).rejects.toThrow();
    await settleOnBehalf(env, who('5', ['bills.approve']), r.billId, '2', 'Đã đối chiếu sao kê');
    expect(rows<{ paid_status: string }>(`SELECT paid_status FROM splits WHERE bill_id = ${r.billId} AND member_id = 2`)[0]!.paid_status).toBe('PAID');
    expect(rows<{ note: string }>(`SELECT note FROM bill_events WHERE bill_id = ${r.billId} AND kind = 'recorded'`)[0]!.note).toContain('Đã đối chiếu sao kê');
    expect(inbox(rows, 'SETTLED_ON_BEHALF')).toEqual([1, 2]);
  });
});

describe('paying the fund back is fund.pay, with the transfer, and taken back within 24 hours', () => {
  function reimbursement() {
    const s = setup();
    s.sql(`INSERT INTO bills (id, description, total_amount, paid_by_member_id, split_type, bill_date, status, created_by, kind)
           VALUES (30, 'Quà thầy', 350, 2, 1, '2026-11-18', 'OPEN', 2, 'reimburse')`);
    return s;
  }

  it('needs fund.pay, then the transfer attached by the one paying', async () => {
    const { env, sql } = reimbursement();
    await expect(markReimbursed(env, who('1', ['bills.approve']), 30)).rejects.toThrow();
    await expect(markReimbursed(env, who('5', ['fund.pay']), 30)).rejects.toThrow(/Minh chứng/);
    sql("INSERT INTO bill_attachments (bill_id, key, content_type, size, name, uploaded_by) VALUES (30, 'receipt/abc.png', 'image/png', 10, 'ck.png', 5)");
    await markReimbursed(env, who('5', ['fund.pay']), 30);
    const d = await getBillDetail(env, who('5', ['fund.pay']), 30);
    expect(d).toMatchObject({ status: 'DONE', canUndoReimburse: true });
  });

  it('is taken back within 24 hours with a reason, never after', async () => {
    const { env, sql, rows } = reimbursement();
    sql("UPDATE bills SET status = 'DONE', reimbursed_at = datetime('now', '+7 hours'), reimbursed_by = 5 WHERE id = 30");
    await expect(undoReimbursed(env, who('5', ['fund.pay']), 30, '')).rejects.toThrow(/lý do/);
    await undoReimbursed(env, who('5', ['fund.pay']), 30, 'Bấm nhầm');
    expect(rows<{ status: string; reimbursed_at: string | null }>('SELECT status, reimbursed_at FROM bills WHERE id = 30')[0]).toEqual({ status: 'OPEN', reimbursed_at: null });
    expect(inbox(rows, 'UNREIMBURSED')).toEqual([2]);
    sql("UPDATE bills SET status = 'DONE', reimbursed_at = datetime('now', '+7 hours', '-25 hours'), reimbursed_by = 5 WHERE id = 30");
    await expect(undoReimbursed(env, who('5', ['fund.pay']), 30, 'Muộn')).rejects.toThrow(/24 giờ/);
    expect(undoReimburseOpen(null, Date.now())).toBe(false);
  });
});
