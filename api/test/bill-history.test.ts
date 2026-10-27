import { readFileSync } from 'node:fs';
import type { Me, Member } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { confirmMyPayment, reviewPayment, revokePayment, settlePayment } from '../src/domain/approvals';
import { buildTimeline } from '../src/domain/bill-timeline';
import { getBillDetail } from '../src/domain/bill-edit';
import type { Env } from '../src/env';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

// Plan BV: the khoản's history is complete (every step stays) and every member on the khoản reads it.
function setup() {
  const db = sqliteD1();
  const env = { DB: db, CACHE: memoryKv() } as unknown as Env;
  const sql = (q: string) => db.raw.exec(q);
  const rows = <T>(q: string) => db.raw.prepare(q).all() as T[];
  sql(`INSERT INTO members (id, full_name, email, active) VALUES (1, 'Người Ứng', 'p@x.vn', 1), (2, 'An', 'an@x.vn', 1), (3, 'Bình', 'binh@x.vn', 1), (4, 'Người Ngoài', 'o@x.vn', 1)`);
  sql(`INSERT INTO bills (id, description, total_amount, paid_by_member_id, split_type, bill_date, status, created_by, kind, created_at)
       VALUES (10, 'Ăn uống', 300, 1, 1, '2026-10-01', 'OPEN', 1, 'split', '2026-10-01 08:00:00')`);
  sql(`INSERT INTO splits (bill_id, member_id, amount, transfer_content, paid_status) VALUES (10, 1, 100, 'x', 'PAID'), (10, 2, 100, 'x', 'UNPAID'), (10, 3, 100, 'x', 'UNPAID')`);
  return { env, sql, rows };
}
const member = (id: string, fullName = 'x') => ({ memberId: id, fullName }) as unknown as Member;
const me = (id: string) => ({ memberId: id, fullName: 'x', permissions: [], roles: [] }) as unknown as Me;

describe('the history keeps every step', () => {
  it('tells a report, a refusal, a second report, a confirmation and its withdrawal, in order', async () => {
    const { env } = setup();
    await confirmMyPayment(env, member('2', 'An'), 10);
    await reviewPayment(env, member('1'), 10, '2', false);
    await confirmMyPayment(env, member('2', 'An'), 10);
    await reviewPayment(env, member('1'), 10, '2', true);
    await revokePayment(env, member('1'), 10, '2', 'Bấm nhầm khi chưa nhận được tiền');
    const d = await getBillDetail(env, me('1'), 10);
    const mine = d.timeline.filter((e) => e.subjectName === 'An').map((e) => e.kind);
    expect(mine).toEqual(['claimed', 'refused', 'claimed', 'confirmed', 'revoked']);
    expect(d.timeline.find((e) => e.kind === 'revoked')).toMatchObject({ byName: 'Người Ứng', note: 'Bấm nhầm khi chưa nhận được tiền' });
  });

  it('tells a payment the payer recorded themselves apart from a confirmed report', async () => {
    const { env } = setup();
    await settlePayment(env, member('1'), 10, '3', true);
    const d = await getBillDetail(env, me('1'), 10);
    expect(d.timeline.filter((e) => e.subjectName === 'Bình').map((e) => e.kind)).toEqual(['recorded']);
  });

  it('records an edit of the khoản with who made it', async () => {
    const { env, sql } = setup();
    sql("INSERT INTO bill_events (bill_id, kind, actor_id, note) VALUES (10, 'edited', 1, 'Sửa nội dung hoặc ngày')");
    const d = await getBillDetail(env, me('1'), 10);
    expect(d.timeline.find((e) => e.kind === 'edited')).toMatchObject({ byName: 'Người Ứng', note: 'Sửa nội dung hoặc ngày' });
  });
});

describe('who reads it', () => {
  it('every member on the khoản sees the same lines, and someone off it sees nothing', async () => {
    const { env } = setup();
    await confirmMyPayment(env, member('2', 'An'), 10);
    await reviewPayment(env, member('1'), 10, '2', true);
    await revokePayment(env, member('1'), 10, '2', 'Bấm nhầm');
    const asPayer = (await getBillDetail(env, me('1'), 10)).timeline;
    const asAn = (await getBillDetail(env, me('2'), 10)).timeline;
    const asBinh = (await getBillDetail(env, me('3'), 10)).timeline;
    expect(asAn).toEqual(asPayer);
    expect(asBinh).toEqual(asPayer);
    expect(asBinh.some((e) => e.kind === 'revoked' && e.note === 'Bấm nhầm')).toBe(true);
    await expect(getBillDetail(env, me('4'), 10)).rejects.toThrow();
  });
});

describe('buildTimeline, with and without recorded steps', () => {
  const base = { createdAt: '2026-10-01 08:00:00', createdByName: 'An', rejections: [], payerId: 1, payerName: 'Ứng' };

  it('fills in from the state for a khoản whose steps were never recorded', () => {
    const t = buildTimeline({ ...base, splits: [{ memberId: 2, memberName: 'Bình', status: 'PAID', claimedAt: '2026-10-02 10:00:00', paidDate: '2026-10-02' }] });
    expect(t.map((e) => e.kind)).toEqual(['created', 'claimed', 'confirmed']);
  });

  it('does not tell a step twice when it was recorded', () => {
    const t = buildTimeline({
      ...base,
      splits: [{ memberId: 2, memberName: 'Bình', status: 'PAID', claimedAt: '2026-10-02 10:00:00', paidDate: '2026-10-02' }],
      events: [
        { kind: 'claimed', at: '2026-10-02 10:00:00', memberId: 2, memberName: 'Bình', actorName: 'Bình', note: null },
        { kind: 'confirmed', at: '2026-10-02 11:00:00', memberId: 2, memberName: 'Bình', actorName: 'Ứng', note: null },
      ],
    });
    expect(t.map((e) => e.kind)).toEqual(['created', 'claimed', 'confirmed']);
    expect(t[2]).toMatchObject({ at: '2026-10-02T11:00:00+07:00', byName: 'Ứng' });
    expect(t[2]!.day).toBeUndefined();
  });
});

describe('the back-fill of migration 0043', () => {
  it('rebuilds the steps from the audit log, matching a report by a name that is only one member\'s', () => {
    const { sql, rows } = setup();
    sql("INSERT INTO members (id, full_name, email, active) VALUES (5, 'Trùng Tên', 'a@x.vn', 1), (6, 'Trùng Tên', 'b@x.vn', 1)");
    sql(`INSERT INTO system_log (level, action, details, actor, ts) VALUES
      ('INFO', 'CONFIRM_PAYMENT', '#10', 'An', '2026-10-02 10:00:00'),
      ('INFO', 'CONFIRM_PAYMENT', '#10', 'Trùng Tên', '2026-10-02 10:05:00'),
      ('INFO', 'REJECT_PAYMENT', '#10 member=2', 'Người Ứng', '2026-10-02 11:00:00'),
      ('INFO', 'APPROVE_PAYMENT', '#10 member=2', 'Người Ứng', '2026-10-03 09:00:00'),
      ('INFO', 'SETTLE_DIRECT', '#10 member=3', 'Người Ứng', '2026-10-03 09:30:00'),
      ('INFO', 'UNSETTLE_DIRECT', '#10 member=3', 'Người Ứng', '2026-10-04 09:30:00'),
      ('INFO', 'APPROVE_PAYMENT', '#999 member=2', 'Người Ứng', '2026-10-03 09:00:00')`);
    sql('DELETE FROM bill_events');
    const file = readFileSync(new URL('../migrations/0043_bill_events.sql', import.meta.url), 'utf8');
    sql(file.slice(file.indexOf('INSERT INTO bill_events')));
    const got = rows<{ kind: string; member_id: number; actor_id: number; note: string | null }>('SELECT kind, member_id, actor_id, note FROM bill_events ORDER BY at, id');
    expect(got.map((r) => [r.kind, r.member_id, r.actor_id])).toEqual([
      ['claimed', 2, 2], ['refused', 2, 1], ['confirmed', 2, 1], ['recorded', 3, 1], ['revoked', 3, 1],
    ]);
    expect(got[4]!.note).toMatch(/Không ghi lý do/);
  });
});
