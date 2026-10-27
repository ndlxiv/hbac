import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

// The mail itself: each test decides what the provider answers, address by address.
const answers = vi.hoisted(() => ({ fn: (_to: string): { ok: boolean; error?: string; quotaExceeded?: boolean } => ({ ok: true }) }));
const sentTo = vi.hoisted(() => [] as string[]);
vi.mock('../src/mail/send', () => ({
  openMailSession: async () => ({
    async send(m: { to: string }) {
      const a = answers.fn(m.to);
      if (a.ok) sentTo.push(m.to);
      return a.ok ? { ok: true, provider: 'test' } : { ok: false, provider: 'test', error: a.error ?? 'x', quotaExceeded: Boolean(a.quotaExceeded) };
    },
    async close() {},
  }),
}));
// In-app notifications are tested elsewhere; here they only record who was told.
const told = vi.hoisted(() => ({ failed: [] as Array<[number, number]>, reminded: [] as number[] }));
vi.mock('../src/domain/events', () => ({
  billMailFailed: async (_env: unknown, billId: number, n: number) => void told.failed.push([billId, n]),
  debtReminded: async (_env: unknown, _billId: number, due: Array<{ memberId: number }>) => void told.reminded.push(...due.map((d) => d.memberId)),
}));

import {
  drainBillMails, queueNotice, queueNoticeStatement, queueReminder, requeueFailed, billMailStatus, summariseRounds, skipReason, MAX_ATTEMPTS,
} from '../src/domain/bill-mail';
import { MAIL_PAUSE_KEY } from '../src/domain/campaigns';
import type { Env } from '../src/env';

function setup() {
  const db = sqliteD1();
  const env = { DB: db, CACHE: memoryKv() } as unknown as Env;
  const sql = (q: string) => db.raw.exec(q);
  // Five members: 1 pays, 2 to 5 owe.
  sql(`INSERT INTO members (id, full_name, email, active, bank_code, bank_number, bank_owner) VALUES
    (1, 'Người Ứng', 'p@x.vn', 1, 'VCB', '1', 'NGUOI UNG'),
    (2, 'An', 'an@x.vn', 1, '', '', ''), (3, 'Bình', 'binh@x.vn', 1, '', '', ''),
    (4, 'Chi', 'chi@x.vn', 1, '', '', ''), (5, 'Dũng', 'dung@x.vn', 1, '', '', '')`);
  sql(`INSERT INTO bills (id, description, total_amount, paid_by_member_id, split_type, bill_date, status, created_by, kind)
       VALUES (18, 'Ăn uống', 500, 1, 1, '2026-10-01', 'OPEN', 1, 'split')`);
  sql(`INSERT INTO splits (bill_id, member_id, amount, transfer_content, paid_status) VALUES
    (18, 1, 100, 'HBAC 18 UNG', 'PAID'), (18, 2, 100, 'HBAC 18 AN', 'UNPAID'), (18, 3, 100, 'HBAC 18 BINH', 'UNPAID'),
    (18, 4, 100, 'HBAC 18 CHI', 'UNPAID'), (18, 5, 100, 'HBAC 18 DUNG', 'UNPAID')`);
  return { env, db, sql };
}

beforeEach(() => {
  answers.fn = () => ({ ok: true });
  sentTo.length = 0;
  told.failed.length = 0;
  told.reminded.length = 0;
});

describe('the bill mail queue (Plan BM)', () => {
  it('applies every migration on a real SQLite', () => {
    const { db } = setup();
    expect(db.raw.prepare("SELECT name FROM sqlite_master WHERE name = 'bill_mails'").get()).toBeTruthy();
  });

  it('queues the notice for everyone owing, never the payer', async () => {
    const { env } = setup();
    await queueNoticeStatement(env.DB, 18).run();
    const rows = await env.DB.prepare("SELECT member_id FROM bill_mails WHERE bill_id = 18 AND kind = 'notice' ORDER BY member_id").all<{ member_id: number }>();
    expect(rows.results.map((r) => r.member_id)).toEqual([2, 3, 4, 5]);
  });

  it('sends every queued mail exactly once, round after round, to the right person', async () => {
    const { env } = setup();
    await queueNotice(env, 18);
    const first = await drainBillMails(env, { billId: 18, limit: 3 });
    expect(first.sent).toBe(3);
    const second = await drainBillMails(env, { billId: 18, limit: 3 });
    expect(second.sent).toBe(1);
    const third = await drainBillMails(env, { billId: 18, limit: 3 });
    expect(third.sent).toBe(0);
    expect(sentTo.sort()).toEqual(['an@x.vn', 'binh@x.vn', 'chi@x.vn', 'dung@x.vn']);
    const [round] = await billMailStatus(env, 18);
    expect(round).toMatchObject({ kind: 'notice', total: 4, sent: 4, failed: 0, pending: 0, skipped: 0 });
  });

  it('never lets two runs take the same row', async () => {
    const { env } = setup();
    await queueNotice(env, 18);
    const [a, b] = await Promise.all([drainBillMails(env, { billId: 18, limit: 4 }), drainBillMails(env, { limit: 4 })]);
    expect(a.sent + b.sent).toBe(4);
    expect(new Set(sentTo).size).toBe(4);
  });

  it('leaves young rows to the screen that queued them (the 5-minute job)', async () => {
    const { env, sql } = setup();
    await queueNotice(env, 18);
    expect((await drainBillMails(env, { limit: 40, minAgeSeconds: 60 })).sent).toBe(0);
    sql("UPDATE bill_mails SET queued_at = datetime('now', '+7 hours', '-2 minutes')");
    expect((await drainBillMails(env, { limit: 40, minAgeSeconds: 60 })).sent).toBe(4);
  });

  it('takes back a row a dead run held, after 3 minutes', async () => {
    const { env, sql } = setup();
    await queueNotice(env, 18);
    sql("UPDATE bill_mails SET claimed_at = datetime('now', '+7 hours', '-1 minutes') WHERE member_id = 2");
    expect((await drainBillMails(env, { billId: 18, limit: 10 })).sent).toBe(3);
    sql("UPDATE bill_mails SET claimed_at = datetime('now', '+7 hours', '-4 minutes') WHERE member_id = 2");
    expect((await drainBillMails(env, { billId: 18, limit: 10 })).sent).toBe(1);
  });

  it('skips who paid or was locked before their turn, and says why', async () => {
    const { env, sql } = setup();
    await queueNotice(env, 18);
    sql("UPDATE splits SET paid_status = 'PENDING' WHERE member_id = 3");
    sql('UPDATE members SET active = 0 WHERE id = 4');
    const r = await drainBillMails(env, { billId: 18, limit: 10 });
    expect([r.sent, r.skipped]).toEqual([2, 2]);
    const [round] = await billMailStatus(env, 18);
    expect(round!.skips.map((s) => s.memberName).sort()).toEqual(['Bình', 'Chi']);
    expect(round!.skips.find((s) => s.memberName === 'Chi')!.reason).toMatch(/khoá/);
  });

  it('retries a failed mail after 5 minutes, 3 times in all, then tells the creator once', async () => {
    const { env, sql } = setup();
    answers.fn = (to) => (to === 'binh@x.vn' ? { ok: false, error: '550 mailbox unavailable' } : { ok: true });
    await queueNotice(env, 18);
    let r = await drainBillMails(env, { billId: 18, limit: 10 });
    expect([r.sent, r.failed]).toEqual([3, 1]);
    // Not again at once.
    expect((await drainBillMails(env, { billId: 18, limit: 10 })).failed).toBe(0);
    for (let attempt = 2; attempt <= MAX_ATTEMPTS; attempt++) {
      sql("UPDATE bill_mails SET claimed_at = datetime('now', '+7 hours', '-6 minutes') WHERE status = 'failed'");
      r = await drainBillMails(env, { limit: 10 });
      expect(r.failed).toBe(1);
    }
    sql("UPDATE bill_mails SET claimed_at = datetime('now', '+7 hours', '-6 minutes') WHERE status = 'failed'");
    expect((await drainBillMails(env, { limit: 10 })).failed).toBe(0);
    expect(told.failed).toEqual([[18, 1]]);
    const [round] = await billMailStatus(env, 18);
    expect(round!.failures).toEqual([{ memberId: '3', memberName: 'Bình', error: '550 mailbox unavailable', willRetry: false }]);
    // Gửi lại cho người lỗi: back in the queue, and this time it goes.
    answers.fn = () => ({ ok: true });
    expect(await requeueFailed(env, 18)).toBe(1);
    expect((await drainBillMails(env, { billId: 18, limit: 10 })).sent).toBe(1);
    expect((await billMailStatus(env, 18))[0]).toMatchObject({ sent: 4, failed: 0 });
  });

  it('stops at the account limit, holds every queue an hour and loses nothing', async () => {
    const { env } = setup();
    answers.fn = (to) => (to === 'binh@x.vn' ? { ok: false, error: 'quota', quotaExceeded: true } : { ok: true });
    await queueNotice(env, 18);
    const r = await drainBillMails(env, { billId: 18, limit: 10 });
    expect(r).toMatchObject({ sent: 1, paused: true });
    expect(Number(await env.CACHE.get(MAIL_PAUSE_KEY))).toBeGreaterThan(Date.now());
    const [round] = await billMailStatus(env, 18);
    expect(round).toMatchObject({ sent: 1, pending: 3, failed: 0 });
    expect(round!.paused).toBeTruthy();
    // Nothing goes while held; everything goes once the hour is over, nobody twice.
    expect((await drainBillMails(env, { billId: 18, limit: 10 })).sent).toBe(0);
    await env.CACHE.delete(MAIL_PAUSE_KEY);
    answers.fn = () => ({ ok: true });
    expect((await drainBillMails(env, { billId: 18, limit: 10 })).sent).toBe(3);
    expect(sentTo.filter((t) => t === 'an@x.vn')).toHaveLength(1);
  });

  it('a new round resets the member rows (Gửi lại thông báo)', async () => {
    const { env } = setup();
    await queueNotice(env, 18);
    await drainBillMails(env, { billId: 18, limit: 10 });
    expect(await queueNotice(env, 18)).toBe(4);
    expect((await billMailStatus(env, 18))[0]).toMatchObject({ total: 4, pending: 4, sent: 0 });
  });

  it('queues reminders for the overdue only, tells them in the app and counts each sent one', async () => {
    const { env, sql } = setup();
    sql("UPDATE splits SET paid_status = 'PAID' WHERE member_id = 5");
    expect(await queueReminder(env, 18, { respectMaxReminders: true })).toBe(3);
    expect(told.reminded.sort()).toEqual([2, 3, 4]);
    await drainBillMails(env, { billId: 18, limit: 10 });
    const counts = await env.DB.prepare('SELECT member_id, reminder_count FROM splits WHERE bill_id = 18 ORDER BY member_id').all<{ member_id: number; reminder_count: number }>();
    expect(counts.results.map((r) => r.reminder_count)).toEqual([0, 1, 1, 1, 0]);
    const reminded = await env.DB.prepare('SELECT reminder_sent_at FROM bills WHERE id = 18').first<{ reminder_sent_at: string | null }>();
    expect(reminded?.reminder_sent_at).toBeTruthy();
  });

  it('a person pressing Nhắc reminds every one still owing, overdue or not; the daily job only the overdue', async () => {
    const { env, sql } = setup();
    sql("UPDATE bills SET bill_date = date('now', '+7 hours') WHERE id = 18");
    expect(await queueReminder(env, 18, { respectMaxReminders: true })).toBe(0);
    expect(await queueReminder(env, 18, { respectMaxReminders: false })).toBe(4);
  });

  it('removes a bill\'s mail with the bill', async () => {
    const { env, sql } = setup();
    await queueNotice(env, 18);
    sql('DELETE FROM splits WHERE bill_id = 18');
    sql('DELETE FROM bills WHERE id = 18');
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM bill_mails').first<{ n: number }>())?.n).toBe(0);
  });
});

describe('what the bill says of its mail', () => {
  it('skips nobody still owing, and names the reason otherwise', () => {
    expect(skipReason({ bill_status: 'OPEN', paid_status: 'UNPAID', active: 1, email: 'a@x.vn' })).toBeNull();
    expect(skipReason({ bill_status: 'CANCELLED', paid_status: 'UNPAID', active: 1, email: 'a@x.vn' })).toMatch(/không còn mở/);
    expect(skipReason({ bill_status: 'OPEN', paid_status: 'PAID', active: 1, email: 'a@x.vn' })).toMatch(/Đã trả/);
    expect(skipReason({ bill_status: 'OPEN', paid_status: null, active: 1, email: 'a@x.vn' })).toMatch(/Không còn trên khoản/);
    expect(skipReason({ bill_status: 'OPEN', paid_status: 'UNPAID', active: 1, email: '' })).toMatch(/email/);
  });

  it('keeps notice and reminder apart and dates the round', () => {
    const row = (kind: 'notice' | 'remind', status: 'sent' | 'pending', at: string | null) =>
      ({ kind, status, attempts: 1, error: null, sent_at: at, claimed_at: null, member_id: 2, full_name: 'An' });
    const rounds = summariseRounds([row('notice', 'sent', '2026-10-24 09:00:00'), row('remind', 'pending', null)]);
    expect(rounds.map((r) => [r.kind, r.sent, r.pending])).toEqual([['notice', 1, 0], ['remind', 0, 1]]);
    expect(rounds[0]!.lastAt).toBe('2026-10-24T09:00:00+07:00');
    expect(rounds[1]!.lastAt).toBeUndefined();
  });
});
