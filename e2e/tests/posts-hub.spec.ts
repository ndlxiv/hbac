import { expect, test } from '@playwright/test';
import { call, signIn } from '../support/harness';

// Bài viết is a hub like Tài liệu (Plan CQ 2): as wide as Tài liệu's list, and a press anywhere on an article's row
// opens it (28/11/2026: only the title's words did), while its ⋯ still opens the menu.

test.beforeAll(async () => {
  // Published, so it is a row of the list (what is not public yet stands above as cards).
  const made = await call<{ id: number }>('POST', '/posts', { data: { title: 'Bài mở bằng cả dòng', slug: `ca-dong-${Date.now()}`, excerpt: 'Tóm tắt', body: 'x', category: 'tin-tuc' } });
  await call('POST', `/posts/${made.data.id}/status`, { published: true });
});

for (const [width, height] of [[1920, 1000], [1024, 768], [390, 844]] as const) {
  test(`Bài viết is as wide as Tài liệu and a row opens its article, ${width}`, async ({ page }) => {
    await signIn(page);
    await page.setViewportSize({ width, height });

    await page.goto('/docs');
    const docs = (await page.getByTestId('docs-page').boundingBox())!;
    await page.goto('/posts');
    const posts = (await page.getByTestId('posts-admin').boundingBox())!;
    expect(Math.abs(posts.x - docs.x), 'left edge').toBeLessThanOrEqual(1);
    expect(Math.abs(posts.width - docs.width), 'width').toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    // The ⋯ opens its menu, not the article.
    const row = page.getByTestId('post-row').filter({ hasText: 'Bài mở bằng cả dòng' }).first();
    await row.getByRole('button', { name: /Thao tác với bài/ }).click();
    await expect(page).toHaveURL(/\/posts(\?|$)/);
    await page.keyboard.press('Escape');

    // A press far from the title, near the row's right end, opens the article.
    const box = (await row.boundingBox())!;
    await page.mouse.click(box.x + box.width - 90, box.y + box.height / 2);
    await expect(page).toHaveURL(/\/posts\/[^/]+\/edit$/);
  });
}
