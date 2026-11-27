import { expect, test } from '@playwright/test';
import { call, callAs, person, sql, until } from '../support/harness';

// Plan CL 3: the system's own mail goes through one outbox, at once, without any screen asking for it. Locally
// MAIL_PROVIDER = 'log', so a mail is a MAIL_LOG line in the log.

const today = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const mailed = (to: string, subject: string) =>
  sql<{ n: number }>(`SELECT COUNT(*) AS n FROM system_log WHERE action = 'MAIL_LOG' AND details = '${to}: ${subject.replace(/'/g, "''")}'`)[0]!.n;

test('a khoản a member creates mails the approvers at once, with no screen sending it', async () => {
  const maker = await person('outbox-maker@e2e.test', 'Người Tạo Khoản Outbox', { bank: true });
  const made = await callAs<{ billId: number }>(maker, 'POST', '/bills', { data: { kind: 'split', description: 'Khoản outbox CL', totalAmount: 90_000, date: today(), paidByMemberId: maker.id, selectedMembers: [maker.id, '1'], splitType: 1, sendEmail: false, customAmounts: {} } });
  expect(made.ok, made.error).toBe(true);
  // The administrator holds bills.approve: told in the app and by mail, the mail sent by the outbox itself.
  await until('mail cho người duyệt', async () => mailed('admin@e2e.test', '[HBAC] Khoản chờ duyệt: Khoản outbox CL') === 1);
  // The administrator's row; other approvers made by earlier tests get their own.
  const row = sql<{ status: string }>("SELECT o.status FROM mail_outbox o JOIN notifications n ON n.id = o.ref_id JOIN members m ON m.id = o.member_id WHERE o.kind = 'notification' AND n.title = 'Khoản chờ duyệt: Khoản outbox CL' AND m.email = 'admin@e2e.test'");
  expect(row.map((r) => r.status)).toEqual(['sent']);
});

test('an announcement with Gửi kèm email is mailed by the outbox, whatever the screen does', async () => {
  const one = await person('outbox-a@e2e.test', 'Người Nhận A');
  const two = await person('outbox-b@e2e.test', 'Người Nhận B');
  const r = await call<{ id: number }>('POST', '/announcements', { data: { title: 'Thông báo outbox CL', body: 'Nội dung', audience: { kind: 'members', memberIds: [one.id, two.id] }, sendEmail: true } });
  expect(r.ok, r.error).toBe(true);
  await until('mail thông báo', async () => mailed('outbox-a@e2e.test', '[HBAC] Thông báo outbox CL') === 1 && mailed('outbox-b@e2e.test', '[HBAC] Thông báo outbox CL') === 1);
  const list = await call<Array<{ id: number; email: { sent: number; pending: number } | null }>>('GET', '/announcements');
  expect(list.data.find((a) => a.id === r.data.id)?.email).toMatchObject({ sent: 2, pending: 0 });
});
