import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { call, callAs, person, signIn, signInAs, sql, type Person } from '../support/harness';

// Plan DE (29/11/2026): a task nobody has yet, taken with Nhận việc (A); a comment its writer edits within five
// minutes and deletes at any time, seen at once on another screen (B); Thu/Chi's pills never hidden (C).

let x: Person;
let projectId: number;
test.beforeAll(async () => {
  x = await person('nhan-viec-de@e2e.test', 'Người Nhận Việc DE');
  const p = await call<{ id: number }>('POST', '/projects', { data: { name: `Dự án DE ${Date.now()}`, description: '', kind: 'event', startsOn: null, endsOn: null, members: [{ memberId: '1', role: 'manager' }, { memberId: x.id, role: 'member' }] } });
  expect(p.ok, p.error).toBe(true);
  projectId = p.data.id;
});

const newTask = async (title: string, assigneeIds: string[] = []) => {
  const r = await call<{ task: { id: number } }>('POST', `/projects/${projectId}/tasks`, { data: { title, description: '', assigneeIds, dueDate: null, priority: 'normal', links: [] } });
  expect(r.ok, r.error).toBe(true);
  return r.data.task.id;
};
const openTask = async (page: Page, id: number) => {
  await page.goto(`/tasks?project=${projectId}&task=${id}`);
  const dialog = page.getByTestId('task-dialog');
  await expect(dialog).toBeVisible();
  return dialog;
};

test('A: a task made for nobody reads Chưa giao, and someone in the project takes it', async ({ page }) => {
  const id = await newTask('Việc chưa giao DE');
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAs(page, x);
  const dialog = await openTask(page, id);
  await expect(dialog.getByTestId('task-unassigned')).toBeVisible();
  await dialog.getByTestId('task-claim').click();
  await expect(dialog.getByTestId('task-unassigned')).toHaveCount(0);
  await expect(dialog).toContainText('Người Nhận Việc DE');
  await expect(dialog.getByTestId('task-claim')).toHaveCount(0);
  // Taken: nobody else takes it, and its creator was told.
  const again = await call('POST', `/tasks/${id}/claim`);
  expect(again.ok).toBe(false);
  expect(again.error).toContain('đã có người');
  await expect.poll(() => sql(`SELECT 1 FROM notifications WHERE member_id = 1 AND title LIKE '%nhận việc: Việc chưa giao DE%'`).length).toBe(1);
});

test('B: the writer edits within five minutes and deletes; another screen sees both; nobody else may', async ({ page, browser }) => {
  const id = await newTask('Việc bình luận DE', [x.id]);
  const sent = await callAs<{ activity: { id: number } }>(x, 'POST', `/tasks/${id}/comments`, { body: 'Bình luận gốc DE' });
  expect(sent.ok, sent.error).toBe(true);
  const commentId = sent.data.activity.id;

  // The administrator watches on another screen.
  const other = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const watch = await other.newPage();
  await signIn(watch);
  const watching = await openTask(watch, id);
  await expect(watching).toContainText('Bình luận gốc DE');
  // Not the writer: no ⋯ on it, and the server says no.
  await expect(watching.getByRole('button', { name: 'Thao tác với bình luận' })).toHaveCount(0);
  expect((await call('PATCH', `/tasks/${id}/comments/${commentId}`, { body: 'không phải của tôi' })).ok).toBe(false);
  expect((await call('DELETE', `/tasks/${id}/comments/${commentId}`)).ok).toBe(false);

  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAs(page, x);
  const dialog = await openTask(page, id);
  await dialog.getByRole('button', { name: 'Thao tác với bình luận' }).click();
  await page.getByRole('menuitem', { name: /Sửa/ }).click();
  const box = dialog.getByLabel('Sửa bình luận');
  await box.fill('Bình luận đã sửa DE');
  await box.press('Enter');
  await expect(dialog.getByTestId('comment-edited')).toBeVisible();
  await expect(dialog).toContainText('Bình luận đã sửa DE');
  // The other screen, at once.
  await expect(watching).toContainText('Bình luận đã sửa DE');
  await expect(watching.getByTestId('comment-edited')).toBeVisible();
  const axe = await new AxeBuilder({ page }).include('[data-testid="task-dialog"]').analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  // Six minutes on: Sửa is gone from the menu and the server refuses; Xoá stays.
  sql(`UPDATE task_activity SET created_at = datetime(created_at, '-6 minutes') WHERE id = ${commentId}`);
  expect((await callAs(x, 'PATCH', `/tasks/${id}/comments/${commentId}`, { body: 'quá giờ' })).error).toContain('5 phút');
  await page.reload();
  const later = page.getByTestId('task-dialog');
  await later.getByRole('button', { name: 'Thao tác với bình luận' }).click();
  await expect(page.getByRole('menuitem', { name: /Sửa/ })).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'Xoá' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Xoá' }).click();
  await expect(later).not.toContainText('Bình luận đã sửa DE');
  await expect(watching).not.toContainText('Bình luận đã sửa DE');
  expect(sql<{ n: number }>(`SELECT comment_count AS n FROM tasks WHERE id = ${id}`)[0]!.n).toBe(0);
  await other.close();
});

test('B: on a phone the comment menu is a sheet and Esc in the edit keeps the dialog', async ({ browser }) => {
  const id = await newTask('Việc bình luận điện thoại DE', [x.id]);
  expect((await callAs(x, 'POST', `/tasks/${id}/comments`, { body: 'Trên điện thoại DE' })).ok).toBe(true);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await signInAs(page, x);
  const dialog = await openTask(page, id);
  await dialog.getByRole('tab', { name: /Hoạt động/ }).click().catch(() => {});
  await dialog.getByRole('button', { name: 'Thao tác với bình luận' }).click();
  await page.getByTestId('bottom-sheet').getByRole('button', { name: /Sửa/ }).click();
  const box = page.getByLabel('Sửa bình luận');
  await expect(box).toBeVisible();
  await box.press('Escape');
  await expect(box).toHaveCount(0);
  await expect(page.getByTestId('task-dialog')).toBeVisible();
  await ctx.close();
});

for (const width of [1280, 1536, 1920]) {
  test(`C: Thu/Chi's status views and filter do not overlap search, ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    // A khoản of the administrator's, so Thu/Chi opens on its list rather than the form.
    if (sql("SELECT 1 FROM bills WHERE created_by = 1 AND description = 'Khoản lọc DE'").length === 0) {
      const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
      expect((await call('POST', '/bills', { data: { kind: 'split', description: 'Khoản lọc DE', totalAmount: 50000, date: today, paidByMemberId: '1', selectedMembers: ['1'], splitType: 1, sendEmail: false, customAmounts: {}, allowDuplicate: true } })).ok).toBe(true);
    }
    await signIn(page);
    await page.goto('/bills');
    const views = page.getByRole('group', { name: 'Nhóm trạng thái' }).getByRole('button');
    const filter = page.getByRole('button', { name: 'Lọc khoản thu chi' });
    const searchbox = page.getByRole('searchbox', { name: 'Tìm trong các khoản của tôi' });
    await expect(views.first()).toBeVisible();
    await expect(filter).toBeVisible();
    await expect(searchbox).toBeVisible();
    const search = (await searchbox.boundingBox())!;
    for (const b of [...await views.all(), filter]) {
      const r = (await b.boundingBox())!;
      const overlaps = r.x < search.x + search.width && r.x + r.width > search.x && r.y < search.y + search.height && r.y + r.height > search.y;
      expect(overlaps, (await b.textContent()) ?? "").toBe(false);
      expect(r.x + r.width).toBeLessThanOrEqual(width);
    }
  });
}
