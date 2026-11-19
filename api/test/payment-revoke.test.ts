import type { Me, Member } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { reviewPayment, revokePayment, settlePayment } from '../src/domain/approvals';
import { getBillDetail } from '../src/domain/bill-edit';
import type { Env } from '../src/env';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

// Plan BV: the payer may take back a confirmation, saying why, and it stays in the khoản's history.
function setup() {
  const db = sqliteD1();
  const env = { DB: db, CACHE: memoryKv() } as unknown as Env;
  const sql = (q: string) => db.raw.exec(q);
  const rows = <T>(q: string) => db.raw.prepare(q).all() as T[];
  sql(`INSERT INTO members (id, full_name, email, active) VALUES (1, 'Người Ứng', 'p@x.vn', 1), (2, 'An', 'an@x.vn', 1), (3, 'Bình', 'binh@x.vn', 1)`);
  sql(`INSERT INTO bills (id, description, total_amount, paid_by_member_id, split_type, bill_date, status, created_by, kind, created_at)
       VALUES (10, 'Ăn uống', 300, 1, 1, '2026-10-01', 'OPEN', 2, 'split', '2026-10-01 08:00:00')`);
  // An reported and was confirmed; Bình was recorded in cash without a report.
  sql(`INSERT INTO splits (bill_id, member_id, amount, transfer_content, paid_status, claimed_at, paid_date) VALUES
    (10, 1, 100, 'x', 'PAID', NULL, date('now', '+7 hours')),
    (10, 2, 100, 'x', 'PAID', '2026-10-02 10:00:00', date('now', '+7 hours')),
    (10, 3, 100, 'x', 'PAID', NULL, date('now', '+7 hours'))`);
  sql("UPDATE bills SET status = 'DONE' WHERE id = 10");
  return { env, sql, rows };
}
const member = (id: string) => ({ memberId: id, fullName: id === '1' ? 'Người Ứng' : 'x' }) as unknown as Member;
const me = (id: string) => ({ memberId: id, fullName: 'x', permissions: [], roles: [] }) as unknown as Me;

describe('revokePayment', () => {
  it('puts a reported share back to waiting and an unreported one to unpaid, and reopens the khoản', async () => {
    const { env, rows } = setup();
    await revokePayment(env, member('1'), 10, '2', 'Bấm nhầm khi chưa nhận được tiền');
    await revokePayment(env, member('1'), 10, '3', 'Ghi nhầm người');
    const by = Object.fromEntries(rows<{ member_id: number; paid_status: string; paid_date: string | null }>('SELECT member_id, paid_status, paid_date FROM splits WHERE bill_id = 10').map((r) => [r.member_id, r]));
    expect(by[2]).toMatchObject({ paid_status: 'PENDING', paid_date: null });
    expect(by[3]).toMatchObject({ paid_status: 'UNPAID', paid_date: null });
    expect(rows<{ status: string }>('SELECT status FROM bills WHERE id = 10')[0]!.status).toBe('OPEN');
  });

  it('keeps who, whom, why and when, and tells it in the history', async () => {
    const { env, rows } = setup();
    await revokePayment(env, member('1'), 10, '2', '  Bấm nhầm khi chưa nhận được tiền  ');
    const [row] = rows<{ actor_id: number; member_id: number; note: string; at: string; kind: string }>("SELECT * FROM bill_events WHERE kind = 'revoked'");
    expect(row).toMatchObject({ kind: 'revoked', actor_id: 1, member_id: 2, note: 'Bấm nhầm khi chưa nhận được tiền' });
    expect(row!.at).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);

    const detail = await getBillDetail(env, me('1'), 10);
    const line = detail.timeline.find((e) => e.kind === 'revoked');
    expect(line).toMatchObject({ byName: 'Người Ứng', subjectName: 'An', note: 'Bấm nhầm khi chưa nhận được tiền' });
  });

  it('is offered to the payer on a confirmed share, never on their own, and never to anyone else', async () => {
    const { env } = setup();
    const d = await getBillDetail(env, me('1'), 10);
    const by = Object.fromEntries(d.splits.map((s) => [s.memberName, s]));
    expect(by['An']!.canRevoke).toBe(true);
    expect(by['Bình']!.canRevoke).toBe(true);
    expect(by['Người Ứng']!.canRevoke).toBeUndefined();
    const other = await getBillDetail(env, me('2'), 10);
    expect(other.splits.some((s) => s.canRevoke)).toBe(false);
  });

  it('needs a reason, and the payer, and a share that is confirmed', async () => {
    const { env, sql } = setup();
    await expect(revokePayment(env, member('1'), 10, '2', '   ')).rejects.toThrow('lý do');
    await expect(revokePayment(env, member('1'), 10, '2', 'x'.repeat(501))).rejects.toThrow('500');
    await expect(revokePayment(env, member('2'), 10, '3', 'Muốn thu hồi')).rejects.toThrow();
    await expect(revokePayment(env, member('1'), 10, '1', 'Phần của mình')).rejects.toThrow('người ứng');
    sql("UPDATE splits SET paid_status = 'UNPAID', paid_date = NULL WHERE bill_id = 10 AND member_id = 3");
    await expect(revokePayment(env, member('1'), 10, '3', 'Đã chưa xác nhận')).rejects.toThrow('chưa được xác nhận');
  });

  it('a second press leaves one line, not two', async () => {
    const { env, rows } = setup();
    await revokePayment(env, member('1'), 10, '2', 'Bấm nhầm');
    await expect(revokePayment(env, member('1'), 10, '2', 'Bấm nhầm')).rejects.toThrow();
    expect(rows("SELECT id FROM bill_events WHERE kind = 'revoked'")).toHaveLength(1);
  });

  it('refuses a khoản that is no longer live', async () => {
    const { env, sql } = setup();
    sql("UPDATE bills SET status = 'CANCELLED' WHERE id = 10");
    await expect(revokePayment(env, member('1'), 10, '2', 'Bấm nhầm')).rejects.toThrow('hiệu lực');
  });
});

describe('the other ways to move a payment keep to the same story', () => {
  it('settlePayment only records now: taking back goes through revokePayment, with a reason', async () => {
    const { env } = setup();
    await expect(settlePayment(env, member('1'), 10, '2', false)).rejects.toThrow('lý do');
  });

  it('a refused report forgets that it was reported, so a later withdrawal falls to unpaid', async () => {
    const { env, sql, rows } = setup();
    sql("UPDATE splits SET paid_status = 'PENDING', paid_date = NULL, claimed_at = '2026-10-02 10:00:00' WHERE bill_id = 10 AND member_id = 3");
    await reviewPayment(env, member('1'), 10, '3', false);
    expect(rows<{ claimed_at: string | null; paid_status: string }>('SELECT claimed_at, paid_status FROM splits WHERE bill_id = 10 AND member_id = 3')[0]).toMatchObject({ claimed_at: null, paid_status: 'UNPAID' });
    await settlePayment(env, member('1'), 10, '3', true);
    await revokePayment(env, member('1'), 10, '3', 'Ghi nhầm');
    expect(rows<{ paid_status: string }>('SELECT paid_status FROM splits WHERE bill_id = 10 AND member_id = 3')[0]!.paid_status).toBe('UNPAID');
  });
});
