import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

// The SMTP server stands in: an address with "fail" refuses the mail, one with "quota" answers with Gmail's limit.
const sent: Array<{ to: string; subject: string; html: string }> = [];
vi.mock('../src/mail/smtp', () => ({
  readSmtpConfig: (e: Record<string, string>) => ({ user: e.SMTP_USER, from: e.MAIL_FROM }),
  SmtpProvider: class {
    readonly name = 'smtp';
    async send(m: { to: string; subject: string; html: string }) {
      if (m.to.includes('quota')) throw new Error('550 5.4.5 Daily user sending limit exceeded');
      if (m.to.includes('fail')) throw new Error('550 mailbox unavailable');
      sent.push({ to: m.to, subject: m.subject, html: m.html });
    }
  },
}));

import { deliver, emailAnnouncement, sendAnnouncement } from '../src/domain/inbox';
import { billPendingApproval } from '../src/domain/events';
import { drainOutbox, enqueue } from '../src/domain/outbox';
import { MAIL_PAUSE_KEY } from '../src/domain/campaigns';
import type { Env } from '../src/env';

/** Plan CL 3: one outbox for the system's own mail, sent at once, retried, never twice. */
function setup(approvers: string[] = ['duyet1@x.vn', 'duyet2@x.vn']) {
  sent.length = 0;
  const db = sqliteD1();
  const set = (k: string, v: string) => db.raw.prepare('INSERT INTO system_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, v);
  for (const [k, v] of [['MAIL_PROVIDER', 'smtp'], ['MAIL_FROM_ADDRESS', 'clb@x.vn'], ['SMTP_HOST', 'smtp.gmail.com'], ['SMTP_PORT', '465'], ['SMTP_USER', 'clb@x.vn'], ['PUBLIC_APP_URL', 'https://hbac.io.vn'], ['CLUB_NAME', 'HBAC']]) set(k, v);
  db.raw.exec("INSERT INTO members (id, full_name, email) VALUES (1, 'Người Tạo', 'tao@x.vn')");
  const role = Number(db.raw.prepare("INSERT INTO roles (name) VALUES ('Duyệt khoản')").run().lastInsertRowid);
  db.raw.prepare("INSERT INTO role_permissions (role_id, permission) VALUES (?, 'bills.approve')").run(role);
  approvers.forEach((email, i) => {
    db.raw.prepare('INSERT INTO members (id, full_name, email) VALUES (?, ?, ?)').run(10 + i, `Người Duyệt ${i + 1}`, email);
    db.raw.prepare('INSERT INTO member_roles (member_id, role_id) VALUES (?, ?)').run(10 + i, role);
  });
  db.raw.exec("INSERT INTO bills (id, description, total_amount, paid_by_member_id, split_type, bill_date, status, created_by, kind) VALUES (7, 'Nước họp ban', 120000, 1, 1, '2026-11-27', 'PENDING_APPROVAL', 1, 'split')");
  const env = { DB: db, CACHE: memoryKv(), ENVIRONMENT: 'production' } as unknown as Env;
  const rows = () => db.raw.prepare('SELECT kind, member_id, status, attempts, error FROM mail_outbox ORDER BY id').all() as Array<{ kind: string; member_id: number; status: string; attempts: number; error: string | null }>;
  return { env, db, rows };
}

beforeEach(() => vi.useRealTimers());

describe('a khoản waiting for approval mails its approvers at once', () => {
  it('each approver, not its creator, gets one mail whose button opens that khoản', async () => {
    const { env, db, rows } = setup();
    await billPendingApproval(env, 7);
    expect(sent.map((m) => m.to).sort()).toEqual(['duyet1@x.vn', 'duyet2@x.vn']);
    const publicId = (db.raw.prepare('SELECT public_id FROM bills WHERE id = 7').get() as { public_id: string }).public_id;
    expect(sent[0]!.subject).toBe('[HBAC] Khoản chờ duyệt: Nước họp ban');
    expect(sent[0]!.html).toContain(`https://hbac.io.vn/bills?section=work&amp;bill=${publicId}`);
    expect(sent[0]!.html).toContain('Xem và duyệt khoản');
    expect(rows().map((r) => r.status)).toEqual(['sent', 'sent']);
    // Nothing is left for the minute job, and a second run sends nothing again.
    expect((await drainOutbox(env, { limit: 50 })).sent).toBe(0);
    expect(sent).toHaveLength(2);
  });

  it('a notification kind not mailed queues nothing', async () => {
    const { env, rows } = setup();
    await deliver(env, [10], { kind: 'TASK_COMMENT', title: 'Bình luận', body: '', link: '/tasks' });
    expect(rows()).toEqual([]);
    expect(sent).toEqual([]);
  });

  it('a locked approver is skipped with the reason, the others mailed', async () => {
    const { env, db, rows } = setup();
    db.raw.exec('UPDATE members SET active = 0 WHERE id = 11');
    await deliver(env, [10, 11], { kind: 'BILL_PENDING_APPROVAL', title: 'Khoản chờ duyệt: X', body: '', link: '/approvals' });
    expect(sent.map((m) => m.to)).toEqual(['duyet1@x.vn']);
    expect(rows().map((r) => [r.member_id, r.status, r.error])).toEqual([[10, 'sent', null], [11, 'skipped', 'Tài khoản đã khoá.']]);
  });
});

describe('the outbox sends once, retries, and stops at a limit', () => {
  it('a refused address is tried again by the minute job, three times in all, then left failed', async () => {
    const { env, db, rows } = setup(['fail@x.vn']);
    await billPendingApproval(env, 7);
    expect(rows()[0]).toMatchObject({ status: 'failed', attempts: 1 });
    // Too soon: not before 5 minutes.
    expect((await drainOutbox(env, { limit: 50 })).failed).toBe(0);
    for (const tries of [2, 3]) {
      db.raw.exec("UPDATE mail_outbox SET claimed_at = datetime('now', '+7 hours', '-6 minutes')");
      await drainOutbox(env, { limit: 50 });
      expect(rows()[0]).toMatchObject({ status: 'failed', attempts: tries });
    }
    db.raw.exec("UPDATE mail_outbox SET claimed_at = datetime('now', '+7 hours', '-6 minutes')");
    expect((await drainOutbox(env, { limit: 50 })).failed).toBe(0);
    expect(rows()[0]!.attempts).toBe(3);
  });

  it("the account's limit puts the run back untouched and holds every queue an hour", async () => {
    const { env, rows } = setup(['quota@x.vn', 'duyet2@x.vn']);
    await billPendingApproval(env, 7);
    expect(rows().map((r) => [r.status, r.attempts])).toEqual([['pending', 0], ['pending', 0]]);
    expect(Number(await env.CACHE.get(MAIL_PAUSE_KEY))).toBeGreaterThan(Date.now());
    expect((await drainOutbox(env, { limit: 50 })).paused).toBe(true);
  });

  it('two runs at once never mail anyone twice', async () => {
    const { env, db } = setup();
    db.raw.exec("INSERT INTO notifications (id, member_id, kind, title, body, link) VALUES (100, 10, 'BILL_PENDING_APPROVAL', 'Khoản chờ duyệt: X', '', '/approvals'), (101, 11, 'BILL_PENDING_APPROVAL', 'Khoản chờ duyệt: X', '', '/approvals')");
    await enqueue(env, [{ kind: 'notification', refId: 100, memberId: 10 }, { kind: 'notification', refId: 101, memberId: 11 }]);
    const [a, b] = await Promise.all([drainOutbox(env, { limit: 50 }), drainOutbox(env, { limit: 50 })]);
    expect(a.sent + b.sent).toBe(2);
    expect(sent).toHaveLength(2);
  });

  it('queuing the same mail again puts it back to pending, counted from zero', async () => {
    const { env, db, rows } = setup(['fail@x.vn']);
    await billPendingApproval(env, 7);
    const ref = (db.raw.prepare('SELECT ref_id FROM mail_outbox').get() as { ref_id: number }).ref_id;
    await enqueue(env, [{ kind: 'notification', refId: ref, memberId: 10 }]);
    expect(rows()).toEqual([{ kind: 'notification', member_id: 10, status: 'pending', attempts: 0, error: null }]);
  });
});

describe('migration 0054 moves bill_mails into the outbox as it stands (Plan CL 3, part 2)', () => {
  it('copies every row with its state and tries, so nothing is mailed again', async () => {
    const { readdirSync, readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const { DatabaseSync } = (process as unknown as { getBuiltinModule(id: string): typeof import('node:sqlite') }).getBuiltinModule('node:sqlite');
    const db = new DatabaseSync(':memory:');
    db.exec('PRAGMA foreign_keys = OFF');
    const dir = join(__dirname, '..', 'migrations');
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.sql') && n < '0054').sort()) db.exec(readFileSync(join(dir, f), 'utf8'));
    db.exec(`INSERT INTO bill_mails (bill_id, member_id, kind, status, attempts, error, sent_at) VALUES
      (5, 2, 'notice', 'sent', 1, NULL, '2026-11-20 10:00:00'),
      (5, 3, 'notice', 'failed', 3, 'Hộp thư đầy', NULL),
      (6, 2, 'remind', 'pending', 0, NULL, NULL)`);
    db.exec(readFileSync(join(dir, '0054_bill_mails_to_outbox.sql'), 'utf8'));
    expect(db.prepare('SELECT kind, ref_id, member_id, status, attempts, error, sent_at FROM mail_outbox ORDER BY id').all()).toEqual([
      { kind: 'bill_notice', ref_id: 5, member_id: 2, status: 'sent', attempts: 1, error: null, sent_at: '2026-11-20 10:00:00' },
      { kind: 'bill_notice', ref_id: 5, member_id: 3, status: 'failed', attempts: 3, error: 'Hộp thư đầy', sent_at: null },
      { kind: 'bill_remind', ref_id: 6, member_id: 2, status: 'pending', attempts: 0, error: null, sent_at: null },
    ]);
  });
});

describe('Gửi kèm email of an announcement goes through the outbox (Plan CL 3, part 3)', () => {
  const sender = { memberId: '1', fullName: 'Người Tạo', email: 'tao@x.vn', permissions: ['notifications.send'], roles: [{ id: 1, name: 'Quản trị viên', isSystem: true }] } as never;

  it('starts at once without the screen, counts a member without an address as failed, and nobody gets it twice', async () => {
    const { env, db } = setup(['duyet1@x.vn', 'duyet2@x.vn']);
    db.raw.exec("UPDATE members SET email = '' WHERE id = 11");
    const a = await sendAnnouncement(env, sender, { title: 'Họp toàn CLB', body: 'Tối thứ Sáu', audience: { kind: 'members', memberIds: ['10', '11'] }, sendEmail: true });
    // Sent by the outbox itself, before any screen asked.
    expect(sent.map((m) => [m.to, m.subject])).toEqual([['duyet1@x.vn', '[HBAC] Họp toàn CLB']]);
    const round = await emailAnnouncement(env, sender, a.id);
    expect(round).toMatchObject({ sent: 1, failed: 1, pending: 0, stopped: null });
    expect(sent).toHaveLength(1);
  });

  it('goes out in one send, not rounds of 15 (28/11/2026): thirty recipients all reached by the first run', async () => {
    const emails = Array.from({ length: 30 }, (_, i) => `nhan${i}@x.vn`);
    const { env } = setup(emails);
    const a = await sendAnnouncement(env, sender, { title: 'Họp lớn', body: '', audience: { kind: 'members', memberIds: emails.map((_, i) => String(10 + i)) }, sendEmail: true });
    expect(sent).toHaveLength(30);
    expect(await emailAnnouncement(env, sender, a.id)).toMatchObject({ sent: 30, pending: 0, stopped: null });
  });

  it('a mail another run is sending right now is not called "waiting for a retry" (staging 28/11/2026)', async () => {
    const { env, db } = setup(['duyet1@x.vn']);
    db.raw.exec("UPDATE members SET email = 'quota-later@x.vn' WHERE id = 10");
    const a = await sendAnnouncement(env, sender, { title: 'Họp', body: '', audience: { kind: 'members', memberIds: ['10'] }, sendEmail: true });
    // As if the run started with the announcement still held it: pending, claimed a moment ago.
    db.raw.exec("UPDATE mail_outbox SET status = 'pending', claimed_at = datetime('now', '+7 hours'), attempts = 1");
    db.raw.exec("UPDATE notifications SET email_status = 'pending' WHERE announcement_id IS NOT NULL");
    await env.CACHE.delete(MAIL_PAUSE_KEY);
    const round = await emailAnnouncement(env, sender, a.id);
    expect(round.pending).toBe(1);
    expect(round.stopped).toBeNull();
  });

  it('a mail waiting for its retry stops the rounds of the screen with what to expect, and the minute job sends it', async () => {
    const { env, db } = setup(['fail@x.vn']);
    const a = await sendAnnouncement(env, sender, { title: 'Họp', body: '', audience: { kind: 'members', memberIds: ['10'] }, sendEmail: true });
    const round = await emailAnnouncement(env, sender, a.id);
    expect(round.pending).toBe(1);
    expect(round.stopped).toBe('Còn 1 email đang chờ gửi lại. Hệ thống tự gửi tiếp, bạn có thể đóng cửa sổ này.');
    db.raw.exec("UPDATE members SET email = 'duyet1@x.vn' WHERE id = 10");
    db.raw.exec("UPDATE mail_outbox SET claimed_at = datetime('now', '+7 hours', '-6 minutes'), queued_at = datetime('now', '+7 hours', '-6 minutes')");
    expect((await drainOutbox(env, { limit: 50, minAgeSeconds: 60 })).sent).toBe(1);
    expect(await emailAnnouncement(env, sender, a.id)).toMatchObject({ sent: 1, pending: 0, stopped: null });
  });
});


describe('which notifications go by mail, and who turned them off (Plan CL 3, part 4)', () => {
  it('reads the administrator choice: empty is the defaults chosen 27/11/2026, none is nothing, unknown names dropped', async () => {
    const { DEFAULT_MAILED_KINDS, mailedKinds, storeMailedKinds, memberWantsMail } = await import('@hbac/contract');
    expect(mailedKinds('')).toEqual([...DEFAULT_MAILED_KINDS]);
    expect(DEFAULT_MAILED_KINDS).toEqual(expect.arrayContaining(['BILL_PENDING_APPROVAL', 'TASK_ASSIGNED', 'TASK_DUE', 'TASK_RETURNED', 'PROJECT_ADDED', 'ROLE_GRANTED', 'ROLE_REVOKED', 'REIMBURSED']));
    expect(mailedKinds('none')).toEqual([]);
    expect(mailedKinds('TASK_DUE, NOT_A_KIND,TASK_DUE')).toEqual(['TASK_DUE']);
    expect(storeMailedKinds([])).toBe('none');
    expect(storeMailedKinds(['TASK_DUE', 'ANNOUNCEMENT', 'X'])).toBe('TASK_DUE');
    expect(memberWantsMail('TASK_DUE', ['tasks'])).toBe(false);
    expect(memberWantsMail('BILL_PENDING_APPROVAL', ['tasks'])).toBe(true);
  });

  it('a member who turned a group off gets no mail of it, and still the notification', async () => {
    const { env, db, rows } = setup();
    db.raw.exec("UPDATE members SET mail_off = 'money' WHERE id = 11");
    await billPendingApproval(env, 7);
    expect(sent.map((m) => m.to)).toEqual(['duyet1@x.vn']);
    expect(rows().find((r) => r.member_id === 11)).toMatchObject({ status: 'skipped', error: 'Người nhận đã tắt mail loại này.' });
    expect((db.raw.prepare('SELECT COUNT(*) AS n FROM notifications WHERE member_id = 11').get() as { n: number }).n).toBe(1);
  });

  it('a kind the administrator turned off queues no mail at all', async () => {
    const { env, db, rows } = setup();
    db.raw.exec("INSERT INTO system_config (key, value) VALUES ('MAIL_NOTIFY_KINDS', 'TASK_DUE')");
    await billPendingApproval(env, 7);
    expect(rows()).toEqual([]);
    expect(sent).toEqual([]);
  });

  it('a task assigned is mailed by default, with a button to the task', async () => {
    const { env } = setup(['duyet1@x.vn']);
    await deliver(env, [10], { kind: 'TASK_ASSIGNED', title: 'Bạn được giao: Chuẩn bị slide', body: 'Hạn 30/11', link: '/tasks?task=abc' });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.html).toContain('https://hbac.io.vn/tasks?task=abc');
    expect(sent[0]!.html).toContain('Mở việc');
  });
});

// Ultrareview of Plan CL (27/11/2026).
describe('the outbox under load and limits', () => {
  it('a run of more than 100 rows is read in parts (D1 binds 100 parameters) and sends every one', async () => {
    const { env, db } = setup();
    const insert = db.raw.prepare("INSERT INTO notifications (member_id, kind, title, body, link) VALUES (10, 'BILL_PENDING_APPROVAL', 'Khoản chờ duyệt: X', '', '/approvals') RETURNING id");
    const items = Array.from({ length: 150 }, () => ({ kind: 'notification' as const, refId: (insert.get() as { id: number }).id, memberId: 10 }));
    await enqueue(env, items);
    expect((await drainOutbox(env, { limit: 200 })).sent).toBe(150);
  });

  it('a retried mail put back by a limit keeps its time, so the job tries it again', async () => {
    const { env, db, rows } = setup(['quota@x.vn']);
    db.raw.exec("INSERT INTO notifications (id, member_id, kind, title, body, link) VALUES (300, 10, 'BILL_PENDING_APPROVAL', 'X', '', '/approvals')");
    await enqueue(env, [{ kind: 'notification', refId: 300, memberId: 10 }]);
    db.raw.exec("UPDATE mail_outbox SET status = 'failed', attempts = 1, claimed_at = datetime('now', '+7 hours', '-6 minutes')");
    await drainOutbox(env, { limit: 50 });
    expect(rows()[0]).toMatchObject({ status: 'failed', attempts: 1 });
    expect((db.raw.prepare('SELECT claimed_at FROM mail_outbox').get() as { claimed_at: string | null }).claimed_at).not.toBeNull();
  });
});

describe('migration 0059 gives announcement mail still waiting its outbox row', () => {
  it('queues every pending announcement mail once, and nothing already sent', async () => {
    const { readdirSync, readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const { DatabaseSync } = (process as unknown as { getBuiltinModule(id: string): typeof import('node:sqlite') }).getBuiltinModule('node:sqlite');
    const db = new DatabaseSync(':memory:');
    db.exec('PRAGMA foreign_keys = OFF');
    const dir = join(__dirname, '..', 'migrations');
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.sql') && n < '0059').sort()) db.exec(readFileSync(join(dir, f), 'utf8'));
    db.exec(`INSERT INTO notifications (id, member_id, kind, title, body, announcement_id, email_status) VALUES
      (1, 5, 'ANNOUNCEMENT', 'A', '', 9, 'pending'), (2, 6, 'ANNOUNCEMENT', 'A', '', 9, 'sent'), (3, 7, 'TASK_DUE', 'T', '', NULL, NULL)`);
    db.exec(readFileSync(join(dir, '0059_announcement_mail_to_outbox.sql'), 'utf8'));
    db.exec(readFileSync(join(dir, '0059_announcement_mail_to_outbox.sql'), 'utf8'));
    expect(db.prepare('SELECT kind, ref_id, member_id, status FROM mail_outbox').all()).toEqual([{ kind: 'notification', ref_id: 1, member_id: 5, status: 'pending' }]);
  });
});

describe('an account on Cloudflare Email Service (Plan CV)', () => {
  /** The binding stands in: it records each call, how many were in flight at once, and answers per address. */
  function cloudflare(approvers: string[]) {
    const s = setup(approvers);
    s.db.raw.prepare("UPDATE system_config SET value = 'cloudflare' WHERE key = 'MAIL_PROVIDER'").run();
    const calls: Array<{ to: string; from: unknown }> = [];
    let inFlight = 0;
    let most = 0;
    const EMAIL = {
      async send(m: { to: string; from: unknown }) {
        inFlight++;
        most = Math.max(most, inFlight);
        await new Promise((r) => setTimeout(r, 5));
        inFlight--;
        if (m.to.includes('limit')) throw Object.assign(new Error('Daily sending limit reached'), { code: 'E_DAILY_LIMIT_EXCEEDED' });
        if (m.to.includes('suppressed')) throw Object.assign(new Error('Recipient is suppressed'), { code: 'E_RECIPIENT_SUPPRESSED' });
        calls.push(m);
        return { messageId: `m${calls.length}` };
      },
    };
    (s.env as unknown as { EMAIL: typeof EMAIL }).EMAIL = EMAIL;
    return { ...s, calls, most: () => most };
  }
  const sender = { memberId: '1', fullName: 'Người Tạo', email: 'tao@x.vn', permissions: ['notifications.send'], roles: [{ id: 1, name: 'Quản trị viên', isSystem: true }] } as never;

  it('sends five at a time through the binding, from the club address with its name', async () => {
    const emails = Array.from({ length: 12 }, (_, i) => `cf${i}@x.vn`);
    const { env, calls, most, rows } = cloudflare(emails);
    await sendAnnouncement(env, sender, { title: 'Họp', body: '', audience: { kind: 'members', memberIds: emails.map((_, i) => String(10 + i)) }, sendEmail: true });
    expect(calls).toHaveLength(12);
    expect(most()).toBe(5);
    expect(calls[0]!.from).toEqual({ email: 'clb@x.vn', name: 'HBAC' });
    expect(rows().every((r) => r.status === 'sent')).toBe(true);
  });

  it('a mail that met the limit goes back, the ones beside it that went stay sent, and nobody gets one twice', async () => {
    const { env, calls, rows } = cloudflare(['a@x.vn', 'b-limit@x.vn', 'c@x.vn', 'd@x.vn', 'e@x.vn', 'f@x.vn']);
    await sendAnnouncement(env, sender, { title: 'Họp', body: '', audience: { kind: 'members', memberIds: ['10', '11', '12', '13', '14', '15'] }, sendEmail: true });
    // The first five went together: four were sent, one met the limit; the sixth was never tried.
    expect(calls.map((c) => c.to).sort()).toEqual(['a@x.vn', 'c@x.vn', 'd@x.vn', 'e@x.vn']);
    const byStatus = rows().map((r) => r.status);
    expect(byStatus.filter((x) => x === 'sent')).toHaveLength(4);
    expect(byStatus.filter((x) => x === 'pending')).toHaveLength(2);
    expect(await env.CACHE.get(MAIL_PAUSE_KEY)).not.toBeNull();
  });

  it('a suppressed address fails alone and the others go', async () => {
    const { env, calls, rows } = cloudflare(['ok@x.vn', 'x-suppressed@x.vn']);
    await sendAnnouncement(env, sender, { title: 'Họp', body: '', audience: { kind: 'members', memberIds: ['10', '11'] }, sendEmail: true });
    expect(calls.map((c) => c.to)).toEqual(['ok@x.vn']);
    expect(rows().find((r) => r.status === 'failed')?.error).toContain('E_RECIPIENT_SUPPRESSED');
  });

  it('without the binding, the account says it is not ready instead of sending', async () => {
    const { env, calls } = cloudflare(['ok@x.vn']);
    delete (env as unknown as { EMAIL?: unknown }).EMAIL;
    const { mailProblem } = await import('../src/mail/send');
    expect(await mailProblem(env)).toContain('Cloudflare Email Service chưa sẵn sàng');
    expect(calls).toHaveLength(0);
  });
});
