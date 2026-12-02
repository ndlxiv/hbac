import { expect, test } from '@playwright/test';
import { call, person, signIn, signInAs, sql, until } from '../support/harness';

// Plan CL 3, part 4: the club chooses which notifications also go by mail, each member turns groups off for themselves.

test.afterAll(() => {
  sql("DELETE FROM system_config WHERE key = 'MAIL_NOTIFY_KINDS'");
});

test('an administrator turns a kind off and on in Cài đặt, Thông báo tự động; each switch is saved as pressed', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/home?settings=automation');
  const panel = page.getByTestId('mail-kinds');
  await expect(panel.getByTestId('mail-kinds-default')).toBeDisabled();
  const due = panel.getByRole('switch', { name: 'Gửi kèm mail: Được giao việc' });
  await expect(due).toHaveAttribute('aria-checked', 'true');
  // A reminder's mail switch is on the reminder's row, never in this list too.
  await expect(panel.getByRole('switch', { name: /Việc sắp đến hạn|Nhắc trước sự kiện/ })).toHaveCount(0);
  await expect(page.getByTestId('job-tasks').getByRole('switch', { name: 'Gửi kèm mail: Nhắc hạn công việc' })).toHaveAttribute('aria-checked', 'true');
  await due.click();
  await expect(page.getByText('Đã tắt mail: Được giao việc')).toBeVisible();
  await until('the kind is saved', async () => !String(sql<{ value: string }>("SELECT value FROM system_config WHERE key = 'MAIL_NOTIFY_KINDS'")[0]?.value ?? 'TASK_ASSIGNED').split(',').includes('TASK_ASSIGNED'));
  const stored = sql<{ value: string }>("SELECT value FROM system_config WHERE key = 'MAIL_NOTIFY_KINDS'")[0]!.value;
  expect(stored.split(',')).toContain('BILL_PENDING_APPROVAL');
  await page.reload();
  await expect(page.getByTestId('mail-kinds').getByRole('switch', { name: 'Gửi kèm mail: Được giao việc' })).toHaveAttribute('aria-checked', 'false');
  await page.getByTestId('mail-kinds-default').click();
  await expect(page.getByTestId('mail-kinds-default')).toHaveText('Đang dùng');
  await expect(page.getByTestId('mail-kinds').getByRole('switch', { name: 'Gửi kèm mail: Được giao việc' })).toHaveAttribute('aria-checked', 'true');
});

test('a member turns the mail of a group off in Cài đặt, Thông báo qua mail, on a phone too', async ({ page }) => {
  const me = await person('mail-prefs@e2e.test', 'Người Tắt Mail');
  await signInAs(page, me);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/home?settings=notifications');
  const tasks = page.getByRole('switch', { name: 'Mail Công việc' });
  await expect(tasks).toHaveAttribute('aria-checked', 'true');
  await tasks.click();
  await expect(page.getByText('Đã tắt mail Công việc')).toBeVisible();
  await expect(tasks).toHaveAttribute('aria-checked', 'false');
  expect(sql<{ mail_off: string }>(`SELECT mail_off FROM members WHERE id = ${me.id}`)[0]!.mail_off).toBe('tasks');
  expect((await call('GET', '/me/mail-prefs')).data).toEqual({ off: [] });
});

test('assigning a task puts exactly one copy of its notification in the outbox', async () => {
  const member = await person('assigned-cl@e2e.test', 'Người Được Giao');
  const project = await call<{ id: number }>('POST', '/projects', {
    data: { name: 'Dự án mail CL', description: '', kind: 'event', startsOn: null, endsOn: null, members: [{ memberId: member.id, role: 'member' }] },
  });
  expect(project.ok, project.error).toBe(true);
  const task = await call('POST', `/projects/${project.data.id}/tasks`, {
    data: { title: 'Giao việc gửi mail', description: '', priority: 'normal', links: [], dueDate: null, assigneeIds: [member.id] },
  });
  expect(task.ok, task.error).toBe(true);
  const queued = () => sql<{ id: number }>(`SELECT o.id FROM mail_outbox o
    JOIN notifications n ON n.id = o.ref_id AND o.kind = 'notification'
    WHERE n.member_id = ${member.id} AND n.kind = 'TASK_ASSIGNED' AND o.member_id = ${member.id}`);
  await until('có đúng một thư giao việc', async () => queued().length === 1);
  expect(queued()).toHaveLength(1);
});
