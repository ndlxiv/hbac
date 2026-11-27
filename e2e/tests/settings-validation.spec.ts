import { expect, test } from '@playwright/test';
import { signIn } from '../support/harness';

test('invalid website settings point to the field and stay there until edited', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/portal?settings=system');
  const settings = page.getByTestId('settings-system');
  const website = settings.getByLabel('Địa chỉ website');
  await website.fill('http://example.test');
  await settings.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(website).toBeFocused();
  await expect(website).toHaveAttribute('aria-invalid', 'true');
  await expect(website).toHaveAccessibleDescription('Lỗi Địa chỉ website phải bắt đầu bằng https://');
  await website.fill('https://example.test');
  await expect(website).not.toHaveAttribute('aria-invalid', 'true');
});
