import { expect, test } from '@playwright/test';
import { call, person, setConfig, signIn, sql, tick, until } from '../support/harness';

// A task's deadline may carry a time; one with a time is reminded a fixed time before it (1 hour by default), once.

const VN_OFFSET_MS = 7 * 3600_000;
const vn = (ms: number) => new Date(ms + VN_OFFSET_MS).toISOString();

test.afterAll(() => {
  sql("DELETE FROM system_config WHERE key IN ('TASK_REMINDER_ENABLED', 'TASK_REMINDER_OFFSETS')");
});

async function makeTask(dueDate: string | null, dueTime: string | null, assigneeId: string) {
  const project = await call<{ id: number }>('POST', '/projects', { data: { name: `Giờ hạn ${Date.now()}`, description: '', kind: 'event', startsOn: null, endsOn: null, members: [{ memberId: assigneeId, role: 'member' }] } });
  expect(project.ok, project.error).toBe(true);
  const t = await call<{ task: { id: number; publicId: string; dueTime: string | null } }>('POST', `/projects/${project.data.id}/tasks`, {
    data: { title: 'Việc có giờ', description: '', assigneeIds: [assigneeId], dueDate, dueTime, priority: 'normal', links: [] },
  });
  expect(t.ok, t.error).toBe(true);
  return t.data.task;
}

test('a time is kept with the day, dropped without one, and refused when it is not a time', async () => {
  const a = await person('duetime-a@e2e.test', 'Người Giờ Hạn');
  const day = vn(Date.now() + 3 * 86_400_000).slice(0, 10);
  expect((await makeTask(day, '18:30', String(a.id))).dueTime).toBe('18:30');
  expect((await makeTask(null, '18:30', String(a.id))).dueTime).toBeNull();
  const project = await call<{ id: number }>('POST', '/projects', { data: { name: `Giờ sai ${Date.now()}`, description: '', kind: 'event', startsOn: null, endsOn: null, members: [] } });
  const bad = await call('POST', `/projects/${project.data.id}/tasks`, { data: { title: 'x', description: '', assigneeIds: [], dueDate: day, dueTime: '25:99', priority: 'normal', links: [] } });
  expect(bad.ok).toBe(false);
});

test('the minute job reminds the assignee an hour before, once', async () => {
  const a = await person('duetime-b@e2e.test', 'Người Nhắc Việc');
  const at = vn(Date.now() + 40 * 60_000);
  const task = await makeTask(at.slice(0, 10), at.slice(11, 16), String(a.id));
  setConfig('TASK_REMINDER_ENABLED', 'true');
  setConfig('TASK_REMINDER_OFFSETS', '60');
  await tick();
  const count = () => sql<{ n: number }>(`SELECT COUNT(*) AS n FROM notifications WHERE kind = 'TASK_DUE' AND member_id = ${a.id} AND link LIKE '%${task.publicId}'`)[0]!.n;
  await until('the reminder is written', async () => count() === 1);
  await tick();
  expect(count()).toBe(1);
});

test('the editor offers a time next to the day, the board keeps it', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  const me = await person('duetime-c@e2e.test', 'Người Sửa Giờ');
  const day = vn(Date.now() + 5 * 86_400_000).slice(0, 10);
  const task = await makeTask(day, '09:15', String(me.id));
  await page.goto(`/tasks?task=${task.publicId}`);
  await expect(page.getByRole('dialog').getByTestId('task-due')).toContainText('09:15');
});
