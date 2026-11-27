import { expect, test } from '@playwright/test';
import { call, person, signIn, signInAs, sql, until } from '../support/harness';

// Plan CL 3, part 4: the club chooses which notifications also go by mail, each member turns groups off for themselves.

test.afterAll(() => {
  sql("DELETE FROM system_config WHERE key = 'MAIL_NOTIFY_KINDS'");
});

test('an administrator turns a kind off and on in Thông báo, Tự động; it is saved', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/notifications?tab=auto');
  const panel = page.getByTestId('mail-kinds');
  await expect(panel.getByRole('button', { name: 'Đang dùng mặc định' })).toBeDisabled();
  const due = panel.getByRole('checkbox', { name: 'Việc sắp đến hạn' });
  await expect(due).toBeChecked();
  await due.uncheck();
  await panel.getByTestId('mail-kinds-save').click();
  await expect(page.getByText(/Đã lưu: \d+ loại thông báo gửi kèm mail/)).toBeVisible();
  const stored = sql<{ value: string }>("SELECT value FROM system_config WHERE key = 'MAIL_NOTIFY_KINDS'")[0]!.value;
  expect(stored.split(',')).not.toContain('TASK_DUE');
  expect(stored.split(',')).toContain('BILL_PENDING_APPROVAL');
  await page.reload();
  await expect(page.getByTestId('mail-kinds').getByRole('checkbox', { name: 'Việc sắp đến hạn' })).not.toBeChecked();
  await page.getByTestId('mail-kinds').getByRole('button', { name: 'Về mặc định' }).click();
  await page.getByTestId('mail-kinds-save').click();
  await expect(page.getByTestId('mail-kinds').getByRole('button', { name: 'Đang dùng mặc định' })).toBeVisible();
});

test('a member turns the mail of a group off in Cài đặt, Thông báo qua mail, on a phone too', async ({ page }) => {
  const me = await person('mail-prefs@e2e.test', 'Người Tắt Mail');
  await signInAs(page, me);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/portal?settings=notifications');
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
