import { expect, test } from '@playwright/test';
import { call, signIn, sql } from '../support/harness';

// Chọn người has a search by name, without accents (28/11/2026): a club of a hundred was a long list to scroll.
test('choosing members one by one, a search by name narrows the list', async ({ page }) => {
  if (sql("SELECT 1 FROM members WHERE email = 'tim1@e2e.test'").length === 0) {
    await call('POST', '/members/import', { rows: [{ fullName: 'Phạm Thị Hồng Nhung', email: 'tim1@e2e.test' }, { fullName: 'Lê Văn Tùng', email: 'tim2@e2e.test' }] });
  }
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/notifications?tab=sent');
  await page.getByRole('radio', { name: 'Chọn người' }).click();
  const list = page.getByTestId('audience-members');
  await expect(list.getByText('Lê Văn Tùng')).toBeVisible();
  await page.getByTestId('audience-member-search').fill('hong nhung');
  await expect(list.getByText('Phạm Thị Hồng Nhung')).toBeVisible();
  await expect(list.getByText('Lê Văn Tùng')).toHaveCount(0);
  await list.getByText('Phạm Thị Hồng Nhung').click();
  await expect(page.getByText(/Đã chọn 1 người/)).toBeVisible();
  await page.getByTestId('audience-member-search').fill('khong ai ten nay');
  await expect(page.getByText('Không có thành viên nào khớp.')).toBeVisible();
});
