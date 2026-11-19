import { expect, test } from '@playwright/test';
import { person, signInAs, sql } from '../support/harness';

// Plan CE 1: a session that ends elsewhere (password changed on another device, locked) used to leave the screen
// on old data until F5, unless that screen happened to use useAuthGuard. Now any request that meets it signs out.

test('a session ended elsewhere sends the member to sign in, and back to where they were', async ({ page }) => {
  const who = await person('phien@e2e.test', 'Người Hết Phiên');
  await signInAs(page, who);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/portal');
  await expect(page.getByText('Bạn cần trả')).toBeVisible();

  // What a password change on another device does to every token they hold.
  sql(`UPDATE members SET token_version = token_version + 1 WHERE email = '${who.email}'`);
  await page.getByRole('link', { name: 'Thông báo', exact: true }).first().click();

  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByText(/vui lòng đăng nhập lại/).first()).toBeVisible();
  await expect(page.getByText(/vui lòng đăng nhập lại/)).toHaveCount(1);

  await page.locator('input[type=email]').fill(who.email);
  await page.locator('input[type=password]').fill('E2e-local-pass-1');
  await page.locator('button[type=submit]').click();
  await expect(page).toHaveURL(/\/notifications/);
});

test('a member locked while signed in is signed out by the next request', async ({ page }) => {
  const who = await person('khoa-phien@e2e.test', 'Người Bị Khoá');
  await signInAs(page, who);
  await page.goto('/portal');
  await expect(page.getByText('Bạn cần trả')).toBeVisible();
  sql(`UPDATE members SET active = 0 WHERE email = '${who.email}'`);
  await page.getByRole('link', { name: 'Thu/Chi', exact: true }).first().click();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByText(/ngừng hoạt động|đăng nhập lại/).first()).toBeVisible();
});
