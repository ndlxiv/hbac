import { expect, test } from '@playwright/test';
import { person, signInAs } from '../support/harness';

test('a new member sees what to do next on their empty and restricted screens', async ({ page }) => {
  const member = await person('empty-cn@e2e.test', 'Thành viên mới CN');
  await signInAs(page, member);
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto('/portal');
  await expect(page.getByRole('heading', { name: 'Việc của bạn' })).toBeVisible();
  await expect(page.getByText('Thêm tài khoản ngân hàng nhận tiền')).toBeVisible();
  // The first screen of someone with nothing yet says little: 0 đ once, no card for nobody owing them.
  await expect(page.getByTestId('portal-empty').first()).toHaveText('Không có khoản nào.');
  await expect(page.getByRole('heading', { name: 'Chưa thanh toán cho bạn' })).toHaveCount(0);
  await expect(page.getByText('Không còn khoản nào cần chuyển')).toHaveCount(0);

  await page.goto('/tasks');
  await expect(page.getByRole('heading', { name: /Chưa có dự án|Bạn chưa có việc được giao/i })).toBeVisible();

  await expect(page.getByRole('group', { name: 'Cách xem' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Tìm việc' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Lọc công việc' })).toBeHidden();

  await page.goto('/approvals');
  await expect(page.getByRole('heading', { name: 'Không có khoản nào đang chờ bạn.' })).toBeVisible();
  // An empty list says so in one line (28/11/2026): no "will show here", no button back to where one came from.
  await expect(page.getByText(/sẽ (hiện|xuất hiện) ở đây/)).toHaveCount(0);

  await page.goto('/notifications');
  await expect(page.getByRole('heading', { name: 'Chưa có thông báo nào' })).toBeVisible();
  await expect(page.getByText(/sẽ (hiện|xuất hiện) ở đây/)).toHaveCount(0);

  await page.goto('/events');
  await expect(page).toHaveURL(/\/events$/);
  await expect(page.getByTestId('no-access')).toContainText('nhờ quản trị viên');
  await expect(page.getByTestId('no-access').getByRole('link', { name: 'Về Cá nhân' })).toBeVisible();
});
