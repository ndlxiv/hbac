import { expect, test } from '@playwright/test';
import { call, signIn, sql } from '../support/harness';

// Plan DI D (30/11/2026): an event is made with a project that exists, or with a new one, and each page links to the other.

const tag = Date.now();
const fill = async (page: import('@playwright/test').Page, title: string) => {
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Tên sự kiện').fill(title);
  // These linking tests share a database with the portal tests. Keep the events outside the upcoming window.
  const futureDay = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  await dialog.getByLabel('Bắt đầu (giờ VN)').fill(`${futureDay}T08:00`);
  return dialog;
};

test('an event made with an existing project, and the link both ways', async ({ page }) => {
  const name = `Dự án có sẵn ${tag}`;
  const made = await call<{ id: number; publicId: string }>('POST', '/projects', { data: { name, description: '', kind: 'event', startsOn: null, endsOn: null, members: [{ memberId: '1', role: 'manager' }] } });
  expect(made.ok, made.error).toBe(true);
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  await page.goto('/events');
  await page.getByRole('button', { name: 'Tạo sự kiện' }).first().click();
  const dialog = await fill(page, `Sự kiện gắn ${tag}`);
  await dialog.getByRole('radio', { name: 'Gắn dự án có sẵn' }).click();
  await dialog.getByLabel('Dự án để gắn').selectOption({ label: name });
  await dialog.getByRole('button', { name: 'Tạo', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => sql(`SELECT 1 FROM projects WHERE id = ${made.data.id} AND event_id IS NOT NULL`).length).toBe(1);

  // The event's page links to the board, and the board back to the event.
  await page.getByText(`Sự kiện gắn ${tag}`).first().click();
  const board = page.getByRole('link', { name: new RegExp(`Bảng việc: ${name}`) });
  await expect(board).toBeVisible();
  await board.click();
  await expect(page).toHaveURL(/\/tasks\?project=/);
  await expect(page.getByRole('link', { name: `Sự kiện: Sự kiện gắn ${tag}` })).toBeVisible();

  // Taken: the project is no longer offered to another event.
  const second = await call('POST', '/events', { data: { title: `Khác ${tag}`, kind: 'event', location: '', startsAt: '2030-05-01T08:00', lateMinutes: 15, audience: { kind: 'all' }, project: { mode: 'link', projectId: made.data.id } } });
  expect(second.ok).toBe(false);
  expect(second.error).toContain('đã gắn với sự kiện khác');
});

test('an event made with a new project, seen on the board', async ({ page }) => {
  const title = `Sự kiện kèm dự án ${tag}`;
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  await page.goto('/events');
  await page.getByRole('button', { name: 'Tạo sự kiện' }).first().click();
  const dialog = await fill(page, title);
  await dialog.getByRole('radio', { name: 'Tạo dự án mới' }).click();
  await dialog.getByRole('button', { name: 'Tạo', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => sql(`SELECT 1 FROM projects p JOIN events e ON e.id = p.event_id WHERE p.name = '${title}'`).length).toBe(1);
  const [row] = sql<{ public_id: string }>(`SELECT public_id FROM projects WHERE name = '${title}'`);
  await page.goto(`/tasks?project=${row!.public_id}`);
  await expect(page.getByRole('link', { name: `Sự kiện: ${title}` })).toBeVisible();
  expect(sql(`SELECT 1 FROM tasks WHERE project_id = (SELECT id FROM projects WHERE name = '${title}')`)).toHaveLength(0);
});
