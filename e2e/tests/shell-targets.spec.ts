import { expect, test } from '@playwright/test';
import { person, signInAs } from '../support/harness';

// Plan DP: the member shell is compact but never below a finger. Round header buttons are 40px (the
// bar is 52px), every bottom-bar item is at least 44px, and no width overflows sideways.

test('on a phone the header buttons are 40px and the bottom bar items 44px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signInAs(page, await person('shell@e2e.test', 'Người Khung'));
  await page.goto('/portal');

  const header = page.locator('header').first();
  expect((await header.boundingBox())?.height).toBeGreaterThanOrEqual(51);
  for (const name of [/^Thông báo/, /^Menu$/, /^Tài khoản/]) {
    const box = await header.getByRole('button', { name }).boundingBox();
    expect(box?.width, String(name)).toBeGreaterThanOrEqual(40);
    expect(box?.height, String(name)).toBeGreaterThanOrEqual(40);
  }

  const items = page.locator('nav.fixed.bottom-0').locator('a, button');
  const n = await items.count();
  expect(n).toBeGreaterThan(2);
  for (let i = 0; i < n; i++) {
    const box = await items.nth(i).boundingBox();
    expect(box?.height, `item ${i}`).toBeGreaterThanOrEqual(44);
    expect(box?.width, `item ${i}`).toBeGreaterThanOrEqual(44);
  }
});

for (const width of [360, 390, 768, 1280]) {
  test(`no sideways overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await signInAs(page, await person(`shell${width}@e2e.test`, 'Người Khung'));
    for (const path of ['/portal', '/notifications', '/tasks']) {
      await page.goto(path);
      await expect(page.locator('main')).toBeVisible();
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(over, path).toBeLessThanOrEqual(0);
    }
  });
}
