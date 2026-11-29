import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signIn } from '../support/harness';

// Every list of rows with columns is one table (Plan CY 3, 29/11/2026): named, sorted by its headers with `aria-sort`
// on the sorted column only, cards on a phone.

test("Thống kê's members: the table is named, its headers sort, aria-sort follows", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  await page.goto('/dashboard');
  const table = page.getByRole('table', { name: 'Từng thành viên' });
  await expect(table).toBeVisible();
  const name = table.getByRole('columnheader', { name: 'Thành viên' });
  const attendance = table.getByRole('columnheader', { name: 'Điểm danh' });
  // Sorted by attendance at first, and only that column says so.
  await expect(attendance).toHaveAttribute('aria-sort', 'descending');
  await expect(name).not.toHaveAttribute('aria-sort', /.+/);
  await name.getByRole('button').click();
  await expect(name).toHaveAttribute('aria-sort', 'ascending');
  await expect(attendance).not.toHaveAttribute('aria-sort', /.+/);
  await name.getByRole('button').click();
  await expect(name).toHaveAttribute('aria-sort', 'descending');
  const axe = await new AxeBuilder({ page }).include('table').analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
});

for (const [label, width, height] of [['computer', 1440, 900], ['phone', 390, 844]] as const) {
  test(`Cài đặt → Thành viên: a table from xl, cards below it, ${label}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await signIn(page);
    await page.goto('/portal?settings=members');
    const settings = page.getByTestId('account-dialog');
    if (width >= 1280) {
      await expect(settings.getByRole('table', { name: 'Thành viên' })).toBeVisible();
      await expect(settings.getByTestId('member-row').first()).toBeVisible();
      await expect(settings.getByTestId('member-card').first()).toBeHidden();
    } else {
      await expect(settings.getByTestId('member-card').first()).toBeVisible();
      await expect(settings.getByRole('table', { name: 'Thành viên' })).toBeHidden();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
