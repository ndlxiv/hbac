import { expect, test } from '@playwright/test';
import { person, signIn, signInAs } from '../support/harness';

test('finance keeps all three sections available to a member with no bills', async ({ page }) => {
  const member = await person('finance-sections@e2e.test', 'Thành viên mới Thu Chi');
  await signInAs(page, member);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/bills?scope=club');
  await expect(page).toHaveURL(/\/bills$/);
  await expect(page.getByTestId('bills-empty')).toBeVisible();

  const nav = page.getByRole('tablist', { name: 'Thu/Chi', exact: true });
  await expect(nav.getByRole('tab')).toHaveCount(3);
  await nav.getByRole('tab', { name: 'Khoản', exact: true }).focus();
  await page.keyboard.press('End');
  await expect(nav.getByRole('tab', { name: /Xử lý/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('approvals-empty')).toBeVisible();
  await expect(page).toHaveURL(/section=work/);

  await page.goBack();
  await expect(page.getByTestId('bills-empty')).toBeVisible();
  await page.goto('/approvals?tab=done&chip=approved&q=ab');
  await expect(page).toHaveURL(/\/bills\?.*section=work/);
  expect(new URL(page.url()).searchParams.get('chip')).toBe('approved');
  await expect(page.getByRole('tab', { name: 'Đã xử lý' })).toHaveAttribute('aria-selected', 'true');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('event filters form one group and retain their filter URLs', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/events');
  const filters = page.getByRole('group', { name: 'Sự kiện nào' });
  await expect(filters.getByRole('button')).toHaveCount(3);
  await expect(filters.getByRole('button', { name: /^Tất cả/ })).toHaveAttribute('aria-pressed', 'true');
  await filters.getByRole('button', { name: /^Đã qua/ }).click();
  await expect(page).toHaveURL(/show=past/);
  await expect(filters.getByRole('button', { name: /^Đã qua/ })).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});
