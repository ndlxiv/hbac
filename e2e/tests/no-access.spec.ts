import { expect, test } from '@playwright/test';
import { person, signInAs } from '../support/harness';

// Plan CN 6: a screen the member has no permission for says so and why, instead of moving them away silently.
test('a member opening Sự kiện is told which permission it needs and given a way back', async ({ page }) => {
  const member = await person('no-access@e2e.test', 'Thành Viên Thường');
  await signInAs(page, member);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/events');
  await expect(page).toHaveURL(/\/events$/);
  const box = page.getByTestId('no-access');
  await expect(box).toContainText('Màn này cần quyền');
  await expect(box).toContainText('nhờ quản trị viên');
  await box.getByRole('link', { name: 'Về Trang chủ' }).click();
  await expect(page).toHaveURL(/\/portal/);
});
