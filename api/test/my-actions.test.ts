import { buildMyActions, type Me, type MyActionFacts } from '@hbac/contract';
import { describe, expect, it } from 'vitest';
import { getMyActions } from '../src/domain/my-actions';
import type { Env } from '../src/env';
import { memoryKv, sqliteD1 } from './support/sqlite-d1';

// Plan CN 1: Việc của bạn, everything waiting on the member, most pressing first.

const none: MyActionFacts = { today: '2026-11-27', owed: [], toConfirm: 0, toApprove: 0, toReimburse: 0, tasks: [], toReview: 0, toAck: 0, events: [], bankMissing: false };

describe('buildMyActions', () => {
  it('says nothing when nothing waits', () => {
    expect(buildMyActions(none)).toEqual([]);
  });

  it('puts what is overdue or to do now first, then what is due within two days, then the rest, nearest due first', () => {
    const list = buildMyActions({
      ...none,
      owed: [{ payerName: 'An', total: 120000, count: 2, due: '2026-11-20' }],
      tasks: [
        { publicId: 'later', title: 'Viết báo cáo', projectName: 'Ban Chuyên môn', due: '2026-12-10', returned: false },
        { publicId: 'soon', title: 'Chuẩn bị slide', projectName: 'Workshop', due: '2026-11-28', returned: false },
      ],
      toApprove: 3,
      events: [{ title: 'Họp ban', startsAt: '2026-11-27T19:00', location: 'D9' }],
      bankMissing: true,
    });
    expect(list.map((a) => a.id)).toEqual(['pay:An', 'approve', 'event:2026-11-27T19:00:Họp ban', 'task:soon', 'task:later', 'bank']);
    expect(list[0]).toMatchObject({ title: 'Chuyển 120.000 đ cho An', detail: '2 khoản. Quá hạn từ 20/11.', link: '/bills?section=payments', urgency: 2 });
    expect(list.find((a) => a.id === 'task:soon')).toMatchObject({ detail: 'Workshop. Hạn ngày mai.', link: '/tasks?task=soon', urgency: 1 });
    expect(list.find((a) => a.kind === 'event')!.detail).toBe('Hôm nay lúc 19:00, D9. Nhớ quét mã QR điểm danh.');
  });

  it('a task sent back is to do now, whatever its due date', () => {
    const [t] = buildMyActions({ ...none, tasks: [{ publicId: 'x', title: 'Slide', projectName: 'P', due: '2026-12-30', returned: true }] });
    expect(t).toMatchObject({ title: 'Sửa lại việc bị trả: Slide', urgency: 2 });
  });
});

describe('getMyActions reads what waits on the caller, and only theirs', () => {
  function setup() {
    const db = sqliteD1();
    const env = { DB: db, CACHE: memoryKv() } as unknown as Env;
    db.raw.exec(`INSERT INTO members (id, full_name, email, bank_code, bank_number, bank_owner) VALUES
      (1, 'An', 'an@x.vn', 'TCB', '1', 'AN'), (2, 'Bình', 'binh@x.vn', '', '', ''), (3, 'Chi', 'chi@x.vn', 'TCB', '3', 'CHI')`);
    db.raw.exec(`INSERT INTO bills (id, description, total_amount, paid_by_member_id, split_type, bill_date, status, created_by, kind) VALUES
      (5, 'Nước', 200000, 1, 1, '2026-11-01', 'OPEN', 1, 'split'), (6, 'Xe', 90000, 3, 1, '2026-11-25', 'OPEN', 3, 'split')`);
    db.raw.exec(`INSERT INTO splits (bill_id, member_id, amount, transfer_content, paid_status) VALUES
      (5, 1, 100000, 'x', 'PAID'), (5, 2, 100000, 'x', 'UNPAID'), (6, 2, 45000, 'x', 'UNPAID'), (6, 1, 45000, 'x', 'PENDING')`);
    const projectId = Number(db.raw.prepare("INSERT INTO projects (name, created_by) VALUES ('Workshop', 1)").run().lastInsertRowid);
    const taskId = Number(db.raw.prepare("INSERT INTO tasks (project_id, title, created_by, status, due_date) VALUES (?, 'Chuẩn bị slide', 1, 'doing', '2026-11-26')").run(projectId).lastInsertRowid);
    db.raw.prepare('INSERT INTO task_assignees (task_id, member_id) VALUES (?, 2)').run(taskId);
    db.raw.exec("INSERT INTO notifications (member_id, kind, title, body, requires_ack) VALUES (2, 'ANNOUNCEMENT', 'Quy chế', '', 1)");
    return { env, db, taskId };
  }
  const me = (id: string, over: Partial<Me> = {}) => ({ memberId: id, fullName: 'x', status: 'active', active: true, roles: [], permissions: [], bankCode: '', bankNumber: '', bankOwner: '', ...over }) as unknown as Me;

  it('a member who owes two people, has a late task, an announcement to confirm and no bank account', async () => {
    const { env } = setup();
    const list = await getMyActions(env, me('2'), Date.parse('2026-11-27T03:00:00Z'));
    // Chi's khoản is due today (opened 25/11, two days), so it comes before the announcement, which has no date.
    expect(list.map((a) => a.kind)).toEqual(['pay', 'task', 'pay', 'ack', 'bank']);
    expect(list[0]!.title).toBe('Chuyển 100.000 đ cho An');
    expect(list.find((a) => a.kind === 'task')!.detail).toBe('Workshop. Quá hạn từ 26/11.');
  });

  it('includes returned tasks without a deadline and campaigns waiting for authorized reviewers', async () => {
    const { env, db, taskId } = setup();
    db.raw.prepare("UPDATE tasks SET due_date = NULL WHERE id = ?").run(taskId);
    db.raw.prepare("INSERT INTO task_activity (task_id, member_id, kind, from_status, to_status) VALUES (?, 1, 'status', 'review', 'doing')").run(taskId);
    db.raw.exec("INSERT INTO mail_campaigns (name, created_by, approval_state) VALUES ('Mời họp', 1, 'requested')");
    const date = Date.parse('2026-11-27T03:00:00Z');
    const actions = await getMyActions(env, me('2'), date);
    expect(actions.find((item) => item.kind === 'task')).toMatchObject({ title: 'Sửa lại việc bị trả: Chuẩn bị slide', due: null, urgency: 2 });
    expect(actions.some((item) => item.kind === 'mail-approval')).toBe(false);
    const manager = await getMyActions(env, me('2', { permissions: ['mail.campaigns', 'mail.approve'] }), date);
    expect(manager.find((item) => item.kind === 'mail-approval')).toMatchObject({ link: '/mail?status=approval' });
  });

  it('a payer sees who reported paying them; a share already reported is no longer owed; nobody sees another member\'s', async () => {
    const { env } = setup();
    const chi = await getMyActions(env, me('3', { bankCode: 'TCB', bankNumber: '19030003', bankOwner: 'CHI' }), Date.parse('2026-11-27T03:00:00Z'));
    expect(chi.map((a) => [a.id, a.title])).toEqual([['confirm', '1 người báo đã chuyển tiền cho bạn']]);
    const an = await getMyActions(env, me('1', { bankCode: 'TCB', bankNumber: '19030001', bankOwner: 'AN' }), Date.parse('2026-11-27T03:00:00Z'));
    expect(an).toEqual([]);
  });
});
