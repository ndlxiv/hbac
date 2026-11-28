import { expect, test } from '@playwright/test';
import { call, signIn, sql } from '../support/harness';

// Plan CV: an account of the Cloudflare kind in Cài đặt → Email, with no password to give, saved as such.

test.afterAll(() => {
  sql('DELETE FROM mail_accounts WHERE id > 1');
  sql("UPDATE system_config SET value = '' WHERE key LIKE '%\\_2' ESCAPE '\\'");
});

test('a Cloudflare sending account is chosen, explained and saved without a password', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/portal?settings=email');
  await page.getByRole('tab', { name: '+ Thêm tài khoản' }).click();
  await page.getByRole('radio', { name: 'Cloudflare' }).click();
  await expect(page.getByTestId('cloudflare-mail-note')).toContainText('Cloudflare Email Service');
  await expect(page.getByLabel('Mật khẩu')).toHaveCount(0);
  await page.getByLabel('Địa chỉ gửi').fill('thongbao@hbac.io.vn');
  await page.getByLabel('Tên người gửi').fill('HBAC');
  await page.getByRole('button', { name: /Lưu/ }).last().click();
  await expect(page.getByText('Đã lưu cấu hình email')).toBeVisible();
  const two = (await call<{ provider: string; configured: boolean; fromAddress: string }>('GET', '/settings/mail', undefined, [2])).data;
  expect(two).toMatchObject({ provider: 'cloudflare', configured: true, fromAddress: 'thongbao@hbac.io.vn' });
});
