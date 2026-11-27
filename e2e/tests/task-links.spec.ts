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
