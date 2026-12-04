import { expect, test } from '@playwright/test';
import { call, person, signIn, signInAs } from '../support/harness';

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

// Plan EA: one row of tabs, the scope as a choice in the list's head, no word cut, and work as a dot with no number.
test('the head of Thu/Chi: the scope is a choice, the state words are whole, work waiting is a dot', async ({ page }) => {
  await signIn(page);
  const made = await call('POST', '/bills', { data: { kind: 'reimburse', description: 'Khoản chờ duyệt EA', totalAmount: 120000, date: new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10), paidByMemberId: '1', selectedMembers: [], splitType: 1, sendEmail: false, customAmounts: {}, allowDuplicate: true } });
  expect(made.ok, made.error).toBe(true);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/bills');

  const tabs = page.getByRole('tablist', { name: 'Thu/Chi', exact: true });
  const create = page.getByTestId('bills-new');
  const [row, button] = [await tabs.boundingBox(), await create.boundingBox()];
  expect(Math.abs((row!.y + row!.height / 2) - (button!.y + button!.height / 2))).toBeLessThan(8);
  await expect(page.getByRole('tablist')).toHaveCount(1);

  const states = page.getByRole('group', { name: 'Nhóm trạng thái' });
  await expect(states).toBeVisible();
  expect(await states.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);

  const work = tabs.getByRole('tab', { name: /^Xử lý/ });
  await expect(work.getByTestId('tab-alert')).toBeVisible();
  await expect(work).toHaveText(/^Xử lý\d+ cần xử lý$/);

  await page.getByTestId('bills-scope').selectOption('club');
  await expect(page).toHaveURL(/scope=club/);
  await expect(page.getByTestId('club-bills')).toBeVisible();
});
