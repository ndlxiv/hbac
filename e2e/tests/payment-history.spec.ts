import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { person, signInAs, sql, type Person } from '../support/harness';

let member: Person;
let last: { id: number; public_id: string };

test.beforeAll(async () => {
  member = await person('paid-history@e2e.test', 'Thành viên đã trả');
  sql(`
    WITH RECURSIVE numbers(n) AS (VALUES (1) UNION ALL SELECT n + 1 FROM numbers WHERE n < 225)
    INSERT INTO bills (description, total_amount, paid_by_member_id, split_type, bill_date, status, created_by)
    SELECT 'Đóng phí lịch sử ' || n, 1000, 1, 1, '2026-10-01', 'DONE', 1 FROM numbers;
    INSERT INTO splits (bill_id, member_id, amount, transfer_content, paid_status, paid_date)
    SELECT id, ${member.id}, 1000, '', 'PAID', CASE WHEN description = 'Đóng phí lịch sử 1' THEN NULL ELSE '2026-11-02' END
    FROM bills WHERE description LIKE 'Đóng phí lịch sử %';
  `);
  [last] = sql<typeof last>("SELECT id, public_id FROM bills WHERE description = 'Đóng phí lịch sử 1'") as [typeof last];
});

test('opens history from an empty Thu/Chi list and pages through every settlement', async ({ page }) => {
  await signInAs(page, member);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/bills');
  await expect(page.getByTestId('bills-empty')).toBeVisible();
  await page.getByRole('tab', { name: 'Thanh toán', exact: true }).click();
  await page.getByRole('button', { name: 'Đã xong', exact: true }).click();

  const history = page.getByTestId('payment-history');
  const pager = page.getByRole('navigation', { name: 'Phân trang' });
  await expect(history.getByRole('listitem')).toHaveCount(20);
  await expect(history.getByText('Đã trả 02/11/2026').first()).toBeVisible();
  await expect(page.getByText(/1–20 \/ 225 khoản, tổng/)).toBeVisible();
  await pager.getByRole('button', { name: 'Trang sau' }).click();
  await expect(page).toHaveURL(/debtPage=2/);
  await expect(page.getByText(/21–40 \/ 225 khoản/)).toBeVisible();
  await page.goBack();
  await expect(page.getByText(/1–20 \/ 225 khoản/)).toBeVisible();
  await page.goForward();
  await expect(page.getByText(/21–40 \/ 225 khoản/)).toBeVisible();
  await page.reload();
  await pager.getByRole('button', { name: 'Trang 12', exact: true }).click();
  await expect(history.getByRole('listitem')).toHaveCount(5);
  await expect(history.getByText('Chưa ghi ngày trả')).toBeVisible();
  const rowsPerPage = page.getByRole('combobox', { name: 'Số dòng' });
  for (const size of [10, 50, 100, 20]) {
    await rowsPerPage.selectOption(String(size));
    await expect(page).toHaveURL(new RegExp(`debtSize=${size}`));
    await expect(history.getByRole('listitem')).toHaveCount(size);
  }

  const search = page.getByRole('searchbox', { name: 'Tìm trong lịch sử thanh toán' });
  await search.fill('dong phi lich su 225');
  await expect(history.getByRole('listitem')).toHaveCount(1);
  await expect(page.getByText(/1–1 \/ 1 khoản/)).toBeVisible();
  await search.fill('không có kết quả này');
  await expect(page.getByText('Không tìm thấy khoản phù hợp.')).toBeVisible();
});

test('a phone follows a deep link past row 200 even when a search hides it', async ({ page }, testInfo) => {
  await signInAs(page, member);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/bills?payment=1&view=history&q=225&bill=${last.public_id}`);
  await expect(page).toHaveURL(/debtPage=23/);
  await expect(page.getByRole('searchbox')).toHaveValue('');
  const row = page.getByTestId('payment-history').getByRole('button', { name: new RegExp(`#${last.id} `) });
  await expect(row).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
  const accessibility = await new AxeBuilder({ page }).include('[data-testid="payment-history"]').analyze();
  expect(accessibility.violations).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('payment-history-mobile.png') });
  await row.click();
  await expect(page.getByRole('dialog', { name: `Khoản #${last.id}` })).toBeVisible();
});
