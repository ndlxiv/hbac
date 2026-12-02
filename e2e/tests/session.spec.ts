import { expect, test } from '@playwright/test';
import { person, signInAs, sql } from '../support/harness';

// Plan CE 1: a session that ends elsewhere (password changed on another device, locked) used to leave the screen
// on old data until F5, unless that screen happened to use useAuthGuard. Now any request that meets it signs out.

test('a session ended elsewhere sends the member to sign in, and back to where they were', async ({ page }) => {
  const who = await person('phien@e2e.test', 'Người Hết Phiên');
  await signInAs(page, who);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/portal');
  await expect(page.getByRole('heading', { name: 'Việc của bạn' })).toBeVisible();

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
  await expect(page.getByRole('heading', { name: 'Việc của bạn' })).toBeVisible();
  sql(`UPDATE members SET active = 0 WHERE email = '${who.email}'`);
  await page.getByRole('link', { name: 'Thu/Chi', exact: true }).first().click();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByText(/ngừng hoạt động|đăng nhập lại/).first()).toBeVisible();
});

test('an open inbox changes account and signs out with the other tab', async ({ page, context }) => {
  const first = await person('session-first@e2e.test', 'Fixture First');
  const second = await person('session-second@e2e.test', 'Fixture Second');
  sql(`INSERT INTO notifications (member_id, kind, title) VALUES
    (${first.id}, 'ANNOUNCEMENT', 'Fixture inbox A'), (${second.id}, 'ANNOUNCEMENT', 'Fixture inbox B')`);
  const other = await context.newPage();
  await other.goto('/login');
  const setOtherToken = (token: string) => other.evaluate((value) => {
    localStorage.setItem('hbac-auth', JSON.stringify({ token: value }));
  }, token);

  await setOtherToken(first.token);
  await page.goto('/notifications');
  await expect(page.getByText('Fixture inbox A', { exact: true }).first()).toBeVisible();
  await setOtherToken(second.token);
  await expect(page.getByText('Fixture inbox B', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Fixture inbox A', { exact: true })).toHaveCount(0);
  await other.evaluate(() => localStorage.removeItem('hbac-auth'));
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByText('Fixture inbox B', { exact: true })).toHaveCount(0);
});
