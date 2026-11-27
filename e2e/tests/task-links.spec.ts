import { expect, test, type Page } from '@playwright/test';
import { call, signIn, sql } from '../support/harness';

// Plan CK: a task or project the board already holds opens from its link at once, with no request to
// /api/links (as Plan AK opened a card at once before UUIDs); only a task held nowhere is asked of the server.

async function makeProject(name: string, tasks: string[]) {
  const project = await call<{ id: number; publicId: string }>('POST', '/projects', {
    data: { name, description: '', kind: 'event', startsOn: null, endsOn: null, members: [] },
  });
  expect(project.ok, project.error).toBe(true);
  const made: Array<{ id: number; publicId: string; title: string }> = [];
  for (const title of tasks) {
    const t = await call<{ task: { id: number; publicId: string } }>('POST', `/projects/${project.data.id}/tasks`, {
      data: { title, description: '', assigneeIds: ['1'], dueDate: null, priority: 'normal', links: [] },
    });
    expect(t.ok, t.error).toBe(true);
    made.push({ ...t.data.task, title });
  }
  return { ...project.data, tasks: made };
}

/** Every request the page makes to the link resolver from now on. */
function watchLinks(page: Page): string[] {
  const seen: string[] = [];
  page.on('request', (r) => {
    if (new URL(r.url()).pathname.startsWith('/api/links/')) seen.push(r.url());
  });
  return seen;
}

/** Waits until the board is kept on this device (useKeepTasks writes it a second after a change). */
async function boardKept(page: Page) {
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('hbac-tasks:')))).toBe(true);
}

test.beforeEach(async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
});

test('a card clicked on the board and a project picked open at once, with no request to the resolver', async ({ page }) => {
  const one = await makeProject('Dự án link CK một', ['Việc bấm thẻ CK']);
  const two = await makeProject('Dự án link CK hai', ['Việc dự án hai CK']);
  const links = watchLinks(page);

  await page.goto(`/tasks?project=${one.publicId}`);
  const card = page.getByTestId('task-card').filter({ hasText: 'Việc bấm thẻ CK' });
  await card.click();
  await expect(page.getByRole('dialog', { name: 'Việc bấm thẻ CK' })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`task=${one.tasks[0]!.publicId}`));
  await page.getByRole('dialog', { name: 'Việc bấm thẻ CK' }).getByRole('button', { name: 'Đóng' }).first().click();
  await expect(page).not.toHaveURL(/task=/);

  await page.getByTestId('project-picker').click();
  await page.getByRole('option', { name: /Dự án link CK hai/ }).click();
  await expect(page).toHaveURL(new RegExp(`project=${two.publicId}`));
  await expect(page.getByTestId('task-card').filter({ hasText: 'Việc dự án hai CK' })).toBeVisible();

  expect(links).toEqual([]);
});

test('old numeric links and a UUID in capitals take the canonical address from the kept board, with no request', async ({ page }) => {
  const p = await makeProject('Dự án link số CK', ['Việc link số CK']);
  const task = p.tasks[0]!;
  await page.goto('/tasks');
  await expect(page.getByTestId('task-card').first()).toBeVisible();
  await boardKept(page);
  const links = watchLinks(page);

  await page.goto(`/tasks?project=${p.id}&task=${task.id}`);
  await expect(page).toHaveURL(new RegExp(`project=${p.publicId}&task=${task.publicId}$`));
  await expect(page.getByRole('dialog', { name: 'Việc link số CK' })).toBeVisible();

  await page.goto(`/tasks?task=${task.publicId.toUpperCase()}`);
  await expect(page).toHaveURL(new RegExp(`task=${task.publicId}$`));
  await expect(page.getByRole('dialog', { name: 'Việc link số CK' })).toBeVisible();

  expect(links).toEqual([]);
});

test('a task held nowhere (finished long ago, off the board) is asked of the server and opens', async ({ page }) => {
  const p = await makeProject('Dự án việc cũ CK', ['Việc xong lâu rồi CK']);
  const task = p.tasks[0]!;
  sql(`UPDATE tasks SET status = 'done', done_at = datetime('now', '+7 hours', '-90 days') WHERE id = ${task.id}`);
  const links = watchLinks(page);

  await page.goto(`/tasks?task=${task.id}`);
  await expect(page).toHaveURL(new RegExp(`task=${task.publicId}$`));
  await expect(page.getByRole('dialog', { name: 'Việc xong lâu rồi CK' })).toBeVisible();
  expect(links.length).toBeGreaterThan(0);
});

test('a project link to nothing on the board shows Việc của tôi, as before UUIDs', async ({ page }) => {
  const links = watchLinks(page);
  for (const ref of ['999999', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d', 'khong-phai-ma']) {
    await page.goto(`/tasks?project=${ref}`);
    await expect(page.getByTestId('project-picker')).toContainText('Việc của tôi');
  }
  expect(links).toEqual([]);
});

async function expectTaskGone(page: Page, address: string) {
  await page.goto(address);
  const dialog = page.getByRole('dialog', { name: 'Công việc' });
  await expect(dialog.getByText('Không tìm thấy việc. Có thể việc đã bị xoá.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Đóng' }).click();
  await expect(dialog).toBeHidden();
  await expect(page).not.toHaveURL(/task=/);
}

test('a link to a deleted task, by UUID or old number, opens the dialog and says it is gone', async ({ page }) => {
  const p = await makeProject('Dự án việc xoá CK', ['Việc sẽ xoá CK']);
  const task = p.tasks[0]!;
  const removed = await call('DELETE', `/tasks/${task.id}`);
  expect(removed.ok, removed.error).toBe(true);
  const r = await call('GET', `/links/tasks/${task.publicId}`);
  expect([r.http, r.error]).toEqual([404, 'LINK_NOT_FOUND']);

  await expectTaskGone(page, `/tasks?task=${task.publicId}`);
  await expectTaskGone(page, `/tasks?task=${task.id}`);
  await expectTaskGone(page, `/tasks?project=${p.publicId}&task=${task.publicId}`);
  // The project in the same link still shows, only the task is gone.
  await page.goto(`/tasks?project=${p.publicId}&task=${task.publicId}`);
  await expect(page.getByTestId('project-picker')).toContainText('Dự án việc xoá CK');
});

test('a task link that is no id at all says it is gone, on a phone too', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expectTaskGone(page, '/tasks?task=khong-phai-ma');
  await expectTaskGone(page, '/tasks?task=999999');
});

test('a task link that fails to resolve says so and opens on Thử lại', async ({ page }) => {
  const p = await makeProject('Dự án link lỗi mạng CK', ['Việc link lỗi mạng CK']);
  const task = p.tasks[0]!;
  // Off the board, so the page has to ask the server.
  sql(`UPDATE tasks SET status = 'done', done_at = datetime('now', '+7 hours', '-90 days') WHERE id = ${task.id}`);
  let left = 2;
  await page.route('**/api/links/tasks/**', (route) => {
    if (left <= 0) return route.continue();
    left -= 1;
    return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ success: false, error: 'Máy chủ đang bận.' }) });
  });
  await page.goto(`/tasks?task=${task.publicId}`);
  const failed = page.getByTestId('task-link-failed');
  await expect(failed).toContainText('Máy chủ đang bận.');
  await expect(page.getByText('Không tìm thấy việc')).toHaveCount(0);
  await failed.getByRole('button', { name: 'Thử lại' }).click();
  await expect(page.getByRole('dialog', { name: 'Việc link lỗi mạng CK' })).toBeVisible();
});
