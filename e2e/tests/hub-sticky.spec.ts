import { expect, test, type Page } from '@playwright/test';
import { call, makeCampaign, people, signIn, sql } from '../support/harness';

// What stands still while a long list scrolls (28/11/2026): in the hubs (Tài liệu, Bài viết, Gửi mail) the search bar
// at the top of the main area, the list's head right under it, and the column of groups; Thông báo's list head too.
// Gửi mail is as wide as Tài liệu (Plan CR) and a press on a campaign's row opens it.

test.beforeAll(async () => {
  if (sql("SELECT 1 FROM posts WHERE slug LIKE 'cuon-%'").length > 0) return;
  for (let i = 0; i < 24; i++) {
    const p = await call<{ id: number }>('POST', '/posts', { data: { title: `Bài cuộn ${i}`, slug: `cuon-${i}-${Date.now()}`, excerpt: 'Tóm tắt', body: 'x', category: 'tin-tuc' } });
    await call('POST', `/posts/${p.data.id}/status`, { published: true });
    await call('POST', '/docs', { data: { title: `Tài liệu cuộn ${i}`, category: 'guide', summary: 'Tóm tắt', body: '## A\nx', links: [], pinned: false, editorRoleIds: [], readerRoleIds: [] } });
    await call('POST', '/announcements', { data: { title: `Thông báo cuộn ${i}`, body: 'x', audience: { kind: 'all' }, requireAck: false, sendEmail: false } });
  }
  for (let i = 0; i < 14; i++) await makeCampaign(`Đợt cuộn ${i}`, people(`cuon${i}`, 1));
});

/** Scrolls the main area down and tells where each part stands against the main area's top edge. */
async function after(page: Page, selectors: Record<string, string>): Promise<Record<string, number>> {
  await page.evaluate(() => document.querySelector('main')!.scrollBy(0, 900));
  await page.waitForTimeout(250);
  return page.evaluate((sel) => {
    const top = document.querySelector('main')!.getBoundingClientRect().top;
    return Object.fromEntries(Object.entries(sel).map(([k, s]) => [k, Math.round(document.querySelector(s)!.getBoundingClientRect().top - top)]));
  }, selectors);
}

for (const [width, height] of [[1440, 800], [390, 844]] as const) {
  test(`the hubs keep their bar, list head and groups in view, ${width}`, async ({ page }) => {
    await signIn(page);
    await page.setViewportSize({ width, height });
    for (const [url, list, hub] of [['/docs', '[data-testid="docs-list"]', '[data-testid="docs-page"]'], ['/posts', '[data-testid="posts-list"]', '[data-testid="posts-admin"]'], ['/mail', '[data-testid="campaign-list"]', '[data-testid="mail-page"]']] as const) {
      await page.goto(url);
      await expect(page.locator(list).locator('li').first()).toBeVisible();
      const at = await after(page, { bar: `${hub} .sticky.top-0.z-20`, head: `${hub} .sticky.z-10[class*="top-[4.25rem]"]`, ...(width >= 1024 ? { groups: `${hub} aside` } : {}) });
      expect(at.bar, `${url}: the search bar`).toBe(0);
      expect(Math.abs(at.head! - 68), `${url}: the list's head under the bar`).toBeLessThanOrEqual(1);
      if (width >= 1024) expect(at.groups, `${url}: the groups`).toBe(0);
    }
    // Thông báo is a hub too (Plan CU): its search bar on top, Hộp thư's head under it, its column of parts.
    await page.goto('/notifications');
    await expect(page.getByText('Thông báo cuộn 23')).toBeVisible();
    const hub = '[data-testid="notifications-page"]';
    const n = await after(page, { bar: `${hub} .sticky.top-0.z-20`, head: `${hub} .sticky.z-10[class*="top-[4.25rem]"]`, ...(width >= 1024 ? { groups: `${hub} aside` } : {}) });
    expect(n.bar, 'Thông báo: the search bar').toBe(0);
    expect(Math.abs(n.head! - 68), 'Thông báo: the list head under the bar').toBeLessThanOrEqual(1);
    if (width >= 1024) expect(n.groups, 'Thông báo: the parts').toBe(0);
  });
}

test('Thông báo is as wide as Tài liệu, filters by unread and searches without accents', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1920, height: 1000 });
  await page.goto('/docs');
  const docs = (await page.getByTestId('docs-page').boundingBox())!;
  await page.goto('/notifications');
  const hub = (await page.getByTestId('notifications-page').boundingBox())!;
  expect(Math.abs(hub.x - docs.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(hub.width - docs.width)).toBeLessThanOrEqual(1);
  await page.getByRole('navigation', { name: 'Lọc' }).getByRole('button', { name: /Chưa đọc/ }).click();
  await expect(page).toHaveURL(/filter=unread/);
  await page.getByRole('searchbox', { name: 'Tìm thông báo' }).fill('thong bao cuon 7');
  await expect(page.getByText('Thông báo cuộn 7', { exact: true })).toBeVisible();
  await expect(page.getByText('Thông báo cuộn 8', { exact: true })).toHaveCount(0);
});

test('Gửi mail is as wide as Tài liệu and a row opens its campaign', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1920, height: 1000 });
  await page.goto('/docs');
  const docs = (await page.getByTestId('docs-page').boundingBox())!;
  await page.goto('/mail');
  const mail = (await page.getByTestId('mail-page').boundingBox())!;
  expect(Math.abs(mail.x - docs.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(mail.width - docs.width)).toBeLessThanOrEqual(1);
  const row = page.getByTestId('campaign-row').first();
  const box = (await row.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.45, box.y + box.height / 2);
  await expect(page).toHaveURL(/\/mail\/[^/?]+/);
});
