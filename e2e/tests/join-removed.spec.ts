import { expect, test } from '@playwright/test';

// Plan DF (29/11/2026): the Tuyển thành viên page is gone. Its links, already in mail and shared posts, land on the
// home page; nothing on the site points at it and the sitemap does not list it.

test('/join answers 301 to the home page, sub-paths too, never to another site', async ({ request }) => {
  for (const path of ['/join', '/join/', '/join//evil.example']) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status(), path).toBe(301);
    expect(new URL(res.headers()['location']!, 'http://x').pathname, path).toBe('/');
  }
  const xml = await (await request.get('/sitemap.xml')).text();
  expect(xml).not.toContain('/join');
});

test('the home page links nowhere near it, and an old #join or #tuyen-thanh-vien stays home', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#about')).toBeAttached();
  await expect(page.locator('a[href*="/join"]')).toHaveCount(0);
  for (const hash of ['#join', '#tuyen-thanh-vien']) {
    await page.goto(`/${hash}`);
    await expect(page).toHaveURL((u) => u.pathname === '/' && u.hash === '');
  }
});
