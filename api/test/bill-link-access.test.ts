import type { Me } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { canReadBill, getBillDetail } from '../src/domain/bill-edit';
import { getMyDebts } from '../src/domain/queries';
import type { Env } from '../src/env';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

// Plan CK: a ?bill= link is resolved with canReadBill, two small reads, instead of the whole detail. It must
// decide exactly as the khoản's dialog (getBillDetail) does, or a link would open what the dialog refuses.
function setup() {
  const db = sqliteD1();
  const env = { DB: db, CACHE: memoryKv() } as unknown as Env;
  db.raw.exec(`INSERT INTO members (id, full_name, email, active) VALUES (1, 'Người Ứng', 'p@x.vn', 1), (2, 'An', 'an@x.vn', 1), (3, 'Người Tạo', 'c@x.vn', 1), (4, 'Người Ngoài', 'o@x.vn', 1)`);
  db.raw.exec(`INSERT INTO bills (id, description, total_amount, paid_by_member_id, split_type, bill_date, status, created_by, kind)
       VALUES (10, 'Chia', 200, 1, 1, '2026-10-01', 'OPEN', 3, 'split'), (11, 'Hoàn ứng', 100, 1, 1, '2026-10-01', 'OPEN', 1, 'reimburse')`);
  db.raw.exec(`INSERT INTO splits (bill_id, member_id, amount, transfer_content, paid_status) VALUES (10, 1, 100, 'x', 'PAID'), (10, 2, 100, 'x', 'UNPAID')`);
  return env;
}
const me = (id: string, permissions: string[] = []) => ({ memberId: id, fullName: 'x', permissions, roles: [] }) as unknown as Me;

async function dialogOpens(env: Env, who: Me, billId: number): Promise<boolean> {
  try {
    await getBillDetail(env, who, billId);
    return true;
  } catch {
    return false;
  }
}

describe('canReadBill decides as the khoản dialog does', () => {
  const cases: Array<[string, Me, number, boolean]> = [
    ['a person on the khoản', me('2'), 10, true],
    ['its payer', me('1'), 10, true],
    ['its creator, not on it', me('3'), 10, true],
    ['a stranger', me('4'), 10, false],
    ['an approver', me('4', ['bills.approve']), 10, true],
    ['a holder of bills.viewAll', me('4', ['bills.viewAll']), 10, true],
    ['fund.pay on a reimbursement', me('4', ['fund.pay']), 11, true],
    ['fund.pay on a shared khoản', me('4', ['fund.pay']), 10, false],
    ['anyone, for a khoản that does not exist', me('1', ['bills.approve']), 999, false],
  ];
  for (const [who, actor, billId, expected] of cases) {
    it(`${who}: ${expected ? 'opens' : 'does not open'}`, async () => {
      const env = setup();
      expect(await canReadBill(env, actor, billId)).toBe(expected);
      expect(await dialogOpens(env, actor, billId)).toBe(expected);
    });
  }
});

it('only returns transfer details while the share needs settlement, even without a paid date', async () => {
  const env = setup();
  await env.DB.prepare("UPDATE members SET bank_code = 'TEST', bank_number = '000123', bank_owner = 'Fixture' WHERE id = 1").run();
  const open = await getMyDebts(env, me('2'));
  expect(open.debts[0].payerBank?.bankNumber).toBe('000123');
  expect(open.debts[0].qrUrl).toContain('000123');
  await env.DB.prepare("UPDATE splits SET paid_status = 'PAID' WHERE member_id = 2").run();
  const settled = await getMyDebts(env, me('2'));
  expect(settled.paidHistory[0].qrUrl).toBe('');
  expect(settled.paidHistory[0].payerBank).toBeUndefined();
});
