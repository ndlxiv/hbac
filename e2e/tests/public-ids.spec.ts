import { expect, test } from '@playwright/test';
import { call, signIn } from '../support/harness';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test('new event URLs use UUIDs and old numeric links redirect', async ({ page }) => {
  const made = await call<{ id: number; publicId: string }>('POST', '/events', {
    data: { title: 'Họp public ID', kind: 'meeting', location: '', startsAt: '2031-01-01T19:00', lateMinutes: 15, audience: { kind: 'all' } },
  });
  expect(made.ok).toBe(true);
  expect(made.data.publicId).toMatch(UUID_V4);
  await page.goto(`/events/${made.data.id}`);
  await expect(page).toHaveURL(new RegExp(`/events/${made.data.publicId}$`));
  await expect(page.getByText('Họp public ID').first()).toBeVisible();
});

test('bill deep links use UUIDs and still accept old numeric links', async ({ page }) => {
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  const made = await call<{ billId: number }>('POST', '/bills', {
    data: { kind: 'split', description: 'Khoản public ID', totalAmount: 100_000, date: today, paidByMemberId: '1', selectedMembers: ['1'], splitType: 1, sendEmail: false, customAmounts: {} },
  });
  expect(made.ok).toBe(true);
  const id = made.data.billId;
  const link = await call<{ id: number; publicId: string }>('GET', `/links/bills/${id}`);
  expect(link.ok).toBe(true);
  expect(link.data.publicId).toMatch(UUID_V4);
  await page.goto(`/bills?bill=${id}`);
  await expect(page).toHaveURL(new RegExp(`\\?bill=${link.data.publicId}$`));
  await expect(page.getByRole('dialog', { name: `Khoản #${id}` })).toBeVisible();
});

test('project and task links use UUIDs while old links remain usable', async ({ page }) => {
  const project = await call<{ id: number; publicId: string }>('POST', '/projects', {
    data: { name: 'Dự án public ID', description: '', kind: 'event', startsOn: null, endsOn: null, members: [] },
  });
  expect(project.ok).toBe(true);
  expect(project.data.publicId).toMatch(UUID_V4);
  const task = await call<{ task: { id: number; publicId: string } }>('POST', `/projects/${project.data.id}/tasks`, {
    data: { title: 'Việc public ID', description: '', assigneeIds: ['1'], dueDate: null, priority: 'normal', links: [] },
  });
  expect(task.ok).toBe(true);
  expect(task.data.task.publicId).toMatch(UUID_V4);
  await page.goto(`/tasks?project=${project.data.id}&task=${task.data.task.id}`);
  await expect(page).toHaveURL(new RegExp(`project=${project.data.publicId}&task=${task.data.task.publicId}`));
  await expect(page.getByRole('dialog', { name: /Việc public ID/ })).toBeVisible();
});
