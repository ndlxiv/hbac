import { expect, test } from '@playwright/test';
import { person, signInAs } from '../support/harness';

test('a new member sees what to do next on their empty and restricted screens', async ({ page }) => {
  const member = await person('empty-cn@e2e.test', 'Thành viên mới CN');
  await signInAs(page, member);
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto('/portal');
  await expect(page.getByRole('heading', { name: 'Việc của bạn' })).toBeVisible();
  await expect(page.getByText('Thêm tài khoản ngân hàng nhận tiền')).toBeVisible();

  await page.goto('/tasks');
  await expect(page.getByRole('heading', { name: /Chưa có dự án|Bạn chưa có việc được giao/i })).toBeVisible();
  await expect(page.getByText(/Nhờ trưởng ban thêm bạn vào dự án/)).toBeVisible();

  await page.goto('/approvals');
  await expect(page.getByRole('heading', { name: 'Không có khoản nào đang chờ bạn.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Xem việc của bạn' })).toBeVisible();

  await page.goto('/notifications');
  await expect(page.getByRole('heading', { name: 'Chưa có thông báo nào' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Xem việc của bạn' })).toBeVisible();

  await page.goto('/events');
  await expect(page).toHaveURL(/\/events$/);
  await expect(page.getByTestId('no-access')).toContainText('nhờ quản trị viên');
  await expect(page.getByTestId('no-access').getByRole('link', { name: 'Về Cá nhân' })).toBeVisible();
});
