import { expect, test, type Page } from '@playwright/test';
import { person, signInAs } from '../support/harness';

// Plan CF (26/11/2026): the folded sidebar opens over the page for a mouse, not for a finger, forgives
// a pointer slipping past its edge, opens from the keyboard and folds on Esc; the bell gives the focus back.

const sidebarWidth = async (page: Page) => (await page.getByRole('complementary', { name: 'Thanh bên' }).boundingBox())?.width ?? 0;

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, viewport: { width: 1024, height: 768 } });

  test('a tap on the folded sidebar never opens it over the page', async ({ page }) => {
    const who = await person('cham@e2e.test', 'Người Chạm');
    await signInAs(page, who);
    await page.goto('/portal');
    await expect.poll(() => sidebarWidth(page)).toBe(64);

    // A tap fires mouseenter too. Going to another screen takes the focus out, which folded it anyway;
    // a tap that stays (the screen one is on) left it open over the page until the next tap elsewhere.
    const menu = page.getByRole('navigation', { name: 'Menu chính' });
    await menu.getByRole('link', { name: 'Trang chủ' }).tap();
    await page.waitForTimeout(600);
    expect(await sidebarWidth(page)).toBe(64);
    await menu.getByRole('link', { name: 'Thông báo' }).tap();
    await expect(page).toHaveURL(/\/notifications/);
    await page.waitForTimeout(600);
    expect(await sidebarWidth(page)).toBe(64);
  });
});

test.describe('with a mouse and a keyboard', () => {
  test.use({ viewport: { width: 1024, height: 768 } });

  test('hover opens, a short slip past the edge keeps it, leaving folds; Tab opens, Esc folds', async ({ page }) => {
    const who = await person('chuot@e2e.test', 'Người Dùng Chuột');
    await signInAs(page, who);
    await page.goto('/portal');
    // The real menu, not the loading skeleton's: a pointer resting while the shell swaps in sends no pointerenter.
    await expect(page.getByRole('navigation', { name: 'Menu chính' }).getByRole('link', { name: 'Trang chủ' })).toBeVisible();
    // And the screen under it: the page loads after the shell, on a slow runner while the pointer rests.
    await expect(page.getByRole('heading', { name: 'Việc của bạn' })).toBeVisible();
    await expect.poll(() => sidebarWidth(page)).toBe(64);

    // From the page into the sidebar, so the pointer is seen entering it.
    await page.mouse.move(500, 300);
    await page.mouse.move(30, 300, { steps: 5 });
    await expect.poll(() => sidebarWidth(page)).toBe(240);

    // Out for less than the 300 ms grace, then back: still open.
    await page.mouse.move(400, 300);
    await page.waitForTimeout(100);
    await page.mouse.move(30, 300);
    await page.waitForTimeout(500);
    expect(await sidebarWidth(page)).toBe(240);

    await page.mouse.move(600, 300);
    await expect.poll(() => sidebarWidth(page)).toBe(64);

    // The keyboard: from the skip link, Tab reaches the first screen of the menu.
    await page.getByRole('link', { name: 'Bỏ qua tới nội dung' }).focus();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('navigation', { name: 'Menu chính' }).getByRole('link').first()).toBeFocused();
    await expect.poll(() => sidebarWidth(page)).toBe(240);
    await page.keyboard.press('Escape');
    await expect.poll(() => sidebarWidth(page)).toBe(64);
  });

  test('Esc closes the bell and gives the focus back to it', async ({ page }) => {
    const who = await person('chuong@e2e.test', 'Người Mở Chuông');
    await signInAs(page, who);
    await page.goto('/portal');
    const bell = page.getByRole('banner').getByRole('button', { name: /^Thông báo/ });
    await bell.click();
    await expect(page.getByRole('dialog', { name: 'Thông báo mới' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Thông báo mới' })).toBeHidden();
    await expect(bell).toBeFocused();
  });
});
