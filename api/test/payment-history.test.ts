import type { Me } from '@hbac/contract';
import { expect, it } from 'vitest';
import { getMyPaymentHistory } from '../src/db/payment-history';
import { getMyOutstandingPayments } from '../src/domain/queries';
import type { Env } from '../src/env';
import { sqliteD1 } from './support/sqlite-d1';

function fixture(lastBill = 226) {
  const db = sqliteD1();
  db.raw.exec(`
    INSERT INTO members (id, full_name, email)
    VALUES (1, 'Đỗ Minh', 'payer@x.vn'), (2, 'Người trả', 'paid@x.vn'), (3, 'Người khác', 'other@x.vn');
    WITH RECURSIVE nums(id) AS (VALUES(1) UNION ALL SELECT id + 1 FROM nums WHERE id < ${lastBill})
    INSERT INTO bills (id, description, total_amount, paid_by_member_id, split_type, bill_date, status, created_by)
    SELECT id, CASE WHEN id = 1 THEN 'Tiền thuê sân 100%' ELSE 'Khoản ' || id END,
           100, 1, 1, '2026-06-01', CASE WHEN id = 226 THEN 'CANCELLED' ELSE 'OPEN' END, 1 FROM nums;
    INSERT INTO splits (bill_id, member_id, amount, transfer_content, paid_status, paid_date)
    SELECT id, CASE WHEN id = 225 THEN 3 ELSE 2 END, 100, '',
      CASE WHEN id = 224 THEN 'PENDING' ELSE 'PAID' END,
      CASE WHEN id = 1 THEN NULL WHEN id = 2 THEN '' WHEN id = 3 THEN '2026-11-01' ELSE '2026-10-01' END FROM bills;
  `);
  const env = { DB: db } as unknown as Env;
  const actor = { memberId: '2' } as Me;
  return { env, actor, history: (page: unknown, size: unknown, q = '', focus?: number) =>
    getMyPaymentHistory(env, actor, page, size, q, focus) };
}

it('pages all own settled shares, orders ties and missing dates, and clamps past the end', async () => {
  const { env, actor, history } = fixture();
  const first = await history(1, 10);
  expect(first.items.map((x) => x.billId).slice(0, 3)).toEqual([3, 223, 222]);
  expect(first).toMatchObject({ totalCount: 223, totalAmount: 22_300, pageSize: 10, page: 1 });
  const last = await history(Number.MAX_SAFE_INTEGER, 10);
  expect(last.page).toBe(23);
  expect(last.items.map((x) => [x.billId, x.paidDate])).toEqual([[4, '2026-10-01'], [2, null], [1, null]]);
  expect((await history(-1, 999)).pageSize).toBe(20);
  const outstanding = await getMyOutstandingPayments(env, actor);
  expect(outstanding.hasPaidHistory).toBe(true);
  expect(outstanding.debts.map((x) => x.billId)).toEqual([224]);
});

it('finds a deep link past row 200, with no disclosure for another member or a cancelled bill', async () => {
  const { history } = fixture();
  expect(await history(1, 10, '', 1)).toMatchObject({ page: 23, focusFound: true });
  for (const id of [224, 225, 226, 999]) {
    expect(await history(1, 10, '', id)).toMatchObject({ page: 1, focusFound: false });
  }
});

it('folds Vietnamese search and totals the whole result, treating wildcard characters literally', async () => {
  const { history } = fixture();
  expect(await history(1, 10, 'tiền thuê sân 100%')).toMatchObject({ totalCount: 1, totalAmount: 100, items: [{ billId: 1 }] });
  expect(await history(2, 10, 'Do Minh')).toMatchObject({ totalCount: 223, totalAmount: 22_300, page: 2 });
  expect(await history(1, 10, '#1')).toMatchObject({ totalCount: 1, items: [{ billId: 1 }] });
  expect(await history(1, 10, '_')).toMatchObject({ totalCount: 0, totalAmount: 0, items: [], page: 1 });
});


it('searches and locates a linked row in a history of over a thousand rows', async () => {
  const { history } = fixture(1_025);
  const late = await history(1, 100, 'Do Minh', 1);
  expect(late).toMatchObject({ totalCount: 1022, page: 11, focusFound: true });
  expect(late.items.at(-1)?.billId).toBe(1);
});
