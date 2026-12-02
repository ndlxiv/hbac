import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { call, callAs, person, signInAs, sql, type Person } from '../support/harness';

let participant: Person;
let outsider: Person;
let alumni: Person;
const title = 'Dự án thử Trang chủ';
const work = 'Việc riêng trong dòng hoạt động';
const secret = 'Tài liệu giới hạn dòng hoạt động';

test.beforeAll(async () => {
  participant = await person('home-participant@e2e.test', 'Người tham gia Trang chủ');
  outsider = await person('home-outsider@e2e.test', 'Người ngoài dự án');
  alumni = await person('home-alumni@e2e.test', 'Cựu thành viên Trang chủ');
  sql(`UPDATE members SET status = 'alumni' WHERE id = ${alumni.id}`);
  const project = await call<{ id: number }>('POST', '/projects', { data: {
    name: title, description: '', kind: 'event', startsOn: null, endsOn: null, members: [{ memberId: participant.id, role: 'manager' }],
  } });
  expect(project.ok, project.error).toBe(true);
  const task = await call<{ task: { id: number } }>('POST', `/projects/${project.data.id}/tasks`, { data: {
    title: work, description: '', assigneeIds: [participant.id], dueDate: null, priority: 'normal', links: [],
  } });
  expect(task.ok, task.error).toBe(true);
  const comment = await callAs(participant, 'POST', `/tasks/${task.data.task.id}/comments`, { body: 'Có cập nhật mới' });
  expect(comment.ok, comment.error).toBe(true);
  const [admin] = sql<{ id: number }>('SELECT id FROM roles WHERE is_system = 1');
  const doc = await call('POST', '/docs', { data: {
    title: secret, category: 'guide', summary: '', body: 'Nội dung giới hạn', links: [], readerRoleIds: [admin!.id], editorRoleIds: [],
  } });
  expect(doc.ok, doc.error).toBe(true);
});

test('only the intended member sees project activity and progress', async () => {
  const [mine, outside, former, admin] = await Promise.all([
    callAs<Array<{ name: string; total: number; done: number; remaining: number }>>(participant, 'GET', '/me/home/projects'),
    callAs<{ items: Array<{ title: string }> }>(outsider, 'GET', '/me/home/activity'),
    callAs<{ items: unknown[] }>(alumni, 'GET', '/me/home/activity'),
    call<{ items: Array<{ title: string }> }>('GET', '/me/home/activity'),
  ]);
  for (const response of [mine, outside, former, admin]) expect(response.ok, response.error).toBe(true);
  expect(mine.data).toContainEqual(expect.objectContaining({ name: title, total: 1, done: 0, remaining: 1 }));
  expect(outside.data.items.map((item) => item.title)).not.toContain(work);
  expect(outside.data.items.map((item) => item.title)).not.toContain(secret);
  expect(admin.data.items.map((item) => item.title)).toContain(secret);
  expect(former.data.items).toEqual([]);
});

for (const [width, theme] of [[390, 'dark'], [1280, 'light']] as const) {
  test(`member home opens authorized activity at ${width}px, ${theme}`, async ({ page }) => {
    await page.addInitScript((mode) => { if (window === window.top) localStorage.setItem('hbac-theme', mode); }, theme);
    await page.setViewportSize({ width, height: 840 });
    await signInAs(page, participant);
    await page.goto('/home');
    await expect(page.getByRole('heading', { name: 'Trang chủ', exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Tuần này' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Dự án của bạn' }).getByText(title)).toBeVisible();
    const activity = page.getByRole('region', { name: 'Hoạt động' });
    await expect(activity.getByText(work)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const axe = await new AxeBuilder({ page }).include('[data-testid="member-home"]').analyze();
    expect(axe.violations.map(({ id }) => id)).toEqual([]);
    await activity.getByRole('link', { name: new RegExp(work) }).click();
    await expect(page).toHaveURL(/\/tasks\?task=/);
  });
}

test('alumni can still reach payments through the old action link', async ({ page }) => {
  await signInAs(page, alumni);
  await page.goto('/home');
  await expect(page.getByTestId('alumni-banner')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Tuần này' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Dự án của bạn' })).toHaveCount(0);
  await page.goto('/home?focus=payments');
  await expect(page).toHaveURL(/\/bills\?payment=1/);
  await expect(page.getByRole('heading', { name: 'Thanh toán của tôi' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Chưa xong' })).toHaveAttribute('aria-pressed', 'true');
});
