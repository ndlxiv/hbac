import { describe, expect, it, vi } from 'vitest';
import { ACTIONS, PERMISSION_NAMES, isGrantable, type Me } from '@hbac/contract';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

const pushed: Array<{ billId: number; to: number[] }> = [];
vi.mock('../src/live/bill-push', () => ({ pushBillDeleted: async (_e: unknown, billId: number, to: number[]) => void pushed.push({ billId, to }) }));

import { deleteBill } from '../src/domain/bill-delete';
import type { Env } from '../src/env';

/** Deleting a khoản for good (Plan CG, 26/11/2026): administrators only, everything of it goes, the log keeps a line. */

const admin = { memberId: '1', fullName: 'Quản trị', permissions: [...PERMISSION_NAMES] } as unknown as Me;

function setup() {
  pushed.length = 0;
  const db = sqliteD1();
  const deleted: string[] = [];
  const env = { DB: db, CACHE: memoryKv(), MEDIA: { delete: async (k: string) => void deleted.push(k) } } as unknown as Env;
  const sql = (q: string) => db.raw.exec(q);
  sql(`INSERT INTO members (id, full_name, email, active) VALUES (1, 'Quản trị', 'admin@x.vn', 1), (2, 'An', 'an@x.vn', 1), (3, 'Bình', 'binh@x.vn', 1)`);
  sql(`INSERT INTO bills (id, description, total_amount, paid_by_member_id, split_type, bill_date, status, created_by, kind) VALUES
    (10, 'Ăn uống', 300, 2, 1, '2026-11-01', 'OPEN', 2, 'split'),
    (11, 'Thuê phòng', 200, 3, 1, '2026-11-02', 'OPEN', 3, 'split')`);
  sql(`INSERT INTO splits (bill_id, member_id, amount, transfer_content, paid_status) VALUES
    (10, 2, 150, 'HBAC 10 A', 'PAID'), (10, 3, 150, 'HBAC 10 B', 'UNPAID'), (11, 3, 200, 'HBAC 11 B', 'UNPAID')`);
  sql(`INSERT INTO bill_attachments (bill_id, key, content_type, size, name, uploaded_by) VALUES
    (10, 'receipt/aaa.webp', 'image/webp', 10, 'a.webp', 2), (10, 'receipt/shared.webp', 'image/webp', 10, 's.webp', 2),
    (11, 'receipt/shared.webp', 'image/webp', 10, 's.webp', 3)`);
  sql(`INSERT INTO bill_events (bill_id, kind, member_id, actor_id) VALUES (10, 'confirmed', 2, 2)`);
  sql(`INSERT INTO mail_outbox (kind, ref_id, member_id, status) VALUES ('bill_notice', 10, 3, 'sent'), ('bill_remind', 10, 3, 'failed')`);
  sql(`INSERT INTO rejection_history (bill_id, reason, rejected_by) VALUES (10, 'Sai số', 1)`);
  const count = (q: string) => (db.raw.prepare(q).get() as { n: number }).n;
  return { env, count, deleted, db };
}

describe('deleting a khoản for good', () => {
  it('is an administrator-only action on its own path', () => {
    expect(ACTIONS.deleteBill).toMatchObject({ method: 'DELETE', path: '/bills/:billId', auth: 'bills.delete' });
    expect(isGrantable('bills.delete')).toBe(false);
  });

  it('removes the khoản and everything of it, keeps the other khoản and the receipt file it shares', async () => {
    const { env, count, deleted } = setup();
    await deleteBill(env, admin, 10, '#10', 'Tạo nhầm hai lần');
    for (const t of ['bills', 'splits', 'bill_attachments', 'bill_events', 'rejection_history']) {
      expect(count(`SELECT COUNT(*) AS n FROM ${t} WHERE bill_id = 10`.replace('bills WHERE bill_id', 'bills WHERE id'))).toBe(0);
    }
    // Its mail in the outbox, which has no foreign key to bills (Plan CL 3).
    expect(count("SELECT COUNT(*) AS n FROM mail_outbox WHERE kind IN ('bill_notice', 'bill_remind') AND ref_id = 10")).toBe(0);
    expect(count('SELECT COUNT(*) AS n FROM bills WHERE id = 11')).toBe(1);
    expect(count("SELECT COUNT(*) AS n FROM bill_attachments WHERE key = 'receipt/shared.webp'")).toBe(1);
    expect(deleted).toEqual(['receipt/aaa.webp']);
  });

  it('leaves one line in the log and tells the khoản own people', async () => {
    const { env, db } = setup();
    await deleteBill(env, admin, 10, '10', 'Tạo nhầm');
    const line = db.raw.prepare("SELECT * FROM system_log WHERE action = 'DELETE_BILL'").get() as Record<string, string> | undefined;
    expect(line).toBeDefined();
    expect(Object.values(line ?? {}).join(' | ')).toMatch(/#10 "Ăn uống" 300.*2 người \(1 đã trả\).*người ứng An.*2 minh chứng.*lý do: Tạo nhầm/);
    expect(pushed).toEqual([{ billId: 10, to: [2, 2, 2, 3] }]);
  });

  it('asks for the number typed back and a reason, and a missing khoản is a 404', async () => {
    const { env, count } = setup();
    await expect(deleteBill(env, admin, 10, '#11', 'x')).rejects.toThrow(/Gõ lại số khoản/);
    await expect(deleteBill(env, admin, 10, '#10', '  ')).rejects.toThrow(/lý do/);
    await expect(deleteBill(env, admin, 99, '#99', 'x')).rejects.toThrow(/Không tìm thấy/);
    expect(count('SELECT COUNT(*) AS n FROM bills')).toBe(2);
  });
});
