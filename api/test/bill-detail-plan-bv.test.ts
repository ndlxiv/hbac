import type { Me } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { buildTimeline } from '../src/domain/bill-timeline';
import { getBillDetail } from '../src/domain/bill-edit';
import type { Env } from '../src/env';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

const base = {
  createdAt: '2026-10-01 08:00:00', createdByName: 'An',
  rejections: [], payerId: 1, payerName: 'Ứng',
  splits: [] as Parameters<typeof buildTimeline>[0]['splits'],
};

describe('buildTimeline', () => {
  it('tells made, approved, reported, confirmed in order, and skips the payer\'s own share', () => {
    const t = buildTimeline({
      ...base, approvedAt: '2026-10-01 09:00:00', approvedByName: 'Thủ quỹ',
      splits: [
        { memberId: 1, memberName: 'Ứng', status: 'PAID', paidDate: '2026-10-01' },
        { memberId: 2, memberName: 'Bình', status: 'PAID', claimedAt: '2026-10-02 10:00:00', paidDate: '2026-10-02' },
        { memberId: 3, memberName: 'Chi', status: 'PENDING', claimedAt: '2026-10-03 11:30:00' },
      ],
    });
    expect(t.map((e) => [e.kind, e.subjectName ?? e.byName])).toEqual([
      ['created', 'An'], ['approved', 'Thủ quỹ'], ['claimed', 'Bình'], ['confirmed', 'Bình'], ['claimed', 'Chi'],
    ]);
    expect(t[2]!.at).toBe('2026-10-02T10:00:00+07:00');
    expect(t[3]).toMatchObject({ day: true, at: '2026-10-02', byName: 'Ứng' });
  });

  it('a report that was refused is back to unpaid and is not in the story', () => {
    const t = buildTimeline({ ...base, splits: [{ memberId: 2, memberName: 'Bình', status: 'UNPAID', claimedAt: '2026-10-02 10:00:00' }] });
    expect(t.map((e) => e.kind)).toEqual(['created']);
  });

  it('keeps a refusal with its reason, a reimbursement and a cancellation', () => {
    const t = buildTimeline({
      ...base,
      rejections: [{ at: '2026-10-01 09:30:00', byName: 'Thủ quỹ', reason: 'Thiếu hoá đơn' }],
      reimbursedAt: '2026-10-05 15:00:00', reimbursedByName: 'Thủ quỹ',
      cancelledAt: '2026-10-06 08:00:00', cancelledByName: 'An', cancelReason: 'Nhập sai',
    });
    expect(t.map((e) => e.kind)).toEqual(['created', 'rejected', 'reimbursed', 'cancelled']);
    expect(t[1]).toMatchObject({ note: 'Thiếu hoá đơn', byName: 'Thủ quỹ' });
    expect(t[3]).toMatchObject({ note: 'Nhập sai', byName: 'An' });
  });

  it('a day-only confirmation sorts after a same-day report', () => {
    const t = buildTimeline({
      ...base,
      splits: [{ memberId: 2, memberName: 'Bình', status: 'PAID', claimedAt: '2026-10-02 23:50:00', paidDate: '2026-10-02' }],
    });
    expect(t.map((e) => e.kind)).toEqual(['created', 'claimed', 'confirmed']);
  });
});

function setup() {
  const db = sqliteD1();
  const env = { DB: db, CACHE: memoryKv() } as unknown as Env;
  const sql = (q: string) => db.raw.exec(q);
  sql(`INSERT INTO members (id, full_name, email, active, bank_code, bank_number, bank_owner) VALUES
    (1, 'Người Ứng', 'p@x.vn', 1, 'VCB', '111', 'NGUOI UNG'),
    (2, 'An', 'an@x.vn', 1, '', '', ''), (3, 'Bình', 'binh@x.vn', 1, '', '', ''),
    (4, 'Chi', 'chi@x.vn', 1, '', '', ''), (5, 'Thủ quỹ', 't@x.vn', 1, '', '', '')`);
  sql(`INSERT INTO bills (id, description, total_amount, paid_by_member_id, split_type, bill_date, status, created_by, kind, approved_by, approved_at, created_at)
       VALUES (10, 'Ăn uống', 300, 1, 1, '2026-10-01', 'OPEN', 2, 'split', 5, '2026-10-01 09:00:00', '2026-10-01 08:00:00')`);
  sql(`INSERT INTO splits (bill_id, member_id, amount, transfer_content, paid_status, claimed_at) VALUES
    (10, 1, 100, 'x', 'PAID', NULL), (10, 2, 100, 'x', 'PENDING', '2026-10-02 10:00:00'), (10, 3, 100, 'x', 'UNPAID', NULL)`);
  return { env, sql };
}
const who = (id: string, permissions: string[] = []) => ({ memberId: id, fullName: 'x', permissions, roles: [] }) as unknown as Me;

describe('getBillDetail, what the caller may do (Plan BV)', () => {
  it('the payer may confirm a reported share and record an unreported one, never their own', async () => {
    const { env } = setup();
    const d = await getBillDetail(env, who('1'), 10);
    const by = Object.fromEntries(d.splits.map((s) => [s.memberName, s]));
    expect(by['An']).toMatchObject({ canReview: true, claimedAt: '2026-10-02T10:00:00+07:00' });
    expect(by['An']!.canSettle).toBeUndefined();
    expect(by['Bình']).toMatchObject({ canSettle: true });
    expect(by['Bình']!.canReview).toBeUndefined();
    expect(by['Người Ứng']!.canReview).toBeUndefined();
    expect(by['Người Ứng']!.canSettle).toBeUndefined();
  });

  it('nobody else gets a share action: not the creator, not an approver, not a member on the khoản', async () => {
    const { env } = setup();
    for (const caller of [who('2'), who('3'), who('5', ['bills.approve'])]) {
      const d = await getBillDetail(env, caller, 10);
      expect(d.splits.some((s) => s.canReview || s.canSettle)).toBe(false);
    }
  });

  it('shows who approved it and the history', async () => {
    const { env } = setup();
    const d = await getBillDetail(env, who('1'), 10);
    expect(d).toMatchObject({ approvedByName: 'Thủ quỹ', approvedAt: '2026-10-01T09:00:00+07:00', canApprove: false, canReject: false });
    expect(d.timeline.map((e) => e.kind)).toEqual(['created', 'approved', 'claimed']);
  });

  it('share actions stop once the khoản is not live', async () => {
    const { env, sql } = setup();
    sql("UPDATE bills SET status = 'CANCELLED' WHERE id = 10");
    const d = await getBillDetail(env, who('1'), 10);
    expect(d.splits.some((s) => s.canReview || s.canSettle)).toBe(false);
  });

  it('an approver may approve and refuse a waiting khoản; a plain member may not', async () => {
    const { env, sql } = setup();
    sql("UPDATE bills SET status = 'PENDING_APPROVAL', approved_by = NULL, approved_at = NULL WHERE id = 10");
    expect(await getBillDetail(env, who('5', ['bills.approve']), 10)).toMatchObject({ canApprove: true, canReject: true });
    expect(await getBillDetail(env, who('3'), 10)).toMatchObject({ canApprove: false, canReject: false });
  });

  it('a reimbursement: the requester\'s account goes only to the person who may pay it back', async () => {
    const { env, sql } = setup();
    sql("UPDATE bills SET kind = 'reimburse', status = 'OPEN' WHERE id = 10");
    // Plan AR: paying the fund back is fund.pay, apart from approving.
    const funder = await getBillDetail(env, who('5', ['fund.pay']), 10);
    expect(funder.refund).toMatchObject({ bankCode: 'VCB', bankNumber: '111', bankOwner: 'NGUOI UNG' });
    expect(funder.refund!.qrUrl).toContain('img.vietqr.io');
    expect(funder).toMatchObject({ canMarkReimbursed: true, reimburseNeedsProof: true });
    expect((await getBillDetail(env, who('5', ['bills.approve']), 10)).refund).toBeUndefined();
    const requester = await getBillDetail(env, who('1'), 10);
    expect(requester.refund).toBeUndefined();
    // The requester holding the approval permission still cannot pay their own back.
    const own = await getBillDetail(env, who('1', ['fund.pay']), 10);
    expect(own.refund).toBeUndefined();
    expect(JSON.stringify(await getBillDetail(env, who('2'), 10))).not.toContain('111');
  });
});
