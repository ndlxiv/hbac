import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Me } from '@hbac/contract';
import { describe, expect, it, vi } from 'vitest';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

// The notifications are tested elsewhere; here approving only has to record who did it.
vi.mock('../src/domain/events', () => ({
  billApproved: async () => {},
  billRejected: async () => {},
  paymentClaimed: async () => {},
  paymentReviewed: async () => {},
  paymentSettled: async () => {},
}));

import { approveBill } from '../src/domain/approvals';
import type { Env } from '../src/env';

function setup() {
  const db = sqliteD1();
  const env = { DB: db, CACHE: memoryKv() } as unknown as Env;
  const sql = (q: string) => db.raw.exec(q);
  sql(`INSERT INTO members (id, full_name, email, active, bank_code, bank_number, bank_owner) VALUES
    (1, 'Người Ứng', 'p@x.vn', 1, 'VCB', '1', 'NGUOI UNG'),
    (2, 'An', 'an@x.vn', 1, '', '', ''), (3, 'Bình', 'binh@x.vn', 1, '', '', ''),
    (4, 'Bình', 'binh2@x.vn', 1, '', '', '')`);
  const bill = (id: number, status: string) => sql(`INSERT INTO bills (id, description, total_amount, paid_by_member_id, split_type, bill_date, status, created_by, kind)
    VALUES (${id}, 'Khoản ${id}', 200, 1, 1, '2026-10-01', '${status}', 2, 'split');
    INSERT INTO splits (bill_id, member_id, amount, transfer_content, paid_status) VALUES
    (${id}, 1, 100, 'HBAC ${id} UNG', 'PAID'), (${id}, 2, 100, 'HBAC ${id} AN', 'UNPAID')`);
  return { env, db, sql, bill };
}

const approver = (id: string, fullName: string) => ({ memberId: id, fullName, permissions: ['bills.approve'] }) as unknown as Me;

describe('who approved a khoản (Plan BV)', () => {
  it('approving records the approver and the Vietnam time', async () => {
    const { env, db, bill } = setup();
    bill(10, 'PENDING_APPROVAL');
    await approveBill(env, approver('3', 'Bình'), 10);
    const row = db.raw.prepare('SELECT status, approved_by, approved_at FROM bills WHERE id = 10').get() as { status: string; approved_by: number; approved_at: string };
    expect(row.status).toBe('OPEN');
    expect(row.approved_by).toBe(3);
    expect(row.approved_at).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/);
  });

  it('a khoản approved twice keeps its first approver (the second try is refused)', async () => {
    const { env, db, bill } = setup();
    bill(10, 'PENDING_APPROVAL');
    await approveBill(env, approver('3', 'Bình'), 10);
    await expect(approveBill(env, approver('1', 'Người Ứng'), 10)).rejects.toThrow();
    expect((db.raw.prepare('SELECT approved_by FROM bills WHERE id = 10').get() as { approved_by: number }).approved_by).toBe(3);
  });

  it('a khoản created straight into OPEN has no approver', () => {
    const { db, bill } = setup();
    bill(11, 'OPEN');
    expect(db.raw.prepare('SELECT approved_by, approved_at FROM bills WHERE id = 11').get()).toEqual({ approved_by: null, approved_at: null });
  });
});

describe('the back-fill of migration 0042', () => {
  // The migration ran on an empty database when the helper was built; run its back-fill again on rows.
  const file = readFileSync(join(__dirname, '..', 'migrations', '0042_bill_approved_by.sql'), 'utf8');
  const backfill = file.slice(file.indexOf('UPDATE bills SET approved_at'));

  it('matches a name that belongs to one member, and leaves a shared name empty', () => {
    const { db, sql, bill } = setup();
    bill(20, 'OPEN'); // approved by An (unique name)
    bill(21, 'OPEN'); // approved by "Bình" (two members share it)
    bill(22, 'OPEN'); // approved by someone who is gone
    bill(23, 'OPEN'); // never approved: no log line
    sql(`INSERT INTO system_log (ts, level, action, details, actor) VALUES
      ('2026-10-02 09:00:00', 'INFO', 'APPROVE_BILL', '#20', 'An'),
      ('2026-10-03 10:00:00', 'INFO', 'APPROVE_BILL', '#21', 'Bình'),
      ('2026-10-04 11:00:00', 'INFO', 'APPROVE_BILL', '#22', 'Đã Nghỉ')`);
    sql(backfill);
    const get = (id: number) => db.raw.prepare('SELECT approved_by, approved_at FROM bills WHERE id = ?').get(id);
    expect(get(20)).toEqual({ approved_by: 2, approved_at: '2026-10-02 09:00:00' });
    expect(get(21)).toEqual({ approved_by: null, approved_at: '2026-10-03 10:00:00' });
    expect(get(22)).toEqual({ approved_by: null, approved_at: '2026-10-04 11:00:00' });
    expect(get(23)).toEqual({ approved_by: null, approved_at: null });
  });

  it('takes the latest approval line when a khoản has several', () => {
    const { db, sql, bill } = setup();
    bill(30, 'OPEN');
    sql(`INSERT INTO system_log (ts, level, action, details, actor) VALUES
      ('2026-10-02 09:00:00', 'INFO', 'APPROVE_BILL', '#30', 'An'),
      ('2026-10-05 09:00:00', 'INFO', 'APPROVE_BILL', '#30', 'Người Ứng')`);
    sql(backfill);
    expect(db.raw.prepare('SELECT approved_by FROM bills WHERE id = 30').get()).toEqual({ approved_by: 1 });
  });
});
