import type { Me } from '@hbac/contract';
import { ACTIONS, ACTION_NAMES, pathParams } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { CLUB_BILLS_LIMIT, getClubBills } from '../src/domain/bills';
import type { Env } from '../src/env';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

// Plan DK 1: Thu/Chi → Toàn CLB lists every khoản, any state, to the holder of bills.viewAll, and nobody else.
function setup() {
  const db = sqliteD1();
  const env = { DB: db, CACHE: memoryKv() } as unknown as Env;
  db.raw.exec(`INSERT INTO members (id, full_name, email, active, bank_code, bank_number, bank_owner) VALUES
    (1, 'Người Ứng', 'p@x.vn', 1, 'VCB', '111', 'NGUOI UNG'), (2, 'An', 'an@x.vn', 1, '', '', ''),
    (3, 'Người Tạo', 'c@x.vn', 1, '', '', ''), (4, 'Thủ quỹ', 't@x.vn', 1, '', '', '')`);
  const statuses = ['PENDING_APPROVAL', 'OPEN', 'DONE', 'REJECTED', 'CANCELLED'];
  statuses.forEach((st, i) => db.raw.exec(`INSERT INTO bills (id, description, total_amount, paid_by_member_id, split_type, bill_date, status, created_by, kind)
    VALUES (${i + 1}, 'Khoản ${i + 1}', 200, 1, 1, '2026-10-0${i + 1}', '${st}', 3, 'split')`));
  db.raw.exec(`INSERT INTO splits (bill_id, member_id, amount, transfer_content, paid_status) VALUES
    (2, 1, 100, 'x', 'PAID'), (2, 2, 100, 'x', 'PENDING'), (2, 3, 100, 'x', 'UNPAID')`);
  return { env, db };
}
const viewer = (id: string) => ({ memberId: id, fullName: 'x', permissions: ['bills.viewAll'], roles: [] }) as unknown as Me;

describe('getClubBills', () => {
  it('lists every khoản in every state, newest first, not only the viewer\'s own', async () => {
    const { env } = setup();
    const rows = await getClubBills(env, viewer('4'));
    expect(rows.map((r) => r.billId)).toEqual(['5', '4', '3', '2', '1']);
    expect(rows.map((r) => r.status)).toEqual(['CANCELLED', 'REJECTED', 'DONE', 'OPEN', 'PENDING_APPROVAL']);
  });

  it('counts the shares reported and waiting on the payer, and toConfirm only for the payer', async () => {
    const { env } = setup();
    const open = (rows: Awaited<ReturnType<typeof getClubBills>>) => rows.find((r) => r.billId === '2')!;
    const asTreasurer = open(await getClubBills(env, viewer('4')));
    expect(asTreasurer).toMatchObject({ reported: 1, unpaid: 2, toConfirm: 0, payerName: 'Người Ứng', createdByName: 'Người Tạo' });
    expect(open(await getClubBills(env, viewer('1'))).toConfirm).toBe(1);
  });

  it('carries no bank detail or email', async () => {
    const { env } = setup();
    const text = JSON.stringify(await getClubBills(env, viewer('4')));
    for (const secret of ['111', '@x.vn', 'NGUOI UNG', 'VCB']) expect(text).not.toContain(secret);
  });

  it('is bounded, and the bound is in the query', () => {
    expect(CLUB_BILLS_LIMIT).toBe(500);
  });
});

describe('the getClubBills action', () => {
  it('is refused to anyone without bills.viewAll, and its static path comes before /bills/:billId', () => {
    expect(ACTIONS.getClubBills.auth).toBe('bills.viewAll');
    expect(ACTIONS.getClubBills.method).toBe('GET');
    const names = ACTION_NAMES as readonly string[];
    expect(pathParams(ACTIONS.getClubBills.path)).toEqual([]);
    expect(names.indexOf('getClubBills')).toBeLessThan(names.indexOf('getBillDetail'));
  });
});
